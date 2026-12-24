import dotenv from 'dotenv';
dotenv.config();

import express, { type Request, type Response } from 'express';
import fs from 'fs';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  LANGUAGE_OPTIONS,
  SPEAKING_STYLES,
  VOICE_OPTIONS,
  type ProjectRecord,
  type SeparatedTrack,
} from './src/types.ts';
import {
  formatGeminiError,
  generateSpeechWav,
  requireApiKey,
  transcribeAndDiarize,
} from './server/gemini.ts';
import {
  applyVoiceEffects,
  createAllSpeakersFocusTrack,
  createBackgroundMusicTrack,
  createBackgroundNoiseTrack,
  createCleanedSpeechTrack,
  createTranscriptionClip,
  extractAudioPair,
  extractSpeakerSegments,
  probeMedia,
  registerAssetFromPair,
  type EqPreset,
} from './server/media.ts';
import {
  UPLOADS_DIR,
  addHistory,
  clearAllStorage,
  deleteAssetFiles,
  deleteProjectFiles,
  getAssetPath,
  getPublicState,
  loadDb,
  safeResolve,
  saveDb,
} from './server/storage.ts';
import {
  buildDocxTranscript,
  buildSrtTranscript,
  buildTxtTranscript,
} from './server/transcriptExport.ts';
import {
  getSupabaseConfigStatus,
  requireSupabaseAuth,
} from './server/supabase.ts';
import { runDiagnostics } from './server/diagnostics.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);

const app = express();
app.use(express.json({ limit: '5mb' }));

// Allowed media upload extensions
const ALLOWED_EXTS = new Set([
  '.mp4',
  '.mov',
  '.webm',
  '.mkv',
  '.m4v',
  '.mp3',
  '.wav',
  '.m4a',
  '.ogg',
  '.flac',
]);

const uploadStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    cb(null, UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const rawExt = path.extname(file.originalname).toLowerCase();
    const ext = ALLOWED_EXTS.has(rawExt) ? rawExt : '.bin';
    const id = `up_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    cb(null, `${id}${ext}`);
  },
});

const upload = multer({
  storage: uploadStorage,
  limits: { fileSize: 150 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_EXTS.has(ext)) {
      cb(
        new Error(
          'Unsupported file format. Please upload MP4, MOV, WebM, MKV, MP3, WAV, M4A, OGG, or FLAC.'
        )
      );
      return;
    }
    cb(null, true);
  },
});

function sanitizeFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 80) || 'voicecraft-audio';
}

function streamMediaFile(req: Request, res: Response, filePath: string, mime: string, downloadName?: string) {
  if (!fs.existsSync(filePath)) {
    res.status(404).json({ error: 'Audio or video file not found.' });
    return;
  }
  const stat = fs.statSync(filePath);
  const fileSize = stat.size;
  if (downloadName) {
    res.setHeader('Content-Disposition', `attachment; filename="${sanitizeFilename(downloadName)}"`);
  }
  res.setHeader('Content-Type', mime);
  res.setHeader('Accept-Ranges', 'bytes');

  const range = req.headers.range;
  if (range) {
    const match = /bytes=(\d*)-(\d*)/.exec(range);
    if (match) {
      const start = match[1] ? Number(match[1]) : 0;
      const end = match[2] ? Math.min(Number(match[2]), fileSize - 1) : fileSize - 1;
      if (start >= 0 && start <= end && end < fileSize) {
        res.status(206);
        res.setHeader('Content-Range', `bytes ${start}-${end}/${fileSize}`);
        res.setHeader('Content-Length', end - start + 1);
        fs.createReadStream(filePath, { start, end }).pipe(res);
        return;
      }
    }
  }
  res.setHeader('Content-Length', fileSize);
  fs.createReadStream(filePath).pipe(res);
}

// ---------------------------------------------------------------------------
// State & Settings
// ---------------------------------------------------------------------------
app.get('/api/state', (_req, res) => {
  res.json(getPublicState());
});

app.get('/api/health', (_req, res) => {
  const supabase = getSupabaseConfigStatus();
  res.json({
    ok: true,
    ttsConfigured: Boolean(process.env.GEMINI_API_KEY),
    ffmpegAvailable: true,
    supabaseConfigured: supabase.configured,
  });
});

app.get('/api/auth/me', requireSupabaseAuth({ auth: 'user' }), (_req, res) => {
  const ctx = (res.locals as { supabaseCtx?: { userClaims?: unknown; auth?: unknown } }).supabaseCtx;
  res.json({
    ok: true,
    user: ctx?.userClaims ?? null,
    auth: ctx?.auth ?? null,
  });
});

app.get('/api/diagnostics', async (_req, res) => {
  try {
    const report = await runDiagnostics();
    res.json(report);
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Unable to run connection diagnostics.',
    });
  }
});

app.patch('/api/settings', (req, res) => {
  const db = loadDb();
  const body = req.body as Partial<typeof db.settings>;
  db.settings = {
    defaultFormat: body.defaultFormat === 'wav' ? 'wav' : body.defaultFormat === 'mp3' ? 'mp3' : db.settings.defaultFormat,
    defaultVoiceId:
      typeof body.defaultVoiceId === 'string' && VOICE_OPTIONS.some((v) => v.id === body.defaultVoiceId)
        ? body.defaultVoiceId
        : db.settings.defaultVoiceId,
    defaultLanguage:
      typeof body.defaultLanguage === 'string' && LANGUAGE_OPTIONS.some((l) => l.code === body.defaultLanguage)
        ? body.defaultLanguage
        : db.settings.defaultLanguage,
    autoTranscribeOnUpload:
      typeof body.autoTranscribeOnUpload === 'boolean'
        ? body.autoTranscribeOnUpload
        : db.settings.autoTranscribeOnUpload,
    autoExtractSpeakers:
      typeof body.autoExtractSpeakers === 'boolean'
        ? body.autoExtractSpeakers
        : db.settings.autoExtractSpeakers,
    waveformBars:
      typeof body.waveformBars === 'number'
        ? Math.max(48, Math.min(160, Math.round(body.waveformBars)))
        : db.settings.waveformBars,
  };
  saveDb(db);
  res.json({ settings: db.settings });
});

app.post('/api/storage/clear', (_req, res) => {
  clearAllStorage();
  res.json({ ok: true, state: getPublicState() });
});

// ---------------------------------------------------------------------------
// Media Streaming & Downloads
// ---------------------------------------------------------------------------
app.get('/api/uploads/:filename', (req, res) => {
  try {
    const filePath = safeResolve(UPLOADS_DIR, req.params.filename);
    const ext = path.extname(filePath).toLowerCase();
    const mimeMap: Record<string, string> = {
      '.mp4': 'video/mp4',
      '.m4v': 'video/mp4',
      '.mov': 'video/quicktime',
      '.webm': 'video/webm',
      '.mkv': 'video/x-matroska',
      '.mp3': 'audio/mpeg',
      '.wav': 'audio/wav',
      '.m4a': 'audio/mp4',
      '.ogg': 'audio/ogg',
      '.flac': 'audio/flac',
    };
    streamMediaFile(req, res, filePath, mimeMap[ext] || 'application/octet-stream');
  } catch {
    res.status(400).json({ error: 'Invalid upload path.' });
  }
});

app.get('/api/media/:file', (req, res) => {
  const file = path.basename(req.params.file);
  const ext = path.extname(file).toLowerCase();
  if (ext !== '.mp3' && ext !== '.wav') {
    res.status(400).json({ error: 'Unsupported media format.' });
    return;
  }
  const id = path.basename(file, ext);
  try {
    const filePath = getAssetPath(id, ext === '.mp3' ? 'mp3' : 'wav');
    streamMediaFile(req, res, filePath, ext === '.mp3' ? 'audio/mpeg' : 'audio/wav');
  } catch {
    res.status(400).json({ error: 'Invalid media ID.' });
  }
});

app.get('/api/download/:assetId', (req, res) => {
  const format = req.query.format === 'wav' ? 'wav' : 'mp3';
  const db = loadDb();
  const asset = db.assets.find((a) => a.id === req.params.assetId);
  if (!asset) {
    res.status(404).json({ error: 'Recording not found.' });
    return;
  }
  try {
    const filePath = getAssetPath(asset.id, format);
    if (!fs.existsSync(filePath)) {
      res.status(404).json({ error: 'Requested file format is unavailable.' });
      return;
    }
    db.downloadCount += 1;
    saveDb(db);
    addHistory({
      title: `Downloaded ${asset.name}`,
      kind: 'download',
      status: 'completed',
      detail: `Exported as ${format.toUpperCase()}`,
      projectId: asset.projectId,
      assetId: asset.id,
    });
    streamMediaFile(
      req,
      res,
      filePath,
      format === 'wav' ? 'audio/wav' : 'audio/mpeg',
      `${asset.name}.${format}`
    );
  } catch {
    res.status(400).json({ error: 'Invalid download request.' });
  }
});

// ---------------------------------------------------------------------------
// 1. Text to Speech
// ---------------------------------------------------------------------------
app.post('/api/tts/generate', async (req, res) => {
  try {
    const body = req.body as {
      text?: string;
      voiceId?: string;
      language?: string;
      styleId?: string;
      speed?: number;
      pitchSemitones?: number;
      volume?: number;
      title?: string;
    };
    const text = (body.text ?? '').trim();
    if (!text) {
      res.status(400).json({ error: 'Please enter some text to convert to speech.' });
      return;
    }
    if (text.length > 5000) {
      res.status(400).json({ error: 'Text is too long. Please keep each recording under 5,000 characters.' });
      return;
    }

    const voice = VOICE_OPTIONS.find((v) => v.id === body.voiceId) ?? VOICE_OPTIONS[0];
    const lang = LANGUAGE_OPTIONS.find((l) => l.code === body.language) ?? LANGUAGE_OPTIONS[0];
    const style = SPEAKING_STYLES.find((s) => s.id === body.styleId) ?? SPEAKING_STYLES[0];
    const speed = Math.max(0.5, Math.min(2.0, Number(body.speed) || 1.0));
    const pitchSemitones = Math.max(-12, Math.min(12, Number(body.pitchSemitones) || 0));
    const volume = Math.max(0.2, Math.min(2.0, Number(body.volume) || 1.0));

    const stylePrompt = `${style.prompt}. Speak in ${lang.label} with a ${lang.accentHint}.`;

    const rawWav = await generateSpeechWav({
      text,
      voice: voice.geminiVoice,
      language: lang.code,
      stylePrompt,
      model: voice.model,
    });

    const assetId = `tts_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const tmpWav = getAssetPath(`${assetId}_raw`, 'wav');
    const outWav = getAssetPath(assetId, 'wav');
    const outMp3 = getAssetPath(assetId, 'mp3');

    fs.writeFileSync(tmpWav, rawWav);
    try {
      await applyVoiceEffects(tmpWav, outWav, outMp3, {
        speed,
        pitchSemitones,
        volume,
        eqPreset: 'broadcast',
      });
    } finally {
      if (fs.existsSync(tmpWav)) fs.unlinkSync(tmpWav);
    }

    const title =
      (body.title ?? '').trim() ||
      `${voice.name} · ${text.slice(0, 38)}${text.length > 38 ? '…' : ''}`;
    const db = loadDb();
    const asset = await registerAssetFromPair({
      id: assetId,
      name: title,
      category: 'tts',
      notes: `${voice.name} (${voice.gender}) · ${lang.label} · ${style.label} · ${speed.toFixed(2)}x · Pitch ${pitchSemitones >= 0 ? '+' : ''}${pitchSemitones} st`,
      bars: db.settings.waveformBars,
    });

    const projectId = `proj_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    asset.projectId = projectId;
    const project: ProjectRecord = {
      id: projectId,
      title,
      type: 'tts',
      sourceFilename: 'Text to Speech',
      hasVideo: false,
      duration: asset.duration,
      channels: asset.channels,
      sampleRate: asset.sampleRate,
      language: lang.label,
      status: 'ready',
      originalAssetId: asset.id,
      extractedAssetId: asset.id,
      fullTranscript: text,
      segments: [
        {
          id: 'seg_1',
          speakerId: 'spk_1',
          speakerLabel: voice.name,
          start: 0,
          end: asset.duration,
          text,
        },
      ],
      speakers: [
        {
          id: 'spk_1',
          number: 1,
          label: voice.name,
          customName: voice.name,
          voiceType: voice.gender === 'Male' ? 'Male voice' : 'Female voice',
          characteristics: `${style.label}, ${lang.accentHint}`,
          segmentCount: 1,
          totalDuration: asset.duration,
          assetId: asset.id,
          color: '#8B5CF6',
        },
      ],
      separatedTracks: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    db.assets.unshift(asset);
    db.projects.unshift(project);
    saveDb(db);

    addHistory({
      title: `Generated speech: ${title}`,
      kind: 'tts',
      status: 'completed',
      detail: `${voice.name} · ${lang.label} · ${asset.duration.toFixed(1)}s`,
      projectId,
      assetId: asset.id,
    });

    res.json({ asset, project, state: getPublicState() });
  } catch (err) {
    const message = formatGeminiError(err);
    addHistory({
      title: 'Text to Speech failed',
      kind: 'tts',
      status: 'failed',
      detail: message,
    });
    res.status(500).json({ error: message });
  }
});

// ---------------------------------------------------------------------------
// 2. Upload Video/Audio + Audio Extraction + Real Transcription & Diarization
// ---------------------------------------------------------------------------
app.post('/api/media/upload', (req, res) => {
  upload.single('file')(req, res, async (uploadErr) => {
    if (uploadErr) {
      res.status(400).json({ error: uploadErr.message || 'File upload failed.' });
      return;
    }
    const file = req.file;
    if (!file) {
      res.status(400).json({ error: 'Please select a video or audio file to upload.' });
      return;
    }

    try {
      const probe = await probeMedia(file.path);
      if (!probe.hasAudio) {
        if (fs.existsSync(file.path)) fs.unlinkSync(file.path);
        res.status(400).json({
          error: 'No audio track was found in this file. Please upload a recording that contains sound.',
        });
        return;
      }

      const projectId = `proj_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const extractedId = `ext_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const outWav = getAssetPath(extractedId, 'wav');
      const outMp3 = getAssetPath(extractedId, 'mp3');

      await extractAudioPair(file.path, outWav, outMp3, 2);

      const db = loadDb();
      const baseTitle = path.basename(file.originalname, path.extname(file.originalname));
      const extractedAsset = await registerAssetFromPair({
        id: extractedId,
        projectId,
        name: `${baseTitle} — Extracted Audio`,
        category: 'extracted',
        notes: `Extracted from ${file.originalname} (${probe.channels >= 2 ? 'Stereo' : 'Mono'}, ${probe.sampleRate} Hz)`,
        bars: db.settings.waveformBars,
      });

      const autoTranscribe =
        req.body?.autoTranscribe !== 'false' && db.settings.autoTranscribeOnUpload;
      const languageHint =
        typeof req.body?.language === 'string' && req.body.language.trim()
          ? req.body.language.trim()
          : undefined;

      const project: ProjectRecord = {
        id: projectId,
        title: baseTitle || 'Untitled Recording',
        type: 'video-transcription',
        sourceFilename: file.originalname,
        hasVideo: probe.hasVideo,
        videoUrl: `/api/uploads/${encodeURIComponent(file.filename)}`,
        duration: extractedAsset.duration,
        channels: extractedAsset.channels,
        sampleRate: extractedAsset.sampleRate,
        language: languageHint || 'Auto-detected',
        status: autoTranscribe ? 'processing' : 'ready',
        originalAssetId: extractedAsset.id,
        extractedAssetId: extractedAsset.id,
        fullTranscript: '',
        segments: [],
        speakers: [],
        separatedTracks: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      db.assets.unshift(extractedAsset);
      db.projects.unshift(project);
      saveDb(db);

      addHistory({
        title: `Uploaded ${file.originalname}`,
        kind: 'upload',
        status: 'completed',
        detail: `${probe.hasVideo ? 'Video' : 'Audio'} · ${extractedAsset.duration.toFixed(1)}s · Extracted WAV & MP3`,
        projectId,
        assetId: extractedAsset.id,
      });

      res.json({ project, asset: extractedAsset, state: getPublicState() });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to extract audio from file.';
      if (file && fs.existsSync(file.path)) {
        try {
          fs.unlinkSync(file.path);
        } catch {
          // ignore
        }
      }
      res.status(500).json({ error: msg });
    }
  });
});

app.post('/api/projects/:id/transcribe', async (req, res) => {
  const db = loadDb();
  const project = db.projects.find((p) => p.id === req.params.id);
  if (!project) {
    res.status(404).json({ error: 'Project not found.' });
    return;
  }
  if (!project.extractedAssetId) {
    res.status(400).json({ error: 'No extracted audio is available for this project.' });
    return;
  }

  try {
    requireApiKey();
    project.status = 'processing';
    project.errorMessage = undefined;
    saveDb(db);

    const sourceWav = getAssetPath(project.extractedAssetId, 'wav');
    const clipPath = path.join(UPLOADS_DIR, `tmp_tx_${project.id}.mp3`);
    try {
      await createTranscriptionClip(sourceWav, clipPath);
      const languageHint =
        typeof req.body?.language === 'string' && req.body.language.trim()
          ? req.body.language.trim()
          : undefined;

      const result = await transcribeAndDiarize({
        mp3ClipPath: clipPath,
        totalDuration: project.duration,
        languageHint,
      });

      project.fullTranscript = result.fullTranscript;
      project.language = result.detectedLanguage;
      project.segments = result.segments;
      project.speakers = result.speakers;

      // Extract real isolated audio clip for every detected speaker
      const freshDb = loadDb();
      const targetProj = freshDb.projects.find((p) => p.id === project.id);
      if (!targetProj) throw new Error('Project was removed during processing.');

      // Remove old speaker assets for this project before saving fresh ones
      const oldSpeakerAssets = freshDb.assets.filter(
        (a) => a.projectId === project.id && a.category === 'speaker'
      );
      for (const old of oldSpeakerAssets) deleteAssetFiles(old.id);
      freshDb.assets = freshDb.assets.filter(
        (a) => !(a.projectId === project.id && a.category === 'speaker')
      );

      for (const speaker of result.speakers) {
        const spSegments = result.segments.filter((s) => s.speakerId === speaker.id);
        const spAssetId = `spk_${project.id.slice(-6)}_${speaker.number}_${Date.now().toString(36).slice(-4)}`;
        const spWav = getAssetPath(spAssetId, 'wav');
        const spMp3 = getAssetPath(spAssetId, 'mp3');
        const extracted = await extractSpeakerSegments(
          sourceWav,
          spSegments,
          project.duration,
          spWav,
          spMp3
        );
        if (extracted.ok) {
          const spAsset = await registerAssetFromPair({
            id: spAssetId,
            projectId: project.id,
            name: `${project.title} — ${speaker.customName}`,
            category: 'speaker',
            notes: `${speaker.voiceType} · ${spSegments.length} segments · ${extracted.duration.toFixed(1)}s`,
            bars: freshDb.settings.waveformBars,
          });
          speaker.assetId = spAsset.id;
          freshDb.assets.unshift(spAsset);
        }
      }

      targetProj.fullTranscript = result.fullTranscript;
      targetProj.language = result.detectedLanguage;
      targetProj.segments = result.segments;
      targetProj.speakers = result.speakers;
      targetProj.status = 'ready';
      targetProj.errorMessage = undefined;
      targetProj.updatedAt = new Date().toISOString();
      saveDb(freshDb);

      addHistory({
        title: `Transcribed ${project.title}`,
        kind: 'transcription',
        status: 'completed',
        detail: `${result.segments.length} segments · ${result.speakers.length} speaker(s) detected`,
        projectId: project.id,
      });

      res.json({ project: targetProj, state: getPublicState() });
    } finally {
      if (fs.existsSync(clipPath)) {
        try {
          fs.unlinkSync(clipPath);
        } catch {
          // ignore
        }
      }
    }
  } catch (err) {
    const message = formatGeminiError(err);
    const freshDb = loadDb();
    const targetProj = freshDb.projects.find((p) => p.id === req.params.id);
    if (targetProj) {
      targetProj.status = 'error';
      targetProj.errorMessage = message;
      saveDb(freshDb);
    }
    addHistory({
      title: `Transcription failed: ${project.title}`,
      kind: 'transcription',
      status: 'failed',
      detail: message,
      projectId: project.id,
    });
    res.status(500).json({ error: message });
  }
});

// ---------------------------------------------------------------------------
// 3. Speaker Management (Rename / Update)
// ---------------------------------------------------------------------------
app.patch('/api/projects/:id/speakers/:speakerId', (req, res) => {
  const db = loadDb();
  const project = db.projects.find((p) => p.id === req.params.id);
  if (!project) {
    res.status(404).json({ error: 'Project not found.' });
    return;
  }
  const speaker = project.speakers.find((s) => s.id === req.params.speakerId);
  if (!speaker) {
    res.status(404).json({ error: 'Speaker not found.' });
    return;
  }
  const customName = typeof req.body?.customName === 'string' ? req.body.customName.trim().slice(0, 48) : '';
  if (!customName) {
    res.status(400).json({ error: 'Please enter a valid speaker name.' });
    return;
  }
  speaker.customName = customName;
  project.segments = project.segments.map((seg) =>
    seg.speakerId === speaker.id ? { ...seg, speakerLabel: customName } : seg
  );
  if (speaker.assetId) {
    const asset = db.assets.find((a) => a.id === speaker.assetId);
    if (asset) asset.name = `${project.title} — ${customName}`;
  }
  project.separatedTracks = project.separatedTracks.map((t) => {
    if (t.kind === `speaker_${speaker.number}`) {
      return { ...t, name: `${customName} voice` };
    }
    return t;
  });
  project.updatedAt = new Date().toISOString();
  saveDb(db);
  res.json({ project, state: getPublicState() });
});

// ---------------------------------------------------------------------------
// 4. Voice Separation (Real ffmpeg stems + speaker segment tracks)
// ---------------------------------------------------------------------------
app.post('/api/projects/:id/separate', async (req, res) => {
  const db = loadDb();
  const project = db.projects.find((p) => p.id === req.params.id);
  if (!project || !project.extractedAssetId) {
    res.status(404).json({ error: 'Project or extracted audio not found.' });
    return;
  }

  try {
    const sourceWav = getAssetPath(project.extractedAssetId, 'wav');
    if (!fs.existsSync(sourceWav)) {
      res.status(404).json({ error: 'Source audio file is missing.' });
      return;
    }

    // Clear previous separated tracks for this project
    const prevAssets = db.assets.filter(
      (a) =>
        a.projectId === project.id &&
        (a.category === 'separated' || a.category === 'cleaned')
    );
    for (const a of prevAssets) deleteAssetFiles(a.id);
    db.assets = db.assets.filter(
      (a) =>
        !(
          a.projectId === project.id &&
          (a.category === 'separated' || a.category === 'cleaned')
        )
    );

    const tracks: SeparatedTrack[] = [];
    const stamp = Date.now().toString(36);
    const hasOverlap = project.segments.some((s) => s.overlap);
    const isMono = project.channels < 2;

    // Speaker 1, Speaker 2, Speaker 3 isolated tracks from real speaker timestamps
    for (let i = 0; i < Math.min(3, project.speakers.length); i++) {
      const sp = project.speakers[i];
      const spSegs = project.segments.filter((s) => s.speakerId === sp.id);
      if (spSegs.length === 0) continue;
      const trackId = `sep_s${sp.number}_${stamp}_${i}`;
      const wavOut = getAssetPath(trackId, 'wav');
      const mp3Out = getAssetPath(trackId, 'mp3');
      const resSeg = await extractSpeakerSegments(
        sourceWav,
        spSegs,
        project.duration,
        wavOut,
        mp3Out
      );
      if (resSeg.ok) {
        const asset = await registerAssetFromPair({
          id: trackId,
          projectId: project.id,
          name: `${project.title} — ${sp.customName} Stem`,
          category: 'separated',
          notes: `${sp.voiceType} isolated turn segments`,
          bars: db.settings.waveformBars,
        });
        db.assets.unshift(asset);
        const kind = (i === 0 ? 'speaker_1' : i === 1 ? 'speaker_2' : 'speaker_3') as SeparatedTrack['kind'];
        tracks.push({
          id: `trk_${trackId}`,
          kind,
          name: `${sp.customName} voice`,
          description: `${sp.voiceType} · ${spSegs.length} segment(s) extracted`,
          methodNote: spSegs.some((s) => s.overlap)
            ? 'Contains overlapping speech segments; simultaneous voices cannot be fully isolated with timestamp filtering.'
            : 'Timestamp-isolated speaker track with bandpass speech cleanup.',
          asset,
          volume: 1,
          muted: false,
        });
      }
    }

    // All speakers together (vocal-focused mix)
    {
      const id = `sep_all_${stamp}`;
      await createAllSpeakersFocusTrack(
        sourceWav,
        project.channels,
        getAssetPath(id, 'wav'),
        getAssetPath(id, 'mp3')
      );
      const asset = await registerAssetFromPair({
        id,
        projectId: project.id,
        name: `${project.title} — All Speakers`,
        category: 'separated',
        notes: 'Vocal-focused mix emphasizing speech frequencies',
        bars: db.settings.waveformBars,
      });
      db.assets.unshift(asset);
      tracks.push({
        id: `trk_${id}`,
        kind: 'all_speakers',
        name: 'All speakers together',
        description: 'Combined speech-bandpass vocal focus track',
        methodNote: isMono
          ? 'Mono spectral speech focus (85Hz–8.5kHz) with light denoising.'
          : 'Center-channel vocal emphasis with stereo side reduction.',
        asset,
        volume: 1,
        muted: false,
      });
    }

    // Background music stem (real stereo vocal cancellation or mono band attenuation)
    {
      const id = `sep_mus_${stamp}`;
      const { stereoCancelled } = await createBackgroundMusicTrack(
        sourceWav,
        project.channels,
        getAssetPath(id, 'wav'),
        getAssetPath(id, 'mp3')
      );
      const asset = await registerAssetFromPair({
        id,
        projectId: project.id,
        name: `${project.title} — Background Music`,
        category: 'separated',
        notes: stereoCancelled
          ? 'Mid-side stereo vocal cancellation'
          : 'Mono vocal-band attenuation estimate',
        bars: db.settings.waveformBars,
      });
      db.assets.unshift(asset);
      tracks.push({
        id: `trk_${id}`,
        kind: 'background_music',
        name: 'Background music',
        description: stereoCancelled
          ? 'Stereo phase-cancelled instrumental/ambient bed'
          : 'Attenuated vocal-band ambient estimate',
        methodNote: stereoCancelled
          ? 'Separated using stereo L−R phase cancellation; center-panned reverb may still remain.'
          : 'This file is mono, so perfect vocal removal is not possible without a dedicated neural stem engine.',
        asset,
        volume: 0.9,
        muted: false,
      });
    }

    // Background noise residual stem
    {
      const id = `sep_noise_${stamp}`;
      await createBackgroundNoiseTrack(
        sourceWav,
        getAssetPath(id, 'wav'),
        getAssetPath(id, 'mp3')
      );
      const asset = await registerAssetFromPair({
        id,
        projectId: project.id,
        name: `${project.title} — Background Noise`,
        category: 'separated',
        notes: 'Ambient room tone & non-vocal residual estimate',
        bars: db.settings.waveformBars,
      });
      db.assets.unshift(asset);
      tracks.push({
        id: `trk_${id}`,
        kind: 'background_noise',
        name: 'Background noise',
        description: 'Residual ambient noise outside primary speech band',
        methodNote: 'Extracted via notch band-rejection around core vocal formants.',
        asset,
        volume: 0.75,
        muted: false,
      });
    }

    // Cleaned speech (broadcast denoise + loudness normalization)
    {
      const id = `sep_clean_${stamp}`;
      await createCleanedSpeechTrack(
        sourceWav,
        getAssetPath(id, 'wav'),
        getAssetPath(id, 'mp3')
      );
      const asset = await registerAssetFromPair({
        id,
        projectId: project.id,
        name: `${project.title} — Cleaned Speech`,
        category: 'cleaned',
        notes: 'FFT noise-reduced, compressed, and loudness-normalized speech',
        bars: db.settings.waveformBars,
      });
      db.assets.unshift(asset);
      tracks.push({
        id: `trk_${id}`,
        kind: 'cleaned_speech',
        name: 'Cleaned speech',
        description: 'Noise-reduced & loudness-normalized dialogue',
        methodNote: 'Processed with FFT spectral denoising, high/low-pass filtering, compression, and EBU R128 loudness normalization.',
        asset,
        volume: 1,
        muted: false,
      });
    }

    const notices: string[] = [];
    if (isMono) {
      notices.push(
        'Your source recording is mono. Music/noise separation uses spectral filtering rather than true stereo phase cancellation.'
      );
    }
    if (hasOverlap) {
      notices.push(
        'Overlapping speech was detected. Where speakers talk at the same time, individual speaker stems may retain partial cross-talk.'
      );
    }
    if (project.speakers.length === 0) {
      notices.push(
        'Run transcription & speaker detection first to generate individual Speaker 1 / 2 / 3 voice stems.'
      );
    }

    project.separatedTracks = tracks;
    project.separationNotice = notices.join(' ');
    project.updatedAt = new Date().toISOString();
    saveDb(db);

    addHistory({
      title: `Separated audio tracks: ${project.title}`,
      kind: 'separation',
      status: 'completed',
      detail: `Created ${tracks.length} playable audio stems`,
      projectId: project.id,
    });

    res.json({ project, tracks, state: getPublicState() });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Audio separation failed.';
    res.status(500).json({ error: msg });
  }
});

// ---------------------------------------------------------------------------
// 5. Voice Changer (DSP Acoustic Transform & AI Re-Synthesis)
// ---------------------------------------------------------------------------
app.post('/api/voice-changer/transform', async (req, res) => {
  try {
    const body = req.body as {
      assetId?: string;
      mode?: 'dsp' | 'resynthesize';
      pitchSemitones?: number;
      speed?: number;
      eqPreset?: EqPreset;
      targetVoiceId?: string;
      language?: string;
      styleId?: string;
      permissionConfirmed?: boolean;
      label?: string;
      overrideText?: string;
    };

    if (!body.permissionConfirmed) {
      res.status(400).json({
        error: 'Please confirm that you have permission to transform this voice before continuing.',
      });
      return;
    }

    const db = loadDb();
    const sourceAsset = db.assets.find((a) => a.id === body.assetId);
    if (!sourceAsset) {
      res.status(404).json({ error: 'Selected audio recording was not found.' });
      return;
    }

    const sourceWav = getAssetPath(sourceAsset.id, 'wav');
    if (!fs.existsSync(sourceWav)) {
      res.status(404).json({ error: 'Source WAV audio file is missing on disk.' });
      return;
    }

    const pitchSemitones = Math.max(-12, Math.min(12, Number(body.pitchSemitones) || 0));
    const speed = Math.max(0.5, Math.min(2.0, Number(body.speed) || 1.0));
    const eqPreset: EqPreset = body.eqPreset || 'neutral';
    const newId = `vc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const outWav = getAssetPath(newId, 'wav');
    const outMp3 = getAssetPath(newId, 'mp3');

    let noteDetail = '';

    if (body.mode === 'resynthesize') {
      requireApiKey();
      const targetVoice =
        VOICE_OPTIONS.find((v) => v.id === body.targetVoiceId) ?? VOICE_OPTIONS[0];
      const lang =
        LANGUAGE_OPTIONS.find((l) => l.code === body.language) ?? LANGUAGE_OPTIONS[0];
      const style =
        SPEAKING_STYLES.find((s) => s.id === body.styleId) ?? SPEAKING_STYLES[0];

      // Determine exact spoken words from override text or associated project/speaker transcript
      let spokenText = (body.overrideText ?? '').trim();
      if (!spokenText && sourceAsset.projectId) {
        const proj = db.projects.find((p) => p.id === sourceAsset.projectId);
        if (proj) {
          const sp = proj.speakers.find((s) => s.assetId === sourceAsset.id);
          if (sp) {
            spokenText = proj.segments
              .filter((s) => s.speakerId === sp.id)
              .map((s) => s.text)
              .join(' ')
              .trim();
          } else {
            spokenText = proj.fullTranscript.trim();
          }
        }
      }

      if (!spokenText) {
        res.status(400).json({
          error:
            'No transcript words were found for AI voice re-synthesis. Run transcription first, enter the spoken text, or switch to Acoustic Timing-Preserving mode.',
        });
        return;
      }

      const rawWav = await generateSpeechWav({
        text: spokenText.slice(0, 4500),
        voice: targetVoice.geminiVoice,
        language: lang.code,
        stylePrompt: `${style.prompt}. Speak in ${lang.label} (${lang.accentHint}). Preserve exact words naturally.`,
        model: 'gemini-3.8-flash-tts',
      });
      const tmpWav = getAssetPath(`${newId}_raw`, 'wav');
      fs.writeFileSync(tmpWav, rawWav);
      try {
        await applyVoiceEffects(tmpWav, outWav, outMp3, {
          speed,
          pitchSemitones,
          eqPreset,
        });
      } finally {
        if (fs.existsSync(tmpWav)) fs.unlinkSync(tmpWav);
      }
      noteDetail = `AI Re-synthesis -> ${targetVoice.name} (${targetVoice.gender}) · ${lang.label} · ${style.label}`;
    } else {
      // Pure DSP acoustic transformation preserving original words & exact timing
      await applyVoiceEffects(sourceWav, outWav, outMp3, {
        speed,
        pitchSemitones,
        eqPreset,
        denoise: true,
      });
      noteDetail = `Acoustic Transform · Pitch ${pitchSemitones >= 0 ? '+' : ''}${pitchSemitones} st · Speed ${speed.toFixed(2)}x · Preset: ${eqPreset}`;
    }

    const label = (body.label ?? '').trim() || `${sourceAsset.name} — Transformed`;
    const freshDb = loadDb();
    const asset = await registerAssetFromPair({
      id: newId,
      projectId: sourceAsset.projectId,
      name: label,
      category: 'voice-changed',
      notes: noteDetail,
      bars: freshDb.settings.waveformBars,
    });
    freshDb.assets.unshift(asset);
    saveDb(freshDb);

    addHistory({
      title: `Voice changed: ${label}`,
      kind: 'voice-change',
      status: 'completed',
      detail: noteDetail,
      projectId: sourceAsset.projectId,
      assetId: asset.id,
    });

    res.json({ asset, state: getPublicState() });
  } catch (err) {
    const msg = formatGeminiError(err);
    addHistory({
      title: 'Voice transformation failed',
      kind: 'voice-change',
      status: 'failed',
      detail: msg,
    });
    res.status(500).json({ error: msg });
  }
});

// ---------------------------------------------------------------------------
// 6. Transcript Exports (TXT, SRT, DOCX)
// ---------------------------------------------------------------------------
app.get('/api/projects/:id/export/:format', async (req, res) => {
  const db = loadDb();
  const project = db.projects.find((p) => p.id === req.params.id);
  if (!project) {
    res.status(404).json({ error: 'Project not found.' });
    return;
  }
  const fmt = req.params.format.toLowerCase();
  const safeBase = sanitizeFilename(project.title);

  try {
    if (fmt === 'txt') {
      const text = buildTxtTranscript(project);
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${safeBase}-transcript.txt"`);
      res.send(text);
    } else if (fmt === 'srt') {
      const srt = buildSrtTranscript(project);
      res.setHeader('Content-Type', 'application/x-subrip; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${safeBase}.srt"`);
      res.send(srt);
    } else if (fmt === 'docx') {
      const buf = await buildDocxTranscript(project);
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      );
      res.setHeader('Content-Disposition', `attachment; filename="${safeBase}-transcript.docx"`);
      res.send(buf);
    } else {
      res.status(400).json({ error: 'Supported transcript formats are TXT, SRT, and DOCX.' });
      return;
    }

    db.downloadCount += 1;
    saveDb(db);
    addHistory({
      title: `Exported transcript (${fmt.toUpperCase()})`,
      kind: 'download',
      status: 'completed',
      detail: project.title,
      projectId: project.id,
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Export failed.' });
  }
});

// ---------------------------------------------------------------------------
// 7. Project & Asset CRUD
// ---------------------------------------------------------------------------
app.patch('/api/projects/:id', (req, res) => {
  const db = loadDb();
  const project = db.projects.find((p) => p.id === req.params.id);
  if (!project) {
    res.status(404).json({ error: 'Project not found.' });
    return;
  }
  if (typeof req.body?.title === 'string' && req.body.title.trim()) {
    project.title = req.body.title.trim().slice(0, 120);
  }
  project.updatedAt = new Date().toISOString();
  saveDb(db);
  res.json({ project, state: getPublicState() });
});

app.delete('/api/projects/:id', (req, res) => {
  deleteProjectFiles(req.params.id);
  res.json({ ok: true, state: getPublicState() });
});

app.delete('/api/assets/:id', (req, res) => {
  const db = loadDb();
  const exists = db.assets.some((a) => a.id === req.params.id);
  if (!exists) {
    res.status(404).json({ error: 'Recording not found.' });
    return;
  }
  deleteAssetFiles(req.params.id);
  db.assets = db.assets.filter((a) => a.id !== req.params.id);
  saveDb(db);
  res.json({ ok: true, state: getPublicState() });
});

// ---------------------------------------------------------------------------
// Vite Dev Middleware / Production Static Serve
// ---------------------------------------------------------------------------
async function start() {
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VoiceCraft server running on http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start VoiceCraft server:', err);
  process.exit(1);
});
