import React, { useState } from 'react';
import { Mic2, Moon, Shield, Sun, Trash2, Volume2, Wrench } from 'lucide-react';
import { previewVoiceProfile } from '../lib/speech';
import {
  PERSONA_PRESETS,
  VOICE_CATALOG,
  selectConsistentVoice,
  type AssistantPersonaPreset,
  type VoiceProfileGender,
} from '../shared/voiceCatalog';
import type { TtsEnginePreference } from '../shared/voiceState';
import { Button } from './primitives';

export interface AssistantSettingsState {
  theme: 'light' | 'dark';
  language: 'auto' | 'en' | 'hi' | 'hinglish';
  wake_word_enabled: boolean;
  wake_word_engine: 'openwakeword' | 'porcupine' | 'web_speech';
  wake_word_sensitivity: number;
  voice_feedback_enabled: boolean;
  store_history: boolean;
  remote_execution_requires_approval: boolean;
  preferred_voice_uri?: string;
  preferred_mic_id?: string;
  voice_gender?: VoiceProfileGender;
  gemini_voice_name?: 'Kore' | 'Zephyr' | 'Charon' | 'Puck' | 'Fenrir';
  voice_personality?: AssistantPersonaPreset;
  assistant_name?: string;
  response_length?: 'concise' | 'balanced' | 'detailed';
  tts_engine?: TtsEnginePreference;
  speaking_rate?: number;
  speech_pitch?: number;
  quiet_hours_start?: number;
  quiet_hours_end?: number;
  morning_briefing_enabled?: boolean;
}

interface SettingsPanelProps {
  settings: AssistantSettingsState;
  healthInfo: {
    gemini_configured: boolean;
    connected_devices: number;
    catalog_count: number;
  } | null;
  hasGmailToken: boolean;
  onUpdateSettings: (patch: Partial<AssistantSettingsState>) => Promise<void>;
  onClearHistory: () => Promise<void>;
}

export const SettingsPanel: React.FC<SettingsPanelProps> = ({
  settings,
  healthInfo,
  hasGmailToken,
  onUpdateSettings,
  onClearHistory,
}) => {
  const [previewNotice, setPreviewNotice] = useState<string | null>(null);
  const [previewingGender, setPreviewingGender] = useState<VoiceProfileGender | null>(null);

  const micSupported = typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);
  const speechSupported =
    typeof window !== 'undefined' &&
    Boolean(
      (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown })
        .SpeechRecognition ||
        (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition
    );

  const voiceGender: VoiceProfileGender = settings.voice_gender === 'male' ? 'male' : 'female';
  const genderVoices = VOICE_CATALOG.filter((v) => v.voiceProfile === voiceGender);
  const activeVoice = selectConsistentVoice({
    voiceGender,
    preferredGeminiVoice: settings.gemini_voice_name,
  });
  const ttsEngine = settings.tts_engine ?? 'auto';
  const speakingRate = settings.speaking_rate ?? 1.03;
  const speechPitch = settings.speech_pitch ?? 1.0;
  const quietStart = settings.quiet_hours_start ?? 22;
  const quietEnd = settings.quiet_hours_end ?? 7;

  const handleGenderSwitch = async (nextGender: VoiceProfileGender) => {
    const matching = selectConsistentVoice({ voiceGender: nextGender });
    await onUpdateSettings({
      voice_gender: nextGender,
      gemini_voice_name: matching.geminiVoiceName,
    });
  };

  const handlePreviewVoice = async (gender: VoiceProfileGender) => {
    setPreviewingGender(gender);
    setPreviewNotice(null);
    try {
      const targetVoice = selectConsistentVoice({
        voiceGender: gender,
        preferredGeminiVoice:
          gender === voiceGender ? settings.gemini_voice_name : undefined,
      });
      const res = await previewVoiceProfile({
        voiceGender: gender,
        geminiVoiceName: targetVoice.geminiVoiceName,
        personality: settings.voice_personality,
        language: settings.language,
        preferredVoiceUri: gender === voiceGender ? settings.preferred_voice_uri : undefined,
        rate: speakingRate,
        pitch: speechPitch,
      });
      setPreviewNotice(res.message);
    } finally {
      setPreviewingGender(null);
    }
  };

  return (
    <div className="space-y-8 ag-animate-in">
      <div className="border-b border-[var(--el-border)] pb-4">
        <h1 className="text-2xl font-semibold tracking-tight text-[var(--el-text-primary)]">
          Voice Studio, Theme &amp; Diagnostics
        </h1>
        <p className="text-sm text-[var(--el-text-secondary)] mt-0.5">
          Real Male &amp; Female AI voices, assistant persona presets, appearance themes, privacy retention, and readiness checks.
        </p>
      </div>

      {/* Real Male & Female AI Voice Studio */}
      <section className="rounded-[var(--el-radius-lg)] border border-[var(--el-border)] bg-[var(--el-bg-surface)] p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[var(--el-border)]">
          <div className="flex items-center gap-2">
            <Mic2 className="w-4 h-4 text-[var(--el-accent)]" />
            <div>
              <h2 className="text-base font-semibold text-[var(--el-text-primary)]">
                Male &amp; Female AI Voice Studio
              </h2>
              <p className="text-xs text-[var(--el-text-secondary)]">
                Uses distinct neural speakers ({activeVoice.provider}) and gender-matched browser fallback without artificial pitch-shifting.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={previewingGender === 'male'}
              onClick={() => void handlePreviewVoice('male')}
            >
              {previewingGender === 'male' ? 'Previewing Male...' : 'Preview Male Voice'}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={previewingGender === 'female'}
              onClick={() => void handlePreviewVoice('female')}
            >
              {previewingGender === 'female' ? 'Previewing Female...' : 'Preview Female Voice'}
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Segmented Male / Female Selector */}
          <div className="space-y-1.5">
            <div className="text-xs font-medium text-[var(--el-text-secondary)]">Voice Gender</div>
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-[var(--el-radius-md)] border border-[var(--el-border)] bg-[var(--el-bg-elevated)]">
              <button
                type="button"
                onClick={() => void handleGenderSwitch('female')}
                className={`py-1.5 px-3 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                  voiceGender === 'female'
                    ? 'bg-[var(--el-accent)] text-white'
                    : 'text-[var(--el-text-secondary)] hover:text-[var(--el-text-primary)]'
                }`}
              >
                Female AI
              </button>
              <button
                type="button"
                onClick={() => void handleGenderSwitch('male')}
                className={`py-1.5 px-3 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                  voiceGender === 'male'
                    ? 'bg-[var(--el-accent)] text-white'
                    : 'text-[var(--el-text-secondary)] hover:text-[var(--el-text-primary)]'
                }`}
              >
                Male AI
              </button>
            </div>
          </div>

          {/* Distinct Speaker Profile */}
          <label className="space-y-1.5 block">
            <span className="block text-xs font-medium text-[var(--el-text-secondary)]">
              Neural Voice Speaker
            </span>
            <select
              aria-label="Neural voice speaker"
              value={activeVoice.geminiVoiceName}
              onChange={(e) =>
                void onUpdateSettings({
                  gemini_voice_name: e.target.value as AssistantSettingsState['gemini_voice_name'],
                })
              }
              className="w-full rounded-[var(--el-radius-md)] border border-[var(--el-border)] bg-[var(--el-bg-elevated)] px-3 py-2 text-xs text-[var(--el-text-primary)]"
            >
              {genderVoices.map((v) => (
                <option key={v.voiceId} value={v.geminiVoiceName}>
                  {v.displayName}
                </option>
              ))}
            </select>
          </label>

          {/* Assistant Persona Preset */}
          <label className="space-y-1.5 block">
            <span className="block text-xs font-medium text-[var(--el-text-secondary)]">
              Assistant Personality
            </span>
            <select
              aria-label="Assistant personality preset"
              value={settings.voice_personality ?? 'professional'}
              onChange={(e) =>
                void onUpdateSettings({
                  voice_personality: e.target.value as AssistantPersonaPreset,
                })
              }
              className="w-full rounded-[var(--el-radius-md)] border border-[var(--el-border)] bg-[var(--el-bg-elevated)] px-3 py-2 text-xs text-[var(--el-text-primary)]"
            >
              {PERSONA_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label} — {p.description}
                </option>
              ))}
            </select>
          </label>

          {/* Response Length & Assistant Label */}
          <label className="space-y-1.5 block">
            <span className="block text-xs font-medium text-[var(--el-text-secondary)]">
              Response Length
            </span>
            <select
              aria-label="Preferred response length"
              value={settings.response_length ?? 'balanced'}
              onChange={(e) =>
                void onUpdateSettings({
                  response_length: e.target.value as 'concise' | 'balanced' | 'detailed',
                })
              }
              className="w-full rounded-[var(--el-radius-md)] border border-[var(--el-border)] bg-[var(--el-bg-elevated)] px-3 py-2 text-xs text-[var(--el-text-primary)]"
            >
              <option value="concise">Concise</option>
              <option value="balanced">Balanced</option>
              <option value="detailed">Detailed</option>
            </select>
          </label>
        </div>

        <div className="text-xs text-[var(--el-text-secondary)]">
          Active Profile: <strong className="text-[var(--el-text-primary)]">{activeVoice.displayName}</strong> — {activeVoice.toneDescription}
        </div>

        {previewNotice && (
          <div role="status" className="text-xs text-[var(--el-accent)] font-medium">
            {previewNotice}
          </div>
        )}
      </section>

      {/* Color Presets */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-[var(--el-radius-lg)] border border-[var(--el-border)] bg-[var(--el-bg-surface)] p-6 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-base font-semibold text-[var(--el-text-primary)]">
              Light Theme
            </h2>
            <button
              type="button"
              onClick={() => void onUpdateSettings({ theme: 'light' })}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-full transition-colors cursor-pointer ${
                settings.theme === 'light'
                  ? 'bg-[#0A0A0C] text-white'
                  : 'border border-[var(--el-border)] text-[var(--el-text-secondary)] hover:text-[var(--el-text-primary)]'
              }`}
            >
              <Sun className="w-3.5 h-3.5" />
              <span>{settings.theme === 'light' ? 'Default Light (Active)' : 'Use Default Light'}</span>
            </button>
          </div>
          <div className="rounded-xl border border-[var(--el-border)] bg-[var(--el-bg-elevated)] divide-y divide-[var(--el-border)] text-xs">
            <div className="flex items-center justify-between px-4 py-3">
              <span className="text-[var(--el-text-secondary)]">Background</span>
              <span className="inline-flex items-center gap-2 font-mono text-[var(--el-text-primary)]">
                <span className="w-3.5 h-3.5 rounded bg-[#FFFFFF] border border-black/20" />
                #FFFFFF
              </span>
            </div>
            <div className="flex items-center justify-between px-4 py-3">
              <span className="text-[var(--el-text-secondary)]">Foreground</span>
              <span className="inline-flex items-center gap-2 font-mono text-[var(--el-text-primary)]">
                <span className="w-3.5 h-3.5 rounded bg-[#0A0A0C] border border-white/20" />
                #0A0A0C
              </span>
            </div>
            <div className="flex items-center justify-between px-4 py-3">
              <span className="text-[var(--el-text-secondary)]">Accent</span>
              <span className="inline-flex items-center gap-2 font-mono text-[var(--el-text-primary)]">
                <span className="w-3.5 h-3.5 rounded bg-[#2F75C3]" />
                #2F75C3
              </span>
            </div>
          </div>
        </section>

        <section className="rounded-[var(--el-radius-lg)] border border-[var(--el-border)] bg-[var(--el-bg-surface)] p-6 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-base font-semibold text-[var(--el-text-primary)]">
              Dark Theme
            </h2>
            <button
              type="button"
              onClick={() => void onUpdateSettings({ theme: 'dark' })}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-full transition-colors cursor-pointer ${
                settings.theme === 'dark'
                  ? 'bg-white text-[#070708]'
                  : 'border border-[var(--el-border)] text-[var(--el-text-secondary)] hover:text-[var(--el-text-primary)]'
              }`}
            >
              <Moon className="w-3.5 h-3.5" />
              <span>{settings.theme === 'dark' ? 'Default Dark (Active)' : 'Use Default Dark'}</span>
            </button>
          </div>
          <div className="rounded-xl border border-[var(--el-border)] bg-[var(--el-bg-elevated)] divide-y divide-[var(--el-border)] text-xs">
            <div className="flex items-center justify-between px-4 py-3">
              <span className="text-[var(--el-text-secondary)]">Background</span>
              <span className="inline-flex items-center gap-2 font-mono text-[var(--el-text-primary)]">
                <span className="w-3.5 h-3.5 rounded bg-[#070708] border border-white/20" />
                #070708
              </span>
            </div>
            <div className="flex items-center justify-between px-4 py-3">
              <span className="text-[var(--el-text-secondary)]">Foreground</span>
              <span className="inline-flex items-center gap-2 font-mono text-[var(--el-text-primary)]">
                <span className="w-3.5 h-3.5 rounded bg-[#FFFFFF] border border-black/20" />
                #FFFFFF
              </span>
            </div>
            <div className="flex items-center justify-between px-4 py-3">
              <span className="text-[var(--el-text-secondary)]">Accent</span>
              <span className="inline-flex items-center gap-2 font-mono text-[var(--el-text-primary)]">
                <span className="w-3.5 h-3.5 rounded bg-[#2F71E3]" />
                #2F71E3
              </span>
            </div>
          </div>
        </section>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Voice & Wake Word Preferences */}
        <section className="rounded-[var(--el-radius-lg)] border border-[var(--el-border)] bg-[var(--el-bg-surface)] p-6 space-y-5">
          <div className="flex items-center gap-2">
            <Volume2 className="w-4 h-4 text-[var(--el-accent)]" />
            <h2 className="text-base font-semibold text-[var(--el-text-primary)]">
              Speech Engine, Wake Word &amp; Quiet Hours
            </h2>
          </div>

          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="text-sm font-medium text-[var(--el-text-primary)]">
                Wake-Word Engine
              </div>
              <div className="text-xs text-[var(--el-text-secondary)]">
                Desktop companion uses openWakeWord (Apache 2.0) locally before cloud speech.
              </div>
            </div>
            <select
              aria-label="Wake-word engine"
              value={settings.wake_word_engine}
              onChange={(e) =>
                void onUpdateSettings({
                  wake_word_engine: e.target.value as AssistantSettingsState['wake_word_engine'],
                })
              }
              className="rounded-full border border-[var(--el-border)] bg-[var(--el-bg-elevated)] px-3 py-1.5 text-xs text-[var(--el-text-primary)]"
            >
              <option value="openwakeword">openWakeWord (Local Apache-2.0)</option>
              <option value="porcupine">Porcupine (Commercial License)</option>
              <option value="web_speech">Browser Web Speech (Tab-Active Only)</option>
            </select>
          </div>

          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="text-sm font-medium text-[var(--el-text-primary)]">
                Voice Synthesis Engine
              </div>
              <div className="text-xs text-[var(--el-text-secondary)]">
                Auto uses Browser SpeechSynthesis instantly; Gemini Neural TTS available when configured.
              </div>
            </div>
            <select
              aria-label="TTS synthesis engine"
              value={ttsEngine}
              onChange={(e) =>
                void onUpdateSettings({
                  tts_engine: e.target.value as TtsEnginePreference,
                })
              }
              className="rounded-full border border-[var(--el-border)] bg-[var(--el-bg-elevated)] px-3 py-1.5 text-xs text-[var(--el-text-primary)]"
            >
              <option value="auto">Auto (Instant Browser)</option>
              <option value="browser">Browser SpeechSynthesis</option>
              <option value="gemini_tts">Gemini Neural TTS (Auto fallback)</option>
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="flex items-center justify-between text-xs font-medium text-[var(--el-text-primary)]">
                <label htmlFor="speaking-rate">Speaking Rate</label>
                <span className="font-mono tabular-nums">{speakingRate.toFixed(2)}x</span>
              </div>
              <input
                id="speaking-rate"
                type="range"
                min={0.7}
                max={1.6}
                step={0.05}
                value={speakingRate}
                onChange={(e) => void onUpdateSettings({ speaking_rate: Number(e.target.value) })}
                className="w-full mt-2 accent-[#2F71E3]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs font-medium text-[var(--el-text-primary)]">
                <label htmlFor="speech-pitch">Voice Pitch</label>
                <span className="font-mono tabular-nums">{speechPitch.toFixed(2)}</span>
              </div>
              <input
                id="speech-pitch"
                type="range"
                min={0.75}
                max={1.3}
                step={0.05}
                value={speechPitch}
                onChange={(e) => void onUpdateSettings({ speech_pitch: Number(e.target.value) })}
                className="w-full mt-2 accent-[#2F71E3]"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-sm font-medium text-[var(--el-text-primary)]">
              <label htmlFor="wake-sensitivity">Wake-Word Detection Sensitivity</label>
              <span className="font-mono text-xs tabular-nums">
                {Math.round(settings.wake_word_sensitivity * 100)}%
              </span>
            </div>
            <input
              id="wake-sensitivity"
              type="range"
              min={0.2}
              max={0.95}
              step={0.05}
              value={settings.wake_word_sensitivity}
              onChange={(e) =>
                void onUpdateSettings({ wake_word_sensitivity: Number(e.target.value) })
              }
              className="w-full mt-2 accent-[#2F71E3]"
            />
          </div>

          <div className="pt-2 border-t border-[var(--el-border)] flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-sm font-medium text-[var(--el-text-primary)]">Quiet Hours (Hour 0-23)</div>
              <div className="text-xs text-[var(--el-text-secondary)]">
                Suppress proactive alerts between start and end hours.
              </div>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <input
                type="number"
                min={0}
                max={23}
                aria-label="Quiet hours start hour"
                value={quietStart}
                onChange={(e) =>
                  void onUpdateSettings({
                    quiet_hours_start: Math.max(0, Math.min(23, Number(e.target.value))),
                  })
                }
                className="w-16 rounded-lg border border-[var(--el-border)] bg-[var(--el-bg-elevated)] px-2.5 py-1 font-mono text-[var(--el-text-primary)]"
              />
              <span className="text-[var(--el-text-secondary)]">to</span>
              <input
                type="number"
                min={0}
                max={23}
                aria-label="Quiet hours end hour"
                value={quietEnd}
                onChange={(e) =>
                  void onUpdateSettings({
                    quiet_hours_end: Math.max(0, Math.min(23, Number(e.target.value))),
                  })
                }
                className="w-16 rounded-lg border border-[var(--el-border)] bg-[var(--el-bg-elevated)] px-2.5 py-1 font-mono text-[var(--el-text-primary)]"
              />
            </div>
          </div>
        </section>

        {/* Privacy & Data Retention */}
        <section className="rounded-[var(--el-radius-lg)] border border-[var(--el-border)] bg-[var(--el-bg-surface)] p-6 space-y-5">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-[var(--el-accent)]" />
            <h2 className="text-base font-semibold text-[var(--el-text-primary)]">
              Permissions, Privacy &amp; Data Retention
            </h2>
          </div>

          <label className="flex items-center justify-between gap-4 cursor-pointer">
            <div>
              <div className="text-sm font-medium text-[var(--el-text-primary)]">
                Save Command History Locally
              </div>
              <div className="text-xs text-[var(--el-text-secondary)]">
                Logs are redacted automatically; disable to avoid storing transcripts.
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.store_history}
              onChange={(e) => void onUpdateSettings({ store_history: e.target.checked })}
              className="w-4 h-4 accent-[#2F71E3]"
            />
          </label>

          <label className="flex items-center justify-between gap-4 cursor-pointer">
            <div>
              <div className="text-sm font-medium text-[var(--el-text-primary)]">
                Require Explicit Remote Device Approval
              </div>
              <div className="text-xs text-[var(--el-text-secondary)]">
                Newly paired devices start unapproved for remote execution until verified.
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.remote_execution_requires_approval}
              onChange={(e) =>
                void onUpdateSettings({ remote_execution_requires_approval: e.target.checked })
              }
              className="w-4 h-4 accent-[#2F71E3]"
            />
          </label>

          <div className="pt-2 border-t border-[var(--el-border)] flex items-center justify-between gap-4">
            <div className="text-xs text-[var(--el-text-secondary)]">
              Delete all saved voice command transcripts from the server store.
            </div>
            <button
              type="button"
              onClick={() => void onClearHistory()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-full border border-rose-500/40 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear History</span>
            </button>
          </div>
        </section>

        {/* Troubleshooting & Diagnostics */}
        <section className="lg:col-span-2 rounded-[var(--el-radius-lg)] border border-[var(--el-border)] bg-[var(--el-bg-surface)] p-6">
          <div className="flex items-center gap-2 pb-3 border-b border-[var(--el-border)]">
            <Wrench className="w-4 h-4 text-[var(--el-accent)]" />
            <h2 className="text-base font-semibold text-[var(--el-text-primary)]">
              System Readiness &amp; Troubleshooting Checks
            </h2>
          </div>

          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            <div className="p-3.5 rounded-xl border border-[var(--el-border)] bg-[var(--el-bg-elevated)]">
              <div className="text-[var(--el-text-secondary)]">Server Gemini AI</div>
              <div className="mt-1 font-semibold text-[var(--el-text-primary)]">
                {healthInfo?.gemini_configured
                  ? 'Configured (Server-side)'
                  : 'Offline Fallback Active'}
              </div>
            </div>
            <div className="p-3.5 rounded-xl border border-[var(--el-border)] bg-[var(--el-bg-elevated)]">
              <div className="text-[var(--el-text-secondary)]">Browser Microphone API</div>
              <div className="mt-1 font-semibold text-[var(--el-text-primary)]">
                {micSupported ? 'Available' : 'Unavailable (Requires HTTPS)'}
              </div>
            </div>
            <div className="p-3.5 rounded-xl border border-[var(--el-border)] bg-[var(--el-bg-elevated)]">
              <div className="text-[var(--el-text-secondary)]">Web Speech Recognition</div>
              <div className="mt-1 font-semibold text-[var(--el-text-primary)]">
                {speechSupported ? 'Supported in this browser' : 'Use Text Bar or Desktop Companion'}
              </div>
            </div>
            <div className="p-3.5 rounded-xl border border-[var(--el-border)] bg-[var(--el-bg-elevated)]">
              <div className="text-[var(--el-text-secondary)]">Gmail OAuth Session</div>
              <div className="mt-1 font-semibold text-[var(--el-text-primary)]">
                {hasGmailToken ? 'Authorized in memory' : 'Not connected'}
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
