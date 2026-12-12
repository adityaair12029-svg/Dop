import React, { useState } from 'react';
import {
  Bot,
  CalendarClock,
  Check,
  Pause,
  Play,
  ShieldAlert,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import type { AgentTaskItem, ApprovalItem, WorkflowItem } from '../shared/workspaceTypes';

interface AgentWorkspaceProps {
  tasks: AgentTaskItem[];
  approvals: ApprovalItem[];
  workflows: WorkflowItem[];
  onRunGoal: (objective: string) => Promise<void>;
  onDecideApproval: (approvalId: string, decision: 'approve' | 'reject') => Promise<void>;
  onControlTask: (taskId: string, action: 'pause' | 'resume' | 'cancel') => Promise<void>;
  onCreateWorkflow: (name: string, objective: string, intervalMinutes: number) => Promise<void>;
  onRunWorkflow: (workflowId: string) => Promise<void>;
  onDeleteWorkflow: (workflowId: string) => Promise<void>;
}

const SAMPLE_GOALS = [
  'Summarize my morning schedule and save a quick note',
  'Draft and send status email to alex@example.com',
  'Search TypeScript 5.8 release notes and store summary',
];

export const AgentWorkspace: React.FC<AgentWorkspaceProps> = ({
  tasks,
  approvals,
  workflows,
  onRunGoal,
  onDecideApproval,
  onControlTask,
  onCreateWorkflow,
  onRunWorkflow,
  onDeleteWorkflow,
}) => {
  const [goalInput, setGoalInput] = useState('');
  const [busyGoal, setBusyGoal] = useState(false);

  const [wfName, setWfName] = useState('');
  const [wfGoal, setWfGoal] = useState('');
  const [wfInterval, setWfInterval] = useState(60);
  const [busyWf, setBusyWf] = useState(false);

  const pendingApprovals = approvals.filter((a) => a.status === 'pending');

  const handleGoalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!goalInput.trim() || busyGoal) return;
    setBusyGoal(true);
    try {
      await onRunGoal(goalInput.trim());
      setGoalInput('');
    } finally {
      setBusyGoal(false);
    }
  };

  const handleWorkflowSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wfName.trim() || !wfGoal.trim() || busyWf) return;
    setBusyWf(true);
    try {
      await onCreateWorkflow(wfName.trim(), wfGoal.trim(), wfInterval);
      setWfName('');
      setWfGoal('');
    } finally {
      setBusyWf(false);
    }
  };

  return (
    <div className="space-y-8 ag-animate-in">
      <div className="border-b border-black/10 dark:border-white/[0.08] pb-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#0A0A0C] dark:text-white">
            Autonomous Agent &amp; Workflows
          </h1>
          <p className="text-sm text-[#5F6368] dark:text-neutral-400 mt-0.5">
            DAG-validated task execution with argument-bound single-use approvals and scheduled automations.
          </p>
        </div>
        <div className="text-xs font-mono tabular-nums text-[#5F6368] dark:text-neutral-400">
          {pendingApprovals.length} pending approvals · {tasks.length} tasks · {workflows.length} workflows
        </div>
      </div>

      {/* Goal Composer */}
      <section className="rounded-2xl border border-black/10 dark:border-white/[0.08] bg-[#F7F8FA] dark:bg-[#0D0D10] p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Bot className="w-4 h-4 text-[#2F75C3] dark:text-[#2F71E3]" />
          <h2 className="text-base font-semibold text-[#0A0A0C] dark:text-white">
            Run Multi-Step Agent Goal
          </h2>
        </div>

        <form onSubmit={handleGoalSubmit} className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            aria-label="Agent goal input"
            value={goalInput}
            onChange={(e) => setGoalInput(e.target.value)}
            placeholder='Describe a multi-step goal (e.g. "Draft and send status email to alex@example.com")'
            className="flex-1 rounded-xl border border-black/10 dark:border-white/15 bg-white dark:bg-[#070708] px-4 py-2.5 text-sm text-[#0A0A0C] dark:text-white focus:outline-none focus:border-[#2F71E3]"
          />
          <button
            type="submit"
            disabled={busyGoal || !goalInput.trim()}
            className="px-5 py-2.5 rounded-full bg-[#2F75C3] dark:bg-[#2F71E3] text-white text-xs font-semibold hover:opacity-90 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {busyGoal ? 'Planning DAG...' : 'Execute Goal'}
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-2">
          {SAMPLE_GOALS.map((sample) => (
            <button
              key={sample}
              type="button"
              onClick={() => setGoalInput(sample)}
              className="px-3 py-1 rounded-full border border-black/10 dark:border-white/10 text-[11px] text-[#5F6368] dark:text-neutral-300 hover:border-[#2F71E3] hover:text-[#0A0A0C] dark:hover:text-white cursor-pointer"
            >
              {sample}
            </button>
          ))}
        </div>
      </section>

      {/* Pending Human Approvals */}
      {pendingApprovals.length > 0 && (
        <section
          data-testid="agent-pending-approvals"
          className="rounded-2xl border border-amber-500/35 bg-amber-500/[0.06] p-6 space-y-4"
        >
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <h2 className="text-base font-semibold text-[#0A0A0C] dark:text-white">
              Pending High-Impact Approvals ({pendingApprovals.length})
            </h2>
          </div>

          <div className="divide-y divide-black/10 dark:divide-white/[0.08]">
            {pendingApprovals.map((apr) => (
              <div
                key={apr.id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="min-w-0 space-y-1">
                  <div className="text-sm font-semibold text-[#0A0A0C] dark:text-white">
                    {apr.tool} · <span className="font-mono text-xs uppercase text-amber-600 dark:text-amber-400">{apr.risk_level}</span>
                  </div>
                  <div className="text-xs text-[#5F6368] dark:text-neutral-400 font-mono truncate">
                    {apr.summary} · {JSON.stringify(apr.args)}
                  </div>
                  <div className="text-[11px] text-[#5F6368] dark:text-neutral-400 tabular-nums">
                    Expires {new Date(apr.expires_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void onDecideApproval(apr.id, 'approve')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#0A0A0C] text-white dark:bg-white dark:text-[#070708] text-xs font-medium hover:opacity-90 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Approve Once</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void onDecideApproval(apr.id, 'reject')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-rose-500/40 text-rose-600 dark:text-rose-400 text-xs font-medium hover:bg-rose-500/10 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Reject</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Active & Historical Agent Tasks */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 rounded-2xl border border-black/10 dark:border-white/[0.08] bg-[#F7F8FA] dark:bg-[#0D0D10] p-6 space-y-4">
          <h2 className="text-base font-semibold text-[#0A0A0C] dark:text-white">
            Task Execution History ({tasks.length})
          </h2>

          {tasks.length === 0 ? (
            <p className="text-sm text-[#5F6368] dark:text-neutral-400">
              No agent tasks yet. Submit a goal above to inspect DAG steps, risk classifications, and durable checkpoints.
            </p>
          ) : (
            <div className="space-y-4">
              {tasks.slice(0, 12).map((task) => {
                const completedCount = task.steps.filter((s) => s.status === 'COMPLETED').length;
                return (
                  <div
                    key={task.id}
                    className="rounded-xl border border-black/10 dark:border-white/[0.08] bg-white dark:bg-[#070708] p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[#0A0A0C] dark:text-white">
                          {task.objective}
                        </div>
                        <div className="text-[11px] font-mono tabular-nums text-[#5F6368] dark:text-neutral-400 mt-0.5">
                          {task.status.replace(/_/g, ' ')} · {completedCount}/{task.steps.length} steps ·{' '}
                          {new Date(task.updated_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </div>
                      </div>

                      {(task.status === 'EXECUTING' || task.status === 'PAUSED' || task.status === 'AWAITING_APPROVAL') && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          {task.status === 'EXECUTING' && (
                            <button
                              type="button"
                              onClick={() => void onControlTask(task.id, 'pause')}
                              aria-label={`Pause task ${task.objective}`}
                              className="p-1.5 rounded-lg border border-black/10 dark:border-white/15 text-[#5F6368] dark:text-neutral-300 hover:text-[#0A0A0C] dark:hover:text-white cursor-pointer"
                            >
                              <Pause className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {task.status === 'PAUSED' && (
                            <button
                              type="button"
                              onClick={() => void onControlTask(task.id, 'resume')}
                              aria-label={`Resume task ${task.objective}`}
                              className="p-1.5 rounded-lg border border-black/10 dark:border-white/15 text-[#2F75C3] dark:text-[#60A5FA] cursor-pointer"
                            >
                              <Play className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void onControlTask(task.id, 'cancel')}
                            aria-label={`Cancel task ${task.objective}`}
                            className="p-1.5 rounded-lg border border-rose-500/30 text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                          >
                            <Square className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="divide-y divide-black/[0.06] dark:divide-white/[0.06] text-xs">
                      {task.steps.map((st, idx) => (
                        <div key={st.id} className="py-2 flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <span className="font-mono text-[#2F75C3] dark:text-[#60A5FA] mr-2">
                              {idx + 1}.
                            </span>
                            <span className="font-medium text-[#0A0A0C] dark:text-white">
                              {st.title}
                            </span>
                            {st.resultSummary && (
                              <div className="text-[11px] text-[#5F6368] dark:text-neutral-400 mt-0.5 truncate">
                                {st.resultSummary}
                              </div>
                            )}
                            {st.error && (
                              <div className="text-[11px] text-rose-500 mt-0.5 truncate">{st.error}</div>
                            )}
                          </div>
                          <span className="font-mono text-[11px] tabular-nums text-[#5F6368] dark:text-neutral-400 shrink-0">
                            {st.risk} · {st.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Scheduled Workflows */}
        <section className="lg:col-span-5 rounded-2xl border border-black/10 dark:border-white/[0.08] bg-[#F7F8FA] dark:bg-[#0D0D10] p-6 space-y-5">
          <div className="flex items-center gap-2">
            <CalendarClock className="w-4 h-4 text-[#2F75C3] dark:text-[#2F71E3]" />
            <h2 className="text-base font-semibold text-[#0A0A0C] dark:text-white">
              Scheduled Workflows
            </h2>
          </div>

          <form onSubmit={handleWorkflowSubmit} className="space-y-3">
            <input
              type="text"
              value={wfName}
              onChange={(e) => setWfName(e.target.value)}
              placeholder="Workflow name (e.g. Morning Digest)"
              className="w-full rounded-xl border border-black/10 dark:border-white/15 bg-white dark:bg-[#070708] px-3.5 py-2 text-xs text-[#0A0A0C] dark:text-white focus:outline-none focus:border-[#2F71E3]"
            />
            <input
              type="text"
              value={wfGoal}
              onChange={(e) => setWfGoal(e.target.value)}
              placeholder="Objective to run automatically"
              className="w-full rounded-xl border border-black/10 dark:border-white/15 bg-white dark:bg-[#070708] px-3.5 py-2 text-xs text-[#0A0A0C] dark:text-white focus:outline-none focus:border-[#2F71E3]"
            />
            <div className="flex items-center justify-between gap-3">
              <label className="text-xs text-[#5F6368] dark:text-neutral-400 flex items-center gap-2">
                <span>Interval (min)</span>
                <input
                  type="number"
                  min={0}
                  max={1440}
                  value={wfInterval}
                  onChange={(e) => setWfInterval(Number(e.target.value))}
                  className="w-20 rounded-lg border border-black/10 dark:border-white/15 bg-white dark:bg-[#070708] px-2.5 py-1 text-xs font-mono text-[#0A0A0C] dark:text-white"
                />
              </label>
              <button
                type="submit"
                disabled={busyWf || !wfName.trim() || !wfGoal.trim()}
                className="px-4 py-1.5 rounded-full bg-[#0A0A0C] text-white dark:bg-white dark:text-[#070708] text-xs font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                {busyWf ? 'Saving...' : 'Add Workflow'}
              </button>
            </div>
          </form>

          <div className="divide-y divide-black/10 dark:divide-white/[0.08]">
            {workflows.length === 0 ? (
              <p className="text-xs text-[#5F6368] dark:text-neutral-400 pt-2">
                No scheduled workflows saved yet. Interval 0 creates a manual one-click routine.
              </p>
            ) : (
              workflows.map((wf) => (
                <div key={wf.id} className="py-3 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[#0A0A0C] dark:text-white truncate">
                      {wf.name}
                    </div>
                    <div className="text-xs text-[#5F6368] dark:text-neutral-400 truncate">
                      {wf.description}
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-[#5F6368] dark:text-neutral-400 mt-0.5">
                      {wf.schedule_interval_minutes > 0 ? `Every ${wf.schedule_interval_minutes}m` : 'Manual trigger'}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void onRunWorkflow(wf.id)}
                      className="px-2.5 py-1 rounded-full border border-black/15 dark:border-white/15 text-[11px] font-medium text-[#0A0A0C] dark:text-white hover:border-[#2F71E3] cursor-pointer"
                    >
                      Run
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDeleteWorkflow(wf.id)}
                      aria-label={`Delete workflow ${wf.name}`}
                      className="p-1 text-[#5F6368] hover:text-rose-500 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
