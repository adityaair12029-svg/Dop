# El Dorado v1.5.1 Architecture Upgrade Report

## Summary of Implemented Parts

1. **Part 1 — Core Server & `/api/v1/*` Foundation**
   - Added validated server configuration (`server/core/config.ts`), structured request-correlated logging (`server/core/logger.ts`), and uniform error formatting (`server/core/errors.ts`).
   - Centralized `@google/genai` calls in `server/geminiService.ts` (`gemini-4-hydrogen`, `gemini-4-live`, `gemini-3.8-flash-lite-tts`).
   - Upgraded persistence (`server/store.ts` schema v2) with multi-thread conversations, tasks, approvals, memories, workflows, device execution ledger, skills, notifications, and Smart Home state while keeping `/api/dope/*` compatible.

2. **Part 2 — Deterministic Voice State, Barge-In & Bilingual Speech**
   - Added `VoiceSessionState` transitions, locale normalization (`en-US`, `hi-IN`, `en-IN`), and rate/pitch clamping in `src/shared/voiceState.ts`.
   - Implemented immediate barge-in interruption (`interruptAllSpeech()`), microphone/voice device pickers, rate/pitch sliders, and Gemini TTS with browser fallback in `src/lib/speech.ts` and `src/components/VoiceConsole.tsx`.

3. **Part 3 — Verified Device Execution Ledger & Extension Hardening**
   - Added `DeviceExecutionItem` lifecycle logging (`CREATED` → `COMPLETED`/`UNVERIFIED`/`FAILED`) and `EL_DORADO_ALLOWED_DIRS` visibility in `src/components/DeviceManager.tsx`.
   - Hardened `platforms/browser-extension/` with `sender.id` verification, `{ version: 1 }` envelopes, `hi-IN` / `en-IN` selectors, `#stopSpeakBtn`, exponential native reconnect backoff, and `/api/v1/assistant/turn` with `/api/dope/command` fallback (also applied in `platforms/desktop-companion/el_dorado_companion.py`).

4. **Part 4 — Autonomous DAG Agent, Approvals, Memory Vault & Workflows**
   - Implemented DAG validation (`MAX_AGENT_PLAN_STEPS = 15`), tool risk classification, canonical-arg single-use approval grants (`verifyApprovalGrant`), Pause/Resume/Cancel controls, and 30s workflow scheduler in `src/shared/agentEngine.ts`, `server/agentService.ts`, and `src/components/AgentWorkspace.tsx`.
   - Built `src/components/MemoryKnowledgePanel.tsx` with pinned recall, category filtering, JSON export, and `<untrusted_data>` prompt boundaries.

5. **Part 5 — Multimodal Attachments, Briefings, Smart Home & Declarative Skills**
   - Added 3MB multimodal file attachments (`/api/v1/assistant/multimodal`), Proactive Daily Briefings with numeric quiet hours (`0..23`), honest unconfigured-first Home Assistant adapter, sandboxed JSON Skills Registry (`src/components/EcosystemHub.tsx`), and extended `Cmd+K` global search (`src/shared/ecosystemSearch.ts`, `src/components/TopBar.tsx`).
