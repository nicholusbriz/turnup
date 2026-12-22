"use client";

import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { analyzeAudioFile } from "@/lib/audio-analysis";
import { parseFileName } from "@/lib/filename-parse";
import { matchesTrackSearch } from "@/lib/track-search";
import { getBpmColorClass } from "@/lib/format";
import { usePlayer } from "./player-context";

type Status = "idle" | "uploading" | "saving" | "done" | "error";

export type UploadPrefill = {
  trackId?: string;
  title?: string;
  artist?: string;
  bpm?: number;
  key?: string;
  hasAudio?: boolean;
};

const titleCase = (v: string) =>
  v ? v.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase()) : v;

const getDuration = async (f: File) => {
  try {
    const ctx = new AudioContext();
    const buf = await f.arrayBuffer();
    const decoded = await ctx.decodeAudioData(buf);
    ctx.close();
    return isFinite(decoded.duration) ? decoded.duration : 0;
  } catch {
    return 0;
  }
};

type Track = {
  _id: string;
  title: string;
  artist?: string;
  bpm?: number;
  key?: string;
  duration?: number;
  playUrl: string | null;
};

export default function UploadContent({
  prefill,
  searchQuery,
}: {
  prefill?: UploadPrefill | null;
  searchQuery?: string;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [form, setForm] = useState(() => ({
    title: prefill?.title ?? "",
    artist: prefill?.artist ?? "",
    bpm: prefill?.bpm != null ? String(prefill.bpm) : "",
    key: prefill?.key ?? "",
  }));
  const [attachTrackId, setAttachTrackId] = useState<string | null>(() => prefill?.trackId ?? null);
  const [status, setStatus] = useState<Status>("idle");
  const [message, setMessage] = useState("");
  const [uploadProgress, setUploadProgress] = useState(0);
  const [analyzing, setAnalyzing] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const analysisSeq = useRef(0);
  const lastAutoFilled = useRef<{ bpm: string; key: string } | null>(null);
  const analyzedDuration = useRef<number | null>(null);
  const { current, isPlaying: playerPlaying, play } = usePlayer();
  const queryClient = useQueryClient();

  // Existing-library search — shares the Library tab's query cache.
  const { data: tracksData } = useQuery<{ tracks: Track[] }>({
    queryKey: ["tracks", "-createdAt"],
    queryFn: async () => {
      const r = await fetch("/api/tracks?sort=-createdAt");
      if (!r.ok) throw new Error("Failed to load tracks");
      return r.json();
    },
  });
  const sq = (searchQuery ?? "").trim();
  const matches = sq
    ? (tracksData?.tracks ?? []).filter((t) => matchesTrackSearch(t, sq)).slice(0, 8)
    : [];
  const showResults = !!sq;

  // Auto-reset after successful upload — form clears quickly, but the
  // "saved" confirmation stays visible for 30 seconds.
  useEffect(() => {
    if (status === "done") {
      const clearForm = setTimeout(() => {
        setFile(null);
        setForm({ title: "", artist: "", bpm: "", key: "" });
        setAttachTrackId(null);
        setUploadProgress(0);
        if (inputRef.current) inputRef.current.value = "";
      }, 1500);
      const clearMsg = setTimeout(() => {
        setStatus("idle");
        setMessage("");
      }, 30000);
      return () => {
        clearTimeout(clearForm);
        clearTimeout(clearMsg);
      };
    }
  }, [status]);

  const pickFile = (f: File | undefined | null) => {
    if (!f) return;
    const seq = ++analysisSeq.current;
    setFile(f);
    setStatus("idle");
    setMessage("");
    analyzedDuration.current = null;
    // Clear BPM/key only if they were auto-filled (or empty) so a new
    // analysis can populate them; keep values the user typed manually.
    setForm((prev) => ({
      ...prev,
      bpm:
        prev.bpm === "" || prev.bpm === lastAutoFilled.current?.bpm ? "" : prev.bpm,
      key:
        prev.key === "" || prev.key === lastAutoFilled.current?.key ? "" : prev.key,
    }));
    lastAutoFilled.current = null;

    // Best-effort artist/title split from the filename — only fills
    // empty fields so anything the user typed is preserved.
    const parsed = parseFileName(f.name);
    setForm((prev) => ({
      ...prev,
      title:
        prev.title ||
        parsed.title ||
        titleCase(f.name.replace(/\.[^.]+$/, "")),
      artist: prev.artist || parsed.artist,
    }));

    setAnalyzing(true);
    analyzeAudioFile(f)
      .then((result) => {
        if (seq !== analysisSeq.current) return;
        analyzedDuration.current = result.duration || null;
        const bpmStr = result.bpm != null ? String(result.bpm) : "";
        const keyStr = result.key ?? "";
        lastAutoFilled.current = {
          bpm: bpmStr || "",
          key: keyStr || "",
        };
        setForm((prev) => ({
          ...prev,
          bpm: prev.bpm === "" ? bpmStr : prev.bpm,
          key: prev.key === "" ? keyStr : prev.key,
        }));
      })
      .catch((err) => {
        // Analysis is best-effort — fields stay editable/manual
        console.warn("Audio analysis failed:", err);
      })
      .finally(() => {
        if (seq === analysisSeq.current) setAnalyzing(false);
      });
  };

  const resetForm = () => {
    analysisSeq.current++;
    setAnalyzing(false);
    setStatus("idle");
    setMessage("");
    setFile(null);
    setForm({ title: "", artist: "", bpm: "", key: "" });
    setAttachTrackId(null);
    setUploadProgress(0);
    analyzedDuration.current = null;
    lastAutoFilled.current = null;
    if (inputRef.current) inputRef.current.value = "";
  };

  const update = (field: "title" | "artist" | "bpm" | "key", value: string) =>
    setForm((prev) => ({ ...prev, [field]: value }));

  // Upload an audio file to Azure via SAS; returns blob coordinates.
  const uploadAudioToAzure = async (audioFile: File) => {
    setStatus("uploading");
    setMessage("Preparing upload...");
    setUploadProgress(0);
    const sasRes = await fetch("/api/upload-sas", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fileName: audioFile.name,
        bpm: form.bpm ? Number(form.bpm) : undefined,
        key: form.key,
        title: form.title,
        artist: form.artist,
      }),
    });
    if (!sasRes.ok) throw new Error("Failed to get upload URL");
    const { uploadUrl, blobName, displayName } = await sasRes.json();

    setMessage("Uploading to Azure...");
    setUploadProgress(0);
    await new Promise<void>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("PUT", uploadUrl);
      xhr.setRequestHeader("x-ms-blob-type", "BlockBlob");

      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) {
          const percent = Math.round((e.loaded / e.total) * 100);
          setUploadProgress(percent);
        }
      };

      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve();
        } else {
          const detail = (xhr.responseText || "").slice(0, 300);
          reject(
            new Error(
              `Azure upload failed (HTTP ${xhr.status})${detail ? `: ${detail}` : ""}`
            )
          );
        }
      };

      xhr.onerror = () =>
        reject(
          new Error(
            "Azure upload failed — network/CORS error. Check the file isn't too large and try again."
          )
        );
      xhr.send(audioFile);
    });

    return { uploadUrl, blobName, displayName };
  };

  const handleSubmit = async () => {
    if (!attachTrackId && !file) {
      setMessage("Please choose an audio file first.");
      setStatus("error");
      return;
    }
    if (!form.title.trim()) {
      setMessage("Title is required.");
      setStatus("error");
      return;
    }

    try {
      // Editing an existing track — metadata only, or metadata + new audio
      if (attachTrackId) {
        let audioPayload: Record<string, unknown> = {};
        if (file) {
          const up = await uploadAudioToAzure(file);
          const duration =
            analyzedDuration.current ?? (await getDuration(file));
          audioPayload = {
            fileName: up.displayName || file.name,
            mimeType: file.type,
            fileSize: file.size,
            duration: duration || undefined,
            blobName: up.blobName,
            blobUrl: up.uploadUrl.split("?")[0],
          };
        }

        setStatus("saving");
        setMessage("Saving track info...");
        setUploadProgress(100);
        const trackRes = await fetch(`/api/tracks/${attachTrackId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: form.title,
            artist: form.artist,
            bpm: form.bpm ? Number(form.bpm) : undefined,
            key: form.key,
            ...audioPayload,
          }),
        });
        if (!trackRes.ok) throw new Error("Failed to save track");

        void queryClient.invalidateQueries({ queryKey: ["tracks"] });
        setStatus("done");
        setMessage(
          file
            ? `"${form.title}" updated with new audio.`
            : `"${form.title}" updated.`
        );
        setFile(null);
        setForm({ title: "", artist: "", bpm: "", key: "" });
        setAttachTrackId(null);
        setUploadProgress(0);
        analyzedDuration.current = null;
        if (inputRef.current) inputRef.current.value = "";
        return;
      }

      // New track upload — narrow `file` to non-null
      if (!file) {
        setMessage("Please choose an audio file first.");
        setStatus("error");
        return;
      }
      const audioFile: File = file;
      const up = await uploadAudioToAzure(audioFile);

      // Save the metadata to MongoDB
      setStatus("saving");
      setMessage("Saving track info...");
      setUploadProgress(100);
      const duration =
        analyzedDuration.current ?? (await getDuration(audioFile));
      const payload = {
        fileName: up.displayName || audioFile.name,
        mimeType: audioFile.type,
        fileSize: audioFile.size,
        duration: duration || undefined,
        blobName: up.blobName,
        blobUrl: up.uploadUrl.split("?")[0],
      };

      // Create a new track
      const trackRes = await fetch("/api/tracks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: form.title,
          artist: form.artist,
          bpm: form.bpm ? Number(form.bpm) : undefined,
          key: form.key,
          ...payload,
        }),
      });
      if (!trackRes.ok) throw new Error("Failed to save track");

      void queryClient.invalidateQueries({ queryKey: ["tracks"] });
      setStatus("done");
      setMessage(`"${form.title}" saved to your library.`);
      setFile(null);
      setForm({ title: "", artist: "", bpm: "", key: "" });
      setAttachTrackId(null);
      setUploadProgress(0);
      if (inputRef.current) inputRef.current.value = "";
    } catch (err) {
      setStatus("error");
      setMessage(err instanceof Error ? err.message : "Something went wrong");
      setUploadProgress(0);
    }
  };

  const busy = status === "uploading" || status === "saving";
  const isEditing = !!attachTrackId;

  return (
    <main className="flex h-full w-full flex-col overflow-y-auto panel-scroll scrollbar-thin">
      <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-start px-4 sm:px-8 py-4 min-h-0">
        <div className="mb-6 flex items-center justify-end">
          {message && (
            <div
              className={`text-sm ${status === "error" ? "text-red-400" : "text-primary"
                }`}
            >
              {message}
            </div>
          )}
        </div>

        {/* Existing-track search results — same row style as Library */}
        {showResults && (
          <div className="mb-4 rounded-xl border border-border/60 bg-card/60">
            <div className="flex items-center justify-between border-b border-border/60 px-3 py-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {matches.length > 0
                  ? `${matches.length}${matches.length === 8 ? "+" : ""} existing track${matches.length === 1 ? "" : "s"}`
                  : "No existing track found"}
              </p>
              {matches.length === 0 && (
                <p className="text-[11px] text-muted-foreground">
                  Safe to upload — not in your library yet.
                </p>
              )}
            </div>
            {matches.length > 0 && (
              <ul className="track-list px-1 py-1">
                {matches.map((t) => {
                  const isActive = current?._id === t._id;
                  const isThisPlaying = isActive && playerPlaying;
                  const hasSong = !!t.playUrl;
                  return (
                    <li
                      key={t._id}
                      className={`group flex items-center gap-0.5 rounded-lg px-1 transition-colors ${
                        isActive ? "bg-primary/8" : "hover:bg-accent/40"
                      }`}
                    >
                      <span className={`shrink-0 text-left font-mono text-xs font-semibold tabular-nums ${getBpmColorClass(t.bpm)}`}>
                        {t.bpm ?? "--"}
                      </span>
                      <span className="shrink-0 font-mono text-[10px] font-semibold text-primary">
                        {t.key || "--"}
                      </span>
                      <div className="flex min-w-0 flex-1 items-center gap-1">
                        {isThisPlaying && (
                          <div className="flex shrink-0 items-end gap-0.5 h-4">
                            <span className="w-0.5 rounded-full bg-primary eq-bar-1" style={{ minHeight: "2px" }} />
                            <span className="w-0.5 rounded-full bg-primary eq-bar-2" style={{ minHeight: "2px" }} />
                            <span className="w-0.5 rounded-full bg-primary eq-bar-3" style={{ minHeight: "2px" }} />
                          </div>
                        )}
                        <span className={`min-w-0 shrink truncate text-sm font-semibold leading-snug ${isActive ? "text-primary" : "text-foreground"}`}>
                          {t.title}
                        </span>
                        {t.artist && (
                          <span className="max-w-[50%] shrink truncate font-mono text-xs text-muted-foreground">
                            {t.artist}
                          </span>
                        )}
                      </div>
                      <div className="ml-auto flex shrink-0 items-center gap-0.5 justify-end">
                        <button
                          onClick={() => hasSong && play(t)}
                          disabled={!hasSong}
                          aria-label={isThisPlaying ? "Pause" : "Play"}
                          className={`track-list-action flex items-center justify-center rounded-full transition-all hover:scale-105 disabled:opacity-30 ${
                            isActive
                              ? "bg-primary text-primary-foreground shadow-sm shadow-primary/30"
                              : "bg-muted text-foreground hover:bg-accent"
                          }`}
                        >
                          {isThisPlaying ? (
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
            )}
          </div>
        )}

        {/* Compact drop zone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            pickFile(e.dataTransfer.files?.[0]);
          }}
          onClick={() => inputRef.current?.click()}
          className={`flex cursor-pointer items-center gap-3 rounded-xl border-2 border-dashed px-3 py-3 transition-all duration-200 ${dragOver
            ? "border-primary bg-primary/5"
            : "border-border bg-card hover:border-primary/50"
            }`}
        >
          <div
            className={`h-10 w-10 shrink-0 rounded-lg flex items-center justify-center ${dragOver ? "bg-primary/20" : "bg-muted/50"
              }`}
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              className="h-5 w-5 text-primary"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 16.5V9.75m0 0 3 3m-3-3-3 3M6.75 19.5a4.5 4.5 0 0 1-1.41-8.775 5.25 5.25 0 0 1 10.233-2.33 3 3 0 0 1 3.758 3.848A3.752 3.752 0 0 1 18 19.5H6.75Z"
              />
            </svg>
          </div>
          <div className="flex-1 min-w-0 overflow-hidden">
            {file ? (
              <span className="text-sm font-medium block truncate">{file.name}</span>
            ) : isEditing ? (
              <span className="text-sm text-muted-foreground truncate">
                Drop new audio to replace or click to browse
              </span>
            ) : (
              <span className="text-sm text-muted-foreground truncate">
                Drop audio or click to browse
              </span>
            )}
          </div>
          <input
            ref={inputRef}
            type="file"
            accept="audio/*"
            className="hidden"
            onChange={(e) => pickFile(e.target.files?.[0])}
          />
        </div>

        {/* Compact metadata form */}
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Field label="Title *">
            <input
              value={form.title}
              onChange={(e) => update("title", e.target.value)}
              placeholder="Track title"
              className={inputCls}
            />
          </Field>
          <Field label="Artist">
            <input
              value={form.artist}
              onChange={(e) => update("artist", e.target.value)}
              placeholder="Artist name"
              className={inputCls}
            />
          </Field>
          <div className="flex gap-3">
            <Field label="BPM" className="flex-1">
              <input
                type="number"
                min={1}
                max={400}
                value={form.bpm}
                onChange={(e) => update("bpm", e.target.value)}
                onWheel={(e) => e.currentTarget.blur()}
                placeholder="122"
                className={numberInputCls}
              />
            </Field>
            <Field label="Key (Camelot)" className="flex-1">
              <input
                value={form.key}
                onChange={(e) => update("key", e.target.value.toUpperCase())}
                placeholder="8B"
                className={inputCls}
              />
            </Field>
          </div>
        </div>

        {analyzing && (
          <div className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
            <span className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-primary/30 border-t-primary" />
            Analyzing BPM &amp; key…
          </div>
        )}

        {/* Progress bar */}
        {status === "uploading" && (
          <div className="mt-4">
            <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
              <div
                className={`h-full bg-linear-to-r from-primary to-primary/80 transition-all duration-300 ease-out ${uploadProgress > 0 ? "shadow-[0_0_12px_rgba(59,130,246,0.5)]" : ""
                  }`}
                style={{ width: `${uploadProgress}%` }}
              />
            </div>
            <div className="mt-1 text-xs text-muted-foreground text-right">
              {uploadProgress}%
            </div>
          </div>
        )}

        {/* Submit + cancel buttons */}
        <div className="mt-4 flex gap-3">
          <button
            onClick={handleSubmit}
            disabled={busy || (!isEditing && !file)}
            className="flex h-12 flex-1 items-center justify-center rounded-xl bg-primary text-base font-semibold text-primary-foreground transition-all duration-200 hover:scale-[1.02] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:scale-100"
          >
            {busy ? "Saving..." : isEditing ? "Save Changes" : "Upload & Save"}
          </button>
          <button
            onClick={resetForm}
            disabled={busy}
            className="flex h-12 flex-1 items-center justify-center rounded-xl border border-border text-base font-semibold text-foreground transition-all duration-200 hover:bg-accent disabled:cursor-not-allowed disabled:opacity-40"
          >
            Cancel
          </button>
        </div>
      </div>
    </main>
  );
}

const inputCls =
  "w-full rounded-lg border border-border/50 bg-muted/50 px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/60 outline-none transition-all duration-200 focus:border-primary/60 focus:bg-muted";

const numberInputCls =
  "w-full rounded-lg border border-border/50 bg-muted/50 px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/60 outline-none transition-all duration-200 focus:border-primary/60 focus:bg-muted [-moz-appearance:_textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none";

function Field({
  label,
  children,
  className,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label className={`flex flex-col gap-1.5 text-sm font-medium ${className || ""}`}>
      <span className="text-foreground/90">{label}</span>
      {children}
    </label>
  );
}