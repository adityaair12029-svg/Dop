import os from 'node:os';
import path from 'node:path';

export interface ServerConfig {
  port: number;
  geminiModel: string;
  geminiLiveModel: string;
  geminiTtsModel: string;
  requestTimeoutMs: number;
  approvalTtlMs: number;
  homeAssistantUrl: string;
  homeAssistantToken: string;
  allowedDesktopDirs: string[];
}

export function getServerConfig(): ServerConfig {
  const home = os.homedir();
  const rawDirs = process.env.ELDORADO_ALLOWED_DIRS?.trim();
  const allowedDesktopDirs = rawDirs
    ? rawDirs.split(',').map((d) => path.resolve(d.trim())).filter(Boolean)
    : [
        path.join(home, 'Downloads'),
        path.join(home, 'Documents'),
        path.join(home, 'Desktop'),
      ];

  return {
    port: Number(process.env.PORT) || 3000,
    geminiModel: process.env.GEMINI_MODEL?.trim() || 'gemini-4-hydrogen',
    geminiLiveModel: process.env.GEMINI_LIVE_MODEL?.trim() || 'gemini-4-live',
    geminiTtsModel: process.env.GEMINI_TTS_MODEL?.trim() || 'gemini-3.8-flash-lite-tts',
    requestTimeoutMs: Math.max(2000, Number(process.env.GEMINI_TIMEOUT_MS) || 12000),
    approvalTtlMs: Math.max(60_000, Number(process.env.AGENT_APPROVAL_TTL_MS) || 10 * 60_000),
    homeAssistantUrl: process.env.HOME_ASSISTANT_URL?.trim().replace(/\/+$/, '') || '',
    homeAssistantToken: process.env.HOME_ASSISTANT_TOKEN?.trim() || '',
    allowedDesktopDirs,
  };
}
