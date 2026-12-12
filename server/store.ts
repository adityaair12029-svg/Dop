import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { CustomAlias, DopeAction, DopePlatform } from '../src/shared/actions';
import type { AgentStepRecord } from '../src/shared/agentEngine';
import type { CommandExecutionRecord } from '../src/shared/commandRegistry';
import type { SkillManifest, SmartHomeEntity } from '../src/shared/ecosystem';
import type { ConnectorStatus, IntegrationProviderSpec } from '../src/shared/integrationsCatalog';
import type { AssistantPersonaPreset, VoiceProfileGender } from '../src/shared/voiceCatalog';
import type { EncryptedTokenBlob } from './integrations/vault';

export interface CommandHistoryItem {
  id: string;
  timestamp: string;
  raw_input: string;
  wake_word_detected: boolean;
  language_hint: string;
  action: DopeAction;
  spoken_response: string;
  status: 'executed' | 'awaiting_confirmation' | 'cancelled' | 'unsupported' | 'clarification' | 'error';
  ai_source: 'gemini' | 'offline_fallback';
  error_detail?: string;
}

export interface PairedDevice {
  id: string;
  name: string;
  platform: DopePlatform;
  os_version: string;
  status: 'connected' | 'disconnected';
  remote_control_approved: boolean;
  paired_at: string;
  last_seen: string;
  capabilities: string[];
}

export interface PendingPairing {
  code: string;
  device_name: string;
  platform: DopePlatform;
  created_at: number;
  expires_at: number;
}

export interface AssistantSettings {
  theme: 'light' | 'dark';
  language: 'auto' | 'en' | 'hi' | 'hinglish';
  wake_word_enabled: boolean;
  wake_word_engine: 'openwakeword' | 'porcupine' | 'web_speech';
  wake_word_sensitivity: number;
  voice_feedback_enabled: boolean;
  store_history: boolean;
  remote_execution_requires_approval: boolean;
  preferred_voice_uri?: string;
  preferred_mic_id?: string;
  voice_gender?: VoiceProfileGender;
  gemini_voice_name?: 'Kore' | 'Zephyr' | 'Charon' | 'Puck' | 'Fenrir';
  voice_personality?: AssistantPersonaPreset;
  assistant_name?: string;
  response_length?: 'concise' | 'balanced' | 'detailed';
  speech_rate?: number;
  speech_pitch?: number;
  tts_engine?: 'auto' | 'browser' | 'gemini_tts';
  quiet_hours_start?: number;
  quiet_hours_end?: number;
  morning_briefing_enabled?: boolean;
}

export interface ConversationTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  source?: string;
  actionName?: string;
}

export interface ConversationThread {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
  turns: ConversationTurn[];
}

export type AgentTaskStatus =
  | 'CREATED'
  | 'AWAITING_APPROVAL'
  | 'EXECUTING'
  | 'PAUSED'
  | 'COMPLETED'
  | 'COMPLETED_WITH_UNVERIFIED'
  | 'CANCELLED'
  | 'FAILED';

export interface AgentTaskEvent {
  id: string;
  timestamp: string;
  type: string;
  step_id?: string;
  message: string;
}

export interface AgentTaskRecord {
  id: string;
  objective: string;
  status: AgentTaskStatus;
  created_at: string;
  updated_at: string;
  steps: AgentStepRecord[];
  events: AgentTaskEvent[];
  result_summary?: string;
}

export interface ApprovalRecord {
  id: string;
  task_id: string;
  step_id: string;
  tool: string;
  args: Record<string, unknown>;
  args_hash: string;
  risk_level: 'low' | 'sensitive' | 'high_impact';
  summary: string;
  status: 'pending' | 'approved' | 'rejected' | 'consumed' | 'expired';
  created_at: string;
  expires_at: number;
  decided_at?: string;
}

export type MemoryCategory = 'preference' | 'project' | 'workflow' | 'task_summary' | 'note';

export interface MemoryRecord {
  id: string;
  category: MemoryCategory;
  title: string;
  content: string;
  tags: string[];
  pinned: boolean;
  source: 'user' | 'agent';
  created_at: string;
  updated_at: string;
}

export interface WorkflowStepTemplate {
  id: string;
  title: string;
  tool: string;
  args: Record<string, unknown>;
  dependsOn: string[];
}

export interface WorkflowRecord {
  id: string;
  name: string;
  description: string;
  steps: WorkflowStepTemplate[];
  schedule_interval_minutes: number;
  enabled: boolean;
  created_at: string;
  last_run_at?: string;
  next_run_at?: string;
}

export interface SkillRecord {
  manifest: SkillManifest;
  builtin: boolean;
  enabled: boolean;
  installed_at: string;
}

export interface SmartHomeState {
  provider: 'unconfigured' | 'home_assistant';
  base_url: string;
  last_sync_at?: string;
  last_error?: string;
  entities: SmartHomeEntity[];
}

export interface DeviceExecutionRecord {
  id: string;
  device_id: string;
  platform: DopePlatform;
  action: string;
  target?: string;
  status: 'CREATED' | 'EXECUTING' | 'VERIFYING' | 'COMPLETED' | 'UNVERIFIED' | 'FAILED';
  verification_note: string;
  timestamp: string;
}

export interface NotificationRecord {
  id: string;
  kind: 'briefing' | 'task' | 'approval' | 'device';
  title: string;
  body: string;
  read: boolean;
  created_at: string;
}

export interface StoredIntegrationConnection {
  providerId: string;
  status: ConnectorStatus;
  accountLabel?: string;
  scopes: string[];
  connectedAt?: string;
  lastSyncAt?: string;
  lastSyncCursor?: string;
  lastError?: string;
  encryptedSecret?: EncryptedTokenBlob;
}

export interface InstalledMarketplacePlugin {
  id: string;
  providerId: string;
  name: string;
  version: string;
  category: IntegrationProviderSpec['category'];
  enabled: boolean;
  permissions: string[];
  installedAt: string;
}

export interface RegisteredMcpServer {
  id: string;
  name: string;
  endpointUrl: string;
  transport: 'streamable_http';
  status: 'registered' | 'reachable' | 'error';
  toolsCount: number;
  tools: Array<{ name: string; description?: string }>;
  lastCheckedAt?: string;
  lastError?: string;
  createdAt: string;
}

export interface StoredOpenApiConnector {
  id: string;
  title: string;
  version: string;
  serverUrl: string;
  operations: Array<{
    id: string;
    method: string;
    path: string;
    summary: string;
    requiresApproval: boolean;
  }>;
  createdAt: string;
}

export interface WebhookEventLog {
  id: string;
  provider: string;
  eventType: string;
  verified: boolean;
  receivedAt: string;
  summary: string;
}

export interface ContinuitySnapshot {
  activeThreadId: string;
  activeTab: string;
  lastTarget?: string;
  lastApp?: string;
  lastDeviceId?: string;
  updatedAt: string;
}

export interface DopeStoreState {
  schemaVersion: number;
  history: CommandHistoryItem[];
  command_ledger: CommandExecutionRecord[];
  aliases: CustomAlias[];
  devices: PairedDevice[];
  pending_pairings: PendingPairing[];
  settings: AssistantSettings;
  conversations: ConversationThread[];
  agent_tasks: AgentTaskRecord[];
  approvals: ApprovalRecord[];
  memories: MemoryRecord[];
  workflows: WorkflowRecord[];
  smart_home: SmartHomeState;
  skills: SkillRecord[];
  device_executions: DeviceExecutionRecord[];
  notifications: NotificationRecord[];
  integration_connections: Record<string, StoredIntegrationConnection>;
  installed_plugins: InstalledMarketplacePlugin[];
  mcp_servers: RegisteredMcpServer[];
  openapi_connectors: StoredOpenApiConnector[];
  webhook_events: WebhookEventLog[];
  continuity: ContinuitySnapshot;
  usage_metrics: {
    gemini_requests: number;
    gemini_failures: number;
    total_tokens_estimated: number;
  };
}

const DATA_DIR = path.resolve(process.cwd(), '.dope-data');
const DATA_FILE = path.join(DATA_DIR, 'state.json');

const PAIRING_SECRET =
  process.env.DOPE_PAIRING_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

const DEFAULT_BUILTIN_SKILLS: SkillRecord[] = [
  {
    builtin: true,
    enabled: true,
    installed_at: new Date().toISOString(),
    manifest: {
      id: 'eldorado.focus.wiki',
      name: 'Quick Knowledge Lookup',
      version: '1.0.0',
      author: 'El Dorado Core',
      description: 'Open curated Wikipedia summaries directly from voice or agent queries.',
      permissions: ['browser:open_url', 'commands:suggest'],
      triggerPhrases: ['open wikipedia summary', 'research topic'],
      actionTemplate: { kind: 'web_search', template: 'wikipedia summary {{topic}}' },
    },
  },
  {
    builtin: true,
    enabled: true,
    installed_at: new Date().toISOString(),
    manifest: {
      id: 'eldorado.morning.briefing',
      name: 'Morning Overview Helper',
      version: '1.0.0',
      author: 'El Dorado Core',
      description: 'Summarize active tasks, workflows, and device connectivity cleanly.',
      permissions: ['memory:read', 'briefing:read', 'notifications:create'],
      triggerPhrases: ['give me my morning briefing', 'daily summary'],
      actionTemplate: {
        kind: 'prompt_template',
        template: 'Summarize my pending approvals, tasks, and workflows.',
      },
    },
  },
];

const DEFAULT_STATE: DopeStoreState = {
  schemaVersion: 3,
  history: [],
  command_ledger: [],
  aliases: [
    {
      id: 'alias-study',
      phrase: 'study mode',
      action: 'open_url',
      target: 'https://www.wikipedia.org',
      created_at: new Date().toISOString(),
    },
    {
      id: 'alias-watch',
      phrase: 'video time',
      action: 'open_url',
      target: 'https://www.youtube.com',
      created_at: new Date().toISOString(),
    },
  ],
  devices: [
    {
      id: 'dev-web-console',
      name: 'This Browser Session',
      platform: 'web',
      os_version: 'Web Speech & PDF Testbench',
      status: 'connected',
      remote_control_approved: true,
      paired_at: new Date().toISOString(),
      last_seen: new Date().toISOString(),
      capabilities: ['open_url', 'web_search', 'pdf_testbench', 'gmail_oauth', 'multimodal'],
    },
  ],
  pending_pairings: [],
  settings: {
    theme: 'dark',
    language: 'auto',
    wake_word_enabled: false,
    wake_word_engine: 'openwakeword',
    wake_word_sensitivity: 0.65,
    voice_feedback_enabled: true,
    store_history: true,
    remote_execution_requires_approval: true,
    voice_gender: 'female',
    gemini_voice_name: 'Kore',
    voice_personality: 'professional',
    assistant_name: 'ELDORADO X',
    response_length: 'balanced',
    speech_rate: 1.03,
    speech_pitch: 1.0,
    tts_engine: 'auto',
    quiet_hours_start: 22,
    quiet_hours_end: 7,
    morning_briefing_enabled: true,
  },
  conversations: [
    {
      id: 'conv-default',
      title: 'Primary Workspace Thread',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      turns: [],
    },
  ],
  agent_tasks: [],
  approvals: [],
  memories: [
    {
      id: 'mem-default-voice',
      category: 'preference',
      title: 'Multilingual Voice Mode',
      content: 'Supports English, Hindi (hi-IN), and Hinglish voice commands with explicit confirmation for high-impact tools.',
      tags: ['voice', 'multilingual'],
      pinned: true,
      source: 'user',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
  ],
  workflows: [
    {
      id: 'wf-morning-check',
      name: 'Workspace Readiness Check',
      description: 'Inspect connected devices and compile a live briefing without modifying external state.',
      steps: [
        {
          id: 'step-1',
          title: 'Inspect connected devices and capabilities',
          tool: 'list_devices',
          args: {},
          dependsOn: [],
        },
        {
          id: 'step-2',
          title: 'Build current daily briefing',
          tool: 'generate_briefing',
          args: { focus: 'Workspace readiness' },
          dependsOn: ['step-1'],
        },
      ],
      schedule_interval_minutes: 0,
      enabled: false,
      created_at: new Date().toISOString(),
    },
  ],
  smart_home: {
    provider: 'unconfigured',
    base_url: process.env.HOME_ASSISTANT_URL?.trim().replace(/\/+$/, '') || '',
    entities: [],
  },
  skills: structuredClone(DEFAULT_BUILTIN_SKILLS),
  device_executions: [],
  notifications: [],
  integration_connections: {},
  installed_plugins: [],
  mcp_servers: [],
  openapi_connectors: [],
  webhook_events: [],
  continuity: {
    activeThreadId: 'conv-default',
    activeTab: 'console',
    updatedAt: new Date().toISOString(),
  },
  usage_metrics: {
    gemini_requests: 0,
    gemini_failures: 0,
    total_tokens_estimated: 0,
  },
};

let cachedState: DopeStoreState | null = null;

function migrateStoreState(parsed: Partial<DopeStoreState>): DopeStoreState {
  return {
    schemaVersion: 3,
    history: Array.isArray(parsed.history) ? parsed.history : [],
    command_ledger: Array.isArray(parsed.command_ledger) ? parsed.command_ledger : [],
    aliases: Array.isArray(parsed.aliases) ? parsed.aliases : [...DEFAULT_STATE.aliases],
    devices: Array.isArray(parsed.devices) ? parsed.devices : [...DEFAULT_STATE.devices],
    pending_pairings: Array.isArray(parsed.pending_pairings) ? parsed.pending_pairings : [],
    settings: { ...DEFAULT_STATE.settings, ...(parsed.settings ?? {}) },
    conversations:
      Array.isArray(parsed.conversations) && parsed.conversations.length > 0
        ? parsed.conversations
        : structuredClone(DEFAULT_STATE.conversations),
    agent_tasks: Array.isArray(parsed.agent_tasks) ? parsed.agent_tasks : [],
    approvals: Array.isArray(parsed.approvals) ? parsed.approvals : [],
    memories: Array.isArray(parsed.memories) ? parsed.memories : structuredClone(DEFAULT_STATE.memories),
    workflows: Array.isArray(parsed.workflows) ? parsed.workflows : structuredClone(DEFAULT_STATE.workflows),
    smart_home:
      parsed.smart_home && typeof parsed.smart_home === 'object'
        ? {
            provider: parsed.smart_home.provider === 'home_assistant' ? 'home_assistant' : 'unconfigured',
            base_url: parsed.smart_home.base_url || '',
            last_sync_at: parsed.smart_home.last_sync_at,
            last_error: parsed.smart_home.last_error,
            entities: Array.isArray(parsed.smart_home.entities) ? parsed.smart_home.entities : [],
          }
        : structuredClone(DEFAULT_STATE.smart_home),
    skills:
      Array.isArray(parsed.skills) && parsed.skills.length > 0
        ? parsed.skills
        : structuredClone(DEFAULT_BUILTIN_SKILLS),
    device_executions: Array.isArray(parsed.device_executions) ? parsed.device_executions : [],
    notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
    integration_connections:
      parsed.integration_connections && typeof parsed.integration_connections === 'object'
        ? parsed.integration_connections
        : {},
    installed_plugins: Array.isArray(parsed.installed_plugins) ? parsed.installed_plugins : [],
    mcp_servers: Array.isArray(parsed.mcp_servers) ? parsed.mcp_servers : [],
    openapi_connectors: Array.isArray(parsed.openapi_connectors) ? parsed.openapi_connectors : [],
    webhook_events: Array.isArray(parsed.webhook_events) ? parsed.webhook_events : [],
    continuity:
      parsed.continuity && typeof parsed.continuity === 'object'
        ? parsed.continuity
        : structuredClone(DEFAULT_STATE.continuity),
    usage_metrics: parsed.usage_metrics ?? {
      gemini_requests: 0,
      gemini_failures: 0,
      total_tokens_estimated: 0,
    },
  };
}

function ensureStoreLoaded(): DopeStoreState {
  if (cachedState) {
    return cachedState;
  }
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<DopeStoreState>;
      const migrated = migrateStoreState(parsed);
      cachedState = migrated;
      if ((parsed.schemaVersion ?? 1) < 3) {
        persistStore(cachedState);
      }
      return cachedState;
    }
  } catch {
    // Fall back to default state if corrupted
  }
  cachedState = structuredClone(DEFAULT_STATE);
  persistStore(cachedState);
  return cachedState;
}

export function persistStoreNow(): void {
  if (cachedState) {
    persistStore(cachedState);
  }
}

function persistStore(state: DopeStoreState): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tempPath = `${DATA_FILE}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(state, null, 2), 'utf-8');
  fs.renameSync(tempPath, DATA_FILE);
}

export function redactSensitiveText(text: string): string {
  return text
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]')
    .replace(/AIza[0-9A-Za-z-_]{20,}/g, '[REDACTED_KEY]')
    .replace(/ghp_[0-9A-Za-z]{20,}/g, '[REDACTED_GITHUB_TOKEN]')
    .replace(/xox[baprs]-[0-9A-Za-z-]+/g, '[REDACTED_SLACK_TOKEN]');
}

export function getStoreState(): DopeStoreState {
  const state = ensureStoreLoaded();
  const now = Date.now();
  state.pending_pairings = state.pending_pairings.filter((p) => p.expires_at > now);
  for (const ap of state.approvals) {
    if (ap.status === 'pending' && ap.expires_at <= now) {
      ap.status = 'expired';
    }
  }
  return state;
}

export function addCommandExecutionRecord(record: CommandExecutionRecord): void {
  const state = ensureStoreLoaded();
  state.command_ledger.unshift({
    ...record,
    rawInput: redactSensitiveText(record.rawInput),
    spokenResponse: redactSensitiveText(record.spokenResponse),
  });
  state.command_ledger = state.command_ledger.slice(0, 120);
  persistStore(state);
}

export function addHistoryEntry(entry: CommandHistoryItem): void {
  const state = ensureStoreLoaded();
  if (!state.settings.store_history) {
    return;
  }
  const safeEntry: CommandHistoryItem = {
    ...entry,
    raw_input: redactSensitiveText(entry.raw_input),
    spoken_response: redactSensitiveText(entry.spoken_response),
    error_detail: entry.error_detail ? redactSensitiveText(entry.error_detail) : undefined,
  };
  state.history.unshift(safeEntry);
  state.history = state.history.slice(0, 100);
  persistStore(state);
}

export function updateHistoryStatus(
  id: string,
  status: CommandHistoryItem['status'],
  spoken_response?: string
): CommandHistoryItem | null {
  const state = ensureStoreLoaded();
  const found = state.history.find((h) => h.id === id);
  if (!found) {
    return null;
  }
  found.status = status;
  if (spoken_response) {
    found.spoken_response = redactSensitiveText(spoken_response);
  }
  persistStore(state);
  return found;
}

export function clearHistory(): void {
  const state = ensureStoreLoaded();
  state.history = [];
  state.command_ledger = [];
  persistStore(state);
}

export function appendConversationTurn(
  conversationId: string,
  turn: Omit<ConversationTurn, 'id' | 'timestamp'>
): ConversationThread {
  const state = ensureStoreLoaded();
  let conv = state.conversations.find((c) => c.id === conversationId);
  if (!conv) {
    conv = {
      id: conversationId || `conv-${crypto.randomUUID().slice(0, 8)}`,
      title: turn.role === 'user' ? turn.text.slice(0, 48) : 'Conversation',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      turns: [],
    };
    state.conversations.unshift(conv);
  }
  if (conv.turns.length === 0 && turn.role === 'user' && conv.id !== 'conv-default') {
    conv.title = turn.text.slice(0, 48);
  }
  conv.turns.push({
    ...turn,
    id: `turn-${crypto.randomUUID().slice(0, 8)}`,
    text: redactSensitiveText(turn.text),
    timestamp: new Date().toISOString(),
  });
  conv.turns = conv.turns.slice(-60);
  conv.updated_at = new Date().toISOString();
  state.conversations = state.conversations.slice(0, 25);
  persistStore(state);
  return conv;
}

export function createConversation(title?: string): ConversationThread {
  const state = ensureStoreLoaded();
  const thread: ConversationThread = {
    id: `conv-${crypto.randomUUID().slice(0, 8)}`,
    title: (title || 'New Conversation').trim().slice(0, 64),
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    turns: [],
  };
  state.conversations.unshift(thread);
  state.conversations = state.conversations.slice(0, 25);
  persistStore(state);
  return thread;
}

export function deleteConversation(id: string): boolean {
  if (id === 'conv-default') return false;
  const state = ensureStoreLoaded();
  const before = state.conversations.length;
  state.conversations = state.conversations.filter((c) => c.id !== id);
  if (state.conversations.length !== before) {
    persistStore(state);
    return true;
  }
  return false;
}

export function recordGeminiUsage(success: boolean, estimatedTokens = 0): void {
  const state = ensureStoreLoaded();
  state.usage_metrics.gemini_requests += 1;
  if (!success) state.usage_metrics.gemini_failures += 1;
  state.usage_metrics.total_tokens_estimated += Math.max(0, estimatedTokens);
  persistStore(state);
}

export function addCustomAlias(alias: Omit<CustomAlias, 'id' | 'created_at'>): CustomAlias {
  const state = ensureStoreLoaded();
  const created: CustomAlias = {
    ...alias,
    id: `alias-${crypto.randomUUID().slice(0, 8)}`,
    created_at: new Date().toISOString(),
  };
  state.aliases.unshift(created);
  persistStore(state);
  return created;
}

export function deleteCustomAlias(id: string): boolean {
  const state = ensureStoreLoaded();
  const before = state.aliases.length;
  state.aliases = state.aliases.filter((a) => a.id !== id);
  if (state.aliases.length !== before) {
    persistStore(state);
    return true;
  }
  return false;
}

export function createPairingSession(device_name: string, platform: DopePlatform): PendingPairing {
  const state = ensureStoreLoaded();
  const code = String(crypto.randomInt(100000, 999999));
  const now = Date.now();
  const pending: PendingPairing = {
    code,
    device_name: device_name.trim().slice(0, 60),
    platform,
    created_at: now,
    expires_at: now + 5 * 60 * 1000,
  };
  state.pending_pairings = state.pending_pairings.filter((p) => p.expires_at > now);
  state.pending_pairings.push(pending);
  persistStore(state);
  return pending;
}

export function completePairingSession(
  code: string,
  os_version?: string
): { device: PairedDevice; device_token: string } | null {
  const state = ensureStoreLoaded();
  const now = Date.now();
  const idx = state.pending_pairings.findIndex((p) => p.code === code.trim() && p.expires_at > now);
  if (idx === -1) {
    return null;
  }
  const pending = state.pending_pairings[idx];
  state.pending_pairings.splice(idx, 1);

  const id = `dev-${crypto.randomUUID().slice(0, 8)}`;
  const capabilitiesMap: Record<DopePlatform, string[]> = {
    windows: ['open_app', 'window_controls', 'pdf_uia', 'volume', 'openwakeword', 'approved_dirs'],
    macos: ['open_app', 'applescript_ax', 'pdf_shortcuts', 'volume', 'approved_dirs'],
    linux: ['open_app', 'x11_atspi', 'xdg_portal', 'volume', 'approved_dirs'],
    android: ['foreground_mic', 'app_launch', 'media_session'],
    ios: ['app_intents', 'siri_shortcuts', 'widgets'],
    browser_extension: ['tabs', 'scroll', 'zoom', 'browser_pdf', 'native_messaging'],
    web: ['web_speech', 'pdf_testbench', 'gmail_oauth', 'multimodal'],
  };

  const device: PairedDevice = {
    id,
    name: pending.device_name,
    platform: pending.platform,
    os_version: os_version?.trim() || `${pending.platform} companion`,
    status: 'connected',
    remote_control_approved: !state.settings.remote_execution_requires_approval,
    paired_at: new Date().toISOString(),
    last_seen: new Date().toISOString(),
    capabilities: capabilitiesMap[pending.platform] ?? [],
  };

  state.devices.push(device);
  persistStore(state);

  const device_token = crypto
    .createHmac('sha256', PAIRING_SECRET)
    .update(`${device.id}:${device.paired_at}`)
    .digest('hex');

  return { device, device_token };
}

export function updateDevice(
  id: string,
  patch: Partial<Pick<PairedDevice, 'name' | 'status' | 'remote_control_approved'>>
): PairedDevice | null {
  const state = ensureStoreLoaded();
  const dev = state.devices.find((d) => d.id === id);
  if (!dev) {
    return null;
  }
  if (typeof patch.name === 'string' && patch.name.trim()) {
    dev.name = patch.name.trim().slice(0, 60);
  }
  if (patch.status === 'connected' || patch.status === 'disconnected') {
    dev.status = patch.status;
  }
  if (typeof patch.remote_control_approved === 'boolean') {
    dev.remote_control_approved = patch.remote_control_approved;
  }
  dev.last_seen = new Date().toISOString();
  persistStore(state);
  return dev;
}

export function deleteDevice(id: string): boolean {
  const state = ensureStoreLoaded();
  if (id === 'dev-web-console') {
    return false;
  }
  const before = state.devices.length;
  state.devices = state.devices.filter((d) => d.id !== id);
  if (state.devices.length !== before) {
    persistStore(state);
    return true;
  }
  return false;
}

export function updateSettings(patch: Partial<AssistantSettings>): AssistantSettings {
  const state = ensureStoreLoaded();
  state.settings = {
    ...state.settings,
    ...patch,
    wake_word_sensitivity:
      typeof patch.wake_word_sensitivity === 'number'
        ? Math.min(1, Math.max(0.1, patch.wake_word_sensitivity))
        : state.settings.wake_word_sensitivity,
    speech_rate:
      typeof patch.speech_rate === 'number'
        ? Math.min(1.6, Math.max(0.7, patch.speech_rate))
        : state.settings.speech_rate,
    speech_pitch:
      typeof patch.speech_pitch === 'number'
        ? Math.min(1.3, Math.max(0.75, patch.speech_pitch))
        : state.settings.speech_pitch,
  };
  persistStore(state);
  return state.settings;
}

export function addMemory(input: {
  category: MemoryCategory;
  title: string;
  content: string;
  tags?: string[];
  pinned?: boolean;
  source?: 'user' | 'agent';
}): MemoryRecord {
  const state = ensureStoreLoaded();
  const now = new Date().toISOString();
  const record: MemoryRecord = {
    id: `mem-${crypto.randomUUID().slice(0, 8)}`,
    category: input.category,
    title: redactSensitiveText(input.title.trim().slice(0, 96)),
    content: redactSensitiveText(input.content.trim().slice(0, 1200)),
    tags: (input.tags ?? []).map((t) => t.trim().slice(0, 24)).filter(Boolean).slice(0, 8),
    pinned: Boolean(input.pinned),
    source: input.source ?? 'user',
    created_at: now,
    updated_at: now,
  };
  state.memories.unshift(record);
  state.memories = state.memories.slice(0, 200);
  persistStore(state);
  return record;
}

export function updateMemory(
  id: string,
  patch: Partial<Pick<MemoryRecord, 'category' | 'title' | 'content' | 'tags' | 'pinned'>>
): MemoryRecord | null {
  const state = ensureStoreLoaded();
  const mem = state.memories.find((m) => m.id === id);
  if (!mem) return null;
  if (patch.category) mem.category = patch.category;
  if (typeof patch.title === 'string' && patch.title.trim()) {
    mem.title = redactSensitiveText(patch.title.trim().slice(0, 96));
  }
  if (typeof patch.content === 'string' && patch.content.trim()) {
    mem.content = redactSensitiveText(patch.content.trim().slice(0, 1200));
  }
  if (Array.isArray(patch.tags)) {
    mem.tags = patch.tags.map((t) => t.trim().slice(0, 24)).filter(Boolean).slice(0, 8);
  }
  if (typeof patch.pinned === 'boolean') mem.pinned = patch.pinned;
  mem.updated_at = new Date().toISOString();
  persistStore(state);
  return mem;
}

export function deleteMemory(id: string): boolean {
  const state = ensureStoreLoaded();
  const before = state.memories.length;
  state.memories = state.memories.filter((m) => m.id !== id);
  if (state.memories.length !== before) {
    persistStore(state);
    return true;
  }
  return false;
}

export function addNotification(input: Omit<NotificationRecord, 'id' | 'read' | 'created_at'>): NotificationRecord {
  const state = ensureStoreLoaded();
  const item: NotificationRecord = {
    ...input,
    id: `notif-${crypto.randomUUID().slice(0, 8)}`,
    read: false,
    created_at: new Date().toISOString(),
  };
  state.notifications.unshift(item);
  state.notifications = state.notifications.slice(0, 60);
  persistStore(state);
  return item;
}

export function markNotificationRead(id: string): boolean {
  const state = ensureStoreLoaded();
  const item = state.notifications.find((n) => n.id === id);
  if (!item) return false;
  item.read = true;
  persistStore(state);
  return true;
}

export function logDeviceExecution(
  input: Omit<DeviceExecutionRecord, 'id' | 'timestamp'>
): DeviceExecutionRecord {
  const state = ensureStoreLoaded();
  const rec: DeviceExecutionRecord = {
    ...input,
    id: `exec-${crypto.randomUUID().slice(0, 8)}`,
    timestamp: new Date().toISOString(),
  };
  state.device_executions.unshift(rec);
  state.device_executions = state.device_executions.slice(0, 80);
  persistStore(state);
  return rec;
}
