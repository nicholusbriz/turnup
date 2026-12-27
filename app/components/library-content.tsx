"use client";

import { useEffect, useRef, useState } from "react";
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

type Track = {
  _id: string;
  title: string;
  artist?: string;
  bpm?: number;
  key?: string;
  duration?: number;
  fileName: string;
  fileSize?: number;
  playUrl: string | null;
  parentTrackId?: string | null;
  featured?: boolean;
  uploaderId?: string | null;
};

type PlaylistSummary = {
  _id: string;
  name: string;
  trackCount: number;
  trackIds: string[];
  bpmMin?: number | null;
  bpmMax?: number | null;
};

const sorts = [
  { value: "-createdAt", label: "Newest" },
  { value: "title", label: "Title A–Z" },
  { value: "bpm", label: "BPM" },
  { value: "key", label: "Key" },
] as const;

export default function LibraryContent({
  searchQuery,
  onSearchResultCountChange,
}: {
  searchQuery: string;
  onSearchResultCountChange: (count: number | null) => void;
}) {
  const [error, setError] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [limitMsg, setLimitMsg] = useState<string | null>(null);
  const [sort, setSort] = useState<string>("-createdAt");
  const [menuId, setMenuId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [linkMode, setLinkMode] = useState(false);
  const [linkSel, setLinkSel] = useState<Set<string>>(new Set());
  const [linkSelectionMessage, setLinkSelectionMessage] = useState("");
  const [control, setControl] = useState<string>("-createdAt");
  const [activePlaylist, setActivePlaylist] = useState<{ id: string; name: string } | null>(null);
  const { current, isPlaying: playerPlaying, play, setQueue } = usePlayer();

  const { data: me } = useQuery<{ user: { role: string } | null }>({
    queryKey: ["auth-me"],
    queryFn: async () => {
      const r = await fetch("/api/auth/me");
      if (!r.ok) throw new Error();
      return r.json();
    },
  });
  const isAdmin = me?.user?.role === "super-admin";
  const queryClient = useQueryClient();

  const { data, isLoading, isError, isFetching } = useQuery<{ tracks: Track[] }>({
    queryKey: ["tracks", sort],
    queryFn: async () => {
      const r = await fetch(`/api/tracks?sort=${sort}`);
      if (!r.ok) throw new Error("Failed to load tracks");
      return r.json();
    },
  });
  const tracks = data?.tracks ?? null;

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
    const syncActivePlaylist = () => {
      try {
        const raw = localStorage.getItem("atbriz:active-playlist");
        setActivePlaylist(raw ? JSON.parse(raw) : null);
      } catch {
        setActivePlaylist(null);
      }
    };

    try {
      const raw = localStorage.getItem("atbriz:active-playlist");
      setActivePlaylist(raw ? JSON.parse(raw) : null);
    } catch { }

    window.addEventListener("atbriz:active-playlist-changed", syncActivePlaylist);
    window.addEventListener("storage", syncActivePlaylist);
    return () => {
      window.removeEventListener("atbriz:active-playlist-changed", syncActivePlaylist);
      window.removeEventListener("storage", syncActivePlaylist);
    };
  }, []);

  useEffect(() => {
    if (tracks) setQueue(tracks.filter((t) => t.playUrl));
  }, [tracks, setQueue]);

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["tracks"] });
    queryClient.invalidateQueries({ queryKey: ["playlists"] });
  };

  const refreshPlaylists = () => {
    queryClient.invalidateQueries({ queryKey: ["playlists"] });
    queryClient.invalidateQueries({ queryKey: ["playlist"] });
  };

  const togglePlaylist = async (track: Track, playlistId: string, member: boolean) => {
    await fetch(`/api/playlists/${playlistId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(member ? { remove: track._id } : { add: track._id }),
    });
    refreshPlaylists();
  };

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 4500);
  };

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
        showNotice(
          err instanceof DownloadApiError ? err.message : "Download failed."
        );
      }
    }
  };

  const closeMenu = () => setMenuId(null);

  const deleteTrack = async (track: Track, mode: "track" | "all") => {
    closeMenu();
    setBusyId(track._id);
    try {
      await fetch(`/api/tracks/${track._id}?mode=${mode}`, { method: "DELETE" });
      refresh();
    } finally {
      setBusyId(null);
    }
  };

  const exitSelectMode = () => {
    setSelectMode(false);
    setSelected(new Set());
    setLinkMode(false);
    setLinkSel(new Set());
  };

  const exitLinkMode = () => {
    setLinkMode(false);
    setLinkSel(new Set());
    setLinkSelectionMessage("");
  };

  const enterLinkMode = () => {
    setLinkMode(true);
    setLinkSel(new Set());
    setLinkSelectionMessage("");
    setSelectMode(false);
    setSelected(new Set());
  };

  const toggleLinkSel = (id: string) => {
    if (linkSel.has(id)) {
      setLinkSel((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
      setLinkSelectionMessage("");
      return;
    }
    if (linkSel.size === 0) {
      if (!filtered?.some((t) => t._id === id)) return;
      setLinkSel(new Set([id]));
      setLinkSelectionMessage("");
      return;
    }
    if (!filtered?.some((t) => t._id === id)) return;
    setLinkSel((prev) => new Set(prev).add(id));
    setLinkSelectionMessage("");
  };

  const applyLinks = async (action: "link" | "unlink") => {
    const ids = [...linkSel];
    if (ids.length < 2) {
      setLinkSelectionMessage("Select one parent and at least one track to link.");
      return;
    }
    const [parentId, ...childIds] = ids;
    setError("");
    try {
      const r = await fetch("/api/tracks/links", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ parentId, childIds, action }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || "Could not update track links.");
      exitLinkMode();
      refresh();
      refreshPlaylists();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update track links.");
    }
  };

  const toggleSelect = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAll = () => {
    if (filtered) setSelected(new Set(filtered.map((t) => t._id)));
  };

  const deselectAll = () => setSelected(new Set());

  const addToPlaylistBulk = async (playlistId: string) => {
    const ids = [...selected];
    if (ids.length === 0) return;
    await Promise.all(
      ids.map((id) =>
        fetch(`/api/playlists/${playlistId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ add: id }),
        })
      )
    );
    refreshPlaylists();
    exitSelectMode();
  };

  const q = searchQuery.trim().toLowerCase();
  const assignedIds = new Set(playlists.flatMap((p) => p.trackIds));
  const filtered = tracks?.filter((t) => {
    if (!matchesTrackSearch(t, q)) return false;
    return !assignedIds.has(t._id);
  });
  const searchResultCount =
    q && tracks && !isLoading && !isError ? filtered?.length ?? 0 : null;

  const selectedParentTrack = filtered?.find(
    (t) => t._id === [...linkSel][0]
  );
  const selectedTracksAreLinked =
    linkSel.size > 1 &&
    [...linkSel].slice(1).every((childId) => {
      const child = filtered?.find((t) => t._id === childId);
      return child?.parentTrackId === [...linkSel][0];
    });

  useEffect(() => {
    onSearchResultCountChange(searchResultCount);
  }, [onSearchResultCountChange, searchResultCount]);

  return (
    <div className="mx-auto flex h-full w-full max-w-5xl flex-col">

      {/* ── Toolbar ── */}
      <div className="flex items-center justify-between gap-3 border-b border-sidebar-border bg-background/60 backdrop-blur-sm px-4 py-2 md:px-6 shrink-0">
        {/* Active playlist badge */}
        <div className="flex min-w-0 items-center gap-2">
          <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Library</span>
        </div>

        {/* Center: hint or active playlist */}
        <div className="flex flex-1 items-center justify-center gap-1.5 text-center">
          {activePlaylist ? (
            <span className="flex min-w-0 items-center gap-1.5 rounded-full bg-primary/15 px-2.5 py-0.5 text-xs font-medium text-primary">
              <svg viewBox="0 0 24 24" className="h-3 w-3 shrink-0" fill="currentColor">
                <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
              </svg>
              <span className="truncate">
                {activePlaylist.name}
                {(() => {
                  const meta = playlists.find((p) => p._id === activePlaylist.id);
                  return meta?.bpmMin != null && meta?.bpmMax != null
                    ? ` (${meta.bpmMin}–${meta.bpmMax} BPM)`
                    : "";
                })()}
              </span>
            </span>
          ) : (
            <span className="text-xs text-muted-foreground">
              Create &amp; activate a playlist to add tracks
            </span>
          )}
        </div>

        {/* Sort + Controls */}
        <div className="flex shrink-0 items-center gap-2">
          <button
            onClick={refresh}
            disabled={isFetching}
            aria-label="Refresh library"
            title="Refresh"
            className="shrink-0 text-muted-foreground transition-colors hover:text-foreground disabled:opacity-40"
          >
            <svg
              viewBox="0 0 24 24"
              className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`}
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M21 12a9 9 0 1 1-2.64-6.36" />
              <path d="M21 3v6h-6" />
            </svg>
          </button>
          <select
            value={control}
            onChange={(e) => { setControl(e.target.value); setSort(e.target.value); }}
            className="shrink-0 cursor-pointer bg-transparent px-0 py-0 text-xs font-medium text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:underline"
          >
            {sorts.map((s) => (
              <option key={s.value} value={s.value} className="bg-popover text-popover-foreground">{s.label}</option>
            ))}
          </select>

          {isAdmin && (
          <button
            onClick={() => (linkMode ? exitLinkMode() : enterLinkMode())}
            className={`shrink-0 px-0 py-0 text-xs font-medium transition-colors focus-visible:underline ${linkMode
              ? "text-primary"
              : "text-muted-foreground hover:text-foreground"
              }`}
          >
            {linkMode ? "Done" : "Link"}
          </button>
          )}

          <button
            onClick={() => (selectMode ? exitSelectMode() : setSelectMode(true))}
            className={`shrink-0 px-0 py-0 text-xs font-medium transition-colors focus-visible:underline ${selectMode
              ? "text-primary"
              : "text-muted-foreground hover:text-foreground"
              }`}
          >
            {selectMode ? "Done" : "Select"}
          </button>
        </div>
      </div>

      {/* ── Errors ── */}
      {(error || isError) && (
        <div className="mx-4 mt-3 rounded-lg bg-red-500/10 border border-red-500/20 px-4 py-2.5 text-sm text-red-400 shrink-0">
          {error || "Could not load your library."}
        </div>
      )}

      {/* ── Scrollable list ── */}
      <div className="panel-scroll scrollbar-thin flex-1">
        <TrackColumnHeader className="px-1" />

        {/* Loading skeleton */}
        {isLoading && (
          <div className="track-list px-1 py-1">
            {Array.from({ length: 10 }).map((_, i) => (
              <div key={i} className="flex items-center gap-3 rounded-lg px-3 animate-pulse">
                <div className="w-6 h-3 rounded bg-muted/60" />
                <div className="w-14 h-3 rounded bg-muted/60" />
                <div className="flex-1 space-y-1.5">
                  <div className="h-3 rounded bg-muted/60 w-3/5" />
                  <div className="h-2.5 rounded bg-muted/40 w-2/5" />
                </div>
                <div className="w-20 h-7 rounded-full bg-muted/40" />
              </div>
            ))}
          </div>
        )}

        {/* Empty state */}
        {!isLoading && filtered !== undefined && filtered.length === 0 && !error && !isError && (
          <div className="flex flex-col items-center justify-center gap-4 py-24 px-4 text-center h-full">
            <div className="w-16 h-16 rounded-full bg-muted/50 flex items-center justify-center">
              <svg viewBox="0 0 24 24" className="h-8 w-8 text-muted-foreground/40" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 18V5l12-2v13" />
                <circle cx="6" cy="18" r="3" />
                <circle cx="18" cy="16" r="3" />
              </svg>
            </div>
            <div>
              <p className="font-semibold">
                {q ? "No matching tracks" : "No unassigned tracks"}
              </p>
              <p className="mt-1 text-sm text-muted-foreground max-w-xs">
                {q
                  ? "Try a different search."
                  : tracks && tracks.length > 0
                    ? "All tracks are filed in your playlists — open one to view them."
                    : "Head to Upload and add your first track."}
              </p>
            </div>
          </div>
        )}

        {!isLoading && filtered && filtered.length > 0 && (
          <>
            <ul className="track-list py-1">
              {filtered.map((track) => {
                const isActive = current?._id === track._id;
                const isPlaying = isActive && playerPlaying;
                const hasSong = !!track.playUrl;
                const menuOpen = menuId === track._id;
                const isSelected = selected.has(track._id);
                const isLinkSel = linkSel.has(track._id);

                return (
                  <li
                    key={track._id}
                    onClick={linkMode ? () => toggleLinkSel(track._id) : selectMode ? () => toggleSelect(track._id) : undefined}
                    className={`group flex items-center gap-0.5 rounded-lg px-1 transition-all duration-150 ${linkMode || selectMode ? "cursor-pointer" : "cursor-default"
                      } ${isSelected || isLinkSel
                        ? "bg-primary/10 ring-1 ring-primary/25"
                        : isActive
                          ? "bg-primary/8"
                          : "hover:bg-accent/40"
                      }`}
                  >
                    {/* Checkbox — only in select/link mode */}
                    {(selectMode || linkMode) && (
                      <span className={`flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded border-2 transition-colors ${isSelected || isLinkSel ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/40"
                        }`}>
                        {isSelected && (
                          <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M4 12l5 5L20 7" />
                          </svg>
                        )}
                      </span>
                    )}

                    {/* BPM then Key — compact bright mono */}
                    <span className={`shrink-0 pl-4 text-left font-mono text-xs font-semibold tabular-nums ${getBpmColorClass(track.bpm)}`}>
                      {track.bpm ?? "--"}
                    </span>
                    <span className="shrink-0 font-mono text-[10px] font-semibold text-primary">
                      {track.key || "--"}
                    </span>
                    {track.parentTrackId && (
                      <span title="Linked to a parent track" className="shrink-0 text-primary/60">
                        <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                          <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
                        </svg>
                      </span>
                    )}

                    {/* Title + artist */}
                    <TrackInfo
                      title={track.title}
                      artist={track.artist}
                      isActive={isActive}
                      isPlaying={isPlaying}
                      className="flex-1"
                    />

                    {/* Actions */}
                    <div
                      className="relative ml-auto flex shrink-0 items-center gap-0.5 justify-end"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        onClick={() => { if (!selectMode && !linkMode) { hasSong && play(track); } }}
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
                        disabled={!hasSong || busyId === track._id}
                        aria-label="Download"
                        className="track-list-action flex items-center justify-center rounded-full text-muted-foreground transition-all hover:bg-accent hover:text-foreground disabled:opacity-30"
                      >
                        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M12 3v12m0 0 4-4m-4 4-4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
                        </svg>
                      </button>

                      {isAdmin && (
                      <button
                        onClick={() => setMenuId(menuOpen ? null : track._id)}
                        aria-label="Options"
                        className="track-list-action flex items-center justify-center rounded-full text-white transition-all hover:bg-accent"
                      >
                        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor">
                          <circle cx="12" cy="5" r="1.6" />
                          <circle cx="12" cy="12" r="1.6" />
                          <circle cx="12" cy="19" r="1.6" />
                        </svg>
                      </button>
                      )}

                      {isAdmin && menuOpen && (
                        <>
                          <div className="fixed inset-0 z-40" onClick={closeMenu} />
                          <div className="absolute right-0 top-full z-50 mt-1 w-52 overflow-hidden rounded-xl border border-border bg-popover py-1 shadow-xl">
                            {activePlaylist && playlists.some((p) => p._id === activePlaylist.id) && (
                              <button
                                onClick={async () => {
                                  const pl = playlists.find((p) => p._id === activePlaylist.id);
                                  const member = pl?.trackIds.includes(track._id) ?? false;
                                  await togglePlaylist(track, activePlaylist.id, member);
                                  closeMenu();
                                }}
                                className="flex w-full px-4 py-2.5 text-left text-sm transition-colors hover:bg-accent"
                              >
                                {playlists.find((p) => p._id === activePlaylist.id)?.trackIds.includes(track._id)
                                  ? `Remove from ${activePlaylist.name}`
                                  : `Add to ${activePlaylist.name}`}
                              </button>
                            )}
                            <button
                              onClick={() => {
                                closeMenu();
                                window.dispatchEvent(new CustomEvent("atbriz:attach-track", {
                                  detail: { trackId: track._id, title: track.title, artist: track.artist, bpm: track.bpm, key: track.key, hasAudio: !!track.playUrl },
                                }));
                              }}
                              className="flex w-full px-4 py-2.5 text-left text-sm transition-colors hover:bg-accent"
                            >
                              Edit track
                            </button>
                            <button
                              onClick={async () => {
                                closeMenu();
                                await fetch(`/api/tracks/${track._id}`, {
                                  method: "PATCH",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({ featured: !track.featured }),
                                });
                                refresh();
                              }}
                              className="flex w-full px-4 py-2.5 text-left text-sm transition-colors hover:bg-accent"
                            >
                              {track.featured ? "Remove from featured" : "Feature track"}
                            </button>
                            {hasSong && (
                              <button
                                onClick={() => deleteTrack(track, "track")}
                                disabled={busyId === track._id}
                                className="flex w-full px-4 py-2.5 text-left text-sm transition-colors hover:bg-accent disabled:opacity-40"
                              >
                                Delete track only
                              </button>
                            )}
                            <div className="my-1 h-px bg-border/50" />
                            <button
                              onClick={() => deleteTrack(track, "all")}
                              disabled={busyId === track._id}
                              className="flex w-full px-4 py-2.5 text-left text-sm text-red-400 transition-colors hover:bg-accent disabled:opacity-40"
                            >
                              Delete all
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>

      {/* ── Link tracks bar ── */}
      {isAdmin && linkMode && (
        <div className="flex shrink-0 flex-col gap-2 border-t border-border/60 bg-card px-4 py-3 md:px-6">
          <div className="flex items-start gap-2">
            <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
              <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
              </svg>
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-foreground">Link tracks</span>
                <span className="rounded-full border border-primary/20 bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                  {linkSel.size} selected
                </span>
              </div>
              <p aria-live="polite" className="mt-0.5 text-[11px] leading-4 text-muted-foreground">
                {linkSel.size === 0 ? (
                  "Choose a parent track to begin."
                ) : (
                  <>
                    Parent:{" "}
                    <span className="font-medium text-foreground">
                      {selectedParentTrack?.title ?? "Selected track"}
                    </span>
                    {" · "}
                    {linkSel.size === 1
                      ? "Select tracks to add beneath it."
                      : `${linkSel.size - 1} child track${linkSel.size === 2 ? "" : "s"} selected.`}
                  </>
                )}
              </p>
              {linkSelectionMessage && (
                <p role="alert" className="mt-0.5 text-[11px] text-amber-500">{linkSelectionMessage}</p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-1">
            {selectedTracksAreLinked && (
              <button onClick={() => void applyLinks("unlink")} className="min-h-7 rounded-md border border-border px-2.5 py-1.5 text-[11px] font-semibold text-muted-foreground transition-colors hover:bg-accent hover:text-foreground">
                Unlink tracks
              </button>
            )}
            {linkSel.size > 1 && !selectedTracksAreLinked && (
              <button onClick={() => void applyLinks("link")} className="min-h-7 rounded-md bg-primary px-2.5 py-1.5 text-[11px] font-semibold text-primary-foreground transition-opacity hover:opacity-90">
                Link tracks
              </button>
            )}
            <button onClick={exitLinkMode} className="min-h-7 rounded-md border border-border px-2.5 py-1.5 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground">
              Done
            </button>
          </div>
        </div>
      )}

      {/* ── Bulk select bar ── */}
      {selectMode && (
        <div className="flex items-center justify-between gap-2 border-t border-border/60 bg-card px-4 py-3 md:px-6 shrink-0 flex-wrap">
          <div className="flex items-center gap-2">
            <button
              onClick={selected.size === filtered?.length ? deselectAll : selectAll}
              className="flex items-center gap-2 rounded-lg border border-border px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              {selected.size === filtered?.length ? "Deselect All" : "Select All"}
            </button>
            <span className="rounded-full bg-primary/15 px-2.5 py-0.5 text-sm font-semibold text-primary">
              {selected.size} selected
            </span>
          </div>
          <div className="flex items-center gap-2">
            {activePlaylist && playlists.some((p) => p._id === activePlaylist.id) && (
              <button
                onClick={() => addToPlaylistBulk(activePlaylist.id)}
                disabled={selected.size === 0}
                className="rounded-lg bg-primary px-4 py-1.5 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-40"
              >
                Add to {activePlaylist.name}
              </button>
            )}
            <button
              onClick={exitSelectMode}
              className="rounded-lg border border-border px-4 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              Done
            </button>
          </div>
        </div>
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

/* ── MarqueeTitle ─────────────────────────────────────────────────────────── */
function MarqueeTitle({ text, className = "" }: { text: string; className?: string }) {
  const boxRef = useRef<HTMLSpanElement>(null);
  const measureRef = useRef<HTMLSpanElement>(null);
  const [overflow, setOverflow] = useState(false);

  useEffect(() => {
    const checkOverflow = () => {
      if (measureRef.current && boxRef.current) {
        setOverflow(measureRef.current.offsetWidth > boxRef.current.clientWidth + 1);
      }
    };
    checkOverflow();
    window.addEventListener("resize", checkOverflow);
    return () => window.removeEventListener("resize", checkOverflow);
  }, [text]);

  const duration = `${Math.max(8, text.length * 0.4)}s`;

  return (
    <span ref={boxRef} className={`relative block min-w-0 overflow-hidden ${className}`}>
      <span ref={measureRef} className="invisible absolute whitespace-nowrap">{text}</span>
      {overflow ? (
        <span className="marquee-track" style={{ animationDuration: duration }}>
          <span className="pr-12">{text}</span>
          <span className="pr-12">{text}</span>
          <span className="pr-12">{text}</span>
        </span>
      ) : (
        <span className="block truncate">{text}</span>
      )}
    </span>
  );
}

/* ── TrackInfo ────────────────────────────────────────────────────────────── */
function TrackInfo({ title, artist, isActive = false, isPlaying = false, className = "" }: {
  title: string; artist?: string; isActive?: boolean; isPlaying?: boolean; className?: string;
}) {
  return (
    <div className={`flex min-w-0 flex-1 items-center gap-1 ${className}`}>
      {isPlaying && (
        <div className="flex shrink-0 items-end gap-0.5 h-4">
          <span className="w-0.5 rounded-full bg-primary eq-bar-1" style={{ minHeight: "2px" }} />
          <span className="w-0.5 rounded-full bg-primary eq-bar-2" style={{ minHeight: "2px" }} />
          <span className="w-0.5 rounded-full bg-primary eq-bar-3" style={{ minHeight: "2px" }} />
        </div>
      )}
      <span className={`min-w-0 shrink truncate text-sm font-semibold leading-snug ${isActive ? "text-primary" : "text-foreground"}`}>
        {title}
      </span>
      {artist && (
        <span className="max-w-[50%] shrink truncate font-mono text-xs text-muted-foreground">
          {artist}
        </span>
      )}
    </div>
  );
}
