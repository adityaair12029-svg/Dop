import crypto from 'node:crypto';
import type { Express, Request } from 'express';
import { ACTION_CATALOG, validateDopeAction, type ActiveViewerContext } from '../src/shared/actions';
import { AGENT_TOOL_REGISTRY, buildDeterministicPlan } from '../src/shared/agentEngine';
import {
  getUniversalCommandCatalog,
  inspectCapabilityAvailability,
} from '../src/shared/commandRegistry';
import {
  GLOBAL_INTEGRATIONS_CATALOG,
  INTEGRATION_CATEGORIES,
} from '../src/shared/integrationsCatalog';
import {
  PERSONA_PRESETS,
  VOICE_CATALOG,
  selectConsistentVoice,
} from '../src/shared/voiceCatalog';
import {
  cancelAgentTask,
  controlHomeAssistantEntity,
  createAndStartAgentTask,
  createWorkflow,
  decideApproval,
  getBriefingSnapshot,
  installSkillFromManifest,
  pauseAgentTask,
  resumeAgentTask,
  setRuntimeHomeAssistantConfig,
  startWorkflowScheduler,
  syncHomeAssistantEntities,
} from './agentService';
import { runUnifiedCommandTurn } from './commandEngine';
import { getServerConfig } from './core/config';
import { sendApiError } from './core/errors';
import { attachRequestId, getRequestId, logEvent } from './core/logger';
import {
  analyzeMultimodalWithGemini,
  isGeminiConfigured,
  synthesizeSpeechWithGemini,
} from './geminiService';
import {
  disconnectIntegration,
  getAllConnectorStatuses,
  saveConnectedIntegration,
  syncConnectedIntegration,
} from './integrations/connectorManager';
import {
  executeSafeOpenApiOperation,
  importOpenApiConnector,
  invokeMcpServerTool,
  registerAndProbeMcpServer,
} from './integrations/mcpAndOpenApi';
import {
  SESSION_COOKIE_NAME,
  STATE_COOKIE_NAME,
  consumeOAuthState,
  createOAuthAuthorizationUrl,
  exchangeOAuthCode,
  getExpectedOrigin,
  isAllowedRequestOrigin,
  parseCookieHeader,
  removeOAuthSessionProvider,
  renderOAuthCallbackHtml,
  saveOAuthSessionProviderToken,
} from './integrations/oauthManager';
import { verifyWebhookHmacSignature } from './integrations/vault';
import {
  addMemory,
  createConversation,
  deleteConversation,
  deleteMemory,
  getStoreState,
  logDeviceExecution,
  markNotificationRead,
  persistStoreNow,
  updateHistoryStatus,
  updateMemory,
  updateSettings,
  type InstalledMarketplacePlugin,
  type MemoryCategory,
} from './store';

function checkCookieBoundMutationOrigin(req: Request): boolean {
  const cookies = parseCookieHeader(req);
  if (!cookies[SESSION_COOKIE_NAME]) {
    return true;
  }
  const origin = req.headers.origin;
  if (!origin) return true;
  if (isAllowedRequestOrigin(origin)) return true;
  try {
    const parsed = new URL(origin);
    const expected = new URL(getExpectedOrigin());
    if (parsed.hostname === expected.hostname) return true;
    if (process.env.NODE_ENV !== 'production' && (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

export function registerV1Routes(app: Express): void {
  startWorkflowScheduler();
  app.use('/api/v1', attachRequestId);

  app.use('/api/v1', (req, res, next) => {
    const origin = req.headers.origin;
    if (origin && (origin.startsWith('chrome-extension://') || origin.startsWith('extension://'))) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,PUT,DELETE,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization,X-Request-Id');
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
    }
    next();
  });

  // OAuth 2.0 Callback Route (Registered with & without trailing slash, iframe-safe popup closure)
  app.get(['/auth/callback', '/auth/callback/'], async (req, res) => {
    const code = typeof req.query.code === 'string' ? req.query.code : '';
    const state = typeof req.query.state === 'string' ? req.query.state : '';
    const oauthErr = typeof req.query.error === 'string' ? req.query.error : '';

    const cookies = parseCookieHeader(req);
    const cookieNonce = cookies[STATE_COOKIE_NAME];

    res.clearCookie(STATE_COOKIE_NAME, {
      httpOnly: true,
      secure: true,
      sameSite: 'none',
      path: '/auth/callback',
    });

    if (oauthErr) {
      res
        .status(200)
        .type('text/html; charset=utf-8')
        .send(renderOAuthCallbackHtml(false, `Provider declined authorization (${oauthErr}).`));
      return;
    }

    const check = consumeOAuthState(state, cookieNonce);
    if (!check.valid || !check.providerId || !code) {
      res
        .status(200)
        .type('text/html; charset=utf-8')
        .send(renderOAuthCallbackHtml(false, 'OAuth state mismatch or missing authorization code.'));
      return;
    }

    const exchanged = await exchangeOAuthCode({
      providerId: check.providerId,
      code,
      codeVerifier: check.codeVerifier,
    });

    if (!exchanged.ok) {
      res
        .status(200)
        .type('text/html; charset=utf-8')
        .send(renderOAuthCallbackHtml(false, exchanged.error));
      return;
    }

    const scopeRaw = typeof exchanged.tokenData.scope === 'string' ? exchanged.tokenData.scope : '';
    const scopes = scopeRaw ? scopeRaw.split(/[\s,]+/).filter(Boolean) : [];
    const accountLabel =
      typeof exchanged.tokenData.team === 'object' && exchanged.tokenData.team !== null
        ? String((exchanged.tokenData.team as { name?: string }).name || `${check.providerId} workspace`)
        : `${check.providerId} connected`;

    saveConnectedIntegration({
      providerId: check.providerId,
      tokenData: exchanged.tokenData,
      accountLabel,
      scopes,
    });

    const sessionId = cookies[SESSION_COOKIE_NAME] || crypto.randomBytes(24).toString('hex');
    saveOAuthSessionProviderToken(sessionId, check.providerId, exchanged.tokenData);
    res.cookie(SESSION_COOKIE_NAME, sessionId, {
      httpOnly: true,
      secure: true,
      sameSite: 'none',
      path: '/',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    res.status(200).type('text/html; charset=utf-8').send(renderOAuthCallbackHtml(true));
  });

  app.get('/api/v1/health', (_req, res) => {
    const config = getServerConfig();
    const state = getStoreState();
    const connectedIntegrations = Object.values(state.integration_connections).filter(
      (c) => c.status === 'CONNECTED'
    ).length;

    res.json({
      ok: true,
      version: '1.5.1',
      product: 'ELDORADO X',
      schema_version: state.schemaVersion,
      gemini_configured: isGeminiConfigured(),
      models: {
        reasoning: config.geminiModel,
        live: config.geminiLiveModel,
        tts: config.geminiTtsModel,
      },
      smart_home: {
        provider: state.smart_home.provider,
        configured: state.smart_home.provider === 'home_assistant' && Boolean(state.smart_home.base_url),
        entity_count: state.smart_home.entities.length,
      },
      connected_devices: state.devices.filter((d) => d.status === 'connected').length,
      connected_integrations: connectedIntegrations,
      installed_plugins: state.installed_plugins.length,
      mcp_servers: state.mcp_servers.length,
      openapi_connectors: state.openapi_connectors.length,
      active_tasks: state.agent_tasks.filter(
        (t) => t.status === 'EXECUTING' || t.status === 'AWAITING_APPROVAL'
      ).length,
      pending_approvals: state.approvals.filter((a) => a.status === 'pending').length,
      catalog_count: ACTION_CATALOG.length,
      usage_metrics: state.usage_metrics,
    });
  });

  app.get('/api/v1/conversations', (_req, res) => {
    res.json({ ok: true, conversations: getStoreState().conversations });
  });

  app.post('/api/v1/conversations', (req, res) => {
    const title = typeof req.body?.title === 'string' ? req.body.title : undefined;
    const conversation = createConversation(title);
    res.status(201).json({ ok: true, conversation });
  });

  app.delete('/api/v1/conversations/:id', (req, res) => {
    const deleted = deleteConversation(req.params.id);
    if (!deleted) {
      sendApiError(res, 400, 'VALIDATION_ERROR', 'Cannot delete default or unknown conversation.', getRequestId(req));
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/v1/assistant/turn', async (req, res) => {
    const reqId = getRequestId(req);
    const body = req.body as {
      text?: unknown;
      language?: unknown;
      conversationId?: string;
      context?: Partial<ActiveViewerContext>;
    };
    if (typeof body?.text !== 'string' || !body.text.trim()) {
      sendApiError(res, 400, 'VALIDATION_ERROR', 'Utterance text is required.', reqId);
      return;
    }

    const result = await runUnifiedCommandTurn({
      text: body.text,
      language: typeof body.language === 'string' ? body.language : undefined,
      conversationId: body.conversationId,
      context: body.context,
      requestId: reqId,
    });

    logEvent('info', 'assistant_turn_completed', {
      requestId: reqId,
      action: result.action.action,
      riskClass: result.risk_class,
      source: result.ai_source,
      status: result.status,
    });

    res.json({
      ok: true,
      ...result,
    });
  });

  app.post('/api/v1/assistant/multimodal', async (req, res) => {
    const reqId = getRequestId(req);
    const body = req.body as {
      prompt?: string;
      mimeType?: string;
      dataBase64?: string;
      language?: string;
    };
    if (!body?.mimeType || !body?.dataBase64) {
      sendApiError(res, 400, 'VALIDATION_ERROR', 'mimeType and base64 attachment data are required.', reqId);
      return;
    }
    if (body.dataBase64.length > 4_000_000) {
      sendApiError(res, 400, 'VALIDATION_ERROR', 'Attachment exceeds 3MB binary size cap.', reqId);
      return;
    }

    const result = await analyzeMultimodalWithGemini({
      prompt: typeof body.prompt === 'string' ? body.prompt.slice(0, 600) : '',
      mimeType: body.mimeType,
      dataBase64: body.dataBase64,
      language: body.language || getStoreState().settings.language,
    });

    res.json({ requestId: reqId, ...result });
  });

  // Part 2 Universal Command Engine Endpoints
  app.get('/api/v1/commands/capabilities', (req, res) => {
    const store = getStoreState();
    const activePlatform =
      typeof req.query.platform === 'string'
        ? (req.query.platform as ActiveViewerContext['platform'])
        : 'web';
    const connectedIntegrations = Object.entries(store.integration_connections)
      .filter(([, conn]) => conn.status === 'CONNECTED')
      .map(([id]) => id);
    const companionConnected = store.devices.some(
      (d) =>
        d.status === 'connected' &&
        (d.platform === 'windows' || d.platform === 'macos' || d.platform === 'linux')
    );
    const extensionConnected = store.devices.some(
      (d) => d.status === 'connected' && d.platform === 'browser_extension'
    );

    const catalog = getUniversalCommandCatalog().map((cmd) => ({
      ...cmd,
      availability: inspectCapabilityAvailability(cmd, {
        activePlatform,
        companionConnected,
        extensionConnected,
        hasGmailToken: connectedIntegrations.includes('google_workspace'),
        connectedIntegrations,
      }),
    }));

    res.json({ ok: true, activePlatform, commands: catalog });
  });

  app.get('/api/v1/commands/history', (_req, res) => {
    const store = getStoreState();
    res.json({ ok: true, ledger: store.command_ledger, history: store.history });
  });

  app.post('/api/v1/commands/interpret', async (req, res) => {
    const reqId = getRequestId(req);
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    if (!text) {
      sendApiError(res, 400, 'VALIDATION_ERROR', 'Command text is required.', reqId);
      return;
    }
    const result = await runUnifiedCommandTurn({
      text,
      language: typeof req.body?.language === 'string' ? req.body.language : undefined,
      context: req.body?.context,
      requestId: reqId,
      dryRunInterpretOnly: true,
    });
    res.json({ ok: true, ...result });
  });

  app.post('/api/v1/commands/execute', async (req, res) => {
    const reqId = getRequestId(req);
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    if (!text) {
      sendApiError(res, 400, 'VALIDATION_ERROR', 'Command text is required.', reqId);
      return;
    }
    const result = await runUnifiedCommandTurn({
      text,
      language: typeof req.body?.language === 'string' ? req.body.language : undefined,
      conversationId: typeof req.body?.conversationId === 'string' ? req.body.conversationId : undefined,
      context: req.body?.context,
      requestId: reqId,
    });
    res.json({ ok: true, ...result });
  });

  app.post('/api/v1/commands/approve', (req, res) => {
    const entryId = typeof req.body?.entryId === 'string' ? req.body.entryId : '';
    if (!entryId) {
      sendApiError(res, 400, 'VALIDATION_ERROR', 'entryId is required.', getRequestId(req));
      return;
    }
    const updated = updateHistoryStatus(entryId, 'executed', 'Command approved and executed.');
    const ledgerEntry = getStoreState().command_ledger.find((r) => r.commandId === entryId);
    if (ledgerEntry) {
      ledgerEntry.verificationState = 'COMPLETED';
      persistStoreNow();
    }
    if (!updated) {
      sendApiError(res, 404, 'NOT_FOUND', 'Command entry not found.', getRequestId(req));
      return;
    }
    res.json({ ok: true, entry: updated });
  });

  app.post('/api/v1/commands/cancel', (req, res) => {
    const entryId = typeof req.body?.entryId === 'string' ? req.body.entryId : '';
    if (!entryId) {
      sendApiError(res, 400, 'VALIDATION_ERROR', 'entryId is required.', getRequestId(req));
      return;
    }
    const updated = updateHistoryStatus(entryId, 'cancelled', 'Cancelled safely before execution.');
    const ledgerEntry = getStoreState().command_ledger.find((r) => r.commandId === entryId);
    if (ledgerEntry) {
      ledgerEntry.verificationState = 'FAILED';
      persistStoreNow();
    }
    if (!updated) {
      sendApiError(res, 404, 'NOT_FOUND', 'Command entry not found.', getRequestId(req));
      return;
    }
    res.json({ ok: true, entry: updated });
  });

  // Part 5 Voice Catalog & Real Male/Female TTS Endpoints
  app.get('/api/v1/voice/catalog', (_req, res) => {
    const settings = getStoreState().settings;
    res.json({
      ok: true,
      gemini_configured: isGeminiConfigured(),
      voices: VOICE_CATALOG,
      personas: PERSONA_PRESETS,
      active: {
        voice_gender: settings.voice_gender ?? 'female',
        gemini_voice_name: settings.gemini_voice_name ?? 'Kore',
        voice_personality: settings.voice_personality ?? 'professional',
        assistant_name: settings.assistant_name ?? 'ELDORADO X',
        response_length: settings.response_length ?? 'balanced',
      },
    });
  });

  app.get('/api/v1/voice/capabilities', (_req, res) => {
    const config = getServerConfig();
    const settings = getStoreState().settings;
    res.json({
      ok: true,
      gemini_configured: isGeminiConfigured(),
      live_model: config.geminiLiveModel,
      live_ws_path: '/ws/live',
      tts_model: config.geminiTtsModel,
      voice_gender: settings.voice_gender ?? 'female',
      gemini_voice_name: settings.gemini_voice_name ?? 'Kore',
      supported_languages: [
        { code: 'auto', label: 'Auto Detect', bcp47: 'en-US' },
        { code: 'en', label: 'English (US)', bcp47: 'en-US' },
        { code: 'hi', label: 'Hindi (भारत)', bcp47: 'hi-IN' },
        { code: 'hinglish', label: 'Hinglish / India', bcp47: 'en-IN' },
      ],
    });
  });

  app.post('/api/v1/voice/speak', async (req, res) => {
    const reqId = getRequestId(req);
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    if (!text) {
      sendApiError(res, 400, 'VALIDATION_ERROR', 'Text is required for speech synthesis.', reqId);
      return;
    }
    const store = getStoreState();
    const voiceGender =
      req.body?.voiceGender === 'male' || req.body?.voiceGender === 'female'
        ? req.body.voiceGender
        : store.settings.voice_gender ?? 'female';
    const consistentVoice = selectConsistentVoice({
      voiceGender,
      preferredGeminiVoice:
        typeof req.body?.voiceName === 'string'
          ? req.body.voiceName
          : store.settings.gemini_voice_name,
    });
    const persona =
      PERSONA_PRESETS.find((p) => p.id === (store.settings.voice_personality ?? 'professional')) ??
      PERSONA_PRESETS[0];

    const tts = await synthesizeSpeechWithGemini({
      text,
      voiceGender,
      voiceName: consistentVoice.geminiVoiceName,
      style: typeof req.body?.style === 'string' ? req.body.style : persona.styleHint,
    });
    res.json({ requestId: reqId, voice: consistentVoice, ...tts });
  });

  app.post('/api/v1/voice/preview', async (req, res) => {
    const reqId = getRequestId(req);
    const voiceGender = req.body?.voiceGender === 'male' ? 'male' : 'female';
    const selected = selectConsistentVoice({
      voiceGender,
      preferredGeminiVoice:
        typeof req.body?.voiceName === 'string' ? req.body.voiceName : undefined,
    });
    const persona =
      PERSONA_PRESETS.find((p) => p.id === req.body?.personality) ?? PERSONA_PRESETS[0];
    const sampleText =
      typeof req.body?.text === 'string' && req.body.text.trim()
        ? req.body.text.trim().slice(0, 280)
        : voiceGender === 'male'
          ? `Hello, I am ELDORADO X speaking with the ${selected.geminiVoiceName} male voice profile.`
          : `Hello, I am ELDORADO X speaking with the ${selected.geminiVoiceName} female voice profile.`;

    const tts = await synthesizeSpeechWithGemini({
      text: sampleText,
      voiceGender,
      voiceName: selected.geminiVoiceName,
      style: persona.styleHint,
    });

    if (tts.ok) {
      res.json({
        requestId: reqId,
        mode: 'gemini_tts',
        voice: selected,
        text: sampleText,
        ...tts,
      });
      return;
    }

    res.json({
      ok: true,
      requestId: reqId,
      mode: 'browser_fallback',
      voice: selected,
      text: sampleText,
      notice: tts.error,
    });
  });

  // Part 3 & Part 4 Global Integrations, Vault, Marketplace Plugins, MCP & OpenAPI
  app.get('/api/v1/integrations/catalog', (_req, res) => {
    res.json({
      ok: true,
      categories: INTEGRATION_CATEGORIES,
      providers: GLOBAL_INTEGRATIONS_CATALOG,
    });
  });

  app.get('/api/v1/integrations/status', (_req, res) => {
    res.json({
      ok: true,
      connectors: getAllConnectorStatuses(),
      webhookEvents: getStoreState().webhook_events.slice(0, 20),
    });
  });

  app.get('/api/v1/integrations/auth-url/:provider', (req, res) => {
    const providerId = req.params.provider;
    const authRes = createOAuthAuthorizationUrl(providerId);
    if (!authRes.ok) {
      res.status(400).json({
        ok: false,
        status: 'CONFIGURATION_REQUIRED',
        error: authRes.error,
        missingEnvKeys: authRes.missingEnvKeys,
      });
      return;
    }

    res.cookie(STATE_COOKIE_NAME, authRes.nonce, {
      httpOnly: true,
      secure: true,
      sameSite: 'none',
      path: '/auth/callback',
      maxAge: 10 * 60 * 1000,
    });
    res.json({
      ok: true,
      providerId,
      providerName: authRes.providerName,
      authUrl: authRes.url,
    });
  });

  app.post('/api/v1/integrations/:provider/sync', async (req, res) => {
    if (!checkCookieBoundMutationOrigin(req)) {
      sendApiError(res, 403, 'FORBIDDEN', 'Origin mismatch on cookie-authenticated request.', getRequestId(req));
      return;
    }
    const result = await syncConnectedIntegration(req.params.provider);
    res.status(result.ok ? 200 : 400).json(result);
  });

  app.post('/api/v1/integrations/:provider/disconnect', (req, res) => {
    if (!checkCookieBoundMutationOrigin(req)) {
      sendApiError(res, 403, 'FORBIDDEN', 'Origin mismatch on cookie-authenticated request.', getRequestId(req));
      return;
    }
    const cookies = parseCookieHeader(req);
    removeOAuthSessionProvider(cookies[SESSION_COOKIE_NAME], req.params.provider);
    disconnectIntegration(req.params.provider, false);
    res.json({ ok: true, status: 'NOT_CONNECTED' });
  });

  app.post('/api/v1/integrations/:provider/revoke', (req, res) => {
    if (!checkCookieBoundMutationOrigin(req)) {
      sendApiError(res, 403, 'FORBIDDEN', 'Origin mismatch on cookie-authenticated request.', getRequestId(req));
      return;
    }
    const cookies = parseCookieHeader(req);
    removeOAuthSessionProvider(cookies[SESSION_COOKIE_NAME], req.params.provider);
    disconnectIntegration(req.params.provider, true);
    res.json({ ok: true, status: 'REVOKED' });
  });

  app.delete('/api/v1/integrations/privacy-cache', (req, res) => {
    if (!checkCookieBoundMutationOrigin(req)) {
      sendApiError(res, 403, 'FORBIDDEN', 'Origin mismatch on cookie-authenticated request.', getRequestId(req));
      return;
    }
    const store = getStoreState();
    store.webhook_events = [];
    for (const key of Object.keys(store.integration_connections)) {
      store.integration_connections[key].lastSyncCursor = undefined;
    }
    persistStoreNow();
    res.json({ ok: true });
  });

  app.post('/api/v1/webhooks/:provider', (req, res) => {
    const provider = req.params.provider;
    const rawBody = typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? {});
    const signature =
      (req.headers['x-eldorado-signature'] as string | undefined) ||
      (req.headers['x-hub-signature-256'] as string | undefined);
    const timestamp = req.headers['x-eldorado-timestamp'] as string | undefined;

    const check = verifyWebhookHmacSignature({
      payload: rawBody,
      signatureHeader: signature,
      timestampHeader: timestamp,
    });

    const store = getStoreState();
    store.webhook_events.unshift({
      id: `wh-${crypto.randomUUID().slice(0, 8)}`,
      provider,
      eventType: typeof req.body?.event === 'string' ? req.body.event : 'webhook_delivery',
      verified: check.verified,
      receivedAt: new Date().toISOString(),
      summary: check.verified
        ? `Verified webhook event from ${provider}.`
        : check.reason || 'Signature verification rejected.',
    });
    store.webhook_events = store.webhook_events.slice(0, 40);
    persistStoreNow();

    if (!check.verified) {
      res.status(401).json({ ok: false, error: check.reason || 'Invalid webhook signature.' });
      return;
    }
    res.status(202).json({ ok: true, verified: true });
  });

  // Marketplace Plugins
  app.get('/api/v1/plugins', (_req, res) => {
    res.json({ ok: true, plugins: getStoreState().installed_plugins });
  });

  app.post('/api/v1/plugins', (req, res) => {
    const providerId = typeof req.body?.providerId === 'string' ? req.body.providerId : '';
    const spec = GLOBAL_INTEGRATIONS_CATALOG.find((p) => p.id === providerId);
    if (!spec) {
      sendApiError(res, 404, 'NOT_FOUND', 'Integration catalog plugin not found.', getRequestId(req));
      return;
    }
    const store = getStoreState();
    const existing = store.installed_plugins.find((p) => p.providerId === providerId);
    if (existing) {
      res.json({ ok: true, plugin: existing });
      return;
    }
    const plugin: InstalledMarketplacePlugin = {
      id: `plug-${crypto.randomUUID().slice(0, 8)}`,
      providerId: spec.id,
      name: spec.name,
      version: '1.0.0',
      category: spec.category,
      enabled: true,
      permissions: spec.operations,
      installedAt: new Date().toISOString(),
    };
    store.installed_plugins.unshift(plugin);
    persistStoreNow();
    res.status(201).json({ ok: true, plugin });
  });

  app.patch('/api/v1/plugins/:id', (req, res) => {
    const store = getStoreState();
    const plugin = store.installed_plugins.find((p) => p.id === req.params.id);
    if (!plugin) {
      sendApiError(res, 404, 'NOT_FOUND', 'Installed plugin not found.', getRequestId(req));
      return;
    }
    if (typeof req.body?.enabled === 'boolean') {
      plugin.enabled = req.body.enabled;
    }
    persistStoreNow();
    res.json({ ok: true, plugin });
  });

  app.delete('/api/v1/plugins/:id', (req, res) => {
    const store = getStoreState();
    const before = store.installed_plugins.length;
    store.installed_plugins = store.installed_plugins.filter((p) => p.id !== req.params.id);
    if (store.installed_plugins.length === before) {
      sendApiError(res, 404, 'NOT_FOUND', 'Installed plugin not found.', getRequestId(req));
      return;
    }
    persistStoreNow();
    res.json({ ok: true });
  });

  // MCP Streamable HTTP Servers
  app.get('/api/v1/mcp/servers', (_req, res) => {
    res.json({ ok: true, servers: getStoreState().mcp_servers });
  });

  app.post('/api/v1/mcp/servers', async (req, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name : '';
    const endpointUrl = typeof req.body?.endpointUrl === 'string' ? req.body.endpointUrl : '';
    const created = await registerAndProbeMcpServer({ name, endpointUrl });
    if (!created.ok) {
      sendApiError(res, 400, 'VALIDATION_ERROR', created.error, getRequestId(req));
      return;
    }
    res.status(201).json({ ok: true, server: created.server });
  });

  app.post('/api/v1/mcp/servers/:id/call', async (req, res) => {
    const toolName = typeof req.body?.toolName === 'string' ? req.body.toolName : '';
    if (!toolName) {
      sendApiError(res, 400, 'VALIDATION_ERROR', 'toolName is required.', getRequestId(req));
      return;
    }
    const result = await invokeMcpServerTool({
      serverId: req.params.id,
      toolName,
      args: typeof req.body?.args === 'object' && req.body.args ? req.body.args : {},
      confirmed: Boolean(req.body?.confirmed),
    });
    res.status(result.ok ? 200 : result.requiresConfirmation ? 409 : 400).json(result);
  });

  app.delete('/api/v1/mcp/servers/:id', (req, res) => {
    const store = getStoreState();
    const before = store.mcp_servers.length;
    store.mcp_servers = store.mcp_servers.filter((s) => s.id !== req.params.id);
    if (store.mcp_servers.length === before) {
      sendApiError(res, 404, 'NOT_FOUND', 'MCP server not found.', getRequestId(req));
      return;
    }
    persistStoreNow();
    res.json({ ok: true });
  });

  // OpenAPI 3.x Custom Connector Importer
  app.get('/api/v1/openapi', (_req, res) => {
    res.json({ ok: true, connectors: getStoreState().openapi_connectors });
  });

  app.post('/api/v1/openapi/import', (req, res) => {
    const spec = req.body?.spec ?? req.body;
    const imported = importOpenApiConnector(spec);
    if (!imported.ok) {
      sendApiError(
        res,
        400,
        'VALIDATION_ERROR',
        imported.errors.join(' ') || 'Invalid OpenAPI specification.',
        getRequestId(req)
      );
      return;
    }
    res.status(201).json({ ok: true, connector: imported.connector });
  });

  app.post('/api/v1/openapi/:id/execute', async (req, res) => {
    const operationId = typeof req.body?.operationId === 'string' ? req.body.operationId : '';
    if (!operationId) {
      sendApiError(res, 400, 'VALIDATION_ERROR', 'operationId is required.', getRequestId(req));
      return;
    }
    const result = await executeSafeOpenApiOperation({
      connectorId: req.params.id,
      operationId,
      body: req.body?.body,
      confirmed: Boolean(req.body?.confirmed),
    });
    res.status(result.ok ? 200 : result.requiresConfirmation ? 409 : 400).json(result);
  });

  app.delete('/api/v1/openapi/:id', (req, res) => {
    const store = getStoreState();
    const before = store.openapi_connectors.length;
    store.openapi_connectors = store.openapi_connectors.filter((c) => c.id !== req.params.id);
    if (store.openapi_connectors.length === before) {
      sendApiError(res, 404, 'NOT_FOUND', 'OpenAPI connector not found.', getRequestId(req));
      return;
    }
    persistStoreNow();
    res.json({ ok: true });
  });

  // Cross-Surface Continuity Snapshot
  app.get('/api/v1/continuity/state', (_req, res) => {
    const store = getStoreState();
    res.json({
      ok: true,
      continuity: store.continuity,
      voice_settings: {
        voice_gender: store.settings.voice_gender ?? 'female',
        gemini_voice_name: store.settings.gemini_voice_name ?? 'Kore',
        voice_personality: store.settings.voice_personality ?? 'professional',
        assistant_name: store.settings.assistant_name ?? 'ELDORADO X',
        response_length: store.settings.response_length ?? 'balanced',
      },
    });
  });

  app.put('/api/v1/continuity/state', (req, res) => {
    const store = getStoreState();
    store.continuity = {
      activeThreadId:
        typeof req.body?.activeThreadId === 'string'
          ? req.body.activeThreadId
          : store.continuity.activeThreadId,
      activeTab:
        typeof req.body?.activeTab === 'string' ? req.body.activeTab : store.continuity.activeTab,
      lastTarget:
        typeof req.body?.lastTarget === 'string' ? req.body.lastTarget : store.continuity.lastTarget,
      lastApp: typeof req.body?.lastApp === 'string' ? req.body.lastApp : store.continuity.lastApp,
      lastDeviceId:
        typeof req.body?.lastDeviceId === 'string'
          ? req.body.lastDeviceId
          : store.continuity.lastDeviceId,
      updatedAt: new Date().toISOString(),
    };
    persistStoreNow();
    res.json({ ok: true, continuity: store.continuity });
  });

  // Agent Tools & Tasks
  app.get('/api/v1/agent/tools', (_req, res) => {
    res.json({ ok: true, tools: Object.values(AGENT_TOOL_REGISTRY) });
  });

  app.get('/api/v1/agent/tasks', (_req, res) => {
    const state = getStoreState();
    res.json({ ok: true, tasks: state.agent_tasks, approvals: state.approvals });
  });

  app.post('/api/v1/agent/tasks', async (req, res) => {
    const reqId = getRequestId(req);
    const objective = typeof req.body?.objective === 'string' ? req.body.objective.trim() : '';
    if (!objective) {
      sendApiError(res, 400, 'VALIDATION_ERROR', 'Task objective is required.', reqId);
      return;
    }
    try {
      const explicitSteps = Array.isArray(req.body?.steps) ? req.body.steps : undefined;
      const created = await createAndStartAgentTask(objective, explicitSteps);
      res.status(201).json({ ok: true, requestId: reqId, ...created });
    } catch (err: unknown) {
      sendApiError(res, 400, 'VALIDATION_ERROR', err instanceof Error ? err.message : 'Invalid task plan.', reqId);
    }
  });

  app.post('/api/v1/agent/tasks/preview', (req, res) => {
    const objective = typeof req.body?.objective === 'string' ? req.body.objective.trim() : '';
    if (!objective) {
      sendApiError(res, 400, 'VALIDATION_ERROR', 'Objective is required.', getRequestId(req));
      return;
    }
    res.json({ ok: true, steps: buildDeterministicPlan(objective) });
  });

  app.post('/api/v1/agent/tasks/:id/pause', (req, res) => {
    const task = pauseAgentTask(req.params.id);
    if (!task) {
      sendApiError(res, 404, 'NOT_FOUND', 'Agent task not found.', getRequestId(req));
      return;
    }
    res.json({ ok: true, task });
  });

  app.post('/api/v1/agent/tasks/:id/resume', (req, res) => {
    const task = resumeAgentTask(req.params.id);
    if (!task) {
      sendApiError(res, 404, 'NOT_FOUND', 'Agent task not found.', getRequestId(req));
      return;
    }
    res.json({ ok: true, task });
  });

  app.post('/api/v1/agent/tasks/:id/cancel', (req, res) => {
    const task = cancelAgentTask(req.params.id);
    if (!task) {
      sendApiError(res, 404, 'NOT_FOUND', 'Agent task not found.', getRequestId(req));
      return;
    }
    res.json({ ok: true, task });
  });

  app.post('/api/v1/agent/approvals/:id/decide', (req, res) => {
    const decision = req.body?.decision === 'approve' ? 'approve' : req.body?.decision === 'reject' ? 'reject' : null;
    if (!decision) {
      sendApiError(res, 400, 'VALIDATION_ERROR', 'Decision must be "approve" or "reject".', getRequestId(req));
      return;
    }
    const updated = decideApproval(req.params.id, decision);
    if (!updated) {
      sendApiError(res, 404, 'NOT_FOUND', 'Pending approval record not found.', getRequestId(req));
      return;
    }
    res.json({ ok: true, approval: updated });
  });

  app.get('/api/v1/agent/memory', (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const cat = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const memories = getStoreState().memories.filter((m) => {
      if (cat && cat !== 'all' && m.category !== cat) return false;
      if (!q) return true;
      return (
        m.title.toLowerCase().includes(q) ||
        m.content.toLowerCase().includes(q) ||
        m.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
    res.json({ ok: true, memories });
  });

  app.post('/api/v1/agent/memory', (req, res) => {
    const body = req.body as {
      category?: MemoryCategory;
      title?: string;
      content?: string;
      tags?: string[];
      pinned?: boolean;
    };
    if (!body?.title?.trim() || !body?.content?.trim()) {
      sendApiError(res, 400, 'VALIDATION_ERROR', 'Memory title and content are required.', getRequestId(req));
      return;
    }
    const memory = addMemory({
      category: body.category ?? 'note',
      title: body.title,
      content: body.content,
      tags: Array.isArray(body.tags) ? body.tags : [],
      pinned: Boolean(body.pinned),
      source: 'user',
    });
    res.status(201).json({ ok: true, memory });
  });

  app.patch('/api/v1/agent/memory/:id', (req, res) => {
    const updated = updateMemory(req.params.id, req.body ?? {});
    if (!updated) {
      sendApiError(res, 404, 'NOT_FOUND', 'Memory item not found.', getRequestId(req));
      return;
    }
    res.json({ ok: true, memory: updated });
  });

  app.delete('/api/v1/agent/memory/:id', (req, res) => {
    const deleted = deleteMemory(req.params.id);
    if (!deleted) {
      sendApiError(res, 404, 'NOT_FOUND', 'Memory item not found.', getRequestId(req));
      return;
    }
    res.json({ ok: true });
  });

  app.get('/api/v1/agent/memory/export', (_req, res) => {
    res.json({ exported_at: new Date().toISOString(), memories: getStoreState().memories });
  });

  app.get('/api/v1/agent/workflows', (_req, res) => {
    res.json({ ok: true, workflows: getStoreState().workflows });
  });

  app.post('/api/v1/agent/workflows', (req, res) => {
    const reqId = getRequestId(req);
    const body = req.body as {
      name?: string;
      description?: string;
      objective?: string;
      steps?: Array<{ id: string; title: string; tool: string; args: Record<string, unknown>; dependsOn: string[] }>;
      schedule_interval_minutes?: number;
      enabled?: boolean;
    };
    if (!body?.name?.trim()) {
      sendApiError(res, 400, 'VALIDATION_ERROR', 'Workflow name is required.', reqId);
      return;
    }
    try {
      const steps =
        Array.isArray(body.steps) && body.steps.length > 0
          ? body.steps
          : buildDeterministicPlan(body.objective?.trim() || body.name);
      const workflow = createWorkflow({
        name: body.name,
        description: body.description || body.objective || 'Custom automated workflow',
        steps,
        schedule_interval_minutes: body.schedule_interval_minutes,
        enabled: body.enabled,
      });
      res.status(201).json({ ok: true, workflow });
    } catch (err: unknown) {
      sendApiError(res, 400, 'VALIDATION_ERROR', err instanceof Error ? err.message : 'Invalid workflow.', reqId);
    }
  });

  app.patch('/api/v1/agent/workflows/:id', (req, res) => {
    const store = getStoreState();
    const wf = store.workflows.find((w) => w.id === req.params.id);
    if (!wf) {
      sendApiError(res, 404, 'NOT_FOUND', 'Workflow not found.', getRequestId(req));
      return;
    }
    if (typeof req.body?.enabled === 'boolean') wf.enabled = req.body.enabled;
    if (typeof req.body?.schedule_interval_minutes === 'number') {
      wf.schedule_interval_minutes = Math.max(0, Math.min(1440, Math.round(req.body.schedule_interval_minutes)));
    }
    wf.next_run_at =
      wf.enabled && wf.schedule_interval_minutes > 0
        ? new Date(Date.now() + wf.schedule_interval_minutes * 60_000).toISOString()
        : undefined;
    persistStoreNow();
    res.json({ ok: true, workflow: wf });
  });

  app.post('/api/v1/agent/workflows/:id/run', async (req, res) => {
    const store = getStoreState();
    const wf = store.workflows.find((w) => w.id === req.params.id);
    if (!wf) {
      sendApiError(res, 404, 'NOT_FOUND', 'Workflow not found.', getRequestId(req));
      return;
    }
    wf.last_run_at = new Date().toISOString();
    persistStoreNow();
    const result = await createAndStartAgentTask(`Workflow: ${wf.name}`, wf.steps);
    res.status(201).json({ ok: true, ...result });
  });

  app.delete('/api/v1/agent/workflows/:id', (req, res) => {
    const store = getStoreState();
    const before = store.workflows.length;
    store.workflows = store.workflows.filter((w) => w.id !== req.params.id);
    if (store.workflows.length === before) {
      sendApiError(res, 404, 'NOT_FOUND', 'Workflow not found.', getRequestId(req));
      return;
    }
    persistStoreNow();
    res.json({ ok: true });
  });

  app.get('/api/v1/devices/capabilities', (_req, res) => {
    const config = getServerConfig();
    const state = getStoreState();
    res.json({
      ok: true,
      devices: state.devices,
      approved_desktop_dirs: config.allowedDesktopDirs,
      executions: state.device_executions,
    });
  });

  app.post('/api/v1/devices/executions', (req, res) => {
    const body = req.body as {
      device_id?: string;
      platform?: ActiveViewerContext['platform'];
      action?: string;
      target?: string;
      status?: 'CREATED' | 'EXECUTING' | 'VERIFYING' | 'COMPLETED' | 'UNVERIFIED' | 'FAILED';
      verification_note?: string;
    };
    if (!body?.action || !body?.platform) {
      sendApiError(res, 400, 'VALIDATION_ERROR', 'action and platform are required.', getRequestId(req));
      return;
    }
    const check = validateDopeAction(
      { action: body.action as never, target: body.target, platform: body.platform, requires_confirmation: false },
      {
        platform: body.platform,
        companion_connected: true,
        extension_connected: true,
        active_app: 'Verification Client',
        active_window_title: 'Verification Client',
      }
    );
    if (!check.valid) {
      sendApiError(res, 400, 'VALIDATION_ERROR', check.reason || 'Disallowed action.', getRequestId(req));
      return;
    }
    const rec = logDeviceExecution({
      device_id: body.device_id || 'dev-web-console',
      platform: body.platform,
      action: check.action.action,
      target: check.action.target,
      status: body.status ?? 'COMPLETED',
      verification_note: body.verification_note || 'Recorded via verified execution ledger.',
    });
    res.status(201).json({ ok: true, execution: rec });
  });

  app.get('/api/v1/smarthome/status', (_req, res) => {
    const sh = getStoreState().smart_home;
    res.json({
      ok: true,
      provider: sh.provider,
      base_url: sh.base_url,
      last_sync_at: sh.last_sync_at,
      last_error: sh.last_error,
      entities: sh.entities,
    });
  });

  app.post('/api/v1/smarthome/sync', async (req, res) => {
    const baseUrl = typeof req.body?.base_url === 'string' ? req.body.base_url : undefined;
    const token = typeof req.body?.token === 'string' ? req.body.token : undefined;
    if (baseUrl !== undefined) {
      try {
        setRuntimeHomeAssistantConfig(baseUrl, token);
      } catch (err) {
        sendApiError(
          res,
          400,
          'VALIDATION_ERROR',
          err instanceof Error ? err.message : 'Invalid Smart Home URL.',
          getRequestId(req)
        );
        return;
      }
    }
    const result = await syncHomeAssistantEntities();
    res.status(result.ok ? 200 : 400).json(result);
  });

  app.post('/api/v1/smarthome/control', async (req, res) => {
    const entityId = typeof req.body?.entity_id === 'string' ? req.body.entity_id : '';
    const service = req.body?.service;
    const confirmed = Boolean(req.body?.confirmed);
    if (!entityId || !['turn_on', 'turn_off', 'toggle', 'lock', 'unlock'].includes(service)) {
      sendApiError(res, 400, 'VALIDATION_ERROR', 'Valid entity_id and service are required.', getRequestId(req));
      return;
    }
    const result = await controlHomeAssistantEntity({ entityId, service, confirmed });
    res.status(result.ok ? 200 : result.requiresConfirmation ? 409 : 400).json(result);
  });

  app.get('/api/v1/skills', (_req, res) => {
    res.json({ ok: true, skills: getStoreState().skills });
  });

  app.post('/api/v1/skills', (req, res) => {
    const installed = installSkillFromManifest(req.body?.manifest ?? req.body);
    if (!installed.ok) {
      sendApiError(
        res,
        400,
        'VALIDATION_ERROR',
        installed.errors?.join(' ') || 'Invalid skill manifest.',
        getRequestId(req)
      );
      return;
    }
    res.status(201).json({ ok: true, skill: installed.skill });
  });

  app.patch('/api/v1/skills/:id', (req, res) => {
    const store = getStoreState();
    const skill = store.skills.find((s) => s.manifest.id === req.params.id);
    if (!skill) {
      sendApiError(res, 404, 'NOT_FOUND', 'Skill not found.', getRequestId(req));
      return;
    }
    if (typeof req.body?.enabled === 'boolean') skill.enabled = req.body.enabled;
    persistStoreNow();
    res.json({ ok: true, skill });
  });

  app.delete('/api/v1/skills/:id', (req, res) => {
    const store = getStoreState();
    const found = store.skills.find((s) => s.manifest.id === req.params.id);
    if (!found) {
      sendApiError(res, 404, 'NOT_FOUND', 'Skill not found.', getRequestId(req));
      return;
    }
    if (found.builtin) {
      sendApiError(res, 400, 'VALIDATION_ERROR', 'Built-in core skills can be disabled but not deleted.', getRequestId(req));
      return;
    }
    store.skills = store.skills.filter((s) => s.manifest.id !== req.params.id);
    persistStoreNow();
    res.json({ ok: true });
  });

  app.get('/api/v1/briefing', (_req, res) => {
    const store = getStoreState();
    res.json({
      ok: true,
      briefing: getBriefingSnapshot(),
      preferences: {
        quiet_hours_start: store.settings.quiet_hours_start ?? 22,
        quiet_hours_end: store.settings.quiet_hours_end ?? 7,
        morning_briefing_enabled: store.settings.morning_briefing_enabled ?? true,
      },
      notifications: store.notifications,
    });
  });

  app.patch('/api/v1/briefing/preferences', (req, res) => {
    const patch: Record<string, unknown> = {};
    if (typeof req.body?.quiet_hours_start === 'number') {
      patch.quiet_hours_start = Math.max(0, Math.min(23, Math.round(req.body.quiet_hours_start)));
    }
    if (typeof req.body?.quiet_hours_end === 'number') {
      patch.quiet_hours_end = Math.max(0, Math.min(23, Math.round(req.body.quiet_hours_end)));
    }
    if (typeof req.body?.morning_briefing_enabled === 'boolean') {
      patch.morning_briefing_enabled = req.body.morning_briefing_enabled;
    }
    const updated = updateSettings(patch);
    res.json({
      ok: true,
      preferences: {
        quiet_hours_start: updated.quiet_hours_start,
        quiet_hours_end: updated.quiet_hours_end,
        morning_briefing_enabled: updated.morning_briefing_enabled,
      },
    });
  });

  app.post('/api/v1/notifications/:id/read', (req, res) => {
    const ok = markNotificationRead(req.params.id);
    if (!ok) {
      sendApiError(res, 404, 'NOT_FOUND', 'Notification not found.', getRequestId(req));
      return;
    }
    res.json({ ok: true });
  });
}
