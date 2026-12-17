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
};

export default function PlaylistsContent() {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [menuId, setMenuId] = useState<string | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<{ id: string; name: string } | null>(null);
  const [linkMode, setLinkMode] = useState(false);
  const [linkSel, setLinkSel] = useState<Set<string>>(new Set());
  const [detailQuery, setDetailQuery] = useState("");
  const [searchResults, setSearchResults] = useState<Track[] | null>(null);
  const [error, setError] = useState("");
  const { current, isPlaying: playerPlaying, play, setQueue } = usePlayer();
  const queryClient = useQueryClient();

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
  };

  const createPlaylist = async () => {
    const name = newName.trim();
    if (!name) return;
    setNewName("");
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

  const openPlaylist = (id: string, name: string) => {
    setSelectedId(id);
    localStorage.setItem("atbriz:active-playlist", JSON.stringify({ id, name }));
  };

  const backToList = () => {
    setSelectedId(null);
    setLinkMode(false);
    setLinkSel(new Set());
    setDetailQuery("");
  };

  const exitLinkMode = () => {
    setLinkMode(false);
    setLinkSel(new Set());
    setDetailQuery("");
  };

  const checkAllLinked = (): boolean => {
    if (linkSel.size < 2) return false;
    const ids = [...linkSel];
    // Check if every selected track is linked to every other selected track
    return ids.every((id) => {
      const track = tracks?.find((t) => t._id === id);
      if (!track) return false;
      const otherIds = ids.filter((oid) => oid !== id);
      return otherIds.every((oid) => track.linkedIds?.includes(oid));
    });
  };

  const checkNoneLinked = (): boolean => {
    if (linkSel.size < 2) return false;
    const ids = [...linkSel];
    // Check if no selected track is linked to any other selected track
    return ids.every((id) => {
      const track = tracks?.find((t) => t._id === id);
      if (!track) return false;
      const otherIds = ids.filter((oid) => oid !== id);
      return !otherIds.some((oid) => track.linkedIds?.includes(oid));
    });
  };

  const checkExactlyTwoLinked = (): boolean => {
    // Only show unlink when exactly 2 tracks are selected AND they are linked to each other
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

  // Group tracks by link clusters and sort by BPM
  const getGroupedAndSortedTracks = (tracksToSort: Track[]): { groups: Track[][], ungrouped: Track[] } => {
    const visited = new Set<string>();
    const groups: Track[][] = [];
    const ungrouped: Track[] = [];

    // Find all link clusters
    tracksToSort.forEach((track) => {
      if (visited.has(track._id)) return;

      // BFS to find all connected tracks
      const cluster: Track[] = [];
      const queue = [track];
      visited.add(track._id);

      while (queue.length > 0) {
        const current = queue.shift()!;
        cluster.push(current);

        // Find all tracks linked to current
        current.linkedIds?.forEach((linkedId) => {
          const linkedTrack = tracksToSort.find((t) => t._id === linkedId);
          if (linkedTrack && !visited.has(linkedTrack._id)) {
            visited.add(linkedTrack._id);
            queue.push(linkedTrack);
          }
        });
      }

      // Only create a group if it has 2+ tracks
      if (cluster.length > 1) {
        // Sort cluster by BPM
        cluster.sort((a, b) => (a.bpm ?? 999) - (b.bpm ?? 999));
        groups.push(cluster);
      } else {
        ungrouped.push(track);
      }
    });

    // Sort ungrouped tracks by BPM
    ungrouped.sort((a, b) => (a.bpm ?? 999) - (b.bpm ?? 999));

    // Sort groups by their lowest BPM
    groups.sort((a, b) => (a[0]?.bpm ?? 999) - (b[0]?.bpm ?? 999));

    return { groups, ungrouped };
  };

  const toggleLinkSel = (id: string) => {
    setLinkSel((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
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

  // Detail view
  if (selectedId && detail) {
    const searchQuery = detailQuery.trim().toLowerCase();
    
    // If searching, show global results with linked tracks
    if (searchQuery && searchResults === null) {
      // Search across all tracks
      const matchedTracks = allTracks.filter((t) =>
        t.title.toLowerCase().includes(searchQuery) ||
        (t.artist ?? "").toLowerCase().includes(searchQuery) ||
        (t.bpm != null && String(t.bpm).includes(searchQuery)) ||
        (t.key ?? "").toLowerCase().includes(searchQuery)
      );
      
      // Include linked tracks of matched tracks
      const linkedTrackIds = new Set<string>();
      matchedTracks.forEach((track) => {
        track.linkedIds?.forEach((id) => linkedTrackIds.add(id));
      });
      
      const allResults = [...matchedTracks];
      linkedTrackIds.forEach((id) => {
        const linkedTrack = allTracks.find((t) => t._id === id);
        if (linkedTrack && !matchedTracks.find((t) => t._id === id)) {
          allResults.push(linkedTrack);
        }
      });
      
      setSearchResults(allResults);
    }
    
    // Clear search results when query is empty
    if (!searchQuery && searchResults !== null) {
      setSearchResults(null);
    }
    
    const tracksToDisplay = searchResults ?? tracks ?? [];
    
    const visibleTracks = tracksToDisplay.filter(
      (t) =>
        // Always show selected tracks in link mode
        (linkMode && linkSel.has(t._id)) ||
        // If searching globally, show all results
        searchResults !== null ||
        // Otherwise apply local search filter
        matchesSearch(t)
    );

    // Group and sort tracks
    const { groups, ungrouped } = visibleTracks ? getGroupedAndSortedTracks(visibleTracks) : { groups: [], ungrouped: [] };
    return (
      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col px-4 py-8 sm:px-10">
        <div className="flex items-center gap-3">
          <button
            onClick={backToList}
            className="rounded-lg px-2 py-1 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            ← Playlists
          </button>
          <h1 className="text-lg font-bold tracking-tight">{detail.playlist.name}</h1>
          <span className="text-sm text-muted-foreground">
            {tracks?.length ?? 0} tracks
          </span>
          <button
            onClick={() => {
              if (linkMode) {
                exitLinkMode();
              } else {
                setLinkMode(true);
                setLinkSel(new Set());
                setDetailQuery("");
              }
            }}
            className={`ml-auto rounded-lg border px-3 py-1 text-sm font-medium transition-colors ${
              linkMode
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-muted text-foreground hover:border-primary/50"
            }`}
          >
            Link
          </button>
        </div>

        <div className="mt-3 flex items-center gap-2">
          <input
            value={detailQuery}
            onChange={(e) => setDetailQuery(e.target.value)}
            placeholder={linkMode ? "Search tracks to link..." : "Search all tracks..."}
            className="min-w-0 flex-1 rounded-xl border border-border bg-muted px-3 py-1.5 text-sm outline-none placeholder:text-muted-foreground/60 focus:border-primary/60 sm:max-w-64"
          />
          {searchResults && (
            <button
              onClick={() => {
                setDetailQuery("");
                setSearchResults(null);
              }}
              className="shrink-0 rounded-lg border border-border px-3 py-1.5 text-sm text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              Clear
            </button>
          )}
        </div>

        {(error) && <p className="mt-8 text-sm text-red-400">{error}</p>}

        {visibleTracks && visibleTracks.length === 0 && (
          <p className="mt-16 text-center text-sm text-muted-foreground">
            {detailQuery.trim() 
              ? "No tracks found matching your search." 
              : "No tracks in this playlist yet. Add tracks from the Library ⋮ menu."}
          </p>
        )}

        <ul className="mt-4 space-y-0.5">
          {/* Render groups first */}
          {groups.map((group, groupIndex) => (
            <li key={`group-${groupIndex}`} className="space-y-0.5">
              {/* Group header */}
              <div className="flex items-center gap-2 px-2 py-1.5 text-xs font-semibold text-primary/80 uppercase tracking-wider">
                <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                  <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
                </svg>
                Group {["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M", "N", "O", "P", "Q", "R", "S", "T", "U", "V", "W", "X", "Y", "Z"][groupIndex] || groupIndex + 1}
                <span className="text-muted-foreground font-normal">({group.length} tracks)</span>
              </div>
              {/* Group tracks */}
              {group.map((track) => {
                const isPlaying = current?._id === track._id && playerPlaying;
                const menuOpen = menuId === track._id;
                const isLinkSel = linkSel.has(track._id);
                const hasLinks = (track.linkedIds?.length ?? 0) > 0;
                const linkedToSelected = linkSel.size > 1 && [...linkSel].some((selId) => selId !== track._id && track.linkedIds?.includes(selId));
                const isPinnedBySearch = linkMode && isLinkSel && detailQuery.trim() && !matchesSearch(track);
                const isLinkedToSearchResult = searchResults !== null && searchResults.some((sr) => 
                  sr._id !== track._id && (track.linkedIds?.includes(sr._id) || sr.linkedIds?.includes(track._id))
                );
                const isSearchMatch = searchResults !== null && searchResults.find((sr) => sr._id === track._id) && matchesSearch(track);
                return (
                  <div
                    key={track._id}
                    onClick={linkMode ? () => toggleLinkSel(track._id) : undefined}
                    className={`flex items-center gap-1 px-1 py-1 pl-6 text-[13px] ${
                      linkMode ? "cursor-pointer rounded-lg" : ""
                    } ${isLinkSel ? "bg-primary/10" : ""} ${isPinnedBySearch ? "opacity-60" : ""} ${isLinkedToSearchResult && !isSearchMatch ? "bg-blue-500/5" : ""}`}
                  >
                    {linkMode && (
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 transition-colors ${
                          isLinkSel
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-muted-foreground/50"
                        }`}
                      >
                        {isLinkSel && (
                          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M4 12l5 5L20 7" />
                          </svg>
                        )}
                      </span>
                    )}
                    <span className="w-9 shrink-0 text-muted-foreground">{track.bpm ?? ""}</span>
                    <span className="w-7 shrink-0 text-muted-foreground">{track.key || ""}</span>
                    <TrackInfo
                      title={track.title}
                      artist={track.artist}
                      className="flex-[2]"
                    />
                    {isLinkedToSearchResult && !isSearchMatch && (
                      <span className="shrink-0 rounded bg-blue-500/20 px-1.5 py-0.5 text-[10px] font-medium text-blue-400">
                        Linked
                      </span>
                    )}
                    {hasLinks && (
                      <svg viewBox="0 0 24 24" className={`h-3.5 w-3.5 shrink-0 ${linkedToSelected ? "text-green-500" : "text-primary"}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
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
                        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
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
              })}
            </li>
          ))}

          {/* Render ungrouped tracks */}
          {ungrouped.map((track) => {
            const isPlaying = current?._id === track._id && playerPlaying;
            const menuOpen = menuId === track._id;
            const isLinkSel = linkSel.has(track._id);
            const hasLinks = (track.linkedIds?.length ?? 0) > 0;
            const linkedToSelected = linkSel.size > 1 && [...linkSel].some((selId) => selId !== track._id && track.linkedIds?.includes(selId));
            const isPinnedBySearch = linkMode && isLinkSel && detailQuery.trim() && !matchesSearch(track);
            const isLinkedToSearchResult = searchResults !== null && searchResults.some((sr) => 
              sr._id !== track._id && (track.linkedIds?.includes(sr._id) || sr.linkedIds?.includes(track._id))
            );
            const isSearchMatch = searchResults !== null && searchResults.find((sr) => sr._id === track._id) && matchesSearch(track);
            return (
              <li
                key={track._id}
                onClick={linkMode ? () => toggleLinkSel(track._id) : undefined}
                className={`flex items-center gap-1 px-1 py-1 text-[13px] ${
                  linkMode ? "cursor-pointer rounded-lg" : ""
                } ${isLinkSel ? "bg-primary/10" : ""} ${isPinnedBySearch ? "opacity-60" : ""} ${isLinkedToSearchResult && !isSearchMatch ? "bg-blue-500/5" : ""}`}
              >
                {linkMode && (
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 transition-colors ${
                      isLinkSel
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-muted-foreground/50"
                    }`}
                  >
                    {isLinkSel && (
                      <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M4 12l5 5L20 7" />
                      </svg>
                    )}
                  </span>
                )}
                <span className="w-9 shrink-0 text-muted-foreground">{track.bpm ?? ""}</span>
                <span className="w-7 shrink-0 text-muted-foreground">{track.key || ""}</span>
                <TrackInfo
                  title={track.title}
                  artist={track.artist}
                  className="flex-[2]"
                />
                {isLinkedToSearchResult && !isSearchMatch && (
                  <span className="shrink-0 rounded bg-blue-500/20 px-1.5 py-0.5 text-[10px] font-medium text-blue-400">
                    Linked
                  </span>
                )}
                {hasLinks && (
                  <svg viewBox="0 0 24 24" className={`h-3.5 w-3.5 shrink-0 ${linkedToSelected ? "text-green-500" : "text-primary"}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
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
                    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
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
              </li>
            );
          })}
        </ul>

        {linkMode && (
          <div className="fixed bottom-4 left-1/2 z-50 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-2 rounded-2xl border border-border bg-card px-4 py-2.5 shadow-xl">
            <span className="rounded-full bg-primary/15 px-2.5 py-0.5 text-sm font-semibold text-primary">
              {linkSel.size} selected
            </span>
            {linkSel.size >= 2 && checkExactlyTwoLinked() && (
              <span className="text-sm text-green-500 font-medium">
                Linked
              </span>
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

        {confirmDialog}
      </main>
    );
  }

  // Playlist list view
  const listSearchQuery = detailQuery.trim().toLowerCase();
  const listSearchResults = listSearchQuery 
    ? allTracks.filter((t) =>
        t.title.toLowerCase().includes(listSearchQuery) ||
        (t.artist ?? "").toLowerCase().includes(listSearchQuery) ||
        (t.bpm != null && String(t.bpm).includes(listSearchQuery)) ||
        (t.key ?? "").toLowerCase().includes(listSearchQuery)
      )
    : null;
  
  // Get linked tracks for search results
  const listSearchWithLinked = listSearchResults 
    ? (() => {
        const matchedIds = new Set(listSearchResults.map((t) => t._id));
        const linkedIds = new Set<string>();
        listSearchResults.forEach((track) => {
          track.linkedIds?.forEach((id) => {
            if (!matchedIds.has(id)) linkedIds.add(id);
          });
        });
        const linkedTracks = allTracks.filter((t) => linkedIds.has(t._id));
        return [...listSearchResults, ...linkedTracks];
      })()
    : null;

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col px-4 py-8 sm:px-10">
      <div className="flex items-center gap-2">
        <span className="shrink-0 text-sm font-medium text-muted-foreground">
          {isLoading ? "..." : `${playlists.length} playlists`}
        </span>
        <input
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && createPlaylist()}
          placeholder="New playlist name..."
          className="min-w-0 flex-1 rounded-xl border border-border bg-muted px-3 py-1.5 text-sm outline-none placeholder:text-muted-foreground/60 focus:border-primary/60 sm:max-w-56"
        />
        <button
          onClick={createPlaylist}
          disabled={!newName.trim()}
          className="shrink-0 rounded-xl bg-primary px-4 py-1.5 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-40"
        >
          Create
        </button>
      </div>

      {/* Global Track Search */}
      <div className="mt-4 flex items-center gap-2">
        <input
          value={detailQuery}
          onChange={(e) => setDetailQuery(e.target.value)}
          placeholder="Search all tracks..."
          className="min-w-0 flex-1 rounded-xl border border-border bg-muted px-3 py-1.5 text-sm outline-none placeholder:text-muted-foreground/60 focus:border-primary/60"
        />
        {listSearchResults && (
          <button
            onClick={() => setDetailQuery("")}
            className="shrink-0 rounded-lg border border-border px-3 py-1.5 text-sm text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            Clear
          </button>
        )}
      </div>

      {/* Search Results */}
      {listSearchWithLinked && listSearchWithLinked.length > 0 && (
        <div className="mt-4">
          <h3 className="text-sm font-semibold text-muted-foreground mb-2">
            Search Results ({listSearchWithLinked.length} tracks)
          </h3>
          <ul className="space-y-0.5">
            {listSearchWithLinked.map((track) => {
              const isMatch = listSearchResults?.find((sr) => sr._id === track._id);
              const isLinked = !isMatch;
              const hasLinks = (track.linkedIds?.length ?? 0) > 0;
              const isPlaying = current?._id === track._id && playerPlaying;
              
              return (
                <li
                  key={track._id}
                  className={`flex items-center gap-1 px-1 py-1 text-[13px] rounded-lg ${
                    isLinked ? "bg-blue-500/5" : ""
                  }`}
                >
                  <span className="w-9 shrink-0 text-muted-foreground">{track.bpm ?? ""}</span>
                  <span className="w-7 shrink-0 text-muted-foreground">{track.key || ""}</span>
                  <TrackInfo
                    title={track.title}
                    artist={track.artist}
                    className="flex-[2]"
                  />
                  {isLinked && (
                    <span className="shrink-0 rounded bg-blue-500/20 px-1.5 py-0.5 text-[10px] font-medium text-blue-400">
                      Linked
                    </span>
                  )}
                  {hasLinks && (
                    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0 text-primary" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <title>Linked tracks</title>
                      <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                      <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
                    </svg>
                  )}
                  <div className="relative ml-auto flex shrink-0 items-center">
                    <button
                      onClick={() => downloadTrack(track)}
                      disabled={!track.playUrl}
                      aria-label="Download track"
                      className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-30"
                    >
                      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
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

      {listSearchResults && listSearchResults.length === 0 && (
        <p className="mt-8 text-center text-sm text-muted-foreground">
          No tracks found matching your search.
        </p>
      )}

      {!listSearchQuery && playlists.length === 0 && !isLoading && (
        <p className="mt-16 text-center text-sm text-muted-foreground">
          No playlists yet. Create one above, then link tracks from the Library ⋮ menu.
        </p>
      )}

      {!listSearchQuery && (
        <ul className="mt-4 space-y-0.5">
          {playlists.map((p) => (
          <li
            key={p._id}
            className="group flex items-center gap-2 px-1 py-2 text-[13px]"
          >
            <button
              onClick={() => openPlaylist(p._id, p.name)}
              className="flex min-w-0 flex-1 items-center gap-3 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-accent"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-primary" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 18V5l12-2v13" />
                <circle cx="6" cy="18" r="3" />
                <circle cx="18" cy="16" r="3" />
              </svg>
              <span className="truncate font-medium">{p.name}</span>
              <span className="shrink-0 text-muted-foreground">
                {p.trackCount} track{p.trackCount === 1 ? "" : "s"}
              </span>
            </button>
            <button
              onClick={() => markActive(p._id, p.name)}
              className={`shrink-0 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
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
                className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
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
      {confirmDialog}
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
