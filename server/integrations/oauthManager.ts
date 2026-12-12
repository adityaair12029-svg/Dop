import crypto from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import type { EncryptedTokenBlob } from './vault';
import { encryptSecretPayload } from './vault';

const STATE_TTL_MS = 10 * 60 * 1000;
const MAX_PENDING_STATES = 1000;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_SESSIONS = 5000;

export const STATE_COOKIE_NAME = 'oauth_state_nonce';
export const SESSION_COOKIE_NAME = 'oauth_session';

export interface OAuthProviderConfig {
  id: string;
  name: string;
  authorizeUrl: string;
  tokenUrl: string;
  clientIdEnv: string;
  clientSecretEnv: string;
  defaultScope: string;
  useBasicAuthOnToken?: boolean;
  supportsPkce?: boolean;
  extraAuthorizeParams?: Record<string, string>;
}

export const OAUTH_PROVIDERS: Record<string, OAuthProviderConfig> = {
  github: {
    id: 'github',
    name: 'GitHub',
    authorizeUrl: 'https://github.com/login/oauth/authorize',
    tokenUrl: 'https://github.com/login/oauth/access_token',
    clientIdEnv: 'GITHUB_CLIENT_ID',
    clientSecretEnv: 'GITHUB_CLIENT_SECRET',
    defaultScope: 'read:user repo',
  },
  discord: {
    id: 'discord',
    name: 'Discord',
    authorizeUrl: 'https://discord.com/api/oauth2/authorize',
    tokenUrl: 'https://discord.com/api/oauth2/token',
    clientIdEnv: 'DISCORD_CLIENT_ID',
    clientSecretEnv: 'DISCORD_CLIENT_SECRET',
    defaultScope: 'identify guilds',
    supportsPkce: true,
  },
  slack: {
    id: 'slack',
    name: 'Slack',
    authorizeUrl: 'https://slack.com/oauth/v2/authorize',
    tokenUrl: 'https://slack.com/api/oauth.v2.access',
    clientIdEnv: 'SLACK_CLIENT_ID',
    clientSecretEnv: 'SLACK_CLIENT_SECRET',
    defaultScope: 'channels:read,users:read,chat:write',
  },
  notion: {
    id: 'notion',
    name: 'Notion',
    authorizeUrl: 'https://api.notion.com/v1/oauth/authorize',
    tokenUrl: 'https://api.notion.com/v1/oauth/token',
    clientIdEnv: 'NOTION_CLIENT_ID',
    clientSecretEnv: 'NOTION_CLIENT_SECRET',
    defaultScope: '',
    useBasicAuthOnToken: true,
    extraAuthorizeParams: { owner: 'user' },
  },
  spotify: {
    id: 'spotify',
    name: 'Spotify',
    authorizeUrl: 'https://accounts.spotify.com/authorize',
    tokenUrl: 'https://accounts.spotify.com/api/token',
    clientIdEnv: 'SPOTIFY_CLIENT_ID',
    clientSecretEnv: 'SPOTIFY_CLIENT_SECRET',
    defaultScope: 'user-read-playback-state user-read-currently-playing',
    useBasicAuthOnToken: true,
    supportsPkce: true,
  },
  microsoft_365: {
    id: 'microsoft_365',
    name: 'Microsoft 365',
    authorizeUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
    tokenUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
    clientIdEnv: 'MICROSOFT_CLIENT_ID',
    clientSecretEnv: 'MICROSOFT_CLIENT_SECRET',
    defaultScope: 'offline_access User.Read Mail.Read Calendars.Read Files.Read',
    supportsPkce: true,
  },
  google_workspace: {
    id: 'google_workspace',
    name: 'Google Workspace',
    authorizeUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: 'https://oauth2.googleapis.com/token',
    clientIdEnv: 'GOOGLE_OAUTH_CLIENT_ID',
    clientSecretEnv: 'GOOGLE_OAUTH_CLIENT_SECRET',
    defaultScope:
      'openid email profile https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/calendar.readonly',
    supportsPkce: true,
    extraAuthorizeParams: { access_type: 'offline', prompt: 'consent' },
  },
  youtube: {
    id: 'youtube',
    name: 'YouTube Data API',
    authorizeUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: 'https://oauth2.googleapis.com/token',
    clientIdEnv: 'GOOGLE_OAUTH_CLIENT_ID',
    clientSecretEnv: 'GOOGLE_OAUTH_CLIENT_SECRET',
    defaultScope: 'https://www.googleapis.com/auth/youtube.readonly',
    supportsPkce: true,
    extraAuthorizeParams: { access_type: 'offline' },
  },
  zoom: {
    id: 'zoom',
    name: 'Zoom Meetings',
    authorizeUrl: 'https://zoom.us/oauth/authorize',
    tokenUrl: 'https://zoom.us/oauth/token',
    clientIdEnv: 'ZOOM_CLIENT_ID',
    clientSecretEnv: 'ZOOM_CLIENT_SECRET',
    defaultScope: 'meeting:read user:read',
    useBasicAuthOnToken: true,
  },
  atlassian_jira: {
    id: 'atlassian_jira',
    name: 'Jira Software',
    authorizeUrl: 'https://auth.atlassian.com/authorize',
    tokenUrl: 'https://auth.atlassian.com/oauth/token',
    clientIdEnv: 'ATLASSIAN_CLIENT_ID',
    clientSecretEnv: 'ATLASSIAN_CLIENT_SECRET',
    defaultScope: 'read:jira-work write:jira-work offline_access',
    extraAuthorizeParams: { audience: 'api.atlassian.com', prompt: 'consent' },
  },
  confluence: {
    id: 'confluence',
    name: 'Atlassian Confluence',
    authorizeUrl: 'https://auth.atlassian.com/authorize',
    tokenUrl: 'https://auth.atlassian.com/oauth/token',
    clientIdEnv: 'ATLASSIAN_CLIENT_ID',
    clientSecretEnv: 'ATLASSIAN_CLIENT_SECRET',
    defaultScope: 'read:confluence-content.all offline_access',
    extraAuthorizeParams: { audience: 'api.atlassian.com', prompt: 'consent' },
  },
  linear: {
    id: 'linear',
    name: 'Linear',
    authorizeUrl: 'https://linear.app/oauth/authorize',
    tokenUrl: 'https://api.linear.app/oauth/token',
    clientIdEnv: 'LINEAR_CLIENT_ID',
    clientSecretEnv: 'LINEAR_CLIENT_SECRET',
    defaultScope: 'read,issues:create',
  },
  dropbox: {
    id: 'dropbox',
    name: 'Dropbox',
    authorizeUrl: 'https://www.dropbox.com/oauth2/authorize',
    tokenUrl: 'https://api.dropboxapi.com/oauth2/token',
    clientIdEnv: 'DROPBOX_CLIENT_ID',
    clientSecretEnv: 'DROPBOX_CLIENT_SECRET',
    defaultScope: 'files.metadata.read',
    supportsPkce: true,
    extraAuthorizeParams: { token_access_type: 'offline' },
  },
  gitlab: {
    id: 'gitlab',
    name: 'GitLab',
    authorizeUrl: 'https://gitlab.com/oauth/authorize',
    tokenUrl: 'https://gitlab.com/oauth/token',
    clientIdEnv: 'GITLAB_CLIENT_ID',
    clientSecretEnv: 'GITLAB_CLIENT_SECRET',
    defaultScope: 'read_user read_api',
    supportsPkce: true,
  },
};

interface PendingStateEntry {
  providerId: string;
  nonceHash: string;
  codeVerifier?: string;
  expiresAt: number;
}

interface SessionEntry {
  providers: Record<string, EncryptedTokenBlob>;
  expiresAt: number;
}

const globalStore = globalThis as typeof globalThis & {
  __eldoradoOAuthPendingStates?: Map<string, PendingStateEntry>;
  __eldoradoOAuthSessions?: Map<string, SessionEntry>;
};

const pendingStates = (globalStore.__eldoradoOAuthPendingStates ??= new Map());
const sessions = (globalStore.__eldoradoOAuthSessions ??= new Map());

export function parseCookieHeader(req: IncomingMessage): Record<string, string> {
  const header = req.headers.cookie;
  const result: Record<string, string> = {};
  if (!header) return result;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const k = part.slice(0, eq).trim();
    const v = part.slice(eq + 1).trim();
    if (!k) continue;
    try {
      result[k] = decodeURIComponent(v);
    } catch {
      result[k] = v;
    }
  }
  return result;
}

export function getAppUrl(): string {
  const raw = process.env['APP_URL']?.trim();
  if (raw && raw !== 'MY_APP_URL' && /^https?:\/\//i.test(raw)) {
    return raw.replace(/\/+$/, '');
  }
  return 'http://localhost:3000';
}

export function getExpectedOrigin(): string {
  return new URL(getAppUrl()).origin;
}

export function isAllowedRequestOrigin(originHeader: string | undefined): boolean {
  if (!originHeader) return false;
  return originHeader === getExpectedOrigin();
}

export function getRedirectUri(callbackPath = '/auth/callback'): string {
  return `${getAppUrl()}${callbackPath}`;
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

function sha256Base64Url(value: string): string {
  return crypto
    .createHash('sha256')
    .update(value, 'utf8')
    .digest('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

export function isOAuthProviderConfigured(providerId: string): {
  configured: boolean;
  missingEnvKeys: string[];
} {
  const spec = OAUTH_PROVIDERS[providerId];
  if (!spec) {
    return { configured: false, missingEnvKeys: [] };
  }
  const missing: string[] = [];
  const cid = process.env[spec.clientIdEnv]?.trim();
  const csec = process.env[spec.clientSecretEnv]?.trim();
  if (!cid) missing.push(spec.clientIdEnv);
  if (!csec) missing.push(spec.clientSecretEnv);
  return { configured: missing.length === 0, missingEnvKeys: missing };
}

export function createOAuthAuthorizationUrl(providerId: string):
  | { ok: true; url: string; nonce: string; providerName: string }
  | { ok: false; error: string; missingEnvKeys: string[] } {
  const spec = OAUTH_PROVIDERS[providerId];
  if (!spec) {
    return { ok: false, error: `Unknown OAuth provider "${providerId}".`, missingEnvKeys: [] };
  }
  const conf = isOAuthProviderConfigured(providerId);
  if (!conf.configured) {
    return {
      ok: false,
      error: `${spec.name} is not configured yet. Add ${conf.missingEnvKeys.join(' and ')} to Settings > Secrets.`,
      missingEnvKeys: conf.missingEnvKeys,
    };
  }

  const now = Date.now();
  for (const [k, v] of pendingStates.entries()) {
    if (v.expiresAt <= now) pendingStates.delete(k);
  }
  while (pendingStates.size >= MAX_PENDING_STATES) {
    const oldest = pendingStates.keys().next().value;
    if (!oldest) break;
    pendingStates.delete(oldest);
  }

  const state = crypto.randomBytes(32).toString('hex');
  const nonce = crypto.randomBytes(32).toString('hex');
  const codeVerifier = spec.supportsPkce ? crypto.randomBytes(32).toString('base64url') : undefined;

  pendingStates.set(state, {
    providerId,
    nonceHash: sha256Hex(nonce),
    codeVerifier,
    expiresAt: now + STATE_TTL_MS,
  });

  const params = new URLSearchParams({
    client_id: process.env[spec.clientIdEnv]!.trim(),
    redirect_uri: getRedirectUri('/auth/callback'),
    response_type: 'code',
    state,
  });

  if (spec.defaultScope) {
    params.set('scope', spec.defaultScope);
  }
  if (codeVerifier) {
    params.set('code_challenge', sha256Base64Url(codeVerifier));
    params.set('code_challenge_method', 'S256');
  }
  if (spec.extraAuthorizeParams) {
    for (const [k, v] of Object.entries(spec.extraAuthorizeParams)) {
      params.set(k, v);
    }
  }

  return {
    ok: true,
    url: `${spec.authorizeUrl}?${params.toString()}`,
    nonce,
    providerName: spec.name,
  };
}

export function consumeOAuthState(
  incomingState: string | undefined,
  cookieNonce: string | undefined
): { valid: boolean; providerId?: string; codeVerifier?: string } {
  if (!incomingState || !cookieNonce) return { valid: false };
  const entry = pendingStates.get(incomingState);
  if (!entry) return { valid: false };
  pendingStates.delete(incomingState);
  if (entry.expiresAt <= Date.now()) return { valid: false };

  const expectedBuf = Buffer.from(entry.nonceHash, 'utf8');
  const actualBuf = Buffer.from(sha256Hex(cookieNonce), 'utf8');
  if (expectedBuf.length !== actualBuf.length || !crypto.timingSafeEqual(expectedBuf, actualBuf)) {
    return { valid: false };
  }
  return { valid: true, providerId: entry.providerId, codeVerifier: entry.codeVerifier };
}

export function saveOAuthSessionProviderToken(
  sessionId: string,
  providerId: string,
  tokenPayload: Record<string, unknown>
): void {
  const now = Date.now();
  for (const [k, v] of sessions.entries()) {
    if (v.expiresAt <= now) sessions.delete(k);
  }
  while (sessions.size >= MAX_SESSIONS) {
    const oldest = sessions.keys().next().value;
    if (!oldest) break;
    sessions.delete(oldest);
  }
  const existing = sessions.get(sessionId) ?? { providers: {}, expiresAt: now + SESSION_TTL_MS };
  existing.providers[providerId] = encryptSecretPayload(tokenPayload);
  existing.expiresAt = now + SESSION_TTL_MS;
  sessions.set(sessionId, existing);
}

export function removeOAuthSessionProvider(sessionId: string | undefined, providerId: string): void {
  if (!sessionId) return;
  const existing = sessions.get(sessionId);
  if (!existing) return;
  delete existing.providers[providerId];
}

export async function exchangeOAuthCode(params: {
  providerId: string;
  code: string;
  codeVerifier?: string;
}): Promise<{ ok: true; tokenData: Record<string, unknown> } | { ok: false; error: string }> {
  const spec = OAUTH_PROVIDERS[params.providerId];
  if (!spec) {
    return { ok: false, error: 'Unsupported OAuth provider.' };
  }

  const clientId = process.env[spec.clientIdEnv]?.trim() || '';
  const clientSecret = process.env[spec.clientSecretEnv]?.trim() || '';
  if (!clientId || !clientSecret) {
    return { ok: false, error: `${spec.name} client credentials are missing on the server.` };
  }

  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/x-www-form-urlencoded',
  };

  const form = new URLSearchParams({
    grant_type: 'authorization_code',
    code: params.code,
    redirect_uri: getRedirectUri('/auth/callback'),
  });

  if (spec.useBasicAuthOnToken) {
    const creds = Buffer.from(`${clientId}:${clientSecret}`, 'utf8').toString('base64');
    headers.Authorization = `Basic ${creds}`;
  } else {
    form.set('client_id', clientId);
    form.set('client_secret', clientSecret);
  }

  if (params.codeVerifier) {
    form.set('code_verifier', params.codeVerifier);
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    const resp = await fetch(spec.tokenUrl, {
      method: 'POST',
      headers,
      body: form,
      signal: controller.signal,
    });
    clearTimeout(timer);

    const text = await resp.text();
    let parsed: Record<string, unknown> = {};
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
    } catch {
      return { ok: false, error: `${spec.name} returned non-JSON token response (${resp.status}).` };
    }

    const accessToken = typeof parsed.access_token === 'string' ? parsed.access_token : '';
    if (!resp.ok || !accessToken) {
      const errMsg =
        typeof parsed.error_description === 'string'
          ? parsed.error_description
          : typeof parsed.error === 'string'
            ? parsed.error
            : `Token exchange returned HTTP ${resp.status}`;
      return { ok: false, error: errMsg };
    }

    return { ok: true, tokenData: parsed };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'OAuth token exchange failed.' };
  }
}

export function renderOAuthCallbackHtml(success: boolean, errorMessage?: string): string {
  const payload = success
    ? { type: 'OAUTH_AUTH_SUCCESS' }
    : { type: 'OAUTH_AUTH_ERROR', error: errorMessage || 'Authentication failed' };
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  const statusText = success
    ? 'Authentication successful. This window will close automatically.'
    : 'Authentication failed. You can close this window and try again.';

  return `<!doctype html>
<html>
  <head><meta charset="utf-8" /><title>ELDORADO X OAuth Callback</title></head>
  <body style="font-family:system-ui,sans-serif;background:#070708;color:#fff;padding:24px;text-align:center;">
    <script>
      (function () {
        var msg = ${safeJson};
        if (window.opener) {
          window.opener.postMessage(msg, window.location.origin);
          window.close();
        } else {
          window.location.href = '/';
        }
      })();
    </script>
    <p>${statusText}</p>
  </body>
</html>`;
}
