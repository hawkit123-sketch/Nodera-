import React, { useMemo, useState } from 'react';
import {
  Check,
  Edit3,
  FolderOpen,
  Layers,
  Mic,
  Search,
  Trash2,
  Users,
  Video,
  X,
} from 'lucide-react';
import { formatTime, type AppPage, type ProjectRecord } from '../types.ts';

interface ProjectsPageProps {
  projects: ProjectRecord[];
  activeProjectId: string | null;
  onOpenProject: (projectId: string, page: AppPage) => void;
  onRenameProject: (projectId: string, title: string) => Promise<void>;
  onDeleteProject: (projectId: string) => Promise<void>;
  onNavigate: (page: AppPage) => void;
}

export const ProjectsPage: React.FC<ProjectsPageProps> = ({
  projects,
  activeProjectId,
  onOpenProject,
  onRenameProject,
  onDeleteProject,
  onNavigate,
}) => {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'video-transcription' | 'tts'>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    return projects.filter((p) => {
      if (filter !== 'all' && p.type !== filter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return (
          p.title.toLowerCase().includes(q) ||
          p.sourceFilename.toLowerCase().includes(q) ||
          p.fullTranscript.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [projects, filter, search]);

  const startEdit = (p: ProjectRecord) => {
    setEditingId(p.id);
    setDraftTitle(p.title);
  };

  const commitEdit = async (id: string) => {
    if (draftTitle.trim()) {
      await onRenameProject(id, draftTitle.trim());
    }
    setEditingId(null);
  };

  return (
    <div className="space-y-6 animate-vc-in">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold text-white tracking-tight">
            My Projects
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            All saved transcriptions, speaker sessions, audio separations, and speech recordings.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('video-to-text')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0"
          >
            <Video className="w-4 h-4" />
            New Media Project
          </button>
        </div>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search projects or transcripts..."
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg bg-[#0B1020] border border-slate-800 text-slate-100 placeholder:text-slate-500 focus:border-violet-500 focus:outline-none"
          />
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-[#0B1020] border border-slate-800/80 rounded-lg self-start sm:self-auto">
          {[
            { id: 'all' as const, label: 'All' },
            { id: 'video-transcription' as const, label: 'Video & Audio' },
            { id: 'tts' as const, label: 'Text to Speech' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                filter === tab.id
                  ? 'bg-[#172038] text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="studio-surface rounded-xl py-16 px-6 text-center">
          <FolderOpen className="w-10 h-10 text-slate-600 mx-auto mb-3" />
          <p className="text-base font-medium text-slate-200">
            {projects.length === 0 ? 'No saved projects yet' : 'No projects match your search'}
          </p>
          <p className="text-sm text-slate-400 mt-1 max-w-md mx-auto">
            {projects.length === 0
              ? 'Create a speech recording or upload a video/audio file to save your first project.'
              : 'Try clearing the search query or switching project filters.'}
          </p>
          {projects.length === 0 && (
            <button
              type="button"
              onClick={() => onNavigate('video-to-text')}
              className="mt-5 px-4 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-sm font-medium transition-colors"
            >
              Upload Your First Recording
            </button>
          )}
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {filtered.map((proj) => {
            const isSelected = proj.id === activeProjectId;
            return (
              <div
                key={proj.id}
                className={`studio-surface rounded-xl p-5 flex flex-col gap-4 ${
                  isSelected ? 'border-violet-500/60' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <div className="w-9 h-9 rounded-lg bg-[#172038] text-violet-300 flex items-center justify-center shrink-0">
                      {proj.type === 'tts' ? (
                        <Mic className="w-4 h-4" />
                      ) : (
                        <Video className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      {editingId === proj.id ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={draftTitle}
                            onChange={(e) => setDraftTitle(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') void commitEdit(proj.id);
                              if (e.key === 'Escape') setEditingId(null);
                            }}
                            autoFocus
                            className="flex-1 min-w-0 px-2 py-1 text-sm rounded bg-[#07090F] border border-violet-500 text-white focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => void commitEdit(proj.id)}
                            aria-label="Save project name"
                            className="p-1 text-emerald-400 hover:text-emerald-300"
                          >
                            <Check className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            aria-label="Cancel rename"
                            className="p-1 text-slate-400 hover:text-slate-200"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      ) : (
                        <h3 className="text-base font-semibold text-white truncate">
                          {proj.title}
                        </h3>
                      )}
                      <p className="text-xs text-slate-400 mt-1 flex flex-wrap items-center gap-2">
                        <span>{proj.language}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{formatTime(proj.duration)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{proj.speakers.length} speaker(s)</span>
                        <span aria-hidden="true">·</span>
                        <span>{proj.separatedTracks.length} stems</span>
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => startEdit(proj)}
                      aria-label="Rename project"
                      className="p-1.5 text-slate-400 hover:text-slate-100 rounded-md hover:bg-slate-800"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    {confirmDeleteId === proj.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={async () => {
                            await onDeleteProject(proj.id);
                            setConfirmDeleteId(null);
                          }}
                          className="px-2 py-1 text-xs font-medium text-white bg-rose-600 hover:bg-rose-500 rounded"
                        >
                          Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1 text-xs text-slate-400 hover:text-white"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(proj.id)}
                        aria-label="Delete project"
                        className="p-1.5 text-slate-400 hover:text-rose-400 rounded-md hover:bg-slate-800"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {proj.fullTranscript && (
                  <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed">
                    {proj.fullTranscript}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-800/80">
                  <button
                    type="button"
                    onClick={() =>
                      onOpenProject(proj.id, proj.type === 'tts' ? 'tts' : 'video-to-text')
                    }
                    className="px-3 py-1.5 text-xs font-medium rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white transition-colors whitespace-nowrap"
                  >
                    Open Workspace
                  </button>
                  {proj.type !== 'tts' && (
                    <>
                      <button
                        type="button"
                        onClick={() => onOpenProject(proj.id, 'speakers')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors whitespace-nowrap"
                      >
                        <Users className="w-3.5 h-3.5" />
                        Speakers
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenProject(proj.id, 'separation')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors whitespace-nowrap"
                      >
                        <Layers className="w-3.5 h-3.5" />
                        Separate
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
