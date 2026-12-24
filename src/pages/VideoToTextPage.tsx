import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  FileText,
  Layers,
  Loader2,
  RefreshCw,
  UploadCloud,
  Users,
  Video,
} from 'lucide-react';
import {
  LANGUAGE_OPTIONS,
  formatBytes,
  formatTime,
  type AppPage,
  type ProjectRecord,
  type StudioState,
} from '../types.ts';
import { transcribeProject, uploadMediaFile } from '../api.ts';
import { AudioPlayer } from '../components/AudioPlayer.tsx';
import { Waveform } from '../components/Waveform.tsx';

interface VideoToTextPageProps {
  state: StudioState;
  activeProjectId: string | null;
  onSelectProject: (id: string) => void;
  onStateChange: (state: StudioState) => void;
  onUploadProgress: (pct: number | null) => void;
  onProcessingLabel: (label: string | null) => void;
  onNavigate: (page: AppPage) => void;
  onToast: (type: 'success' | 'error' | 'info', title: string, message?: string) => void;
}

export const VideoToTextPage: React.FC<VideoToTextPageProps> = ({
  state,
  activeProjectId,
  onSelectProject,
  onStateChange,
  onUploadProgress,
  onProcessingLabel,
  onNavigate,
  onToast,
}) => {
  const mediaProjects = useMemo(
    () => state.projects.filter((p) => p.type === 'video-transcription'),
    [state.projects]
  );

  const project: ProjectRecord | null = useMemo(() => {
    if (activeProjectId) {
      const match = mediaProjects.find((p) => p.id === activeProjectId);
      if (match) return match;
    }
    return mediaProjects[0] ?? null;
  }, [mediaProjects, activeProjectId]);

  const extractedAsset = useMemo(
    () =>
      project?.extractedAssetId
        ? state.assets.find((a) => a.id === project.extractedAssetId) ?? null
        : null,
    [project, state.assets]
  );

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mediaElRef = useRef<HTMLVideoElement & HTMLAudioElement>(null);
  const activeSegRef = useRef<HTMLButtonElement | null>(null);

  const [dragActive, setDragActive] = useState(false);
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [languageHint, setLanguageHint] = useState('');
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  useEffect(() => {
    setCurrentTime(0);
    setDuration(project?.duration || 0);
  }, [project?.id, project?.duration]);

  const activeSegmentId = useMemo(() => {
    if (!project || project.segments.length === 0) return null;
    const hit = project.segments.find((s) => currentTime >= s.start && currentTime <= s.end + 0.15);
    return hit?.id ?? null;
  }, [project, currentTime]);

  useEffect(() => {
    if (activeSegRef.current) {
      activeSegRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [activeSegmentId]);

  const speakerMap = useMemo(() => {
    const map = new Map<string, { name: string; color: string }>();
    project?.speakers.forEach((s) => map.set(s.id, { name: s.customName || s.label, color: s.color }));
    return map;
  }, [project?.speakers]);

  const handleRunTranscribe = async (projId: string, langHint?: string) => {
    setIsTranscribing(true);
    onProcessingLabel('Transcribing speech & detecting speakers…');
    try {
      const res = await transcribeProject(projId, langHint || undefined);
      onStateChange(res.state);
      onToast(
        'success',
        'Transcript ready',
        `Detected ${res.project.speakers.length} speaker(s) across ${res.project.segments.length} timestamped segments.`
      );
    } catch (err) {
      onToast(
        'error',
        'Transcription failed',
        err instanceof Error ? err.message : 'Unable to transcribe this recording.'
      );
    } finally {
      setIsTranscribing(false);
      onProcessingLabel(null);
    }
  };

  const handleFile = async (file: File) => {
    setUploadPct(0);
    onUploadProgress(0);
    try {
      const res = await uploadMediaFile(
        file,
        {
          autoTranscribe: state.settings.autoTranscribeOnUpload,
          language: languageHint || undefined,
        },
        (pct) => {
          setUploadPct(pct);
          onUploadProgress(pct);
        }
      );
      setUploadPct(null);
      onUploadProgress(null);
      onStateChange(res.state);
      onSelectProject(res.project.id);
      onToast(
        'success',
        'Audio extracted',
        `${file.name} uploaded and converted to WAV & MP3.`
      );
      if (state.settings.autoTranscribeOnUpload) {
        await handleRunTranscribe(res.project.id, languageHint);
      }
    } catch (err) {
      setUploadPct(null);
      onUploadProgress(null);
      onToast(
        'error',
        'Upload failed',
        err instanceof Error ? err.message : 'Could not process the selected file.'
      );
    }
  };

  const seekTo = (sec: number) => {
    const el = mediaElRef.current;
    if (!el) return;
    el.currentTime = Math.max(0, Math.min(duration || project?.duration || 0, sec));
    setCurrentTime(sec);
    void el.play().catch(() => {});
  };

  const progress = duration > 0 ? currentTime / duration : 0;

  return (
    <div className="space-y-6 animate-vc-in">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold text-white tracking-tight">
            Video to Text &amp; Voice
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Upload MP4, MOV, screen recordings, MP3, or WAV files to extract audio and generate synchronized transcripts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {mediaProjects.length > 0 && (
            <select
              value={project?.id || ''}
              onChange={(e) => onSelectProject(e.target.value)}
              aria-label="Select uploaded project"
              className="px-3 py-2 rounded-lg bg-[#0B1020] border border-slate-800 text-xs sm:text-sm text-slate-100 max-w-[240px] focus:border-violet-500 focus:outline-none"
            >
              {mediaProjects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0"
          >
            <UploadCloud className="w-4 h-4" />
            Upload File
          </button>
        </div>
      </div>

      {/* Hidden File Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="video/mp4,video/quicktime,video/webm,video/x-matroska,audio/mpeg,audio/wav,audio/x-wav,audio/mp4,audio/ogg,audio/flac,.mp4,.mov,.webm,.mkv,.m4v,.mp3,.wav,.m4a,.ogg,.flac"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleFile(f);
          e.target.value = '';
        }}
      />

      {/* Upload Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragActive(false);
          const f = e.dataTransfer.files?.[0];
          if (f) void handleFile(f);
        }}
        className={`rounded-xl border border-dashed transition-colors p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
          dragActive
            ? 'border-violet-400 bg-violet-500/10'
            : 'border-slate-700/80 bg-[#0B1020]/80'
        }`}
      >
        <div className="flex items-start gap-4">
          <div className="w-11 h-11 rounded-xl bg-[#172038] text-violet-300 flex items-center justify-center shrink-0">
            <Video className="w-5 h-5" />
          </div>
          <div>
            <p className="text-sm font-semibold text-white">
              Drop video or audio here, or click Upload File
            </p>
            <p className="text-xs text-slate-400 mt-1">
              Supports MP4, MOV, WebM screen recordings, MKV, MP3, WAV, M4A, OGG, and FLAC up to 150 MB.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <select
            value={languageHint}
            onChange={(e) => setLanguageHint(e.target.value)}
            aria-label="Language hint"
            className="px-3 py-2 rounded-lg bg-[#07090F] border border-slate-800 text-xs text-slate-200 focus:border-violet-500 focus:outline-none"
          >
            <option value="">Auto-detect language</option>
            {LANGUAGE_OPTIONS.map((l) => (
              <option key={l.code} value={l.label}>
                {l.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Live Upload / Transcribe Progress */}
      {(uploadPct !== null || isTranscribing) && (
        <div className="studio-surface rounded-xl p-4 space-y-2.5 border-violet-500/40">
          {uploadPct !== null && (
            <>
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-200 font-medium">Uploading and extracting audio track…</span>
                <span className="font-mono tabular-nums text-violet-300">{uploadPct}%</span>
              </div>
              <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                <div
                  style={{ width: `${uploadPct}%` }}
                  className="h-full bg-[#7C3AED] transition-all duration-150"
                />
              </div>
            </>
          )}
          {isTranscribing && (
            <div className="flex items-center gap-2.5 text-sm text-blue-300">
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              <span>Transcribing spoken words, timestamps, and speaker turns…</span>
            </div>
          )}
        </div>
      )}

      {/* Synchronized Video & Transcript Workspace */}
      {project ? (
        <div className="space-y-6">
          <div className="grid lg:grid-cols-12 gap-6 items-start">
            {/* Left: Video / Audio Player + Waveform + Extracted Audio */}
            <div className="lg:col-span-6 space-y-4">
              <div className="studio-surface rounded-xl overflow-hidden">
                {project.hasVideo && project.videoUrl ? (
                  <video
                    ref={mediaElRef}
                    src={project.videoUrl}
                    controls
                    playsInline
                    onLoadedMetadata={(e) => {
                      const d = e.currentTarget.duration;
                      if (Number.isFinite(d) && d > 0) setDuration(d);
                    }}
                    onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                    className="w-full max-h-[380px] bg-black object-contain"
                  />
                ) : (
                  <div className="p-6 bg-[#07090F]">
                    <p className="text-xs text-slate-400 mb-3">Audio Recording Player</p>
                    <audio
                      ref={mediaElRef}
                      src={extractedAsset?.urlMp3 || project.videoUrl}
                      controls
                      onLoadedMetadata={(e) => {
                        const d = e.currentTarget.duration;
                        if (Number.isFinite(d) && d > 0) setDuration(d);
                      }}
                      onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                      className="w-full"
                    />
                  </div>
                )}

                <div className="p-4 border-t border-slate-800/80 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                    <span className="font-medium text-slate-200 truncate">{project.sourceFilename}</span>
                    <span className="font-mono tabular-nums whitespace-nowrap shrink-0">
                      {formatTime(currentTime)} / {formatTime(duration || project.duration)}
                    </span>
                  </div>
                  {extractedAsset && (
                    <Waveform
                      peaks={extractedAsset.waveform}
                      progress={progress}
                      height={44}
                      accentColor="#8B5CF6"
                      onSeek={(ratio) => seekTo(ratio * (duration || project.duration || 0))}
                    />
                  )}
                </div>
              </div>

              {/* Action Strip */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isTranscribing}
                  onClick={() => void handleRunTranscribe(project.id, languageHint)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white transition-colors whitespace-nowrap"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isTranscribing ? 'animate-spin' : ''}`} />
                  {project.segments.length > 0 ? 'Re-Transcribe' : 'Transcribe & Detect Speakers'}
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('speakers')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors whitespace-nowrap"
                >
                  <Users className="w-3.5 h-3.5" />
                  Speakers ({project.speakers.length})
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('separation')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors whitespace-nowrap"
                >
                  <Layers className="w-3.5 h-3.5" />
                  Separate Tracks
                </button>
              </div>

              {/* Extracted Audio Download Card */}
              {extractedAsset && (
                <div className="space-y-2">
                  <h2 className="text-xs font-semibold text-slate-300">Extracted Original Audio</h2>
                  <AudioPlayer
                    asset={extractedAsset}
                    title={extractedAsset.name}
                    subtitle={`${formatBytes(extractedAsset.sizeMp3)} MP3 · ${formatBytes(extractedAsset.sizeWav)} WAV`}
                    accentColor="#3B82F6"
                    compact
                  />
                </div>
              )}
            </div>

            {/* Right: Synchronized Transcript + Exports */}
            <div className="lg:col-span-6 studio-surface rounded-xl flex flex-col overflow-hidden max-h-[680px]">
              <div className="px-5 py-4 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-white">Transcript</h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {project.language} · {project.segments.length} segments · Click any line to jump
                  </p>
                </div>

                {project.segments.length > 0 && (
                  <div className="flex items-center gap-1.5">
                    {(['txt', 'docx', 'srt'] as const).map((fmt) => (
                      <a
                        key={fmt}
                        href={`/api/projects/${encodeURIComponent(project.id)}/export/${fmt}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-700/70 rounded-md transition-colors whitespace-nowrap"
                      >
                        <Download className="w-3 h-3" />
                        {fmt.toUpperCase()}
                      </a>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-2">
                {project.errorMessage && (
                  <div className="p-3.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200">
                    {project.errorMessage}
                  </div>
                )}

                {project.segments.length === 0 ? (
                  <div className="py-14 text-center px-4">
                    <FileText className="w-8 h-8 text-slate-600 mx-auto mb-2" />
                    <p className="text-sm font-medium text-slate-200">
                      {isTranscribing
                        ? 'Generating accurate transcript…'
                        : 'No transcript generated yet'}
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      Click Transcribe &amp; Detect Speakers to convert spoken words into timestamped text.
                    </p>
                  </div>
                ) : (
                  project.segments.map((seg) => {
                    const isActive = seg.id === activeSegmentId;
                    const sp = speakerMap.get(seg.speakerId);
                    return (
                      <button
                        key={seg.id}
                        ref={isActive ? activeSegRef : undefined}
                        type="button"
                        onClick={() => seekTo(seg.start)}
                        className={`w-full text-left p-3.5 rounded-lg border transition-colors ${
                          isActive
                            ? 'bg-[#1A1634] border-violet-500/60'
                            : 'bg-[#0B1020]/60 border-transparent hover:bg-slate-800/40 hover:border-slate-800'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                          <span
                            className="text-xs font-semibold"
                            style={{ color: sp?.color || '#A78BFA' }}
                          >
                            {sp?.name || seg.speakerLabel}
                            {seg.overlap ? ' · Overlapping speech' : ''}
                          </span>
                          <span className="font-mono text-[11px] tabular-nums text-slate-400">
                            {formatTime(seg.start)} – {formatTime(seg.end)}
                          </span>
                        </div>
                        <p className="text-sm text-slate-100 leading-relaxed">{seg.text}</p>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          {/* Quick Individual Speaker Recordings Strip */}
          {project.speakers.some((s) => s.assetId) && (
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-base font-semibold text-white">Individual Speaker Recordings</h2>
                <button
                  type="button"
                  onClick={() => onNavigate('speakers')}
                  className="text-xs font-medium text-violet-400 hover:text-violet-300"
                >
                  Manage Speakers
                </button>
              </div>
              <div className="grid md:grid-cols-2 gap-4">
                {project.speakers.map((sp) => {
                  const spAsset = sp.assetId ? state.assets.find((a) => a.id === sp.assetId) : null;
                  if (!spAsset) return null;
                  return (
                    <AudioPlayer
                      key={sp.id}
                      asset={spAsset}
                      title={`${sp.customName || sp.label} — ${sp.voiceType}`}
                      subtitle={`${sp.segmentCount} segments · ${sp.characteristics}`}
                      accentColor={sp.color}
                      compact
                    />
                  );
                })}
              </div>
            </section>
          )}
        </div>
      ) : (
        <div className="studio-surface rounded-xl py-16 px-6 text-center">
          <Video className="w-10 h-10 text-slate-600 mx-auto mb-3" />
          <p className="text-base font-medium text-slate-200">No video or audio uploaded yet</p>
          <p className="text-sm text-slate-400 mt-1 max-w-md mx-auto">
            Upload any MP4, MOV, screen recording, MP3, or WAV file above to inspect its waveform,
            extract audio, transcribe every spoken word, and detect speakers.
          </p>
        </div>
      )}
    </div>
  );
};
