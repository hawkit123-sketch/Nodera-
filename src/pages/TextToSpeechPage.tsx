import React, { useMemo, useState } from 'react';
import { Loader2, Mic, RefreshCw, Sparkles } from 'lucide-react';
import {
  LANGUAGE_OPTIONS,
  SPEAKING_STYLES,
  VOICE_OPTIONS,
  formatTime,
  type MediaAsset,
  type StudioState,
} from '../types.ts';
import { generateSpeech } from '../api.ts';
import { AudioPlayer } from '../components/AudioPlayer.tsx';

interface TextToSpeechPageProps {
  state: StudioState;
  onStateChange: (state: StudioState) => void;
  onToast: (type: 'success' | 'error' | 'info', title: string, message?: string) => void;
}

export const TextToSpeechPage: React.FC<TextToSpeechPageProps> = ({
  state,
  onStateChange,
  onToast,
}) => {
  const [title, setTitle] = useState('');
  const [text, setText] = useState(
    'Welcome to VoiceCraft. Type or paste any script here to generate natural, studio-ready speech with your choice of voice, accent, emotion, pacing, and pitch.'
  );
  const [voiceId, setVoiceId] = useState(state.settings.defaultVoiceId || 'kore');
  const [genderFilter, setGenderFilter] = useState<'all' | 'Female' | 'Male'>('all');
  const [language, setLanguage] = useState(state.settings.defaultLanguage || 'en-US');
  const [styleId, setStyleId] = useState('natural');
  const [speed, setSpeed] = useState(1.0);
  const [pitch, setPitch] = useState(0);
  const [volume, setVolume] = useState(1.0);
  const [isGenerating, setIsGenerating] = useState(false);
  const [currentAsset, setCurrentAsset] = useState<MediaAsset | null>(() => {
    return state.assets.find((a) => a.category === 'tts') ?? null;
  });

  const ttsHistory = useMemo(
    () => state.assets.filter((a) => a.category === 'tts'),
    [state.assets]
  );

  const filteredVoices = useMemo(
    () =>
      VOICE_OPTIONS.filter((v) =>
        genderFilter === 'all' ? true : v.gender === genderFilter
      ),
    [genderFilter]
  );

  const selectedVoice = VOICE_OPTIONS.find((v) => v.id === voiceId) ?? VOICE_OPTIONS[0];

  const handleGenerate = async () => {
    if (!text.trim()) {
      onToast('error', 'Enter text first', 'Type or paste a script before generating speech.');
      return;
    }
    setIsGenerating(true);
    try {
      const res = await generateSpeech({
        text: text.trim(),
        voiceId,
        language,
        styleId,
        speed,
        pitchSemitones: pitch,
        volume,
        title: title.trim() || undefined,
      });
      onStateChange(res.state);
      setCurrentAsset(res.asset);
      onToast(
        'success',
        'Speech generated',
        `${selectedVoice.name} · ${formatTime(res.asset.duration)} ready to preview and download.`
      );
    } catch (err) {
      onToast(
        'error',
        'Generation failed',
        err instanceof Error ? err.message : 'Unable to generate speech right now.'
      );
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="space-y-6 animate-vc-in">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold text-white tracking-tight">
            Text to Speech
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Convert written text into natural speech, tune delivery controls, preview, and download in MP3 or WAV.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setSpeed(1.0);
            setPitch(0);
            setVolume(1.0);
            setStyleId('natural');
          }}
          className="px-3.5 py-2 text-xs font-medium text-slate-300 bg-slate-800/80 hover:bg-slate-700 border border-slate-700/70 rounded-lg transition-colors whitespace-nowrap"
        >
          Reset Audio Controls
        </button>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Left: Script Editor + Preview Player */}
        <div className="lg:col-span-7 space-y-5">
          <div className="studio-surface rounded-xl p-5 space-y-4">
            <div>
              <label htmlFor="tts-title" className="block text-xs font-medium text-slate-400 mb-1.5">
                Recording title (optional)
              </label>
              <input
                id="tts-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Product Intro Narration"
                className="w-full px-3.5 py-2 rounded-lg bg-[#07090F] border border-slate-800 text-sm text-white placeholder:text-slate-500 focus:border-violet-500 focus:outline-none"
              />
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label htmlFor="tts-script" className="text-xs font-medium text-slate-400">
                  Script text
                </label>
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  {text.length} / 5000
                </span>
              </div>
              <textarea
                id="tts-script"
                rows={8}
                maxLength={5000}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Type or paste your text here..."
                className="w-full px-4 py-3 rounded-lg bg-[#07090F] border border-slate-800 text-sm sm:text-[15px] leading-relaxed text-slate-100 placeholder:text-slate-500 focus:border-violet-500 focus:outline-none resize-y"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                <span className="text-slate-200 font-medium">{selectedVoice.name}</span>
                <span aria-hidden="true">·</span>
                <span>{selectedVoice.gender}</span>
                <span aria-hidden="true">·</span>
                <span>{LANGUAGE_OPTIONS.find((l) => l.code === language)?.label}</span>
              </div>

              <div className="flex items-center gap-2.5">
                {currentAsset && (
                  <button
                    type="button"
                    disabled={isGenerating}
                    onClick={handleGenerate}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-100 border border-slate-700/70 text-sm font-medium transition-colors whitespace-nowrap"
                  >
                    <RefreshCw className="w-4 h-4" />
                    Regenerate
                  </button>
                )}
                <button
                  type="button"
                  disabled={isGenerating || !text.trim()}
                  onClick={handleGenerate}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white text-sm font-medium transition-colors whitespace-nowrap"
                >
                  {isGenerating ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Generating…
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      Generate Speech
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          {currentAsset ? (
            <div className="space-y-2">
              <h2 className="text-sm font-semibold text-slate-200">Preview &amp; Download</h2>
              <AudioPlayer
                asset={currentAsset}
                title={currentAsset.name}
                subtitle={currentAsset.notes}
                accentColor="#8B5CF6"
              />
            </div>
          ) : (
            <div className="studio-surface rounded-xl p-8 text-center">
              <Mic className="w-8 h-8 text-slate-600 mx-auto mb-2" />
              <p className="text-sm text-slate-300 font-medium">Ready to synthesize your voice</p>
              <p className="text-xs text-slate-500 mt-1">
                Click Generate Speech to preview the audio waveform and download MP3 or WAV.
              </p>
            </div>
          )}

          {/* Previous Generated Recordings */}
          {ttsHistory.length > 0 && (
            <div className="space-y-3 pt-2">
              <h2 className="text-sm font-semibold text-slate-200">
                Recent Generated Recordings ({ttsHistory.length})
              </h2>
              <div className="space-y-3">
                {ttsHistory.slice(0, 6).map((item) => {
                  const linkedProject = state.projects.find((p) => p.id === item.projectId);
                  return (
                    <div key={item.id} className="space-y-1.5">
                      <AudioPlayer
                        asset={item}
                        title={item.name}
                        subtitle={item.notes}
                        compact
                        accentColor="#3B82F6"
                      />
                      {linkedProject && (
                        <button
                          type="button"
                          onClick={() => {
                            setTitle(linkedProject.title);
                            setText(linkedProject.fullTranscript);
                            setCurrentAsset(item);
                            onToast('info', 'Loaded into editor', 'Edit the text and click Generate Speech to record a new version.');
                          }}
                          className="text-xs text-violet-400 hover:text-violet-300 pl-1"
                        >
                          Edit text &amp; generate new recording
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Right: Voice, Accent, Style & Acoustic Sliders */}
        <div className="lg:col-span-5 studio-surface rounded-xl p-5 space-y-6">
          <div>
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2 className="text-sm font-semibold text-white">Voice Selection</h2>
              <div className="inline-flex items-center gap-0.5 p-0.5 bg-[#07090F] border border-slate-800 rounded-md">
                {(['all', 'Female', 'Male'] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setGenderFilter(g)}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors ${
                      genderFilter === g
                        ? 'bg-[#172038] text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {g === 'all' ? 'All' : g}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 max-h-[260px] overflow-y-auto pr-1">
              {filteredVoices.map((v) => {
                const active = v.id === voiceId;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setVoiceId(v.id)}
                    className={`text-left p-3 rounded-lg border transition-colors ${
                      active
                        ? 'bg-[#1A1634] border-violet-500/70'
                        : 'bg-[#07090F] border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-sm font-semibold text-white">{v.name}</span>
                      <span className="text-[11px] text-slate-400">{v.gender}</span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1 line-clamp-2 leading-snug">
                      {v.tone}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-4 pt-4 border-t border-slate-800/80">
            <div>
              <label htmlFor="tts-language" className="block text-xs font-medium text-slate-400 mb-1.5">
                Language &amp; Accent
              </label>
              <select
                id="tts-language"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#07090F] border border-slate-800 text-sm text-slate-100 focus:border-violet-500 focus:outline-none"
              >
                {LANGUAGE_OPTIONS.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label} — {l.accentHint}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="tts-style" className="block text-xs font-medium text-slate-400 mb-1.5">
                Speaking Style &amp; Emotion
              </label>
              <select
                id="tts-style"
                value={styleId}
                onChange={(e) => setStyleId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#07090F] border border-slate-800 text-sm text-slate-100 focus:border-violet-500 focus:outline-none"
              >
                {SPEAKING_STYLES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-5 pt-4 border-t border-slate-800/80">
            <div>
              <div className="flex items-center justify-between text-xs mb-2">
                <label htmlFor="tts-speed" className="text-slate-300 font-medium">
                  Speed
                </label>
                <span className="font-mono tabular-nums text-violet-300">{speed.toFixed(2)}x</span>
              </div>
              <input
                id="tts-speed"
                type="range"
                min={0.5}
                max={2.0}
                step={0.05}
                value={speed}
                onChange={(e) => setSpeed(Number(e.target.value))}
                className="studio-slider"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-2">
                <label htmlFor="tts-pitch" className="text-slate-300 font-medium">
                  Pitch
                </label>
                <span className="font-mono tabular-nums text-violet-300">
                  {pitch >= 0 ? `+${pitch}` : pitch} st
                </span>
              </div>
              <input
                id="tts-pitch"
                type="range"
                min={-12}
                max={12}
                step={0.5}
                value={pitch}
                onChange={(e) => setPitch(Number(e.target.value))}
                className="studio-slider"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-2">
                <label htmlFor="tts-volume" className="text-slate-300 font-medium">
                  Volume
                </label>
                <span className="font-mono tabular-nums text-violet-300">
                  {Math.round(volume * 100)}%
                </span>
              </div>
              <input
                id="tts-volume"
                type="range"
                min={0.2}
                max={2.0}
                step={0.05}
                value={volume}
                onChange={(e) => setVolume(Number(e.target.value))}
                className="studio-slider"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
