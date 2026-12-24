import React, { useMemo, useState } from 'react';
import { Loader2, ShieldCheck, SlidersHorizontal } from 'lucide-react';
import {
  LANGUAGE_OPTIONS,
  SPEAKING_STYLES,
  VOICE_CHANGER_PRESETS,
  VOICE_OPTIONS,
  type AppPage,
  type MediaAsset,
  type StudioState,
} from '../types.ts';
import { transformVoice } from '../api.ts';
import { AudioPlayer } from '../components/AudioPlayer.tsx';

interface VoiceChangerPageProps {
  state: StudioState;
  preselectedAssetId: string | null;
  onStateChange: (state: StudioState) => void;
  onNavigate: (page: AppPage) => void;
  onToast: (type: 'success' | 'error' | 'info', title: string, message?: string) => void;
}

export const VoiceChangerPage: React.FC<VoiceChangerPageProps> = ({
  state,
  preselectedAssetId,
  onStateChange,
  onNavigate,
  onToast,
}) => {
  const sourceOptions = useMemo(
    () =>
      state.assets.filter(
        (a) =>
          a.category === 'extracted' ||
          a.category === 'speaker' ||
          a.category === 'tts' ||
          a.category === 'cleaned'
      ),
    [state.assets]
  );

  const [assetId, setAssetId] = useState<string>(
    preselectedAssetId || sourceOptions[0]?.id || ''
  );
  const [mode, setMode] = useState<'dsp' | 'resynthesize'>('dsp');
  const [presetId, setPresetId] = useState(VOICE_CHANGER_PRESETS[0].id);
  const [pitchSemitones, setPitchSemitones] = useState(
    VOICE_CHANGER_PRESETS[0].pitchSemitones
  );
  const [speed, setSpeed] = useState(1.0);
  const [eqPreset, setEqPreset] = useState<string>(VOICE_CHANGER_PRESETS[0].eqPreset);
  const [targetVoiceId, setTargetVoiceId] = useState(
    VOICE_CHANGER_PRESETS[0].suggestedVoiceId
  );
  const [language, setLanguage] = useState(state.settings.defaultLanguage || 'en-US');
  const [styleId, setStyleId] = useState('natural');
  const [overrideText, setOverrideText] = useState('');
  const [permissionConfirmed, setPermissionConfirmed] = useState(false);
  const [isTransforming, setIsTransforming] = useState(false);
  const [resultAsset, setResultAsset] = useState<MediaAsset | null>(null);

  const effectiveAssetId =
    sourceOptions.some((a) => a.id === assetId)
      ? assetId
      : sourceOptions[0]?.id || '';
  const selectedSource = sourceOptions.find((a) => a.id === effectiveAssetId) ?? null;

  const applyPreset = (id: string) => {
    const preset = VOICE_CHANGER_PRESETS.find((p) => p.id === id);
    if (!preset) return;
    setPresetId(preset.id);
    setPitchSemitones(preset.pitchSemitones);
    setEqPreset(preset.eqPreset);
    setTargetVoiceId(preset.suggestedVoiceId);
  };

  const handleTransform = async () => {
    if (!selectedSource) {
      onToast('error', 'Select a recording', 'Choose an audio file or detected speaker first.');
      return;
    }
    if (!permissionConfirmed) {
      onToast(
        'error',
        'Permission required',
        'Please confirm you have permission to transform this voice.'
      );
      return;
    }
    setIsTransforming(true);
    try {
      const preset = VOICE_CHANGER_PRESETS.find((p) => p.id === presetId);
      const res = await transformVoice({
        assetId: selectedSource.id,
        mode,
        pitchSemitones,
        speed,
        eqPreset,
        targetVoiceId,
        language,
        styleId,
        permissionConfirmed,
        label: `${selectedSource.name} — ${preset?.label || 'Changed Voice'}`,
        overrideText: overrideText.trim() || undefined,
      });
      onStateChange(res.state);
      setResultAsset(res.asset);
      onToast('success', 'Voice transformed', 'Preview your updated recording below.');
    } catch (err) {
      onToast(
        'error',
        'Voice transform failed',
        err instanceof Error ? err.message : 'Unable to transform this recording.'
      );
    } finally {
      setIsTransforming(false);
    }
  };

  return (
    <div className="space-y-6 animate-vc-in">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold text-white tracking-tight">
            Voice Changer
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Transform any uploaded recording or detected speaker with acoustic pitch/formant shaping or accent and style re-synthesis.
          </p>
        </div>
      </div>

      {sourceOptions.length === 0 ? (
        <div className="studio-surface rounded-xl py-16 px-6 text-center">
          <SlidersHorizontal className="w-10 h-10 text-slate-600 mx-auto mb-3" />
          <p className="text-base font-medium text-slate-200">No source recordings available yet</p>
          <p className="text-sm text-slate-400 mt-1 max-w-md mx-auto">
            Generate speech or upload a video/audio file first so you can select it for voice transformation.
          </p>
          <div className="mt-5 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('tts')}
              className="px-4 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-sm font-medium transition-colors"
            >
              Generate Speech
            </button>
            <button
              type="button"
              onClick={() => onNavigate('video-to-text')}
              className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700/70 text-sm font-medium transition-colors"
            >
              Upload Media
            </button>
          </div>
        </div>
      ) : (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          {/* Controls Column */}
          <div className="lg:col-span-6 studio-surface rounded-xl p-5 space-y-5">
            <div>
              <label htmlFor="vc-source" className="block text-xs font-medium text-slate-400 mb-1.5">
                Source recording or detected speaker
              </label>
              <select
                id="vc-source"
                value={effectiveAssetId}
                onChange={(e) => setAssetId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#07090F] border border-slate-800 text-sm text-slate-100 focus:border-violet-500 focus:outline-none"
              >
                {sourceOptions.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.category})
                  </option>
                ))}
              </select>
            </div>

            {/* Mode Switch */}
            <div>
              <p className="text-xs font-medium text-slate-400 mb-2">Transformation engine</p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setMode('dsp')}
                  className={`p-3 rounded-lg border text-left transition-colors ${
                    mode === 'dsp'
                      ? 'bg-[#1A1634] border-violet-500/70'
                      : 'bg-[#07090F] border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <p className="text-xs font-semibold text-white">Acoustic Transform</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Preserves exact original words &amp; timing via pitch/EQ DSP
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setMode('resynthesize')}
                  className={`p-3 rounded-lg border text-left transition-colors ${
                    mode === 'resynthesize'
                      ? 'bg-[#172038] border-blue-500/70'
                      : 'bg-[#07090F] border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <p className="text-xs font-semibold text-white">AI Re-Synthesis</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    New natural voice identity, accent &amp; speaking style
                  </p>
                </button>
              </div>
            </div>

            {/* Preset Grid */}
            <div>
              <p className="text-xs font-medium text-slate-400 mb-2">Voice presets</p>
              <div className="grid grid-cols-2 gap-2">
                {VOICE_CHANGER_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyPreset(preset.id)}
                    className={`p-2.5 rounded-lg border text-left transition-colors ${
                      presetId === preset.id
                        ? 'bg-[#172038] border-violet-500/60 text-white'
                        : 'bg-[#07090F] border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <p className="text-xs font-semibold">{preset.label}</p>
                    <p className="text-[11px] text-slate-400 mt-0.5 line-clamp-1">
                      {preset.description}
                    </p>
                  </button>
                ))}
              </div>
            </div>

            {mode === 'resynthesize' && (
              <div className="space-y-3 pt-3 border-t border-slate-800/80">
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="vc-voice" className="block text-xs text-slate-400 mb-1">
                      Target voice persona
                    </label>
                    <select
                      id="vc-voice"
                      value={targetVoiceId}
                      onChange={(e) => setTargetVoiceId(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-[#07090F] border border-slate-800 text-xs text-slate-100 focus:border-violet-500 focus:outline-none"
                    >
                      {VOICE_OPTIONS.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.name} ({v.gender})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="vc-lang" className="block text-xs text-slate-400 mb-1">
                      Accent &amp; language
                    </label>
                    <select
                      id="vc-lang"
                      value={language}
                      onChange={(e) => setLanguage(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-[#07090F] border border-slate-800 text-xs text-slate-100 focus:border-violet-500 focus:outline-none"
                    >
                      {LANGUAGE_OPTIONS.map((l) => (
                        <option key={l.code} value={l.code}>
                          {l.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label htmlFor="vc-style" className="block text-xs text-slate-400 mb-1">
                    Speaking style
                  </label>
                  <select
                    id="vc-style"
                    value={styleId}
                    onChange={(e) => setStyleId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-[#07090F] border border-slate-800 text-xs text-slate-100 focus:border-violet-500 focus:outline-none"
                  >
                    {SPEAKING_STYLES.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="vc-text" className="block text-xs text-slate-400 mb-1">
                    Spoken text override (optional — uses transcript if left blank)
                  </label>
                  <textarea
                    id="vc-text"
                    rows={3}
                    value={overrideText}
                    onChange={(e) => setOverrideText(e.target.value)}
                    placeholder="Automatically pulled from the recording's transcript…"
                    className="w-full px-3 py-2 rounded-lg bg-[#07090F] border border-slate-800 text-xs text-slate-100 placeholder:text-slate-500 focus:border-violet-500 focus:outline-none"
                  />
                </div>
              </div>
            )}

            {/* Pitch & Speed Sliders */}
            <div className="space-y-4 pt-3 border-t border-slate-800/80">
              <div>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <label htmlFor="vc-pitch" className="text-slate-300 font-medium">
                    Pitch shift
                  </label>
                  <span className="font-mono tabular-nums text-violet-300">
                    {pitchSemitones >= 0 ? `+${pitchSemitones}` : pitchSemitones} semitones
                  </span>
                </div>
                <input
                  id="vc-pitch"
                  type="range"
                  min={-12}
                  max={12}
                  step={0.5}
                  value={pitchSemitones}
                  onChange={(e) => setPitchSemitones(Number(e.target.value))}
                  className="studio-slider"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <label htmlFor="vc-speed" className="text-slate-300 font-medium">
                    Speed adjustment
                  </label>
                  <span className="font-mono tabular-nums text-violet-300">
                    {speed.toFixed(2)}x
                  </span>
                </div>
                <input
                  id="vc-speed"
                  type="range"
                  min={0.5}
                  max={2.0}
                  step={0.05}
                  value={speed}
                  onChange={(e) => setSpeed(Number(e.target.value))}
                  className="studio-slider"
                />
              </div>
            </div>

            {/* Permission Confirmation */}
            <label className="flex items-start gap-2.5 p-3 rounded-lg bg-[#07090F] border border-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={permissionConfirmed}
                onChange={(e) => setPermissionConfirmed(e.target.checked)}
                className="mt-0.5 accent-violet-500 w-4 h-4 rounded"
              />
              <span className="text-xs text-slate-300 leading-relaxed flex items-start gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                I confirm that I own this recording or have explicit permission to transform this voice.
              </span>
            </label>

            <button
              type="button"
              disabled={isTransforming || !permissionConfirmed}
              onClick={() => void handleTransform()}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white text-sm font-medium transition-colors"
            >
              {isTransforming ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Transforming Voice…
                </>
              ) : (
                <>
                  <SlidersHorizontal className="w-4 h-4" />
                  Transform &amp; Preview Voice
                </>
              )}
            </button>
          </div>

          {/* Preview Column */}
          <div className="lg:col-span-6 space-y-5">
            {selectedSource && (
              <div className="space-y-2">
                <h2 className="text-sm font-semibold text-slate-200">Original Audio</h2>
                <AudioPlayer
                  asset={selectedSource}
                  title={selectedSource.name}
                  subtitle={selectedSource.notes}
                  accentColor="#3B82F6"
                />
              </div>
            )}

            <div className="space-y-2">
              <h2 className="text-sm font-semibold text-slate-200">Transformed Result</h2>
              {resultAsset ? (
                <AudioPlayer
                  asset={resultAsset}
                  title={resultAsset.name}
                  subtitle={resultAsset.notes}
                  accentColor="#8B5CF6"
                />
              ) : (
                <div className="studio-surface rounded-xl p-10 text-center">
                  <SlidersHorizontal className="w-8 h-8 text-slate-600 mx-auto mb-2" />
                  <p className="text-sm text-slate-300 font-medium">No transformed preview yet</p>
                  <p className="text-xs text-slate-500 mt-1">
                    Choose a preset, confirm permission, and click Transform &amp; Preview Voice.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
