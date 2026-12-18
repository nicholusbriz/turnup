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
  playUrl: string | null;
  linkedIds?: string[];
};

type PlaylistSummary = {
  _id: string;
  name: string;
  trackCount: number;
  trackIds?: string[];
};

export default function PlaylistsContent() {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [menuId, setMenuId] = useState<string | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<{ id: string; name: string } | null>(null);
  const [linkMode, setLinkMode] = useState(false);
  const [linkSel, setLinkSel] = useState<Set<string>>(new Set());
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [detailQuery, setDetailQuery] = useState("");
  const [error, setError] = useState("");
  const { current, isPlaying: playerPlaying, play, setQueue } = usePlayer();
  const queryClient = useQueryClient();

  useEffect(() => {
    try {
      const raw = localStorage.getItem("atbriz:active-playlist");
      if (raw) setActiveId(JSON.parse(raw).id);
    } catch {}
  }, []);

  const markActive = (id: string, name: string) => {
    if (activeId === id) {
      localStorage.removeItem("atbriz:active-playlist");
      setActiveId(null);
    } else {
      localStorage.setItem("atbriz:active-playlist", JSON.stringify({ id, name }));
      setActiveId(id);
    }
  };

  const { data: listData, isLoading } = useQuery<{ playlists: PlaylistSummary[] }>({
    queryKey: ["playlists"],
    queryFn: async () => {
      const r = await fetch("/api/playlists");
      if (!r.ok) throw new Error();
      return r.json();
    },
  });

  const { data: detail } = useQuery<{
    playlist: { _id: string; name: string };
    tracks: Track[];
  }>({
    queryKey: ["playlist", selectedId],
    enabled: !!selectedId,
    queryFn: async () => {
      const r = await fetch(`/api/playlists/${selectedId}`);
      if (!r.ok) throw new Error();
      return r.json();
    },
  });

  const { data: allTracksData } = useQuery<{ tracks: Track[] }>({
    queryKey: ["all-tracks"],
    queryFn: async () => {
      const r = await fetch("/api/tracks");
      if (!r.ok) throw new Error();
      return r.json();
    },
  });

  const tracks = detail?.tracks ?? null;
  const allTracks = allTracksData?.tracks ?? [];

  useEffect(() => {
    if (tracks) setQueue(tracks.filter((t) => t.playUrl));
  }, [tracks, setQueue]);

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["playlists"] });
    queryClient.invalidateQueries({ queryKey: ["playlist", selectedId] });
    queryClient.invalidateQueries({ queryKey: ["tracks"] });
  };

  const createPlaylist = async () => {
    const name = newName.trim();
    if (!name) return;
    setNewName("");
    setShowCreateForm(false);
    await fetch("/api/playlists", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    refresh();
  };

  const deletePlaylist = async () => {
    if (!confirmTarget) return;
    const id = confirmTarget.id;
    setConfirmTarget(null);
    await fetch(`/api/playlists/${id}`, { method: "DELETE" });
    if (selectedId === id || activeId === id) {
      setSelectedId(null);
      setActiveId(null);
      localStorage.removeItem("atbriz:active-playlist");
    }
    refresh();
  };

  const confirmDialog = confirmTarget && (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 px-4">
      <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-5 shadow-2xl">
        <h2 className="text-base font-semibold">Delete playlist?</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          <span className="font-medium text-foreground">{confirmTarget.name}</span> will
          be deleted. Tracks stay in your library.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            onClick={() => setConfirmTarget(null)}
            className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            Cancel
          </button>
          <button
            onClick={deletePlaylist}
            className="rounded-lg bg-red-500 px-4 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90"
          >
            Delete
          </button>
        </div>
      </div>
    </div>
  );

  const removeTrack = async (trackId: string) => {
    setMenuId(null);
    if (!selectedId) return;
    await fetch(`/api/playlists/${selectedId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ remove: trackId }),
    });
    refresh();
  };

  const playlists = listData?.playlists ?? [];

  const openPlaylist = (id: string, _name: string) => {
    setSelectedId(id);
  };

  const toggleLinkSel = (id: string) => {
    setLinkSel((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const exitLinkMode = () => {
    setLinkMode(false);
    setLinkSel(new Set());
    setDetailQuery("");
  };

  const exitSelectMode = () => {
    setSelectMode(false);
    setSelected(new Set());
  };

  const enterLinkMode = () => {
    setLinkMode(true);
    setLinkSel(new Set());
    setSelectMode(false);
    setSelected(new Set());
    setDetailQuery("");
  };

  const enterSelectMode = () => {
    setSelectMode(true);
    setSelected(new Set());
    setLinkMode(false);
    setLinkSel(new Set());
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
    if (tracks) {
      setSelected(new Set(tracks.map((t) => t._id)));
    }
  };

  const deselectAll = () => {
    setSelected(new Set());
  };

  const downloadSelected = async () => {
    const ids = [...selected];
    if (ids.length === 0) return;

    for (const id of ids) {
      const track = tracks?.find((t) => t._id === id);
      if (track && track.playUrl) {
        try {
          const res = await fetch(track.playUrl);
          if (!res.ok) continue;
          const blob = await res.blob();
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = track.fileName || `${track.title}.mp3`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          URL.revokeObjectURL(url);
          await new Promise((resolve) => setTimeout(resolve, 500));
        } catch {
          // Continue with other tracks even if one fails
        }
      }
    }
    exitSelectMode();
  };

  const checkExactlyTwoLinked = (): boolean => {
    if (linkSel.size !== 2) return false;
    const ids = [...linkSel];
    const trackA = tracks?.find((t) => t._id === ids[0]);
    const trackB = tracks?.find((t) => t._id === ids[1]);
    if (!trackA || !trackB) return false;
    return !!(trackA.linkedIds?.includes(ids[1]) && trackB.linkedIds?.includes(ids[0]));
  };

  const matchesSearch = (track: Track): boolean => {
    const dq = detailQuery.trim().toLowerCase();
    if (!dq) return true;
    return (
      track.title.toLowerCase().includes(dq) ||
      (track.artist ?? "").toLowerCase().includes(dq) ||
      (track.bpm != null && String(track.bpm).includes(dq)) ||
      (track.key ?? "").toLowerCase().includes(dq)
    );
  };

  const getGroupedAndSortedTracks = (
    tracksToSort: Track[]
  ): { groups: Track[][]; ungrouped: Track[] } => {
    const visited = new Set<string>();
    const groups: Track[][] = [];
    const ungrouped: Track[] = [];

    tracksToSort.forEach((track) => {
      if (visited.has(track._id)) return;

      const cluster: Track[] = [];
      const queue: Track[] = [track];
      visited.add(track._id);

      while (queue.length > 0) {
        const current = queue.shift()!;
        cluster.push(current);

        current.linkedIds?.forEach((linkedId) => {
          const linkedTrack = tracksToSort.find((t) => t._id === linkedId);
          if (linkedTrack && !visited.has(linkedTrack._id)) {
            visited.add(linkedTrack._id);
            queue.push(linkedTrack);
          }
        });
      }

      if (cluster.length > 1) {
        cluster.sort((a, b) => (a.bpm ?? 999) - (b.bpm ?? 999));
        groups.push(cluster);
      } else {
        ungrouped.push(track);
      }
    });

    ungrouped.sort((a, b) => {
      const bpmA = a.bpm ?? 999;
      const bpmB = b.bpm ?? 999;
      if (bpmA !== bpmB) return bpmA - bpmB;
      const keyA = a.key ?? "";
      const keyB = b.key ?? "";
      return keyA.localeCompare(keyB);
    });
    groups.sort((a, b) => (a[0]?.bpm ?? 999) - (b[0]?.bpm ?? 999));

    return { groups, ungrouped };
  };

  const applyLinks = async (action: "link" | "unlink") => {
    const ids = [...linkSel];
    if (ids.length < 2) return;
    await fetch("/api/tracks/link", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids, action }),
    });
    queryClient.invalidateQueries({ queryKey: ["playlist", selectedId] });
    queryClient.invalidateQueries({ queryKey: ["tracks"] });
    exitLinkMode();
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

  const listSearchQuery = detailQuery.trim().toLowerCase();

  const allPlaylistTrackIds = new Set<string>();
  playlists.forEach((p) => {
    p.trackIds?.forEach((id: string) => allPlaylistTrackIds.add(id));
  });
  const allPlaylistTracks = allTracks.filter((t) => allPlaylistTrackIds.has(t._id));

  const listSearchResults = listSearchQuery
    ? allPlaylistTracks.filter(
        (t) =>
          t.title.toLowerCase().includes(listSearchQuery) ||
          (t.artist ?? "").toLowerCase().includes(listSearchQuery) ||
          (t.bpm != null && String(t.bpm).includes(listSearchQuery)) ||
          (t.key ?? "").toLowerCase().includes(listSearchQuery)
      )
    : null;

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col px-4 py-8 sm:px-10">
      {/* Header Navigation */}
      <div className="flex items-center gap-2 border-b border-border/50 pb-4 mb-6">
        <button
          onClick={() => {
            setSelectedId(null);
            setShowCreateForm(false);
          }}
          className={`shrink-0 rounded-xl px-4 py-2 text-sm font-medium transition-all duration-200 ${
            !selectedId
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:bg-accent hover:text-foreground"
          }`}
        >
          Create
        </button>
        <div className="flex-1 overflow-x-auto scrollbar-hide">
          <div className="flex gap-1">
            {playlists.map((p) => (
              <button
                key={p._id}
                onClick={() => {
                  openPlaylist(p._id, p.name);
                  setShowCreateForm(false);
                }}
                className={`shrink-0 rounded-xl px-4 py-2 text-sm font-medium transition-all duration-200 ${
                  selectedId === p._id
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground"
                }`}
              >
                {p.name}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Search Input - Only on Create view */}
      {!selectedId && (
        <div className="flex items-center gap-3 bg-muted/30 rounded-2xl px-4 py-3 border border-border/50">
          <svg
            viewBox="0 0 24 24"
            className="h-4 w-4 text-muted-foreground"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.3-4.3" />
          </svg>
          <input
            value={detailQuery}
            onChange={(e) => setDetailQuery(e.target.value)}
            placeholder="Search all tracks from all playlists..."
            className="min-w-0 flex-1 bg-transparent border-none outline-none text-sm placeholder:text-muted-foreground/60"
          />
          {listSearchResults && (
            <button
              onClick={() => setDetailQuery("")}
              className="shrink-0 rounded-lg px-3 py-1.5 text-sm text-muted-foreground hover:bg-accent hover:text-foreground transition-colors"
            >
              Clear
            </button>
          )}
          <>
            {showCreateForm ? (
              <>
                <input
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && createPlaylist()}
                  placeholder="New playlist name..."
                  className="shrink-0 w-48 rounded-xl border border-border bg-muted px-3 py-1.5 text-sm outline-none placeholder:text-muted-foreground/60 focus:border-primary/60"
                />
                <button
                  onClick={createPlaylist}
                  disabled={!newName.trim()}
                  className="shrink-0 rounded-xl bg-primary px-4 py-1.5 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-40"
                >
                  Create
                </button>
                <button
                  onClick={() => setShowCreateForm(false)}
                  className="shrink-0 rounded-lg border border-border px-3 py-1.5 text-sm font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
                >
                  Cancel
                </button>
              </>
            ) : (
              <button
                onClick={() => setShowCreateForm(true)}
                className="shrink-0 rounded-xl bg-primary px-4 py-1.5 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90"
              >
                Create
              </button>
            )}
          </>
        </div>
      )}

      {/* Search Results - Only on Create view */}
      {!selectedId && listSearchResults && listSearchResults.length > 0 && (
        <div className="mt-4">
          <h3 className="text-sm font-semibold text-muted-foreground mb-2">
            Search Results ({listSearchResults.length} tracks)
          </h3>
          <ul className="space-y-0.5">
            {listSearchResults.map((track) => {
              const isPlaying = current?._id === track._id && playerPlaying;

              return (
                <li
                  key={track._id}
                  className="flex items-center gap-1 px-1 py-1 text-[13px] rounded-lg hover:bg-accent/30"
                >
                  <span className="w-9 shrink-0 text-muted-foreground">{track.bpm ?? ""}</span>
                  <span className="w-7 shrink-0 text-muted-foreground">{track.key || ""}</span>
                  <TrackInfo title={track.title} artist={track.artist} className="flex-[2]" />
                  <div className="relative ml-auto flex shrink-0 items-center">
                    <button
                      onClick={() => downloadTrack(track)}
                      disabled={!track.playUrl}
                      aria-label="Download track"
                      className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-30"
                    >
                      <svg
                        viewBox="0 0 24 24"
                        className="h-4 w-4"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M12 3v12m0 0 4-4m-4 4-4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
                      </svg>
                    </button>
                    <button
                      onClick={() => play(track)}
                      disabled={!track.playUrl}
                      aria-label={isPlaying ? "Pause" : "Play"}
                      className="flex h-8 w-8 items-center justify-center rounded-full text-foreground transition-colors hover:bg-accent disabled:opacity-30"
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
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {!selectedId && listSearchResults && listSearchResults.length === 0 && (
        <p className="mt-8 text-center text-sm text-muted-foreground">
          No tracks found matching your search.
        </p>
      )}

      {/* Main Content Area */}
      {!selectedId && !listSearchQuery ? (
        // Create Playlist View
        <div className="mt-8">
          <h2 className="text-lg font-bold tracking-tight mb-4">Your Playlists</h2>
          {playlists.length === 0 && !isLoading && (
            <div className="flex flex-col items-center gap-4 text-center px-4 mt-12">
              <div className="w-16 h-16 rounded-full bg-muted/50 flex items-center justify-center">
                <svg
                  viewBox="0 0 24 24"
                  className="h-8 w-8 text-muted-foreground/50"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M9 18V5l12-2v13" />
                  <circle cx="6" cy="18" r="3" />
                  <circle cx="18" cy="16" r="3" />
                </svg>
              </div>
              <p className="text-sm text-muted-foreground">
                No playlists yet. Click &quot;Create&quot; above to create your first playlist.
              </p>
            </div>
          )}
          {playlists.length > 0 && (
            <ul className="space-y-2">
              {playlists.map((p) => (
                <li
                  key={p._id}
                  className={`group flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200 ${
                    activeId === p._id
                      ? "bg-primary/5 ring-1 ring-primary/20"
                      : "hover:bg-accent/30"
                  }`}
                >
                  <button
                    onClick={() => openPlaylist(p._id, p.name)}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  >
                    <div
                      className={`h-12 w-12 rounded-lg flex items-center justify-center ${
                        activeId === p._id ? "bg-primary/20" : "bg-muted/50"
                      }`}
                    >
                      <svg
                        viewBox="0 0 24 24"
                        className="h-6 w-6 text-primary"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M9 18V5l12-2v13" />
                        <circle cx="6" cy="18" r="3" />
                        <circle cx="18" cy="16" r="3" />
                      </svg>
                    </div>
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-medium leading-tight text-foreground">
                          {p.name}
                        </span>
                        {activeId === p._id && (
                          <span className="shrink-0 rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-semibold text-primary">
                            Active
                          </span>
                        )}
                      </div>
                      <span className="text-xs text-muted-foreground">
                        {p.trackCount} track{p.trackCount === 1 ? "" : "s"}
                      </span>
                    </div>
                  </button>
                  <button
                    onClick={() => markActive(p._id, p.name)}
                    className={`hidden sm:shrink-0 sm:rounded-lg sm:px-3 sm:py-1.5 sm:text-xs sm:font-medium transition-all duration-200 ${
                      activeId === p._id
                        ? "bg-primary/15 text-primary"
                        : "text-muted-foreground hover:bg-accent hover:text-foreground"
                    }`}
                  >
                    {activeId === p._id ? "Active" : "Make active"}
                  </button>
                  <div className="relative shrink-0">
                    <button
                      onClick={() => setMenuId(menuId === p._id ? null : p._id)}
                      aria-label="Playlist options"
                      className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-all duration-200 hover:bg-accent hover:text-foreground hover:scale-110"
                    >
                      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor">
                        <circle cx="12" cy="5" r="1.6" />
                        <circle cx="12" cy="12" r="1.6" />
                        <circle cx="12" cy="19" r="1.6" />
                      </svg>
                    </button>
                    {menuId === p._id && (
                      <>
                        <div className="fixed inset-0 z-40" onClick={() => setMenuId(null)} />
                        <div className="absolute right-0 top-full z-50 mt-1 w-44 overflow-hidden rounded-xl border border-border bg-card py-1 shadow-lg">
                          <button
                            onClick={() => {
                              setMenuId(null);
                              markActive(p._id, p.name);
                            }}
                            className="flex w-full px-4 py-2 text-left text-sm transition-colors hover:bg-accent"
                          >
                            {activeId === p._id ? "Remove active" : "Make active"}
                          </button>
                          <button
                            onClick={() => {
                              setMenuId(null);
                              setConfirmTarget({ id: p._id, name: p.name });
                            }}
                            className="flex w-full px-4 py-2 text-left text-sm text-red-400 transition-colors hover:bg-accent"
                          >
                            Delete playlist
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        // Selected Playlist Content
        <>
          {detail ? (
            <>
              <div className="mt-4 flex items-center gap-3">
                <h1 className="text-lg font-bold tracking-tight">{detail.playlist.name}</h1>
                <span className="text-sm text-muted-foreground">
                  {tracks?.length ?? 0} tracks
                </span>
                <button
                  onClick={() => (selectMode ? exitSelectMode() : enterSelectMode())}
                  disabled={linkMode}
                  className={`rounded-lg border px-3 py-1 text-sm font-medium transition-colors ${
                    selectMode
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-muted text-foreground hover:border-primary/50"
                  } ${linkMode ? "opacity-50 cursor-not-allowed" : ""}`}
                >
                  Select
                </button>
                <button
                  onClick={() => (linkMode ? exitLinkMode() : enterLinkMode())}
                  disabled={selectMode}
                  className={`rounded-lg border px-3 py-1 text-sm font-medium transition-colors ${
                    linkMode
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-muted text-foreground hover:border-primary/50"
                  } ${selectMode ? "opacity-50 cursor-not-allowed" : ""}`}
                >
                  Link
                </button>
              </div>

              {/* Playlist tracks rendering */}
              {(() => {
                const searchQuery = detailQuery.trim().toLowerCase();

                let searchResults: Track[] | null = null;
                if (searchQuery && tracks) {
                  const matchedTracks = tracks.filter(
                    (t) =>
                      t.title.toLowerCase().includes(searchQuery) ||
                      (t.artist ?? "").toLowerCase().includes(searchQuery) ||
                      (t.bpm != null && String(t.bpm).includes(searchQuery)) ||
                      (t.key ?? "").toLowerCase().includes(searchQuery)
                  );

                  const linkedTrackIds = new Set<string>();
                  matchedTracks.forEach((track) => {
                    track.linkedIds?.forEach((id) => linkedTrackIds.add(id));
                  });

                  const allResults = [...matchedTracks];
                  linkedTrackIds.forEach((id) => {
                    const linkedTrack = allResults.find((t) => t._id === id);
                    if (linkedTrack && !matchedTracks.find((t) => t._id === id)) {
                      allResults.push(linkedTrack);
                    }
                  });

                  searchResults = allResults;
                }

                // FIX: guard against `tracks === null` before spreading
                const tracksToDisplay: Track[] = linkMode
                  ? [...(tracks ?? [])]
                  : searchResults ?? tracks ?? [];

                const visibleTracks = tracksToDisplay.filter((t) => {
                  if (linkMode) {
                    return (
                      linkSel.has(t._id) ||
                      !searchQuery ||
                      (searchResults && searchResults.some((sr) => sr._id === t._id))
                    );
                  }
                  return searchResults !== null || matchesSearch(t);
                });

                const { groups, ungrouped } = getGroupedAndSortedTracks(visibleTracks);

                return (
                  <>
                    <div className="mt-3 flex items-center gap-2">
                      <input
                        value={detailQuery}
                        onChange={(e) => setDetailQuery(e.target.value)}
                        placeholder={
                          linkMode ? "Search tracks to link..." : "Search in playlist..."
                        }
                        className="min-w-0 flex-1 rounded-xl border border-border bg-muted px-3 py-1.5 text-sm outline-none placeholder:text-muted-foreground/60 focus:border-primary/60 sm:max-w-64"
                      />
                      {detailQuery && (
                        <button
                          onClick={() => setDetailQuery("")}
                          className="shrink-0 rounded-lg border border-border px-3 py-1.5 text-sm text-muted-foreground hover:bg-accent hover:text-foreground"
                        >
                          Clear
                        </button>
                      )}
                    </div>

                    {visibleTracks.length === 0 && (
                      <p className="mt-16 text-center text-sm text-muted-foreground">
                        {detailQuery.trim()
                          ? "No tracks found matching your search."
                          : "No tracks in this playlist yet. Add tracks from the Library ⋮ menu."}
                      </p>
                    )}

                    <ul className="mt-4 space-y-0.5">
                      {/* Groups */}
                      {groups.map((group, groupIndex) => (
                        <li key={`group-${groupIndex}`} className="space-y-0.5">
                          <div className="flex items-center gap-2 px-2 py-1.5 text-xs font-semibold text-primary/80 uppercase tracking-wider">
                            <svg
                              viewBox="0 0 24 24"
                              className="h-3.5 w-3.5"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                              <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
                            </svg>
                            Group{" "}
                            {["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M", "N", "O", "P", "Q", "R", "S", "T", "U", "V", "W", "X", "Y", "Z"][
                              groupIndex
                            ] || groupIndex + 1}
                            <span className="text-muted-foreground font-normal">
                              ({group.length} tracks)
                            </span>
                          </div>
                          {group.map((track) =>
                            renderTrackItem(track, true, groupIndex, searchResults)
                          )}
                        </li>
                      ))}

                      {/* Ungrouped */}
                      {ungrouped.map((track) =>
                        renderTrackItem(track, false, undefined, searchResults)
                      )}
                    </ul>

                    {/* Select Mode Bar */}
                    {selectMode && (
                      <div className="fixed bottom-4 left-1/2 z-50 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-2 rounded-2xl border border-border bg-card px-4 py-2.5 shadow-xl">
                        <button
                          onClick={
                            selected.size === (tracks?.length ?? 0) ? deselectAll : selectAll
                          }
                          className="flex items-center gap-2 rounded-lg border border-border px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                        >
                          {selected.size === (tracks?.length ?? 0) ? (
                            <svg
                              viewBox="0 0 24 24"
                              className="h-4 w-4"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <rect x="3" y="3" width="18" height="18" rx="2" />
                              <path d="M8 12h8" />
                            </svg>
                          ) : (
                            <svg
                              viewBox="0 0 24 24"
                              className="h-4 w-4"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <rect x="3" y="3" width="18" height="18" rx="2" />
                              <path d="M9 12l2 2 4-4" />
                            </svg>
                          )}
                          {selected.size === (tracks?.length ?? 0) ? "Deselect All" : "Select All"}
                        </button>
                        <span className="rounded-full bg-primary/15 px-2.5 py-0.5 text-sm font-semibold text-primary">
                          {selected.size} selected
                        </span>
                        <button
                          onClick={downloadSelected}
                          disabled={selected.size === 0}
                          className="rounded-lg bg-primary px-4 py-1.5 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-40"
                        >
                          Download All
                        </button>
                        <button
                          onClick={exitSelectMode}
                          className="rounded-lg border border-border px-4 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                        >
                          Done
                        </button>
                      </div>
                    )}

                    {/* Link Mode Bar */}
                    {linkMode && (
                      <div className="fixed bottom-4 left-1/2 z-50 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-2 rounded-2xl border border-border bg-card px-4 py-2.5 shadow-xl">
                        <span className="rounded-full bg-primary/15 px-2.5 py-0.5 text-sm font-semibold text-primary">
                          {linkSel.size} selected
                        </span>
                        {linkSel.size >= 2 && checkExactlyTwoLinked() && (
                          <span className="text-sm text-green-500 font-medium">Linked</span>
                        )}
                        {linkSel.size >= 2 && !checkExactlyTwoLinked() && (
                          <span className="text-sm text-muted-foreground font-medium">
                            Not linked
                          </span>
                        )}
                        {linkSel.size >= 2 && checkExactlyTwoLinked() && (
                          <button
                            onClick={() => applyLinks("unlink")}
                            className="rounded-lg border border-border px-4 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                          >
                            Unlink
                          </button>
                        )}
                        {!checkExactlyTwoLinked() && linkSel.size >= 2 && (
                          <button
                            onClick={() => applyLinks("link")}
                            className="rounded-lg bg-primary px-4 py-1.5 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90"
                          >
                            Link
                          </button>
                        )}
                        <button
                          onClick={exitLinkMode}
                          className="rounded-lg border border-border px-4 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                        >
                          Done
                        </button>
                      </div>
                    )}
                  </>
                );
              })()}
            </>
          ) : null}
        </>
      )}
      {confirmDialog}
    </main>
  );

  function renderTrackItem(
    track: Track,
    isGrouped: boolean,
    groupIndex?: number,
    searchResults?: Track[] | null
  ) {
    const isPlaying = current?._id === track._id && playerPlaying;
    const menuOpen = menuId === track._id;
    const isLinkSel = linkSel.has(track._id);
    const isSelected = selected.has(track._id);
    const hasLinks = (track.linkedIds?.length ?? 0) > 0;
    const linkedToSelected =
      linkSel.size > 1 &&
      [...linkSel].some(
        (selId) => selId !== track._id && track.linkedIds?.includes(selId)
      );
    const isPinnedBySearch =
      linkMode && isLinkSel && detailQuery.trim() && !matchesSearch(track);
    const isLinkedToSearchResult =
      searchResults &&
      searchResults.some(
        (sr) =>
          sr._id !== track._id &&
          (track.linkedIds?.includes(sr._id) || sr.linkedIds?.includes(track._id))
      );
    const isSearchMatch =
      searchResults &&
      searchResults.find((sr) => sr._id === track._id) &&
      matchesSearch(track);

    return (
      <div
        key={track._id}
        onClick={
          linkMode
            ? () => toggleLinkSel(track._id)
            : selectMode
            ? () => toggleSelect(track._id)
            : undefined
        }
        className={`flex items-center gap-1 px-1 py-1 ${isGrouped ? "pl-6" : ""} text-[13px] ${
          linkMode || selectMode ? "cursor-pointer rounded-lg" : ""
        } ${isLinkSel ? "bg-primary/10" : ""} ${isSelected ? "bg-primary/10" : ""} ${
          isPinnedBySearch ? "opacity-60" : ""
        } ${isLinkedToSearchResult && !isSearchMatch ? "bg-blue-500/5" : ""}`}
      >
        {(linkMode || selectMode) && (
          <span
            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 transition-colors ${
              isLinkSel || isSelected
                ? "border-primary bg-primary text-primary-foreground"
                : "border-muted-foreground/50"
            }`}
          >
            {(isLinkSel || isSelected) && (
              <svg
                viewBox="0 0 24 24"
                className="h-3.5 w-3.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M4 12l5 5L20 7" />
              </svg>
            )}
          </span>
        )}
        <span className="w-9 shrink-0 text-muted-foreground">{track.bpm ?? ""}</span>
        <span className="w-7 shrink-0 text-muted-foreground">{track.key || ""}</span>
        <TrackInfo title={track.title} artist={track.artist} className="flex-[2]" />
        {isLinkedToSearchResult && !isSearchMatch && (
          <span className="shrink-0 rounded bg-blue-500/20 px-1.5 py-0.5 text-[10px] font-medium text-blue-400">
            Linked
          </span>
        )}
        {hasLinks && (
          <svg
            viewBox="0 0 24 24"
            className={`h-3.5 w-3.5 shrink-0 ${
              linkedToSelected ? "text-green-500" : "text-primary"
            }`}
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <title>{linkedToSelected ? "Linked to selected track" : "Linked tracks"}</title>
            <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
            <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
          </svg>
        )}

        <div
          className="relative ml-auto flex shrink-0 items-center"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            onClick={() => downloadTrack(track)}
            disabled={!track.playUrl}
            aria-label="Download track"
            className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-30"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-4 w-4"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 3v12m0 0 4-4m-4 4-4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
            </svg>
          </button>
          <button
            onClick={() => play(track)}
            disabled={!track.playUrl}
            aria-label={isPlaying ? "Pause" : "Play"}
            className="flex h-8 w-8 items-center justify-center rounded-full text-foreground transition-colors hover:bg-accent disabled:opacity-30"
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
            onClick={() => setMenuId(menuOpen ? null : track._id)}
            aria-label="Track options"
            className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor">
              <circle cx="12" cy="5" r="1.6" />
              <circle cx="12" cy="12" r="1.6" />
              <circle cx="12" cy="19" r="1.6" />
            </svg>
          </button>
          {menuOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setMenuId(null)} />
              <div className="absolute right-0 top-full z-50 mt-1 w-44 overflow-hidden rounded-xl border border-border bg-card py-1 shadow-lg">
                <button
                  onClick={() => removeTrack(track._id)}
                  className="flex w-full px-4 py-2 text-left text-sm transition-colors hover:bg-accent"
                >
                  Remove from playlist
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    );
  }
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
        <MarqueeTitle text={artist} className="text-xs text-muted-foreground leading-tight" />
      )}
    </div>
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
    <span ref={boxRef} className={`relative block min-w-0 overflow-hidden ${className}`}>
      <span ref={measureRef} className="invisible absolute whitespace-nowrap">
        {text}
      </span>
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