import React, { useEffect, useRef, useState } from 'react';
import { Download, Pause, Play, Volume2, VolumeX } from 'lucide-react';
import { formatBytes, formatTime, type MediaAsset } from '../types.ts';
import { Waveform } from './Waveform.tsx';

interface AudioPlayerProps {
  asset: MediaAsset;
  title?: string;
  subtitle?: string;
  accentColor?: string;
  compact?: boolean;
  defaultVolume?: number;
  externalMuted?: boolean;
  onVolumeChange?: (vol: number) => void;
  onDownload?: (assetId: string, format: 'mp3' | 'wav') => void;
  showDownloads?: boolean;
  waveHeight?: number;
}

export const AudioPlayer: React.FC<AudioPlayerProps> = ({
  asset,
  title,
  subtitle,
  accentColor = '#8B5CF6',
  compact = false,
  defaultVolume = 1,
  externalMuted = false,
  onVolumeChange,
  onDownload,
  showDownloads = true,
  waveHeight,
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(asset.duration || 0);
  const [volume, setVolume] = useState(defaultVolume);
  const [muted, setMuted] = useState(externalMuted);

  useEffect(() => {
    setMuted(externalMuted);
    if (audioRef.current) audioRef.current.muted = externalMuted;
  }, [externalMuted]);

  useEffect(() => {
    setDuration(asset.duration || 0);
    setCurrentTime(0);
    setPlaying(false);
  }, [asset.id, asset.duration]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = Math.max(0, Math.min(1, volume));
    }
  }, [volume]);

  const togglePlay = async () => {
    const el = audioRef.current;
    if (!el) return;
    if (playing) {
      el.pause();
      setPlaying(false);
    } else {
      try {
        await el.play();
        setPlaying(true);
      } catch {
        setPlaying(false);
      }
    }
  };

  const handleSeek = (ratio: number) => {
    const el = audioRef.current;
    const dur = duration || el?.duration || 0;
    if (!el || dur <= 0) return;
    const target = ratio * dur;
    el.currentTime = target;
    setCurrentTime(target);
  };

  const handleVol = (val: number) => {
    setVolume(val);
    setMuted(val === 0);
    onVolumeChange?.(val);
    if (audioRef.current) {
      audioRef.current.volume = val;
      audioRef.current.muted = val === 0;
    }
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    if (audioRef.current) audioRef.current.muted = next;
  };

  const progress = duration > 0 ? currentTime / duration : 0;

  return (
    <div className={`studio-surface rounded-xl ${compact ? 'p-3.5' : 'p-5'}`}>
      <audio
        ref={audioRef}
        src={asset.urlMp3}
        preload="metadata"
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setDuration(d);
        }}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onEnded={() => {
          setPlaying(false);
          setCurrentTime(0);
        }}
        onPause={() => setPlaying(false)}
        onPlay={() => setPlaying(true)}
      />

      {(title || subtitle || showDownloads) && (
        <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
          <div className="min-w-0">
            {title && (
              <h4 className="text-sm font-semibold text-slate-100 truncate">{title}</h4>
            )}
            {subtitle && (
              <p className="text-xs text-slate-400 mt-0.5 truncate">{subtitle}</p>
            )}
          </div>
          {showDownloads && (
            <div className="flex items-center gap-2 shrink-0">
              <a
                href={asset.downloadUrlMp3}
                onClick={() => onDownload?.(asset.id, 'mp3')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-slate-800/80 hover:bg-slate-700 border border-slate-700/70 rounded-lg transition-colors whitespace-nowrap shrink-0"
                title={`Download MP3 (${formatBytes(asset.sizeMp3)})`}
              >
                <Download className="w-3.5 h-3.5" />
                MP3
              </a>
              <a
                href={asset.downloadUrlWav}
                onClick={() => onDownload?.(asset.id, 'wav')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-slate-800/80 hover:bg-slate-700 border border-slate-700/70 rounded-lg transition-colors whitespace-nowrap shrink-0"
                title={`Download WAV (${formatBytes(asset.sizeWav)})`}
              >
                <Download className="w-3.5 h-3.5" />
                WAV
              </a>
            </div>
          )}
        </div>
      )}

      <div className="flex items-center gap-3.5">
        <button
          type="button"
          onClick={togglePlay}
          aria-label={playing ? 'Pause audio' : 'Play audio'}
          className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 text-white transition-transform active:scale-95 hover:brightness-110"
          style={{ backgroundColor: accentColor }}
        >
          {playing ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
        </button>

        <div className="flex-1 min-w-0">
          <Waveform
            peaks={asset.waveform}
            progress={progress}
            height={waveHeight ?? (compact ? 36 : 48)}
            accentColor={accentColor}
            onSeek={handleSeek}
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 mt-3 pt-2.5 border-t border-slate-800/80">
        <div className="flex items-center gap-2 font-mono text-xs text-slate-400 tabular-nums">
          <span className="text-slate-200">{formatTime(currentTime)}</span>
          <span aria-hidden="true">/</span>
          <span>{formatTime(duration)}</span>
          <span aria-hidden="true" className="text-slate-700">·</span>
          <span>{asset.channels >= 2 ? 'Stereo' : 'Mono'}</span>
          <span aria-hidden="true" className="text-slate-700">·</span>
          <span>{(asset.sampleRate / 1000).toFixed(1)} kHz</span>
        </div>

        <div className="flex items-center gap-2 w-32">
          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            className="text-slate-400 hover:text-slate-200 transition-colors p-1"
          >
            {muted || volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={muted ? 0 : volume}
            onChange={(e) => handleVol(Number(e.target.value))}
            aria-label="Volume"
            className="studio-slider"
          />
        </div>
      </div>
    </div>
  );
};
