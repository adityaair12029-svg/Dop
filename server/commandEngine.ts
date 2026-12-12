import crypto from 'node:crypto';
import type { ActiveViewerContext, DopeAction } from '../src/shared/actions';
import {
  detectCommandAmbiguity,
  evaluateCommandPolicy,
  normalizeCommandInput,
  resolveContextualReferences,
  type CommandExecutionRecord,
  type CommandRiskClass,
  type CommandVerificationState,
} from '../src/shared/commandRegistry';
import { PERSONA_PRESETS, selectConsistentVoice } from '../src/shared/voiceCatalog';
import { interpretVoiceCommand, type GeminiCommandInterpretation } from './geminiService';
import {
  addCommandExecutionRecord,
  addHistoryEntry,
  appendConversationTurn,
  getStoreState,
  persistStoreNow,
} from './store';

export interface UnifiedTurnResult extends GeminiCommandInterpretation {
  id: string;
  requestId?: string;
  conversationId: string;
  status: 'executed' | 'awaiting_confirmation' | 'cancelled' | 'unsupported' | 'clarification' | 'error';
  normalized_input: string;
  risk_class: CommandRiskClass;
  requires_approval: boolean;
  policy_reason: string;
  verification_state: CommandVerificationState;
  resolved_reference_note?: string;
  voice_profile: {
    gender: 'male' | 'female';
    gemini_voice: string;
    persona: string;
    assistant_name: string;
  };
}

export async function runUnifiedCommandTurn(params: {
  text: string;
  language?: string;
  conversationId?: string;
  context?: Partial<ActiveViewerContext>;
  requestId?: string;
  dryRunInterpretOnly?: boolean;
}): Promise<UnifiedTurnResult> {
  const store = getStoreState();
  const convId = params.conversationId || store.conversations[0]?.id || 'conv-default';
  const existingConv = store.conversations.find((c) => c.id === convId);
  const recentTurns = (existingConv?.turns ?? []).slice(-8).map((t) => ({
    role: t.role,
    text: t.text,
  }));

  const connectedDesktop = store.devices.find(
    (d) =>
      d.status === 'connected' &&
      (d.platform === 'windows' || d.platform === 'macos' || d.platform === 'linux')
  );

  const safeContext: ActiveViewerContext = {
    platform: params.context?.platform ?? 'web',
    companion_connected: Boolean(connectedDesktop || params.context?.companion_connected),
    extension_connected: Boolean(
      store.devices.some(
        (d) => d.status === 'connected' && d.platform === 'browser_extension'
      ) || params.context?.extension_connected
    ),
    active_app: params.context?.active_app ?? store.continuity.lastApp ?? 'El Dorado Web Console',
    active_window_title:
      params.context?.active_window_title ?? 'El Dorado PDF & Document Testbench',
    pdf_viewer_type: params.context?.pdf_viewer_type ?? 'browser_pdf_testbench',
    linux_display_server: params.context?.linux_display_server,
  };

  const userInput = params.text.trim().slice(0, 800);
  const normalized = normalizeCommandInput(userInput);
  const contextual = resolveContextualReferences(normalized, {
    lastTarget: store.continuity.lastTarget,
    lastApp: store.continuity.lastApp,
    lastDeviceName: connectedDesktop?.name,
  });

  if (!params.dryRunInterpretOnly) {
    appendConversationTurn(convId, { role: 'user', text: userInput });
  }

  const effectiveLang =
    typeof params.language === 'string' ? params.language : store.settings.language;

  const interpreted = await interpretVoiceCommand({
    text: contextual.resolvedText,
    language: effectiveLang,
    context: safeContext,
    aliases: store.aliases,
    conversationHistory: recentTurns,
    memorySnippets: store.memories
      .filter((m) => m.pinned)
      .slice(0, 4)
      .map((m) => ({ title: m.title, content: m.content })),
  });

  // Deterministic server-side policy gate independent of LLM phrasing
  const remoteUnapproved = Boolean(
    store.settings.remote_execution_requires_approval &&
      safeContext.platform !== 'web' &&
      !connectedDesktop?.remote_control_approved
  );
  const policy = evaluateCommandPolicy(interpreted.action.action, { remoteUnapproved });
  const ambiguity = detectCommandAmbiguity(interpreted.action);

  const enforcedAction: DopeAction = {
    ...interpreted.action,
    requires_confirmation: Boolean(
      interpreted.action.requires_confirmation || policy.requiresApproval
    ),
  };

  const finalAmbiguous = Boolean(interpreted.ambiguous || ambiguity.ambiguous);
  const finalClarification =
    interpreted.clarification_question || ambiguity.clarificationQuestion;

  const status: UnifiedTurnResult['status'] = !interpreted.supported
    ? 'unsupported'
    : finalAmbiguous
      ? 'clarification'
      : enforcedAction.requires_confirmation
        ? 'awaiting_confirmation'
        : 'executed';

  const verificationState: CommandVerificationState =
    status === 'awaiting_confirmation'
      ? 'AWAITING_APPROVAL'
      : status === 'executed'
        ? enforcedAction.platform === 'web' ||
          enforcedAction.action === 'answer_question' ||
          enforcedAction.action === 'stop_listening' ||
          enforcedAction.action === 'open_url' ||
          enforcedAction.action === 'web_search' ||
          enforcedAction.action === 'scroll' ||
          enforcedAction.action === 'zoom' ||
          enforcedAction.action === 'pdf_navigate_page' ||
          enforcedAction.action === 'pdf_fit'
          ? 'COMPLETED'
          : 'UNVERIFIED'
        : 'FAILED';

  const entryId = `cmd-${crypto.randomUUID().slice(0, 8)}`;

  if (!params.dryRunInterpretOnly) {
    addHistoryEntry({
      id: entryId,
      timestamp: new Date().toISOString(),
      raw_input: userInput,
      wake_word_detected: interpreted.wake_word_detected,
      language_hint: effectiveLang,
      action: enforcedAction,
      spoken_response: interpreted.spoken_response,
      status,
      ai_source: interpreted.ai_source,
      error_detail: interpreted.error_detail,
    });

    const ledgerRecord: CommandExecutionRecord = {
      commandId: entryId,
      rawInput: userInput,
      normalizedInput: contextual.resolvedText,
      action: enforcedAction,
      riskClass: policy.riskClass,
      requiresApproval: policy.requiresApproval,
      verificationState,
      ambiguityReason: finalAmbiguous ? finalClarification : undefined,
      resolvedReferenceNote: contextual.referenceNote,
      spokenResponse: interpreted.spoken_response,
      aiSource: interpreted.ai_source,
      timestamp: new Date().toISOString(),
    };
    addCommandExecutionRecord(ledgerRecord);

    appendConversationTurn(convId, {
      role: 'assistant',
      text: interpreted.spoken_response,
      source: interpreted.ai_source,
      actionName: enforcedAction.action,
    });

    // Update cross-surface continuity snapshot
    store.continuity = {
      ...store.continuity,
      activeThreadId: convId,
      lastTarget: enforcedAction.target || store.continuity.lastTarget,
      lastApp:
        enforcedAction.action === 'open_app' && enforcedAction.target
          ? enforcedAction.target
          : store.continuity.lastApp,
      updatedAt: new Date().toISOString(),
    };
    persistStoreNow();
  }

  const gender = store.settings.voice_gender === 'male' ? 'male' : 'female';
  const voiceEntry = selectConsistentVoice({
    voiceGender: gender,
    preferredGeminiVoice: store.settings.gemini_voice_name,
  });
  const personaPreset =
    PERSONA_PRESETS.find((p) => p.id === (store.settings.voice_personality ?? 'professional')) ??
    PERSONA_PRESETS[0];

  return {
    ...interpreted,
    action: enforcedAction,
    ambiguous: finalAmbiguous,
    clarification_question: finalClarification,
    id: entryId,
    requestId: params.requestId,
    conversationId: convId,
    status,
    normalized_input: contextual.resolvedText,
    risk_class: policy.riskClass,
    requires_approval: enforcedAction.requires_confirmation,
    policy_reason: policy.policyReason,
    verification_state: verificationState,
    resolved_reference_note: contextual.referenceNote,
    voice_profile: {
      gender,
      gemini_voice: voiceEntry.geminiVoiceName,
      persona: personaPreset.id,
      assistant_name: store.settings.assistant_name || 'ELDORADO X',
    },
  };
}
