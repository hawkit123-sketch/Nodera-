import React, { useMemo, useState } from 'react';
import { Check, Edit3, SlidersHorizontal, Users, Video, X } from 'lucide-react';
import {
  formatTime,
  type AppPage,
  type ProjectRecord,
  type StudioState,
} from '../types.ts';
import { renameSpeaker } from '../api.ts';
import { AudioPlayer } from '../components/AudioPlayer.tsx';

interface SpeakersPageProps {
  state: StudioState;
  activeProjectId: string | null;
  onSelectProject: (id: string) => void;
  onStateChange: (state: StudioState) => void;
  onSendToVoiceChanger: (assetId: string) => void;
  onNavigate: (page: AppPage) => void;
  onToast: (type: 'success' | 'error' | 'info', title: string, message?: string) => void;
}

export const SpeakersPage: React.FC<SpeakersPageProps> = ({
  state,
  activeProjectId,
  onSelectProject,
  onStateChange,
  onSendToVoiceChanger,
  onNavigate,
  onToast,
}) => {
  const mediaProjects = useMemo(
    () => state.projects.filter((p) => p.type === 'video-transcription'),
    [state.projects]
  );

  const project: ProjectRecord | null = useMemo(() => {
    if (activeProjectId) {
      const m = mediaProjects.find((p) => p.id === activeProjectId);
      if (m) return m;
    }
    return mediaProjects[0] ?? null;
  }, [mediaProjects, activeProjectId]);

  const [selectedSpeakerId, setSelectedSpeakerId] = useState<string>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');

  const visibleSpeakers = useMemo(() => {
    if (!project) return [];
    if (selectedSpeakerId === 'all') return project.speakers;
    return project.speakers.filter((s) => s.id === selectedSpeakerId);
  }, [project, selectedSpeakerId]);

  const saveRename = async (speakerId: string) => {
    if (!project || !draftName.trim()) {
      setEditingId(null);
      return;
    }
    try {
      const res = await renameSpeaker(project.id, speakerId, draftName.trim());
      onStateChange(res.state);
      onToast('success', 'Speaker renamed', `Updated label to "${draftName.trim()}".`);
    } catch (err) {
      onToast(
        'error',
        'Rename failed',
        err instanceof Error ? err.message : 'Unable to rename speaker.'
      );
    } finally {
      setEditingId(null);
    }
  };

  return (
    <div className="space-y-6 animate-vc-in">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold text-white tracking-tight">
            Speaker Detection
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Inspect every detected speaker, rename labels, listen to isolated speech clips, and download individual speaker recordings.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {mediaProjects.length > 0 && (
            <select
              value={project?.id || ''}
              onChange={(e) => {
                onSelectProject(e.target.value);
                setSelectedSpeakerId('all');
              }}
              aria-label="Choose project"
              className="px-3 py-2 rounded-lg bg-[#0B1020] border border-slate-800 text-xs sm:text-sm text-slate-100 max-w-[260px] focus:border-violet-500 focus:outline-none"
            >
              {mediaProjects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title} ({p.speakers.length} speaker{p.speakers.length === 1 ? '' : 's'})
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={() => onNavigate('video-to-text')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700/70 text-sm font-medium transition-colors whitespace-nowrap"
          >
            <Video className="w-4 h-4" />
            Upload New Recording
          </button>
        </div>
      </div>

      {/* Privacy & Detection Guarantee */}
      <div className="rounded-xl border border-slate-800/80 bg-[#0B1020] px-4 py-3 text-xs text-slate-400">
        Speakers are grouped anonymously by voice number and general acoustic characteristics (such as Male voice, Female voice, pitch, and pace). VoiceCraft never attempts to identify real-world personal identities.
      </div>

      {!project ? (
        <div className="studio-surface rounded-xl py-16 px-6 text-center">
          <Users className="w-10 h-10 text-slate-600 mx-auto mb-3" />
          <p className="text-base font-medium text-slate-200">No multi-speaker recordings yet</p>
          <p className="text-sm text-slate-400 mt-1 max-w-md mx-auto">
            Upload a video or audio recording in Video to Text to automatically detect and extract every speaker.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('video-to-text')}
            className="mt-5 px-4 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-sm font-medium transition-colors"
          >
            Go to Video to Text
          </button>
        </div>
      ) : project.speakers.length === 0 ? (
        <div className="studio-surface rounded-xl py-14 px-6 text-center">
          <Users className="w-9 h-9 text-slate-600 mx-auto mb-2" />
          <p className="text-base font-medium text-slate-200">Speakers not detected for this file yet</p>
          <p className="text-sm text-slate-400 mt-1">
            Open this project in Video to Text and click Transcribe &amp; Detect Speakers.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('video-to-text')}
            className="mt-4 px-4 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-sm font-medium transition-colors"
          >
            Run Speaker Detection
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Interactive Speaker Filter Tabs */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedSpeakerId('all')}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                selectedSpeakerId === 'all'
                  ? 'bg-[#1A1634] border-violet-500/70 text-white'
                  : 'bg-[#0B1020] border-slate-800 text-slate-300 hover:text-white'
              }`}
            >
              All Speakers ({project.speakers.length})
            </button>
            {project.speakers.map((sp) => (
              <button
                key={sp.id}
                type="button"
                onClick={() => setSelectedSpeakerId(sp.id)}
                className={`px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                  selectedSpeakerId === sp.id
                    ? 'bg-[#172038] border-blue-500/70 text-white'
                    : 'bg-[#0B1020] border-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                <span style={{ color: sp.color }} className="mr-1.5">
                  #{sp.number}
                </span>
                {sp.customName || sp.label}
              </button>
            ))}
          </div>

          {/* Individual Speaker Sections */}
          <div className="space-y-5">
            {visibleSpeakers.map((sp) => {
              const spSegments = project.segments.filter((s) => s.speakerId === sp.id);
              const spAsset = sp.assetId
                ? state.assets.find((a) => a.id === sp.assetId) ?? null
                : null;
              const isEditing = editingId === sp.id;

              return (
                <section
                  key={sp.id}
                  className="studio-surface rounded-xl p-5 sm:p-6 space-y-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span
                          className="text-xs font-mono font-semibold"
                          style={{ color: sp.color }}
                        >
                          Speaker {sp.number}
                        </span>
                        {isEditing ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={draftName}
                              onChange={(e) => setDraftName(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') void saveRename(sp.id);
                                if (e.key === 'Escape') setEditingId(null);
                              }}
                              autoFocus
                              className="px-2.5 py-1 text-sm rounded bg-[#07090F] border border-violet-500 text-white focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => void saveRename(sp.id)}
                              aria-label="Save speaker name"
                              className="p-1 text-emerald-400 hover:text-emerald-300"
                            >
                              <Check className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              aria-label="Cancel rename"
                              className="p-1 text-slate-400 hover:text-white"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        ) : (
                          <>
                            <h2 className="text-lg font-semibold text-white">
                              {sp.customName || sp.label}
                            </h2>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(sp.id);
                                setDraftName(sp.customName || sp.label);
                              }}
                              aria-label={`Rename ${sp.label}`}
                              className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-slate-200 px-2 py-1 rounded hover:bg-slate-800 transition-colors"
                            >
                              <Edit3 className="w-3 h-3" />
                              Rename
                            </button>
                          </>
                        )}
                      </div>
                      <p className="text-xs text-slate-400">
                        {sp.voiceType} · {sp.characteristics} · {spSegments.length} spoken segment(s) ·{' '}
                        <span className="font-mono tabular-nums">{formatTime(sp.totalDuration)}</span>
                      </p>
                    </div>

                    {spAsset && (
                      <button
                        type="button"
                        onClick={() => onSendToVoiceChanger(spAsset.id)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700/70 text-xs font-medium transition-colors whitespace-nowrap"
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                        Transform Voice
                      </button>
                    )}
                  </div>

                  {/* Individual Speaker Audio Clip */}
                  {spAsset ? (
                    <AudioPlayer
                      asset={spAsset}
                      title={`${sp.customName || sp.label} — Isolated Recording`}
                      subtitle={`${sp.voiceType} · Ready in MP3 & WAV`}
                      accentColor={sp.color}
                      compact
                    />
                  ) : (
                    <p className="text-xs text-slate-500">
                      Individual speaker audio clip is unavailable for this speaker. Re-run transcription in Video to Text to rebuild speaker clips.
                    </p>
                  )}

                  {/* Spoken Words by This Speaker Only */}
                  <div className="space-y-2 pt-2 border-t border-slate-800/80">
                    <h3 className="text-xs font-semibold text-slate-300">
                      Words spoken by {sp.customName || sp.label}
                    </h3>
                    <div className="space-y-2 max-h-[280px] overflow-y-auto pr-1">
                      {spSegments.map((seg) => (
                        <div
                          key={seg.id}
                          className="p-3 rounded-lg bg-[#07090F] border border-slate-800/70 flex flex-col sm:flex-row sm:items-baseline gap-2 sm:gap-4"
                        >
                          <span className="font-mono text-xs tabular-nums text-slate-400 whitespace-nowrap shrink-0">
                            {formatTime(seg.start)} – {formatTime(seg.end)}
                          </span>
                          <p className="text-sm text-slate-200 leading-relaxed flex-1">
                            {seg.text}
                            {seg.overlap && (
                              <span className="ml-2 text-xs text-amber-300">
                                (overlapping speech)
                              </span>
                            )}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                </section>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
