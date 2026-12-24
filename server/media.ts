import { execFile, spawn } from 'child_process';
import fs from 'fs';
import { promisify } from 'util';
import type { MediaAsset, TranscriptSegment } from '../src/types.ts';
import { getAssetPath } from './storage.ts';

const execFileAsync = promisify(execFile);

export interface MediaProbeInfo {
  duration: number;
  sampleRate: number;
  channels: number;
  hasVideo: boolean;
  hasAudio: boolean;
  codec: string;
}

export async function probeMedia(filePath: string): Promise<MediaProbeInfo> {
  const { stdout } = await execFileAsync('ffprobe', [
    '-v',
    'error',
    '-show_entries',
    'format=duration:stream=codec_type,codec_name,sample_rate,channels',
    '-of',
    'json',
    filePath,
  ]);
  const data = JSON.parse(stdout || '{}') as {
    format?: { duration?: string };
    streams?: Array<{
      codec_type?: string;
      codec_name?: string;
      sample_rate?: string;
      channels?: number;
    }>;
  };
  const streams = data.streams ?? [];
  const audioStream = streams.find((s) => s.codec_type === 'audio');
  const videoStream = streams.find((s) => s.codec_type === 'video');
  const duration = Number(data.format?.duration ?? 0) || 0;
  return {
    duration: Math.max(0, duration),
    sampleRate: Number(audioStream?.sample_rate ?? 24000) || 24000,
    channels: Number(audioStream?.channels ?? 1) || 1,
    hasVideo: Boolean(videoStream),
    hasAudio: Boolean(audioStream),
    codec: audioStream?.codec_name ?? videoStream?.codec_name ?? 'unknown',
  };
}

export async function extractAudioPair(
  inputPath: string,
  wavOut: string,
  mp3Out: string,
  targetChannels = 2
): Promise<void> {
  // Keep stereo if input is stereo so vocal-cancellation separation works accurately
  const probe = await probeMedia(inputPath);
  if (!probe.hasAudio) {
    throw new Error('The uploaded file does not contain an audio stream.');
  }
  const ch = Math.min(probe.channels >= 2 ? 2 : 1, targetChannels);
  const sr = probe.sampleRate >= 44100 ? 44100 : 24000;

  await execFileAsync('ffmpeg', [
    '-y',
    '-i',
    inputPath,
    '-vn',
    '-acodec',
    'pcm_s16le',
    '-ar',
    String(sr),
    '-ac',
    String(ch),
    wavOut,
  ]);
  await encodeMp3(wavOut, mp3Out);
}

export async function encodeMp3(inputPath: string, mp3Out: string): Promise<void> {
  await execFileAsync('ffmpeg', [
    '-y',
    '-i',
    inputPath,
    '-vn',
    '-codec:a',
    'libmp3lame',
    '-b:a',
    '192k',
    '-ar',
    '44100',
    mp3Out,
  ]);
}

export async function encodeWav(inputPath: string, wavOut: string, sampleRate = 24000): Promise<void> {
  await execFileAsync('ffmpeg', [
    '-y',
    '-i',
    inputPath,
    '-vn',
    '-acodec',
    'pcm_s16le',
    '-ar',
    String(sampleRate),
    wavOut,
  ]);
}

export async function createTranscriptionClip(
  inputPath: string,
  mp3Out: string
): Promise<void> {
  // Compact mono 16kHz MP3 for reliable transcription upload even on large videos
  await execFileAsync('ffmpeg', [
    '-y',
    '-i',
    inputPath,
    '-vn',
    '-ac',
    '1',
    '-ar',
    '16000',
    '-codec:a',
    'libmp3lame',
    '-b:a',
    '48k',
    mp3Out,
  ]);
}

export async function computeWaveform(audioPath: string, bars = 96): Promise<number[]> {
  return new Promise((resolve) => {
    const proc = spawn('ffmpeg', [
      '-v',
      'error',
      '-i',
      audioPath,
      '-ac',
      '1',
      '-ar',
      '4000',
      '-f',
      's16le',
      '-',
    ]);
    const chunks: Buffer[] = [];
    proc.stdout.on('data', (chunk: Buffer) => chunks.push(chunk));
    proc.on('error', () => resolve(new Array(bars).fill(0.15)));
    proc.on('close', () => {
      const buf = Buffer.concat(chunks);
      const sampleCount = Math.floor(buf.length / 2);
      if (sampleCount <= 0) {
        resolve(new Array(bars).fill(0.08));
        return;
      }
      const peaks: number[] = [];
      const bucketSize = Math.max(1, Math.floor(sampleCount / bars));
      let globalMax = 0.01;
      for (let i = 0; i < bars; i++) {
        const start = i * bucketSize;
        const end = Math.min(sampleCount, start + bucketSize);
        let maxAbs = 0;
        let sumSq = 0;
        let count = 0;
        for (let j = start; j < end; j++) {
          const v = Math.abs(buf.readInt16LE(j * 2)) / 32768;
          if (v > maxAbs) maxAbs = v;
          sumSq += v * v;
          count++;
        }
        const rms = count > 0 ? Math.sqrt(sumSq / count) : 0;
        const combined = maxAbs * 0.55 + rms * 0.45;
        peaks.push(combined);
        if (combined > globalMax) globalMax = combined;
      }
      resolve(
        peaks.map((p) => {
          const normalized = Math.pow(p / globalMax, 0.85);
          return Number(Math.max(0.06, Math.min(1, normalized)).toFixed(3));
        })
      );
    });
  });
}

function buildAtempoChain(speed: number): string[] {
  let remaining = Math.max(0.25, Math.min(4.0, speed));
  const filters: string[] = [];
  while (remaining > 2.0) {
    filters.push('atempo=2.0');
    remaining /= 2.0;
  }
  while (remaining < 0.5) {
    filters.push('atempo=0.5');
    remaining /= 0.5;
  }
  filters.push(`atempo=${remaining.toFixed(4)}`);
  return filters;
}

export type EqPreset =
  | 'neutral'
  | 'bright-female'
  | 'deep-male'
  | 'warm-alto'
  | 'crisp-tenor'
  | 'broadcast';

export interface VoiceEffectParams {
  speed?: number; // 0.5 - 2.0
  pitchSemitones?: number; // -12 to +12
  volume?: number; // 0.2 - 2.0 linear multiplier
  eqPreset?: EqPreset;
  denoise?: boolean;
}

export async function applyVoiceEffects(
  inputPath: string,
  wavOut: string,
  mp3Out: string,
  params: VoiceEffectParams
): Promise<void> {
  const probe = await probeMedia(inputPath);
  const sr = probe.sampleRate >= 44100 ? 44100 : 24000;
  const speed = Math.max(0.5, Math.min(2.0, params.speed ?? 1.0));
  const pitchSemi = Math.max(-12, Math.min(12, params.pitchSemitones ?? 0));
  const pitchFactor = Math.pow(2, pitchSemi / 12);
  const vol = Math.max(0.1, Math.min(2.5, params.volume ?? 1.0));

  const filters: string[] = [];

  if (params.denoise) {
    filters.push('highpass=f=75', 'afftdn=nf=-25');
  }

  // Real pitch shift preserving duration by offsetting asetrate with inverse atempo
  if (Math.abs(pitchSemi) > 0.05) {
    const newRate = Math.round(sr * pitchFactor);
    filters.push(`asetrate=${newRate}`, `aresample=${sr}`);
    filters.push(...buildAtempoChain(speed / pitchFactor));
  } else if (Math.abs(speed - 1.0) > 0.02) {
    filters.push(...buildAtempoChain(speed));
  }

  // Vocal timbre EQ shaping
  switch (params.eqPreset) {
    case 'bright-female':
      filters.push(
        'highpass=f=120',
        'equalizer=f=240:width_type=o:width=1.2:g=-3.5',
        'equalizer=f=2600:width_type=o:width=1.4:g=4.0',
        'treble=g=2.5:f=5500'
      );
      break;
    case 'deep-male':
      filters.push(
        'bass=g=4.5:f=110',
        'equalizer=f=200:width_type=o:width=1.3:g=3.0',
        'equalizer=f=3200:width_type=o:width=1.4:g=-2.5'
      );
      break;
    case 'warm-alto':
      filters.push(
        'bass=g=2.5:f=160',
        'equalizer=f=1800:width_type=o:width=1.5:g=1.5',
        'treble=g=-1.2:f=7000'
      );
      break;
    case 'crisp-tenor':
      filters.push(
        'highpass=f=95',
        'equalizer=f=3000:width_type=o:width=1.2:g=3.5',
        'treble=g=2.0:f=6000'
      );
      break;
    case 'broadcast':
      filters.push(
        'highpass=f=80',
        'equalizer=f=160:width_type=o:width=1.2:g=2.5',
        'equalizer=f=3500:width_type=o:width=1.5:g=2.8',
        'acompressor=threshold=-18dB:ratio=3:attack=10:release=120'
      );
      break;
    default:
      break;
  }

  if (Math.abs(vol - 1.0) > 0.02) {
    filters.push(`volume=${vol.toFixed(3)}`);
  }

  // Prevent digital clipping
  filters.push('alimiter=limit=0.95');

  const args = ['-y', '-i', inputPath, '-vn', '-af', filters.join(','), '-ar', String(sr), '-acodec', 'pcm_s16le', wavOut];
  await execFileAsync('ffmpeg', args);
  await encodeMp3(wavOut, mp3Out);
}

export async function extractSpeakerSegments(
  sourceWav: string,
  segments: TranscriptSegment[],
  totalDuration: number,
  wavOut: string,
  mp3Out: string
): Promise<{ ok: boolean; duration: number }> {
  const valid = segments
    .map((s) => ({
      start: Math.max(0, Math.min(totalDuration - 0.05, s.start)),
      end: Math.max(0.05, Math.min(totalDuration, s.end)),
    }))
    .filter((s) => s.end - s.start >= 0.15)
    .slice(0, 60);

  if (valid.length === 0) {
    return { ok: false, duration: 0 };
  }

  // Build filter_complex to trim and concatenate with gentle speech cleanup
  const filterParts: string[] = [];
  const concatInputs: string[] = [];
  valid.forEach((seg, idx) => {
    const dur = Math.max(0.15, seg.end - seg.start);
    const fade = Math.min(0.02, dur / 6);
    filterParts.push(
      `[0:a]atrim=start=${seg.start.toFixed(3)}:end=${seg.end.toFixed(3)},asetpts=PTS-STARTPTS,afade=t=in:st=0:d=${fade.toFixed(3)},afade=t=out:st=${(dur - fade).toFixed(3)}:d=${fade.toFixed(3)}[s${idx}]`
    );
    concatInputs.push(`[s${idx}]`);
  });

  const filterComplex = `${filterParts.join(';')};${concatInputs.join('')}concat=n=${valid.length}:v=0:a=1,highpass=f=85,lowpass=f=10000,afftdn=nf=-20,alimiter=limit=0.95[outa]`;

  await execFileAsync('ffmpeg', [
    '-y',
    '-i',
    sourceWav,
    '-filter_complex',
    filterComplex,
    '-map',
    '[outa]',
    '-acodec',
    'pcm_s16le',
    '-ar',
    '24000',
    wavOut,
  ]);
  await encodeMp3(wavOut, mp3Out);
  const probe = await probeMedia(wavOut);
  return { ok: true, duration: probe.duration };
}

export async function createCleanedSpeechTrack(
  sourceWav: string,
  wavOut: string,
  mp3Out: string
): Promise<void> {
  const af =
    'highpass=f=85,lowpass=f=12000,afftdn=nf=-26,acompressor=threshold=-20dB:ratio=3:attack=10:release=140,loudnorm=I=-16:TP=-1.5:LRA=11';
  await execFileAsync('ffmpeg', [
    '-y',
    '-i',
    sourceWav,
    '-af',
    af,
    '-acodec',
    'pcm_s16le',
    '-ar',
    '44100',
    wavOut,
  ]);
  await encodeMp3(wavOut, mp3Out);
}

export async function createAllSpeakersFocusTrack(
  sourceWav: string,
  channels: number,
  wavOut: string,
  mp3Out: string
): Promise<void> {
  // Speech-focused mix accentuating vocal fundamental & presence frequencies
  const parts = [
    channels >= 2 ? 'pan=stereo|c0=0.6*c0+0.4*c1|c1=0.6*c1+0.4*c0' : 'anull',
    'highpass=f=100',
    'lowpass=f=8500',
    'equalizer=f=2200:width_type=o:width=1.5:g=3.0',
    'afftdn=nf=-22',
    'alimiter=limit=0.95',
  ];
  await execFileAsync('ffmpeg', [
    '-y',
    '-i',
    sourceWav,
    '-af',
    parts.join(','),
    '-acodec',
    'pcm_s16le',
    '-ar',
    '44100',
    wavOut,
  ]);
  await encodeMp3(wavOut, mp3Out);
}

export async function createBackgroundMusicTrack(
  sourceWav: string,
  channels: number,
  wavOut: string,
  mp3Out: string
): Promise<{ stereoCancelled: boolean }> {
  if (channels >= 2) {
    // True mid-side vocal cancellation: subtracts center-panned speech from stereo L/R
    const af =
      'pan=stereo|c0=c0-c1|c1=c1-c0,highpass=f=50,lowpass=f=14000,equalizer=f=1600:width_type=o:width=1.8:g=-4,volume=1.6,alimiter=limit=0.95';
    await execFileAsync('ffmpeg', [
      '-y',
      '-i',
      sourceWav,
      '-af',
      af,
      '-acodec',
      'pcm_s16le',
      '-ar',
      '44100',
      wavOut,
    ]);
    await encodeMp3(wavOut, mp3Out);
    return { stereoCancelled: true };
  }
  // Mono fallback: attenuate primary vocal band (300Hz-3400Hz) to isolate low/high music bed
  const af =
    'equalizer=f=900:width_type=o:width=2.0:g=-14,equalizer=f=2400:width_type=o:width=1.6:g=-12,volume=1.3,alimiter=limit=0.95';
  await execFileAsync('ffmpeg', [
    '-y',
    '-i',
    sourceWav,
    '-af',
    af,
    '-acodec',
    'pcm_s16le',
    '-ar',
    '44100',
    wavOut,
  ]);
  await encodeMp3(wavOut, mp3Out);
  return { stereoCancelled: false };
}

export async function createBackgroundNoiseTrack(
  sourceWav: string,
  wavOut: string,
  mp3Out: string
): Promise<void> {
  // Isolate ambient room tone & non-vocal residual outside primary speech harmonics
  const af =
    'bandreject=f=1200:width_type=h:w=1800,highpass=f=40,lowpass=f=15000,equalizer=f=4200:width_type=o:width=2:g=-6,volume=1.8,alimiter=limit=0.95';
  await execFileAsync('ffmpeg', [
    '-y',
    '-i',
    sourceWav,
    '-af',
    af,
    '-acodec',
    'pcm_s16le',
    '-ar',
    '44100',
    wavOut,
  ]);
  await encodeMp3(wavOut, mp3Out);
}

export async function registerAssetFromPair(params: {
  id: string;
  projectId?: string;
  name: string;
  category: MediaAsset['category'];
  notes?: string;
  bars?: number;
}): Promise<MediaAsset> {
  const wavPath = getAssetPath(params.id, 'wav');
  const mp3Path = getAssetPath(params.id, 'mp3');
  const probe = await probeMedia(wavPath);
  const waveform = await computeWaveform(wavPath, params.bars ?? 96);
  const sizeWav = fs.existsSync(wavPath) ? fs.statSync(wavPath).size : 0;
  const sizeMp3 = fs.existsSync(mp3Path) ? fs.statSync(mp3Path).size : 0;

  return {
    id: params.id,
    projectId: params.projectId,
    name: params.name,
    category: params.category,
    duration: Number(probe.duration.toFixed(2)),
    sampleRate: probe.sampleRate,
    channels: probe.channels,
    sizeMp3,
    sizeWav,
    urlMp3: `/api/media/${params.id}.mp3`,
    urlWav: `/api/media/${params.id}.wav`,
    downloadUrlMp3: `/api/download/${params.id}?format=mp3`,
    downloadUrlWav: `/api/download/${params.id}?format=wav`,
    waveform,
    notes: params.notes,
    createdAt: new Date().toISOString(),
  };
}
