"use client";

import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getBpmColorClass } from "@/lib/format";
import { matchesTrackSearch } from "@/lib/track-search";
import { usePlayer } from "./player-context";
import TrackColumnHeader from "./track-column-header";
import {
  DownloadApiError,
  downloadTrackOnce,
} from "@/lib/download-client";
import DownloadLimitDialog from "./download-limit-dialog";
import FeaturedHero from "./featured-hero";

type Track = {
  _id: string;
  title: string;
  artist?: string;
  bpm?: number;
  key?: string;
  duration?: number;
  fileName: string;
  playUrl: string | null;
  createdAt: string;
  featured?: boolean;
  featuredAt?: string | null;
  uploaderId?: string | null;
};

/* Shared grid columns: BPM | KEY | TITLE + ARTIST | actions */
const ROW_GRID = "grid items-center gap-x-0.5";
const ROW_COLS = { gridTemplateColumns: "max-content max-content minmax(0,1fr) auto" };

export default function HomeContent({
  searchQuery,
  onSearchResultCountChange,
}: {
  searchQuery: string;
  onSearchResultCountChange: (count: number | null) => void;
}) {
  const { current, isPlaying: playerPlaying, play } = usePlayer();
  const [notice, setNotice] = useState<string | null>(null);
  const [limitMsg, setLimitMsg] = useState<string | null>(null);
  const [featureBusyId, setFeatureBusyId] = useState<string | null>(null);
  const queryClient = useQueryClient();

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

  type PlaylistSummary = { _id: string; name: string; trackIds: string[]; ownerId?: string | null };
  const { data: playlistsData } = useQuery<{ playlists: PlaylistSummary[] }>({
    queryKey: ["playlists"],
    queryFn: async () => {
      const r = await fetch("/api/playlists");
      if (!r.ok) throw new Error();
      return r.json();
    },
  });
  const playlists = playlistsData?.playlists ?? [];

  const [activePlaylist, setActivePlaylist] = useState<{ id: string; name: string } | null>(null);
  const [featMenu, setFeatMenu] = useState<{ trackId: string; top: number; right: number } | null>(null);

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

  const addToActivePlaylist = async (trackId: string) => {
    if (!activePlaylist) return;
    const pl = playlists.find((p) => p._id === activePlaylist.id);
    if (!pl || !canModifyPlaylist(pl.ownerId) || pl.trackIds.includes(trackId)) {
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

  const toggleFeatured = async (track: Track) => {
    const queryKey = ["tracks", "-createdAt"] as const;
    const previous = queryClient.getQueryData<{ tracks: Track[] }>(queryKey);
    const next = !track.featured;

    // Optimistic update — star flips instantly, reverts if the PATCH fails.
    queryClient.setQueryData<{ tracks: Track[] }>(queryKey, (old) =>
      old
        ? {
            ...old,
            tracks: old.tracks.map((t) =>
              t._id === track._id
                ? { ...t, featured: next, featuredAt: next ? new Date().toISOString() : null }
                : t
            ),
          }
        : old
    );

    setFeatureBusyId(track._id);
    try {
      const r = await fetch(`/api/tracks/${track._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ featured: next }),
      });
      if (!r.ok) throw new Error();
      void queryClient.invalidateQueries({ queryKey: ["tracks"] });
    } catch {
      if (previous) queryClient.setQueryData(queryKey, previous);
    } finally {
      setFeatureBusyId(null);
    }
  };

  const { data, isLoading, isError } = useQuery<{ tracks: Track[] }>({
    queryKey: ["tracks", "-createdAt"],
    queryFn: async () => {
      const r = await fetch("/api/tracks?sort=-createdAt");
      if (!r.ok) throw new Error("Failed to load tracks");
      return r.json();
    },
  });

  const tracks = data?.tracks ?? [];

  const filteredTracks = tracks
    .filter((track) => matchesTrackSearch(track, searchQuery))
    .sort((a, b) => {
      if (!!a.featured !== !!b.featured) return a.featured ? -1 : 1;
      const bpmA = a.bpm ?? Number.POSITIVE_INFINITY;
      const bpmB = b.bpm ?? Number.POSITIVE_INFINITY;
      if (bpmA !== bpmB) return bpmA - bpmB;
      return (a.key ?? "").localeCompare(b.key ?? "", undefined, { sensitivity: "base" });
    });

  const searchResultCount =
    searchQuery.trim() && !isLoading && !isError ? filteredTracks.length : null;

  useEffect(() => {
    onSearchResultCountChange(searchResultCount);
  }, [onSearchResultCountChange, searchResultCount]);

  const downloadTrack = async (track: Track) => {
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

  return (
    <div className="mx-auto flex h-full w-full max-w-5xl flex-col">
      {/* ── Scrollable list — full width, no side padding ── */}
      <div className="panel-scroll scrollbar-thin flex-1">
        {/* ── Artist profiles teaser ── */}
        <div className="mx-1 mb-4 flex items-center gap-3 rounded-2xl border border-primary/20 bg-primary/5 px-4 py-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
            <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
              <circle cx="9" cy="7" r="4" />
              <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
            </svg>
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-foreground">Artist profiles</p>
            <p className="text-xs text-muted-foreground">Artist pages are coming soon — follow your favorite artists right here.</p>
          </div>
          <span className="ml-auto shrink-0 rounded-full bg-primary/15 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-primary">
            Soon
          </span>
        </div>

        {/* ── Featured hero ── */}
        {!isLoading && <FeaturedHero tracks={filteredTracks} />}

        <TrackColumnHeader className="px-1" />

        {/* Loading skeleton */}
        {isLoading && (
          <div className="track-list">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className={`${ROW_GRID} animate-pulse`} style={ROW_COLS}>
                <div className="w-12 h-3 rounded bg-muted/60" />
                <div className="w-8 h-3 rounded bg-muted/60" />
                <div className="space-y-1.5">
                  <div className="h-3.5 rounded bg-muted/60 w-2/3" />
                  <div className="h-2.5 rounded bg-muted/40 w-1/3" />
                </div>
                <div className="justify-self-end w-18 h-6 rounded bg-muted/40" />
              </div>
            ))}
          </div>
        )}

        {/* Empty state */}
        {!isLoading && tracks.length === 0 && (
          <div className="flex flex-col items-center justify-center h-full gap-4 py-24 text-center">
            <div className="w-16 h-16 rounded-full bg-muted/50 flex items-center justify-center">
              <svg viewBox="0 0 24 24" className="h-8 w-8 text-muted-foreground/40" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 18V5l12-2v13" />
                <circle cx="6" cy="18" r="3" />
                <circle cx="18" cy="16" r="3" />
              </svg>
            </div>
            <div>
              <p className="font-semibold text-foreground">No tracks yet</p>
              <p className="mt-1 text-sm text-muted-foreground">Head to Upload and add your first track.</p>
            </div>
          </div>
        )}

        {/* No search results */}
        {!isLoading && tracks.length > 0 && filteredTracks.length === 0 && (
          <div className="flex flex-col items-center justify-center gap-3 py-24 text-center">
            <svg viewBox="0 0 24 24" className="h-10 w-10 text-muted-foreground/30" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.3-4.3" />
            </svg>
            <p className="font-mono text-sm text-muted-foreground">no results: {searchQuery}</p>
          </div>
        )}

        {/* Track list */}
        {!isLoading && filteredTracks.length > 0 && (
          <div className="relative">
            {/* NUP Uganda watermark — centered behind the song list */}
            <img
              src="/NUP_Logo.png"
              alt=""
              aria-hidden="true"
              className="pointer-events-none absolute left-1/2 top-24 h-80 w-auto -translate-x-1/2 rounded-2xl bg-red-600/10 object-contain p-8 opacity-50"
            />
            <ul className="track-list relative">
              {filteredTracks.map((track) => {
                const isActive = current?._id === track._id;
                const isPlaying = isActive && playerPlaying;
                const hasSong = !!track.playUrl;

                return (
                  <li
                    key={track._id}
                    onDoubleClick={() => hasSong && play(track)}
                    className={`${ROW_GRID} group cursor-default px-1 transition-colors duration-100 ${isActive ? "bg-primary/5" : "hover:bg-accent/25"
                      }`}
                    style={ROW_COLS}
                  >
                    {/* BPM — bright mono */}
                    <span className={`justify-self-start pl-4 text-left font-mono text-xs font-semibold tabular-nums ${getBpmColorClass(track.bpm)}`}>
                      {track.bpm ?? "--"}
                    </span>

                    {/* KEY — gold mono */}
                    <span className="font-mono text-[10px] font-semibold text-primary">
                      {track.key || "--"}
                    </span>

                    {/* TITLE + ARTIST — always one row, Serato style */}
                    <div className="flex min-w-0 items-center gap-1">
                      {isPlaying && (
                        <div className="flex shrink-0 items-end gap-0.5 h-4">
                          <span className="w-0.5 rounded-full bg-primary eq-bar-1" style={{ minHeight: "2px" }} />
                          <span className="w-0.5 rounded-full bg-primary eq-bar-2" style={{ minHeight: "2px" }} />
                          <span className="w-0.5 rounded-full bg-primary eq-bar-3" style={{ minHeight: "2px" }} />
                        </div>
                      )}
                      <span className={`min-w-0 shrink truncate text-sm font-semibold leading-snug ${isActive ? "text-primary" : "text-foreground"}`}>
                        {track.title}
                      </span>
                      {track.artist && (
                        <span className="max-w-[50%] shrink truncate font-mono text-xs text-muted-foreground">
                          {track.artist}
                        </span>
                      )}
                    </div>

                    {/* Actions */}
                    <div className="flex items-center gap-0.5 justify-end w-28">
                      {(isAdmin || track.featured) && (
                        <button
                          onClick={() => isAdmin && void toggleFeatured(track)}
                          disabled={!isAdmin || featureBusyId === track._id}
                          aria-label={track.featured ? "Featured" : "Feature track"}
                          title={isAdmin ? (track.featured ? "Remove from featured" : "Feature track") : "Featured"}
                          className={`track-list-action flex items-center justify-center rounded-full transition-all disabled:cursor-default disabled:opacity-100 ${track.featured
                            ? "text-red-500"
                            : "text-muted-foreground opacity-0 hover:bg-accent hover:text-red-400 group-hover:opacity-100"
                            }`}
                        >
                          <svg viewBox="0 0 24 24" className="h-4 w-4" fill={track.featured ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
                          </svg>
                        </button>
                      )}
                      <button
                        onClick={() => hasSong && play(track)}
                        disabled={!hasSong}
                        aria-label={isPlaying ? "Pause" : "Play"}
                        className={`track-list-action flex items-center justify-center rounded-full transition-all hover:scale-105 disabled:opacity-30 ${isActive
                          ? "bg-primary text-primary-foreground shadow-sm shadow-primary/30"
                          : "bg-muted text-foreground hover:bg-accent"
                          }`}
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

                      <button
                        onClick={() => downloadTrack(track)}
                        disabled={!hasSong}
                        aria-label="Download"
                        className="track-list-action flex items-center justify-center rounded-full text-muted-foreground transition-all hover:bg-accent hover:text-foreground disabled:opacity-30"
                      >
                        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M12 3v12m0 0 4-4m-4 4-4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
                        </svg>
                      </button>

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
                        className="track-list-action flex items-center justify-center rounded-full text-white transition-all hover:bg-accent"
                      >
                        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor">
                          <circle cx="12" cy="5" r="1.6" />
                          <circle cx="12" cy="12" r="1.6" />
                          <circle cx="12" cy="19" r="1.6" />
                        </svg>
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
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
