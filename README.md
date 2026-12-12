# El Dorado — AI Voice Assistant, Autonomous DAG Agent & Cross-Platform Ecosystem

**Wake Phrase:** `"Hey El Dorado"` (legacy `"Hey Dop"` also supported) · **Hotkey:** `Alt+D+T`

El Dorado is a modular, privacy-first cross-platform AI voice assistant and autonomous task workspace with strict reasoning-from-execution separation, Hindi (`hi-IN`) & Hinglish (`en-IN`) support, DAG-validated agent workflows, and verified platform adapters.

## Core Architecture (v1.5.1)

1. **Centralized `@google/genai` Brain (`server/geminiService.ts`)** — Runs strictly on the Node.js server using `gemini-4-hydrogen` (structured reasoning & multimodal vision/document extraction), `gemini-4-live` (bidirectional Live API), and `gemini-3.8-flash-lite-tts` (WAV-wrapped neural speech).
2. **Versioned APIs & Store v2 (`server/routesV1.ts`, `server/store.ts`)** — Exposes `/api/v1/*` endpoints with `X-Request-Id` correlation, structured JSON error responses, schema v2 atomic persistence, and full backwards compatibility for `/api/dope/*` extension/companion callers.
3. **Deterministic Voice State & Barge-In (`src/shared/voiceState.ts`, `src/lib/speech.ts`)** — Explicit `idle` → `listening` → `understanding` → `speaking` → `interrupted` transitions, immediate barge-in cancellation across `Audio`, `AbortController`, and `SpeechSynthesis`, mic/voice selectors, and rate/pitch controls.
4. **Autonomous DAG Agent & Memory Vault (`src/shared/agentEngine.ts`, `server/agentService.ts`)** — DAG cycle/budget verification (`MAX_AGENT_PLAN_STEPS = 15`), risk classification (`low` / `sensitive` / `high_impact`), argument-bound single-use expiring `verifyApprovalGrant`, pause/resume/cancel loop, scheduled workflows, and `<untrusted_data>` memory isolation.
5. **Multimodal, Briefings, Home Assistant & Declarative Skills (`src/shared/ecosystem.ts`)** — 3MB multimodal attachments, proactive daily briefings with numeric quiet hours (`0..23`), honest unconfigured-first Home Assistant REST adapter with sensitive domain confirmations, and non-eval JSON skill manifests.

## Project Structure

- `server.ts` & `server/` — Express + WebSocket backend, `/api/v1/*` + `/api/dope/*` routes, store v2, agent runtime, and Gmail proxy.
- `src/` — React + Tailwind CSS Web Dashboard (`Console`, `Agent`, `Memory`, `Ecosystem`, `Commands`, `Devices`, `Platforms`, `Settings`) + `Cmd+K` global ecosystem search.
- `src/shared/` — Allowlisted action registry, voice state machine, DAG planner & risk classifier, declarative skills validator, and `node:test` suites (`23` unit tests).
- `platforms/browser-extension/` — Chrome & Edge Manifest V3 extension (`Alt+D+T`, Hindi `hi-IN`, barge-in stop, MV3 `sender.id` verification, exponential reconnect).
- `platforms/desktop-companion/` — Python desktop companion + Windows UIA, macOS Accessibility, Linux X11/Wayland, and PDF adapters.
- `docs/` — Platform guides, security architecture, developer reference, and v1.5.1 upgrade audit.

## Documentation Index

1. [Installation Guide](docs/INSTALLATION_GUIDE.md)
2. [Windows Guide](docs/WINDOWS_GUIDE.md)
3. [macOS Guide](docs/MACOS_GUIDE.md)
4. [Linux Guide](docs/LINUX_GUIDE.md)
5. [Android Guide](docs/ANDROID_GUIDE.md)
6. [iOS Guide](docs/IOS_GUIDE.md)
7. [Browser Extension Guide](docs/BROWSER_EXTENSION_GUIDE.md)
8. [Device Pairing Guide](docs/DEVICE_PAIRING_GUIDE.md)
9. [Friends & Sharing Guide](docs/FRIENDS_AND_SHARING_GUIDE.md)
10. [Troubleshooting](docs/TROUBLESHOOTING.md)
11. [Privacy & Security](docs/PRIVACY_AND_SECURITY.md)
12. [Developer Guide](docs/DEVELOPER_GUIDE.md)
13. [Testing Guide](docs/TESTING_GUIDE.md)
14. [Architecture Upgrade Report](docs/ARCHITECTURE_UPGRADE_REPORT.md)
