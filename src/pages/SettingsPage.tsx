import React, { useState } from 'react';
import { Activity, AlertCircle, CheckCircle2, Info, Loader2, Save, Trash2 } from 'lucide-react';
import {
  LANGUAGE_OPTIONS,
  VOICE_OPTIONS,
  type AudioFormat,
  type DiagnosticOutcome,
  type DiagnosticsReport,
  type StudioState,
  type UserSettings,
} from '../types.ts';
import { clearAllData, fetchDiagnostics, updateSettings } from '../api.ts';

interface SettingsPageProps {
  settings: UserSettings;
  onSettingsUpdated: (settings: UserSettings) => void;
  onCleared: (state: StudioState) => void;
  onToast: (type: 'success' | 'error' | 'info', title: string, message?: string) => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  settings,
  onSettingsUpdated,
  onCleared,
  onToast,
}) => {
  const [draft, setDraft] = useState<UserSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [diagnostics, setDiagnostics] = useState<DiagnosticsReport | null>(null);
  const [checkingDiag, setCheckingDiag] = useState(false);

  const handleRunDiagnostics = async () => {
    setCheckingDiag(true);
    try {
      const report = await fetchDiagnostics();
      setDiagnostics(report);
    } catch (err) {
      onToast(
        'error',
        'Diagnostic failed',
        err instanceof Error ? err.message : 'Could not run connection checks.'
      );
    } finally {
      setCheckingDiag(false);
    }
  };

  const renderOutcome = (outcome: DiagnosticOutcome) => {
    if (outcome === 'pass') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          Pass
        </span>
      );
    }
    if (outcome === 'fail') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-medium text-rose-400">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          Fail
        </span>
      );
    }
    if (outcome === 'not_configured') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-300">
          <Info className="w-3.5 h-3.5 shrink-0" />
          Not set
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-blue-300">
        <Info className="w-3.5 h-3.5 shrink-0" />
        Info
      </span>
    );
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await updateSettings(draft);
      onSettingsUpdated(res.settings);
      onToast('success', 'Settings saved', 'Your studio defaults have been updated.');
    } catch (err) {
      onToast(
        'error',
        'Save failed',
        err instanceof Error ? err.message : 'Unable to save settings.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleClearStorage = async () => {
    try {
      const res = await clearAllData();
      onCleared(res.state);
      setConfirmClear(false);
      onToast('success', 'Workspace cleared', 'All saved projects and media files were removed.');
    } catch (err) {
      onToast(
        'error',
        'Clear failed',
        err instanceof Error ? err.message : 'Could not clear workspace storage.'
      );
    }
  };

  return (
    <div className="space-y-6 max-w-3xl animate-vc-in">
      <div>
        <h1 className="text-2xl sm:text-3xl font-semibold text-white tracking-tight">
          Settings
        </h1>
        <p className="text-sm text-slate-400 mt-1">
          Configure default voice generation options, transcription automation, and workspace storage.
        </p>
      </div>

      <section className="studio-surface rounded-xl p-6 space-y-5">
        <h2 className="text-base font-semibold text-white">Studio Defaults</h2>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="set-format" className="block text-xs font-medium text-slate-400 mb-1.5">
              Default download format
            </label>
            <select
              id="set-format"
              value={draft.defaultFormat}
              onChange={(e) =>
                setDraft((d) => ({ ...d, defaultFormat: e.target.value as AudioFormat }))
              }
              className="w-full px-3 py-2 rounded-lg bg-[#07090F] border border-slate-800 text-sm text-slate-100 focus:border-violet-500 focus:outline-none"
            >
              <option value="mp3">MP3 (192 kbps compressed)</option>
              <option value="wav">WAV (Uncompressed PCM)</option>
            </select>
          </div>

          <div>
            <label htmlFor="set-voice" className="block text-xs font-medium text-slate-400 mb-1.5">
              Default Text-to-Speech voice
            </label>
            <select
              id="set-voice"
              value={draft.defaultVoiceId}
              onChange={(e) => setDraft((d) => ({ ...d, defaultVoiceId: e.target.value }))}
              className="w-full px-3 py-2 rounded-lg bg-[#07090F] border border-slate-800 text-sm text-slate-100 focus:border-violet-500 focus:outline-none"
            >
              {VOICE_OPTIONS.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} ({v.gender})
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="set-lang" className="block text-xs font-medium text-slate-400 mb-1.5">
              Default language &amp; accent
            </label>
            <select
              id="set-lang"
              value={draft.defaultLanguage}
              onChange={(e) => setDraft((d) => ({ ...d, defaultLanguage: e.target.value }))}
              className="w-full px-3 py-2 rounded-lg bg-[#07090F] border border-slate-800 text-sm text-slate-100 focus:border-violet-500 focus:outline-none"
            >
              {LANGUAGE_OPTIONS.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label} — {l.accentHint}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-3 pt-4 border-t border-slate-800/80">
          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={draft.autoTranscribeOnUpload}
              onChange={(e) =>
                setDraft((d) => ({ ...d, autoTranscribeOnUpload: e.target.checked }))
              }
              className="mt-1 accent-violet-500 w-4 h-4 rounded"
            />
            <div>
              <p className="text-sm font-medium text-slate-200">
                Automatically transcribe on upload
              </p>
              <p className="text-xs text-slate-400">
                Immediately begin transcription and speaker detection as soon as a video or audio file finishes uploading.
              </p>
            </div>
          </label>

          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={draft.autoExtractSpeakers}
              onChange={(e) =>
                setDraft((d) => ({ ...d, autoExtractSpeakers: e.target.checked }))
              }
              className="mt-1 accent-violet-500 w-4 h-4 rounded"
            />
            <div>
              <p className="text-sm font-medium text-slate-200">
                Extract individual speaker audio clips
              </p>
              <p className="text-xs text-slate-400">
                Create downloadable MP3 and WAV recordings for each detected speaker turn group.
              </p>
            </div>
          </label>
        </div>

        <div className="pt-4 border-t border-slate-800/80">
          <div className="flex items-center justify-between text-xs mb-2">
            <label htmlFor="set-bars" className="text-slate-300 font-medium">
              Waveform bar resolution
            </label>
            <span className="font-mono tabular-nums text-violet-300">{draft.waveformBars} bars</span>
          </div>
          <input
            id="set-bars"
            type="range"
            min={48}
            max={160}
            step={8}
            value={draft.waveformBars}
            onChange={(e) => setDraft((d) => ({ ...d, waveformBars: Number(e.target.value) }))}
            className="studio-slider"
          />
        </div>

        <div className="pt-2">
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white text-sm font-medium transition-colors"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving…' : 'Save Settings'}
          </button>
        </div>
      </section>

      {/* Processing Services Information */}
      <section className="studio-surface rounded-xl p-6 space-y-3">
        <h2 className="text-base font-semibold text-white">Processing Architecture</h2>
        <p className="text-sm text-slate-400 leading-relaxed">
          VoiceCraft processes speech synthesis, multi-speaker transcription, and voice re-synthesis through server-side Gemini audio models, paired with FFmpeg DSP for real video audio extraction, waveform analysis, format conversion (MP3 &amp; WAV), noise reduction, stereo vocal cancellation, and pitch/speed shaping.
        </p>
      </section>

      {/* Secure Connection Diagnostics */}
      <section className="studio-surface rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-white">Connection Diagnostics</h2>
            <p className="text-sm text-slate-400 mt-1">
              Runs server-side configuration checks and live API reachability tests without exposing any secret keys.
            </p>
          </div>
          <button
            type="button"
            disabled={checkingDiag}
            onClick={() => void handleRunDiagnostics()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0"
          >
            {checkingDiag ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Testing…
              </>
            ) : (
              <>
                <Activity className="w-4 h-4" />
                Run Connection Test
              </>
            )}
          </button>
        </div>

        {diagnostics && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 border-t border-slate-800/80 pt-4">
              <span>
                Active storage: <span className="text-slate-200">{diagnostics.storageSummary.activeBackend}</span>
              </span>
              <span className="font-mono tabular-nums">
                Checked {new Date(diagnostics.checkedAt).toLocaleTimeString()}
              </span>
            </div>

            <div className="divide-y divide-slate-800/80 border border-slate-800/80 rounded-lg overflow-hidden bg-[#07090F]">
              {diagnostics.items.map((item) => (
                <div key={item.id} className="p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-white">{item.label}</h3>
                    {typeof item.latencyMs === 'number' && (
                      <span className="text-xs font-mono tabular-nums text-slate-500">
                        {item.latencyMs} ms
                      </span>
                    )}
                  </div>

                  {item.envVars.length > 0 && (
                    <p className="text-xs font-mono text-slate-500 break-words">
                      Env vars: {item.envVars.join(' · ')}
                    </p>
                  )}

                  <div className="grid sm:grid-cols-2 gap-3 text-xs pt-1">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-slate-400">
                        <span>Configuration</span>
                        {renderOutcome(item.configStatus)}
                      </div>
                      <p className="text-slate-300 leading-relaxed">{item.configMessage}</p>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-slate-400">
                        <span>Live Test</span>
                        {renderOutcome(item.liveTestStatus)}
                      </div>
                      <p className="text-slate-300 leading-relaxed">{item.liveTestMessage}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="pt-2 space-y-2 text-xs text-slate-400">
              <p>
                Supabase tables currently queried:{' '}
                <span className="text-slate-200">
                  {diagnostics.storageSummary.supabaseTablesUsed.length > 0
                    ? diagnostics.storageSummary.supabaseTablesUsed.join(', ')
                    : 'None (data is currently stored locally in data/db.json)'}
                </span>
              </p>
              <p>
                Supabase storage buckets currently used:{' '}
                <span className="text-slate-200">
                  {diagnostics.storageSummary.supabaseBucketsUsed.length > 0
                    ? diagnostics.storageSummary.supabaseBucketsUsed.join(', ')
                    : 'None (media is currently stored locally in data/uploads/ and data/media/)'}
                </span>
              </p>
            </div>
          </div>
        )}
      </section>

      {/* Storage Reset */}
      <section className="studio-surface rounded-xl p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-white">Workspace Storage</h2>
          <p className="text-sm text-slate-400 mt-1">
            Remove all uploaded videos, generated recordings, transcripts, separated stems, and processing history from server storage.
          </p>
        </div>

        {confirmClear ? (
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void handleClearStorage()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-sm font-medium transition-colors"
            >
              <Trash2 className="w-4 h-4" />
              Confirm Clear All Data
            </button>
            <button
              type="button"
              onClick={() => setConfirmClear(false)}
              className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-medium transition-colors"
            >
              Cancel
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmClear(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-800 hover:bg-rose-950/60 hover:text-rose-300 border border-slate-700/70 text-slate-200 text-sm font-medium transition-colors"
          >
            <Trash2 className="w-4 h-4" />
            Clear Saved Projects &amp; Media
          </button>
        )}
      </section>
    </div>
  );
};
