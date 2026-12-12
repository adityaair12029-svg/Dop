# El Dorado Developer Guide (v1.5.1)

## Architecture Overview
- `src/shared/actions.ts` — Single source of truth for `ALLOWLISTED_ACTIONS`, `CONSEQUENTIAL_ACTIONS`, `PLATFORM_CAPABILITIES`, and `validateDopeAction()`.
- `src/shared/voiceState.ts` — `VoiceSessionState` transition guard (`transitionVoiceState`), locale resolver (`hi-IN`, `en-IN`, `en-US`), and speech parameter bounds.
- `src/shared/agentEngine.ts` — `AGENT_TOOL_REGISTRY`, `classifyToolRisk()`, `validatePlanDag()`, `computeArgsHash()`, `verifyApprovalGrant()`, and `wrapUntrustedData()`.
- `src/shared/ecosystem.ts` — `validateSkillManifest()` (non-eval JSON), Home Assistant safety checks, quiet-hour math (`isQuietHoursActive`), and `buildDailyBriefing()`.
- `server/core/` — Validated environment config (`config.ts`), structured JSON logger with `X-Request-Id` (`logger.ts`), and typed error responder (`errors.ts`).
- `server/geminiService.ts` — Centralized `@google/genai` service (`gemini-4-hydrogen`, `gemini-4-live`, `gemini-3.8-flash-lite-tts`).
- `server/agentService.ts` — Multi-step DAG runner (pause/resume/cancel), 30s workflow scheduler, Home Assistant HTTP bridge, and skill/briefing runtime.
- `server/routesV1.ts` & `server/routes.ts` — `/api/v1/*` structured REST surface alongside backwards-compatible `/api/dope/*` routes.

## Running Unit Tests & Builds
- Run all unit tests: `npx --yes tsx --test src/shared/*.test.ts`
- Build production web bundle + platform ZIP bundles (`public/downloads/*.zip`): `npm run build`
- Start server on port 3000: `npm run dev` or `npm start`

## Adding a New Agent Tool
1. Define the tool schema, risk tier (`low` | `sensitive` | `high_impact`), and `requiresApproval` flag inside `AGENT_TOOL_REGISTRY` in `src/shared/agentEngine.ts`.
2. Implement execution and post-verification logic inside `server/agentService.ts`.
3. Add DAG validation, risk classification, and grant-binding tests in `src/shared/ecosystem.test.ts`.
