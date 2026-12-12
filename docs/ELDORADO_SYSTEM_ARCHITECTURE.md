# ELDORADO X — Parts 2 to 5 Platform Architecture

## Part 2 — Universal Command Intelligence & Execution Engine
- **Unified Registry**: `src/shared/commandRegistry.ts` extends the 37 allowlisted actions with structured schemas, contextual resolution, EN/HI/Hinglish normalization, ambiguity detection, and deterministic three-tier policy classification (`class_a_routine`, `class_b_sensitive`, `class_c_high_impact`).
- **Execution Pipeline (`server/commandEngine.ts`)**: Both voice turns (`/api/v1/assistant/turn`) and structured `/api/v1/commands/*` calls run through the same normalize -> resolve context -> classify risk -> policy gate -> execute/verify pipeline. Risk policies cannot be bypassed by prompt instructions.

## Part 3 — Universal Application Integration & OAuth Ecosystem
- **OAuth 2.0 Security (`server/integrations/oauthManager.ts`)**: Reads `APP_URL`, enables `app.set('trust proxy', 1)`, binds CSRF `state` to an unpartitioned `HttpOnly; Secure; SameSite=None` cookie (`oauth_state_nonce`), supports PKCE (`S256`), and handles both `/auth/callback` and `/auth/callback/`.
- **Encrypted Token Vault (`server/integrations/vault.ts`)**: Encrypts OAuth credentials server-side with AES-256-GCM (`ELDORADO_ENCRYPTION_KEY` or ephemeral CSPRNG dev fallback). Tokens are never exposed to client state, logs, or `localStorage`.
- **Honest Provider Readiness**: Unconfigured connectors report `CONFIGURATION_REQUIRED` alongside exact missing `*_CLIENT_ID` / `*_CLIENT_SECRET` variables.

## Part 4 — Marketplace, Plugins, MCP & OpenAPI
- **Catalog (`src/shared/integrationsCatalog.ts`)**: Covers 40+ services across 24 categories with explicit auth metadata (e.g., Telegram Bot API explicitly noted as bot-only; WhatsApp Business Platform noted as business-only).
- **MCP Client & OpenAPI Importer (`server/integrations/mcpAndOpenApi.ts`)**: Enforces `http:`/`https:` scheme rules, blocks loopback, `localhost`, link-local (`169.254.169.254`), and private CIDR ranges before issuing outbound fetches, and flags mutating OpenAPI operations (`POST`, `PUT`, `PATCH`, `DELETE`) for explicit approval.

## Part 5 — Real Male & Female AI Voices & Unified Intelligence Core
- **Distinct Voice Identities (`src/shared/voiceCatalog.ts`)**: Provides distinct Male (`Charon`, `Puck`, `Fenrir`) and Female (`Kore`, `Zephyr`) profiles via `gemini-3.8-flash-lite-tts` (`apiVersion: 'v1beta'`) and locale-matched Browser SpeechSynthesis fallback — never pitch-shifting a single speaker voice.
- **Speaker Consistency & Continuity**: Fallback paths preserve the selected Male/Female profile cleanly, and `server/geminiService.ts` inspects RIFF/WAV headers before optional PCM wrapping so Gemini unary WAV payloads play natively.
