"use client";

import { usePlayer } from "./player-context";

function fmt(seconds: number) {
  if (!isFinite(seconds) || seconds < 0) return "0:00";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

const iconBtn =
  "flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-foreground transition-all duration-200 hover:bg-accent hover:scale-105 disabled:opacity-30 disabled:hover:scale-100";

export default function HeaderPlayer() {
  const { current, isPlaying, currentTime, duration, progress, toggle, next, prev, seek } =
    usePlayer();

  const parts = current
    ? [
        current.bpm ? `${current.bpm} BPM` : null,
        current.key || null,
        current.title,
        current.artist || null,
      ].filter(Boolean)
    : [];

  const text = parts.join("  ·  ");
  const scrollDuration = `${Math.max(8, text.length * 0.35)}s`;

  return (
    <div className="ml-auto flex shrink-0 flex-col items-end gap-2 w-64 sm:w-80">
      {/* Track info with marquee */}
      <div className="w-full overflow-hidden">
        {current ? (
          <div
            className="marquee-track text-xs font-medium text-foreground"
            style={{ animationDuration: scrollDuration }}
          >
            <span className="pr-8">{text}</span>
            <span className="pr-8">{text}</span>
          </div>
        ) : (
          <span className="block truncate text-xs text-muted-foreground/60 font-medium">
            Atbriz Vibes
          </span>
        )}
      </div>

      {/* Progress bar */}
      {current && (
        <div className="w-full flex items-center gap-2">
          <span className="text-[10px] tabular-nums text-muted-foreground w-10 text-right">
            {fmt(currentTime)}
          </span>
          <div
            className="flex-1 h-1.5 bg-muted rounded-full cursor-pointer group relative overflow-hidden"
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const fraction = (e.clientX - rect.left) / rect.width;
              seek(fraction);
            }}
          >
            <div
              className="h-full bg-gradient-to-r from-primary to-primary/80 rounded-full transition-all duration-100 ease-out"
              style={{ width: `${progress * 100}%` }}
            />
            <div
              className="absolute top-1/2 -translate-y-1/2 h-3 w-3 bg-primary rounded-full shadow-lg opacity-0 group-hover:opacity-100 transition-opacity"
              style={{ left: `${progress * 100}%`, transform: 'translate(-50%, -50%)' }}
            />
          </div>
          <span className="text-[10px] tabular-nums text-muted-foreground w-10">
            {fmt(duration)}
          </span>
        </div>
      )}

      {/* Player controls */}
      <div className="flex items-center gap-1.5">
        <button onClick={prev} disabled={!current} aria-label="Previous track" className={iconBtn}>
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor">
            <path d="M6 6h2v12H6zm3.5 6 8.5 6V6z" />
          </svg>
        </button>
        <button
          onClick={toggle}
          disabled={!current}
          aria-label={isPlaying ? "Pause" : "Play"}
          className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-primary to-primary/80 text-primary-foreground transition-all duration-200 hover:scale-105 hover:shadow-lg hover:shadow-primary/25 disabled:opacity-30 disabled:hover:scale-100"
        >
          {isPlaying ? (
            <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="currentColor">
              <rect x="5" y="4" width="5" height="16" rx="1" />
              <rect x="14" y="4" width="5" height="16" rx="1" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" className="ml-0.5 h-4.5 w-4.5" fill="currentColor">
              <path d="M7 4v16l13-8z" />
            </svg>
          )}
        </button>
        <button onClick={next} disabled={!current} aria-label="Next track" className={iconBtn}>
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor">
            <path d="M16 6h2v12h-2zM6 18l8.5-6L6 6z" />
          </svg>
        </button>
      </div>
    </div>
  );
}
