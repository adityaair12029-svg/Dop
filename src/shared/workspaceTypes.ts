import type { DopePlatform } from './actions';
import type { AgentStepRecord } from './agentEngine';
import type { SkillManifest, SmartHomeEntity } from './ecosystem';

export type MemoryCategory = 'preference' | 'project' | 'workflow' | 'task_summary' | 'note';

export interface ConversationTurnItem {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  source?: string;
  actionName?: string;
}

export interface ConversationThreadItem {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
  turns: ConversationTurnItem[];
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

export interface AgentTaskEventItem {
  id: string;
  timestamp: string;
  type: string;
  step_id?: string;
  message: string;
}

export interface AgentTaskItem {
  id: string;
  objective: string;
  status: AgentTaskStatus;
  created_at: string;
  updated_at: string;
  steps: AgentStepRecord[];
  events: AgentTaskEventItem[];
  result_summary?: string;
}

export interface ApprovalItem {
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

export interface MemoryItem {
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

export interface WorkflowStepTemplateItem {
  id: string;
  title: string;
  tool: string;
  args: Record<string, unknown>;
  dependsOn: string[];
}

export interface WorkflowItem {
  id: string;
  name: string;
  description: string;
  steps: WorkflowStepTemplateItem[];
  schedule_interval_minutes: number;
  enabled: boolean;
  created_at: string;
  last_run_at?: string;
  next_run_at?: string;
}

export interface SkillItem {
  manifest: SkillManifest;
  builtin: boolean;
  enabled: boolean;
  installed_at: string;
}

export interface SmartHomeStatusSnapshot {
  provider: 'unconfigured' | 'home_assistant';
  base_url: string;
  last_sync_at?: string;
  last_error?: string;
  entities: SmartHomeEntity[];
}

export interface DeviceExecutionItem {
  id: string;
  device_id: string;
  platform: DopePlatform;
  action: string;
  target?: string;
  status: 'CREATED' | 'EXECUTING' | 'VERIFYING' | 'COMPLETED' | 'UNVERIFIED' | 'FAILED';
  verification_note: string;
  timestamp: string;
}

export interface NotificationItem {
  id: string;
  kind: 'briefing' | 'task' | 'approval' | 'device';
  title: string;
  body: string;
  read: boolean;
  created_at: string;
}
