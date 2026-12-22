"use client";

import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getBpmColorClass } from "@/lib/format";
import { matchesTrackSearch } from "@/lib/track-search";
import { usePlayer } from "./player-context";
import TrackColumnHeader from "./track-column-header";
import {
  DownloadApiError,
  fetchAndSaveDownload,
  getTrackDownloadUrl,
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
  playUrl: string | null;
  createdAt: string;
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
      const info = await getTrackDownloadUrl(track._id);
      await fetchAndSaveDownload(
        info,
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
          <>
            <ul className="track-list">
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
                    <div className="flex items-center gap-0.5 justify-end w-18">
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
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>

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
