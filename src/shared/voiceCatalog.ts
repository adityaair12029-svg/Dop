export type VoiceProfileGender = 'female' | 'male';

export type AssistantPersonaPreset =
  | 'professional'
  | 'friendly'
  | 'technical'
  | 'concise'
  | 'detailed'
  | 'educational';

export interface VoiceCatalogEntry {
  voiceId: string;
  geminiVoiceName: 'Kore' | 'Zephyr' | 'Charon' | 'Puck' | 'Fenrir';
  displayName: string;
  voiceProfile: VoiceProfileGender;
  provider: 'gemini-3.8-flash-lite-tts' | 'browser_speech_fallback';
  languageCodes: string[];
  toneDescription: string;
  qualityTier: 'neural_hd' | 'system_instant';
  browserKeywords: string[];
}

export const VOICE_CATALOG: VoiceCatalogEntry[] = [
  {
    voiceId: 'kore-female',
    geminiVoiceName: 'Kore',
    displayName: 'Kore (Female · Clear & Warm)',
    voiceProfile: 'female',
    provider: 'gemini-3.8-flash-lite-tts',
    languageCodes: ['en-US', 'en-IN', 'hi-IN'],
    toneDescription: 'Balanced, clear female assistant voice suited for daily conversation and readouts.',
    qualityTier: 'neural_hd',
    browserKeywords: ['female', 'zira', 'aria', 'samantha', 'karen', 'neerja', 'swara', 'google हिन्दी', 'victoria', 'jenny', 'susan', 'heera'],
  },
  {
    voiceId: 'zephyr-female',
    geminiVoiceName: 'Zephyr',
    displayName: 'Zephyr (Female · Expressive)',
    voiceProfile: 'female',
    provider: 'gemini-3.8-flash-lite-tts',
    languageCodes: ['en-US', 'en-GB', 'en-IN', 'hi-IN'],
    toneDescription: 'Bright, responsive female voice with crisp conversational cadence.',
    qualityTier: 'neural_hd',
    browserKeywords: ['female', 'jenny', 'aria', 'samantha', 'natasha', 'libby', 'sonia', 'karen', 'neerja'],
  },
  {
    voiceId: 'charon-male',
    geminiVoiceName: 'Charon',
    displayName: 'Charon (Male · Warm & Grounded)',
    voiceProfile: 'male',
    provider: 'gemini-3.8-flash-lite-tts',
    languageCodes: ['en-US', 'en-GB', 'en-IN', 'hi-IN'],
    toneDescription: 'Composed, informative male assistant voice for technical workflows and briefings.',
    qualityTier: 'neural_hd',
    browserKeywords: ['male', 'david', 'mark', 'guy', 'daniel', 'george', 'prabhat', 'madhur', 'ryan', 'alex', 'ravi'],
  },
  {
    voiceId: 'puck-male',
    geminiVoiceName: 'Puck',
    displayName: 'Puck (Male · Crisp Conversational)',
    voiceProfile: 'male',
    provider: 'gemini-3.8-flash-lite-tts',
    languageCodes: ['en-US', 'en-IN', 'hi-IN'],
    toneDescription: 'Upbeat, articulate male voice ideal for rapid commands and Q&A.',
    qualityTier: 'neural_hd',
    browserKeywords: ['male', 'ryan', 'andrew', 'brian', 'daniel', 'mark', 'prabhat', 'madhur'],
  },
  {
    voiceId: 'fenrir-male',
    geminiVoiceName: 'Fenrir',
    displayName: 'Fenrir (Male · Deep & Steady)',
    voiceProfile: 'male',
    provider: 'gemini-3.8-flash-lite-tts',
    languageCodes: ['en-US', 'en-GB'],
    toneDescription: 'Deep, authoritative male studio voice without artificial pitch-shifting.',
    qualityTier: 'neural_hd',
    browserKeywords: ['male', 'george', 'christopher', 'eric', 'roger', 'david', 'daniel'],
  },
];

export const PERSONA_PRESETS: Array<{
  id: AssistantPersonaPreset;
  label: string;
  styleHint: string;
  description: string;
}> = [
  {
    id: 'professional',
    label: 'Professional',
    styleHint: 'Speak in a calm, composed, and professional assistant tone',
    description: 'Clear, direct executive cadence.',
  },
  {
    id: 'friendly',
    label: 'Friendly',
    styleHint: 'Speak warmly, naturally, and encouragingly',
    description: 'Approachable conversational style.',
  },
  {
    id: 'technical',
    label: 'Technical',
    styleHint: 'Speak precisely and focus on exact operational details',
    description: 'Exact engineering terminology.',
  },
  {
    id: 'concise',
    label: 'Concise',
    styleHint: 'Keep spoken confirmation brief and crisp',
    description: 'Minimal spoken overhead.',
  },
  {
    id: 'detailed',
    label: 'Detailed',
    styleHint: 'Explain results clearly with helpful context',
    description: 'Structured explanations.',
  },
  {
    id: 'educational',
    label: 'Educational',
    styleHint: 'Speak patiently and explain steps clearly',
    description: 'Great for guided walkthroughs.',
  },
];

export function selectConsistentVoice(options: {
  voiceGender: VoiceProfileGender;
  preferredGeminiVoice?: string;
}): VoiceCatalogEntry {
  const matchingGender = VOICE_CATALOG.filter((v) => v.voiceProfile === options.voiceGender);
  if (options.preferredGeminiVoice) {
    const exact = matchingGender.find(
      (v) =>
        v.geminiVoiceName.toLowerCase() === options.preferredGeminiVoice!.toLowerCase() ||
        v.voiceId.toLowerCase() === options.preferredGeminiVoice!.toLowerCase()
    );
    if (exact) return exact;
  }
  return matchingGender[0] ?? VOICE_CATALOG[0];
}

export function matchBrowserVoiceByGender(
  availableVoices: Array<{ voiceURI: string; name: string; lang: string }>,
  voiceGender: VoiceProfileGender,
  locale: string,
  explicitUri?: string
): { voiceURI?: string; matchedName: string; isFallbackProfile: boolean } {
  if (explicitUri) {
    const exact = availableVoices.find((v) => v.voiceURI === explicitUri);
    if (exact) {
      return { voiceURI: exact.voiceURI, matchedName: exact.name, isFallbackProfile: false };
    }
  }

  const profile = selectConsistentVoice({ voiceGender });
  const langPrefix = locale.split('-')[0].toLowerCase();
  const localeMatches = availableVoices.filter((v) =>
    v.lang.toLowerCase().startsWith(langPrefix)
  );
  const pool = localeMatches.length > 0 ? localeMatches : availableVoices;

  const oppositeKeywords =
    voiceGender === 'male'
      ? ['female', 'zira', 'aria', 'samantha', 'jenny', 'karen', 'neerja', 'swara', 'susan', 'heera']
      : ['male', 'david', 'mark', 'guy', 'george', 'prabhat', 'madhur', 'ryan', 'ravi'];

  const genderHit = pool.find((v) => {
    const n = `${v.name} ${v.voiceURI}`.toLowerCase();
    return (
      profile.browserKeywords.some((kw) => n.includes(kw)) &&
      !oppositeKeywords.some((bad) => n.includes(bad))
    );
  });

  if (genderHit) {
    return { voiceURI: genderHit.voiceURI, matchedName: genderHit.name, isFallbackProfile: false };
  }

  if (pool[0]) {
    return { voiceURI: pool[0].voiceURI, matchedName: pool[0].name, isFallbackProfile: true };
  }
  return { matchedName: 'System Default', isFallbackProfile: true };
}
