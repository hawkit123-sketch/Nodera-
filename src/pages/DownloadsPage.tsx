import React, { useMemo, useState } from 'react';
import { Download, FileAudio, Search, Trash2 } from 'lucide-react';
import { formatBytes, formatTime, type MediaAsset } from '../types.ts';
import { AudioPlayer } from '../components/AudioPlayer.tsx';

interface DownloadsPageProps {
  assets: MediaAsset[];
  onDeleteAsset: (assetId: string) => Promise<void>;
  onRefreshState: () => void;
}

const CATEGORY_LABELS: Record<string, string> = {
  all: 'All Files',
  tts: 'Generated Speech',
  extracted: 'Extracted Audio',
  speaker: 'Speakers',
  separated: 'Separated Tracks',
  cleaned: 'Noise-Reduced',
  'voice-changed': 'Changed Voices',
};

export const DownloadsPage: React.FC<DownloadsPageProps> = ({
  assets,
  onDeleteAsset,
  onRefreshState,
}) => {
  const [category, setCategory] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [previewId, setPreviewId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    return assets.filter((a) => {
      if (category !== 'all' && a.category !== category) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return (
          a.name.toLowerCase().includes(q) ||
          (a.notes ?? '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [assets, category, search]);

  return (
    <div className="space-y-6 animate-vc-in">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold text-white tracking-tight">
            Downloads
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Preview and download every original, extracted, speaker, separated, noise-reduced, changed, and generated recording in MP3 or WAV.
          </p>
        </div>
        <span className="text-xs font-mono tabular-nums text-slate-400">
          {filtered.length} file(s)
        </span>
      </div>

      {/* Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search recordings..."
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg bg-[#0B1020] border border-slate-800 text-slate-100 placeholder:text-slate-500 focus:border-violet-500 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#0B1020] border border-slate-800/80 rounded-lg">
          {Object.entries(CATEGORY_LABELS).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setCategory(key)}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                category === key
                  ? 'bg-[#172038] text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="studio-surface rounded-xl py-16 px-6 text-center">
          <FileAudio className="w-10 h-10 text-slate-600 mx-auto mb-3" />
          <p className="text-base font-medium text-slate-200">No downloadable files found</p>
          <p className="text-sm text-slate-400 mt-1">
            Generate speech, upload a video/audio file, or run separation to populate your Download Center.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((asset) => {
            const expanded = previewId === asset.id;
            return (
              <div key={asset.id} className="studio-surface rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => setPreviewId(expanded ? null : asset.id)}
                      className="text-left group"
                    >
                      <h3 className="text-sm font-semibold text-white group-hover:text-violet-300 transition-colors truncate">
                        {asset.name}
                      </h3>
                    </button>
                    <p className="text-xs text-slate-400 mt-0.5 flex flex-wrap items-center gap-2">
                      <span>{CATEGORY_LABELS[asset.category] || asset.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{formatTime(asset.duration)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {formatBytes(asset.sizeMp3)} MP3 / {formatBytes(asset.sizeWav)} WAV
                      </span>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setPreviewId(expanded ? null : asset.id)}
                      className="px-3 py-1.5 text-xs font-medium text-slate-200 bg-[#07090F] hover:bg-slate-800 border border-slate-700/80 rounded-lg transition-colors whitespace-nowrap"
                    >
                      {expanded ? 'Hide Preview' : 'Preview'}
                    </button>
                    <a
                      href={asset.downloadUrlMp3}
                      onClick={() => setTimeout(onRefreshState, 800)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#7C3AED] hover:bg-[#6D28D9] rounded-lg transition-colors whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      MP3
                    </a>
                    <a
                      href={asset.downloadUrlWav}
                      onClick={() => setTimeout(onRefreshState, 800)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-100 bg-slate-800 hover:bg-slate-700 border border-slate-700/70 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      WAV
                    </a>
                    <button
                      type="button"
                      onClick={() => void onDeleteAsset(asset.id)}
                      aria-label={`Delete ${asset.name}`}
                      className="p-1.5 text-slate-500 hover:text-rose-400 rounded-lg hover:bg-slate-800 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {expanded && (
                  <AudioPlayer
                    asset={asset}
                    subtitle={asset.notes}
                    compact
                    showDownloads={false}
                    accentColor="#8B5CF6"
                  />
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
