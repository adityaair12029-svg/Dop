export type SkillPermission =
  | 'memory:read'
  | 'briefing:read'
  | 'commands:suggest'
  | 'browser:open_url'
  | 'notifications:create';

export const ALLOWED_SKILL_PERMISSIONS: ReadonlySet<SkillPermission> = new Set<SkillPermission>([
  'memory:read',
  'briefing:read',
  'commands:suggest',
  'browser:open_url',
  'notifications:create',
]);

export interface SkillManifest {
  id: string;
  name: string;
  version: string;
  author: string;
  description: string;
  permissions: SkillPermission[];
  triggerPhrases: string[];
  actionTemplate: {
    kind: 'open_url' | 'web_search' | 'prompt_template';
    target?: string;
    template?: string;
  };
}

export interface SkillValidationResult {
  valid: boolean;
  errors: string[];
  sanitized?: SkillManifest;
}

const UNSAFE_CODE_PATTERNS = [
  /\beval\s*\(/i,
  /\bnew\s+Function\b/i,
  /<script\b/i,
  /javascript:/i,
  /\bchild_process\b/i,
  /\bprocess\.env\b/i,
  /\bfetch\s*\(/i,
];

export function validateSkillManifest(raw: unknown): SkillValidationResult {
  const errors: string[] = [];
  if (!raw || typeof raw !== 'object') {
    return { valid: false, errors: ['Manifest must be a JSON object.'] };
  }

  const serialized = JSON.stringify(raw);
  for (const pattern of UNSAFE_CODE_PATTERNS) {
    if (pattern.test(serialized)) {
      return {
        valid: false,
        errors: ['Manifest contains disallowed dynamic execution or script pattern.'],
      };
    }
  }

  const obj = raw as Record<string, unknown>;
  const id = typeof obj.id === 'string' ? obj.id.trim() : '';
  const name = typeof obj.name === 'string' ? obj.name.trim() : '';
  const version = typeof obj.version === 'string' ? obj.version.trim() : '';
  const author = typeof obj.author === 'string' ? obj.author.trim() : '';
  const description = typeof obj.description === 'string' ? obj.description.trim() : '';

  if (!/^[a-z0-9][a-z0-9._-]{2,48}$/i.test(id)) {
    errors.push('Skill id must be 3-49 characters (letters, digits, dot, dash, underscore).');
  }
  if (name.length < 2 || name.length > 60) {
    errors.push('Skill name must be between 2 and 60 characters.');
  }
  if (!/^\d+\.\d+\.\d+$/.test(version)) {
    errors.push('Version must follow semver format (e.g. 1.0.0).');
  }
  if (!author) {
    errors.push('Author is required.');
  }
  if (description.length < 6 || description.length > 240) {
    errors.push('Description must be between 6 and 240 characters.');
  }

  const rawPerms = Array.isArray(obj.permissions) ? obj.permissions : [];
  const validPerms: SkillPermission[] = [];
  for (const p of rawPerms) {
    if (typeof p !== 'string' || !ALLOWED_SKILL_PERMISSIONS.has(p as SkillPermission)) {
      errors.push(`Unlisted skill permission: "${String(p)}".`);
    } else if (!validPerms.includes(p as SkillPermission)) {
      validPerms.push(p as SkillPermission);
    }
  }

  const triggers = Array.isArray(obj.triggerPhrases)
    ? obj.triggerPhrases.filter((t): t is string => typeof t === 'string' && t.trim().length >= 2)
    : [];
  if (triggers.length === 0) {
    errors.push('At least one trigger phrase is required.');
  }

  const tmpl = (obj.actionTemplate ?? {}) as Record<string, unknown>;
  const kind = tmpl.kind;
  if (kind !== 'open_url' && kind !== 'web_search' && kind !== 'prompt_template') {
    errors.push('actionTemplate.kind must be open_url, web_search, or prompt_template.');
  }
  if (kind === 'open_url') {
    const target = typeof tmpl.target === 'string' ? tmpl.target.trim() : '';
    if (!/^https?:\/\//i.test(target)) {
      errors.push('open_url skills require an explicit http:// or https:// target.');
    }
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    errors: [],
    sanitized: {
      id,
      name,
      version,
      author,
      description,
      permissions: validPerms,
      triggerPhrases: triggers.slice(0, 8),
      actionTemplate: {
        kind: kind as 'open_url' | 'web_search' | 'prompt_template',
        target: typeof tmpl.target === 'string' ? tmpl.target.trim().slice(0, 300) : undefined,
        template: typeof tmpl.template === 'string' ? tmpl.template.trim().slice(0, 500) : undefined,
      },
    },
  };
}

export interface SmartHomeEntity {
  entity_id: string;
  friendly_name: string;
  domain: string;
  state: string;
  last_changed: string;
  requires_confirmation: boolean;
}

const SENSITIVE_DOMAINS = new Set(['lock', 'alarm_control_panel', 'cover', 'siren']);

export function isSensitiveSmartHomeEntity(entityId: string): boolean {
  const domain = String(entityId || '').split('.')[0].toLowerCase();
  return SENSITIVE_DOMAINS.has(domain);
}

export function isSafeSmartHomeUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (host === '169.254.169.254' || host === 'metadata.google.internal') return false;
    return true;
  } catch {
    return false;
  }
}

export function isQuietHoursActive(
  nowHour: number,
  quietStartHour: number,
  quietEndHour: number
): boolean {
  if (quietStartHour === quietEndHour) return false;
  if (quietStartHour < quietEndHour) {
    return nowHour >= quietStartHour && nowHour < quietEndHour;
  }
  return nowHour >= quietStartHour || nowHour < quietEndHour;
}

export interface DailyBriefingSnapshot {
  generatedAt: string;
  greeting: string;
  pendingApprovalsCount: number;
  activeTasksCount: number;
  scheduledWorkflowsCount: number;
  connectedDevicesCount: number;
  unreadNotificationsCount: number;
  highlights: string[];
  quietHoursSuppressed: boolean;
}

export function buildDailyBriefing(params: {
  pendingApprovalsCount: number;
  activeTasksCount: number;
  scheduledWorkflowsCount: number;
  connectedDevicesCount: number;
  unreadNotificationsCount: number;
  memoriesCount: number;
  quietHoursActive: boolean;
  hour?: number;
}): DailyBriefingSnapshot {
  const h = params.hour ?? new Date().getHours();
  const greeting = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  const highlights: string[] = [];

  if (params.pendingApprovalsCount > 0) {
    highlights.push(
      `${params.pendingApprovalsCount} high-impact agent step(s) await your explicit approval.`
    );
  }
  if (params.activeTasksCount > 0) {
    highlights.push(`${params.activeTasksCount} autonomous task(s) are currently active.`);
  }
  if (params.scheduledWorkflowsCount > 0) {
    highlights.push(`${params.scheduledWorkflowsCount} scheduled workflow(s) enabled.`);
  }
  highlights.push(
    `${params.connectedDevicesCount} connected device(s) · ${params.memoriesCount} saved memory record(s).`
  );

  return {
    generatedAt: new Date().toISOString(),
    greeting,
    pendingApprovalsCount: params.pendingApprovalsCount,
    activeTasksCount: params.activeTasksCount,
    scheduledWorkflowsCount: params.scheduledWorkflowsCount,
    connectedDevicesCount: params.connectedDevicesCount,
    unreadNotificationsCount: params.unreadNotificationsCount,
    highlights,
    quietHoursSuppressed: params.quietHoursActive,
  };
}
