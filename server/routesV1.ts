import crypto from 'node:crypto';
import type { Express } from 'express';
import { ACTION_CATALOG, validateDopeAction, type ActiveViewerContext } from '../src/shared/actions';
import { AGENT_TOOL_REGISTRY, buildDeterministicPlan } from '../src/shared/agentEngine';
import { getServerConfig } from './core/config';
import { sendApiError } from './core/errors';
import { attachRequestId, getRequestId, logEvent } from './core/logger';
import {
  analyzeMultimodalWithGemini,
  interpretVoiceCommand,
  isGeminiConfigured,
  synthesizeSpeechWithGemini,
} from './geminiService';
import {
  cancelAgentTask,
  controlHomeAssistantEntity,
  createAndStartAgentTask,
  createWorkflow,
  decideApproval,
  getBriefingSnapshot,
  installSkillFromManifest,
  pauseAgentTask,
  resumeAgentTask,
  setRuntimeHomeAssistantConfig,
  startWorkflowScheduler,
  syncHomeAssistantEntities,
} from './agentService';
import {
  addHistoryEntry,
  addMemory,
  appendConversationTurn,
  createConversation,
  deleteConversation,
  deleteMemory,
  getStoreState,
  logDeviceExecution,
  markNotificationRead,
  persistStoreNow,
  updateMemory,
  updateSettings,
  type MemoryCategory,
} from './store';

export function registerV1Routes(app: Express): void {
  startWorkflowScheduler();
  app.use('/api/v1', attachRequestId);

  app.use('/api/v1', (req, res, next) => {
    const origin = req.headers.origin;
    if (origin && (origin.startsWith('chrome-extension://') || origin.startsWith('extension://'))) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,PUT,DELETE,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization,X-Request-Id');
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
    }
    next();
  });

  app.get('/api/v1/health', (_req, res) => {
    const config = getServerConfig();
    const state = getStoreState();
    res.json({
      ok: true,
      version: '1.5.1',
      schema_version: state.schemaVersion,
      gemini_configured: isGeminiConfigured(),
      models: {
        reasoning: config.geminiModel,
        live: config.geminiLiveModel,
        tts: config.geminiTtsModel,
      },
      smart_home: {
        provider: state.smart_home.provider,
        configured: state.smart_home.provider === 'home_assistant' && Boolean(state.smart_home.base_url),
        entity_count: state.smart_home.entities.length,
      },
      connected_devices: state.devices.filter((d) => d.status === 'connected').length,
      active_tasks: state.agent_tasks.filter(
        (t) => t.status === 'EXECUTING' || t.status === 'AWAITING_APPROVAL'
      ).length,
      pending_approvals: state.approvals.filter((a) => a.status === 'pending').length,
      catalog_count: ACTION_CATALOG.length,
      usage_metrics: state.usage_metrics,
    });
  });

  app.get('/api/v1/conversations', (_req, res) => {
    res.json({ ok: true, conversations: getStoreState().conversations });
  });

  app.post('/api/v1/conversations', (req, res) => {
    const title = typeof req.body?.title === 'string' ? req.body.title : undefined;
    const conversation = createConversation(title);
    res.status(201).json({ ok: true, conversation });
  });

  app.delete('/api/v1/conversations/:id', (req, res) => {
    const deleted = deleteConversation(req.params.id);
    if (!deleted) {
      sendApiError(res, 400, 'VALIDATION_ERROR', 'Cannot delete default or unknown conversation.', getRequestId(req));
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/v1/assistant/turn', async (req, res) => {
    const reqId = getRequestId(req);
    const body = req.body as {
      text?: unknown;
      language?: unknown;
      conversationId?: string;
      context?: Partial<ActiveViewerContext>;
    };
    if (typeof body?.text !== 'string' || !body.text.trim()) {
      sendApiError(res, 400, 'VALIDATION_ERROR', 'Utterance text is required.', reqId);
      return;
    }

    const store = getStoreState();
    const convId = body.conversationId || store.conversations[0]?.id || 'conv-default';
    const existingConv = store.conversations.find((c) => c.id === convId);
    const recentTurns = (existingConv?.turns ?? []).slice(-8).map((t) => ({
      role: t.role,
      text: t.text,
    }));

    const safeContext: ActiveViewerContext = {
      platform: body.context?.platform ?? 'web',
      companion_connected: Boolean(
        store.devices.some(
          (d) =>
            d.status === 'connected' &&
            (d.platform === 'windows' || d.platform === 'macos' || d.platform === 'linux')
        ) || body.context?.companion_connected
      ),
      extension_connected: Boolean(
        store.devices.some(
          (d) => d.status === 'connected' && d.platform === 'browser_extension'
        ) || body.context?.extension_connected
      ),
      active_app: body.context?.active_app ?? 'El Dorado Web Console',
      active_window_title: body.context?.active_window_title ?? 'El Dorado PDF & Document Testbench',
      pdf_viewer_type: body.context?.pdf_viewer_type ?? 'browser_pdf_testbench',
      linux_display_server: body.context?.linux_display_server,
    };

    const userInput = body.text.trim().slice(0, 800);
    appendConversationTurn(convId, { role: 'user', text: userInput });

    const result = await interpretVoiceCommand({
      text: userInput,
      language: typeof body.language === 'string' ? body.language : store.settings.language,
      context: safeContext,
      aliases: store.aliases,
      conversationHistory: recentTurns,
      memorySnippets: store.memories
        .filter((m) => m.pinned)
        .slice(0, 4)
        .map((m) => ({ title: m.title, content: m.content })),
    });

    const status = !result.supported
      ? 'unsupported'
      : result.ambiguous
        ? 'clarification'
        : result.action.requires_confirmation
          ? 'awaiting_confirmation'
          : 'executed';

    const entryId = `cmd-${crypto.randomUUID().slice(0, 8)}`;
    addHistoryEntry({
      id: entryId,
      timestamp: new Date().toISOString(),
      raw_input: userInput,
      wake_word_detected: result.wake_word_detected,
      language_hint: typeof body.language === 'string' ? body.language : store.settings.language,
      action: result.action,
      spoken_response: result.spoken_response,
      status,
      ai_source: result.ai_source,
      error_detail: result.error_detail,
    });

    const thread = appendConversationTurn(convId, {
      role: 'assistant',
      text: result.spoken_response,
      source: result.ai_source,
      actionName: result.action.action,
    });

    logEvent('info', 'assistant_turn_completed', {
      requestId: reqId,
      action: result.action.action,
      source: result.ai_source,
      status,
    });

    res.json({
      ok: true,
      id: entryId,
      requestId: reqId,
      conversationId: thread.id,
      status,
      ...result,
    });
  });

  app.post('/api/v1/assistant/multimodal', async (req, res) => {
    const reqId = getRequestId(req);
    const body = req.body as {
      prompt?: string;
      mimeType?: string;
      dataBase64?: string;
      language?: string;
    };
    if (!body?.mimeType || !body?.dataBase64) {
      sendApiError(res, 400, 'VALIDATION_ERROR', 'mimeType and base64 attachment data are required.', reqId);
      return;
    }
    if (body.dataBase64.length > 4_000_000) {
      sendApiError(res, 400, 'VALIDATION_ERROR', 'Attachment exceeds 3MB binary size cap.', reqId);
      return;
    }

    const result = await analyzeMultimodalWithGemini({
      prompt: typeof body.prompt === 'string' ? body.prompt.slice(0, 600) : '',
      mimeType: body.mimeType,
      dataBase64: body.dataBase64,
      language: body.language || getStoreState().settings.language,
    });

    res.json({ requestId: reqId, ...result });
  });

  app.get('/api/v1/voice/capabilities', (_req, res) => {
    const config = getServerConfig();
    res.json({
      ok: true,
      gemini_configured: isGeminiConfigured(),
      live_model: config.geminiLiveModel,
      live_ws_path: '/ws/live',
      tts_model: config.geminiTtsModel,
      supported_languages: [
        { code: 'auto', label: 'Auto Detect', bcp47: 'en-US' },
        { code: 'en', label: 'English (US)', bcp47: 'en-US' },
        { code: 'hi', label: 'Hindi (भारत)', bcp47: 'hi-IN' },
        { code: 'hinglish', label: 'Hinglish / India', bcp47: 'en-IN' },
      ],
    });
  });

  app.post('/api/v1/voice/speak', async (req, res) => {
    const reqId = getRequestId(req);
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    if (!text) {
      sendApiError(res, 400, 'VALIDATION_ERROR', 'Text is required for speech synthesis.', reqId);
      return;
    }
    const tts = await synthesizeSpeechWithGemini({
      text,
      voiceName: typeof req.body?.voiceName === 'string' ? req.body.voiceName : undefined,
      style: typeof req.body?.style === 'string' ? req.body.style : undefined,
    });
    res.json({ requestId: reqId, ...tts });
  });

  app.get('/api/v1/agent/tools', (_req, res) => {
    res.json({ ok: true, tools: Object.values(AGENT_TOOL_REGISTRY) });
  });

  app.get('/api/v1/agent/tasks', (_req, res) => {
    const state = getStoreState();
    res.json({ ok: true, tasks: state.agent_tasks, approvals: state.approvals });
  });

  app.post('/api/v1/agent/tasks', async (req, res) => {
    const reqId = getRequestId(req);
    const objective = typeof req.body?.objective === 'string' ? req.body.objective.trim() : '';
    if (!objective) {
      sendApiError(res, 400, 'VALIDATION_ERROR', 'Task objective is required.', reqId);
      return;
    }
    try {
      const explicitSteps = Array.isArray(req.body?.steps) ? req.body.steps : undefined;
      const created = await createAndStartAgentTask(objective, explicitSteps);
      res.status(201).json({ ok: true, requestId: reqId, ...created });
    } catch (err: unknown) {
      sendApiError(res, 400, 'VALIDATION_ERROR', err instanceof Error ? err.message : 'Invalid task plan.', reqId);
    }
  });

  app.post('/api/v1/agent/tasks/preview', (req, res) => {
    const objective = typeof req.body?.objective === 'string' ? req.body.objective.trim() : '';
    if (!objective) {
      sendApiError(res, 400, 'VALIDATION_ERROR', 'Objective is required.', getRequestId(req));
      return;
    }
    res.json({ ok: true, steps: buildDeterministicPlan(objective) });
  });

  app.post('/api/v1/agent/tasks/:id/pause', (req, res) => {
    const task = pauseAgentTask(req.params.id);
    if (!task) {
      sendApiError(res, 404, 'NOT_FOUND', 'Agent task not found.', getRequestId(req));
      return;
    }
    res.json({ ok: true, task });
  });

  app.post('/api/v1/agent/tasks/:id/resume', (req, res) => {
    const task = resumeAgentTask(req.params.id);
    if (!task) {
      sendApiError(res, 404, 'NOT_FOUND', 'Agent task not found.', getRequestId(req));
      return;
    }
    res.json({ ok: true, task });
  });

  app.post('/api/v1/agent/tasks/:id/cancel', (req, res) => {
    const task = cancelAgentTask(req.params.id);
    if (!task) {
      sendApiError(res, 404, 'NOT_FOUND', 'Agent task not found.', getRequestId(req));
      return;
    }
    res.json({ ok: true, task });
  });

  app.post('/api/v1/agent/approvals/:id/decide', (req, res) => {
    const decision = req.body?.decision === 'approve' ? 'approve' : req.body?.decision === 'reject' ? 'reject' : null;
    if (!decision) {
      sendApiError(res, 400, 'VALIDATION_ERROR', 'Decision must be "approve" or "reject".', getRequestId(req));
      return;
    }
    const updated = decideApproval(req.params.id, decision);
    if (!updated) {
      sendApiError(res, 404, 'NOT_FOUND', 'Pending approval record not found.', getRequestId(req));
      return;
    }
    res.json({ ok: true, approval: updated });
  });

  app.get('/api/v1/agent/memory', (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const cat = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const memories = getStoreState().memories.filter((m) => {
      if (cat && cat !== 'all' && m.category !== cat) return false;
      if (!q) return true;
      return (
        m.title.toLowerCase().includes(q) ||
        m.content.toLowerCase().includes(q) ||
        m.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
    res.json({ ok: true, memories });
  });

  app.post('/api/v1/agent/memory', (req, res) => {
    const body = req.body as {
      category?: MemoryCategory;
      title?: string;
      content?: string;
      tags?: string[];
      pinned?: boolean;
    };
    if (!body?.title?.trim() || !body?.content?.trim()) {
      sendApiError(res, 400, 'VALIDATION_ERROR', 'Memory title and content are required.', getRequestId(req));
      return;
    }
    const memory = addMemory({
      category: body.category ?? 'note',
      title: body.title,
      content: body.content,
      tags: Array.isArray(body.tags) ? body.tags : [],
      pinned: Boolean(body.pinned),
      source: 'user',
    });
    res.status(201).json({ ok: true, memory });
  });

  app.patch('/api/v1/agent/memory/:id', (req, res) => {
    const updated = updateMemory(req.params.id, req.body ?? {});
    if (!updated) {
      sendApiError(res, 404, 'NOT_FOUND', 'Memory item not found.', getRequestId(req));
      return;
    }
    res.json({ ok: true, memory: updated });
  });

  app.delete('/api/v1/agent/memory/:id', (req, res) => {
    const deleted = deleteMemory(req.params.id);
    if (!deleted) {
      sendApiError(res, 404, 'NOT_FOUND', 'Memory item not found.', getRequestId(req));
      return;
    }
    res.json({ ok: true });
  });

  app.get('/api/v1/agent/memory/export', (_req, res) => {
    res.json({ exported_at: new Date().toISOString(), memories: getStoreState().memories });
  });

  app.get('/api/v1/agent/workflows', (_req, res) => {
    res.json({ ok: true, workflows: getStoreState().workflows });
  });

  app.post('/api/v1/agent/workflows', (req, res) => {
    const reqId = getRequestId(req);
    const body = req.body as {
      name?: string;
      description?: string;
      objective?: string;
      steps?: Array<{ id: string; title: string; tool: string; args: Record<string, unknown>; dependsOn: string[] }>;
      schedule_interval_minutes?: number;
      enabled?: boolean;
    };
    if (!body?.name?.trim()) {
      sendApiError(res, 400, 'VALIDATION_ERROR', 'Workflow name is required.', reqId);
      return;
    }
    try {
      const steps =
        Array.isArray(body.steps) && body.steps.length > 0
          ? body.steps
          : buildDeterministicPlan(body.objective?.trim() || body.name);
      const workflow = createWorkflow({
        name: body.name,
        description: body.description || body.objective || 'Custom automated workflow',
        steps,
        schedule_interval_minutes: body.schedule_interval_minutes,
        enabled: body.enabled,
      });
      res.status(201).json({ ok: true, workflow });
    } catch (err: unknown) {
      sendApiError(res, 400, 'VALIDATION_ERROR', err instanceof Error ? err.message : 'Invalid workflow.', reqId);
    }
  });

  app.patch('/api/v1/agent/workflows/:id', (req, res) => {
    const store = getStoreState();
    const wf = store.workflows.find((w) => w.id === req.params.id);
    if (!wf) {
      sendApiError(res, 404, 'NOT_FOUND', 'Workflow not found.', getRequestId(req));
      return;
    }
    if (typeof req.body?.enabled === 'boolean') wf.enabled = req.body.enabled;
    if (typeof req.body?.schedule_interval_minutes === 'number') {
      wf.schedule_interval_minutes = Math.max(0, Math.min(1440, Math.round(req.body.schedule_interval_minutes)));
    }
    wf.next_run_at =
      wf.enabled && wf.schedule_interval_minutes > 0
        ? new Date(Date.now() + wf.schedule_interval_minutes * 60_000).toISOString()
        : undefined;
    persistStoreNow();
    res.json({ ok: true, workflow: wf });
  });

  app.post('/api/v1/agent/workflows/:id/run', async (req, res) => {
    const store = getStoreState();
    const wf = store.workflows.find((w) => w.id === req.params.id);
    if (!wf) {
      sendApiError(res, 404, 'NOT_FOUND', 'Workflow not found.', getRequestId(req));
      return;
    }
    wf.last_run_at = new Date().toISOString();
    persistStoreNow();
    const result = await createAndStartAgentTask(`Workflow: ${wf.name}`, wf.steps);
    res.status(201).json({ ok: true, ...result });
  });

  app.delete('/api/v1/agent/workflows/:id', (req, res) => {
    const store = getStoreState();
    const before = store.workflows.length;
    store.workflows = store.workflows.filter((w) => w.id !== req.params.id);
    if (store.workflows.length === before) {
      sendApiError(res, 404, 'NOT_FOUND', 'Workflow not found.', getRequestId(req));
      return;
    }
    persistStoreNow();
    res.json({ ok: true });
  });

  app.get('/api/v1/devices/capabilities', (_req, res) => {
    const config = getServerConfig();
    const state = getStoreState();
    res.json({
      ok: true,
      devices: state.devices,
      approved_desktop_dirs: config.allowedDesktopDirs,
      executions: state.device_executions,
    });
  });

  app.post('/api/v1/devices/executions', (req, res) => {
    const body = req.body as {
      device_id?: string;
      platform?: ActiveViewerContext['platform'];
      action?: string;
      target?: string;
      status?: 'CREATED' | 'EXECUTING' | 'VERIFYING' | 'COMPLETED' | 'UNVERIFIED' | 'FAILED';
      verification_note?: string;
    };
    if (!body?.action || !body?.platform) {
      sendApiError(res, 400, 'VALIDATION_ERROR', 'action and platform are required.', getRequestId(req));
      return;
    }
    const check = validateDopeAction(
      { action: body.action as never, target: body.target, platform: body.platform, requires_confirmation: false },
      {
        platform: body.platform,
        companion_connected: true,
        extension_connected: true,
        active_app: 'Verification Client',
        active_window_title: 'Verification Client',
      }
    );
    if (!check.valid) {
      sendApiError(res, 400, 'VALIDATION_ERROR', check.reason || 'Disallowed action.', getRequestId(req));
      return;
    }
    const rec = logDeviceExecution({
      device_id: body.device_id || 'dev-web-console',
      platform: body.platform,
      action: check.action.action,
      target: check.action.target,
      status: body.status ?? 'COMPLETED',
      verification_note: body.verification_note || 'Recorded via verified execution ledger.',
    });
    res.status(201).json({ ok: true, execution: rec });
  });

  app.get('/api/v1/smarthome/status', (_req, res) => {
    const sh = getStoreState().smart_home;
    res.json({
      ok: true,
      provider: sh.provider,
      base_url: sh.base_url,
      last_sync_at: sh.last_sync_at,
      last_error: sh.last_error,
      entities: sh.entities,
    });
  });

  app.post('/api/v1/smarthome/sync', async (req, res) => {
    const baseUrl = typeof req.body?.base_url === 'string' ? req.body.base_url : undefined;
    const token = typeof req.body?.token === 'string' ? req.body.token : undefined;
    if (baseUrl !== undefined) {
      try {
        setRuntimeHomeAssistantConfig(baseUrl, token);
      } catch (err) {
        sendApiError(
          res,
          400,
          'VALIDATION_ERROR',
          err instanceof Error ? err.message : 'Invalid Smart Home URL.',
          getRequestId(req)
        );
        return;
      }
    }
    const result = await syncHomeAssistantEntities();
    res.status(result.ok ? 200 : 400).json(result);
  });

  app.post('/api/v1/smarthome/control', async (req, res) => {
    const entityId = typeof req.body?.entity_id === 'string' ? req.body.entity_id : '';
    const service = req.body?.service;
    const confirmed = Boolean(req.body?.confirmed);
    if (!entityId || !['turn_on', 'turn_off', 'toggle', 'lock', 'unlock'].includes(service)) {
      sendApiError(res, 400, 'VALIDATION_ERROR', 'Valid entity_id and service are required.', getRequestId(req));
      return;
    }
    const result = await controlHomeAssistantEntity({ entityId, service, confirmed });
    res.status(result.ok ? 200 : result.requiresConfirmation ? 409 : 400).json(result);
  });

  app.get('/api/v1/skills', (_req, res) => {
    res.json({ ok: true, skills: getStoreState().skills });
  });

  app.post('/api/v1/skills', (req, res) => {
    const installed = installSkillFromManifest(req.body?.manifest ?? req.body);
    if (!installed.ok) {
      sendApiError(
        res,
        400,
        'VALIDATION_ERROR',
        installed.errors?.join(' ') || 'Invalid skill manifest.',
        getRequestId(req)
      );
      return;
    }
    res.status(201).json({ ok: true, skill: installed.skill });
  });

  app.patch('/api/v1/skills/:id', (req, res) => {
    const store = getStoreState();
    const skill = store.skills.find((s) => s.manifest.id === req.params.id);
    if (!skill) {
      sendApiError(res, 404, 'NOT_FOUND', 'Skill not found.', getRequestId(req));
      return;
    }
    if (typeof req.body?.enabled === 'boolean') skill.enabled = req.body.enabled;
    persistStoreNow();
    res.json({ ok: true, skill });
  });

  app.delete('/api/v1/skills/:id', (req, res) => {
    const store = getStoreState();
    const found = store.skills.find((s) => s.manifest.id === req.params.id);
    if (!found) {
      sendApiError(res, 404, 'NOT_FOUND', 'Skill not found.', getRequestId(req));
      return;
    }
    if (found.builtin) {
      sendApiError(res, 400, 'VALIDATION_ERROR', 'Built-in core skills can be disabled but not deleted.', getRequestId(req));
      return;
    }
    store.skills = store.skills.filter((s) => s.manifest.id !== req.params.id);
    persistStoreNow();
    res.json({ ok: true });
  });

  app.get('/api/v1/briefing', (_req, res) => {
    const store = getStoreState();
    res.json({
      ok: true,
      briefing: getBriefingSnapshot(),
      preferences: {
        quiet_hours_start: store.settings.quiet_hours_start ?? 22,
        quiet_hours_end: store.settings.quiet_hours_end ?? 7,
        morning_briefing_enabled: store.settings.morning_briefing_enabled ?? true,
      },
      notifications: store.notifications,
    });
  });

  app.patch('/api/v1/briefing/preferences', (req, res) => {
    const patch: Record<string, unknown> = {};
    if (typeof req.body?.quiet_hours_start === 'number') {
      patch.quiet_hours_start = Math.max(0, Math.min(23, Math.round(req.body.quiet_hours_start)));
    }
    if (typeof req.body?.quiet_hours_end === 'number') {
      patch.quiet_hours_end = Math.max(0, Math.min(23, Math.round(req.body.quiet_hours_end)));
    }
    if (typeof req.body?.morning_briefing_enabled === 'boolean') {
      patch.morning_briefing_enabled = req.body.morning_briefing_enabled;
    }
    const updated = updateSettings(patch);
    res.json({
      ok: true,
      preferences: {
        quiet_hours_start: updated.quiet_hours_start,
        quiet_hours_end: updated.quiet_hours_end,
        morning_briefing_enabled: updated.morning_briefing_enabled,
      },
    });
  });

  app.post('/api/v1/notifications/:id/read', (req, res) => {
    const ok = markNotificationRead(req.params.id);
    if (!ok) {
      sendApiError(res, 404, 'NOT_FOUND', 'Notification not found.', getRequestId(req));
      return;
    }
    res.json({ ok: true });
  });
}
