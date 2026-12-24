export type AppPage =
  | 'home'
  | 'dashboard'
  | 'tts'
  | 'video-to-text'
  | 'speakers'
  | 'separation'
  | 'voice-changer'
  | 'projects'
  | 'downloads'
  | 'settings';

export type AudioFormat = 'mp3' | 'wav';

export interface MediaAsset {
  id: string;
  projectId?: string;
  name: string;
  category:
    | 'original'
    | 'extracted'
    | 'tts'
    | 'speaker'
    | 'separated'
    | 'cleaned'
    | 'voice-changed';
  duration: number;
  sampleRate: number;
  channels: number;
  sizeMp3: number;
  sizeWav: number;
  urlMp3: string;
  urlWav: string;
  downloadUrlMp3: string;
  downloadUrlWav: string;
  waveform: number[];
  notes?: string;
  createdAt: string;
}

export interface TranscriptSegment {
  id: string;
  speakerId: string;
  speakerLabel: string;
  start: number;
  end: number;
  text: string;
  overlap?: boolean;
}

export interface SpeakerProfile {
  id: string;
  number: number;
  label: string;
  customName: string;
  voiceType: 'Male voice' | 'Female voice' | 'Unknown voice';
  characteristics: string;
  segmentCount: number;
  totalDuration: number;
  assetId?: string;
  color: string;
}

export interface SeparatedTrack {
  id: string;
  kind:
    | 'speaker_1'
    | 'speaker_2'
    | 'speaker_3'
    | 'all_speakers'
    | 'background_music'
    | 'background_noise'
    | 'cleaned_speech';
  name: string;
  description: string;
  methodNote: string;
  asset: MediaAsset;
  volume: number;
  muted: boolean;
}

export interface ProjectRecord {
  id: string;
  title: string;
  type: 'video-transcription' | 'tts' | 'voice-change';
  sourceFilename: string;
  hasVideo: boolean;
  videoUrl?: string;
  duration: number;
  channels: number;
  sampleRate: number;
  language: string;
  status: 'processing' | 'ready' | 'error';
  errorMessage?: string;
  originalAssetId?: string;
  extractedAssetId?: string;
  fullTranscript: string;
  segments: TranscriptSegment[];
  speakers: SpeakerProfile[];
  separatedTracks: SeparatedTrack[];
  separationNotice?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProcessingLogEntry {
  id: string;
  title: string;
  kind:
    | 'tts'
    | 'upload'
    | 'transcription'
    | 'speaker-extraction'
    | 'separation'
    | 'voice-change'
    | 'download';
  status: 'completed' | 'failed';
  detail: string;
  projectId?: string;
  assetId?: string;
  createdAt: string;
}

export interface UserSettings {
  defaultFormat: AudioFormat;
  defaultVoiceId: string;
  defaultLanguage: string;
  autoTranscribeOnUpload: boolean;
  autoExtractSpeakers: boolean;
  waveformBars: number;
}

export interface StudioState {
  projects: ProjectRecord[];
  assets: MediaAsset[];
  history: ProcessingLogEntry[];
  settings: UserSettings;
  stats: {
    totalGenerated: number;
    totalUploaded: number;
    totalExtracted: number;
    totalDownloads: number;
  };
}

export interface TTSVoiceOption {
  id: string;
  name: string;
  geminiVoice: string;
  gender: 'Male' | 'Female';
  tone: string;
  recommendedFor: string;
  model: 'gemini-3.8-flash-lite-tts' | 'gemini-3.8-flash-tts';
}

export interface LanguageOption {
  code: string;
  label: string;
  accentHint: string;
}

export const VOICE_OPTIONS: TTSVoiceOption[] = [
  {
    id: 'kore',
    name: 'Kore',
    geminiVoice: 'Kore',
    gender: 'Female',
    tone: 'Clear, poised, broadcast-ready',
    recommendedFor: 'Narration, tutorials, news',
    model: 'gemini-3.8-flash-lite-tts',
  },
  {
    id: 'zephyr',
    name: 'Zephyr',
    geminiVoice: 'Zephyr',
    gender: 'Female',
    tone: 'Bright, warm, conversational',
    recommendedFor: 'Podcasts, explainers, storytelling',
    model: 'gemini-3.8-flash-tts',
  },
  {
    id: 'aoede',
    name: 'Aoede',
    geminiVoice: 'Aoede',
    gender: 'Female',
    tone: 'Smooth, melodic, expressive',
    recommendedFor: 'Audiobooks, documentaries',
    model: 'gemini-3.8-flash-tts',
  },
  {
    id: 'leda',
    name: 'Leda',
    geminiVoice: 'Leda',
    gender: 'Female',
    tone: 'Gentle, empathetic, natural',
    recommendedFor: 'Guided audio, e-learning',
    model: 'gemini-3.8-flash-lite-tts',
  },
  {
    id: 'puck',
    name: 'Puck',
    geminiVoice: 'Puck',
    gender: 'Male',
    tone: 'Energetic, upbeat, engaging',
    recommendedFor: 'Videos, hosts, promos',
    model: 'gemini-3.8-flash-tts',
  },
  {
    id: 'charon',
    name: 'Charon',
    geminiVoice: 'Charon',
    gender: 'Male',
    tone: 'Deep, calm, authoritative',
    recommendedFor: 'Documentaries, keynotes',
    model: 'gemini-3.8-flash-lite-tts',
  },
  {
    id: 'fenrir',
    name: 'Fenrir',
    geminiVoice: 'Fenrir',
    gender: 'Male',
    tone: 'Warm, resonant, confident',
    recommendedFor: 'Commercials, trailers, narration',
    model: 'gemini-3.8-flash-tts',
  },
  {
    id: 'orus',
    name: 'Orus',
    geminiVoice: 'Orus',
    gender: 'Male',
    tone: 'Balanced, crisp, articulate',
    recommendedFor: 'Business briefings, training',
    model: 'gemini-3.8-flash-lite-tts',
  },
];

export const LANGUAGE_OPTIONS: LanguageOption[] = [
  { code: 'en-US', label: 'English (US)', accentHint: 'American neutral accent' },
  { code: 'en-GB', label: 'English (UK)', accentHint: 'British RP accent' },
  { code: 'en-AU', label: 'English (Australia)', accentHint: 'Australian natural accent' },
  { code: 'en-IN', label: 'English (India)', accentHint: 'Indian English accent' },
  { code: 'es-ES', label: 'Spanish (Spain)', accentHint: 'Castilian Spanish accent' },
  { code: 'es-US', label: 'Spanish (Latin America)', accentHint: 'Neutral Latin American Spanish' },
  { code: 'fr-FR', label: 'French (France)', accentHint: 'Metropolitan French' },
  { code: 'de-DE', label: 'German (Germany)', accentHint: 'Standard German' },
  { code: 'it-IT', label: 'Italian (Italy)', accentHint: 'Standard Italian' },
  { code: 'pt-BR', label: 'Portuguese (Brazil)', accentHint: 'Brazilian Portuguese' },
  { code: 'ja-JP', label: 'Japanese (Japan)', accentHint: 'Standard Tokyo Japanese' },
  { code: 'ko-KR', label: 'Korean (South Korea)', accentHint: 'Standard Seoul Korean' },
  { code: 'hi-IN', label: 'Hindi (India)', accentHint: 'Standard Hindi' },
  { code: 'ar-EG', label: 'Arabic (Modern Standard)', accentHint: 'Modern Standard Arabic' },
];

export const SPEAKING_STYLES = [
  { id: 'natural', label: 'Natural & Conversational', prompt: 'Natural, clear, relaxed everyday speaking voice' },
  { id: 'news', label: 'Broadcast Anchor', prompt: 'Crisp, authoritative, steady broadcast news anchor delivery' },
  { id: 'warm', label: 'Warm & Friendly', prompt: 'Warm, welcoming, approachable tone with gentle smiling cadence' },
  { id: 'excited', label: 'Energetic & Enthusiastic', prompt: 'Upbeat, lively, enthusiastic presenter energy' },
  { id: 'calm', label: 'Calm & Soothing', prompt: 'Slow, calm, gentle, reassuring documentary or mindfulness narration' },
  { id: 'serious', label: 'Serious & Dramatic', prompt: 'Focused, grounded, serious cinematic storytelling tone' },
  { id: 'educational', label: 'Clear Instructor', prompt: 'Patient, articulate, well-paced educational instructor voice' },
  { id: 'empathetic', label: 'Empathetic & Caring', prompt: 'Soft, compassionate, sincere supportive delivery' },
];

export const VOICE_CHANGER_PRESETS = [
  {
    id: 'male-to-female',
    label: 'Male to Female',
    description: 'Raises fundamental pitch and brightens vocal formants',
    pitchSemitones: 5.5,
    eqPreset: 'bright-female' as const,
    suggestedVoiceId: 'kore',
  },
  {
    id: 'female-to-male',
    label: 'Female to Male',
    description: 'Lowers pitch and adds warm chest resonance',
    pitchSemitones: -5.5,
    eqPreset: 'deep-male' as const,
    suggestedVoiceId: 'charon',
  },
  {
    id: 'male-deep',
    label: 'Male — Deep Baritone',
    description: 'Subtle pitch drop with studio broadcast warmth',
    pitchSemitones: -2.8,
    eqPreset: 'deep-male' as const,
    suggestedVoiceId: 'charon',
  },
  {
    id: 'male-bright',
    label: 'Male — Clear Tenor',
    description: 'Lighter, crisp, forward presence for clarity',
    pitchSemitones: 2.0,
    eqPreset: 'crisp-tenor' as const,
    suggestedVoiceId: 'puck',
  },
  {
    id: 'female-warm',
    label: 'Female — Warm Alto',
    description: 'Slightly deeper, smooth, studio narration timbre',
    pitchSemitones: -2.2,
    eqPreset: 'warm-alto' as const,
    suggestedVoiceId: 'aoede',
  },
  {
    id: 'female-bright',
    label: 'Female — Bright Soprano',
    description: 'Airier, crisp high-frequency articulation',
    pitchSemitones: 2.4,
    eqPreset: 'bright-female' as const,
    suggestedVoiceId: 'zephyr',
  },
];

export const SPEAKER_COLORS = [
  '#8B5CF6',
  '#3B82F6',
  '#14B8A6',
  '#F59E0B',
  '#EC4899',
  '#6366F1',
];

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatSrtTime(seconds: number): string {
  const safe = Math.max(0, seconds || 0);
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = Math.floor(safe % 60);
  const ms = Math.round((safe - Math.floor(safe)) * 1000);
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')},${String(Math.min(ms, 999)).padStart(3, '0')}`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export type DiagnosticOutcome = 'pass' | 'fail' | 'not_configured' | 'info';

export interface DiagnosticItem {
  id: string;
  label: string;
  category: 'api' | 'database' | 'media' | 'storage' | 'deployment';
  envVars: string[];
  configStatus: DiagnosticOutcome;
  configMessage: string;
  liveTestStatus: DiagnosticOutcome;
  liveTestMessage: string;
  latencyMs?: number;
}

export interface DiagnosticsReport {
  checkedAt: string;
  overallStatus: 'ok' | 'partial' | 'issues';
  items: DiagnosticItem[];
  storageSummary: {
    activeBackend: string;
    supabaseTablesUsed: string[];
    supabaseBucketsUsed: string[];
  };
  vercelRequiredEnvVars: Array<{
    name: string;
    required: boolean;
    purpose: string;
  }>;
}
