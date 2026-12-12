import React, { useCallback, useEffect, useState } from 'react';
import type { ActionName, CustomAlias, DopeAction, DopePlatform } from './shared/actions';
import { isQuietHoursActive, type DailyBriefingSnapshot } from './shared/ecosystem';
import type { EcosystemSearchResult } from './shared/ecosystemSearch';
import type {
  AgentTaskItem,
  ApprovalItem,
  ConversationThreadItem,
  DeviceExecutionItem,
  MemoryItem,
  NotificationItem,
  SkillItem,
  SmartHomeStatusSnapshot,
  WorkflowItem,
} from './shared/workspaceTypes';
import {
  continueWithAntigravityProfile,
  formatGoogleAuthError,
  getAccessToken,
  googleSignIn,
  initAuth,
  logoutGoogle,
  type WorkspaceAccount,
} from './lib/firebaseAuth';
import { TopBar, type DopeTab } from './components/TopBar';
import { ConfirmationDialog } from './components/ConfirmationDialog';
import { GoogleSignInModal } from './components/GoogleSignInModal';
import { AntigravityLoginScreen } from './components/AntigravityLoginScreen';
import { InteractiveClickFlow } from './components/InteractiveClickFlow';
import { VoiceConsole, type GmailMessageItem, type HistoryRecord } from './components/VoiceConsole';
import { AgentWorkspace } from './components/AgentWorkspace';
import { MemoryKnowledgePanel } from './components/MemoryKnowledgePanel';
import { EcosystemHub } from './components/EcosystemHub';
import { IntegrationsHub } from './components/IntegrationsHub';
import { CommandLibrary } from './components/CommandLibrary';
import {
  DeviceManager,
  type DeviceRecord,
  type PendingPairingRecord,
} from './components/DeviceManager';
import { PlatformStudio } from './components/PlatformStudio';
import { ExtensionInstallModal } from './components/ExtensionInstallModal';
import { SettingsPanel, type AssistantSettingsState } from './components/SettingsPanel';
import {
  isJsonResponse,
  loadLocalState,
  localBuildBriefing,
  localClearHistory,
  localCompletePairing,
  localConfirmDecision,
  localCreateAgentTask,
  localCreateAlias,
  localCreateThread,
  localCreateWorkflow,
  localDecideApproval,
  localDeleteAlias,
  localDeleteMemory,
  localDeleteSkill,
  localDeleteWorkflow,
  localInitPairing,
  localInstallSkill,
  localRevokeDevice,
  localSaveMemory,
  localToggleApproval,
  localUpdateSettings,
  runLocalCommandFallback,
  validateActionTarget,
} from './lib/vercelLocalEngine';

const DEFAULT_SETTINGS: AssistantSettingsState = {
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
  tts_engine: 'auto',
  speaking_rate: 1.03,
  speech_pitch: 1.0,
  quiet_hours_start: 22,
  quiet_hours_end: 7,
  morning_briefing_enabled: true,
};

export default function App() {
  const [activeTab, setActiveTab] = useState<DopeTab>('console');
  const [account, setAccount] = useState<WorkspaceAccount | null>(null);
  const [bypassGate] = useState<boolean>(() =>
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('autostart') === '1'
  );
  const [gmailToken, setGmailToken] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [signInModalOpen, setSignInModalOpen] = useState(false);
  const [signInError, setSignInError] = useState<string | null>(null);
  const [authBanner, setAuthBanner] = useState<string | null>(null);

  const [settings, setSettings] = useState<AssistantSettingsState>(DEFAULT_SETTINGS);
  const [history, setHistory] = useState<HistoryRecord[]>([]);
  const [aliases, setAliases] = useState<CustomAlias[]>([]);
  const [devices, setDevices] = useState<DeviceRecord[]>([]);
  const [pendingPairings, setPendingPairings] = useState<PendingPairingRecord[]>([]);

  const [threads, setThreads] = useState<ConversationThreadItem[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string>('conv-default');
  const [tasks, setTasks] = useState<AgentTaskItem[]>([]);
  const [approvals, setApprovals] = useState<ApprovalItem[]>([]);
  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [workflows, setWorkflows] = useState<WorkflowItem[]>([]);
  const [skills, setSkills] = useState<SkillItem[]>([]);
  const [executions, setExecutions] = useState<DeviceExecutionItem[]>([]);
  const [allowedDesktopDirs, setAllowedDesktopDirs] = useState<string[]>([]);
  const [smartHome, setSmartHome] = useState<SmartHomeStatusSnapshot>({
    provider: 'unconfigured',
    base_url: '',
    entities: [],
  });
  const [briefing, setBriefing] = useState<DailyBriefingSnapshot | null>(null);
  const [quietHoursActive, setQuietHoursActive] = useState<boolean>(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  const [healthInfo, setHealthInfo] = useState<{
    gemini_configured: boolean;
    connected_devices: number;
    catalog_count: number;
  } | null>(null);
  const [apiOnline, setApiOnline] = useState<boolean>(false);
  const [installModalOpen, setInstallModalOpen] = useState<boolean>(false);
  const [commandSearchPrefill, setCommandSearchPrefill] = useState<string | undefined>(undefined);
  const [integrationSearchPrefill, setIntegrationSearchPrefill] = useState<string | undefined>(undefined);

  const [gmailMessages, setGmailMessages] = useState<GmailMessageItem[]>([]);
  const [gmailLoading, setGmailLoading] = useState(false);
  const [gmailError, setGmailError] = useState<string | null>(null);

  const [pendingConfirmation, setPendingConfirmation] = useState<{
    entryId: string;
    rawInput: string;
    action: DopeAction;
    spokenResponse: string;
  } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  // Sync Tailwind v4 dark class on <html>
  useEffect(() => {
    const isGate = !account && !bypassGate;
    document.documentElement.classList.toggle('dark', isGate ? true : settings.theme === 'dark');
  }, [settings.theme, account, bypassGate]);

  const applyLocalFallbackSnapshot = useCallback(() => {
    const local = loadLocalState();
    setHistory(local.history);
    setAliases(local.aliases);
    setDevices(local.devices);
    setPendingPairings(local.pending_pairings);
    setSettings(local.settings);
    setThreads(local.conversations);
    setTasks(local.agent_tasks);
    setApprovals(local.approvals);
    setMemories(local.memories);
    setWorkflows(local.workflows);
    setSkills(local.skills);
    setExecutions(local.device_executions);
    setSmartHome(local.smart_home);
    const brief = localBuildBriefing();
    setBriefing(brief.briefing);
    setQuietHoursActive(brief.quiet_hours_active);
    setNotifications(brief.notifications);
    setHealthInfo({
      gemini_configured: false,
      connected_devices: local.devices.filter((d) => d.status === 'connected').length,
      catalog_count: 25,
    });
  }, []);

  const loadWorkspaceData = useCallback(async () => {
    try {
      const [hRes, aRes, dRes, sRes, healthRes] = await Promise.all([
        fetch('/api/dope/history').catch(() => null),
        fetch('/api/dope/aliases').catch(() => null),
        fetch('/api/dope/devices').catch(() => null),
        fetch('/api/dope/settings').catch(() => null),
        fetch('/api/v1/health').catch(() => null),
      ]);

      if (hRes && isJsonResponse(hRes) && aRes && isJsonResponse(aRes) && sRes && isJsonResponse(sRes)) {
        const h = (await hRes.json()) as { history: HistoryRecord[] };
        const a = (await aRes.json()) as { aliases: CustomAlias[] };
        const s = (await sRes.json()) as { settings: AssistantSettingsState };
        setHistory(h.history);
        setAliases(a.aliases);
        setSettings((prev) => ({ ...DEFAULT_SETTINGS, ...prev, ...s.settings }));
        if (dRes && isJsonResponse(dRes)) {
          const d = (await dRes.json()) as {
            devices: DeviceRecord[];
            pending_pairings: PendingPairingRecord[];
          };
          setDevices(d.devices);
          setPendingPairings(d.pending_pairings);
        }
        if (healthRes && isJsonResponse(healthRes)) {
          setHealthInfo(await healthRes.json());
          setApiOnline(true);
        } else {
          setApiOnline(false);
        }

        // Hydrate exact /api/v1/* endpoints in parallel
        const [
          convRes,
          taskRes,
          memRes,
          wfRes,
          skRes,
          capRes,
          shRes,
          briefRes,
        ] = await Promise.all([
          fetch('/api/v1/conversations').catch(() => null),
          fetch('/api/v1/agent/tasks').catch(() => null),
          fetch('/api/v1/agent/memory').catch(() => null),
          fetch('/api/v1/agent/workflows').catch(() => null),
          fetch('/api/v1/skills').catch(() => null),
          fetch('/api/v1/devices/capabilities').catch(() => null),
          fetch('/api/v1/smarthome/status').catch(() => null),
          fetch('/api/v1/briefing').catch(() => null),
        ]);

        if (convRes && isJsonResponse(convRes)) {
          const j = (await convRes.json()) as { conversations?: ConversationThreadItem[] };
          if (j.conversations) setThreads(j.conversations);
        }
        if (taskRes && isJsonResponse(taskRes)) {
          const j = (await taskRes.json()) as {
            tasks?: AgentTaskItem[];
            approvals?: ApprovalItem[];
          };
          if (j.tasks) setTasks(j.tasks);
          if (j.approvals) setApprovals(j.approvals);
        }
        if (memRes && isJsonResponse(memRes)) {
          const j = (await memRes.json()) as { memories?: MemoryItem[] };
          if (j.memories) setMemories(j.memories);
        }
        if (wfRes && isJsonResponse(wfRes)) {
          const j = (await wfRes.json()) as { workflows?: WorkflowItem[] };
          if (j.workflows) setWorkflows(j.workflows);
        }
        if (skRes && isJsonResponse(skRes)) {
          const j = (await skRes.json()) as { skills?: SkillItem[] };
          if (j.skills) setSkills(j.skills);
        }
        if (capRes && isJsonResponse(capRes)) {
          const j = (await capRes.json()) as {
            approved_desktop_dirs?: string[];
            executions?: DeviceExecutionItem[];
          };
          if (j.approved_desktop_dirs) setAllowedDesktopDirs(j.approved_desktop_dirs);
          if (j.executions) setExecutions(j.executions);
        }
        if (shRes && isJsonResponse(shRes)) {
          const j = (await shRes.json()) as SmartHomeStatusSnapshot;
          if (j.provider) {
            setSmartHome({
              provider: j.provider,
              base_url: j.base_url || '',
              last_sync_at: j.last_sync_at,
              last_error: j.last_error,
              entities: Array.isArray(j.entities) ? j.entities : [],
            });
          }
        }
        if (briefRes && isJsonResponse(briefRes)) {
          const j = (await briefRes.json()) as {
            briefing?: DailyBriefingSnapshot;
            preferences?: {
              quiet_hours_start?: number;
              quiet_hours_end?: number;
            };
            notifications?: NotificationItem[];
          };
          if (j.briefing) setBriefing(j.briefing);
          const quiet = isQuietHoursActive(
            new Date().getHours(),
            j.preferences?.quiet_hours_start ?? 22,
            j.preferences?.quiet_hours_end ?? 7
          );
          setQuietHoursActive(quiet);
          if (j.notifications) setNotifications(j.notifications);
        }
        return;
      }

      setApiOnline(Boolean(healthRes && isJsonResponse(healthRes)));
      applyLocalFallbackSnapshot();
    } catch {
      setApiOnline(false);
      applyLocalFallbackSnapshot();
    }
  }, [applyLocalFallbackSnapshot]);

  const checkApiHealth = useCallback(async () => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setApiOnline(false);
      return;
    }
    try {
      const res = await fetch('/api/v1/health', {
        cache: 'no-store',
        signal: AbortSignal.timeout(2500),
      });
      if (isJsonResponse(res)) {
        const data = (await res.json()) as {
          gemini_configured: boolean;
          connected_devices: number;
          catalog_count: number;
        };
        setHealthInfo(data);
        setApiOnline(true);
        return;
      }
      setApiOnline(false);
    } catch {
      setApiOnline(false);
    }
  }, []);

  useEffect(() => {
    void loadWorkspaceData();
    void checkApiHealth();
    const interval = window.setInterval(() => {
      void checkApiHealth();
    }, 15000);
    const onOnline = () => void checkApiHealth();
    const onOffline = () => setApiOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    const unsubscribe = initAuth(
      (acc, token) => {
        setAccount(acc);
        const resolvedToken = token ?? getAccessToken();
        setGmailToken(resolvedToken);
      },
      () => {
        setAccount(null);
        setGmailToken(null);
        setGmailMessages([]);
      }
    );
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      unsubscribe();
    };
  }, [loadWorkspaceData, checkApiHealth]);

  const fetchGmailInbox = useCallback(
    async (explicitToken?: string) => {
      const token = explicitToken ?? gmailToken ?? getAccessToken();
      if (!token) return;
      setGmailLoading(true);
      setGmailError(null);
      try {
        const res = await fetch('/api/dope/gmail/messages', {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = (await res.json()) as { messages?: GmailMessageItem[]; error?: string };
        if (!res.ok) {
          setGmailError(data.error || 'Could not load Gmail messages.');
        } else {
          setGmailMessages(data.messages ?? []);
        }
      } catch (err: unknown) {
        setGmailError(err instanceof Error ? err.message : 'Network error reading Gmail.');
      } finally {
        setGmailLoading(false);
      }
    },
    [gmailToken]
  );

  const handleGoogleSignIn = async (includeGmailScopes: boolean) => {
    setIsSigningIn(true);
    setSignInError(null);
    setAuthBanner(null);
    try {
      const res = await googleSignIn({ includeGmailScopes });
      setAccount(res.account);
      setGmailToken(res.accessToken);
      setSignInModalOpen(false);
      if (res.accessToken) {
        await fetchGmailInbox(res.accessToken);
      }
    } catch (err: unknown) {
      const message = formatGoogleAuthError(err);
      setSignInError(message);
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleWorkspaceSignIn = (name: string, email: string) => {
    const profile = continueWithAntigravityProfile(name, email);
    setAccount(profile);
    setGmailToken(null);
    setSignInError(null);
    setAuthBanner(null);
    setSignInModalOpen(false);
  };

  const handleGoogleSignOut = async () => {
    await logoutGoogle();
    setAccount(null);
    setGmailToken(null);
    setGmailMessages([]);
  };

  const handleUpdateSettings = async (patch: Partial<AssistantSettingsState>) => {
    const optimistic = { ...settings, ...patch };
    setSettings(optimistic);
    localUpdateSettings(patch);
    try {
      const res = await fetch('/api/dope/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      if (isJsonResponse(res)) {
        const data = (await res.json()) as { settings: AssistantSettingsState };
        setSettings((prev) => ({ ...DEFAULT_SETTINGS, ...prev, ...data.settings }));
      }
    } catch {
      // Local state already updated cleanly for static Vercel deployments
    }
  };

  const handleSubmitCommand = async (
    text: string,
    context: {
      platform: DopePlatform;
      pdf_viewer_type: 'browser_pdf_testbench' | 'unsupported_viewer';
      linux_display_server?: 'x11' | 'wayland';
    }
  ) => {
    let data: Awaited<ReturnType<typeof runLocalCommandFallback>> | null = null;
    try {
      const res = await fetch('/api/v1/assistant/turn', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(4500),
        body: JSON.stringify({
          text,
          language: settings.language,
          conversationId: activeThreadId,
          context,
        }),
      });
      if (isJsonResponse(res)) {
        data = (await res.json()) as Awaited<ReturnType<typeof runLocalCommandFallback>>;
        setApiOnline(true);
      }
    } catch {
      // Fallback handled below
    }

    if (!data) {
      data = await runLocalCommandFallback({
        text,
        language: settings.language,
        conversationId: activeThreadId,
        context,
      });
    }

    await loadWorkspaceData();

    if (data?.status === 'awaiting_confirmation' && data?.action) {
      setPendingConfirmation({
        entryId: data.id,
        rawInput: text,
        action: data.action,
        spokenResponse: data.spoken_response,
      });
    }

    return data;
  };

  const handleSubmitMultimodal = async (payload: {
    prompt: string;
    mimeType: string;
    fileName: string;
    base64Data: string;
  }) => {
    try {
      const res = await fetch('/api/v1/assistant/multimodal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: payload.prompt,
          mimeType: payload.mimeType,
          dataBase64: payload.base64Data,
          language: settings.language,
        }),
      });
      if (isJsonResponse(res)) {
        const json = (await res.json()) as { spoken_response: string; action: DopeAction };
        await loadWorkspaceData();
        return {
          spoken_response: json.spoken_response,
          action: json.action,
        };
      }
    } catch {
      // Static fallback message below
    }
    return {
      spoken_response: `Attached "${payload.fileName}" (${payload.mimeType}). Connect a server backend with GEMINI_API_KEY for multimodal vision/document extraction.`,
      action: {
        action: 'answer_question' as const,
        platform: 'web' as const,
        requires_confirmation: false,
      },
    };
  };

  const handleConfirmDecision = async (decision: 'confirm' | 'cancel') => {
    if (!pendingConfirmation) return;
    setConfirmBusy(true);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      const token = gmailToken ?? getAccessToken();
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
      let handledByServer = false;
      try {
        const res = await fetch('/api/dope/confirm', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            entryId: pendingConfirmation.entryId,
            decision,
            action: pendingConfirmation.action,
          }),
        });
        if (isJsonResponse(res) || res.status === 400 || res.status === 401) {
          const ct = res.headers.get('content-type') || '';
          if (ct.includes('application/json')) {
            handledByServer = true;
            const data = (await res.json()) as { spoken_response?: string };
            if (data?.spoken_response && decision === 'confirm' && !res.ok) {
              setAuthBanner(data.spoken_response);
            }
          }
        }
      } catch {
        // Use local fallback
      }
      if (!handledByServer) {
        localConfirmDecision(pendingConfirmation.entryId, decision, pendingConfirmation.action);
      }
      setPendingConfirmation(null);
      await loadWorkspaceData();
    } finally {
      setConfirmBusy(false);
    }
  };

  // Fullscreen Login Gate before opening the main El Dorado website
  if (!account && !bypassGate) {
    return (
      <>
        <InteractiveClickFlow theme="dark" />
        <AntigravityLoginScreen
          busy={isSigningIn}
          errorMessage={signInError}
          onGoogleLogin={(includeGmail) => handleGoogleSignIn(includeGmail)}
          onWorkspaceLogin={handleWorkspaceSignIn}
        />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-white dark:bg-[#070708] text-[#0A0A0C] dark:text-white transition-colors duration-200 ag-workspace-liftoff">
      <InteractiveClickFlow theme={settings.theme} />

      <TopBar
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setActiveTab(tab);
          if (tab !== 'commands') setCommandSearchPrefill(undefined);
          if (tab !== 'integrations') setIntegrationSearchPrefill(undefined);
          void fetch('/api/v1/continuity/state', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ activeTab: tab, activeThreadId }),
          }).catch(() => {});
        }}
        account={account}
        hasGmailToken={Boolean(gmailToken)}
        apiOnline={apiOnline}
        theme={settings.theme}
        devices={devices}
        aliases={aliases}
        workflows={workflows.map((w) => ({ id: w.id, name: w.name, description: w.description }))}
        memories={memories.map((m) => ({
          id: m.id,
          title: m.title,
          category: m.category,
          content: m.content,
        }))}
        skills={skills.map((s) => ({
          id: s.manifest.id,
          name: s.manifest.name,
          description: s.manifest.description,
          enabled: s.enabled,
        }))}
        onNavigateSearchResult={(res: EcosystemSearchResult) => {
          if (res.tab === 'commands') {
            setCommandSearchPrefill(res.filterText ?? res.title);
            setIntegrationSearchPrefill(undefined);
          } else if (res.tab === 'integrations') {
            setIntegrationSearchPrefill(res.filterText ?? res.title);
            setCommandSearchPrefill(undefined);
          } else {
            setCommandSearchPrefill(undefined);
            setIntegrationSearchPrefill(undefined);
          }
          setActiveTab(res.tab);
        }}
        onToggleTheme={() =>
          void handleUpdateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })
        }
        onOpenSignIn={() => {
          setSignInError(null);
          setSignInModalOpen(true);
        }}
        onConnectGmail={() => {
          setSignInError(null);
          setSignInModalOpen(true);
        }}
        onGoogleSignOut={() => void handleGoogleSignOut()}
      />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {authBanner && (
          <div
            role="status"
            className="mb-6 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-200 flex items-center justify-between gap-4 ag-flow-enter"
          >
            <span>{authBanner}</span>
            <button
              type="button"
              onClick={() => setAuthBanner(null)}
              className="font-semibold underline shrink-0 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        <div key={activeTab} className="ag-flow-enter">
          {activeTab === 'console' && (
            <VoiceConsole
              theme={settings.theme}
              onToggleTheme={() =>
                void handleUpdateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })
              }
              userName={account?.displayName ?? 'Explorer'}
              language={settings.language}
              onChangeLanguage={(lang) => void handleUpdateSettings({ language: lang })}
              settings={settings}
              onUpdateSettings={handleUpdateSettings}
              voiceFeedbackEnabled={settings.voice_feedback_enabled}
              onToggleVoiceFeedback={() =>
                void handleUpdateSettings({
                  voice_feedback_enabled: !settings.voice_feedback_enabled,
                })
              }
              history={history}
              threads={threads}
              activeThreadId={activeThreadId}
              onSelectThread={setActiveThreadId}
              onCreateThread={async (title) => {
                try {
                  const res = await fetch('/api/v1/conversations', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ title }),
                  });
                  if (isJsonResponse(res)) {
                    const j = (await res.json()) as { conversation?: ConversationThreadItem };
                    if (j.conversation) setActiveThreadId(j.conversation.id);
                    await loadWorkspaceData();
                    return;
                  }
                } catch {
                  // Fallback below
                }
                const created = localCreateThread(title);
                setActiveThreadId(created.id);
                await loadWorkspaceData();
              }}
              hasGmailToken={Boolean(gmailToken)}
              gmailMessages={gmailMessages}
              gmailLoading={gmailLoading}
              gmailError={gmailError}
              onFetchGmail={() => void fetchGmailInbox()}
              onRequestGoogleSignIn={() => {
                setSignInError(null);
                setSignInModalOpen(true);
              }}
              onSubmitCommand={handleSubmitCommand}
              onSubmitMultimodal={handleSubmitMultimodal}
              onOpenExtensionStudio={() => setActiveTab('platforms')}
              onOpenInstallModal={() => setInstallModalOpen(true)}
            />
          )}

          {activeTab === 'agent' && (
            <AgentWorkspace
              tasks={tasks}
              approvals={approvals}
              workflows={workflows}
              onRunGoal={async (objective) => {
                try {
                  const res = await fetch('/api/v1/agent/tasks', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ objective }),
                  });
                  if (isJsonResponse(res)) {
                    await loadWorkspaceData();
                    return;
                  }
                } catch {
                  // Fallback below
                }
                localCreateAgentTask(objective);
                await loadWorkspaceData();
              }}
              onDecideApproval={async (approvalId, decision) => {
                try {
                  const res = await fetch(
                    `/api/v1/agent/approvals/${encodeURIComponent(approvalId)}/decide`,
                    {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ decision }),
                    }
                  );
                  if (isJsonResponse(res)) {
                    await loadWorkspaceData();
                    return;
                  }
                } catch {
                  // Fallback below
                }
                localDecideApproval(approvalId, decision);
                await loadWorkspaceData();
              }}
              onControlTask={async (taskId, action) => {
                await fetch(
                  `/api/v1/agent/tasks/${encodeURIComponent(taskId)}/${action}`,
                  { method: 'POST' }
                ).catch(() => {});
                await loadWorkspaceData();
              }}
              onCreateWorkflow={async (name, objective, intervalMinutes) => {
                try {
                  const res = await fetch('/api/v1/agent/workflows', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      name,
                      objective,
                      schedule_interval_minutes: intervalMinutes,
                    }),
                  });
                  if (isJsonResponse(res)) {
                    await loadWorkspaceData();
                    return;
                  }
                } catch {
                  // Fallback below
                }
                localCreateWorkflow({
                  name,
                  objective,
                  schedule_interval_minutes: intervalMinutes,
                });
                await loadWorkspaceData();
              }}
              onRunWorkflow={async (wfId) => {
                const wf = workflows.find((w) => w.id === wfId);
                try {
                  const res = await fetch(
                    `/api/v1/agent/workflows/${encodeURIComponent(wfId)}/run`,
                    { method: 'POST' }
                  );
                  if (isJsonResponse(res)) {
                    await loadWorkspaceData();
                    return;
                  }
                } catch {
                  // Fallback below
                }
                if (wf) localCreateAgentTask(wf.description);
                await loadWorkspaceData();
              }}
              onDeleteWorkflow={async (wfId) => {
                localDeleteWorkflow(wfId);
                await fetch(`/api/v1/agent/workflows/${encodeURIComponent(wfId)}`, {
                  method: 'DELETE',
                }).catch(() => {});
                await loadWorkspaceData();
              }}
            />
          )}

          {activeTab === 'memory' && (
            <MemoryKnowledgePanel
              memories={memories}
              onCreateMemory={async (input) => {
                try {
                  const res = await fetch('/api/v1/agent/memory', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(input),
                  });
                  if (isJsonResponse(res)) {
                    await loadWorkspaceData();
                    return;
                  }
                } catch {
                  // Fallback below
                }
                localSaveMemory(input);
                await loadWorkspaceData();
              }}
              onTogglePin={async (id, pinned) => {
                await fetch(`/api/v1/agent/memory/${encodeURIComponent(id)}`, {
                  method: 'PATCH',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ pinned }),
                }).catch(() => {});
                await loadWorkspaceData();
              }}
              onDeleteMemory={async (id) => {
                localDeleteMemory(id);
                await fetch(`/api/v1/agent/memory/${encodeURIComponent(id)}`, {
                  method: 'DELETE',
                }).catch(() => {});
                await loadWorkspaceData();
              }}
            />
          )}

          {activeTab === 'ecosystem' && (
            <EcosystemHub
              briefing={briefing}
              quietHoursActive={quietHoursActive}
              notifications={notifications}
              smartHome={smartHome}
              skills={skills}
              onRefreshBriefing={loadWorkspaceData}
              onMarkNotificationRead={async (id) => {
                await fetch(`/api/v1/notifications/${encodeURIComponent(id)}/read`, {
                  method: 'POST',
                }).catch(() => {});
                await loadWorkspaceData();
              }}
              onSyncSmartHome={async () => {
                await fetch('/api/v1/smarthome/sync', { method: 'POST' }).catch(() => {});
                await loadWorkspaceData();
              }}
              onControlSmartHome={async (entityId, service, confirmSensitive) => {
                await fetch('/api/v1/smarthome/control', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    entity_id: entityId,
                    service,
                    confirmed: confirmSensitive ? true : false,
                  }),
                }).catch(() => {});
                await loadWorkspaceData();
              }}
              onInstallSkill={async (manifestJson) => {
                const parsed = JSON.parse(manifestJson);
                let handledOnServer = false;
                try {
                  const res = await fetch('/api/v1/skills', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(parsed),
                  });
                  if (isJsonResponse(res)) {
                    await loadWorkspaceData();
                    return;
                  }
                  if (res.status >= 400 && res.status < 500) {
                    handledOnServer = true;
                    const err = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
                    throw new Error(err?.error?.message || 'Skill manifest rejected.');
                  }
                } catch (e) {
                  if (handledOnServer) throw e;
                }
                localInstallSkill(parsed);
                await loadWorkspaceData();
              }}
              onToggleSkill={async (id, enabled) => {
                await fetch(`/api/v1/skills/${encodeURIComponent(id)}`, {
                  method: 'PATCH',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ enabled }),
                }).catch(() => {});
                await loadWorkspaceData();
              }}
              onDeleteSkill={async (id) => {
                localDeleteSkill(id);
                await fetch(`/api/v1/skills/${encodeURIComponent(id)}`, {
                  method: 'DELETE',
                }).catch(() => {});
                await loadWorkspaceData();
              }}
              onRunSkillGoal={async (objective) => {
                setActiveTab('agent');
                try {
                  const res = await fetch('/api/v1/agent/tasks', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ objective }),
                  });
                  if (isJsonResponse(res)) {
                    await loadWorkspaceData();
                    return;
                  }
                } catch {
                  // Fallback below
                }
                localCreateAgentTask(objective);
                await loadWorkspaceData();
              }}
            />
          )}

          {activeTab === 'integrations' && (
            <IntegrationsHub initialFilterText={integrationSearchPrefill} />
          )}

          {activeTab === 'commands' && (
            <CommandLibrary
              aliases={aliases}
              initialSearchQuery={commandSearchPrefill}
              activePlatform="web"
              companionConnected={devices.some(
                (d) =>
                  d.status === 'connected' &&
                  (d.platform === 'windows' || d.platform === 'macos' || d.platform === 'linux')
              )}
              extensionConnected={devices.some(
                (d) => d.status === 'connected' && d.platform === 'browser_extension'
              )}
              hasGmailToken={Boolean(gmailToken)}
              onCreateAlias={async (alias: { phrase: string; action: ActionName; target?: string }) => {
                const check = validateActionTarget(alias.action, alias.target);
                if (!check.valid) {
                  throw new Error(check.reason || 'Invalid action target for alias.');
                }
                try {
                  const res = await fetch('/api/dope/aliases', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(alias),
                  });
                  if (isJsonResponse(res)) {
                    await loadWorkspaceData();
                    return;
                  }
                  if (res.status === 400) {
                    const err = (await res.json().catch(() => ({}))) as { error?: string };
                    throw new Error(err.error || 'Failed to save custom alias.');
                  }
                } catch (e) {
                  if (e instanceof Error && /Invalid|Target|required/i.test(e.message)) throw e;
                }
                localCreateAlias(alias);
                await loadWorkspaceData();
              }}
              onDeleteAlias={async (id) => {
                localDeleteAlias(id);
                await fetch(`/api/dope/aliases/${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(() => {});
                await loadWorkspaceData();
              }}
            />
          )}

          {activeTab === 'devices' && (
            <DeviceManager
              devices={devices}
              pendingPairings={pendingPairings}
              executions={executions}
              allowedDesktopDirs={allowedDesktopDirs}
              onInitPairing={async (device_name, platform) => {
                try {
                  const res = await fetch('/api/dope/devices/pair/init', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ device_name, platform }),
                  });
                  if (isJsonResponse(res)) {
                    const data = (await res.json()) as { pairing: PendingPairingRecord };
                    await loadWorkspaceData();
                    return data.pairing;
                  }
                } catch {
                  // Fall back to local pairing code
                }
                const pairing = localInitPairing(device_name, platform);
                await loadWorkspaceData();
                return pairing;
              }}
              onCompletePairing={async (code) => {
                localCompletePairing(code);
                await fetch('/api/dope/devices/pair/complete', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ code }),
                }).catch(() => {});
                await loadWorkspaceData();
              }}
              onToggleApproval={async (id, approved) => {
                localToggleApproval(id, approved);
                await fetch(`/api/dope/devices/${encodeURIComponent(id)}`, {
                  method: 'PATCH',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ remote_control_approved: approved }),
                }).catch(() => {});
                await loadWorkspaceData();
              }}
              onRevokeDevice={async (id) => {
                localRevokeDevice(id);
                await fetch(`/api/dope/devices/${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(() => {});
                await loadWorkspaceData();
              }}
            />
          )}

          {activeTab === 'platforms' && <PlatformStudio />}

          {activeTab === 'settings' && (
            <SettingsPanel
              settings={settings}
              healthInfo={healthInfo}
              hasGmailToken={Boolean(gmailToken)}
              onUpdateSettings={handleUpdateSettings}
              onClearHistory={async () => {
                localClearHistory();
                await fetch('/api/dope/history', { method: 'DELETE' }).catch(() => {});
                await loadWorkspaceData();
              }}
            />
          )}
        </div>
      </main>

      <GoogleSignInModal
        open={signInModalOpen}
        busy={isSigningIn}
        errorMessage={signInError}
        onClose={() => setSignInModalOpen(false)}
        onGoogleLogin={(includeGmail) => handleGoogleSignIn(includeGmail)}
        onWorkspaceLogin={handleWorkspaceSignIn}
      />

      <ConfirmationDialog
        pending={pendingConfirmation}
        busy={confirmBusy}
        onConfirm={() => void handleConfirmDecision('confirm')}
        onCancel={() => void handleConfirmDecision('cancel')}
      />

      <ExtensionInstallModal
        open={installModalOpen}
        onClose={() => setInstallModalOpen(false)}
        onOpenPlatformStudio={() => setActiveTab('platforms')}
      />
    </div>
  );
}
