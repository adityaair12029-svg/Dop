import crypto from 'node:crypto';
import {
  parseOpenApiSpecSummary,
  validateExternalUrlForSsrf,
  validateMcpServerRegistration,
} from '../../src/shared/integrationsCatalog';
import {
  getStoreState,
  persistStoreNow,
  type RegisteredMcpServer,
  type StoredOpenApiConnector,
} from '../store';

export async function registerAndProbeMcpServer(input: {
  name: string;
  endpointUrl: string;
}): Promise<{ ok: true; server: RegisteredMcpServer } | { ok: false; error: string }> {
  const check = validateMcpServerRegistration(input);
  if (!check.valid || !check.endpointUrl || !check.name) {
    return { ok: false, error: check.reason || 'Invalid MCP server configuration.' };
  }

  const now = new Date().toISOString();
  const server: RegisteredMcpServer = {
    id: `mcp-${crypto.randomUUID().slice(0, 8)}`,
    name: check.name,
    endpointUrl: check.endpointUrl,
    transport: 'streamable_http',
    status: 'registered',
    toolsCount: 0,
    tools: [],
    createdAt: now,
  };

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const resp = await fetch(check.endpointUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 'eldorado-tools-list',
        method: 'tools/list',
        params: {},
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (resp.ok) {
      const json = (await resp.json().catch(() => ({}))) as {
        result?: { tools?: Array<{ name: string; description?: string }> };
      };
      const tools = Array.isArray(json.result?.tools)
        ? json.result!.tools.slice(0, 50).map((t) => ({
            name: String(t.name),
            description: typeof t.description === 'string' ? t.description : undefined,
          }))
        : [];
      server.status = 'reachable';
      server.tools = tools;
      server.toolsCount = tools.length;
      server.lastCheckedAt = now;
    } else {
      server.status = 'error';
      server.lastCheckedAt = now;
      server.lastError = `MCP endpoint returned HTTP ${resp.status}`;
    }
  } catch (err) {
    server.status = 'error';
    server.lastCheckedAt = now;
    server.lastError = err instanceof Error ? err.message : 'Unable to reach MCP server.';
  }

  const store = getStoreState();
  store.mcp_servers.unshift(server);
  store.mcp_servers = store.mcp_servers.slice(0, 30);
  persistStoreNow();
  return { ok: true, server };
}

export async function invokeMcpServerTool(params: {
  serverId: string;
  toolName: string;
  args: Record<string, unknown>;
  confirmed?: boolean;
}): Promise<{ ok: boolean; requiresConfirmation?: boolean; result?: unknown; error?: string }> {
  const store = getStoreState();
  const server = store.mcp_servers.find((s) => s.id === params.serverId);
  if (!server) {
    return { ok: false, error: 'MCP server not found.' };
  }
  const ssrf = validateExternalUrlForSsrf(server.endpointUrl);
  if (!ssrf.valid || !ssrf.normalizedUrl) {
    return { ok: false, error: ssrf.reason || 'MCP endpoint blocked by SSRF check.' };
  }
  if (!params.confirmed) {
    return {
      ok: false,
      requiresConfirmation: true,
      error: `Executing MCP tool "${params.toolName}" on "${server.name}" requires explicit confirmation.`,
    };
  }

  try {
    const resp = await fetch(ssrf.normalizedUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: `call-${crypto.randomUUID().slice(0, 8)}`,
        method: 'tools/call',
        params: {
          name: params.toolName,
          arguments: params.args ?? {},
        },
      }),
      signal: AbortSignal.timeout(8000),
    });
    const text = (await resp.text()).slice(0, 64_000);
    return { ok: resp.ok, result: text };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'MCP invocation failed.' };
  }
}

export function importOpenApiConnector(specInput: unknown):
  | { ok: true; connector: StoredOpenApiConnector }
  | { ok: false; errors: string[] } {
  const summary = parseOpenApiSpecSummary(specInput);
  if (!summary.valid || !summary.serverUrl) {
    return { ok: false, errors: summary.errors };
  }
  const connector: StoredOpenApiConnector = {
    id: `openapi-${crypto.randomUUID().slice(0, 8)}`,
    title: summary.title || 'Custom OpenAPI',
    version: summary.version || '1.0.0',
    serverUrl: summary.serverUrl,
    operations: summary.operations,
    createdAt: new Date().toISOString(),
  };
  const store = getStoreState();
  store.openapi_connectors.unshift(connector);
  store.openapi_connectors = store.openapi_connectors.slice(0, 30);
  persistStoreNow();
  return { ok: true, connector };
}

export async function executeSafeOpenApiOperation(params: {
  connectorId: string;
  operationId: string;
  body?: unknown;
  confirmed?: boolean;
}): Promise<{ ok: boolean; requiresConfirmation?: boolean; status?: number; bodyPreview?: string; error?: string }> {
  const store = getStoreState();
  const connector = store.openapi_connectors.find((c) => c.id === params.connectorId);
  if (!connector) {
    return { ok: false, error: 'OpenAPI connector not found.' };
  }
  const op = connector.operations.find((o) => o.id === params.operationId);
  if (!op) {
    return { ok: false, error: 'Operation not found on OpenAPI connector.' };
  }
  if (op.requiresApproval && !params.confirmed) {
    return {
      ok: false,
      requiresConfirmation: true,
      error: `${op.method} ${op.path} mutates remote state and requires explicit confirmation.`,
    };
  }

  const targetUrl = `${connector.serverUrl}${op.path.startsWith('/') ? op.path : `/${op.path}`}`;
  const ssrf = validateExternalUrlForSsrf(targetUrl);
  if (!ssrf.valid || !ssrf.normalizedUrl) {
    return { ok: false, error: ssrf.reason || 'Blocked URL under SSRF protection.' };
  }

  try {
    const resp = await fetch(ssrf.normalizedUrl, {
      method: op.method,
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: op.method !== 'GET' && params.body !== undefined ? JSON.stringify(params.body) : undefined,
      signal: AbortSignal.timeout(7000),
    });
    const text = (await resp.text()).slice(0, 16_000);
    return { ok: resp.ok, status: resp.status, bodyPreview: text };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'HTTP execution failed.' };
  }
}
