import {
  matchBrowserVoiceByGender,
  selectConsistentVoice,
  type AssistantPersonaPreset,
  type VoiceProfileGender,
} from '../shared/voiceCatalog';
import {
  clampSpeechPitch,
  clampSpeechRate,
  resolveSpeechLocale,
  type TtsEnginePreference,
} from '../shared/voiceState';

function playToneSequence(notes: Array<[number, number, number, number]>): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    for (const [freq, delay, dur, peak] of notes) {
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const g1 = ctx.createGain();
      const g2 = ctx.createGain();
      osc1.type = 'sine';
      osc2.type = 'triangle';
      osc1.frequency.setValueAtTime(freq, now + delay);
      osc2.frequency.setValueAtTime(freq * 2, now + delay);
      g1.gain.setValueAtTime(0.001, now + delay);
      g1.gain.exponentialRampToValueAtTime(peak, now + delay + 0.018);
      g1.gain.exponentialRampToValueAtTime(0.0008, now + delay + dur);
      g2.gain.setValueAtTime(0.0005, now + delay);
      g2.gain.exponentialRampToValueAtTime(peak * 0.28, now + delay + 0.015);
      g2.gain.exponentialRampToValueAtTime(0.0004, now + delay + dur * 0.75);
      osc1.connect(g1);
      osc2.connect(g2);
      g1.connect(ctx.destination);
      g2.connect(ctx.destination);
      osc1.start(now + delay);
      osc2.start(now + delay);
      osc1.stop(now + delay + dur + 0.03);
      osc2.stop(now + delay + dur + 0.03);
    }
    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 1100);
  } catch {
    // Ignore audio context autoplay restrictions
  }
}

export function playActivationChime(): void {
  playToneSequence([
    [523.25, 0, 0.18, 0.12],
    [659.25, 0.06, 0.2, 0.11],
    [783.99, 0.12, 0.22, 0.11],
    [1174.66, 0.18, 0.3, 0.09],
  ]);
}

export function playExecutingSound(): void {
  playToneSequence([
    [659.25, 0, 0.1, 0.09],
    [880.0, 0.06, 0.14, 0.09],
  ]);
}

export function playSuccessSound(): void {
  playToneSequence([
    [783.99, 0, 0.14, 0.1],
    [987.77, 0.07, 0.16, 0.1],
    [1174.66, 0.14, 0.24, 0.1],
  ]);
}

export function playErrorSound(): void {
  playToneSequence([
    [293.66, 0, 0.15, 0.09],
    [261.63, 0.11, 0.22, 0.08],
  ]);
}

export interface MicroPhoneOption {
  deviceId: string;
  label: string;
}

export interface SpeechVoiceOption {
  voiceURI: string;
  name: string;
  lang: string;
}

let activeAudioEl: HTMLAudioElement | null = null;
let activeAudioUrl: string | null = null;
let activeTtsAbort: AbortController | null = null;
let speechGenerationId = 0;

export function interruptAllSpeech(): void {
  speechGenerationId += 1;
  if (activeTtsAbort) {
    try {
      activeTtsAbort.abort();
    } catch {
      // Ignore abort failure
    }
    activeTtsAbort = null;
  }
  if (activeAudioEl) {
    try {
      activeAudioEl.pause();
      activeAudioEl.currentTime = 0;
    } catch {
      // Ignore HTMLAudioElement error
    }
    activeAudioEl = null;
  }
  if (activeAudioUrl) {
    try {
      URL.revokeObjectURL(activeAudioUrl);
    } catch {
      // Ignore URL cleanup error
    }
    activeAudioUrl = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore speech synthesis error
    }
  }
}

export async function listMicrophoneInputs(): Promise<MicroPhoneOption[]> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
    return [];
  }
  try {
    const devs = await navigator.mediaDevices.enumerateDevices();
    return devs
      .filter((d) => d.kind === 'audioinput')
      .map((d, idx) => ({
        deviceId: d.deviceId,
        label: d.label || `Microphone ${idx + 1}`,
      }));
  } catch {
    return [];
  }
}

export function listSpeechVoices(): SpeechVoiceOption[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return [];
  }
  try {
    return window.speechSynthesis.getVoices().map((v) => ({
      voiceURI: v.voiceURI,
      name: v.name,
      lang: v.lang,
    }));
  } catch {
    return [];
  }
}

function speakWithBrowserSynthesis(
  text: string,
  language: string,
  opts?: {
    voiceUri?: string;
    rate?: number;
    pitch?: number;
    voiceGender?: VoiceProfileGender;
  },
  onEnd?: () => void
): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window) || !text.trim()) {
    onEnd?.();
    return;
  }
  try {
    window.speechSynthesis.cancel();
    const locale = resolveSpeechLocale(language);
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = locale;
    utterance.rate = clampSpeechRate(opts?.rate ?? 1.03);
    utterance.pitch = clampSpeechPitch(opts?.pitch ?? 1.0);

    const voices = window.speechSynthesis.getVoices();
    const matchedMeta = matchBrowserVoiceByGender(
      voices.map((v) => ({ voiceURI: v.voiceURI, name: v.name, lang: v.lang })),
      opts?.voiceGender ?? 'female',
      locale,
      opts?.voiceUri
    );
    if (matchedMeta.voiceURI) {
      const matched = voices.find((v) => v.voiceURI === matchedMeta.voiceURI);
      if (matched) utterance.voice = matched;
    }

    utterance.onend = () => onEnd?.();
    utterance.onerror = () => onEnd?.();
    window.speechSynthesis.speak(utterance);
  } catch {
    onEnd?.();
  }
}

export function speakText(text: string, language: string): void {
  void speakWithOptions({ text, language });
}

async function playAudioBase64(
  b64: string,
  mime: string,
  rate: number,
  gen: number,
  onFallback: () => void,
  onEnd?: () => void
): Promise<boolean> {
  try {
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const blob = new Blob([bytes], { type: mime });
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    audio.playbackRate = clampSpeechRate(rate);
    activeAudioUrl = url;
    activeAudioEl = audio;
    audio.onended = () => {
      if (gen === speechGenerationId) {
        interruptAllSpeech();
        onEnd?.();
      }
    };
    audio.onerror = () => {
      if (gen === speechGenerationId) {
        onFallback();
      }
    };
    await audio.play();
    return true;
  } catch {
    return false;
  }
}

export async function speakWithOptions(params: {
  text: string;
  language: string;
  prefs?: {
    voiceUri?: string;
    rate?: number;
    pitch?: number;
    ttsEngine?: TtsEnginePreference;
    voiceGender?: VoiceProfileGender;
    geminiVoiceName?: string;
    voicePersonality?: AssistantPersonaPreset;
  };
  onStart?: () => void;
  onEnd?: () => void;
}): Promise<void> {
  const clean = params.text.trim();
  if (!clean || typeof window === 'undefined') {
    params.onEnd?.();
    return;
  }

  interruptAllSpeech();
  const gen = speechGenerationId;
  params.onStart?.();

  const voiceGender = params.prefs?.voiceGender ?? 'female';
  const consistent = selectConsistentVoice({
    voiceGender,
    preferredGeminiVoice: params.prefs?.geminiVoiceName,
  });

  const engine = params.prefs?.ttsEngine ?? 'auto';
  if (engine === 'gemini_tts') {
    const controller = new AbortController();
    activeTtsAbort = controller;
    try {
      const res = await fetch('/api/v1/voice/speak', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          text: clean,
          voiceGender,
          voiceName: consistent.geminiVoiceName,
        }),
      });
      if (gen !== speechGenerationId) return;
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (res.ok && ct.includes('application/json')) {
        const json = (await res.json()) as {
          ok?: boolean;
          audioBase64?: string;
          mimeType?: string;
        };
        if (json.ok && json.audioBase64) {
          const played = await playAudioBase64(
            json.audioBase64,
            json.mimeType || 'audio/wav',
            params.prefs?.rate ?? 1.0,
            gen,
            () => speakWithBrowserSynthesis(clean, params.language, params.prefs, params.onEnd),
            params.onEnd
          );
          if (played) return;
        }
      }
    } catch {
      if (gen !== speechGenerationId) return;
    } finally {
      if (activeTtsAbort === controller) activeTtsAbort = null;
    }
  }

  if (gen !== speechGenerationId) return;
  speakWithBrowserSynthesis(clean, params.language, params.prefs, params.onEnd);
}

export async function previewVoiceProfile(params: {
  voiceGender: VoiceProfileGender;
  geminiVoiceName?: string;
  personality?: AssistantPersonaPreset;
  language?: string;
  preferredVoiceUri?: string;
  rate?: number;
  pitch?: number;
}): Promise<{ mode: 'gemini_tts' | 'browser_fallback'; voiceLabel: string; message: string }> {
  const chosen = selectConsistentVoice({
    voiceGender: params.voiceGender,
    preferredGeminiVoice: params.geminiVoiceName,
  });
  const sampleText =
    params.voiceGender === 'male'
      ? `Hello, this is ELDORADO X using the ${chosen.geminiVoiceName} male voice profile.`
      : `Hello, this is ELDORADO X using the ${chosen.geminiVoiceName} female voice profile.`;

  interruptAllSpeech();
  const gen = speechGenerationId;

  try {
    const res = await fetch('/api/v1/voice/preview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(3500),
      body: JSON.stringify({
        voiceGender: params.voiceGender,
        voiceName: chosen.geminiVoiceName,
        personality: params.personality,
        text: sampleText,
      }),
    });
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (res.ok && ct.includes('application/json')) {
      const data = (await res.json()) as {
        ok?: boolean;
        mode?: 'gemini_tts' | 'browser_fallback';
        audioBase64?: string;
        mimeType?: string;
      };
      if (data.mode === 'gemini_tts' && data.audioBase64) {
        const played = await playAudioBase64(
          data.audioBase64,
          data.mimeType || 'audio/wav',
          params.rate ?? 1.0,
          gen,
          () =>
            speakWithBrowserSynthesis(sampleText, params.language ?? 'en', {
              voiceGender: params.voiceGender,
              voiceUri: params.preferredVoiceUri,
              rate: params.rate,
              pitch: params.pitch,
            })
        );
        if (played) {
          return {
            mode: 'gemini_tts',
            voiceLabel: chosen.displayName,
            message: `Playing ${chosen.displayName} via Gemini Neural TTS.`,
          };
        }
      }
    }
  } catch {
    // Fallback below
  }

  speakWithBrowserSynthesis(sampleText, params.language ?? 'en', {
    voiceGender: params.voiceGender,
    voiceUri: params.preferredVoiceUri,
    rate: params.rate,
    pitch: params.pitch,
  });

  const browserMatched = matchBrowserVoiceByGender(
    listSpeechVoices(),
    params.voiceGender,
    resolveSpeechLocale(params.language ?? 'en'),
    params.preferredVoiceUri
  );

  return {
    mode: 'browser_fallback',
    voiceLabel: `${chosen.geminiVoiceName} (${browserMatched.matchedName})`,
    message: `Previewing ${params.voiceGender} profile using ${browserMatched.matchedName}.`,
  };
}

export interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function createBrowserSpeechRecognition(language: string): SpeechRecognitionLike | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
  if (!Ctor) return null;
  const rec = new Ctor();
  rec.continuous = true;
  rec.interimResults = true;
  rec.lang = resolveSpeechLocale(language);
  return rec;
}
