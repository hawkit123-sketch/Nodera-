import { GoogleGenAI } from '@google/genai';
import fs from 'fs';
import {
  SPEAKER_COLORS,
  type SpeakerProfile,
  type TranscriptSegment,
} from '../src/types.ts';

// Shared default Gemini client (text/multimodal transcription & diarization)
export const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

// Dedicated v1beta client for Gemini TTS & Gemini Transcribe models
export const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

export function requireApiKey(): void {
  if (!process.env.GEMINI_API_KEY || process.env.GEMINI_API_KEY.trim() === '') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please check the Settings > Secrets panel.'
    );
  }
}

export function formatGeminiError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED') || msg.includes('403')) {
    return 'API key authentication failed. Please check your key in Settings > Secrets.';
  }
  if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
    return 'Gemini API rate limit or quota reached. Please wait briefly and try again.';
  }
  if (msg.includes('NOT_FOUND') || msg.includes('404')) {
    return 'The requested Gemini audio model is unavailable right now. Please try again.';
  }
  return msg || 'Processing failed unexpectedly.';
}

export async function generateSpeechWav(params: {
  text: string;
  voice: string;
  language: string;
  stylePrompt: string;
  model: 'gemini-3.8-flash-lite-tts' | 'gemini-3.8-flash-tts';
}): Promise<Buffer> {
  requireApiKey();
  const cleanText = params.text.trim();
  if (!cleanText) {
    throw new Error('Please enter text to convert to speech.');
  }

  const interaction = await audioAi.interactions.create({
    model: params.model,
    input: [
      {
        type: 'text',
        text: cleanText,
        annotations: [
          {
            type: 'speech_metadata',
            style: params.stylePrompt,
          },
        ],
      },
    ],
    response_format: { type: 'audio' },
    generation_config: {
      speech_config: [
        {
          language: params.language,
          voice: params.voice,
        },
      ],
    },
    store: false,
  });

  const audio = interaction.output_audio;
  if (!audio?.data) {
    throw new Error('No audio data was returned by the voice synthesis service.');
  }
  return Buffer.from(audio.data, 'base64');
}

interface RawDiarizedOutput {
  language?: string;
  speakers?: Array<{
    speaker_number: number;
    voice_type?: 'Male voice' | 'Female voice' | 'Unknown voice';
    characteristics?: string;
  }>;
  segments?: Array<{
    speaker_number: number;
    start_seconds: number;
    end_seconds: number;
    text: string;
    overlap?: boolean;
  }>;
}

export async function transcribeAndDiarize(params: {
  mp3ClipPath: string;
  totalDuration: number;
  languageHint?: string;
}): Promise<{
  fullTranscript: string;
  detectedLanguage: string;
  speakers: SpeakerProfile[];
  segments: TranscriptSegment[];
}> {
  requireApiKey();
  const audioBuffer = fs.readFileSync(params.mp3ClipPath);
  const base64Audio = audioBuffer.toString('base64');

  // Step 1: High-accuracy verbatim transcription via gemini-3.5-transcribe
  let verbatimText = '';
  try {
    const transcribeRes = await audioAi.interactions.create({
      model: 'gemini-3.5-transcribe',
      input: [
        {
          type: 'audio',
          data: base64Audio,
          mime_type: 'audio/mp3',
        },
        {
          type: 'text',
          text: 'Transcribe every spoken word verbatim with accurate punctuation. Do not summarize or paraphrase.',
        },
      ],
      store: false,
    });
    verbatimText = (transcribeRes.output_text ?? '').trim();
  } catch {
    // Fall through gracefully to gemini-helium diarized transcription below
  }

  // Step 2: Timestamped multi-speaker diarization + acoustic voice characteristics via gemini-helium
  const prompt = [
    `Analyze this audio recording (total duration: ${params.totalDuration.toFixed(2)} seconds).`,
    params.languageHint ? `Expected language hint: ${params.languageHint}.` : '',
    verbatimText
      ? `Reference verbatim transcript (align timestamps and speaker turns closely to these actual spoken words):\n"""\n${verbatimText}\n"""`
      : 'Transcribe every spoken word verbatim with proper punctuation.',
    'Identify every distinct speaker and assign sequential numbers starting at 1 (Speaker 1, Speaker 2, etc.).',
    'For each speaker, report ONLY general acoustic voice characteristics (e.g., Male voice / Female voice / Unknown voice, pitch range, speaking pace, tone). NEVER attempt to identify real-world identities or guess people\'s names.',
    'Return natural sentence-level segments in chronological order with start_seconds and end_seconds bounded between 0 and ' +
      `${params.totalDuration.toFixed(2)}.`,
    'Set overlap to true whenever two speakers talk at the same time during a segment.',
  ]
    .filter(Boolean)
    .join('\n');

  const diarized = await ai.interactions.create({
    model: 'gemini-helium',
    input: [
      {
        type: 'audio',
        mime_type: 'audio/mp3',
        data: base64Audio,
      },
      {
        type: 'text',
        text: prompt,
      },
    ],
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          language: {
            type: 'string',
            description: 'Detected primary language code or name, e.g. en-US or English',
          },
          speakers: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                speaker_number: { type: 'integer' },
                voice_type: {
                  type: 'string',
                  description: 'Must be one of: Male voice, Female voice, Unknown voice',
                },
                characteristics: {
                  type: 'string',
                  description: 'General vocal characteristics (pitch, pace, tone). Never real names.',
                },
              },
              required: ['speaker_number', 'voice_type', 'characteristics'],
            },
          },
          segments: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                speaker_number: { type: 'integer' },
                start_seconds: { type: 'number' },
                end_seconds: { type: 'number' },
                text: { type: 'string' },
                overlap: { type: 'boolean' },
              },
              required: ['speaker_number', 'start_seconds', 'end_seconds', 'text'],
            },
          },
        },
        required: ['speakers', 'segments'],
      },
    },
  });

  const rawJson = (diarized.output_text ?? '').trim();
  let parsed: RawDiarizedOutput = {};
  try {
    parsed = JSON.parse(rawJson || '{}') as RawDiarizedOutput;
  } catch {
    throw new Error('Could not parse structured transcript response. Please try again.');
  }

  const rawSegments = Array.isArray(parsed.segments) ? parsed.segments : [];
  const rawSpeakers = Array.isArray(parsed.speakers) ? parsed.speakers : [];

  const speakerMap = new Map<number, SpeakerProfile>();
  for (const sp of rawSpeakers) {
    const num = Math.max(1, Math.round(sp.speaker_number || 1));
    if (!speakerMap.has(num)) {
      const vt =
        sp.voice_type === 'Male voice' || sp.voice_type === 'Female voice'
          ? sp.voice_type
          : 'Unknown voice';
      speakerMap.set(num, {
        id: `spk_${num}`,
        number: num,
        label: `Speaker ${num}`,
        customName: `Speaker ${num}`,
        voiceType: vt,
        characteristics: sp.characteristics || 'Voice characteristics analyzed from speech',
        segmentCount: 0,
        totalDuration: 0,
        color: SPEAKER_COLORS[(num - 1) % SPEAKER_COLORS.length],
      });
    }
  }

  const segments: TranscriptSegment[] = rawSegments
    .filter((s) => typeof s.text === 'string' && s.text.trim().length > 0)
    .map((s, idx) => {
      const num = Math.max(1, Math.round(s.speaker_number || 1));
      if (!speakerMap.has(num)) {
        speakerMap.set(num, {
          id: `spk_${num}`,
          number: num,
          label: `Speaker ${num}`,
          customName: `Speaker ${num}`,
          voiceType: 'Unknown voice',
          characteristics: 'Detected speaking turn',
          segmentCount: 0,
          totalDuration: 0,
          color: SPEAKER_COLORS[(num - 1) % SPEAKER_COLORS.length],
        });
      }
      const start = Math.max(0, Math.min(params.totalDuration, Number(s.start_seconds) || 0));
      const end = Math.max(
        start + 0.2,
        Math.min(Math.max(params.totalDuration, start + 0.2), Number(s.end_seconds) || start + 2)
      );
      const profile = speakerMap.get(num)!;
      profile.segmentCount += 1;
      profile.totalDuration = Number((profile.totalDuration + (end - start)).toFixed(2));
      return {
        id: `seg_${idx + 1}`,
        speakerId: profile.id,
        speakerLabel: profile.customName,
        start: Number(start.toFixed(2)),
        end: Number(end.toFixed(2)),
        text: s.text.trim(),
        overlap: Boolean(s.overlap),
      };
    })
    .sort((a, b) => a.start - b.start);

  const speakers = Array.from(speakerMap.values()).sort((a, b) => a.number - b.number);
  const fullTranscript =
    verbatimText ||
    segments
      .map((s) => s.text)
      .join(' ')
      .trim();

  if (segments.length === 0 && fullTranscript) {
    const fallbackSpeaker: SpeakerProfile = {
      id: 'spk_1',
      number: 1,
      label: 'Speaker 1',
      customName: 'Speaker 1',
      voiceType: 'Unknown voice',
      characteristics: 'Primary spoken audio',
      segmentCount: 1,
      totalDuration: Number(params.totalDuration.toFixed(2)),
      color: SPEAKER_COLORS[0],
    };
    speakers.push(fallbackSpeaker);
    segments.push({
      id: 'seg_1',
      speakerId: 'spk_1',
      speakerLabel: 'Speaker 1',
      start: 0,
      end: Number(Math.max(0.5, params.totalDuration).toFixed(2)),
      text: fullTranscript,
    });
  }

  return {
    fullTranscript,
    detectedLanguage: parsed.language || params.languageHint || 'English',
    speakers,
    segments,
  };
}
