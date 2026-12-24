import React from 'react';
import {
  ArrowRight,
  Clock,
  Download,
  FileAudio,
  FolderOpen,
  Mic,
  Video,
} from 'lucide-react';
import { formatBytes, formatTime, type AppPage, type StudioState } from '../types.ts';

interface DashboardPageProps {
  state: StudioState;
  uploadProgress: number | null;
  processingLabel: string | null;
  onNavigate: (page: AppPage) => void;
  onOpenProject: (projectId: string, targetPage?: AppPage) => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  state,
  uploadProgress,
  processingLabel,
  onNavigate,
  onOpenProject,
}) => {
  const recentProjects = state.projects.slice(0, 6);
  const recentAssets = state.assets.slice(0, 6);
  const recentHistory = state.history.slice(0, 12);

  return (
    <div className="space-y-8 animate-vc-in">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold text-white tracking-tight">
            Dashboard
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Overview of your recordings, uploaded media, extracted audio, and processing history.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('tts')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0"
          >
            <Mic className="w-4 h-4" />
            New Speech
          </button>
          <button
            type="button"
            onClick={() => onNavigate('video-to-text')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700/70 text-sm font-medium transition-colors whitespace-nowrap shrink-0"
          >
            <Video className="w-4 h-4" />
            Upload Media
          </button>
        </div>
      </div>

      {/* Live Upload / Processing Progress Bars */}
      {(uploadProgress !== null || processingLabel) && (
        <div className="studio-surface rounded-xl p-5 space-y-3 border-violet-500/40">
          {uploadProgress !== null && (
            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="font-medium text-slate-200">Uploading media file</span>
                <span className="font-mono tabular-nums text-violet-300">{uploadProgress}%</span>
              </div>
              <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                <div
                  style={{ width: `${uploadProgress}%` }}
                  className="h-full bg-[#7C3AED] transition-all duration-150"
                />
              </div>
            </div>
          )}
          {processingLabel && (
            <div className="flex items-center gap-3 text-sm text-blue-300">
              <div className="w-4 h-4 rounded-full border-2 border-blue-400 border-t-transparent animate-spin shrink-0" />
              <span>{processingLabel}</span>
            </div>
          )}
        </div>
      )}

      {/* KPI Metrics Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total generated recordings', value: state.stats.totalGenerated, icon: Mic },
          { label: 'Total uploaded videos', value: state.stats.totalUploaded, icon: Video },
          { label: 'Total extracted audio files', value: state.stats.totalExtracted, icon: FileAudio },
          { label: 'Total downloads', value: state.stats.totalDownloads, icon: Download },
        ].map((metric) => {
          const Icon = metric.icon;
          return (
            <div key={metric.label} className="studio-surface rounded-xl p-5">
              <div className="flex items-center justify-between gap-2 text-slate-400">
                <span className="text-xs leading-snug">{metric.label}</span>
                <Icon className="w-4 h-4 shrink-0 text-slate-500" />
              </div>
              <p className="mt-3 text-3xl font-semibold text-white font-mono tabular-nums">
                {metric.value}
              </p>
            </div>
          );
        })}
      </div>

      {/* Recent Projects & Recent Downloads */}
      <div className="grid lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 studio-surface rounded-xl p-5">
          <div className="flex items-center justify-between gap-3 mb-4">
            <h2 className="text-base font-semibold text-white">Recent Projects</h2>
            <button
              type="button"
              onClick={() => onNavigate('projects')}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-400 hover:text-blue-300"
            >
              View all
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {recentProjects.length === 0 ? (
            <div className="py-10 text-center">
              <FolderOpen className="w-8 h-8 text-slate-600 mx-auto mb-2" />
              <p className="text-sm text-slate-300 font-medium">No projects saved yet</p>
              <p className="text-xs text-slate-500 mt-1">
                Generate speech or upload a video/audio file to start your first project.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-800/80">
              {recentProjects.map((proj) => (
                <button
                  key={proj.id}
                  type="button"
                  onClick={() =>
                    onOpenProject(proj.id, proj.type === 'tts' ? 'tts' : 'video-to-text')
                  }
                  className="w-full py-3 flex items-center justify-between gap-4 text-left hover:bg-slate-800/40 px-2 rounded-lg transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-100 truncate">{proj.title}</p>
                    <p className="text-xs text-slate-400 mt-0.5 flex flex-wrap items-center gap-2">
                      <span>{proj.type === 'tts' ? 'Text to Speech' : proj.hasVideo ? 'Video' : 'Audio'}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{formatTime(proj.duration)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{proj.speakers.length} speaker(s)</span>
                    </p>
                  </div>
                  <span
                    className={`text-xs font-medium whitespace-nowrap shrink-0 ${
                      proj.status === 'ready'
                        ? 'text-emerald-400'
                        : proj.status === 'error'
                          ? 'text-rose-400'
                          : 'text-amber-300'
                    }`}
                  >
                    {proj.status === 'ready' ? 'Ready' : proj.status === 'error' ? 'Needs attention' : 'Processing'}
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="lg:col-span-5 studio-surface rounded-xl p-5">
          <div className="flex items-center justify-between gap-3 mb-4">
            <h2 className="text-base font-semibold text-white">Recent Recordings</h2>
            <button
              type="button"
              onClick={() => onNavigate('downloads')}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-400 hover:text-blue-300"
            >
              Downloads
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {recentAssets.length === 0 ? (
            <div className="py-10 text-center">
              <FileAudio className="w-8 h-8 text-slate-600 mx-auto mb-2" />
              <p className="text-sm text-slate-300 font-medium">No audio exports yet</p>
              <p className="text-xs text-slate-500 mt-1">
                Generated speeches and extracted audio tracks will appear here.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-800/80">
              {recentAssets.map((asset) => (
                <div key={asset.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-100 truncate">{asset.name}</p>
                    <p className="text-xs text-slate-400 mt-0.5 font-mono tabular-nums">
                      {formatTime(asset.duration)} · {formatBytes(asset.sizeMp3)} MP3
                    </p>
                  </div>
                  <a
                    href={asset.downloadUrlMp3}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-700/70 rounded-md whitespace-nowrap shrink-0 transition-colors"
                  >
                    <Download className="w-3 h-3" />
                    MP3
                  </a>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Processing History Table */}
      <section className="studio-surface rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800/80 flex items-center gap-2">
          <Clock className="w-4 h-4 text-slate-400" />
          <h2 className="text-base font-semibold text-white">Processing History</h2>
        </div>

        {recentHistory.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-400">
            Completed uploads, transcriptions, separations, and downloads will be logged here.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#0B1020] text-xs text-slate-400 border-b border-slate-800/80">
                <tr>
                  <th className="py-3 px-5 font-medium">Action</th>
                  <th className="py-3 px-5 font-medium">Details</th>
                  <th className="py-3 px-5 font-medium">Status</th>
                  <th className="py-3 px-5 font-medium text-right">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {recentHistory.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-800/30">
                    <td className="py-3 px-5 font-medium text-slate-200 whitespace-nowrap">
                      {item.title}
                    </td>
                    <td className="py-3 px-5 text-slate-400 max-w-md truncate">{item.detail}</td>
                    <td
                      className={`py-3 px-5 text-xs font-medium whitespace-nowrap ${
                        item.status === 'completed' ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {item.status === 'completed' ? 'Completed' : 'Failed'}
                    </td>
                    <td className="py-3 px-5 text-xs text-slate-500 font-mono tabular-nums text-right whitespace-nowrap">
                      {new Date(item.createdAt).toLocaleString([], {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
