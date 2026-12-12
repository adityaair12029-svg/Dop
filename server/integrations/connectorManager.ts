import {
  GLOBAL_INTEGRATIONS_CATALOG,
  type ConnectorStatus,
  type IntegrationProviderSpec,
} from '../../src/shared/integrationsCatalog';
import { getStoreState, persistStoreNow, type StoredIntegrationConnection } from '../store';
import { isOAuthProviderConfigured, OAUTH_PROVIDERS } from './oauthManager';
import { decryptSecretPayload, encryptSecretPayload } from './vault';

export interface PublicConnectorStatus {
  provider: IntegrationProviderSpec;
  status: ConnectorStatus;
  missingEnvKeys: string[];
  accountLabel?: string;
  connectedAt?: string;
  lastSyncAt?: string;
  lastError?: string;
}

function getEnvKeysReady(envKeys: string[]): { ready: boolean; missing: string[] } {
  const missing = envKeys.filter((k) => {
    const val = process.env[k]?.trim();
    return !val || val === 'MY_GEMINI_API_KEY' || val === 'MY_APP_URL';
  });
  return { ready: missing.length === 0, missing };
}

export function getAllConnectorStatuses(): PublicConnectorStatus[] {
  const store = getStoreState();
  return GLOBAL_INTEGRATIONS_CATALOG.map((provider) => {
    const stored = store.integration_connections[provider.id];
    const oauthConf = OAUTH_PROVIDERS[provider.id]
      ? isOAuthProviderConfigured(provider.id)
      : null;
    const envCheck = getEnvKeysReady(provider.envKeys);

    if (stored && stored.status === 'CONNECTED' && stored.encryptedSecret) {
      return {
        provider,
        status: 'CONNECTED',
        missingEnvKeys: [],
        accountLabel: stored.accountLabel,
        connectedAt: stored.connectedAt,
        lastSyncAt: stored.lastSyncAt,
        lastError: stored.lastError,
      };
    }

    if (stored && (stored.status === 'REVOKED' || stored.status === 'ERROR' || stored.status === 'TOKEN_EXPIRED')) {
      return {
        provider,
        status: stored.status,
        missingEnvKeys: oauthConf ? oauthConf.missingEnvKeys : envCheck.missing,
        accountLabel: stored.accountLabel,
        lastSyncAt: stored.lastSyncAt,
        lastError: stored.lastError,
      };
    }

    if (provider.authType === 'mcp' || provider.authType === 'openapi') {
      const hasAny =
        provider.authType === 'mcp'
          ? store.mcp_servers.length > 0
          : store.openapi_connectors.length > 0;
      return {
        provider,
        status: hasAny ? 'CONNECTED' : 'NOT_CONNECTED',
        missingEnvKeys: [],
        accountLabel: hasAny
          ? provider.authType === 'mcp'
            ? `${store.mcp_servers.length} server(s)`
            : `${store.openapi_connectors.length} spec(s)`
          : undefined,
      };
    }

    if (provider.id === 'home_assistant') {
      const configured =
        store.smart_home.provider === 'home_assistant' && Boolean(store.smart_home.base_url);
      return {
        provider,
        status: configured ? 'CONNECTED' : 'CONFIGURATION_REQUIRED',
        missingEnvKeys: configured ? [] : envCheck.missing,
        lastSyncAt: store.smart_home.last_sync_at,
        lastError: store.smart_home.last_error,
      };
    }

    if (oauthConf) {
      return {
        provider,
        status: oauthConf.configured ? 'NOT_CONNECTED' : 'CONFIGURATION_REQUIRED',
        missingEnvKeys: oauthConf.missingEnvKeys,
      };
    }

    return {
      provider,
      status: envCheck.ready ? 'NOT_CONNECTED' : 'CONFIGURATION_REQUIRED',
      missingEnvKeys: envCheck.missing,
    };
  });
}

export function saveConnectedIntegration(params: {
  providerId: string;
  tokenData: Record<string, unknown>;
  accountLabel?: string;
  scopes?: string[];
}): StoredIntegrationConnection {
  const store = getStoreState();
  const now = new Date().toISOString();
  const record: StoredIntegrationConnection = {
    providerId: params.providerId,
    status: 'CONNECTED',
    accountLabel: params.accountLabel,
    scopes: params.scopes ?? [],
    connectedAt: now,
    lastSyncAt: now,
    encryptedSecret: encryptSecretPayload(params.tokenData),
  };
  store.integration_connections[params.providerId] = record;
  persistStoreNow();
  return record;
}

export function disconnectIntegration(providerId: string, markRevoked = false): boolean {
  const store = getStoreState();
  const existing = store.integration_connections[providerId];
  if (!existing) {
    return false;
  }
  if (markRevoked) {
    store.integration_connections[providerId] = {
      providerId,
      status: 'REVOKED',
      scopes: [],
      lastError: 'Disconnected and tokens purged by user.',
    };
  } else {
    delete store.integration_connections[providerId];
  }
  persistStoreNow();
  return true;
}

export async function syncConnectedIntegration(providerId: string): Promise<{
  ok: boolean;
  status: ConnectorStatus;
  summary: string;
  items?: Array<{ id: string; title: string; subtitle: string }>;
}> {
  const store = getStoreState();
  const conn = store.integration_connections[providerId];
  const tokenObj = decryptSecretPayload<{ access_token?: string }>(conn?.encryptedSecret);

  if (providerId === 'telegram_bot') {
    const botToken = process.env['TELEGRAM_BOT_TOKEN']?.trim();
    if (!botToken) {
      return {
        ok: false,
        status: 'CONFIGURATION_REQUIRED',
        summary: 'TELEGRAM_BOT_TOKEN is not configured in Settings > Secrets.',
      };
    }
    const resp = await fetch(`https://api.telegram.org/bot${encodeURIComponent(botToken)}/getMe`, {
      signal: AbortSignal.timeout(7000),
    });
    const json = (await resp.json()) as { ok?: boolean; result?: { username?: string }; description?: string };
    if (!resp.ok || !json.ok) {
      return { ok: false, status: 'ERROR', summary: json.description || 'Telegram Bot API call failed.' };
    }
    store.integration_connections[providerId] = {
      providerId,
      status: 'CONNECTED',
      accountLabel: `@${json.result?.username || 'bot'}`,
      scopes: ['bot:getMe'],
      lastSyncAt: new Date().toISOString(),
    };
    persistStoreNow();
    return {
      ok: true,
      status: 'CONNECTED',
      summary: `Verified Telegram Bot @${json.result?.username || 'bot'}.`,
    };
  }

  if (providerId === 'vercel') {
    const token = process.env['VERCEL_TOKEN']?.trim();
    if (!token) {
      return {
        ok: false,
        status: 'CONFIGURATION_REQUIRED',
        summary: 'VERCEL_TOKEN is not configured in Settings > Secrets.',
      };
    }
    const resp = await fetch('https://api.vercel.com/v9/projects?limit=5', {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(7000),
    });
    const json = (await resp.json()) as { projects?: Array<{ id: string; name: string; framework?: string }>; error?: { message?: string } };
    if (!resp.ok) {
      return { ok: false, status: 'ERROR', summary: json.error?.message || `Vercel API returned HTTP ${resp.status}` };
    }
    const items = (json.projects ?? []).map((p) => ({
      id: p.id,
      title: p.name,
      subtitle: p.framework || 'Vercel project',
    }));
    store.integration_connections[providerId] = {
      providerId,
      status: 'CONNECTED',
      accountLabel: `${items.length} Vercel project(s)`,
      scopes: ['projects:read'],
      lastSyncAt: new Date().toISOString(),
    };
    persistStoreNow();
    return { ok: true, status: 'CONNECTED', summary: `Synced ${items.length} Vercel project(s).`, items };
  }

  if (!conn || !tokenObj?.access_token) {
    return {
      ok: false,
      status: 'NOT_CONNECTED',
      summary: 'Connect this integration via OAuth first to run live sync.',
    };
  }

  try {
    if (providerId === 'github') {
      const resp = await fetch('https://api.github.com/user/repos?per_page=5&sort=updated', {
        headers: {
          Authorization: `Bearer ${tokenObj.access_token}`,
          Accept: 'application/vnd.github+json',
        },
        signal: AbortSignal.timeout(7000),
      });
      if (!resp.ok) {
        return { ok: false, status: 'ERROR', summary: `GitHub API returned HTTP ${resp.status}.` };
      }
      const repos = (await resp.json()) as Array<{ id: number; full_name: string; private: boolean }>;
      conn.lastSyncAt = new Date().toISOString();
      persistStoreNow();
      return {
        ok: true,
        status: 'CONNECTED',
        summary: `Synced ${repos.length} recent GitHub repository record(s).`,
        items: repos.map((r) => ({
          id: String(r.id),
          title: r.full_name,
          subtitle: r.private ? 'Private repo' : 'Public repo',
        })),
      };
    }

    conn.lastSyncAt = new Date().toISOString();
    persistStoreNow();
    return {
      ok: true,
      status: 'CONNECTED',
      summary: `Verified encrypted session for ${providerId}.`,
    };
  } catch (err) {
    return {
      ok: false,
      status: 'ERROR',
      summary: err instanceof Error ? err.message : 'Sync failed.',
    };
  }
}
