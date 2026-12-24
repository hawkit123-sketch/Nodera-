import React, { useRef } from 'react';

interface WaveformProps {
  peaks: number[];
  progress: number; // 0 to 1
  height?: number;
  accentColor?: string;
  onSeek?: (ratio: number) => void;
  className?: string;
}

export const Waveform: React.FC<WaveformProps> = ({
  peaks,
  progress,
  height = 48,
  accentColor = '#8B5CF6',
  onSeek,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const bars = peaks && peaks.length > 0 ? peaks : new Array(64).fill(0.16);
  const clampedProgress = Math.max(0, Math.min(1, progress || 0));

  const handlePointer = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!onSeek || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    onSeek(ratio);
  };

  return (
    <div
      ref={containerRef}
      role={onSeek ? 'slider' : undefined}
      aria-label="Audio waveform scrubber"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clampedProgress * 100)}
      tabIndex={onSeek ? 0 : undefined}
      onClick={handlePointer}
      onKeyDown={(e) => {
        if (!onSeek) return;
        if (e.key === 'ArrowRight') onSeek(Math.min(1, clampedProgress + 0.05));
        if (e.key === 'ArrowLeft') onSeek(Math.max(0, clampedProgress - 0.05));
      }}
      style={{ height: `${height}px` }}
      className={`relative flex items-center gap-[2px] w-full select-none ${
        onSeek ? 'cursor-pointer group' : ''
      } ${className}`}
    >
      {bars.map((amp, i) => {
        const barRatio = i / Math.max(1, bars.length - 1);
        const played = barRatio <= clampedProgress;
        const barHeightPct = Math.max(12, Math.min(100, Math.round(amp * 100)));
        return (
          <div
            key={i}
            style={{
              height: `${barHeightPct}%`,
              backgroundColor: played ? accentColor : 'rgba(148, 163, 184, 0.25)',
            }}
            className={`flex-1 rounded-[2px] transition-colors duration-100 ${
              onSeek ? 'group-hover:opacity-95' : ''
            }`}
          />
        );
      })}
      {onSeek && (
        <div
          style={{ left: `${clampedProgress * 100}%` }}
          className="pointer-events-none absolute top-0 bottom-0 w-[1.5px] bg-white/80"
        />
      )}
    </div>
  );
};
