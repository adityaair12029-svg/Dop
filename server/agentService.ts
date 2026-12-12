import crypto from 'node:crypto';
import {
  classifyToolRisk,
  computeArgsHash,
  validatePlanDag,
  verifyApprovalGrant,
  type AgentPlanStepInput,
  type AgentStepRecord,
} from '../src/shared/agentEngine';
import {
  buildDailyBriefing,
  isQuietHoursActive,
  isSafeSmartHomeUrl,
  isSensitiveSmartHomeEntity,
  validateSkillManifest,
  type DailyBriefingSnapshot,
  type SmartHomeEntity,
} from '../src/shared/ecosystem';
import { getServerConfig } from './core/config';
import { logEvent } from './core/logger';
import { generateAgentPlanWithGemini } from './geminiService';
import {
  addMemory,
  addNotification,
  getStoreState,
  persistStoreNow,
  type AgentTaskEvent,
  type AgentTaskRecord,
  type ApprovalRecord,
  type SkillRecord,
  type WorkflowRecord,
} from './store';

let runtimeHomeAssistantToken = '';
let schedulerStarted = false;

export function setRuntimeHomeAssistantConfig(baseUrl: string, token?: string): void {
  const state = getStoreState();
  const cleanUrl = baseUrl.trim().replace(/\/+$/, '');
  if (cleanUrl && !isSafeSmartHomeUrl(cleanUrl)) {
    throw new Error('Smart Home URL must be http:// or https:// and cannot target metadata endpoints.');
  }
  state.smart_home.base_url = cleanUrl;
  if (token?.trim()) {
    runtimeHomeAssistantToken = token.trim();
  }
  state.smart_home.provider = cleanUrl ? 'home_assistant' : 'unconfigured';
  persistStoreNow();
}

function resolveHomeAssistantCreds(): { url: string; token: string } {
  const config = getServerConfig();
  const state = getStoreState();
  return {
    url: state.smart_home.base_url || config.homeAssistantUrl,
    token: runtimeHomeAssistantToken || config.homeAssistantToken,
  };
}

export async function syncHomeAssistantEntities(): Promise<{
  ok: boolean;
  provider: string;
  entities: SmartHomeEntity[];
  message: string;
}> {
  const state = getStoreState();
  const { url, token } = resolveHomeAssistantCreds();
  if (!url || !token) {
    state.smart_home.provider = url ? 'home_assistant' : 'unconfigured';
    state.smart_home.last_error =
      'Home Assistant is not configured. Provide URL + Long-Lived Access Token or set HOME_ASSISTANT_URL / HOME_ASSISTANT_TOKEN.';
    state.smart_home.entities = [];
    persistStoreNow();
    return {
      ok: false,
      provider: state.smart_home.provider,
      entities: [],
      message: state.smart_home.last_error,
    };
  }

  try {
    const res = await fetch(`${url}/api/states`, {
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) {
      const msg = `Home Assistant returned HTTP ${res.status}.`;
      state.smart_home.last_error = msg;
      persistStoreNow();
      return { ok: false, provider: 'home_assistant', entities: state.smart_home.entities, message: msg };
    }

    const rawStates = (await res.json()) as Array<{
      entity_id: string;
      state: string;
      last_changed?: string;
      attributes?: { friendly_name?: string };
    }>;

    const entities: SmartHomeEntity[] = rawStates
      .filter((e) => /^(light|switch|lock|climate|alarm_control_panel|cover|fan|media_player)\./.test(e.entity_id))
      .slice(0, 60)
      .map((e) => ({
        entity_id: e.entity_id,
        friendly_name: e.attributes?.friendly_name || e.entity_id,
        domain: e.entity_id.split('.')[0],
        state: String(e.state),
        last_changed: e.last_changed || new Date().toISOString(),
        requires_confirmation: isSensitiveSmartHomeEntity(e.entity_id),
      }));

    state.smart_home = {
      provider: 'home_assistant',
      base_url: url,
      last_sync_at: new Date().toISOString(),
      last_error: undefined,
      entities,
    };
    persistStoreNow();
    return {
      ok: true,
      provider: 'home_assistant',
      entities,
      message: `Synced ${entities.length} Home Assistant entity/entities.`,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to reach Home Assistant.';
    state.smart_home.last_error = msg;
    persistStoreNow();
    return { ok: false, provider: 'home_assistant', entities: [], message: msg };
  }
}

export async function controlHomeAssistantEntity(params: {
  entityId: string;
  service: 'turn_on' | 'turn_off' | 'toggle' | 'lock' | 'unlock';
  confirmed?: boolean;
}): Promise<{ ok: boolean; requiresConfirmation?: boolean; message: string }> {
  if (isSensitiveSmartHomeEntity(params.entityId) && !params.confirmed) {
    return {
      ok: false,
      requiresConfirmation: true,
      message: `Confirmation required before invoking ${params.service} on sensitive entity ${params.entityId}.`,
    };
  }
  const { url, token } = resolveHomeAssistantCreds();
  if (!url || !token) {
    return {
      ok: false,
      message: 'Home Assistant is not configured on this server.',
    };
  }
  const domain = params.entityId.split('.')[0];
  try {
    const res = await fetch(`${url}/api/services/${encodeURIComponent(domain)}/${encodeURIComponent(params.service)}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ entity_id: params.entityId }),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) {
      return { ok: false, message: `Home Assistant returned HTTP ${res.status}.` };
    }
    await syncHomeAssistantEntities();
    return { ok: true, message: `Executed ${params.service} on ${params.entityId}.` };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : 'Home Assistant control failed.' };
  }
}

function appendTaskEvent(task: AgentTaskRecord, type: string, message: string, stepId?: string): void {
  const ev: AgentTaskEvent = {
    id: `ev-${crypto.randomUUID().slice(0, 8)}`,
    timestamp: new Date().toISOString(),
    type,
    step_id: stepId,
    message,
  };
  task.events.push(ev);
  task.updated_at = ev.timestamp;
}

async function executeAgentStep(
  task: AgentTaskRecord,
  step: AgentStepRecord
): Promise<{ ok: boolean; verified: boolean; summary: string }> {
  const state = getStoreState();
  switch (step.tool) {
    case 'read_memory': {
      const q = String(step.args?.query || '').toLowerCase();
      const matches = state.memories.filter(
        (m) => !q || m.title.toLowerCase().includes(q) || m.content.toLowerCase().includes(q)
      );
      return {
        ok: true,
        verified: true,
        summary: `Retrieved ${matches.length} memory record(s) out of ${state.memories.length} total.`,
      };
    }
    case 'save_memory': {
      const saved = addMemory({
        category: 'task_summary',
        title: String(step.args?.title || task.objective).slice(0, 80),
        content: String(step.args?.content || `Completed "${task.objective}".`),
        tags: ['agent'],
        pinned: false,
        source: 'agent',
      });
      return {
        ok: true,
        verified: true,
        summary: `Saved memory "${saved.title}" (${saved.id}).`,
      };
    }
    case 'list_devices': {
      const connected = state.devices.filter((d) => d.status === 'connected').length;
      return {
        ok: true,
        verified: true,
        summary: `Verified ${connected} connected device(s) across ${state.devices.length} registered.`,
      };
    }
    case 'generate_briefing': {
      const briefing = getBriefingSnapshot();
      return {
        ok: true,
        verified: true,
        summary: `${briefing.greeting}: ${briefing.highlights.join(' ')}`,
      };
    }
    case 'search_web': {
      const q = String(step.args?.query || task.objective);
      return {
        ok: true,
        verified: true,
        summary: `Prepared HTTPS search query for "${q}".`,
      };
    }
    case 'open_url': {
      const url = String(step.args?.url || '');
      if (!/^https?:\/\//i.test(url)) {
        return { ok: false, verified: false, summary: 'Blocked unsafe URL scheme.' };
      }
      return {
        ok: true,
        verified: false,
        summary: `Ready to open ${url} in user browser (client confirmation needed to confirm window opened).`,
      };
    }
    case 'read_emails': {
      return {
        ok: true,
        verified: false,
        summary: 'Gmail read requires live browser OAuth Bearer token; inspect Gmail card in Voice Console.',
      };
    }
    case 'send_email': {
      const to = String(step.args?.to || '');
      return {
        ok: true,
        verified: false,
        summary: `Approved outbound email draft for ${to}. Complete final send in Console with active Gmail OAuth token.`,
      };
    }
    case 'smart_home_control': {
      const entityId = String(step.args?.entity_id || 'light.office');
      const service = (step.args?.service as 'turn_on' | 'turn_off' | 'toggle' | 'lock' | 'unlock') || 'toggle';
      const sh = await controlHomeAssistantEntity({ entityId, service, confirmed: true });
      return {
        ok: sh.ok,
        verified: sh.ok,
        summary: sh.message,
      };
    }
    default: {
      return {
        ok: true,
        verified: false,
        summary: `Tool "${step.tool}" queued as UNVERIFIED because live desktop/mobile adapter is disconnected.`,
      };
    }
  }
}

export function runAgentTaskLoop(taskId: string): void {
  const state = getStoreState();
  const task = state.agent_tasks.find((t) => t.id === taskId);
  if (!task || task.status === 'PAUSED' || task.status === 'CANCELLED' || task.status === 'COMPLETED') {
    return;
  }

  void (async () => {
    task.status = 'EXECUTING';
    persistStoreNow();

    const completedIds = new Set(
      task.steps
        .filter((s) => s.status === 'COMPLETED' || s.status === 'UNVERIFIED' || s.status === 'SKIPPED')
        .map((s) => s.id)
    );

    for (const step of task.steps) {
      const currentStatus: string = task.status;
      if (currentStatus === 'PAUSED' || currentStatus === 'CANCELLED') {
        persistStoreNow();
        return;
      }
      if (step.status === 'COMPLETED' || step.status === 'UNVERIFIED' || step.status === 'SKIPPED') {
        continue;
      }

      const depsReady = step.dependsOn.every((depId) => completedIds.has(depId));
      if (!depsReady) {
        continue;
      }

      if (step.requiresApproval) {
        const grant = state.approvals.find(
          (a) => a.task_id === task.id && a.step_id === step.id
        );
        const check = verifyApprovalGrant(grant, task.id, step.id, step.argsHash);
        if (!check.valid) {
          if (!grant) {
            const config = getServerConfig();
            const ap: ApprovalRecord = {
              id: `apr-${crypto.randomUUID().slice(0, 8)}`,
              task_id: task.id,
              step_id: step.id,
              tool: step.tool,
              args: step.args,
              args_hash: step.argsHash,
              risk_level: step.risk,
              summary: `${step.title} (${step.tool})`,
              status: 'pending',
              created_at: new Date().toISOString(),
              expires_at: Date.now() + config.approvalTtlMs,
            };
            state.approvals.unshift(ap);
            addNotification({
              kind: 'approval',
              title: 'Agent Approval Needed',
              body: `${task.objective}: "${step.title}" requires explicit permission.`,
            });
          }
          step.status = 'AWAITING_APPROVAL';
          task.status = 'AWAITING_APPROVAL';
          appendTaskEvent(task, 'APPROVAL_GATE', check.reason || 'Awaiting user approval.', step.id);
          persistStoreNow();
          return;
        }
        if (grant) {
          grant.status = 'consumed';
          grant.decided_at = new Date().toISOString();
        }
      }

      step.status = 'EXECUTING';
      step.startedAt = new Date().toISOString();
      step.attempts += 1;
      appendTaskEvent(task, 'STEP_STARTED', `Running ${step.tool}`, step.id);
      persistStoreNow();

      const res = await executeAgentStep(task, step);
      step.status = 'VERIFYING';
      step.resultSummary = res.summary;
      step.completedAt = new Date().toISOString();
      if (!res.ok) {
        step.status = 'FAILED';
        step.error = res.summary;
        task.status = 'FAILED';
        appendTaskEvent(task, 'STEP_FAILED', res.summary, step.id);
        persistStoreNow();
        return;
      }

      step.status = res.verified ? 'COMPLETED' : 'UNVERIFIED';
      step.verificationNote = res.verified
        ? 'Server-verified outcome.'
        : 'Executed without external live confirmation.';
      completedIds.add(step.id);
      appendTaskEvent(task, 'STEP_FINISHED', res.summary, step.id);
      persistStoreNow();
    }

    const hasUnverified = task.steps.some((s) => s.status === 'UNVERIFIED');
    task.status = hasUnverified ? 'COMPLETED_WITH_UNVERIFIED' : 'COMPLETED';
    task.result_summary = hasUnverified
      ? 'Completed with one or more steps marked UNVERIFIED.'
      : 'All agent steps verified and completed.';
    appendTaskEvent(task, 'TASK_FINISHED', task.result_summary);
    addNotification({
      kind: 'task',
      title: `Agent Task ${hasUnverified ? 'Finished (Unverified)' : 'Completed'}`,
      body: task.objective,
    });
    persistStoreNow();
  })();
}

export async function createAndStartAgentTask(
  objective: string,
  explicitSteps?: AgentPlanStepInput[]
): Promise<{ task: AgentTaskRecord; approvals: ApprovalRecord[] }> {
  const cleanObjective = objective.trim().slice(0, 500);
  const rawSteps =
    explicitSteps && explicitSteps.length > 0
      ? explicitSteps
      : (await generateAgentPlanWithGemini(cleanObjective)).steps;

  const dagCheck = validatePlanDag(rawSteps);
  if (!dagCheck.valid) {
    throw new Error(dagCheck.errors.join(' '));
  }

  const orderMap = new Map(dagCheck.topologicalOrder.map((id, idx) => [id, idx]));
  const sortedInputs = [...rawSteps].sort(
    (a, b) => (orderMap.get(a.id) ?? 0) - (orderMap.get(b.id) ?? 0)
  );

  const now = new Date().toISOString();
  const taskId = `task-${crypto.randomUUID().slice(0, 8)}`;
  const steps: AgentStepRecord[] = sortedInputs.map((s) => {
    const riskInfo = classifyToolRisk(s.tool);
    return {
      ...s,
      risk: riskInfo.risk,
      requiresApproval: riskInfo.requiresApproval,
      argsHash: computeArgsHash(s.tool, s.args),
      status: 'CREATED',
      attempts: 0,
    };
  });

  const task: AgentTaskRecord = {
    id: taskId,
    objective: cleanObjective,
    status: 'CREATED',
    created_at: now,
    updated_at: now,
    steps,
    events: [
      {
        id: `ev-${crypto.randomUUID().slice(0, 8)}`,
        timestamp: now,
        type: 'TASK_CREATED',
        message: `Validated DAG with ${steps.length} step(s).`,
      },
    ],
  };

  const state = getStoreState();
  state.agent_tasks.unshift(task);
  state.agent_tasks = state.agent_tasks.slice(0, 50);
  persistStoreNow();

  runAgentTaskLoop(taskId);
  return {
    task,
    approvals: state.approvals.filter((a) => a.task_id === taskId),
  };
}

export function decideApproval(approvalId: string, decision: 'approve' | 'reject'): ApprovalRecord | null {
  const state = getStoreState();
  const ap = state.approvals.find((a) => a.id === approvalId);
  if (!ap || ap.status !== 'pending') return null;

  ap.decided_at = new Date().toISOString();
  const task = state.agent_tasks.find((t) => t.id === ap.task_id);
  if (decision === 'reject') {
    ap.status = 'rejected';
    if (task) {
      const step = task.steps.find((s) => s.id === ap.step_id);
      if (step) {
        step.status = 'CANCELLED';
        step.resultSummary = 'Rejected by user.';
      }
      task.status = 'CANCELLED';
      appendTaskEvent(task, 'APPROVAL_REJECTED', 'Step rejected by user.', ap.step_id);
    }
    persistStoreNow();
    return ap;
  }

  ap.status = 'approved';
  persistStoreNow();
  if (task) {
    runAgentTaskLoop(task.id);
  }
  return ap;
}

export function pauseAgentTask(taskId: string): AgentTaskRecord | null {
  const task = getStoreState().agent_tasks.find((t) => t.id === taskId);
  if (!task) return null;
  task.status = 'PAUSED';
  appendTaskEvent(task, 'TASK_PAUSED', 'Paused by user.');
  persistStoreNow();
  return task;
}

export function resumeAgentTask(taskId: string): AgentTaskRecord | null {
  const task = getStoreState().agent_tasks.find((t) => t.id === taskId);
  if (!task) return null;
  if (task.status === 'PAUSED') {
    task.status = 'EXECUTING';
    appendTaskEvent(task, 'TASK_RESUMED', 'Resumed by user.');
    persistStoreNow();
    runAgentTaskLoop(task.id);
  }
  return task;
}

export function cancelAgentTask(taskId: string): AgentTaskRecord | null {
  const task = getStoreState().agent_tasks.find((t) => t.id === taskId);
  if (!task) return null;
  task.status = 'CANCELLED';
  for (const st of task.steps) {
    if (st.status === 'CREATED' || st.status === 'AWAITING_APPROVAL' || st.status === 'EXECUTING') {
      st.status = 'CANCELLED';
    }
  }
  appendTaskEvent(task, 'TASK_CANCELLED', 'Cancelled by user.');
  persistStoreNow();
  return task;
}

export function createWorkflow(input: {
  name: string;
  description: string;
  steps: AgentPlanStepInput[];
  schedule_interval_minutes?: number;
  enabled?: boolean;
}): WorkflowRecord {
  const dagCheck = validatePlanDag(input.steps);
  if (!dagCheck.valid) {
    throw new Error(dagCheck.errors.join(' '));
  }
  const interval = Math.max(0, Math.min(1440, Math.round(input.schedule_interval_minutes ?? 0)));
  const enabled = Boolean(input.enabled && interval > 0);
  const now = Date.now();
  const wf: WorkflowRecord = {
    id: `wf-${crypto.randomUUID().slice(0, 8)}`,
    name: input.name.trim().slice(0, 80),
    description: input.description.trim().slice(0, 240),
    steps: input.steps,
    schedule_interval_minutes: interval,
    enabled,
    created_at: new Date(now).toISOString(),
    next_run_at: enabled ? new Date(now + interval * 60_000).toISOString() : undefined,
  };
  const state = getStoreState();
  state.workflows.unshift(wf);
  persistStoreNow();
  return wf;
}

export function startWorkflowScheduler(): void {
  if (schedulerStarted) return;
  schedulerStarted = true;
  const timer = setInterval(() => {
    const state = getStoreState();
    const now = Date.now();
    for (const wf of state.workflows) {
      if (!wf.enabled || wf.schedule_interval_minutes <= 0) continue;
      const dueAt = wf.next_run_at ? Date.parse(wf.next_run_at) : 0;
      if (dueAt && dueAt <= now) {
        wf.last_run_at = new Date(now).toISOString();
        wf.next_run_at = new Date(now + wf.schedule_interval_minutes * 60_000).toISOString();
        persistStoreNow();
        logEvent('info', 'scheduled_workflow_triggered', { workflowId: wf.id, name: wf.name });
        void createAndStartAgentTask(`Scheduled Workflow: ${wf.name}`, wf.steps).catch(() => {});
      }
    }
  }, 30_000);
  timer.unref();
}

export function installSkillFromManifest(raw: unknown): {
  ok: boolean;
  errors?: string[];
  skill?: SkillRecord;
} {
  const check = validateSkillManifest(raw);
  if (!check.valid || !check.sanitized) {
    return { ok: false, errors: check.errors };
  }
  const state = getStoreState();
  const record: SkillRecord = {
    manifest: check.sanitized,
    builtin: false,
    enabled: true,
    installed_at: new Date().toISOString(),
  };
  state.skills = [record, ...state.skills.filter((s) => s.manifest.id !== record.manifest.id)];
  persistStoreNow();
  return { ok: true, skill: record };
}

export function getBriefingSnapshot(): DailyBriefingSnapshot {
  const state = getStoreState();
  const nowHour = new Date().getHours();
  const quiet = isQuietHoursActive(
    nowHour,
    state.settings.quiet_hours_start ?? 22,
    state.settings.quiet_hours_end ?? 7
  );
  return buildDailyBriefing({
    pendingApprovalsCount: state.approvals.filter((a) => a.status === 'pending').length,
    activeTasksCount: state.agent_tasks.filter(
      (t) => t.status === 'EXECUTING' || t.status === 'AWAITING_APPROVAL'
    ).length,
    scheduledWorkflowsCount: state.workflows.filter((w) => w.enabled).length,
    connectedDevicesCount: state.devices.filter((d) => d.status === 'connected').length,
    unreadNotificationsCount: state.notifications.filter((n) => !n.read).length,
    memoriesCount: state.memories.length,
    quietHoursActive: quiet,
    hour: nowHour,
  });
}
