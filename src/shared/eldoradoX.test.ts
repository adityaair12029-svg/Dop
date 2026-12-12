import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectCommandAmbiguity,
  evaluateCommandPolicy,
  getUniversalCommandCatalog,
  inspectCapabilityAvailability,
  normalizeCommandInput,
  resolveContextualReferences,
} from './commandRegistry';
import {
  GLOBAL_INTEGRATIONS_CATALOG,
  parseOpenApiSpecSummary,
  validateExternalUrlForSsrf,
  validateMcpServerRegistration,
} from './integrationsCatalog';
import { searchEcosystem } from './ecosystemSearch';
import {
  VOICE_CATALOG,
  matchBrowserVoiceByGender,
  selectConsistentVoice,
} from './voiceCatalog';

test('Part 2: Hinglish normalization and contextual reference resolution', () => {
  assert.equal(normalizeCommandInput('neeche scroll karo'), 'scroll down');
  assert.equal(normalizeCommandInput('awaz badhao'), 'increase volume');
  assert.equal(normalizeCommandInput('youtube kholo'), 'open YouTube');

  const resolved = resolveContextualReferences('open it on my laptop', {
    lastTarget: 'https://www.youtube.com',
    lastDeviceName: 'Workstation-Win11',
  });
  assert.equal(resolved.resolvedText, 'open https://www.youtube.com on Workstation-Win11');
  assert.ok(resolved.referenceNote?.includes('Workstation-Win11'));
});

test('Part 2: deterministic Class C policy enforces confirmation regardless of wording', () => {
  const emailPolicy = evaluateCommandPolicy('send_email');
  assert.equal(emailPolicy.riskClass, 'class_c_high_impact');
  assert.equal(emailPolicy.requiresApproval, true);

  const deletePolicy = evaluateCommandPolicy('delete_file');
  assert.equal(deletePolicy.requiresApproval, true);

  const routinePolicy = evaluateCommandPolicy('scroll');
  assert.equal(routinePolicy.riskClass, 'class_a_routine');
  assert.equal(routinePolicy.requiresApproval, false);

  const ambig = detectCommandAmbiguity({
    action: 'send_email',
    platform: 'web',
    requires_confirmation: true,
    parameters: { to: 'not-an-email' },
  });
  assert.equal(ambig.ambiguous, true);
});

test('Part 2: capability inspector reports permission_required when Gmail scope is missing', () => {
  const emailCmd = getUniversalCommandCatalog().find((c) => c.action === 'read_emails');
  assert.ok(emailCmd);
  const check = inspectCapabilityAvailability(emailCmd, {
    activePlatform: 'web',
    companionConnected: false,
    extensionConnected: false,
    hasGmailToken: false,
  });
  assert.equal(check.availability, 'permission_required');
});

test('Part 3/4: SSRF protection blocks localhost, loopback, link-local metadata, and private RFC1918 hosts', () => {
  assert.equal(validateExternalUrlForSsrf('http://127.0.0.1:8080/spec.json').valid, false);
  assert.equal(validateExternalUrlForSsrf('https://169.254.169.254/latest/meta-data').valid, false);
  assert.equal(validateExternalUrlForSsrf('https://10.0.0.5/api').valid, false);
  assert.equal(validateExternalUrlForSsrf('https://192.168.1.20/hooks').valid, false);
  assert.equal(validateExternalUrlForSsrf('https://api.github.com/user').valid, true);
});

test('Part 4: OpenAPI importer validates schema and marks POST/DELETE ops requiring approval', () => {
  const rejected = parseOpenApiSpecSummary({
    openapi: '3.0.3',
    info: { title: 'Internal SSRF', version: '1.0' },
    servers: [{ url: 'http://127.0.0.1:9000' }],
    paths: { '/admin': { get: { summary: 'bad' } } },
  });
  assert.equal(rejected.valid, false);

  const accepted = parseOpenApiSpecSummary({
    openapi: '3.0.3',
    info: { title: 'Weather API', version: '1.0.0' },
    servers: [{ url: 'https://api.open-meteo.com' }],
    paths: {
      '/v1/forecast': { get: { operationId: 'getForecast', summary: 'Read weather' } },
      '/v1/notify': { post: { operationId: 'postNotify', summary: 'Send update' } },
    },
  });
  assert.equal(accepted.valid, true);
  assert.equal(accepted.operations.length, 2);
  assert.equal(accepted.operations[0].requiresApproval, false);
  assert.equal(accepted.operations[1].requiresApproval, true);

  assert.equal(
    validateMcpServerRegistration({ name: 'Test MCP', endpointUrl: 'http://localhost:3001/mcp' }).valid,
    false
  );
  assert.equal(
    validateMcpServerRegistration({ name: 'Docs MCP', endpointUrl: 'https://mcp.example.com/mcp' }).valid,
    true
  );
});

test('Part 4: Global integrations catalog covers 40+ connectors and ecosystem search indexes them', () => {
  assert.ok(GLOBAL_INTEGRATIONS_CATALOG.length >= 40);
  const hits = searchEcosystem('slack', [], [], 10);
  assert.ok(hits.some((h) => h.kind === 'integration' && h.tab === 'integrations'));
});

test('Part 5: Real Male and Female voice profiles stay cleanly separated with distinct speakers', () => {
  const male = selectConsistentVoice({ voiceGender: 'male' });
  const female = selectConsistentVoice({ voiceGender: 'female' });
  assert.equal(male.voiceProfile, 'male');
  assert.equal(female.voiceProfile, 'female');
  assert.notEqual(male.geminiVoiceName, female.geminiVoiceName);
  assert.ok(VOICE_CATALOG.some((v) => v.geminiVoiceName === 'Charon' && v.voiceProfile === 'male'));
  assert.ok(VOICE_CATALOG.some((v) => v.geminiVoiceName === 'Kore' && v.voiceProfile === 'female'));

  // Cross-gender voice preference auto-corrects to requested gender speaker
  const corrected = selectConsistentVoice({ voiceGender: 'male', preferredGeminiVoice: 'Kore' });
  assert.equal(corrected.voiceProfile, 'male');

  const voices = [
    { voiceURI: 'ms-aria', name: 'Microsoft Aria Online (Natural) - English (United States)', lang: 'en-US' },
    { voiceURI: 'ms-guy', name: 'Microsoft Guy Online (Natural) - English (United States)', lang: 'en-US' },
  ];
  assert.equal(matchBrowserVoiceByGender(voices, 'female', 'en-US').voiceURI, 'ms-aria');
  assert.equal(matchBrowserVoiceByGender(voices, 'male', 'en-US').voiceURI, 'ms-guy');
});
