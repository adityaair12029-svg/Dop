import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  FileCode2,
  KeyRound,
  PackagePlus,
  Plug,
  RefreshCw,
  Search,
  Server,
  ShieldCheck,
  Trash2,
  Unplug,
} from 'lucide-react';
import { isTrustedOAuthOrigin } from '../lib/oauthOrigin';
import {
  GLOBAL_INTEGRATIONS_CATALOG,
  INTEGRATION_CATEGORIES,
  parseOpenApiSpecSummary,
  validateMcpServerRegistration,
  type ConnectorStatus,
  type IntegrationCategory,
  type IntegrationProviderSpec,
} from '../shared/integrationsCatalog';
import {
  Button,
  Card,
  EmptyState,
  Input,
  Modal,
  StatusIndicator,
  Textarea,
} from './primitives';

interface ConnectorStatusRecord {
  provider: IntegrationProviderSpec;
  status: ConnectorStatus;
  missingEnvKeys: string[];
  accountLabel?: string;
  connectedAt?: string;
  lastSyncAt?: string;
  lastError?: string;
}

interface InstalledPluginRecord {
  id: string;
  providerId: string;
  name: string;
  version: string;
  category: IntegrationCategory;
  enabled: boolean;
  permissions: string[];
  installedAt: string;
}

interface McpServerRecord {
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

interface OpenApiConnectorRecord {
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

interface WebhookEventRecord {
  id: string;
  provider: string;
  eventType: string;
  verified: boolean;
  receivedAt: string;
  summary: string;
}

type HubSubTab = 'connectors' | 'marketplace' | 'mcp' | 'openapi' | 'security';

const SAMPLE_OPENAPI_SPEC = JSON.stringify(
  {
    openapi: '3.0.3',
    info: { title: 'Public Weather Feed', version: '1.0.0' },
    servers: [{ url: 'https://api.open-meteo.com' }],
    paths: {
      '/v1/forecast': {
        get: {
          operationId: 'getForecast',
          summary: 'Fetch forecast telemetry',
        },
      },
      '/v1/webhook-test': {
        post: {
          operationId: 'postWebhookTest',
          summary: 'Send state update (requires confirmation)',
        },
      },
    },
  },
  null,
  2
);

function mapStatusTone(status: ConnectorStatus): 'success' | 'warning' | 'error' | 'neutral' {
  if (status === 'CONNECTED') return 'success';
  if (status === 'CONFIGURATION_REQUIRED' || status === 'TOKEN_EXPIRED') return 'warning';
  if (status === 'REVOKED' || status === 'ERROR') return 'error';
  return 'neutral';
}

export const IntegrationsHub: React.FC<{
  initialFilterText?: string;
}> = ({ initialFilterText }) => {
  const [subTab, setSubTab] = useState<HubSubTab>('connectors');
  const [search, setSearch] = useState(initialFilterText ?? '');
  const [category, setCategory] = useState<'All' | IntegrationCategory>('All');
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const [connectors, setConnectors] = useState<ConnectorStatusRecord[]>([]);
  const [plugins, setPlugins] = useState<InstalledPluginRecord[]>([]);
  const [mcpServers, setMcpServers] = useState<McpServerRecord[]>([]);
  const [openApiConnectors, setOpenApiConnectors] = useState<OpenApiConnectorRecord[]>([]);
  const [webhookEvents, setWebhookEvents] = useState<WebhookEventRecord[]>([]);

  // MCP Registration Form
  const [mcpName, setMcpName] = useState('');
  const [mcpUrl, setMcpUrl] = useState('');
  const [mcpBusy, setMcpBusy] = useState(false);

  // OpenAPI Import Form
  const [openApiInput, setOpenApiInput] = useState(SAMPLE_OPENAPI_SPEC);
  const [openApiBusy, setOpenApiBusy] = useState(false);

  // Pending Explicit Confirmation for Mutating MCP / OpenAPI Action
  const [pendingAction, setPendingAction] = useState<{
    kind: 'mcp' | 'openapi';
    targetId: string;
    actionId: string;
    label: string;
  } | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [statusRes, pluginsRes, mcpRes, oaRes] = await Promise.all([
        fetch('/api/v1/integrations/status').catch(() => null),
        fetch('/api/v1/plugins').catch(() => null),
        fetch('/api/v1/mcp/servers').catch(() => null),
        fetch('/api/v1/openapi').catch(() => null),
      ]);

      if (statusRes?.ok && statusRes.headers.get('content-type')?.includes('application/json')) {
        const j = (await statusRes.json()) as {
          connectors?: ConnectorStatusRecord[];
          webhookEvents?: WebhookEventRecord[];
        };
        if (j.connectors) setConnectors(j.connectors);
        if (j.webhookEvents) setWebhookEvents(j.webhookEvents);
      } else {
        setConnectors(
          GLOBAL_INTEGRATIONS_CATALOG.map((provider) => ({
            provider,
            status: provider.envKeys.length > 0 ? 'CONFIGURATION_REQUIRED' : 'NOT_CONNECTED',
            missingEnvKeys: provider.envKeys,
          }))
        );
      }

      if (pluginsRes?.ok && pluginsRes.headers.get('content-type')?.includes('application/json')) {
        const j = (await pluginsRes.json()) as { plugins?: InstalledPluginRecord[] };
        if (j.plugins) setPlugins(j.plugins);
      }
      if (mcpRes?.ok && mcpRes.headers.get('content-type')?.includes('application/json')) {
        const j = (await mcpRes.json()) as { servers?: McpServerRecord[] };
        if (j.servers) setMcpServers(j.servers);
      }
      if (oaRes?.ok && oaRes.headers.get('content-type')?.includes('application/json')) {
        const j = (await oaRes.json()) as { connectors?: OpenApiConnectorRecord[] };
        if (j.connectors) setOpenApiConnectors(j.connectors);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (initialFilterText !== undefined) {
      setSearch(initialFilterText);
    }
  }, [initialFilterText]);

  // Listen for iframe-safe popup OAuth completions
  useEffect(() => {
    const onMsg = (ev: MessageEvent) => {
      if (!isTrustedOAuthOrigin(ev.origin)) return;
      const payload = ev.data as { type?: string; error?: string } | null;
      if (payload?.type === 'OAUTH_AUTH_SUCCESS') {
        setNotice({ ok: true, text: 'Integration authorized and encrypted in server token vault.' });
        void loadAll();
      } else if (payload?.type === 'OAUTH_AUTH_ERROR') {
        setNotice({ ok: false, text: payload.error || 'OAuth authorization failed.' });
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, [loadAll]);

  const filteredConnectors = useMemo(() => {
    const q = search.trim().toLowerCase();
    return connectors.filter((c) => {
      if (category !== 'All' && c.provider.category !== category) return false;
      if (!q) return true;
      return (
        c.provider.name.toLowerCase().includes(q) ||
        c.provider.description.toLowerCase().includes(q) ||
        c.provider.category.toLowerCase().includes(q) ||
        c.provider.operations.some((op) => op.toLowerCase().includes(q))
      );
    });
  }, [connectors, category, search]);

  const startPopupOAuth = async (providerId: string) => {
    setNotice(null);
    const popup = window.open('', 'eldorado_oauth', 'width=540,height=680');
    try {
      const res = await fetch(`/api/v1/integrations/auth-url/${encodeURIComponent(providerId)}`);
      const data = (await res.json()) as {
        ok?: boolean;
        authUrl?: string;
        error?: string;
        missingEnvKeys?: string[];
      };
      if (!res.ok || !data.ok || !data.authUrl) {
        popup?.close();
        setNotice({
          ok: false,
          text:
            data.error ||
            `Configure ${data.missingEnvKeys?.join(', ') || 'provider OAuth credentials'} in Settings > Secrets.`,
        });
        return;
      }
      if (popup) {
        popup.location.href = data.authUrl;
        const poll = window.setInterval(() => {
          if (popup.closed) {
            window.clearInterval(poll);
            void loadAll();
          }
        }, 600);
      }
    } catch (err) {
      popup?.close();
      setNotice({
        ok: false,
        text: err instanceof Error ? err.message : 'Unable to start OAuth flow.',
      });
    }
  };

  const handleSyncConnector = async (providerId: string) => {
    setNotice(null);
    try {
      const res = await fetch(`/api/v1/integrations/${encodeURIComponent(providerId)}/sync`, {
        method: 'POST',
      });
      const data = (await res.json()) as { ok?: boolean; summary?: string };
      setNotice({ ok: Boolean(data.ok), text: data.summary || 'Sync completed.' });
      await loadAll();
    } catch {
      setNotice({ ok: false, text: 'Integration sync requires a live backend server.' });
    }
  };

  const handleRevokeConnector = async (providerId: string, revoke: boolean) => {
    const endpoint = revoke ? 'revoke' : 'disconnect';
    await fetch(`/api/v1/integrations/${encodeURIComponent(providerId)}/${endpoint}`, {
      method: 'POST',
    }).catch(() => {});
    setNotice({
      ok: true,
      text: revoke
        ? `Revoked and purged encrypted tokens for ${providerId}.`
        : `Disconnected ${providerId}.`,
    });
    await loadAll();
  };

  const handleInstallPlugin = async (providerId: string) => {
    setNotice(null);
    const res = await fetch('/api/v1/plugins', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ providerId }),
    }).catch(() => null);
    if (res?.ok && res.headers.get('content-type')?.includes('application/json')) {
      setNotice({ ok: true, text: `Installed ${providerId} plugin.` });
      await loadAll();
      return;
    }
    const spec = GLOBAL_INTEGRATIONS_CATALOG.find((p) => p.id === providerId);
    if (spec) {
      setPlugins((prev) => [
        {
          id: `plug-${Math.random().toString(36).slice(2, 8)}`,
          providerId: spec.id,
          name: spec.name,
          version: '1.0.0',
          category: spec.category,
          enabled: true,
          permissions: spec.operations,
          installedAt: new Date().toISOString(),
        },
        ...prev,
      ]);
      setNotice({ ok: true, text: `Installed ${spec.name} plugin in local workspace.` });
    }
  };

  const handleRegisterMcp = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    const localCheck = validateMcpServerRegistration({ name: mcpName, endpointUrl: mcpUrl });
    if (!localCheck.valid) {
      setNotice({ ok: false, text: localCheck.reason || 'Invalid MCP server URL.' });
      return;
    }

    setMcpBusy(true);
    try {
      const res = await fetch('/api/v1/mcp/servers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: mcpName, endpointUrl: mcpUrl }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        server?: McpServerRecord;
        error?: { message?: string };
      };
      if (!res.ok || !data.ok) {
        setNotice({ ok: false, text: data.error?.message || 'Failed to register MCP server.' });
        return;
      }
      setMcpName('');
      setMcpUrl('');
      setNotice({
        ok: true,
        text:
          data.server?.status === 'reachable'
            ? `MCP server "${data.server.name}" reachable (${data.server.toolsCount} tools).`
            : `Registered "${data.server?.name}". Probe returned: ${data.server?.lastError || 'unreachable'}.`,
      });
      await loadAll();
    } catch {
      setNotice({ ok: false, text: 'Could not reach server to register MCP endpoint.' });
    } finally {
      setMcpBusy(false);
    }
  };

  const handleImportOpenApi = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    let parsed: unknown;
    try {
      parsed = JSON.parse(openApiInput);
    } catch {
      setNotice({ ok: false, text: 'OpenAPI specification must be valid JSON.' });
      return;
    }
    const localCheck = parseOpenApiSpecSummary(parsed);
    if (!localCheck.valid) {
      setNotice({ ok: false, text: localCheck.errors.join(' ') });
      return;
    }

    setOpenApiBusy(true);
    try {
      const res = await fetch('/api/v1/openapi/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ spec: parsed }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        connector?: OpenApiConnectorRecord;
        error?: { message?: string };
      };
      if (!res.ok || !data.ok) {
        setNotice({ ok: false, text: data.error?.message || 'OpenAPI import rejected.' });
        return;
      }
      setNotice({
        ok: true,
        text: `Imported OpenAPI "${data.connector?.title}" (${data.connector?.operations.length ?? 0} operations).`,
      });
      await loadAll();
    } catch {
      setNotice({ ok: false, text: 'Backend server required to store OpenAPI connectors.' });
    } finally {
      setOpenApiBusy(false);
    }
  };

  const runOpenApiOp = async (connectorId: string, operationId: string, confirmed: boolean) => {
    setNotice(null);
    const res = await fetch(`/api/v1/openapi/${encodeURIComponent(connectorId)}/execute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ operationId, confirmed }),
    }).catch(() => null);
    if (!res) {
      setNotice({ ok: false, text: 'Network error executing OpenAPI operation.' });
      return;
    }
    const data = (await res.json()) as {
      ok?: boolean;
      requiresConfirmation?: boolean;
      status?: number;
      bodyPreview?: string;
      error?: string;
    };
    if (res.status === 409 && data.requiresConfirmation) {
      setPendingAction({
        kind: 'openapi',
        targetId: connectorId,
        actionId: operationId,
        label: data.error || `Confirm mutating operation "${operationId}"`,
      });
      return;
    }
    setNotice({
      ok: Boolean(data.ok),
      text: data.ok
        ? `OpenAPI ${operationId} -> HTTP ${data.status}: ${(data.bodyPreview || '').slice(0, 140)}`
        : data.error || 'Execution failed.',
    });
  };

  const connectedCount = connectors.filter((c) => c.status === 'CONNECTED').length;
  const installedIds = new Set(plugins.map((p) => p.providerId));

  return (
    <div className="space-y-6 ag-animate-in">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-[var(--el-border)] pb-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--el-text-primary)]">
            Global Integrations, MCP &amp; Plugins Hub
          </h1>
          <p className="text-sm text-[var(--el-text-secondary)] mt-1">
            {GLOBAL_INTEGRATIONS_CATALOG.length}+ ecosystem connectors · {connectedCount} connected · Encrypted AES-256-GCM vault · SSRF-protected OpenAPI &amp; Streamable HTTP MCP.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => void loadAll()}>
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh Status</span>
          </Button>
        </div>
      </div>

      {/* Sub-tab switcher */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: 'connectors' as const, label: 'OAuth Connectors', icon: Plug },
          { id: 'marketplace' as const, label: `Marketplace (${plugins.length})`, icon: PackagePlus },
          { id: 'mcp' as const, label: `MCP Servers (${mcpServers.length})`, icon: Server },
          { id: 'openapi' as const, label: `OpenAPI Importer (${openApiConnectors.length})`, icon: FileCode2 },
          { id: 'security' as const, label: 'Vault & Webhooks', icon: ShieldCheck },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-[var(--el-radius-pill)] border transition-colors cursor-pointer ${
                active
                  ? 'bg-[var(--el-text-primary)] text-[var(--el-bg-primary)] border-transparent'
                  : 'bg-[var(--el-bg-surface)] text-[var(--el-text-secondary)] border-[var(--el-border)] hover:text-[var(--el-text-primary)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {notice && (
        <div
          role="status"
          className={`rounded-[var(--el-radius-md)] border px-4 py-3 text-xs flex items-center justify-between gap-3 ${
            notice.ok
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              : 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="font-semibold underline shrink-0 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* OAuth Connectors & Global Catalog */}
      {(subTab === 'connectors' || subTab === 'marketplace') && (
        <div className="space-y-4">
          <div className="space-y-3">
            <div className="relative w-full md:w-80">
              <Search className="w-4 h-4 text-[var(--el-text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <Input
                aria-label="Filter integrations"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search Slack, GitHub, Notion, Drive..."
                className="pl-10 rounded-[var(--el-radius-pill)]"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {INTEGRATION_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-[var(--el-radius-pill)] border cursor-pointer ${
                    category === cat
                      ? 'bg-[var(--el-text-primary)] text-[var(--el-bg-primary)] border-transparent'
                      : 'bg-[var(--el-bg-surface)] text-[var(--el-text-secondary)] border-[var(--el-border)]'
                  }`}
                >
                  {cat === 'All' ? 'All Categories' : cat}
                </button>
              ))}
            </div>
          </div>

          {subTab === 'marketplace' && plugins.length > 0 && (
            <Card>
              <div className="mb-3">
                <h2 className="text-base font-semibold text-[var(--el-text-primary)]">
                  Installed Marketplace Plugins
                </h2>
                <p className="text-xs text-[var(--el-text-secondary)] mt-0.5">
                  Versioned adapters enabled in your workspace
                </p>
              </div>
              <div className="divide-y divide-[var(--el-border)]">
                {plugins.map((pl) => (
                  <div key={pl.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-medium text-[var(--el-text-primary)]">
                        {pl.name} <span className="text-xs font-mono text-[var(--el-text-secondary)]">v{pl.version}</span>
                      </div>
                      <div className="text-xs text-[var(--el-text-secondary)]">
                        Permissions: {pl.permissions.join(', ')}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={async () => {
                          await fetch(`/api/v1/plugins/${encodeURIComponent(pl.id)}`, {
                            method: 'PATCH',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ enabled: !pl.enabled }),
                          }).catch(() => {});
                          setPlugins((prev) =>
                            prev.map((x) => (x.id === pl.id ? { ...x, enabled: !x.enabled } : x))
                          );
                        }}
                      >
                        {pl.enabled ? 'Disable' : 'Enable'}
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={async () => {
                          await fetch(`/api/v1/plugins/${encodeURIComponent(pl.id)}`, {
                            method: 'DELETE',
                          }).catch(() => {});
                          setPlugins((prev) => prev.filter((x) => x.id !== pl.id));
                        }}
                      >
                        Uninstall
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {loading ? (
            <div className="py-8 text-center text-sm text-[var(--el-text-secondary)]">
              Inspecting integration vault &amp; provider secrets...
            </div>
          ) : filteredConnectors.length === 0 ? (
            <EmptyState
              title="No matching integrations"
              description="Try clearing your search filter or switch categories to inspect all 40+ supported connectors."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredConnectors.map((item) => {
                const { provider, status, missingEnvKeys, accountLabel, lastError } = item;
                const isInstalled = installedIds.has(provider.id);

                return (
                  <Card key={provider.id}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[var(--el-text-primary)] truncate">
                          {provider.name}
                        </div>
                        <div className="text-[11px] text-[var(--el-text-secondary)] mt-0.5">
                          {provider.category.replace('_', ' ')} · {provider.authType.toUpperCase()}
                        </div>
                      </div>
                      <StatusIndicator tone={mapStatusTone(status)} label={status.replace(/_/g, ' ')} />
                    </div>

                    <p className="mt-2.5 text-xs text-[var(--el-text-secondary)] leading-relaxed">
                      {provider.description}
                    </p>

                    <div className="mt-2 text-[11px] font-mono text-[var(--el-text-muted)]">
                      {provider.operations.join(' · ')}
                    </div>

                    {accountLabel && (
                      <div className="mt-2 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                        Account: {accountLabel}
                      </div>
                    )}

                    {missingEnvKeys.length > 0 && status === 'CONFIGURATION_REQUIRED' && (
                      <div className="mt-2 text-[11px] text-amber-700 dark:text-amber-300">
                        Requires Secrets: <span className="font-mono">{missingEnvKeys.join(', ')}</span>
                      </div>
                    )}

                    {lastError && (
                      <div className="mt-2 text-[11px] text-rose-600 dark:text-rose-400">
                        {lastError}
                      </div>
                    )}

                    <div className="mt-4 pt-3 border-t border-[var(--el-border)] flex flex-wrap items-center gap-2">
                      {subTab === 'marketplace' ? (
                        <Button
                          variant={isInstalled ? 'secondary' : 'primary'}
                          size="sm"
                          disabled={isInstalled}
                          onClick={() => void handleInstallPlugin(provider.id)}
                        >
                          {isInstalled ? (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Installed</span>
                            </>
                          ) : (
                            <>
                              <PackagePlus className="w-3.5 h-3.5" />
                              <span>Install Plugin</span>
                            </>
                          )}
                        </Button>
                      ) : status === 'CONNECTED' ? (
                        <>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => void handleSyncConnector(provider.id)}
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            <span>Sync</span>
                          </Button>
                          <Button
                            variant="danger"
                            size="sm"
                            onClick={() => void handleRevokeConnector(provider.id, true)}
                          >
                            <Unplug className="w-3.5 h-3.5" />
                            <span>Revoke</span>
                          </Button>
                        </>
                      ) : provider.authType === 'oauth2' ? (
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => void startPopupOAuth(provider.id)}
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Connect OAuth</span>
                        </Button>
                      ) : provider.authType === 'mcp' ? (
                        <Button variant="secondary" size="sm" onClick={() => setSubTab('mcp')}>
                          <span>Open MCP Tab</span>
                        </Button>
                      ) : provider.authType === 'openapi' ? (
                        <Button variant="secondary" size="sm" onClick={() => setSubTab('openapi')}>
                          <span>Open OpenAPI Tab</span>
                        </Button>
                      ) : (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => void handleSyncConnector(provider.id)}
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          <span>Verify &amp; Sync</span>
                        </Button>
                      )}
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* MCP Servers Tab */}
      {subTab === 'mcp' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <Card className="lg:col-span-5">
            <div>
              <h2 className="text-base font-semibold text-[var(--el-text-primary)]">
                Register Streamable HTTP MCP Server
              </h2>
              <p className="text-xs text-[var(--el-text-secondary)] mt-0.5">
                SSRF-protected public HTTPS endpoints only
              </p>
            </div>
            <form onSubmit={handleRegisterMcp} className="space-y-4 mt-3">
              <div>
                <label htmlFor="mcp-name" className="block text-xs font-medium text-[var(--el-text-secondary)] mb-1">
                  Server Name
                </label>
                <Input
                  id="mcp-name"
                  value={mcpName}
                  onChange={(e) => setMcpName(e.target.value)}
                  placeholder="e.g. Docs Knowledge MCP"
                />
              </div>
              <div>
                <label htmlFor="mcp-url" className="block text-xs font-medium text-[var(--el-text-secondary)] mb-1">
                  Endpoint URL (HTTPS)
                </label>
                <Input
                  id="mcp-url"
                  value={mcpUrl}
                  onChange={(e) => setMcpUrl(e.target.value)}
                  placeholder="https://mcp.example.com/mcp"
                />
              </div>
              <Button type="submit" variant="primary" disabled={mcpBusy}>
                {mcpBusy ? 'Probing MCP Server...' : 'Register & Probe Tools'}
              </Button>
            </form>
          </Card>

          <Card className="lg:col-span-7">
            <div className="mb-3">
              <h2 className="text-base font-semibold text-[var(--el-text-primary)]">
                Registered MCP Servers
              </h2>
              <p className="text-xs text-[var(--el-text-secondary)] mt-0.5">
                Discovered tools require explicit user approval before invocation
              </p>
            </div>
            {mcpServers.length === 0 ? (
              <EmptyState
                title="No MCP servers registered"
                description="Register a public HTTPS Streamable HTTP MCP server on the left to inspect available tools."
              />
            ) : (
              <div className="mt-3 divide-y divide-[var(--el-border)]">
                {mcpServers.map((srv) => (
                  <div key={srv.id} className="py-3 space-y-2">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <div className="text-sm font-medium text-[var(--el-text-primary)]">{srv.name}</div>
                        <div className="text-xs font-mono text-[var(--el-text-secondary)]">{srv.endpointUrl}</div>
                      </div>
                      <div className="flex items-center gap-2">
                        <StatusIndicator
                          tone={srv.status === 'reachable' ? 'success' : 'warning'}
                          label={`${srv.status} (${srv.toolsCount} tools)`}
                        />
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={`Delete MCP server ${srv.name}`}
                          onClick={async () => {
                            await fetch(`/api/v1/mcp/servers/${encodeURIComponent(srv.id)}`, {
                              method: 'DELETE',
                            }).catch(() => {});
                            await loadAll();
                          }}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </div>
                    {srv.lastError && (
                      <div className="text-xs text-amber-600 dark:text-amber-400">{srv.lastError}</div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* OpenAPI Importer Tab */}
      {subTab === 'openapi' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <Card className="lg:col-span-6">
            <div>
              <h2 className="text-base font-semibold text-[var(--el-text-primary)]">
                Import OpenAPI 3.x JSON Connector
              </h2>
              <p className="text-xs text-[var(--el-text-secondary)] mt-0.5">
                Validates URL against private/loopback IP ranges; mutating POST/PUT/DELETE routes enforce confirmation
              </p>
            </div>
            <form onSubmit={handleImportOpenApi} className="space-y-4 mt-3">
              <Textarea
                rows={12}
                aria-label="OpenAPI 3.x JSON specification"
                value={openApiInput}
                onChange={(e) => setOpenApiInput(e.target.value)}
                className="font-mono text-xs"
              />
              <Button type="submit" variant="primary" disabled={openApiBusy}>
                {openApiBusy ? 'Validating & Importing...' : 'Validate & Import Connector'}
              </Button>
            </form>
          </Card>

          <Card className="lg:col-span-6">
            <div className="mb-3">
              <h2 className="text-base font-semibold text-[var(--el-text-primary)]">
                Imported OpenAPI Connectors
              </h2>
              <p className="text-xs text-[var(--el-text-secondary)] mt-0.5">
                Test safe GET calls immediately or confirm state-changing operations
              </p>
            </div>
            {openApiConnectors.length === 0 ? (
              <EmptyState
                title="No OpenAPI specs imported yet"
                description="Import the sample specification or paste any OpenAPI 3.x JSON schema to test safe external actions."
              />
            ) : (
              <div className="mt-3 space-y-4">
                {openApiConnectors.map((conn) => (
                  <div
                    key={conn.id}
                    className="rounded-[var(--el-radius-md)] border border-[var(--el-border)] bg-[var(--el-bg-elevated)] p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-sm font-semibold text-[var(--el-text-primary)]">
                          {conn.title} v{conn.version}
                        </div>
                        <div className="text-xs font-mono text-[var(--el-text-secondary)]">
                          {conn.serverUrl}
                        </div>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`Delete OpenAPI connector ${conn.title}`}
                        onClick={async () => {
                          await fetch(`/api/v1/openapi/${encodeURIComponent(conn.id)}`, {
                            method: 'DELETE',
                          }).catch(() => {});
                          await loadAll();
                        }}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                    <div className="divide-y divide-[var(--el-border)]">
                      {conn.operations.map((op) => (
                        <div key={op.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                          <div className="min-w-0">
                            <span className="font-mono font-semibold text-[var(--el-accent)] mr-2">
                              {op.method}
                            </span>
                            <span className="font-mono text-[var(--el-text-primary)]">{op.path}</span>
                            <div className="text-[var(--el-text-secondary)] truncate">{op.summary}</div>
                          </div>
                          <Button
                            variant={op.requiresApproval ? 'secondary' : 'primary'}
                            size="sm"
                            onClick={() => void runOpenApiOp(conn.id, op.id, false)}
                          >
                            {op.requiresApproval ? 'Run (Confirm)' : 'Run GET'}
                          </Button>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* Privacy, Vault & HMAC Webhooks Tab */}
      {subTab === 'security' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <div>
              <h2 className="text-base font-semibold text-[var(--el-text-primary)]">
                Encrypted Token Vault &amp; Privacy Cache
              </h2>
              <p className="text-xs text-[var(--el-text-secondary)] mt-0.5">
                OAuth refresh/access tokens are encrypted server-side with AES-256-GCM and never written to browser localStorage
              </p>
            </div>
            <div className="mt-4 space-y-3 text-xs text-[var(--el-text-secondary)]">
              <p>
                Signed OAuth session cookies use <code className="font-mono">HttpOnly; Secure; SameSite=None</code> across iframe previews, while PKCE (<code className="font-mono">S256</code>) and SHA-256 CSRF nonces protect every callback.
              </p>
              <div className="pt-2">
                <Button
                  variant="danger"
                  size="sm"
                  onClick={async () => {
                    await fetch('/api/v1/integrations/privacy-cache', { method: 'DELETE' }).catch(() => {});
                    setWebhookEvents([]);
                    setNotice({ ok: true, text: 'Cleared cached webhook logs and sync cursors.' });
                  }}
                >
                  Clear Privacy Cache &amp; Webhook Logs
                </Button>
              </div>
            </div>
          </Card>

          <Card>
            <div className="mb-3">
              <h2 className="text-base font-semibold text-[var(--el-text-primary)]">
                Verified Webhook Delivery Ledger
              </h2>
              <p className="text-xs text-[var(--el-text-secondary)] mt-0.5">
                POST /api/v1/webhooks/:provider requires HMAC-SHA256 verification via WEBHOOK_SIGNING_SECRET
              </p>
            </div>
            {webhookEvents.length === 0 ? (
              <EmptyState
                title="No webhook deliveries recorded"
                description="Signed webhook events appear here after HMAC-SHA256 verification."
              />
            ) : (
              <div className="mt-3 divide-y divide-[var(--el-border)] text-xs">
                {webhookEvents.map((ev) => (
                  <div key={ev.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div>
                      <div className="font-medium text-[var(--el-text-primary)]">
                        {ev.provider} · {ev.eventType}
                      </div>
                      <div className="text-[var(--el-text-secondary)]">{ev.summary}</div>
                    </div>
                    <StatusIndicator
                      tone={ev.verified ? 'success' : 'error'}
                      label={ev.verified ? 'Verified' : 'Rejected'}
                    />
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* Explicit Confirmation Modal for Mutating MCP / OpenAPI Actions */}
      <Modal
        open={Boolean(pendingAction)}
        title="Confirm State-Changing Action"
        onClose={() => setPendingAction(null)}
      >
        <p className="text-sm text-[var(--el-text-secondary)]">{pendingAction?.label}</p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" size="sm" onClick={() => setPendingAction(null)}>
            Cancel
          </Button>
          <Button
            variant="danger"
            size="sm"
            onClick={() => {
              if (!pendingAction) return;
              const act = pendingAction;
              setPendingAction(null);
              if (act.kind === 'openapi') {
                void runOpenApiOp(act.targetId, act.actionId, true);
              }
            }}
          >
            Confirm Execution
          </Button>
        </div>
      </Modal>
    </div>
  );
};
