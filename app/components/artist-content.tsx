"use client";

import Link from "next/link";
import { usePlayer } from "./player-context";

export type ArtistTrack = {
  _id: string;
  title: string;
  artist?: string;
  bpm?: number;
  key?: string;
  duration?: number;
  playUrl: string | null;
};

export type ArtistProfile = {
  id: string;
  djName: string;
  bio?: string;
  genre?: string;
  location?: string;
  avatarUrl?: string;
  verified?: boolean;
  isAdmin?: boolean;
  createdAt?: string;
};

function fmt(seconds?: number) {
  if (!seconds || !isFinite(seconds)) return "";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export default function ArtistContent({
  artist,
  tracks,
  onBack,
}: {
  artist: ArtistProfile;
  tracks: ArtistTrack[];
  onBack?: () => void;
}) {
  const { current, isPlaying, play, setQueue } = usePlayer();

  const playTrack = (t: ArtistTrack) => {
    const isCurrent = current?._id === t._id;
    if (isCurrent) {
      play(t);
      return;
    }
    setQueue(tracks.filter((x) => x.playUrl));
    play(t);
  };

  return (
    <div className="min-h-full w-full bg-background">
      {/* ── Artist header ── */}
      <div className="border-b border-border/50 bg-card/40">
        <div className="mx-auto flex w-full max-w-4xl flex-col items-center px-4 pb-8 pt-10 text-center sm:flex-row sm:items-end sm:text-left">
          <div className="relative mb-4 shrink-0 sm:mb-0 sm:mr-6">
            {artist.avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={artist.avatarUrl}
                alt={artist.djName}
                className="h-28 w-28 rounded-3xl object-cover ring-2 ring-primary/30 sm:h-36 sm:w-36"
              />
            ) : (
              <div className="flex h-28 w-28 items-center justify-center rounded-3xl bg-primary/15 text-5xl font-bold text-primary ring-2 ring-primary/30 sm:h-36 sm:w-36">
                {(artist.djName || "A").charAt(0).toUpperCase()}
              </div>
            )}
            {artist.verified && (
              <span className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full bg-primary text-primary-foreground ring-2 ring-background">
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              </span>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
              <h1 className="text-3xl font-bold tracking-tight">{artist.djName}</h1>
              {artist.verified && (
                <span className="rounded-full bg-primary/15 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-primary">
                  Verified artist
                </span>
              )}
              {artist.isAdmin && (
                <span className="rounded-full bg-amber-500/15 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-amber-400">
                  Official · Atbriz
                </span>
              )}
            </div>
            {/* Genre + location chips — the artist's public identity */}
            <div className="mt-3 flex flex-wrap items-center justify-center gap-2 sm:justify-start">
              {artist.genre && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/40 bg-primary/10 px-3.5 py-1.5 text-xs font-bold text-primary">
                  <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M9 18V5l12-2v13" />
                    <circle cx="6" cy="18" r="3" />
                    <circle cx="18" cy="16" r="3" />
                  </svg>
                  {artist.genre}
                </span>
              )}
              {artist.location && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-border/60 bg-muted/50 px-3.5 py-1.5 text-xs font-semibold text-foreground/80">
                  <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 text-muted-foreground" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
                    <circle cx="12" cy="10" r="3" />
                  </svg>
                  {artist.location}
                </span>
              )}
              <span className="inline-flex items-center gap-1.5 rounded-full border border-border/60 bg-muted/50 px-3.5 py-1.5 text-xs font-semibold text-muted-foreground">
                {tracks.length} track{tracks.length === 1 ? "" : "s"}
              </span>
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-muted-foreground sm:justify-start">
              {artist.createdAt && (
                <span>
                  On Atbriz since{" "}
                  {new Date(artist.createdAt).toLocaleDateString(undefined, {
                    month: "long",
                    year: "numeric",
                  })}
                </span>
              )}
            </div>
            {artist.bio && (
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-foreground/80">
                {artist.bio}
              </p>
            )}
            {onBack ? (
              <button
                onClick={onBack}
                className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-primary transition-colors hover:text-primary/80"
              >
                <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M19 12H5" />
                  <path d="m12 19-7-7 7-7" />
                </svg>
                Back to Atbriz Vibes
              </button>
            ) : (
              <Link
                href="/"
                className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-primary transition-colors hover:text-primary/80"
              >
                <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M19 12H5" />
                  <path d="m12 19-7-7 7-7" />
                </svg>
                Back to Atbriz Vibes
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* ── Track list ── */}
      <div className="mx-auto w-full max-w-4xl px-4 py-6 pb-28">
        {tracks.length === 0 ? (
          <div className="flex flex-col items-center py-16 text-center">
            <p className="text-sm font-semibold">No tracks yet</p>
            <p className="mt-1 text-xs text-muted-foreground">
              This artist hasn't uploaded any music.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-border/40 rounded-2xl border border-border/50 bg-card/40">
            {tracks.map((t, i) => {
              const isCurrent = current?._id === t._id;
              const playing = isCurrent && isPlaying;
              return (
                <li key={t._id}>
                  <button
                    onClick={() => t.playUrl && playTrack(t)}
                    disabled={!t.playUrl}
                    className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-accent/50 disabled:opacity-50"
                  >
                    <span className="w-6 shrink-0 text-center text-xs tabular-nums text-muted-foreground">
                      {i + 1}
                    </span>
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                        playing
                          ? "bg-primary text-primary-foreground"
                          : "bg-muted text-foreground"
                      }`}
                    >
                      {playing ? (
                        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="currentColor">
                          <rect x="5" y="4" width="5" height="16" rx="1.5" />
                          <rect x="14" y="4" width="5" height="16" rx="1.5" />
                        </svg>
                      ) : (
                        <svg viewBox="0 0 24 24" className={`h-3.5 w-3.5 ${isCurrent ? "ml-0.5" : ""}`} fill="currentColor">
                          <path d="M7 4v16l13-8z" />
                        </svg>
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={`block truncate text-sm font-semibold ${isCurrent ? "text-primary" : ""}`}>
                        {t.title}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {t.artist || artist.djName}
                      </span>
                    </span>
                    <span className="hidden shrink-0 items-center gap-2 sm:flex">
                      {t.bpm != null && (
                        <span className="rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-muted-foreground">
                          {t.bpm} BPM
                        </span>
                      )}
                      {t.key && (
                        <span className="rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-bold text-muted-foreground">
                          {t.key}
                        </span>
                      )}
                    </span>
                    <span className="w-10 shrink-0 text-right text-xs tabular-nums text-muted-foreground">
                      {fmt(t.duration)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
