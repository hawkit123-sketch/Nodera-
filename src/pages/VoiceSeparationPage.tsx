import React, { useMemo, useState } from 'react';
import { AlertTriangle, Layers, Loader2, Video } from 'lucide-react';
import type { AppPage, ProjectRecord, StudioState } from '../types.ts';
import { separateProjectTracks } from '../api.ts';
import { AudioPlayer } from '../components/AudioPlayer.tsx';

interface VoiceSeparationPageProps {
  state: StudioState;
  activeProjectId: string | null;
  onSelectProject: (id: string) => void;
  onStateChange: (state: StudioState) => void;
  onProcessingLabel: (label: string | null) => void;
  onNavigate: (page: AppPage) => void;
  onToast: (type: 'success' | 'error' | 'info', title: string, message?: string) => void;
}

const TRACK_COLORS: Record<string, string> = {
  speaker_1: '#8B5CF6',
  speaker_2: '#3B82F6',
  speaker_3: '#14B8A6',
  all_speakers: '#6366F1',
  background_music: '#EC4899',
  background_noise: '#F59E0B',
  cleaned_speech: '#10B981',
};

export const VoiceSeparationPage: React.FC<VoiceSeparationPageProps> = ({
  state,
  activeProjectId,
  onSelectProject,
  onStateChange,
  onProcessingLabel,
  onNavigate,
  onToast,
}) => {
  const mediaProjects = useMemo(
    () => state.projects.filter((p) => p.type === 'video-transcription' && p.extractedAssetId),
    [state.projects]
  );

  const project: ProjectRecord | null = useMemo(() => {
    if (activeProjectId) {
      const m = mediaProjects.find((p) => p.id === activeProjectId);
      if (m) return m;
    }
    return mediaProjects[0] ?? null;
  }, [mediaProjects, activeProjectId]);

  const [isSeparating, setIsSeparating] = useState(false);
  const [mutedMap, setMutedMap] = useState<Record<string, boolean>>({});
  const [soloTrackId, setSoloTrackId] = useState<string | null>(null);

  const handleSeparate = async () => {
    if (!project) return;
    setIsSeparating(true);
    onProcessingLabel('Separating speaker stems, music, noise, and cleaned speech…');
    try {
      const res = await separateProjectTracks(project.id);
      onStateChange(res.state);
      setSoloTrackId(null);
      setMutedMap({});
      onToast(
        'success',
        'Audio tracks separated',
        `Generated ${res.project.separatedTracks.length} playable stems ready to mix and download.`
      );
    } catch (err) {
      onToast(
        'error',
        'Separation failed',
        err instanceof Error ? err.message : 'Unable to separate this recording.'
      );
    } finally {
      setIsSeparating(false);
      onProcessingLabel(null);
    }
  };

  return (
    <div className="space-y-6 animate-vc-in">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold text-white tracking-tight">
            Voice Separation
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Split audio into speaker stems, combined dialogue, background music, ambient noise, and cleaned speech.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {mediaProjects.length > 0 && (
            <select
              value={project?.id || ''}
              onChange={(e) => {
                onSelectProject(e.target.value);
                setSoloTrackId(null);
                setMutedMap({});
              }}
              aria-label="Choose audio project"
              className="px-3 py-2 rounded-lg bg-[#0B1020] border border-slate-800 text-xs sm:text-sm text-slate-100 max-w-[260px] focus:border-violet-500 focus:outline-none"
            >
              {mediaProjects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
          )}
          {project && (
            <button
              type="button"
              disabled={isSeparating}
              onClick={() => void handleSeparate()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white text-sm font-medium transition-colors whitespace-nowrap"
            >
              {isSeparating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Separating…
                </>
              ) : (
                <>
                  <Layers className="w-4 h-4" />
                  {project.separatedTracks.length > 0 ? 'Re-Run Separation' : 'Separate Audio Tracks'}
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Planned Track List Overview */}
      {!project ? (
        <div className="studio-surface rounded-xl py-16 px-6 text-center">
          <Video className="w-10 h-10 text-slate-600 mx-auto mb-3" />
          <p className="text-base font-medium text-slate-200">No uploaded media ready to separate</p>
          <p className="text-sm text-slate-400 mt-1 max-w-md mx-auto">
            Upload a video or audio recording in Video to Text first, then return here to generate separated stems.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('video-to-text')}
            className="mt-5 px-4 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-sm font-medium transition-colors"
          >
            Upload Media
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Honest Technical Capability Notice */}
          <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 px-4 py-3.5 flex items-start gap-3">
            <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
            <div className="text-xs text-slate-300 leading-relaxed space-y-1">
              <p>
                Track separation runs real server-side audio DSP (timestamp speaker slicing, stereo mid-side vocal cancellation, notch noise isolation, and FFT denoising).
                {project.channels < 2
                  ? ' Because this recording is mono, music removal uses frequency attenuation and cannot isolate center-panned instruments with complete precision.'
                  : ' Stereo recordings support phase-cancelled music extraction, though reverb or simultaneous overlapping voices may leave light bleed.'}
              </p>
              {project.separationNotice && (
                <p className="text-amber-200/90">{project.separationNotice}</p>
              )}
            </div>
          </div>

          {project.separatedTracks.length === 0 ? (
            <div className="studio-surface rounded-xl p-8 space-y-5">
              <div>
                <h2 className="text-base font-semibold text-white">Ready to create separated stems</h2>
                <p className="text-sm text-slate-400 mt-1">
                  Source: {project.sourceFilename} ({project.channels >= 2 ? 'Stereo' : 'Mono'} · {(project.sampleRate / 1000).toFixed(1)} kHz)
                </p>
              </div>
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs text-slate-300">
                {[
                  '1. Speaker 1 voice',
                  '2. Speaker 2 voice',
                  '3. Speaker 3 voice',
                  '4. All speakers together',
                  '5. Background music',
                  '6. Background noise',
                  '7. Cleaned speech',
                ].map((label) => (
                  <div
                    key={label}
                    className="p-3 rounded-lg bg-[#07090F] border border-slate-800/80"
                  >
                    {label}
                  </div>
                ))}
              </div>
              <button
                type="button"
                disabled={isSeparating}
                onClick={() => void handleSeparate()}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white text-sm font-medium transition-colors"
              >
                {isSeparating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Processing Stems…
                  </>
                ) : (
                  <>
                    <Layers className="w-4 h-4" />
                    Generate All Available Tracks
                  </>
                )}
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {project.separatedTracks.map((track) => {
                const isSolo = soloTrackId === track.id;
                const isMuted = soloTrackId ? !isSolo : Boolean(mutedMap[track.id]);
                const accent = TRACK_COLORS[track.kind] || '#8B5CF6';

                return (
                  <div key={track.id} className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className="text-sm font-semibold"
                            style={{ color: accent }}
                          >
                            {track.name}
                          </span>
                          <span className="text-xs text-slate-500">·</span>
                          <span className="text-xs text-slate-400 truncate">
                            {track.description}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5">{track.methodNote}</p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setSoloTrackId((prev) => (prev === track.id ? null : track.id))
                          }
                          className={`px-2.5 py-1 text-[11px] font-medium rounded border transition-colors ${
                            isSolo
                              ? 'bg-amber-500/20 border-amber-400/60 text-amber-200'
                              : 'bg-[#0B1020] border-slate-800 text-slate-400 hover:text-white'
                          }`}
                        >
                          Solo
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSoloTrackId(null);
                            setMutedMap((prev) => ({ ...prev, [track.id]: !prev[track.id] }));
                          }}
                          className={`px-2.5 py-1 text-[11px] font-medium rounded border transition-colors ${
                            isMuted
                              ? 'bg-rose-500/20 border-rose-400/60 text-rose-200'
                              : 'bg-[#0B1020] border-slate-800 text-slate-400 hover:text-white'
                          }`}
                        >
                          {isMuted ? 'Muted' : 'Mute'}
                        </button>
                      </div>
                    </div>

                    <AudioPlayer
                      asset={track.asset}
                      accentColor={accent}
                      defaultVolume={track.volume}
                      externalMuted={isMuted}
                      compact
                      waveHeight={40}
                    />
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
