"use client";

import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { usePlayer } from "./player-context";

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
};

type PlaylistSummary = {
  _id: string;
  name: string;
  trackCount: number;
  trackIds: string[];
};

const sorts = [
  { value: "-createdAt", label: "Newest" },
  { value: "title", label: "Title A–Z" },
  { value: "bpm", label: "BPM" },
  { value: "key", label: "Key" },
] as const;

export default function LibraryContent() {
  const [error, setError] = useState("");
  const [sort, setSort] = useState<string>("-createdAt");
  const [query, setQuery] = useState("");
  const [menuId, setMenuId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [viewFilter, setViewFilter] = useState<"unassigned" | "all">("unassigned");
  const [control, setControl] = useState("view:unassigned");
  const [activePlaylist, setActivePlaylist] = useState<{ id: string; name: string } | null>(null);
  const { current, isPlaying: playerPlaying, play, setQueue } = usePlayer();
  const queryClient = useQueryClient();

  const { data, isLoading, isError } = useQuery<{ tracks: Track[] }>({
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
    try {
      const raw = localStorage.getItem("atbriz:active-playlist");
      if (raw) setActivePlaylist(JSON.parse(raw));
    } catch {}
  }, []);

  useEffect(() => {
    if (tracks) setQueue(tracks.filter((t) => t.playUrl));
  }, [tracks, setQueue]);

  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: ["tracks"] });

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

  const downloadTrack = async (track: Track) => {
    if (!track.playUrl) return;
    try {
      const res = await fetch(track.playUrl);
      if (!res.ok) throw new Error();
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = track.fileName || `${track.title}.mp3`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      setError("Download failed.");
    }
  };

  const closeMenu = () => setMenuId(null);

  const deleteTrack = async (track: Track, mode: "track" | "all") => {
    closeMenu();
    setBusyId(track._id);
    try {
      await fetch(`/api/tracks/${track._id}?mode=${mode}`, {
        method: "DELETE",
      });
      refresh();
    } finally {
      setBusyId(null);
    }
  };

  const exitSelectMode = () => {
    setSelectMode(false);
    setSelected(new Set());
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
    if (filtered) {
      setSelected(new Set(filtered.map((t) => t._id)));
    }
  };

  const deselectAll = () => {
    setSelected(new Set());
  };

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

  const q = query.trim().toLowerCase();
  const assignedIds = new Set(playlists.flatMap((p) => p.trackIds));
  const filtered = tracks?.filter((t) => {
    const matchesQuery =
      !q ||
      t.title.toLowerCase().includes(q) ||
      (t.artist ?? "").toLowerCase().includes(q) ||
      (t.bpm != null && String(t.bpm).includes(q)) ||
      (t.key ?? "").toLowerCase().includes(q);
    if (!matchesQuery) return false;
    if (q) return true; // search always returns all tracks
    if (viewFilter === "unassigned") return !assignedIds.has(t._id);
    return true;
  });

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col px-4 py-8 sm:px-10">
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight">Library</h1>
        <p className="text-sm text-muted-foreground mt-1">
          {activePlaylist ? (
            <span className="text-primary">Active: {activePlaylist.name}</span>
          ) : (
            "No active playlist selected"
          )}
        </p>
      </div>

      <div className="flex items-center gap-3 bg-muted/30 rounded-2xl px-4 py-3 border border-border/50">
        <svg viewBox="0 0 24 24" className="h-4 w-4 text-muted-foreground" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="11" cy="11" r="8" />
          <path d="m21 21-4.3-4.3" />
        </svg>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by title, artist, BPM, or key..."
          className="min-w-0 flex-1 bg-transparent border-none outline-none text-sm placeholder:text-muted-foreground/60"
        />
        <div className="w-px h-5 bg-border"></div>
        <select
          value={control}
          onChange={(e) => {
            const v = e.target.value;
            setControl(v);
            if (v === "view:unassigned") setViewFilter("unassigned");
            else if (v === "view:all") setViewFilter("all");
            else setSort(v);
          }}
          className="bg-transparent border-none outline-none text-sm text-muted-foreground cursor-pointer"
        >
          <optgroup label="View">
            <option value="view:unassigned">Not in playlist</option>
            <option value="view:all">All tracks</option>
          </optgroup>
          <optgroup label="Sort">
            {sorts.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </optgroup>
        </select>
        <div className="w-px h-5 bg-border"></div>
        <span className="text-xs text-muted-foreground">
          {isLoading ? "..." : `${filtered?.length ?? tracks?.length ?? 0} tracks`}
        </span>
        <button
          onClick={() => (selectMode ? exitSelectMode() : setSelectMode(true))}
          className={`shrink-0 rounded-lg px-3 py-1.5 text-sm font-medium transition-all duration-200 ${
            selectMode
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:bg-accent hover:text-foreground"
          }`}
        >
          {selectMode ? "Done" : "Select"}
        </button>
      </div>

      {(error || isError) && <p className="mt-8 text-sm text-red-400">{error || "Could not load your library."}</p>}

      {filtered && filtered.length === 0 && !error && !isError && (
        <div className="mt-20 flex flex-col items-center gap-4 text-center px-4">
          <div className="w-16 h-16 rounded-full bg-muted/50 flex items-center justify-center">
            <svg viewBox="0 0 24 24" className="h-8 w-8 text-muted-foreground/50" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 18V5l12-2v13" />
              <circle cx="6" cy="18" r="3" />
              <circle cx="18" cy="16" r="3" />
            </svg>
          </div>
          <p className="text-lg font-medium">
            {q
              ? "No tracks match your search"
              : tracks && tracks.length > 0
                ? "No unassigned tracks"
                : "No tracks yet"}
          </p>
          <p className="text-sm text-muted-foreground max-w-sm">
            {q
              ? "Try a different title, artist, BPM or key."
              : tracks && tracks.length > 0
                ? "Every track is in a playlist — switch to All to see them."
                : "Head to the Upload tab and add your first track."}
          </p>
        </div>
      )}

      <ul className="mt-6 space-y-1">
        {filtered?.map((track) => {
          const isPlaying = current?._id === track._id && playerPlaying;
          const hasSong = !!track.playUrl;
          const menuOpen = menuId === track._id;
          const isSelected = selected.has(track._id);
          return (
            <li
              key={track._id}
              onClick={selectMode ? () => toggleSelect(track._id) : undefined}
              className={`group flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all duration-200 ${
                selectMode ? "cursor-pointer hover:bg-accent/50" : "hover:bg-accent/30"
              } ${isSelected ? "bg-primary/10 ring-1 ring-primary/30" : ""} ${isPlaying ? "bg-primary/5" : ""}`}
            >
              {selectMode && (
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 transition-colors ${
                    isSelected
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-muted-foreground/50 bg-transparent"
                  }`}
                >
                  {isSelected && (
                    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M4 12l5 5L20 7" />
                    </svg>
                  )}
                </span>
              )}
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <div className="flex shrink-0 items-center gap-2 w-16">
                  <span className="text-xs font-mono text-muted-foreground/80 w-8">
                    {track.bpm ?? "--"}
                  </span>
                  <span className="text-xs font-medium text-muted-foreground/80 w-6">
                    {track.key || "--"}
                  </span>
                </div>
                <TrackInfo
                  title={track.title}
                  artist={track.artist}
                  className="flex-1"
                />
              </div>

              <div
                className="relative flex shrink-0 items-center gap-1"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  onClick={() => downloadTrack(track)}
                  disabled={!hasSong}
                  aria-label="Download track"
                  className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-all duration-200 hover:bg-accent hover:text-foreground disabled:opacity-30 hover:scale-110"
                >
                  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 3v12m0 0 4-4m-4 4-4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
                  </svg>
                </button>

                <button
                  onClick={() => play(track)}
                  disabled={!hasSong}
                  aria-label={isPlaying ? "Pause" : "Play"}
                  className={`flex h-9 w-9 items-center justify-center rounded-full transition-all duration-200 hover:scale-110 disabled:opacity-30 ${
                    isPlaying
                      ? "bg-primary text-primary-foreground"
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
                  onClick={() => (menuOpen ? closeMenu() : setMenuId(track._id))}
                  aria-label="Track options"
                  className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-all duration-200 hover:bg-accent hover:text-foreground hover:scale-110"
                >
                  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor">
                    <circle cx="12" cy="5" r="1.6" />
                    <circle cx="12" cy="12" r="1.6" />
                    <circle cx="12" cy="19" r="1.6" />
                  </svg>
                </button>

                {menuOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={closeMenu}
                    />
                    <div className="absolute right-0 top-full z-50 mt-1 w-52 overflow-hidden rounded-xl border border-border bg-card py-1 shadow-lg">
                      {activePlaylist &&
                        playlists.some((p) => p._id === activePlaylist.id) && (
                          <button
                            onClick={async () => {
                              const pl = playlists.find((p) => p._id === activePlaylist.id);
                              const member = pl?.trackIds.includes(track._id) ?? false;
                              await togglePlaylist(track, activePlaylist.id, member);
                              closeMenu();
                            }}
                            className="flex w-full px-4 py-2 text-left text-sm transition-colors hover:bg-accent"
                          >
                            {playlists.find((p) => p._id === activePlaylist.id)?.trackIds.includes(track._id)
                              ? `Remove from ${activePlaylist.name}`
                              : `Add to ${activePlaylist.name}`}
                          </button>
                        )}
                      {!hasSong && (
                        <button
                          onClick={() => {
                            closeMenu();
                            window.dispatchEvent(
                              new CustomEvent("atbriz:attach-track", {
                                detail: {
                                  trackId: track._id,
                                  title: track.title,
                                  artist: track.artist,
                                  bpm: track.bpm,
                                  key: track.key,
                                },
                              })
                            );
                          }}
                          className="flex w-full px-4 py-2 text-left text-sm transition-colors hover:bg-accent"
                        >
                          Add track
                        </button>
                      )}
                      {hasSong && (
                        <button
                          onClick={() => deleteTrack(track, "track")}
                          disabled={busyId === track._id}
                          className="flex w-full px-4 py-2 text-left text-sm transition-colors hover:bg-accent disabled:opacity-40"
                        >
                          Delete track only
                        </button>
                      )}
                      <button
                        onClick={() => deleteTrack(track, "all")}
                        disabled={busyId === track._id}
                        className="flex w-full px-4 py-2 text-left text-sm text-red-400 transition-colors hover:bg-accent disabled:opacity-40"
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

      {selectMode && (
        <div className="fixed bottom-4 left-1/2 z-50 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-2 rounded-2xl border border-border bg-card px-4 py-2.5 shadow-xl">
          <button
            onClick={selected.size === filtered?.length ? deselectAll : selectAll}
            className="flex items-center gap-2 rounded-lg border border-border px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            {selected.size === filtered?.length ? (
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="3" width="18" height="18" rx="2" />
                <path d="M8 12h8" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="3" width="18" height="18" rx="2" />
                <path d="M9 12l2 2 4-4" />
              </svg>
            )}
            {selected.size === filtered?.length ? "Deselect All" : "Select All"}
          </button>
          <span className="rounded-full bg-primary/15 px-2.5 py-0.5 text-sm font-semibold text-primary">
            {selected.size} selected
          </span>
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
      )}
    </main>
  );
}

function MarqueeTitle({
  text,
  className = "",
}: {
  text: string;
  className?: string;
}) {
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
    <span
      ref={boxRef}
      className={`relative block min-w-0 overflow-hidden ${className}`}
    >
      <span ref={measureRef} className="invisible absolute whitespace-nowrap">
        {text}
      </span>
      {overflow ? (
        <span
          className="marquee-track"
          style={{ animationDuration: duration }}
        >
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

function TrackInfo({
  title,
  artist,
  className = "",
}: {
  title: string;
  artist?: string;
  className?: string;
}) {
  return (
    <div className={`flex min-w-0 flex-1 flex-col gap-0.5 ${className}`}>
      <span className="truncate text-sm font-medium leading-tight">{title}</span>
      {artist && (
        <MarqueeTitle
          text={artist}
          className="text-xs text-muted-foreground leading-tight"
        />
      )}
    </div>
  );
}
