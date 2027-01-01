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
  fetchAndSaveDownload,
  fetchBlob,
  getPlaylistDownloadAll,
  getPlaylistDownloadStatus,
  saveZip,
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
  parentTrackId?: string | null;
  childTrackIds?: string[];
  uploaderId?: string | null;
  featured?: boolean;
  featuredAt?: string | null;
};

type HierarchicalTrack = {
  track: Track;
  depth: number;
  rootId: string;
  isLastSibling: boolean;
  hasChildren: boolean;
  ancestorContinuationDepths: number[];
};

type PlaylistSummary = {
  _id: string;
  name: string;
  trackCount: number;
  trackIds?: string[];
  autoSort?: boolean;
  bpmMin?: number | null;
  bpmMax?: number | null;
  ownerId?: string | null;
};

type PlaylistDetail = {
  playlist: { _id: string; name: string };
  tracks: Track[];
};

const getTreeColor = (rootId: string) => {
  let hash = 0;
  for (const character of rootId) {
    hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  }
  return `hsl(${hash % 360} 74% 58%)`;
};

const TREE_CONNECTOR_GUTTER = 24;
const MAX_TREE_CONNECTOR_DEPTH = 3;
const TREE_CONNECTOR_START = 3;
const TREE_CONNECTOR_STEP = 6;

const getTreeConnectorX = (depth: number) =>
  Math.min(
    TREE_CONNECTOR_START + depth * TREE_CONNECTOR_STEP,
    TREE_CONNECTOR_GUTTER - 3
  );

export default function PlaylistsContent({
  searchQuery,
  onSearchScopeChange,
  onSearchResultCountChange,
}: {
  searchQuery: string;
  onSearchScopeChange: (playlistName: string | null) => void;
  onSearchResultCountChange: (count: number | null) => void;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [newBpmMin, setNewBpmMin] = useState("");
  const [newBpmMax, setNewBpmMax] = useState("");
  const [menuId, setMenuId] = useState<string | null>(null);
  const [menuPos, setMenuPos] = useState<{ top: number; right: number } | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<{ id: string; name: string } | null>(null);
  const [editTarget, setEditTarget] = useState<PlaylistSummary | null>(null);
  const [editName, setEditName] = useState("");
  const [editBpmMin, setEditBpmMin] = useState("");
  const [editBpmMax, setEditBpmMax] = useState("");
  const [editBusy, setEditBusy] = useState(false);
  const [linkMode, setLinkMode] = useState(false);
  const [linkSel, setLinkSel] = useState<Set<string>>(new Set());
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [showAutoSort, setShowAutoSort] = useState(false);
  const [autoSortBusy, setAutoSortBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [limitMsg, setLimitMsg] = useState<string | null>(null);
  const [linkSelectionMessage, setLinkSelectionMessage] = useState("");
  const [zipBusy, setZipBusy] = useState(false);
  const [zipPrompt, setZipPrompt] = useState<{
    total: number;
    downloaded: number;
    newCount: number;
  } | null>(null);
  const [refreshingId, setRefreshingId] = useState<string | null>(null);
  const [zipProgress, setZipProgress] = useState("");
  const [zipTotal, setZipTotal] = useState(0);
  const [selDl, setSelDl] = useState<{ done: number; total: number } | null>(null);
  const { current, isPlaying: playerPlaying, play, setQueue, playQueue } = usePlayer();
  const queryClient = useQueryClient();

  useEffect(() => {
    try {
      const raw = localStorage.getItem("atbriz:active-playlist");
      if (raw) setActiveId(JSON.parse(raw).id);
    } catch { }
  }, []);

  const markActive = (id: string, name: string) => {
    if (activeId === id) {
      localStorage.removeItem("atbriz:active-playlist");
      setActiveId(null);
    } else {
      localStorage.setItem("atbriz:active-playlist", JSON.stringify({ id, name }));
      setActiveId(id);
    }
    window.dispatchEvent(new Event("atbriz:active-playlist-changed"));
  };

  const { data: listData, isLoading } = useQuery<{ playlists: PlaylistSummary[] }>({
    queryKey: ["playlists"],
    queryFn: async () => {
      const r = await fetch("/api/playlists");
      if (!r.ok) throw new Error();
      return r.json();
    },
  });

  const { data: detail, isLoading: isLoadingDetail, isError: isDetailError } = useQuery<PlaylistDetail>({
    queryKey: ["playlist", selectedId],
    enabled: !!selectedId,
    queryFn: async () => {
      const r = await fetch(`/api/playlists/${selectedId}`);
      if (!r.ok) throw new Error();
      return r.json();
    },
  });

  const { data: me } = useQuery<{ user: { id: string; role?: string } | null }>({
    queryKey: ["auth-me"],
    queryFn: async () => {
      const r = await fetch("/api/auth/me");
      return r.ok ? r.json() : { user: null };
    },
  });
  const isAdmin = me?.user?.role === "super-admin";
  const canModifyPlaylist = (p?: { ownerId?: string | null } | null) =>
    !!me?.user && (isAdmin || p?.ownerId === me.user.id);

  const { data: allTracksData, isLoading: isLoadingAllTracks } = useQuery<{ tracks: Track[] }>({
    queryKey: ["all-tracks"],
    queryFn: async () => {
      const r = await fetch("/api/tracks");
      if (!r.ok) throw new Error();
      return r.json();
    },
  });

  const tracks = detail?.tracks ?? null;
  const allTracks = allTracksData?.tracks ?? [];
  const playlists = (listData?.playlists ?? []).slice().sort((a, b) => {
    const aMin = a.bpmMin ?? Number.MAX_SAFE_INTEGER;
    const bMin = b.bpmMin ?? Number.MAX_SAFE_INTEGER;
    const aMax = a.bpmMax ?? Number.MAX_SAFE_INTEGER;
    const bMax = b.bpmMax ?? Number.MAX_SAFE_INTEGER;
    return aMin - bMin || aMax - bMax || a.name.localeCompare(b.name);
  });

  useEffect(() => {
    if (tracks) setQueue(tracks.filter((t) => t.playUrl));
  }, [tracks, setQueue]);

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["playlists"] });
    queryClient.invalidateQueries({ queryKey: ["playlist", selectedId] });
    queryClient.invalidateQueries({ queryKey: ["tracks"] });
  };

  const refreshPlaylist = async (id: string) => {
    setRefreshingId(id);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["playlist", id] }),
      queryClient.invalidateQueries({ queryKey: ["playlists"] }),
    ]);
    setRefreshingId(null);
  };

  // Refetch fresh data whenever the user returns to the Playlists tab
  // (tabs stay mounted, so React Query won't refetch on its own).
  useEffect(() => {
    const handler = (e: Event) => {
      if ((e as CustomEvent<string>).detail !== "playlists") return;
      void queryClient.invalidateQueries({ queryKey: ["playlists"] });
      void queryClient.invalidateQueries({ queryKey: ["playlist"] });
      void queryClient.invalidateQueries({ queryKey: ["all-tracks"] });
      void queryClient.invalidateQueries({ queryKey: ["tracks"] });
    };
    window.addEventListener("atbriz:tab-changed", handler);
    return () => window.removeEventListener("atbriz:tab-changed", handler);
  }, [queryClient]);

  const createPlaylist = async () => {
    const name = newName.trim();
    const min = newBpmMin.trim() ? Number(newBpmMin) : null;
    const max = newBpmMax.trim() ? Number(newBpmMax) : null;
    const hasRange = min != null && max != null;
    if (!name || !hasRange || min! >= max! || min! < 1 || max! > 400) {
      setError("Name and a valid BPM range are required.");
      return;
    }
    setNewName("");
    setNewBpmMin("");
    setNewBpmMax("");
    setShowCreateForm(false);
    const r = await fetch("/api/playlists", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        ...(hasRange ? { bpmMin: min, bpmMax: max } : {}),
      }),
    });
    if (r.status === 401) {
      setError("Log in to create playlists.");
      window.dispatchEvent(
        new CustomEvent("atbriz:switch-tab", { detail: "account" })
      );
      return;
    }
    refresh();
  };

  const autoSortTracks = async (scope: "active" | "all") => {
    const activePlaylist = playlists.find((p) => p._id === activeId);
    const targetId =
      scope === "active" && activePlaylist?.bpmMin != null && activePlaylist?.bpmMax != null
        ? activePlaylist._id
        : null;
    if (scope === "active" && !targetId) {
      setError("Active playlist has no BPM range — use Fill all folders instead.");
      return;
    }
    setAutoSortBusy(true);
    setError("");
    try {
      const r = await fetch("/api/playlists/auto-sort", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(targetId ? { playlistId: targetId } : {}),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || "Auto-sort failed");
      refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Auto-sort failed.");
    } finally {
      setAutoSortBusy(false);
      setShowAutoSort(false);
    }
  };

  const openEdit = (p: PlaylistSummary) => {
    setMenuId(null);
    setEditTarget(p);
    setEditName(p.name);
    setEditBpmMin(p.bpmMin != null ? String(p.bpmMin) : "");
    setEditBpmMax(p.bpmMax != null ? String(p.bpmMax) : "");
    setError("");
  };

  const saveEdit = async () => {
    if (!editTarget) return;
    const name = editName.trim();
    const min = editBpmMin.trim() ? Number(editBpmMin) : null;
    const max = editBpmMax.trim() ? Number(editBpmMax) : null;
    if (!name || min == null || max == null || min >= max || min < 1 || max > 400) {
      setError("Name and a valid BPM range are required.");
      return;
    }
    setEditBusy(true);
    setError("");
    try {
      const r = await fetch(`/api/playlists/${editTarget._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, bpmMin: min, bpmMax: max }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || "Could not update playlist");
      if (activeId === editTarget._id) {
        localStorage.setItem("atbriz:active-playlist", JSON.stringify({ id: editTarget._id, name }));
        window.dispatchEvent(new Event("atbriz:active-playlist-changed"));
      }
      setEditTarget(null);
      refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update playlist.");
    } finally {
      setEditBusy(false);
    }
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
      window.dispatchEvent(new Event("atbriz:active-playlist-changed"));
    }
    refresh();
  };

  const removeTrack = async (trackId: string) => {
    setMenuId(null);
    if (!selectedId) return;
    setError("");
    try {
      const response = await fetch(`/api/playlists/${selectedId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ remove: trackId }),
      });
      if (!response.ok) {
        const responseBody: unknown = await response.json().catch(() => null);
        const message =
          responseBody &&
          typeof responseBody === "object" &&
          "error" in responseBody &&
          typeof responseBody.error === "string"
            ? responseBody.error
            : `Could not remove track (${response.status}). Please try again.`;
        throw new Error(message);
      }
      refresh();
    } catch (err) {
      console.error("Failed to remove track from playlist:", err);
      setError(err instanceof Error ? err.message : "Could not remove track.");
    }
  };

  const openPlaylist = (id: string) => {
    setSelectedId(id);
    onSearchScopeChange(playlists.find((playlist) => playlist._id === id)?.name ?? null);
    setShowCreateForm(false);
    setEditTarget(null);
    setLinkMode(false);
    setLinkSelectionMessage("");
    setSelectMode(false);
    setLinkSel(new Set());
    setSelected(new Set());
  };

  const playPlaylist = async (p: PlaylistSummary) => {
    try {
      const r = await fetch(`/api/playlists/${p._id}`);
      if (!r.ok) return;
      const data = (await r.json()) as PlaylistDetail;
      playQueue(data.tracks ?? []);
    } catch { }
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
      const parent = tracks?.find((track) => track._id === id);
      if (!parent) return;
      setLinkSel(new Set([id]));
      setLinkSelectionMessage("");
      return;
    }

    const candidate = tracks?.find((track) => track._id === id);
    if (!candidate) return;

    setLinkSel((prev) => new Set(prev).add(id));
    setLinkSelectionMessage("");
  };

  const exitLinkMode = () => {
    setLinkMode(false);
    setLinkSel(new Set());
    setLinkSelectionMessage("");
  };
  const exitSelectMode = () => { setSelectMode(false); setSelected(new Set()); };
  const enterLinkMode = () => {
    setLinkMode(true);
    setLinkSel(new Set());
    setLinkSelectionMessage("");
    setSelectMode(false);
    setSelected(new Set());
  };
  const enterSelectMode = () => { setSelectMode(true); setSelected(new Set()); setLinkMode(false); setLinkSel(new Set()); };

  const toggleSelect = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAll = () => { if (tracks) setSelected(new Set(tracks.map((t) => t._id))); };
  const deselectAll = () => setSelected(new Set());

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 4500);
  };

  const noticeFor = (err: unknown): string =>
    err instanceof DownloadApiError ? err.message : "Download failed.";

  const handleDownloadError = (err: unknown) => {
    if (err instanceof DownloadApiError && err.reason === "limit") {
      setLimitMsg(err.message);
    } else {
      showNotice(noticeFor(err));
    }
  };

  const downloadOne = async (track: Track) => {
    await downloadTrackOnce(
      track._id,
      track.fileName || `${track.title}.mp3`
    );
    await new Promise((r) => setTimeout(r, 400));
  };

  const downloadSelected = async () => {
    const ids = [...selected];
    setError("");
    try {
      // Selecting every track = bulk download → verified-account endpoint
      if (selectedId && ids.length === (tracks?.length ?? 0) && ids.length > 1) {
        const { downloads } = await getPlaylistDownloadAll(selectedId);
        setSelDl({ done: 0, total: downloads.length });
        let failed = 0;
        for (const d of downloads) {
          try {
            await fetchAndSaveDownload(
              d,
              d.id,
              d.fileName || `${d.title || d.id}.mp3`
            );
          } catch {
            failed++; // fetchAndSaveDownload already refunded this track's quota log
          }
          setSelDl((p) => (p ? { ...p, done: p.done + 1 } : p));
          await new Promise((r) => setTimeout(r, 300));
        }
        if (failed > 0) {
          showNotice(`${failed} of ${downloads.length} downloads failed — try again.`);
        }
      } else {
        const todo = ids
          .map((id) => tracks?.find((t) => t._id === id))
          .filter((t): t is Track => !!t);
        setSelDl({ done: 0, total: todo.length });
        let firstError: unknown = null;
        for (const track of todo) {
          try {
            await downloadOne(track);
          } catch (err) {
            firstError ??= err;
            break;
          } finally {
            setSelDl((p) => (p ? { ...p, done: p.done + 1 } : p));
          }
        }
        if (firstError) handleDownloadError(firstError);
      }
    } catch (err) {
      handleDownloadError(err);
    } finally {
      setSelDl(null);
      exitSelectMode();
    }
  };

  const downloadTrack = async (track: Track) => {
    try {
      await downloadOne(track);
    } catch (err) {
      handleDownloadError(err);
    }
  };

  const removeSelected = async () => {
    if (!selectedId || selected.size === 0) return;
    setError("");
    try {
      const r = await fetch(`/api/playlists/${selectedId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ remove: [...selected] }),
      });
      if (!r.ok) {
        const b = await r.json().catch(() => null);
        throw new Error(
          b && typeof b === "object" && "error" in b && typeof b.error === "string"
            ? b.error
            : "Could not remove tracks."
        );
      }
      exitSelectMode();
      refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove tracks.");
    }
  };

  const downloadZip = async () => {
    if (!selectedId || !tracks?.length || zipBusy) return;
    setError("");
    try {
      const status = await getPlaylistDownloadStatus(selectedId);
      if (status.downloaded > 0) {
        setZipPrompt(status);
        return;
      }
      await runZipDownload(false);
    } catch (err) {
      handleDownloadError(err);
    }
  };

  const runZipDownload = async (onlyNew: boolean) => {
    if (!selectedId || !tracks?.length || zipBusy) return;
    setZipBusy(true);
    setError("");
    try {
      const { downloads } = await getPlaylistDownloadAll(selectedId, onlyNew);
      if (downloads.length === 0) {
        showNotice("All tracks in this playlist were already downloaded.");
        return;
      }
      const entries: { name: string; blob: Blob }[] = [];
      let failed = 0;
      const usedNames = new Set<string>();
      const named = downloads.map((d) => {
        let base = d.fileName || `${d.title || d.id}.mp3`;
        if (usedNames.has(base)) {
          const dot = base.lastIndexOf(".");
          const stem = dot > 0 ? base.slice(0, dot) : base;
          const ext = dot > 0 ? base.slice(dot) : "";
          base = `${stem} (${d.id.slice(-6)})${ext}`;
        }
        usedNames.add(base);
        return { d, base };
      });
      setZipTotal(named.length);
      setZipProgress(`0/${named.length}`);
      // Fetch in parallel batches — files come straight from Azure, so the
      // browser can pull several at once without burdening this server.
      const CONCURRENCY = 4;
      for (let i = 0; i < named.length; i += CONCURRENCY) {
        const batch = named.slice(i, i + CONCURRENCY);
        const results = await Promise.all(
          batch.map(async ({ d, base }) => {
            try {
              const blob = await fetchBlob(d.url, d.id);
              return { name: base, blob };
            } catch {
              failed++; // fetchBlob already refunded this track's quota log
              return null;
            }
          })
        );
        for (const r of results) if (r) entries.push(r);
        setZipProgress(`${entries.length}/${named.length}`);
      }
      if (entries.length === 0) {
        throw new Error("No tracks could be downloaded.");
      }
      const pl = playlists.find((p) => p._id === selectedId);
      const range =
        pl?.bpmMin != null && pl?.bpmMax != null
          ? ` ${pl.bpmMin}-${pl.bpmMax}bpm`
          : "";
      const zipName = `${(pl?.name ?? "Playlist").replace(/[\\/:*?"<>|]/g, "")}${range}.zip`;
      await saveZip(entries, zipName);
      showNotice(
        `Downloaded ${entries.length} of ${named.length} track${named.length !== 1 ? "s" : ""} as ZIP` +
          (failed ? ` — ${failed} failed, try again.` : ".")
      );
    } catch (err) {
      handleDownloadError(err);
    } finally {
      setZipBusy(false);
      setZipProgress("");
      setZipTotal(0);
    }
  };

  const checkSelectedLinks = (): boolean => {
    if (linkSel.size < 2) return false;
    const [parentId, ...childIds] = [...linkSel];
    return childIds.every((childId) => {
      const child = tracks?.find((track) => track._id === childId);
      return child?.parentTrackId === parentId;
    });
  };
  const selectedParentTrack = tracks?.find(
    (track) => track._id === [...linkSel][0]
  );
  const selectedTracksAreLinked = linkSel.size > 1 && checkSelectedLinks();

  const matchesSearch = (track: Track): boolean => {
    return matchesTrackSearch(track, searchQuery);
  };

  const getHierarchicalTracks = (tracksToSort: Track[]): HierarchicalTrack[] => {
    const compareTracks = (a: Track, b: Track) => {
      const diff = (a.bpm ?? 999) - (b.bpm ?? 999);
      return diff !== 0 ? diff : (a.key ?? "").localeCompare(b.key ?? "") || a._id.localeCompare(b._id);
    };
    const tracksById = new Map(tracksToSort.map((track) => [track._id, track]));
    const childrenByParent = new Map<string, Track[]>();
    tracksToSort.forEach((track) => {
      if (!track.parentTrackId || !tracksById.has(track.parentTrackId)) return;
      const children = childrenByParent.get(track.parentTrackId) ?? [];
      children.push(track);
      childrenByParent.set(track.parentTrackId, children);
    });

    const roots = tracksToSort
      .filter((track) => !track.parentTrackId || !tracksById.has(track.parentTrackId))
      .sort(compareTracks);
    const ordered: HierarchicalTrack[] = [];
    const visited = new Set<string>();
    const visit = (
      track: Track,
      depth: number,
      rootId: string,
      isLastSibling: boolean,
      ancestorContinuationDepths: number[]
    ) => {
      if (visited.has(track._id)) return;
      visited.add(track._id);
      const children = (childrenByParent.get(track._id) ?? []).sort(compareTracks);
      ordered.push({
        track,
        depth,
        rootId,
        isLastSibling,
        hasChildren: children.length > 0,
        ancestorContinuationDepths,
      });
      const childAncestorContinuationDepths =
        depth > 0 && !isLastSibling
          ? [...ancestorContinuationDepths, depth - 1]
          : ancestorContinuationDepths;
      children.forEach((child, index) =>
        visit(
          child,
          depth + 1,
          rootId,
          index === children.length - 1,
          childAncestorContinuationDepths
        )
      );
    };

    roots.forEach((root) => visit(root, 0, root._id, true, []));
    tracksToSort
      .filter((track) => !visited.has(track._id))
      .sort(compareTracks)
      .forEach((track) => visit(track, 0, track._id, true, []));

    return ordered;
  };

  const applyLinks = (action: "link" | "unlink") => {
    const ids = [...linkSel];
    if (ids.length < 2) {
      setLinkSelectionMessage("Select one parent and at least one track to link.");
      return;
    }

    if (!selectedId) return;
    const playlistId = selectedId;
    const queryKey = ["playlist", playlistId] as const;
    const [parentId, ...childIds] = ids;
    const previousDetail = queryClient.getQueryData<PlaylistDetail>(queryKey);
    let optimisticDetail: PlaylistDetail | undefined;

    queryClient.setQueryData<PlaylistDetail>(queryKey, (current) => {
      if (!current) return current;
      optimisticDetail = {
        ...current,
        tracks: current.tracks.map((track) => {
          if (track._id === parentId) {
            const childTrackIds = track.childTrackIds ?? [];
            return {
              ...track,
              childTrackIds:
                action === "link"
                  ? [...new Set([...childTrackIds, ...childIds])]
                  : childTrackIds.filter((id) => !childIds.includes(id)),
            };
          }
          if (!childIds.includes(track._id)) return track;
          if (action === "link") return { ...track, parentTrackId: parentId };
          return track.parentTrackId === parentId
            ? { ...track, parentTrackId: null }
            : track;
        }),
      };
      return optimisticDetail;
    });

    setError("");
    exitLinkMode();

    const persistLinks = async () => {
      try {
        const response = await fetch(`/api/playlists/${playlistId}/links`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ parentId, childIds, action }),
        });
        if (!response.ok) {
          const responseBody: unknown = await response.json().catch(() => null);
          const message =
            responseBody &&
            typeof responseBody === "object" &&
            "error" in responseBody &&
            typeof responseBody.error === "string"
              ? responseBody.error
              : `Could not update track links (${response.status}). Please try again.`;
          throw new Error(message);
        }
        void queryClient.invalidateQueries({ queryKey });
        void queryClient.invalidateQueries({ queryKey: ["tracks"] });
      } catch (err) {
        console.error("Failed to update track links:", err);
        if (
          previousDetail &&
          optimisticDetail &&
          queryClient.getQueryData(queryKey) === optimisticDetail
        ) {
          queryClient.setQueryData(queryKey, previousDetail);
        }
        void queryClient.invalidateQueries({ queryKey });
        setError(err instanceof Error ? err.message : "Could not update track links.");
      }
    };

    void persistLinks();
  };

  /* Computed search data for the list view */
  const listSearchQuery = searchQuery.trim().toLowerCase();
  const allPlaylistTrackIds = new Set<string>();
  playlists.forEach((p) => { p.trackIds?.forEach((id: string) => allPlaylistTrackIds.add(id)); });
  const allPlaylistTracks = allTracks.filter((t) => allPlaylistTrackIds.has(t._id));
  const listSearchResults = listSearchQuery
    ? allPlaylistTracks.filter((t) => matchesTrackSearch(t, listSearchQuery))
    : null;
  const playlistSearchResultCount =
    !listSearchQuery
      ? null
      : selectedId
        ? !isLoadingDetail && detail
          ? tracks?.filter((track) => matchesTrackSearch(track, listSearchQuery)).length ?? 0
          : null
        : !isLoading && !isLoadingAllTracks
          ? listSearchResults?.length ?? 0
          : null;

  useEffect(() => {
    onSearchResultCountChange(playlistSearchResultCount);
  }, [onSearchResultCountChange, playlistSearchResultCount]);

  /* ── Confirm dialog ── */
  const confirmDialog = confirmTarget && (
    <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/70 backdrop-blur-sm px-4">
      <div className="w-full max-w-sm rounded-2xl border border-border bg-popover p-5 shadow-2xl">
        <h2 className="text-base font-semibold">Delete playlist?</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          <span className="font-medium text-foreground">{confirmTarget.name}</span> will be deleted. Tracks stay in your library.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button onClick={() => setConfirmTarget(null)} className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground">
            Cancel
          </button>
          <button onClick={deletePlaylist} className="rounded-lg bg-red-500 px-4 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90">
            Delete
          </button>
        </div>
      </div>
    </div>
  );

  const zipDialog = zipPrompt && (
    <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/70 backdrop-blur-sm px-4">
      <div className="w-full max-w-sm rounded-2xl border border-border bg-popover p-5 shadow-2xl">
        <h2 className="text-base font-semibold">Download playlist?</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          <span className="font-medium text-foreground">
            {zipPrompt.downloaded} of {zipPrompt.total}
          </span>{" "}
          tracks were already downloaded.
        </p>
        <div className="mt-5 flex flex-col gap-2">
          <button
            onClick={() => {
              const onlyNew = zipPrompt.newCount;
              setZipPrompt(null);
              if (onlyNew > 0) void runZipDownload(true);
              else showNotice("All tracks in this playlist were already downloaded.");
            }}
            disabled={zipPrompt.newCount === 0}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-40"
          >
            New tracks only ({zipPrompt.newCount})
          </button>
          <button
            onClick={() => {
              setZipPrompt(null);
              void runZipDownload(false);
            }}
            className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            Fresh download (all {zipPrompt.total})
          </button>
          <button
            onClick={() => setZipPrompt(null)}
            className="rounded-lg px-4 py-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );

  /* ══════════════════════════════════════════════════════════════════════
     RENDER
  ══════════════════════════════════════════════════════════════════════ */
  return (
    <div className="mx-auto flex h-full w-full max-w-5xl flex-col">

      {/* ── Toolbar: tab strip ── */}
      <div className="flex items-center gap-1 border-b border-sidebar-border bg-background/60 backdrop-blur-sm px-3 md:px-4 py-2 shrink-0 overflow-x-auto scrollbar-hide">
        {/* Back / Create button */}
        <button
          onClick={() => {
            setSelectedId(null);
            onSearchScopeChange(null);
            setShowCreateForm(false);
            setEditTarget(null);
          }}
          className={`shrink-0 flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all duration-150 ${!selectedId
            ? "bg-primary/10 text-primary"
            : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
            }`}
        >
          All playlists
        </button>

        {/* Divider */}
        <div className="w-px h-5 bg-border/60 shrink-0 mx-1" />

        {/* Playlist tabs — the open playlist stays pinned, the rest scroll */}
        {(() => {
          const sorted = [...playlists].sort((a, b) => {
            const aMin = a.bpmMin ?? Number.MAX_SAFE_INTEGER;
            const bMin = b.bpmMin ?? Number.MAX_SAFE_INTEGER;
            return aMin - bMin || a.name.localeCompare(b.name);
          });
          const pinned = sorted.find((p) => p._id === selectedId) ?? null;
          const rest = sorted.filter((p) => p._id !== selectedId);

          const tabBtn = (p: PlaylistSummary) => (
            <button
              key={p._id}
              onClick={(e) => {
                openPlaylist(p._id);
                e.currentTarget.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
              }}
              title={p.bpmMin != null && p.bpmMax != null ? `${p.bpmMin}–${p.bpmMax} BPM` : p.name}
              className={`shrink-0 rounded-lg border px-3 py-1.5 text-xs font-medium transition-all duration-150 ${selectedId === p._id
                ? "border-primary bg-primary text-primary-foreground shadow-sm"
                : activeId === p._id
                  ? "border-primary/40 bg-primary/10 text-primary"
                  : "border-border/70 bg-muted/50 text-foreground/80 hover:border-border hover:bg-accent/70 hover:text-foreground"
                }`}
            >
              {p.bpmMin != null && p.bpmMax != null
                ? `${p.bpmMin}–${p.bpmMax}`
                : p.name}
            </button>
          );

          return (
            <div className="flex min-w-0 flex-1 items-center gap-1">
              {pinned && tabBtn(pinned)}
              {pinned && <div className="h-5 w-px shrink-0 bg-border/60" />}
              <div className="scrollbar-hide flex min-w-0 flex-1 gap-1 overflow-x-auto">
                {rest.map(tabBtn)}
              </div>
            </div>
          );
        })()}
      </div>

      {/* ── Scrollable content ── */}
      <div className="panel-scroll scrollbar-thin flex-1">
        <div className="px-0 py-4">

          {/* ════ LIST VIEW (no playlist selected) ════ */}
          {!selectedId && (
            <>
              <FeaturedHero tracks={allTracks} loading={isLoadingAllTracks} />
              <div className="flex items-center justify-between gap-2 mb-4">
                <span className="rounded-full border border-border/60 bg-muted/40 px-3 py-1.5 text-xs font-semibold text-foreground">
                  {allTracks.length} track{allTracks.length !== 1 ? "s" : ""} total
                </span>
                <div className="flex items-center gap-2">
                <button
                  onClick={() => setShowCreateForm((v) => !v)}
                  className="shrink-0 flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90"
                >
                  <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 5v14M5 12h14" />
                  </svg>
                  {showCreateForm ? "Close" : "Create"}
                </button>
                {showAutoSort ? (
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-xs text-muted-foreground hidden sm:inline">
                      Sort library tracks into BPM folders
                    </span>
                    {(() => {
                      const ap = playlists.find((p) => p._id === activeId);
                      const apHasRange = ap?.bpmMin != null && ap?.bpmMax != null;
                      return apHasRange ? (
                        <button
                          onClick={() => autoSortTracks("active")}
                          disabled={autoSortBusy}
                          className="rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-40"
                        >
                          {autoSortBusy ? "Sorting…" : `Fill ${ap!.name}`}
                        </button>
                      ) : null;
                    })()}
                    <button
                      onClick={() => autoSortTracks("all")}
                      disabled={autoSortBusy}
                      className={`rounded-lg px-3 py-2 text-xs font-semibold transition-opacity hover:opacity-90 disabled:opacity-40 ${playlists.find((p) => p._id === activeId)?.bpmMin != null ? "border border-border text-foreground hover:bg-accent" : "bg-primary text-primary-foreground"}`}
                    >
                      {autoSortBusy ? "Sorting…" : "Fill all folders"}
                    </button>
                    <button
                      onClick={() => setShowAutoSort(false)}
                      className="rounded-lg border border-border px-3 py-2 text-xs font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => setShowAutoSort(true)}
                    className="shrink-0 flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-accent"
                  >
                    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M13 2 4.5 13.5H11L10 22l8.5-11.5H12L13 2Z" />
                    </svg>
                    Auto-sort
                  </button>
                )}
                </div>
              </div>

              {showCreateForm && me && !me.user && (
                <div className="mb-4 flex flex-col items-center gap-3 rounded-2xl border border-border/60 bg-card/60 px-6 py-8 text-center">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10">
                    <svg viewBox="0 0 24 24" className="h-6 w-6 text-primary" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                      <rect x="4" y="11" width="16" height="10" rx="2" />
                      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
                    </svg>
                  </div>
                  <div>
                    <p className="text-sm font-semibold">Log in to create a playlist</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Playlists are tied to your account so they follow you everywhere.
                    </p>
                  </div>
                  <button
                    onClick={() => {
                      setShowCreateForm(false);
                      window.dispatchEvent(
                        new CustomEvent("atbriz:switch-tab", { detail: "account" })
                      );
                    }}
                    className="rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90"
                  >
                    Go to Account
                  </button>
                </div>
              )}

              {showCreateForm && me?.user && (
                <PlaylistFormCard
                  title="New playlist"
                  name={newName}
                  onNameChange={setNewName}
                  min={newBpmMin}
                  onMinChange={setNewBpmMin}
                  max={newBpmMax}
                  onMaxChange={setNewBpmMax}
                  onSubmit={createPlaylist}
                  onCancel={() => setShowCreateForm(false)}
                  submitLabel="Create"
                  canSubmit={!!newName.trim() && !!(newBpmMin.trim() && newBpmMax.trim())}
                />
              )}

              {editTarget && (
                <PlaylistFormCard
                  title="Edit playlist"
                  name={editName}
                  onNameChange={setEditName}
                  min={editBpmMin}
                  onMinChange={setEditBpmMin}
                  max={editBpmMax}
                  onMaxChange={setEditBpmMax}
                  onSubmit={saveEdit}
                  onCancel={() => setEditTarget(null)}
                  submitLabel={editBusy ? "Saving…" : "Save"}
                  canSubmit={!!editName.trim() && !!(editBpmMin.trim() && editBpmMax.trim()) && !editBusy}
                />
              )}

              {/* Search results */}
              {listSearchResults && (
                <div className="mb-6">
                  <TrackColumnHeader className="mb-2 px-1" />
                  <p className="mb-2 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    {listSearchResults.length} result{listSearchResults.length !== 1 ? "s" : ""}
                  </p>
                  {listSearchResults.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No tracks found.</p>
                  ) : (
                    <ul className="track-list">
                      {listSearchResults.map((track) => {
                        const isPlaying = current?._id === track._id && playerPlaying;
                        return (
                          <li key={track._id} className="group flex items-center gap-0.5 rounded-lg px-1 hover:bg-accent/40">
                            <span className={`shrink-0 text-left font-mono text-xs font-semibold tabular-nums ${getBpmColorClass(track.bpm)}`}>{track.bpm ?? "--"}</span>
                            <span className="shrink-0 font-mono text-[10px] font-semibold text-primary">{track.key || "--"}</span>
                            <TrackInfo title={track.title} artist={track.artist} isActive={current?._id === track._id} isPlaying={isPlaying} className="flex-1" />
                            <div className="flex items-center gap-1 ml-auto shrink-0">
                              <button onClick={() => play(track)} disabled={!track.playUrl} className={`track-list-action flex items-center justify-center rounded-full transition-all ${isPlaying ? "bg-primary text-primary-foreground" : "text-foreground hover:bg-accent bg-muted"} disabled:opacity-30`}>
                                {isPlaying ? (
                                  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor"><rect x="6" y="4" width="4" height="16" rx="1" /><rect x="14" y="4" width="4" height="16" rx="1" /></svg>
                                ) : (
                                  <svg viewBox="0 0 24 24" className="ml-0.5 h-4 w-4" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
                                )}
                              </button>
                              <button onClick={() => downloadTrack(track)} disabled={!track.playUrl} className="track-list-action flex items-center justify-center rounded-full text-muted-foreground transition-all hover:bg-accent hover:text-foreground disabled:opacity-30">
                                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3v12m0 0 4-4m-4 4-4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" /></svg>
                              </button>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              )}

              {/* Playlists grid */}
              {!listSearchResults && (
                <>
                  {isLoading && (
                    <div className="track-list">
                      {Array.from({ length: 4 }).map((_, i) => (
                        <div key={i} className="flex items-center gap-3 rounded-xl px-4 animate-pulse">
                          <div className="h-12 w-12 rounded-lg bg-muted/60 shrink-0" />
                          <div className="flex-1 space-y-1.5">
                            <div className="h-3.5 w-2/5 rounded bg-muted/60" />
                            <div className="h-3 w-1/5 rounded bg-muted/40" />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {!isLoading && playlists.length === 0 && (
                    <div className="flex flex-col items-center justify-center gap-4 py-20 text-center">
                      <div className="w-16 h-16 rounded-full bg-muted/50 flex items-center justify-center">
                        <svg viewBox="0 0 24 24" className="h-8 w-8 text-muted-foreground/40" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M9 18V5l12-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="18" cy="16" r="3" />
                        </svg>
                      </div>
                      <div>
                        <p className="font-semibold">No playlists yet</p>
                        <p className="mt-1 text-sm text-muted-foreground">Create your first playlist above.</p>
                      </div>
                    </div>
                  )}

                  {!isLoading && playlists.length > 0 && (
                    <ul className="track-list">
                      {playlists.map((p) => (
                        <li
                          key={p._id}
                          className={`group flex items-center gap-3 rounded-xl px-1 transition-all duration-150 ${activeId === p._id ? "bg-primary/8 ring-1 ring-primary/20" : "hover:bg-accent/40"
                            }`}
                        >
                          <button
                            onClick={() => void playPlaylist(p)}
                            title="Play playlist"
                            className="track-list-action flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary transition-all hover:bg-primary hover:text-primary-foreground"
                          >
                            <svg viewBox="0 0 24 24" className="ml-0.5 h-4 w-4" fill="currentColor">
                              <path d="M7 4v16l13-8z" />
                            </svg>
                          </button>
                          <button onClick={() => openPlaylist(p._id)} className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left">
                            <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg transition-colors ${activeId === p._id ? "bg-primary/20" : "bg-muted/60 group-hover:bg-primary/15"}`}>
                              <svg viewBox="0 0 24 24" className="h-5 w-5 text-primary" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M9 18V5l12-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="18" cy="16" r="3" />
                              </svg>
                            </div>
                            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                              <span className="truncate text-sm font-semibold text-foreground">
                                {p.bpmMin != null && p.bpmMax != null
                                  ? `${p.bpmMin}–${p.bpmMax} BPM`
                                  : p.name}
                              </span>
                              <span className="text-xs text-muted-foreground">
                                {p.trackCount} track{p.trackCount !== 1 ? "s" : ""}
                                {p.autoSort && " · auto-sorted"}
                              </span>
                            </div>
                            <svg
                              viewBox="0 0 24 24"
                              className="ml-1 h-4 w-4 shrink-0 text-muted-foreground/40 transition-all group-hover:translate-x-0.5 group-hover:text-foreground"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <path d="m9 18 6-6-6-6" />
                            </svg>
                          </button>

                          {canModifyPlaylist(p) && (
                          <button
                            onClick={() => markActive(p._id, p.name)}
                            className={`flex items-center gap-1 shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-all ${activeId === p._id ? "bg-primary/15 text-primary" : "text-muted-foreground hover:bg-accent hover:text-foreground"
                              }`}
                          >
                            {activeId === p._id ? "Active Playlist" : "Set active"}
                          </button>
                          )}

                          {canModifyPlaylist(p) && (
                          <div className="relative shrink-0">
                            <button
                              onClick={(e) => {
                                if (menuId === p._id) {
                                  setMenuId(null);
                                  return;
                                }
                                const rect = e.currentTarget.getBoundingClientRect();
                                const openUp = rect.bottom + 110 > window.innerHeight;
                                setMenuPos({
                                  top: openUp ? Math.max(8, rect.top - 114) : rect.bottom + 4,
                                  right: Math.max(8, window.innerWidth - rect.right),
                                });
                                setMenuId(p._id);
                              }}
                              className="track-list-action flex items-center justify-center rounded-full text-muted-foreground transition-all hover:bg-accent hover:text-foreground"
                            >
                              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor">
                                <circle cx="12" cy="5" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="12" cy="19" r="1.6" />
                              </svg>
                            </button>
                            {menuId === p._id && menuPos && (
                              <>
                                <div className="fixed inset-0 z-40" onClick={() => setMenuId(null)} />
                                <div className="fixed z-50 w-44 overflow-hidden rounded-xl border border-border bg-popover py-1 shadow-xl" style={{ top: menuPos.top, right: menuPos.right }}>
                                  <button
                                    onClick={() => openEdit(p)}
                                    className="flex w-full px-4 py-2.5 text-left text-sm text-foreground transition-colors hover:bg-accent"
                                  >
                                    Edit playlist
                                  </button>
                                  <button
                                    onClick={() => { setMenuId(null); setConfirmTarget({ id: p._id, name: p.name }); }}
                                    className="flex w-full px-4 py-2.5 text-left text-sm text-red-400 transition-colors hover:bg-accent"
                                  >
                                    Delete playlist
                                  </button>
                                </div>
                              </>
                            )}
                          </div>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}
            </>
          )}

          {selectedId && isLoadingDetail && (
            <div role="status" aria-label="Loading playlist tracks" aria-busy="true">
              <div className="flex items-center">
                <span
                  aria-hidden="true"
                  className="shrink-0"
                  style={{ width: TREE_CONNECTOR_GUTTER }}
                />
                <TrackColumnHeader className="mb-1 min-w-0 flex-1 px-1" />
              </div>
              <div className="track-list">
                {Array.from({ length: 8 }).map((_, index) => (
                  <div
                    key={index}
                    className="flex animate-pulse items-center gap-0.5 rounded-lg px-1"
                  >
                    <span
                      aria-hidden="true"
                      className="shrink-0"
                      style={{ width: TREE_CONNECTOR_GUTTER }}
                    />
                    <span className="h-3 w-9 shrink-0 rounded bg-muted/60" />
                    <span className="h-3 w-7 shrink-0 rounded bg-muted/60" />
                    <span className="h-3.5 min-w-0 flex-1 rounded bg-muted/60" />
                    <span className="h-3 w-1/5 shrink-0 rounded bg-muted/40" />
                    <span className="ml-1 h-7 w-7 shrink-0 rounded-full bg-muted/40" />
                    <span className="h-7 w-7 shrink-0 rounded-full bg-muted/40" />
                  </div>
                ))}
              </div>
            </div>
          )}

          {selectedId && isDetailError && (
            <p role="alert" className="py-12 text-center text-sm text-red-400">
              Could not load this playlist. Please try again.
            </p>
          )}

          {/* ════ DETAIL VIEW (playlist open) ════ */}
          {selectedId && detail && (
            <>
              {/* Detail header */}
              {(() => {
                const sel = playlists.find((p) => p._id === selectedId);
                const hasRange = sel?.bpmMin != null && sel?.bpmMax != null;
                return (
                  <>
                  <div className="mb-5 flex items-center gap-3">
                    <div className="min-w-0 flex-1">
                      <h2 className="truncate text-sm font-bold text-foreground">
                        {hasRange ? `${sel!.bpmMin}–${sel!.bpmMax} BPM` : (sel?.name ?? "Playlist")}
                      </h2>
                      <div className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
                        <span>{tracks?.length ?? 0} track{(tracks?.length ?? 0) !== 1 ? "s" : ""}</span>
                        {sel?.autoSort && (
                          <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
                            Auto-sorted
                          </span>
                        )}
                        {selectedId && (
                          <button
                            onClick={() => void refreshPlaylist(selectedId)}
                            title="Refresh playlist"
                            className="flex items-center justify-center rounded-full p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                          >
                            <svg
                              viewBox="0 0 24 24"
                              className={`h-3.5 w-3.5 ${refreshingId === selectedId ? "animate-spin" : ""}`}
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2.5"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <path d="M21 12a9 9 0 1 1-2.64-6.36" />
                              <path d="M21 3v6h-6" />
                            </svg>
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 flex-wrap">
                      <button
                        onClick={downloadZip}
                        disabled={zipBusy || linkMode || selectMode || !tracks?.length}
                        className="flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-40"
                      >
                        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                          <polyline points="7 10 12 15 17 10" />
                          <line x1="12" y1="15" x2="12" y2="3" />
                        </svg>
                        {zipBusy ? `Zipping… ${zipProgress}` : "ZIP"}
                      </button>
                      <button
                        onClick={() => selectMode ? exitSelectMode() : enterSelectMode()}
                        disabled={linkMode}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all ${selectMode ? "border-primary bg-primary/10 text-primary" : "border-border/60 text-muted-foreground hover:border-border hover:text-foreground"
                          } disabled:opacity-40 disabled:cursor-not-allowed`}
                      >
                        {selectMode ? "Done selecting" : "Select"}
                      </button>
                      {isAdmin && (
                      <button
                        onClick={() => linkMode ? exitLinkMode() : enterLinkMode()}
                        disabled={selectMode}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all ${linkMode ? "border-primary bg-primary/10 text-primary" : "border-border/60 text-muted-foreground hover:border-border hover:text-foreground"
                          } disabled:opacity-40 disabled:cursor-not-allowed`}
                      >
                        {linkMode ? "Exit link" : "Link tracks"}
                      </button>
                      )}
                    </div>
                  </div>
                  {zipBusy && (
                    <div className="mb-5 -mt-3">
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-primary transition-all duration-300"
                          style={{ width: `${zipTotal ? Math.round(((parseInt(zipProgress) || 0) / zipTotal) * 100) : 0}%` }}
                        />
                      </div>
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        Downloading {zipProgress || `0/${zipTotal}`} tracks…
                      </p>
                    </div>
                  )}
                  </>
                );
              })()}

              {/* Tracks */}
              {(() => {
                const sq = searchQuery.trim().toLowerCase();
                const hierarchy = getHierarchicalTracks(tracks ?? []);
                let searchResults: Track[] | null = null;
                if (sq && tracks) {
                  const matchingTracks = hierarchy.filter(({ track }) =>
                    matchesTrackSearch(track, sq)
                  );
                  if (linkMode) {
                    const matchingTrackIds = new Set(
                      matchingTracks.map(({ track }) => track._id)
                    );
                    const tracksById = new Map(
                      hierarchy.map(({ track }) => [track._id, track])
                    );
                    matchingTracks.forEach(({ track }) => {
                      let parentId = track.parentTrackId;
                      const ancestors = new Set<string>();
                      while (parentId && !ancestors.has(parentId)) {
                        ancestors.add(parentId);
                        matchingTrackIds.add(parentId);
                        parentId = tracksById.get(parentId)?.parentTrackId ?? null;
                      }
                    });
                    searchResults = hierarchy
                      .filter(({ track }) => matchingTrackIds.has(track._id))
                      .map(({ track }) => track);
                  } else {
                    const matchingRootIds = new Set(
                      matchingTracks.map(({ rootId }) => rootId)
                    );
                    searchResults = hierarchy
                      .filter(({ rootId }) => matchingRootIds.has(rootId))
                      .map(({ track }) => track);
                  }
                }

                const searchResultIds = new Set(searchResults?.map((track) => track._id) ?? []);
                const visibleTracks = hierarchy.filter(({ track }) => {
                  if (linkMode) {
                    return linkSel.has(track._id) || !sq || searchResultIds.has(track._id);
                  }
                  return searchResults === null || searchResultIds.has(track._id);
                });

                if (visibleTracks.length === 0) {
                  return (
                    <p className="py-16 text-center text-sm text-muted-foreground">
                      {sq ? "No tracks match your search." : "No tracks yet. Add tracks from the Library ⋮ menu."}
                    </p>
                  );
                }

                const rootsWithChildren = new Set(
                  hierarchy
                    .filter(({ depth }) => depth > 0)
                    .map(({ rootId }) => rootId)
                );

                return (
                  <>
                    <div className="flex items-center">
                      <span
                        aria-hidden="true"
                        className="shrink-0"
                        style={{ width: TREE_CONNECTOR_GUTTER }}
                      />
                      <TrackColumnHeader className="mb-1 min-w-0 flex-1 px-1" />
                    </div>
                    <ul className="track-list">
                      {visibleTracks.map((row) =>
                        renderTrackItem(
                          row.track,
                          rootsWithChildren.has(row.rootId),
                          searchResults,
                          row.depth,
                          getTreeColor(row.rootId),
                          row
                        )
                      )}
                    </ul>
                  </>
                );
              })()}
            </>
          )}
        </div>
      </div>

      {/* ── Select mode bar (bottom of panel) ── */}
      {selectMode && selectedId && (
        <div className="flex items-center justify-between gap-2 border-t border-border/60 bg-card px-4 py-3 md:px-6 shrink-0 flex-wrap">
          {selDl && (
            <div className="basis-full">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-primary transition-all duration-300"
                  style={{ width: `${selDl.total ? Math.round((selDl.done / selDl.total) * 100) : 0}%` }}
                />
              </div>
              <p className="mt-1 text-[11px] text-muted-foreground">
                Downloading {selDl.done}/{selDl.total} tracks…
              </p>
            </div>
          )}
          <div className="flex items-center gap-2">
            <button
              onClick={selected.size === (tracks?.length ?? 0) ? deselectAll : selectAll}
              className="flex items-center gap-2 rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              {selected.size === (tracks?.length ?? 0) ? "Deselect All" : "Select All"}
            </button>
            <span className="rounded-full bg-primary/15 px-2.5 py-0.5 text-xs font-bold text-primary">
              {selected.size} selected
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={downloadSelected}
              disabled={selected.size === 0 || !!selDl}
              className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-40"
            >
              {selDl ? `Downloading ${selDl.done}/${selDl.total}` : "Download"}
            </button>
            <button
              onClick={removeSelected}
              disabled={selected.size === 0}
              className="rounded-lg border border-red-500/50 px-3 py-1.5 text-xs font-semibold text-red-400 transition-colors hover:bg-red-500/10 disabled:opacity-40"
            >
              Remove
            </button>
            <button
              onClick={exitSelectMode}
              className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              Done
            </button>
          </div>
        </div>
      )}

      {/* ── Link mode bar (bottom of panel) ── */}
      {isAdmin && linkMode && selectedId && (
        <div className="flex shrink-0 flex-col gap-2 border-t border-border/60 bg-card/95 px-3 py-2 sm:flex-row sm:items-center sm:justify-between md:px-4">
          <div className="flex min-w-0 items-start gap-2 sm:flex-1">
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
              <p aria-live="polite" className="mt-0.5 whitespace-normal break-words text-[11px] leading-4 text-muted-foreground">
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
          <div className="flex shrink-0 items-center gap-1 self-end sm:self-auto">
            {selectedTracksAreLinked && (
              <button onClick={() => applyLinks("unlink")} className="min-h-7 rounded-md border border-border px-2.5 py-1.5 text-[11px] font-semibold text-muted-foreground transition-colors hover:bg-accent hover:text-foreground">
                Unlink tracks
              </button>
            )}
            {linkSel.size > 1 && !selectedTracksAreLinked && (
              <button onClick={() => applyLinks("link")} className="min-h-7 rounded-md bg-primary px-2.5 py-1.5 text-[11px] font-semibold text-primary-foreground transition-opacity hover:opacity-90">
                Link tracks
              </button>
            )}
            <button onClick={exitLinkMode} className="min-h-7 rounded-md border border-border px-2.5 py-1.5 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground">
              Done
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="mx-4 mb-3 rounded-lg bg-red-500/10 border border-red-500/20 px-4 py-2 text-xs text-red-400 shrink-0">
          {error}
        </div>
      )}

      {confirmDialog}
      {zipDialog}

      {/* Download notice toast */}
      {notice && (
        <div className="fixed bottom-20 left-1/2 z-70 w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 rounded-xl border border-border bg-popover px-4 py-3 text-center text-sm shadow-2xl">
          {notice}
        </div>
      )}

      <DownloadLimitDialog message={limitMsg} onClose={() => setLimitMsg(null)} />
    </div>
  );

  /* ── Track row renderer ── */
  function renderTrackItem(
    track: Track,
    isInTree: boolean,
    searchResults?: Track[] | null,
    depth = 0,
    treeColor?: string,
    connector?: Pick<
      HierarchicalTrack,
      "isLastSibling" | "hasChildren" | "ancestorContinuationDepths"
    >
  ) {
    const isPlaying = current?._id === track._id && playerPlaying;
    const isActive = current?._id === track._id;
    const menuOpen = menuId === track._id;
    const isLinkSel = linkSel.has(track._id);
    const isSelected = selected.has(track._id);
    const hasLinks = !!track.parentTrackId || (track.childTrackIds?.length ?? 0) > 0;
    const selectedIds = [...linkSel];
    const selectedParentId = selectedIds[0];
    const linkedToSelected = linkSel.size > 1 && (
      track.parentTrackId === selectedParentId ||
      (track._id === selectedParentId && selectedIds.slice(1).every((id) =>
        tracks?.find((candidate) => candidate._id === id)?.parentTrackId === selectedParentId
      ))
    );
    const isSearchMatch = searchResults && searchResults.find((sr) => sr._id === track._id) && matchesSearch(track);
    const isLinkedToResult = searchResults && searchResults.some((sr) =>
      sr._id !== track._id &&
      (track.parentTrackId === sr._id || sr.parentTrackId === track._id)
    );
    const rowBackground = isInTree && !isLinkSel && !isSelected && !isActive
      ? isLinkedToResult && !isSearchMatch
        ? "color-mix(in srgb, #3b82f6 8%, transparent)"
        : `color-mix(in srgb, ${treeColor} ${Math.max(8, 20 - depth * 5)}%, transparent)`
      : undefined;

    return (
      <div
        key={track._id}
        onClick={linkMode ? () => toggleLinkSel(track._id) : selectMode ? () => toggleSelect(track._id) : undefined}
        style={rowBackground ? { backgroundColor: rowBackground } : undefined}
        className={`group relative flex items-center gap-0.5 px-1 py-0.5 rounded-lg transition-all duration-150 ${linkMode || selectMode ? "cursor-pointer" : ""} ${isLinkSel || isSelected ? "bg-primary/10 ring-1 ring-primary/25" : isActive ? "bg-primary/5" : isInTree ? "hover:brightness-110" : "hover:bg-accent/40"
          } ${isLinkedToResult && !isSearchMatch ? "bg-blue-500/5" : ""}`}
      >
        {isInTree && connector && treeColor && depth <= MAX_TREE_CONNECTOR_DEPTH && (
          <svg
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 h-full"
            width={TREE_CONNECTOR_GUTTER}
            viewBox={`0 0 ${TREE_CONNECTOR_GUTTER} 100`}
            preserveAspectRatio="none"
          >
            {connector.ancestorContinuationDepths.map((ancestorDepth) => {
              const x = getTreeConnectorX(ancestorDepth);
              return (
                <line
                  key={`ancestor-${ancestorDepth}`}
                  x1={x}
                  y1="0"
                  x2={x}
                  y2="100"
                  stroke={treeColor}
                  strokeOpacity="0.7"
                  strokeWidth="1"
                />
              );
            })}
            {depth === 0 ? (
              <>
                <circle
                  cx={getTreeConnectorX(0)}
                  cy="50"
                  r="2"
                  fill={treeColor}
                />
                {connector.hasChildren && depth < MAX_TREE_CONNECTOR_DEPTH && (
                  <line
                    x1={getTreeConnectorX(0)}
                    y1="50"
                    x2={getTreeConnectorX(0)}
                    y2="100"
                    stroke={treeColor}
                    strokeOpacity="0.7"
                    strokeWidth="1"
                  />
                )}
              </>
            ) : (
              <>
                <line
                  x1={getTreeConnectorX(depth - 1)}
                  y1="0"
                  x2={getTreeConnectorX(depth - 1)}
                  y2={connector.isLastSibling ? "50" : "100"}
                  stroke={treeColor}
                  strokeOpacity="0.7"
                  strokeWidth="1"
                />
                <line
                  x1={getTreeConnectorX(depth - 1)}
                  y1="50"
                  x2={getTreeConnectorX(depth)}
                  y2="50"
                  stroke={treeColor}
                  strokeOpacity="0.7"
                  strokeWidth="1"
                />
                <circle
                  cx={getTreeConnectorX(depth)}
                  cy="50"
                  r="1.75"
                  fill={treeColor}
                />
                {connector.hasChildren && depth < MAX_TREE_CONNECTOR_DEPTH && (
                  <line
                    x1={getTreeConnectorX(depth)}
                    y1="50"
                    x2={getTreeConnectorX(depth)}
                    y2="100"
                    stroke={treeColor}
                    strokeOpacity="0.7"
                    strokeWidth="1"
                  />
                )}
              </>
            )}
          </svg>
        )}
        <span
          aria-hidden="true"
          className="shrink-0"
          style={{ width: TREE_CONNECTOR_GUTTER }}
        />
        {/* Checkbox */}
        {(linkMode || selectMode) && (
          <span className={`flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded border-2 transition-colors ${isLinkSel || isSelected ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/40"
            }`}>
            {(isLinkSel || isSelected) && (
              <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 12l5 5L20 7" />
              </svg>
            )}
          </span>
        )}

        {/* BPM then Key — bright mono */}
        <span className={`shrink-0 text-left font-mono text-xs font-semibold tabular-nums ${getBpmColorClass(track.bpm)}`}>{track.bpm ?? "--"}</span>
        <span className="shrink-0 font-mono text-[10px] font-semibold text-primary">{track.key || "--"}</span>

        {/* Title and artist */}
        <TrackInfo title={track.title} artist={track.artist} isActive={isActive} isPlaying={isPlaying} className="flex-1" />

        {/* Linked badge */}
        {isLinkedToResult && !isSearchMatch && (
          <span className="shrink-0 rounded bg-blue-500/20 px-1.5 py-0.5 text-[10px] font-medium text-blue-400">Linked</span>
        )}

        {/* Chain icon */}
        {hasLinks && (
          <svg viewBox="0 0 24 24" className={`h-3.5 w-3.5 shrink-0 ${linkedToSelected ? "text-green-400" : "text-primary/70"}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
            <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
          </svg>
        )}

        {/* Actions */}
        <div
          className="relative ml-auto flex shrink-0 items-center gap-0.5"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            onClick={() => play(track)}
            disabled={!track.playUrl}
            className={`flex h-7 w-7 items-center justify-center rounded-full transition-all ${isPlaying ? "bg-primary text-primary-foreground" : "text-foreground hover:bg-accent bg-muted"} disabled:opacity-30`}
          >
            {isPlaying ? (
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor"><rect x="6" y="4" width="4" height="16" rx="1" /><rect x="14" y="4" width="4" height="16" rx="1" /></svg>
            ) : (
              <svg viewBox="0 0 24 24" className="ml-0.5 h-4 w-4" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
            )}
          </button>
          <button
            onClick={() => downloadTrack(track)}
            disabled={!track.playUrl}
            className="flex h-7 w-7 items-center justify-center rounded-full text-muted-foreground transition-all hover:bg-accent hover:text-foreground disabled:opacity-30"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 3v12m0 0 4-4m-4 4-4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
            </svg>
          </button>
          <button
            onClick={(e) => {
              if (menuOpen) {
                setMenuId(null);
                return;
              }
              const rect = e.currentTarget.getBoundingClientRect();
              const openUp = rect.bottom + 190 > window.innerHeight;
              setMenuPos({
                top: openUp ? Math.max(8, rect.top - 194) : rect.bottom + 4,
                right: Math.max(8, window.innerWidth - rect.right),
              });
              setMenuId(track._id);
            }}
            className="flex h-7 w-7 items-center justify-center rounded-full text-white transition-all hover:bg-accent"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor">
              <circle cx="12" cy="5" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="12" cy="19" r="1.6" />
            </svg>
          </button>
          {menuOpen && menuPos && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setMenuId(null)} />
              <div
                className="fixed z-50 w-48 overflow-hidden rounded-xl border border-border bg-popover py-1 shadow-xl"
                style={{ top: menuPos.top, right: menuPos.right }}
              >
                <button
                  onClick={() => {
                    setMenuId(null);
                    window.dispatchEvent(new CustomEvent("atbriz:attach-track", {
                      detail: { trackId: track._id, title: track.title, artist: track.artist, bpm: track.bpm, key: track.key, hasAudio: !!track.playUrl },
                    }));
                  }}
                  className="flex w-full px-4 py-2.5 text-left text-sm transition-colors hover:bg-accent"
                >
                  Edit track
                </button>
                {(() => {
                  if (!me?.user) {
                    return (
                      <p className="px-4 py-2.5 text-xs text-muted-foreground">
                        Log in to modify playlists
                      </p>
                    );
                  }
                  const ap = playlists.find((p) => p._id === activeId);
                  if (ap && !canModifyPlaylist(ap)) {
                    return (
                      <p className="px-4 py-2.5 text-xs text-muted-foreground">
                        You can only modify your own playlists
                      </p>
                    );
                  }
                  if (!ap) {
                    return (
                      <p className="px-4 py-2.5 text-xs text-muted-foreground">
                        No active playlist — set one with "Set active"
                      </p>
                    );
                  }
                  if (ap._id === selectedId) {
                    return (
                      <p className="px-4 py-2.5 text-xs text-muted-foreground">
                        Already in this playlist
                      </p>
                    );
                  }
                  const alreadyMember = ap.trackIds?.includes(track._id) ?? false;
                  return (
                    <button
                      disabled={alreadyMember}
                      onClick={async () => {
                        setMenuId(null);
                        await fetch(`/api/playlists/${ap._id}`, {
                          method: "PATCH",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ add: track._id }),
                        });
                        void queryClient.invalidateQueries({ queryKey: ["playlists"] });
                        void queryClient.invalidateQueries({ queryKey: ["playlist"] });
                      }}
                      className="flex w-full px-4 py-2.5 text-left text-sm transition-colors hover:bg-accent disabled:opacity-40"
                    >
                      {alreadyMember ? `Already in ${ap.name}` : `Add to ${ap.name}`}
                    </button>
                  );
                })()}
                {canModifyPlaylist(playlists.find((p) => p._id === selectedId)) && (
                <button
                  onClick={() => removeTrack(track._id)}
                  className="flex w-full px-4 py-2.5 text-left text-sm transition-colors hover:bg-accent"
                >
                  Remove from playlist
                </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    );
  }
}

/* ── TrackInfo ── */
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

/* ── MarqueeTitle ── */
function MarqueeTitle({ text, className = "" }: { text: string; className?: string }) {
  const boxRef = useRef<HTMLSpanElement>(null);
  const measureRef = useRef<HTMLSpanElement>(null);
  const [overflow, setOverflow] = useState(false);

  useEffect(() => {
    const check = () => {
      if (measureRef.current && boxRef.current)
        setOverflow(measureRef.current.offsetWidth > boxRef.current.clientWidth + 1);
    };
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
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

/* ── PlaylistFormCard ── */
function PlaylistFormCard({
  title,
  name,
  onNameChange,
  min,
  onMinChange,
  max,
  onMaxChange,
  onSubmit,
  onCancel,
  submitLabel,
  canSubmit,
}: {
  title: string;
  name: string;
  onNameChange: (v: string) => void;
  min: string;
  onMinChange: (v: string) => void;
  max: string;
  onMaxChange: (v: string) => void;
  onSubmit: () => void;
  onCancel: () => void;
  submitLabel: string;
  canSubmit: boolean;
}) {
  return (
    <div className="mb-4 w-full max-w-sm rounded-2xl border border-border bg-popover p-5 shadow-xl">
      <h2 className="text-base font-semibold">{title}</h2>
      <div className="mt-4 flex flex-col gap-3">
        <input
          value={name}
          onChange={(e) => onNameChange(e.target.value.replace(/[^a-zA-Z ]/g, "").slice(0, 20))}
          onKeyDown={(e) => e.key === "Enter" && canSubmit && onSubmit()}
          placeholder="Playlist name…"
          autoFocus
          maxLength={20}
          className="w-full rounded-lg border border-border bg-muted px-3 py-2 text-sm outline-none placeholder:text-muted-foreground/50 focus:border-primary"
        />
        <div className="flex items-center gap-2">
          <input
            value={min}
            onChange={(e) => onMinChange(e.target.value.replace(/\D/g, "").slice(0, 3))}
            onKeyDown={(e) => e.key === "Enter" && canSubmit && onSubmit()}
            placeholder="85"
            inputMode="numeric"
            className="w-20 rounded-lg border border-border bg-muted px-2 py-2 text-sm text-center outline-none placeholder:text-muted-foreground/50 focus:border-primary"
          />
          <span className="text-xs text-muted-foreground">–</span>
          <input
            value={max}
            onChange={(e) => onMaxChange(e.target.value.replace(/\D/g, "").slice(0, 3))}
            onKeyDown={(e) => e.key === "Enter" && canSubmit && onSubmit()}
            placeholder="90"
            inputMode="numeric"
            className="w-20 rounded-lg border border-border bg-muted px-2 py-2 text-sm text-center outline-none placeholder:text-muted-foreground/50 focus:border-primary"
          />
          <span className="text-xs text-muted-foreground">BPM</span>
        </div>
      </div>
      <div className="mt-5 flex justify-end gap-2">
        <button
          onClick={onCancel}
          className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        >
          Cancel
        </button>
        <button
          onClick={onSubmit}
          disabled={!canSubmit}
          className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-40"
        >
          {submitLabel}
        </button>
      </div>
    </div>
  );
}
