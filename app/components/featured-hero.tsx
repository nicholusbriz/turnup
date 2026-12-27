"use client";

import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getBpmColorClass } from "@/lib/format";
import { usePlayer } from "./player-context";
import {
  DownloadApiError,
  downloadTrackOnce,
} from "@/lib/download-client";
import DownloadLimitDialog from "./download-limit-dialog";

type HeroTrack = {
  _id: string;
  title: string;
  artist?: string;
  bpm?: number;
  key?: string;
  duration?: number;
  fileName: string;
  playUrl: string | null;
  featured?: boolean;
  featuredAt?: string | null;
  uploaderId?: string | null;
};

type PlaylistSummary = { _id: string; name: string; trackIds?: string[]; ownerId?: string | null };

export default function FeaturedHero({
  tracks,
  loading = false,
}: {
  tracks: HeroTrack[];
  loading?: boolean;
}) {
  const { current, isPlaying: playerPlaying, play } = usePlayer();
  const queryClient = useQueryClient();
  const [notice, setNotice] = useState<string | null>(null);
  const [limitMsg, setLimitMsg] = useState<string | null>(null);
  const [featureBusyId, setFeatureBusyId] = useState<string | null>(null);
  const [featMenu, setFeatMenu] = useState<{ trackId: string; top: number; right: number } | null>(null);
  const [activePlaylist, setActivePlaylist] = useState<{ id: string; name: string } | null>(null);

  const { data: me } = useQuery<{ user: { id: string; role: string } | null }>({
    queryKey: ["auth-me"],
    queryFn: async () => {
      const r = await fetch("/api/auth/me");
      if (!r.ok) throw new Error();
      return r.json();
    },
  });
  const isAdmin = me?.user?.role === "super-admin";
  const canModifyPlaylist = (ownerId?: string | null) =>
    !!me?.user && (isAdmin || ownerId === me.user.id);

  const { data: playlistsData } = useQuery<{ playlists: PlaylistSummary[] }>({
    queryKey: ["playlists"],
    queryFn: async () => {
      const r = await fetch("/api/playlists");
      if (!r.ok) throw new Error();
      return r.json();
    },
  });
  const playlists = playlistsData?.playlists ?? [];

  useEffect(() => {
    const sync = () => {
      try {
        const raw = localStorage.getItem("atbriz:active-playlist");
        setActivePlaylist(raw ? JSON.parse(raw) : null);
      } catch {
        setActivePlaylist(null);
      }
    };
    sync();
    window.addEventListener("atbriz:active-playlist-changed", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("atbriz:active-playlist-changed", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const featuredTracks = tracks
    .filter((t) => t.featured)
    .sort((a, b) =>
      String(b.featuredAt ?? "").localeCompare(String(a.featuredAt ?? ""))
    );

  const addToActivePlaylist = async (trackId: string) => {
    if (!activePlaylist) return;
    const pl = playlists.find((p) => p._id === activePlaylist.id);
    if (!pl || !canModifyPlaylist(pl.ownerId) || pl.trackIds?.includes(trackId)) {
      setFeatMenu(null);
      return;
    }
    await fetch(`/api/playlists/${activePlaylist.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ add: trackId }),
    });
    void queryClient.invalidateQueries({ queryKey: ["playlists"] });
    void queryClient.invalidateQueries({ queryKey: ["playlist"] });
    setFeatMenu(null);
  };

  const toggleFeatured = async (track: HeroTrack) => {
    const next = !track.featured;
    const patch = (old: { tracks: HeroTrack[] } | undefined) =>
      old
        ? {
            ...old,
            tracks: old.tracks.map((t) =>
              t._id === track._id
                ? { ...t, featured: next, featuredAt: next ? new Date().toISOString() : null }
                : t
            ),
          }
        : old;

    for (const key of [["all-tracks"], ["tracks", "-createdAt"]] as const) {
      queryClient.setQueryData<{ tracks: HeroTrack[] }>(key, patch);
    }

    setFeatureBusyId(track._id);
    try {
      const r = await fetch(`/api/tracks/${track._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ featured: next }),
      });
      if (!r.ok) throw new Error();
      void queryClient.invalidateQueries({ queryKey: ["all-tracks"] });
      void queryClient.invalidateQueries({ queryKey: ["tracks"] });
    } catch {
      void queryClient.invalidateQueries({ queryKey: ["all-tracks"] });
      void queryClient.invalidateQueries({ queryKey: ["tracks"] });
    } finally {
      setFeatureBusyId(null);
    }
  };

  const downloadTrack = async (track: HeroTrack) => {
    if (!track.playUrl) return;
    try {
      await downloadTrackOnce(
        track._id,
        track.fileName || `${track.title}.mp3`
      );
    } catch (err) {
      if (err instanceof DownloadApiError && err.reason === "limit") {
        setLimitMsg(err.message);
      } else {
        setNotice(
          err instanceof DownloadApiError ? err.message : "Download failed."
        );
        setTimeout(() => setNotice(null), 4500);
      }
    }
  };

  if (loading) {
    return (
      <div className="mb-5 px-1" aria-busy="true" aria-label="Loading featured tracks">
        <div className="mb-3 flex items-center gap-2">
          <div className="h-4 w-4 animate-pulse rounded bg-red-500/30" />
          <div className="h-3.5 w-20 animate-pulse rounded bg-muted/60" />
        </div>
        <div className="scrollbar-hide flex gap-4 overflow-x-auto pb-2">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="flex w-72 shrink-0 flex-col gap-4 rounded-2xl border border-red-500/20 bg-red-950/40 p-4"
            >
              <div className="flex items-center gap-4">
                <div className="h-14 w-14 shrink-0 animate-pulse rounded-full bg-red-500/20" />
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="h-4 w-3/4 animate-pulse rounded bg-muted/60" />
                  <div className="h-3 w-1/2 animate-pulse rounded bg-muted/40" />
                  <div className="flex gap-2 pt-1">
                    <div className="h-5 w-14 animate-pulse rounded-md bg-muted/50" />
                    <div className="h-5 w-10 animate-pulse rounded-md bg-muted/40" />
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (!featuredTracks.length) return null;

  return (
    <div className="mb-5 px-1">
      <div className="relative mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <svg viewBox="0 0 24 24" className="h-4 w-4 text-red-500" fill="currentColor">
            <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
          </svg>
          <span className="text-sm font-bold uppercase tracking-[0.2em] text-red-500">Featured</span>
        </div>
      </div>
      <div className="scrollbar-hide flex gap-4 overflow-x-auto pb-2">
        {featuredTracks.map((track) => {
          const isActive = current?._id === track._id;
          const isPlaying = isActive && playerPlaying;
          const hasSong = !!track.playUrl;
          return (
            <div
              key={track._id}
              className="group relative flex w-72 shrink-0 flex-col overflow-hidden rounded-2xl border border-red-500/30 bg-red-950/60 p-4 transition-all duration-300 hover:border-red-400/60"
            >
              {/* Gold top accent line */}
              <div className="absolute inset-x-0 top-0 h-px bg-yellow-500/60" />
              <div className="flex items-center gap-4">
                <button
                  onClick={() => hasSong && play(track)}
                  disabled={!hasSong}
                  aria-label={isPlaying ? "Pause" : "Play"}
                  className={`relative flex h-14 w-14 shrink-0 items-center justify-center rounded-full transition-all disabled:opacity-30 ${isActive
                    ? "bg-red-500 text-white shadow-[0_0_20px_rgba(239,68,68,0.5)]"
                    : "bg-red-500/15 text-red-400 ring-1 ring-red-500/40 hover:bg-red-500/25"
                    }`}
                >
                  {isPlaying ? (
                    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
                      <rect x="6" y="4" width="4" height="16" rx="1" />
                      <rect x="14" y="4" width="4" height="16" rx="1" />
                    </svg>
                  ) : (
                    <svg viewBox="0 0 24 24" className="ml-0.5 h-5 w-5" fill="currentColor">
                      <path d="M8 5v14l11-7z" />
                    </svg>
                  )}
                </button>
                <div className="min-w-0 flex-1">
                  <p className={`truncate text-base font-bold leading-tight tracking-tight ${isActive ? "text-red-400" : "text-foreground"}`}>
                    {track.title}
                  </p>
                  <p className="mt-0.5 truncate text-xs font-medium text-muted-foreground">
                    {track.artist || "Unknown artist"}
                  </p>
                  <div className="mt-1.5 flex items-center gap-2">
                    {track.bpm != null && (
                      <span className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] font-bold ${getBpmColorClass(track.bpm)} bg-white/5 ring-1 ring-white/10`}>
                        {track.bpm} BPM
                      </span>
                    )}
                    {track.key && (
                      <span className="rounded-md bg-yellow-500/10 px-1.5 py-0.5 font-mono text-[10px] font-bold text-yellow-400 ring-1 ring-yellow-500/30">
                        {track.key}
                      </span>
                    )}
                  </div>
                </div>
              </div>
              {/* Card menu — three dots */}
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  const rect = e.currentTarget.getBoundingClientRect();
                  setFeatMenu((m) =>
                    m?.trackId === track._id
                      ? null
                      : { trackId: track._id, top: rect.bottom + 6, right: window.innerWidth - rect.right }
                  );
                }}
                aria-label="Track options"
                title="Track options"
                className="absolute bottom-3 right-3 flex h-7 w-7 items-center justify-center rounded-full border border-red-500/30 bg-black/30 text-white backdrop-blur-sm transition-colors hover:bg-red-500/20"
              >
                <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="currentColor">
                  <circle cx="12" cy="5" r="1.6" />
                  <circle cx="12" cy="12" r="1.6" />
                  <circle cx="12" cy="19" r="1.6" />
                </svg>
              </button>
              {hasSong && (
                <button
                  onClick={() => void downloadTrack(track)}
                  disabled={featureBusyId === track._id}
                  aria-label="Download"
                  title="Download"
                  className="absolute bottom-3 right-14 flex h-7 w-7 items-center justify-center rounded-full border border-red-500/30 bg-black/30 text-red-300 backdrop-blur-sm transition-colors hover:bg-red-500/20 disabled:opacity-40"
                >
                  <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 3v12m0 0 4-4m-4 4-4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
                  </svg>
                </button>
              )}
              {isAdmin && (
                <button
                  onClick={() => void toggleFeatured(track)}
                  disabled={featureBusyId === track._id}
                  title="Remove from featured"
                  aria-label="Remove from featured"
                  className="absolute right-3 top-3 flex h-6 w-6 items-center justify-center rounded-full border border-red-500/30 bg-black/30 text-red-400 shadow-sm backdrop-blur-sm transition-colors hover:bg-red-500/20 disabled:opacity-40"
                >
                  <svg viewBox="0 0 24 24" className="h-3 w-3" fill="currentColor">
                    <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
                  </svg>
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Featured card options menu */}
      {featMenu && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setFeatMenu(null)} />
          <div
            className="fixed z-50 w-52 overflow-hidden rounded-xl border border-border bg-popover py-1 shadow-xl"
            style={{ top: featMenu.top, right: featMenu.right }}
          >
            {activePlaylist && playlists.some((p) => p._id === activePlaylist.id && canModifyPlaylist(p.ownerId)) ? (
              <button
                onClick={() => void addToActivePlaylist(featMenu.trackId)}
                className="flex w-full px-4 py-2.5 text-left text-sm transition-colors hover:bg-accent"
              >
                Add to {activePlaylist.name}
              </button>
            ) : (
              <p className="px-4 py-2.5 text-xs text-muted-foreground">
                {activePlaylist
                  ? "You can only add to your own playlists"
                  : "No active playlist — set one in Playlists"}
              </p>
            )}
          </div>
        </>
      )}

      {/* Download notice toast */}
      {notice && (
        <div className="fixed bottom-20 left-1/2 z-70 w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 rounded-xl border border-border bg-popover px-4 py-3 text-center text-sm shadow-2xl">
          {notice}
        </div>
      )}

      <DownloadLimitDialog message={limitMsg} onClose={() => setLimitMsg(null)} />
    </div>
  );
}
