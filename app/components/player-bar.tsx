"use client";

import { useEffect, useRef, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import { usePlayer } from "./player-context";

function fmt(seconds: number) {
  if (!isFinite(seconds) || seconds < 0) return "0:00";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

/* Seconds of audio scrubbed per full hand revolution of the platter */
const SCRUB_SECONDS_PER_REV = 8;
/* Seconds of audio jogged per mouse-wheel notch */
const WHEEL_SECONDS_PER_NOTCH = 1.5;
/* Idle window after which wheel scrubbing re-syncs to true playhead */
const WHEEL_RESET_MS = 350;
const RING_CIRCUMFERENCE = 2 * Math.PI * 48;

/* ────────────────────────────────────────────────────────────────────────
   Turntable deck: spinning platter, gold label, progress ring, tonearm.
   Dragging the record scrubs audio like nudging a real platter.
────────────────────────────────────────────────────────────────────────── */
function Turntable() {
  const { current, isPlaying, progress, duration, currentTime, seek, toggle } = usePlayer();

  const platterRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ startX: number; startY: number; startTime: number } | null>(null);
  const scrubbedRef = useRef(false);

  /* Latest playback state for the native wheel listener */
  const stateRef = useRef({ currentTime: 0, duration: 0, has: false });
  stateRef.current = { currentTime, duration, has: !!current };

  /* Accumulated wheel-scrub position + debounce timer */
  const wheelTimeRef = useRef<number | null>(null);
  const wheelTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const el = platterRef.current;
    if (!el) return;

    const onWheel = (e: WheelEvent) => {
      const { currentTime: t, duration: d, has } = stateRef.current;
      if (!has || !d) return;
      e.preventDefault();

      /* Continue from the last jogged position while wheeling fast */
      const base = wheelTimeRef.current ?? t;
      const notches = e.deltaY / 100;
      const target = Math.min(
        Math.max(base + notches * WHEEL_SECONDS_PER_NOTCH, 0),
        Math.max(d - 0.05, 0)
      );
      wheelTimeRef.current = target;
      seek(target / d);

      /* Re-sync to the real playhead once the wheel goes idle */
      if (wheelTimerRef.current) clearTimeout(wheelTimerRef.current);
      wheelTimerRef.current = setTimeout(() => {
        wheelTimeRef.current = null;
      }, WHEEL_RESET_MS);
    };

    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      el.removeEventListener("wheel", onWheel);
      if (wheelTimerRef.current) clearTimeout(wheelTimerRef.current);
    };
  }, [seek]);

  const angleAt = (x: number, y: number) => {
    const el = platterRef.current;
    if (!el) return 0;
    const r = el.getBoundingClientRect();
    return Math.atan2(y - (r.top + r.height / 2), x - (r.left + r.width / 2));
  };

  const onPointerDown = (e: ReactPointerEvent) => {
    if (!current || !duration) return;
    scrubbedRef.current = false;
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    dragRef.current = { startX: e.clientX, startY: e.clientY, startTime: currentTime };
  };

  const onPointerMove = (e: ReactPointerEvent) => {
    const d = dragRef.current;
    if (!d || !duration) return;

    const startAngle = angleAt(d.startX, d.startY);
    const nowAngle = angleAt(e.clientX, e.clientY);
    let delta = nowAngle - startAngle;
    if (delta > Math.PI) delta -= 2 * Math.PI;
    if (delta < -Math.PI) delta += 2 * Math.PI;

    if (Math.abs(delta) > 0.05) scrubbedRef.current = true;

    const scrubbed = d.startTime + (delta / (2 * Math.PI)) * SCRUB_SECONDS_PER_REV;
    const clamped = Math.min(Math.max(scrubbed, 0), Math.max(duration - 0.05, 0));
    seek(clamped / duration);
  };

  const onPointerUp = () => {
    dragRef.current = null;
  };

  /* Tonearm sweep: travels from outer groove to center as track progresses */
  const armRotation = -18 + progress * 26;

  /* Center label content */
  const labelTop = current?.bpm != null ? `${current.bpm}` : "AT";
  const labelBottom = current?.key || "BRIZ";

  return (
    <div className={`relative shrink-0 ${isPlaying ? "deck-live" : ""}`} style={{ width: "var(--deck-size)", height: "var(--deck-size)" }}>

      {/* Progress ring */}
      <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full -rotate-90 pointer-events-none z-20">
        <circle cx="50" cy="50" r="48" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="2" />
        {current && (
          <circle
            cx="50"
            cy="50"
            r="48"
            fill="none"
            stroke="var(--primary)"
            strokeWidth="2"
            strokeLinecap="round"
            strokeDasharray={RING_CIRCUMFERENCE}
            strokeDashoffset={RING_CIRCUMFERENCE * (1 - progress)}
            style={{ transition: "stroke-dashoffset 0.15s linear" }}
          />
        )}
      </svg>

      {/* Platter — drag to scrub */}
      <div
        ref={platterRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onClick={() => {
          /* Tap the label to toggle play/pause — but not after a scrub drag */
          if (scrubbedRef.current) {
            scrubbedRef.current = false;
            return;
          }
          if (current) toggle();
        }}
        title="Scroll or drag to scratch · click to play/pause"
        className={`vinyl-platter platter-scrub select-none absolute inset-1.5 rounded-full ${current ? "" : "opacity-80"}`}
      >
        {/* Spinning layer: grooves + label rotate together */}
        <div className={`absolute inset-0 rounded-full overflow-hidden ${current ? "vinyl-spin" : ""} ${isPlaying ? "" : "vinyl-paused"}`}>

          {/* Grooves sheen */}
          <div className="absolute inset-[18%] rounded-full"
            style={{ background: "radial-gradient(circle, transparent 55%, rgba(255,255,255,0.05) 56%, transparent 70%)" }}
          />

          {/* Gold record label */}
          <div className="vinyl-label absolute inset-[31%] overflow-hidden rounded-full flex flex-col items-center justify-center leading-none">
            {/* Drifting sheen across the gold label */}
            <span className="label-sheen pointer-events-none absolute inset-y-0 w-1/2 bg-linear-to-r from-transparent via-white/35 to-transparent" />
            <span className="text-[8px] sm:text-[10px] font-extrabold text-primary-foreground tabular-nums">
              {labelTop}
            </span>
            <span className="text-[6px] sm:text-[7px] font-bold text-primary-foreground/80 tracking-widest">
              {labelBottom}
            </span>
          </div>

          {/* Spindle */}
          <div className="vinyl-spindle absolute left-1/2 top-1/2 h-1.5 w-1.5 rounded-full -translate-x-1/2 -translate-y-1/2 z-10" />
        </div>
      </div>

      {/* Tonearm */}
      {current && (
        <div className="absolute -top-2 -right-2 z-30 pointer-events-none hidden sm:block">
          {/* Pivot */}
          <div className="h-2.5 w-2.5 rounded-full bg-muted-foreground/60 ring-1 ring-foreground/10" />
          {/* Arm tube */}
          <div
            className="vinyl-arm absolute left-1/2 top-1 h-[calc(var(--deck-size)*0.62)] w-0.75 -translate-x-1/2 rounded-full bg-linear-to-b from-zinc-400 to-zinc-600"
            style={{ transform: `translateX(-50%) rotate(${armRotation}deg)`, transition: "transform 0.3s linear" }}
          >
            {/* Headshell */}
            <div className="absolute bottom-0 left-1/2 h-2.5 w-2 -translate-x-1/2 rounded-xs bg-zinc-300 shadow" />
            {/* Cartridge tip */}
            <div className="absolute -bottom-1 left-1/2 h-1.5 w-0.5 -translate-x-1/2 bg-primary" />
          </div>
        </div>
      )}
    </div>
  );
}

/* ────────────────────────────────────────────────────────────────────────
   Player bar: deck + track info timeline + transport controls
────────────────────────────────────────────────────────────────────────── */
export default function PlayerBar() {
  const { current, isPlaying, currentTime, duration, progress, toggle, next, prev, seek } =
    usePlayer();

  /* Marquee text */
  const parts = current
    ? [
      current.bpm ? `${current.bpm} BPM` : null,
      current.key || null,
      current.title,
      current.artist || null,
    ].filter(Boolean)
    : [];
  const text = parts.join("  ·  ");
  const scrollDuration = `${Math.max(8, text.length * 0.32)}s`;

  return (
    <div
      className="flex items-center gap-3 bg-sidebar px-3 md:px-6"
      style={{ height: "var(--player-height)", "--deck-size": "calc(var(--player-height) - 18px)" } as CSSProperties}
    >

      {/* ── Turntable deck (left) ────────────────────────────────────── */}
      <Turntable />

      {/* ── Track info + timeline (center, flexible) ──────────────────── */}
      <div className="flex flex-1 flex-col gap-2 min-w-0">
        {/* Track name marquee */}
        <div className="h-6 overflow-hidden">
          {current ? (
            <div
              className={`marquee-track text-sm font-semibold leading-6 text-foreground ${isPlaying ? "text-primary text-glow" : ""}`}
              style={{ animationDuration: scrollDuration }}
            >
              <span className="pr-10">{text}</span>
              <span className="pr-10">{text}</span>
              <span className="pr-10">{text}</span>
            </div>
          ) : (
            <span className="block text-sm leading-6 text-muted-foreground/60 font-medium">
              No track on the deck — pick one to spin
            </span>
          )}
        </div>

        {/* Timeline */}
        <div className="flex items-center gap-2">
          <span className="text-[10px] tabular-nums text-muted-foreground w-8 text-right shrink-0">
            {current ? fmt(currentTime) : "0:00"}
          </span>

          <div
            className="relative flex-1 h-1 rounded-full bg-muted cursor-pointer group"
            onClick={(e) => {
              if (!current) return;
              const rect = e.currentTarget.getBoundingClientRect();
              seek((e.clientX - rect.left) / rect.width);
            }}
          >
            {/* Grooved timeline look */}
            <div
              className="absolute inset-0 rounded-full opacity-40"
              style={{
                background:
                  "repeating-linear-gradient(90deg, transparent 0 3px, rgba(255,255,255,0.25) 3px 4px)",
                maskImage: "linear-gradient(90deg, black, transparent)",
                WebkitMaskImage: "linear-gradient(90deg, black, transparent)",
              }}
            />
            {/* Fill */}
            <div
              className="h-full rounded-full bg-linear-to-r from-primary to-primary/70 transition-all duration-100"
              style={{ width: current ? `${progress * 100}%` : "0%" }}
            />
            {/* Thumb styled as a mini fader cap */}
            {current && (
              <div
                className="absolute top-1/2 h-3 w-1.5 rounded-xs bg-primary shadow-md opacity-0 group-hover:opacity-100 transition-opacity -translate-y-1/2"
                style={{ left: `calc(${progress * 100}% - 3px)` }}
              />
            )}
          </div>

          <span className="text-[10px] tabular-nums text-muted-foreground w-8 shrink-0">
            {current ? fmt(duration) : "0:00"}
          </span>
        </div>
      </div>

      {/* ── Equalizer (desktop) ──────────────────────────────────────── */}
      {current && (
        <div className="hidden md:flex items-end gap-0.5 h-5 shrink-0">
          {isPlaying ? (
            <>
              <span className="w-1 rounded-full bg-primary eq-bar-1" style={{ minHeight: "4px" }} />
              <span className="w-1 rounded-full bg-primary eq-bar-2" style={{ minHeight: "4px" }} />
              <span className="w-1 rounded-full bg-primary eq-bar-3" style={{ minHeight: "4px" }} />
            </>
          ) : (
            <>
              <span className="w-1 h-1 rounded-full bg-muted-foreground/30" />
              <span className="w-1 h-2 rounded-full bg-muted-foreground/30" />
              <span className="w-1 h-1 rounded-full bg-muted-foreground/30" />
            </>
          )}
        </div>
      )}

      {/* ── Transport controls (right end) ───────────────────────────── */}
      <div className="flex items-center gap-1 shrink-0">
        <button
          onClick={prev}
          disabled={!current}
          aria-label="Previous track"
          className="flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground transition-all hover:bg-accent hover:text-foreground disabled:opacity-30"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor">
            <path d="M6 6h2v12H6zm3.5 6 8.5 6V6z" />
          </svg>
        </button>

        <button
          onClick={toggle}
          disabled={!current}
          aria-label={isPlaying ? "Pause" : "Play"}
          className="btn-glow flex h-11 w-11 items-center justify-center rounded-full bg-linear-to-br from-primary to-primary/70 text-primary-foreground transition-all hover:scale-105 disabled:opacity-30 disabled:hover:scale-100"
        >
          {isPlaying ? (
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
              <rect x="5" y="4" width="5" height="16" rx="1.5" />
              <rect x="14" y="4" width="5" height="16" rx="1.5" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" className="ml-0.5 h-5 w-5" fill="currentColor">
              <path d="M7 4v16l13-8z" />
            </svg>
          )}
        </button>

        <button
          onClick={next}
          disabled={!current}
          aria-label="Next track"
          className="flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground transition-all hover:bg-accent hover:text-foreground disabled:opacity-30"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor">
            <path d="M16 6h2v12h-2zM6 18l8.5-6L6 6z" />
          </svg>
        </button>
      </div>

    </div>
  );
}
