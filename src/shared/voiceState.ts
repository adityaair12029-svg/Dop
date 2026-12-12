export type VoiceSessionState =
  | 'idle'
  | 'listening'
  | 'understanding'
  | 'speaking'
  | 'interrupted'
  | 'error'
  | 'closed';

export type SupportedVoiceLanguage = 'auto' | 'en' | 'hi' | 'hinglish';
export type TtsEnginePreference = 'auto' | 'browser' | 'gemini_tts';

export interface VoicePreferences {
  language: SupportedVoiceLanguage;
  micDeviceId: string;
  voiceName: string;
  voiceGender: 'female' | 'male';
  geminiVoiceName: 'Kore' | 'Zephyr' | 'Charon' | 'Puck' | 'Fenrir';
  voicePersonality: 'professional' | 'friendly' | 'technical' | 'concise' | 'detailed' | 'educational';
  ttsEngine: TtsEnginePreference;
  speechRate: number;
  speechPitch: number;
  bargeInEnabled: boolean;
}

export const DEFAULT_VOICE_PREFERENCES: VoicePreferences = {
  language: 'auto',
  micDeviceId: 'default',
  voiceName: 'default',
  voiceGender: 'female',
  geminiVoiceName: 'Kore',
  voicePersonality: 'professional',
  ttsEngine: 'auto',
  speechRate: 1.03,
  speechPitch: 1.0,
  bargeInEnabled: true,
};

const ALLOWED_TRANSITIONS: Record<VoiceSessionState, ReadonlySet<VoiceSessionState>> = {
  idle: new Set(['listening', 'understanding', 'speaking', 'closed', 'error']),
  listening: new Set(['understanding', 'interrupted', 'idle', 'error', 'closed']),
  understanding: new Set(['speaking', 'idle', 'interrupted', 'error', 'closed']),
  speaking: new Set(['listening', 'interrupted', 'idle', 'error', 'closed']),
  interrupted: new Set(['idle', 'listening', 'understanding', 'closed']),
  error: new Set(['idle', 'listening', 'closed']),
  closed: new Set(['idle', 'listening']),
};

export function transitionVoiceState(
  current: VoiceSessionState,
  next: VoiceSessionState
): { state: VoiceSessionState; changed: boolean; allowed: boolean } {
  if (current === next) {
    return { state: current, changed: false, allowed: true };
  }
  const allowed = ALLOWED_TRANSITIONS[current]?.has(next) ?? false;
  if (!allowed) {
    return { state: current, changed: false, allowed: false };
  }
  return { state: next, changed: true, allowed: true };
}

export function resolveSpeechLocale(language: SupportedVoiceLanguage | string): string {
  switch (language) {
    case 'hi':
    case 'hi-IN':
      return 'hi-IN';
    case 'hinglish':
    case 'en-IN':
      return 'en-IN';
    case 'en-GB':
      return 'en-GB';
    case 'en':
    case 'en-US':
    default:
      return 'en-US';
  }
}

export function clampSpeechRate(rate: number): number {
  if (!Number.isFinite(rate)) return 1.0;
  return Math.min(1.6, Math.max(0.7, Number(rate.toFixed(2))));
}

export function clampSpeechPitch(pitch: number): number {
  if (!Number.isFinite(pitch)) return 1.0;
  return Math.min(1.3, Math.max(0.75, Number(pitch.toFixed(2))));
}

export const VOICE_STATE_LABELS: Record<VoiceSessionState, string> = {
  idle: 'Ready',
  listening: 'Listening',
  understanding: 'Understanding',
  speaking: 'Speaking',
  interrupted: 'Interrupted',
  error: 'Attention Needed',
  closed: 'Closed',
};
