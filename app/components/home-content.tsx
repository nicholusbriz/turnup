"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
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
  createdAt: string;
};

export default function HomeContent() {
  const [query, setQuery] = useState("");
  const { current, isPlaying: playerPlaying, play } = usePlayer();

  const { data, isLoading } = useQuery<{ tracks: Track[] }>({
    queryKey: ["tracks", "-createdAt"],
    queryFn: async () => {
      const r = await fetch("/api/tracks?sort=-createdAt");
      if (!r.ok) throw new Error("Failed to load tracks");
      return r.json();
    },
  });

  const tracks = data?.tracks ?? [];

  const filteredTracks = tracks.filter((track) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      track.title.toLowerCase().includes(q) ||
      (track.artist ?? "").toLowerCase().includes(q) ||
      (track.bpm != null && String(track.bpm).includes(q)) ||
      (track.key ?? "").toLowerCase().includes(q)
    );
  });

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
      console.error("Download failed");
    }
  };

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col px-4 py-8 sm:px-10">
      <div className="mb-6 flex items-center gap-3 max-w-md mx-auto">
        <span className="text-sm font-semibold text-primary">Discover</span>
        <div className="flex items-center gap-2 bg-muted/30 rounded-xl px-3 py-2 border border-border/50 flex-1">
          <svg viewBox="0 0 24 24" className="h-4 w-4 text-muted-foreground" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.3-4.3" />
          </svg>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search..."
            className="min-w-0 flex-1 bg-transparent border-none outline-none text-sm placeholder:text-muted-foreground/60"
          />
          {query && (
            <button
              onClick={() => setQuery("")}
              className="shrink-0 rounded-lg px-2 py-1 text-xs text-muted-foreground hover:bg-accent hover:text-foreground transition-colors"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {isLoading && (
        <div className="flex items-center justify-center py-20">
          <div className="text-sm text-muted-foreground">Loading tracks...</div>
        </div>
      )}

      {!isLoading && tracks.length === 0 && (
        <div className="mt-20 flex flex-col items-center gap-4 text-center px-4">
          <div className="w-16 h-16 rounded-full bg-muted/50 flex items-center justify-center">
            <svg viewBox="0 0 24 24" className="h-8 w-8 text-muted-foreground/50" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 18V5l12-2v13" />
              <circle cx="6" cy="18" r="3" />
              <circle cx="18" cy="16" r="3" />
            </svg>
          </div>
          <p className="text-lg font-medium">No tracks yet</p>
          <p className="text-sm text-muted-foreground max-w-sm">
            Head to the Upload tab and add your first track.
          </p>
        </div>
      )}

      {!isLoading && filteredTracks.length === 0 && query && (
        <div className="mt-20 flex flex-col items-center gap-4 text-center px-4">
          <div className="w-16 h-16 rounded-full bg-muted/50 flex items-center justify-center">
            <svg viewBox="0 0 24 24" className="h-8 w-8 text-muted-foreground/50" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.3-4.3" />
            </svg>
          </div>
          <p className="text-lg font-medium">No tracks match your search</p>
          <p className="text-sm text-muted-foreground max-w-sm">
            Try a different title, artist, BPM or key.
          </p>
        </div>
      )}

      {/* Track List */}
      <ul className="space-y-1">
        {filteredTracks.map((track) => {
          const isPlaying = current?._id === track._id && playerPlaying;
          const hasSong = !!track.playUrl;

          return (
            <li
              key={track._id}
              className="group flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all duration-200 hover:bg-accent/30"
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <div className="flex shrink-0 items-center gap-2 w-16">
                  <span className="text-xs font-mono text-muted-foreground/80 w-8">
                    {track.bpm ?? "--"}
                  </span>
                  <span className="text-xs font-medium text-muted-foreground/80 w-6">
                    {track.key || "--"}
                  </span>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium text-foreground truncate">{track.title}</div>
                  {track.artist && (
                    <div className="text-xs text-muted-foreground truncate">{track.artist}</div>
                  )}
                </div>
              </div>

              <div className="relative flex shrink-0 items-center gap-1">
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
              </div>
            </li>
          );
        })}
      </ul>
    </main>
  );
}
