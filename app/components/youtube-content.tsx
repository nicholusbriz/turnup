"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { useQueryClient } from "@tanstack/react-query";
import {
  searchYouTube,
  fetchYouTubeAudio,
  fetchYouTubeVideo,
  saveBlob,
  type YouTubeSearchResult,
} from "@/lib/youtube-client";
import { extractVideoId } from "@/lib/youtube-id";
import { analyzeAudioFile } from "@/lib/audio-analysis";
import { uploadAudioFileToAzure } from "@/lib/azure-upload";

type DownloadState = "idle" | "downloading" | "done" | "error";

const inputCls =
  "w-full rounded-lg border border-border/50 bg-muted/50 px-3 py-2 text-sm text-foreground outline-none transition-all focus:border-primary/60 focus:bg-muted";

function formatDuration(sec?: number) {
  if (!sec || sec <= 0) return "";
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  const mm = String(m).padStart(2, "0");
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${m}:${ss}`;
}

export default function YoutubeContent() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<YouTubeSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [states, setStates] = useState<Record<string, DownloadState>>({});
  const [statusText, setStatusText] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const suggestTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const queryClient = useQueryClient();

  // Debounced autocomplete — skips URL pastes and very short queries.
  useEffect(() => {
    if (suggestTimer.current) clearTimeout(suggestTimer.current);
    const q = query.trim();
    if (q.length < 2 || extractVideoId(q)) {
      setSuggestions([]);
      return;
    }
    suggestTimer.current = setTimeout(async () => {
      try {
        const r = await fetch(
          `/api/youtube/suggest?q=${encodeURIComponent(q)}`
        );
        const body = await r.json().catch(() => ({}));
        setSuggestions(body.suggestions || []);
      } catch {
        setSuggestions([]);
      }
    }, 250);
    return () => {
      if (suggestTimer.current) clearTimeout(suggestTimer.current);
    };
  }, [query]);

  const setStep = (videoId: string, step: string) =>
    setStatusText((s) => ({ ...s, [videoId]: step }));

  const runSearch = async (e?: React.FormEvent, qOverride?: string) => {
    e?.preventDefault();
    const q = (qOverride ?? query).trim();
    if (!q) return;
    setShowSuggestions(false);

    // Pasted a direct YouTube URL? Resolve real metadata for it.
    const videoId = extractVideoId(q);
    if (videoId) {
      setSearching(true);
      setSearchError("");
      try {
        const meta = await fetchYouTubeVideo(videoId);
        setResults([
          meta ?? {
            videoId,
            title: "YouTube video",
            author: "",
            thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
          },
        ]);
      } catch {
        setResults([
          {
            videoId,
            title: "YouTube video",
            author: "",
            thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
          },
        ]);
      } finally {
        setSearching(false);
      }
      return;
    }

    setSearching(true);
    setSearchError("");
    try {
      const videos = (await searchYouTube(q)).filter((v) => v.videoId);
      setResults(videos);
      if (videos.length === 0) setSearchError("No results found.");
    } catch (err) {
      setResults([]);
      setSearchError(err instanceof Error ? err.message : "Search failed");
    } finally {
      setSearching(false);
    }
  };

  // Same pipeline as the Upload tab: fetch audio → analyze BPM/key in the
  // browser → upload to Azure → save track metadata to MongoDB.
  const download = async (video: YouTubeSearchResult) => {
    const id = video.videoId;
    setStates((s) => ({ ...s, [id]: "downloading" }));
    setErrors((s) => ({ ...s, [id]: "" }));
    try {
      setStep(id, "Downloading audio…");
      const { blob, fileName, title, author, durationSec } =
        await fetchYouTubeAudio(id);
      const file = new File([blob], fileName, {
        type: blob.type || "audio/mpeg",
      });

      setStep(id, "Analyzing BPM & key…");
      const analysis = await analyzeAudioFile(file).catch(() => null);
      const bpm = analysis?.bpm ?? undefined;
      const key = analysis?.key ?? undefined;
      const duration = analysis?.duration || durationSec || undefined;

      setStep(id, "Uploading to Azure…");
      const trackTitle = title || video.title;
      const trackArtist = author || video.author || undefined;
      const up = await uploadAudioFileToAzure(file, {
        bpm,
        key,
        title: trackTitle,
        artist: trackArtist,
      });

      setStep(id, "Saving track…");
      const trackRes = await fetch("/api/tracks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: trackTitle,
          artist: trackArtist,
          bpm,
          key,
          duration,
          fileName: up.displayName || file.name,
          mimeType: file.type,
          fileSize: file.size,
          blobName: up.blobName,
          blobUrl: up.uploadUrl.split("?")[0],
        }),
      });
      if (!trackRes.ok) throw new Error("Failed to save track");

      void queryClient.invalidateQueries({ queryKey: ["tracks"] });
      saveBlob(blob, fileName);
      setStates((s) => ({ ...s, [id]: "done" }));
      setStatusText((s) => ({ ...s, [id]: "" }));
    } catch (err) {
      setStates((s) => ({ ...s, [id]: "error" }));
      setStatusText((s) => ({ ...s, [id]: "" }));
      setErrors((s) => ({
        ...s,
        [id]: err instanceof Error ? err.message : "Download failed",
      }));
    }
  };

  const togglePlay = (videoId: string) => {
    setPlayingId((cur) => (cur === videoId ? null : videoId));
  };

  return (
    <main className="flex h-full w-full flex-col overflow-y-auto panel-scroll scrollbar-thin">
      <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col px-4 py-4 sm:px-8">
        <form onSubmit={runSearch} className="relative mb-4 flex gap-2">
          <div className="relative flex-1">
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setShowSuggestions(true);
              }}
              onFocus={() => setShowSuggestions(true)}
              onBlur={() => setTimeout(() => setShowSuggestions(false), 150)}
              placeholder="Search YouTube or paste a video link…"
              className={inputCls}
              autoComplete="off"
            />
            {showSuggestions && suggestions.length > 0 && (
              <ul className="absolute inset-x-0 top-full z-20 mt-1 overflow-hidden rounded-lg border border-border/60 bg-card shadow-lg">
                {suggestions.map((s) => (
                  <li key={s}>
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        setQuery(s);
                        void runSearch(undefined, s);
                      }}
                      className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-foreground transition-colors hover:bg-muted"
                    >
                      <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0 text-muted-foreground" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                        <circle cx="11" cy="11" r="7" />
                        <line x1="21" y1="21" x2="16.5" y2="16.5" />
                      </svg>
                      <span className="truncate">{s}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <button
            type="submit"
            disabled={searching || !query.trim()}
            className="shrink-0 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-opacity disabled:opacity-50"
          >
            {searching ? "Searching…" : "Search"}
          </button>
        </form>

        {searchError && (
          <p className="mb-4 text-sm text-red-400">{searchError}</p>
        )}

        <ul className="flex flex-col gap-2">
          {results.map((video, index) => {
            const state = states[video.videoId] || "idle";
            const busy = state === "downloading";
            const isPlaying = playingId === video.videoId;
            return (
              <li
                key={video.videoId || index}
                className="overflow-hidden rounded-xl border border-border/60 bg-card/60"
              >
                <div className="flex items-center gap-3 p-2">
                  <button
                    onClick={() => togglePlay(video.videoId)}
                    className="relative block h-14 w-24 shrink-0 cursor-pointer overflow-hidden rounded-lg bg-muted"
                    aria-label={isPlaying ? "Close video" : "Play video"}
                  >
                    {video.thumbnail && (
                      <Image
                        src={video.thumbnail}
                        alt=""
                        fill
                        sizes="96px"
                        className="object-cover"
                        unoptimized
                      />
                    )}
                    <span className="absolute inset-0 flex items-center justify-center bg-black/30 transition-opacity">
                      {isPlaying ? (
                        <svg viewBox="0 0 24 24" className="h-5 w-5 text-white" fill="currentColor">
                          <rect x="6" y="5" width="4" height="14" rx="1" />
                          <rect x="14" y="5" width="4" height="14" rx="1" />
                        </svg>
                      ) : (
                        <svg viewBox="0 0 24 24" className="ml-0.5 h-5 w-5 text-white" fill="currentColor">
                          <path d="M8 5.5v13l11-6.5z" />
                        </svg>
                      )}
                    </span>
                  </button>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium leading-snug text-foreground break-words">
                      {video.title}
                    </p>
                    <p className="mt-0.5 text-xs leading-snug text-muted-foreground break-words">
                      {video.author}
                      {formatDuration(video.durationSec) &&
                        ` · ${formatDuration(video.durationSec)}`}
                    </p>
                    {errors[video.videoId] && (
                      <p className="mt-0.5 text-xs leading-snug text-red-400 break-words">
                        {errors[video.videoId]}
                      </p>
                    )}
                  </div>
                  <button
                    onClick={() => download(video)}
                    disabled={busy || state === "done"}
                    className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                      state === "done"
                        ? "bg-emerald-500/15 text-emerald-400"
                        : "bg-primary/15 text-primary hover:bg-primary/25 disabled:opacity-50"
                    }`}
                  >
                    {busy
                      ? statusText[video.videoId] || "Downloading…"
                      : state === "done"
                        ? "Saved"
                        : "Download"}
                  </button>
                </div>
                {isPlaying && (
                  <div className="aspect-video w-full bg-black">
                    <iframe
                      src={`https://www.youtube-nocookie.com/embed/${video.videoId}?autoplay=1&rel=0`}
                      title={video.title}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                      className="h-full w-full"
                    />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </main>
  );
}
