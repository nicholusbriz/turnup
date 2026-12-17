"use client";

import { usePlayer } from "./player-context";

function fmt(seconds: number) {
  if (!isFinite(seconds) || seconds < 0) return "0:00";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

const iconBtn =
  "flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-foreground transition-colors hover:bg-accent disabled:opacity-30";

export default function HeaderPlayer() {
  const { current, isPlaying, currentTime, duration, toggle, next, prev } =
    usePlayer();

  const parts = current
    ? [
        current.bpm ? `${current.bpm}` : null,
        current.key || null,
        current.title,
        current.artist || null,
      ].filter(Boolean)
    : [];

  const text = parts.join("  ·  ");
  const scrollDuration = `${Math.max(8, text.length * 0.35)}s`;

  return (
    <div className="ml-auto flex shrink-0 flex-col items-end gap-1">
      {/* Player controls row */}
      <div className="flex items-center gap-2">
        <span className="shrink-0 text-[10px] tabular-nums text-muted-foreground">
          {fmt(currentTime)}/{fmt(duration)}
        </span>
        <div className="flex items-center gap-0.5">
          <button onClick={prev} disabled={!current} aria-label="Previous track" className={iconBtn}>
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor">
              <path d="M6 6h2v12H6zm3.5 6 8.5 6V6z" />
            </svg>
          </button>
          <button
            onClick={toggle}
            disabled={!current}
            aria-label={isPlaying ? "Pause" : "Play"}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-30"
          >
            {isPlaying ? (
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor">
                <rect x="6" y="4" width="4" height="16" rx="1" />
                <rect x="14" y="4" width="4" height="16" rx="1" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" className="ml-0.5 h-4 w-4" fill="currentColor">
                <path d="M8 5v14l11-7z" />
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

      {/* Scrolling now-playing marquee below the player */}
      <div className="w-44 overflow-hidden sm:w-64">
        {current ? (
          <div
            className="marquee-track text-[11px] text-muted-foreground"
            style={{ animationDuration: scrollDuration }}
          >
            <span className="pr-8">{text}</span>
            <span className="pr-8">{text}</span>
          </div>
        ) : (
          <span className="block truncate text-[11px] text-muted-foreground/50">
            Atbriz FOMO Vibes
          </span>
        )}
      </div>
    </div>
  );
}
