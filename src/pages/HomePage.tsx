import React from 'react';
import {
  ArrowRight,
  AudioLines,
  Download,
  FileAudio,
  Layers,
  Mic,
  SlidersHorizontal,
  Users,
  Video,
} from 'lucide-react';
import type { AppPage, StudioState } from '../types.ts';

interface HomePageProps {
  state: StudioState;
  onNavigate: (page: AppPage) => void;
}

export const HomePage: React.FC<HomePageProps> = ({ state, onNavigate }) => {
  const workflowCards: Array<{
    page: AppPage;
    title: string;
    description: string;
    icon: React.FC<{ className?: string }>;
  }> = [
    {
      page: 'tts',
      title: 'Text to Speech',
      description:
        'Write or paste scripts, pick natural male and female voices, adjust language, accent, emotion, speed, and pitch, then download MP3 or WAV.',
      icon: Mic,
    },
    {
      page: 'video-to-text',
      title: 'Video to Text & Voice',
      description:
        'Upload MP4, MOV, screen recordings, MP3, or WAV files. Extract original audio and generate punctuated transcripts synced with playback.',
      icon: Video,
    },
    {
      page: 'speakers',
      title: 'Speaker Detection',
      description:
        'Automatically separates speaking turns by speaker number with acoustic voice traits, renameable labels, and individual audio clips.',
      icon: Users,
    },
    {
      page: 'separation',
      title: 'Voice Separation',
      description:
        'Split recordings into speaker stems, all-speakers vocal focus, background music, residual noise, and denoised broadcast speech.',
      icon: Layers,
    },
    {
      page: 'voice-changer',
      title: 'Voice Changer',
      description:
        'Transform recordings or detected speaker voices with pitch/formant presets or full accent and style re-synthesis.',
      icon: SlidersHorizontal,
    },
    {
      page: 'downloads',
      title: 'Download Center',
      description:
        'Preview every generated, extracted, separated, and transformed recording side by side before exporting in MP3 or WAV.',
      icon: Download,
    },
  ];

  return (
    <div className="space-y-12 animate-vc-in">
      {/* Hero Split Section */}
      <section className="relative overflow-hidden rounded-2xl border border-slate-800/80 bg-[#0B1020]">
        <div className="grid lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-6 p-7 sm:p-10 lg:p-12 flex flex-col justify-center">
            <p className="text-xs font-medium tracking-wide text-violet-400 mb-3">
              Studio Audio &amp; Voice Suite
            </p>
            <h1 className="text-3xl sm:text-4xl lg:text-[2.75rem] font-semibold tracking-tight text-white leading-[1.12] max-w-xl">
              Generate, transcribe, separate, and shape every voice in one workspace.
            </h1>
            <p className="mt-4 text-sm sm:text-base text-slate-300 leading-relaxed max-w-lg">
              VoiceCraft combines natural speech synthesis, synchronized video transcription,
              multi-speaker extraction, stem separation, and studio voice transformation with
              real server-side audio processing. Free to access with no sign-up barrier.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('tts')}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0"
              >
                Open Text to Speech
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('video-to-text')}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-100 border border-slate-700/70 text-sm font-medium transition-colors whitespace-nowrap shrink-0"
              >
                Upload Video or Audio
              </button>
            </div>
            <div className="mt-8 pt-6 border-t border-slate-800/80 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-400">
              <span>MP3 &amp; WAV audio exports</span>
              <span aria-hidden="true">·</span>
              <span>TXT, SRT &amp; DOCX transcripts</span>
              <span aria-hidden="true">·</span>
              <span>Synchronized playback</span>
            </div>
          </div>

          <div className="lg:col-span-6 relative min-h-[260px] lg:min-h-[420px] bg-[#07090F]">
            <img
              src="/src/assets/images/hero_studio_console_1798096889308.jpg"
              alt="VoiceCraft dark acoustic mastering studio desk"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t lg:bg-gradient-to-r from-[#0B1020] via-[#0B1020]/30 to-transparent" />
          </div>
        </div>
      </section>

      {/* Live Workspace Totals */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Generated speeches', value: state.stats.totalGenerated, icon: AudioLines },
          { label: 'Uploaded media', value: state.stats.totalUploaded, icon: Video },
          { label: 'Processed audio files', value: state.stats.totalExtracted, icon: FileAudio },
          { label: 'Completed exports', value: state.stats.totalDownloads, icon: Download },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.label} className="studio-surface rounded-xl p-5 flex items-start justify-between gap-3">
              <div>
                <p className="text-xs text-slate-400">{item.label}</p>
                <p className="mt-2 text-2xl font-semibold text-white tabular-nums font-mono">
                  {item.value}
                </p>
              </div>
              <Icon className="w-4 h-4 text-slate-500 shrink-0 mt-1" />
            </div>
          );
        })}
      </section>

      {/* Core Workspaces */}
      <section>
        <div className="flex items-end justify-between gap-4 mb-5">
          <div>
            <h2 className="text-xl sm:text-2xl font-semibold text-white tracking-tight">
              Studio Workspaces
            </h2>
            <p className="text-sm text-slate-400 mt-1">
              Every tool runs real audio encoding, synthesis, or transcript extraction on the server.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="text-xs font-medium text-blue-400 hover:text-blue-300 transition-colors whitespace-nowrap shrink-0"
          >
            View Dashboard
          </button>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {workflowCards.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.page}
                type="button"
                onClick={() => onNavigate(card.page)}
                className="group text-left studio-surface hover:bg-[#131B30] hover:border-violet-500/40 rounded-xl p-5 transition-colors flex flex-col h-full"
              >
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div className="w-9 h-9 rounded-lg bg-[#172038] text-violet-300 flex items-center justify-center">
                    <Icon className="w-4 h-4" />
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-600 group-hover:text-violet-400 transition-colors" />
                </div>
                <h3 className="text-base font-semibold text-slate-100">{card.title}</h3>
                <p className="mt-1.5 text-sm text-slate-400 leading-relaxed flex-1">
                  {card.description}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Editorial Feature Spotlights */}
      <section className="grid lg:grid-cols-2 gap-6">
        <div className="studio-surface rounded-2xl overflow-hidden flex flex-col">
          <div className="relative h-52 sm:h-60 bg-[#07090F]">
            <img
              src="/src/assets/images/feature_speaker_studio_1798096888687.jpg"
              alt="Two hosts speaking across studio broadcast microphones"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0E1424] via-transparent to-transparent" />
          </div>
          <div className="p-6 flex-1 flex flex-col">
            <h3 className="text-lg font-semibold text-white">
              Multi-Speaker Transcription &amp; Isolation
            </h3>
            <p className="mt-2 text-sm text-slate-400 leading-relaxed flex-1">
              Detect Speaker 1, Speaker 2, and additional voices with anonymous acoustic traits
              only—never real-world identity guessing. Rename labels, filter spoken sentences, and
              export every speaker&apos;s individual clip in MP3 or WAV.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('speakers')}
              className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-violet-400 hover:text-violet-300 w-fit"
            >
              Go to Speaker Detection
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="studio-surface rounded-2xl overflow-hidden flex flex-col">
          <div className="relative h-52 sm:h-60 bg-[#07090F]">
            <img
              src="/src/assets/images/feature_audio_mixer_1798096891854.jpg"
              alt="Precision matte-black digital audio mixer console"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0E1424] via-transparent to-transparent" />
          </div>
          <div className="p-6 flex-1 flex flex-col">
            <h3 className="text-lg font-semibold text-white">
              Honest Track Separation &amp; Voice Shaping
            </h3>
            <p className="mt-2 text-sm text-slate-400 leading-relaxed flex-1">
              Separate stereo music via mid-side cancellation, strip room noise with FFT
              filtering, and reshape voices with formant-preserving pitch shifting or AI
              re-synthesis—with clear notes whenever overlapping dialogue limits separation.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('separation')}
              className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-blue-400 hover:text-blue-300 w-fit"
            >
              Open Voice Separation
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
