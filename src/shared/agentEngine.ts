import { ALLOWLISTED_ACTIONS, CONSEQUENTIAL_ACTIONS, type ActionName, type DopePlatform } from './actions';

export type ToolRiskLevel = 'low' | 'sensitive' | 'high_impact';

export interface AgentToolDefinition {
  name: string;
  description: string;
  risk: ToolRiskLevel;
  requiresApproval: boolean;
  supportedPlatforms: DopePlatform[];
  parameterKeys: string[];
}

export const AGENT_TOOL_REGISTRY: Readonly<Record<string, AgentToolDefinition>> = {
  search_web: {
    name: 'search_web',
    description: 'Open or prepare a web search query safely via HTTPS.',
    risk: 'low',
    requiresApproval: false,
    supportedPlatforms: ['web', 'browser_extension', 'windows', 'macos', 'linux', 'android', 'ios'],
    parameterKeys: ['query'],
  },
  open_url: {
    name: 'open_url',
    description: 'Open a verified http/https URL in browser.',
    risk: 'low',
    requiresApproval: false,
    supportedPlatforms: ['web', 'browser_extension', 'windows', 'macos', 'linux', 'android', 'ios'],
    parameterKeys: ['url'],
  },
  read_memory: {
    name: 'read_memory',
    description: 'Search stored personal preferences, project notes, and workflow context.',
    risk: 'low',
    requiresApproval: false,
    supportedPlatforms: ['web', 'browser_extension', 'windows', 'macos', 'linux', 'android', 'ios'],
    parameterKeys: ['query', 'category'],
  },
  save_memory: {
    name: 'save_memory',
    description: 'Save a structured user-visible memory note or task summary.',
    risk: 'sensitive',
    requiresApproval: false,
    supportedPlatforms: ['web', 'browser_extension', 'windows', 'macos', 'linux', 'android', 'ios'],
    parameterKeys: ['category', 'title', 'content'],
  },
  read_emails: {
    name: 'read_emails',
    description: 'Fetch recent Gmail inbox summaries when OAuth scope is authorized.',
    risk: 'sensitive',
    requiresApproval: false,
    supportedPlatforms: ['web', 'browser_extension', 'windows', 'macos', 'linux', 'android', 'ios'],
    parameterKeys: ['maxResults'],
  },
  send_email: {
    name: 'send_email',
    description: 'Send an outbound email via Gmail API (requires explicit user approval).',
    risk: 'high_impact',
    requiresApproval: true,
    supportedPlatforms: ['web', 'browser_extension', 'windows', 'macos', 'linux', 'android', 'ios'],
    parameterKeys: ['to', 'subject', 'body'],
  },
  list_devices: {
    name: 'list_devices',
    description: 'Inspect connected devices and platform capability readiness.',
    risk: 'low',
    requiresApproval: false,
    supportedPlatforms: ['web', 'browser_extension', 'windows', 'macos', 'linux', 'android', 'ios'],
    parameterKeys: [],
  },
  smart_home_control: {
    name: 'smart_home_control',
    description: 'Send a validated service command to a configured Home Assistant entity.',
    risk: 'high_impact',
    requiresApproval: true,
    supportedPlatforms: ['web', 'browser_extension', 'windows', 'macos', 'linux', 'android', 'ios'],
    parameterKeys: ['entity_id', 'service', 'domain'],
  },
  delete_file: {
    name: 'delete_file',
    description: 'Delete a file inside an approved desktop folder (requires approval).',
    risk: 'high_impact',
    requiresApproval: true,
    supportedPlatforms: ['windows', 'macos', 'linux'],
    parameterKeys: ['path'],
  },
  system_power: {
    name: 'system_power',
    description: 'Shutdown, restart, or sleep connected desktop device (requires approval).',
    risk: 'high_impact',
    requiresApproval: true,
    supportedPlatforms: ['windows', 'macos', 'linux'],
    parameterKeys: ['power_action'],
  },
  generate_briefing: {
    name: 'generate_briefing',
    description: 'Synthesize a clean daily briefing from active tasks, workflows, and devices.',
    risk: 'low',
    requiresApproval: false,
    supportedPlatforms: ['web', 'browser_extension', 'windows', 'macos', 'linux', 'android', 'ios'],
    parameterKeys: ['focus'],
  },
};

export function classifyToolRisk(toolName: string): {
  known: boolean;
  risk: ToolRiskLevel;
  requiresApproval: boolean;
} {
  const def = AGENT_TOOL_REGISTRY[toolName];
  if (def) {
    return {
      known: true,
      risk: def.risk,
      requiresApproval: def.requiresApproval || def.risk === 'high_impact',
    };
  }
  if (ALLOWLISTED_ACTIONS.has(toolName as ActionName)) {
    const high = CONSEQUENTIAL_ACTIONS.has(toolName as ActionName);
    return {
      known: true,
      risk: high ? 'high_impact' : 'low',
      requiresApproval: high,
    };
  }
  return {
    known: false,
    risk: 'high_impact',
    requiresApproval: true,
  };
}

export type AgentStepStatus =
  | 'CREATED'
  | 'AWAITING_APPROVAL'
  | 'EXECUTING'
  | 'VERIFYING'
  | 'COMPLETED'
  | 'UNVERIFIED'
  | 'FAILED'
  | 'PAUSED'
  | 'CANCELLED'
  | 'SKIPPED';

export interface AgentPlanStepInput {
  id: string;
  title: string;
  tool: string;
  args: Record<string, unknown>;
  dependsOn: string[];
}

export interface AgentStepRecord extends AgentPlanStepInput {
  risk: ToolRiskLevel;
  requiresApproval: boolean;
  argsHash: string;
  status: AgentStepStatus;
  attempts: number;
  resultSummary?: string;
  verificationNote?: string;
  error?: string;
  startedAt?: string;
  completedAt?: string;
}

export interface DagValidationResult {
  valid: boolean;
  errors: string[];
  topologicalOrder: string[];
}

export const MAX_AGENT_PLAN_STEPS = 15;

export function canonicalizeArgs(args: Record<string, unknown> | undefined): string {
  if (!args || typeof args !== 'object') return '{}';
  const sortValue = (val: unknown): unknown => {
    if (Array.isArray(val)) return val.map(sortValue);
    if (val && typeof val === 'object') {
      const entries = Object.entries(val as Record<string, unknown>).sort(([a], [b]) =>
        a.localeCompare(b)
      );
      return Object.fromEntries(entries.map(([k, v]) => [k, sortValue(v)]));
    }
    return val;
  };
  return JSON.stringify(sortValue(args));
}

export function computeArgsHash(toolName: string, args: Record<string, unknown> | undefined): string {
  const payload = `${toolName}:${canonicalizeArgs(args)}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < payload.length; i++) {
    const ch = payload.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

export function validatePlanDag(steps: AgentPlanStepInput[]): DagValidationResult {
  const errors: string[] = [];
  if (!Array.isArray(steps) || steps.length === 0) {
    return { valid: false, errors: ['Agent plan must include at least 1 step.'], topologicalOrder: [] };
  }
  if (steps.length > MAX_AGENT_PLAN_STEPS) {
    return {
      valid: false,
      errors: [`Agent plan exceeds maximum step budget (${MAX_AGENT_PLAN_STEPS}).`],
      topologicalOrder: [],
    };
  }

  const byId = new Map<string, AgentPlanStepInput>();
  for (const step of steps) {
    const id = String(step.id || '').trim();
    if (!id) {
      errors.push('Every step requires a non-empty id.');
      continue;
    }
    if (byId.has(id)) {
      errors.push(`Duplicate step id "${id}".`);
      continue;
    }
    if (!AGENT_TOOL_REGISTRY[step.tool]) {
      errors.push(`Unknown or unlisted tool "${step.tool}" on step "${id}".`);
    }
    if (
      step.tool === 'open_url' &&
      typeof step.args?.url === 'string' &&
      !/^https?:\/\//i.test(step.args.url)
    ) {
      errors.push(`Unsafe URL scheme rejected in step "${id}".`);
    }
    byId.set(id, step);
  }

  const inDegree = new Map<string, number>();
  const children = new Map<string, string[]>();
  for (const id of byId.keys()) {
    inDegree.set(id, 0);
    children.set(id, []);
  }

  for (const step of byId.values()) {
    const deps = Array.isArray(step.dependsOn) ? step.dependsOn : [];
    for (const dep of deps) {
      if (dep === step.id) {
        errors.push(`Step "${step.id}" cannot depend on itself.`);
        continue;
      }
      if (!byId.has(dep)) {
        errors.push(`Step "${step.id}" depends on unknown step "${dep}".`);
        continue;
      }
      children.get(dep)!.push(step.id);
      inDegree.set(step.id, (inDegree.get(step.id) ?? 0) + 1);
    }
  }

  const queue: string[] = [];
  for (const [id, deg] of inDegree.entries()) {
    if (deg === 0) queue.push(id);
  }

  const topologicalOrder: string[] = [];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    topologicalOrder.push(cur);
    for (const next of children.get(cur) ?? []) {
      const nextDeg = (inDegree.get(next) ?? 0) - 1;
      inDegree.set(next, nextDeg);
      if (nextDeg === 0) queue.push(next);
    }
  }

  if (topologicalOrder.length !== byId.size) {
    errors.push('Circular dependency detected in agent plan DAG.');
  }

  return {
    valid: errors.length === 0,
    errors,
    topologicalOrder,
  };
}

export interface ApprovalGrant {
  id: string;
  task_id: string;
  step_id: string;
  args_hash: string;
  status: 'pending' | 'approved' | 'rejected' | 'consumed' | 'expired';
  expires_at: number;
}

export function verifyApprovalGrant(
  grant: ApprovalGrant | undefined,
  taskId: string,
  stepId: string,
  currentArgsHash: string,
  now = Date.now()
): { valid: boolean; reason?: string } {
  if (!grant) {
    return { valid: false, reason: 'No matching approval record found.' };
  }
  if (grant.task_id !== taskId || grant.step_id !== stepId) {
    return { valid: false, reason: 'Approval grant does not match this task or step.' };
  }
  if (grant.status === 'consumed') {
    return { valid: false, reason: 'Approval grant has already been used (single-use).' };
  }
  if (grant.status !== 'approved') {
    return { valid: false, reason: `Approval status is "${grant.status}".` };
  }
  if (grant.expires_at <= now) {
    return { valid: false, reason: 'Approval grant has expired; request fresh confirmation.' };
  }
  if (grant.args_hash !== currentArgsHash) {
    return { valid: false, reason: 'Step arguments changed after approval; re-approval required.' };
  }
  return { valid: true };
}

export function wrapUntrustedData(source: string, content: string): string {
  const safeSource = source.replace(/[^a-zA-Z0-9_.:-]/g, '_').slice(0, 48);
  const scrubbed = String(content || '')
    .replace(/<\/?untrusted_data[^>]*>/gi, '')
    .replace(/\u0000/g, '')
    .slice(0, 4000);
  return `<untrusted_data source="${safeSource}">\n${scrubbed}\n</untrusted_data>`;
}

export function buildDeterministicPlan(objective: string): AgentPlanStepInput[] {
  const clean = objective.trim();
  const lower = clean.toLowerCase();
  const steps: AgentPlanStepInput[] = [
    {
      id: 'step-1',
      title: 'Check saved user memory and workspace context',
      tool: 'read_memory',
      args: { query: clean.slice(0, 120) },
      dependsOn: [],
    },
  ];

  let prevId = 'step-1';

  const emailMatch = clean.match(/\b([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})\b/);
  if (/\b(?:send|email|mail)\b/i.test(lower) && emailMatch) {
    steps.push({
      id: 'step-2',
      title: `Send email to ${emailMatch[1]} (approval gated)`,
      tool: 'send_email',
      args: {
        to: emailMatch[1],
        subject: 'El Dorado Autonomous Task Update',
        body: clean,
      },
      dependsOn: [prevId],
    });
    prevId = 'step-2';
  } else if (/\b(?:email|inbox|gmail|mail)\b/i.test(lower)) {
    steps.push({
      id: 'step-2',
      title: 'Review recent inbox context',
      tool: 'read_emails',
      args: { maxResults: 5 },
      dependsOn: [prevId],
    });
    prevId = 'step-2';
  } else if (/\b(?:device|devices|companion|status)\b/i.test(lower)) {
    steps.push({
      id: 'step-2',
      title: 'Inspect connected devices and capabilities',
      tool: 'list_devices',
      args: {},
      dependsOn: [prevId],
    });
    prevId = 'step-2';
  } else if (/\b(?:smart home|light|lock|thermostat|switch|home assistant)\b/i.test(lower)) {
    steps.push({
      id: 'step-2',
      title: 'Verify Home Assistant control request (approval gated)',
      tool: 'smart_home_control',
      args: { entity_id: 'light.office', domain: 'homeassistant', service: 'toggle' },
      dependsOn: [prevId],
    });
    prevId = 'step-2';
  } else if (/\b(?:briefing|morning|summary|overview|plan)\b/i.test(lower)) {
    steps.push({
      id: 'step-2',
      title: 'Generate real-state daily briefing',
      tool: 'generate_briefing',
      args: { focus: clean.slice(0, 100) },
      dependsOn: [prevId],
    });
    prevId = 'step-2';
  } else {
    steps.push({
      id: 'step-2',
      title: 'Prepare structured research query',
      tool: 'search_web',
      args: { query: clean.slice(0, 140) },
      dependsOn: [prevId],
    });
    prevId = 'step-2';
  }

  const finalId = `step-${steps.length + 1}`;
  steps.push({
    id: finalId,
    title: 'Record verified task summary to memory',
    tool: 'save_memory',
    args: {
      category: 'task_summary',
      title: clean.slice(0, 64),
      content: `Completed planned execution for objective: ${clean.slice(0, 200)}`,
    },
    dependsOn: [prevId],
  });

  return steps;
}
