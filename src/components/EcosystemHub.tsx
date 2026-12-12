import React, { useState } from 'react';
import { Bell, Home, Layers, Play, Power, RefreshCw, ShieldAlert, Trash2 } from 'lucide-react';
import type { DailyBriefingSnapshot } from '../shared/ecosystem';
import type {
  NotificationItem,
  SkillItem,
  SmartHomeStatusSnapshot,
} from '../shared/workspaceTypes';

interface EcosystemHubProps {
  briefing: DailyBriefingSnapshot | null;
  quietHoursActive: boolean;
  notifications: NotificationItem[];
  smartHome: SmartHomeStatusSnapshot;
  skills: SkillItem[];
  onRefreshBriefing: () => Promise<void>;
  onMarkNotificationRead: (id: string) => Promise<void>;
  onSyncSmartHome: () => Promise<void>;
  onControlSmartHome: (entityId: string, service: string, confirmSensitive?: boolean) => Promise<void>;
  onInstallSkill: (manifestJson: string) => Promise<void>;
  onToggleSkill: (id: string, enabled: boolean) => Promise<void>;
  onDeleteSkill: (id: string) => Promise<void>;
  onRunSkillGoal: (goal: string) => Promise<void>;
}

const SAMPLE_SKILL_JSON = `{
  "id": "morning-focus",
  "name": "Morning Focus Digest",
  "version": "1.0.0",
  "author": "El Dorado Workspace",
  "description": "Summarize daily priorities and workspace highlights",
  "permissions": ["memory:read", "commands:suggest"],
  "triggerPhrases": ["morning focus", "daily digest"],
  "actionTemplate": {
    "kind": "prompt_template",
    "template": "Summarize pinned memories and generate a morning briefing"
  }
}`;

export const EcosystemHub: React.FC<EcosystemHubProps> = ({
  briefing,
  quietHoursActive,
  notifications,
  smartHome,
  skills,
  onRefreshBriefing,
  onMarkNotificationRead,
  onSyncSmartHome,
  onControlSmartHome,
  onInstallSkill,
  onToggleSkill,
  onDeleteSkill,
  onRunSkillGoal,
}) => {
  const [skillJson, setSkillJson] = useState(SAMPLE_SKILL_JSON);
  const [skillError, setSkillError] = useState<string | null>(null);
  const [busySkill, setBusySkill] = useState(false);
  const [busySync, setBusySync] = useState(false);

  const handleInstall = async (e: React.FormEvent) => {
    e.preventDefault();
    setSkillError(null);
    setBusySkill(true);
    try {
      await onInstallSkill(skillJson);
    } catch (err) {
      setSkillError(err instanceof Error ? err.message : 'Invalid skill manifest JSON.');
    } finally {
      setBusySkill(false);
    }
  };

  return (
    <div className="space-y-8 ag-animate-in">
      <div className="border-b border-black/10 dark:border-white/[0.08] pb-4">
        <h1 className="text-2xl font-semibold tracking-tight text-[#0A0A0C] dark:text-white">
          Ecosystem Hub: Briefings, Smart Home &amp; Skills
        </h1>
        <p className="text-sm text-[#5F6368] dark:text-neutral-400 mt-0.5">
          Proactive briefings respecting quiet hours, live Home Assistant adapter, and declarative non-eval skills.
        </p>
      </div>

      {/* Proactive Daily Briefing & Notification Center */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-6 rounded-2xl border border-black/10 dark:border-white/[0.08] bg-[#F7F8FA] dark:bg-[#0D0D10] p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#2F75C3] dark:text-[#2F71E3]" />
              <h2 className="text-base font-semibold text-[#0A0A0C] dark:text-white">
                {briefing ? `${briefing.greeting} — Daily Briefing` : 'Proactive Daily Briefing'}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => void onRefreshBriefing()}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-black/15 dark:border-white/15 text-xs font-medium text-[#0A0A0C] dark:text-white hover:border-[#2F71E3] cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Refresh</span>
            </button>
          </div>

          {briefing ? (
            <ul className="space-y-1.5 text-sm text-[#0A0A0C] dark:text-neutral-200 leading-relaxed list-disc pl-5">
              {briefing.highlights.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-[#5F6368] dark:text-neutral-400">
              Refresh to view your live status briefing.
            </p>
          )}

          <div className="text-xs font-mono text-[#5F6368] dark:text-neutral-400">
            Quiet Hours Suppression: {quietHoursActive ? 'Active now (alerts held)' : 'Inactive (alerts visible)'}
          </div>

          {!quietHoursActive && notifications.length > 0 && (
            <div className="divide-y divide-black/10 dark:divide-white/[0.08] pt-2 border-t border-black/10 dark:border-white/[0.08]">
              {notifications.slice(0, 6).map((n) => (
                <div key={n.id} className="py-2.5 flex items-start justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <div className="font-semibold text-[#0A0A0C] dark:text-white">{n.title}</div>
                    <div className="text-[#5F6368] dark:text-neutral-400">{n.body}</div>
                  </div>
                  {!n.read && (
                    <button
                      type="button"
                      onClick={() => void onMarkNotificationRead(n.id)}
                      className="text-[11px] font-medium text-[#2F75C3] dark:text-[#60A5FA] hover:underline shrink-0 cursor-pointer"
                    >
                      Mark Read
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Honest Smart Home Integration */}
        <section className="lg:col-span-6 rounded-2xl border border-black/10 dark:border-white/[0.08] bg-[#F7F8FA] dark:bg-[#0D0D10] p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Home className="w-4 h-4 text-[#2F75C3] dark:text-[#2F71E3]" />
              <h2 className="text-base font-semibold text-[#0A0A0C] dark:text-white">
                Home Assistant Smart Home Bridge
              </h2>
            </div>
            <button
              type="button"
              disabled={busySync}
              onClick={async () => {
                setBusySync(true);
                try {
                  await onSyncSmartHome();
                } finally {
                  setBusySync(false);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-black/15 dark:border-white/15 text-xs font-medium text-[#0A0A0C] dark:text-white hover:border-[#2F71E3] disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-3 h-3 ${busySync ? 'animate-spin' : ''}`} />
              <span>Sync Devices</span>
            </button>
          </div>

          {smartHome.provider !== 'home_assistant' || smartHome.entities.length === 0 ? (
            <div
              data-testid="smarthome-honest-status"
              className="rounded-xl border border-black/10 dark:border-white/[0.08] bg-white dark:bg-[#070708] p-4 space-y-2 text-xs"
            >
              <div className="font-semibold text-[#0A0A0C] dark:text-white">
                Status:{' '}
                {smartHome.provider === 'home_assistant'
                  ? smartHome.last_error
                    ? 'Connection Error'
                    : 'Connected (0 entities returned)'
                  : 'Unconfigured (No Simulated Devices)'}
              </div>
              <p className="text-[#5F6368] dark:text-neutral-400 leading-relaxed">
                {smartHome.last_error ||
                  'Set HOME_ASSISTANT_URL and HOME_ASSISTANT_TOKEN on the server to connect real lights, switches, locks, and sensors. Sensitive domains (lock, alarm_control_panel, cover, siren) require explicit confirmation.'}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-black/10 dark:divide-white/[0.08]">
              {smartHome.entities.slice(0, 12).map((ent) => (
                <div key={ent.entity_id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <div className="font-medium text-[#0A0A0C] dark:text-white truncate">
                      {ent.friendly_name}
                    </div>
                    <div className="font-mono text-[11px] text-[#5F6368] dark:text-neutral-400 truncate">
                      {ent.entity_id} · {ent.state}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void onControlSmartHome(ent.entity_id, 'toggle', ent.requires_confirmation)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-black/15 dark:border-white/15 text-[11px] font-medium text-[#0A0A0C] dark:text-white hover:border-[#2F71E3] shrink-0 cursor-pointer"
                  >
                    {ent.requires_confirmation ? (
                      <ShieldAlert className="w-3 h-3 text-amber-500" />
                    ) : (
                      <Power className="w-3 h-3" />
                    )}
                    <span>{ent.requires_confirmation ? 'Confirm Toggle' : 'Toggle'}</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Declarative Skills Registry */}
      <section className="rounded-2xl border border-black/10 dark:border-white/[0.08] bg-[#F7F8FA] dark:bg-[#0D0D10] p-6 space-y-5">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-[#2F75C3] dark:text-[#2F71E3]" />
          <h2 className="text-base font-semibold text-[#0A0A0C] dark:text-white">
            Declarative Skills Registry (Sandboxed Manifests)
          </h2>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form onSubmit={handleInstall} className="lg:col-span-6 space-y-3">
            <label
              htmlFor="skill-manifest-input"
              className="block text-xs font-medium text-[#5F6368] dark:text-neutral-300"
            >
              Install Declarative Skill Manifest (JSON only — dynamic code &amp; eval blocked)
            </label>
            <textarea
              id="skill-manifest-input"
              rows={9}
              value={skillJson}
              onChange={(e) => setSkillJson(e.target.value)}
              className="w-full rounded-xl border border-black/10 dark:border-white/15 bg-white dark:bg-[#070708] p-3 font-mono text-xs text-[#0A0A0C] dark:text-neutral-200 focus:outline-none focus:border-[#2F71E3]"
            />
            {skillError && <p className="text-xs text-rose-500">{skillError}</p>}
            <button
              type="submit"
              disabled={busySkill}
              className="px-4 py-2 rounded-full bg-[#2F75C3] dark:bg-[#2F71E3] text-white text-xs font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              {busySkill ? 'Validating...' : 'Validate & Install Skill'}
            </button>
          </form>

          <div className="lg:col-span-6 space-y-3">
            <div className="text-xs font-medium text-[#5F6368] dark:text-neutral-300">
              Installed Skills ({skills.length})
            </div>
            {skills.length === 0 ? (
              <p className="text-sm text-[#5F6368] dark:text-neutral-400">
                No declarative skills installed yet. Validate the sample manifest to register your first routine.
              </p>
            ) : (
              <div className="divide-y divide-black/10 dark:divide-white/[0.08] rounded-xl border border-black/10 dark:border-white/[0.08] bg-white dark:bg-[#070708] px-4">
                {skills.map((sk) => {
                  const goalText =
                    sk.manifest.actionTemplate.template ||
                    sk.manifest.actionTemplate.target ||
                    sk.manifest.description;
                  return (
                    <div key={sk.manifest.id} className="py-3 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[#0A0A0C] dark:text-white truncate">
                          {sk.manifest.name}{' '}
                          <span className="font-mono text-[11px] text-[#5F6368]">v{sk.manifest.version}</span>
                        </div>
                        <div className="text-xs text-[#5F6368] dark:text-neutral-400 truncate">
                          {sk.manifest.description}
                        </div>
                        <div className="text-[11px] font-mono text-[#5F6368] dark:text-neutral-400 mt-0.5 truncate">
                          Triggers: {sk.manifest.triggerPhrases.join(', ')}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => void onRunSkillGoal(goalText)}
                          aria-label={`Run skill ${sk.manifest.name}`}
                          className="p-1.5 rounded-lg border border-black/10 dark:border-white/15 text-[#2F75C3] dark:text-[#60A5FA] cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void onToggleSkill(sk.manifest.id, !sk.enabled)}
                          className="px-2.5 py-1 rounded-full border border-black/10 dark:border-white/15 text-[11px] text-[#0A0A0C] dark:text-white cursor-pointer"
                        >
                          {sk.enabled ? 'Enabled' : 'Disabled'}
                        </button>
                        {!sk.builtin && (
                          <button
                            type="button"
                            onClick={() => void onDeleteSkill(sk.manifest.id)}
                            aria-label={`Remove skill ${sk.manifest.name}`}
                            className="p-1 text-[#5F6368] hover:text-rose-500 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};
