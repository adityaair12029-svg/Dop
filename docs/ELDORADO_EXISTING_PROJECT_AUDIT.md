# El Dorado AI — Part 1 Existing Project Forensic Audit

**Audit Date:** 2026-12-12  
**Target Repository:** `/app/applet` (`El Dorado`)

## 1. Executive Summary
El Dorado already implements a working cross-platform foundation: an Express 4 + Vite + React 19 web console (`server.ts`, `src/`), a Chrome/Edge Manifest V3 extension (`platforms/browser-extension/`), Python desktop companions (`platforms/desktop-companion/`), and native Android/iOS scaffold sources (`platforms/android/`, `platforms/ios/`). During forensic inspection, several architectural gaps and concrete defects were identified and cataloged for immediate resolution across Parts 1–5.

## 2. Verified Baseline Inventory
- **Runtime & Packages (`package.json`)**: `@google/genai` (`^3.6.1`), `express` (`^4.21.2`), `ws` (`^8.23.0`), `jszip` (`^3.10.2`), `firebase` (`^13.4.0`), `react` (`^19.0.1`), `vite` (`^8.3.0`), `tailwindcss` (`^4.3.3`).
- **Automated Tests (`src/shared/dope.test.ts`)**: 15/15 baseline `node:test` assertions passing (wake word detection, allowlisted schema validation, PDF honesty checks, confirmation enforcement, Chrome extension ZIP & desktop companion ZIP integrity, global search, security headers).
- **Existing API Namespace**: `/api/dope/*` (`health`, `catalog`, `command`, `confirm`, `gmail/messages`, `history`, `aliases`, `devices/*`, `settings`, `docs`, `extension/logo`, `extension.zip`, `desktop.zip`, `platform-files`) plus WebSocket endpoint `/ws/live`.

## 3. Forensic Findings & Remediation Plan

### Finding 1 — Gemini Client Instantiation & Deprecated Live Model (Critical)
- **Observed (`server/geminiService.ts`)**:
  - `getGeminiClient()` allocates a fresh `new GoogleGenAI(...)` instance on every command invocation and every WebSocket connection instead of reusing module-scope singletons.
  - Line 353 calls `ai.live.connect({ model: 'gemini-3.8-live', ... })` without an `apiVersion: 'v1beta'` client (`@google/genai` 3.x defaults to `v1`, where Live API `BidiGenerateContent` returns HTTP 404, and `gemini-3.8-live` is superseded by `gemini-4-live`).
- **Remediation**: Centralize singleton `ai` (`v1`), `liveAi` (`v1beta`), and `ttsAi` (`v1beta`) in `server/geminiService.ts` driven by `server/core/config.ts`.

### Finding 2 — Missing Versioned `/api/v1/*` Contract & Standardized Error Envelope
- **Observed (`server/routes.ts`)**: All backend routes live in a single 601-line file under `/api/dope/*` with ad-hoc JSON error shapes and no correlation request IDs or structured server logger.
- **Remediation**: Preserve all `/api/dope/*` routes for 100% backward compatibility with installed extensions and desktop clients, and introduce a modular `/api/v1/*` API layer (`server/routesV1.ts`) backed by `server/core/logger.ts`, `server/core/errors.ts`, and `server/core/config.ts`.

### Finding 3 — Persistence & Conversation Continuity
- **Observed (`server/store.ts`)**: `.dope-data/state.json` stores flat arrays (`history`, `aliases`, `devices`, `pending_pairings`, `settings`) with no `schemaVersion` and only slices the last 4 turns UI-side without durable conversation threads.
- **Remediation**: Add backward-compatible `schemaVersion: 2` migration preserving all existing data while adding `conversations`, `agent_tasks`, `approvals`, `memories`, `workflows`, `smart_home`, `skills`, `device_executions`, and `notifications`.

### Finding 4 — Static Hosting Fallback Awareness (`src/lib/vercelLocalEngine.ts`)
- **Observed**: When deployed strictly as static files without a live Express backend, `vercelLocalEngine.ts` uses `localStorage` and Wikipedia summary fallback.
- **Remediation**: Ensure `/api/v1/*` calls fail over cleanly without spurious errors in static-only preview while delivering full Gemini, Agent, Memory, Smart Home, and Skills functionality whenever Express is running.
