"use client";

import { useEffect, useRef, useState } from "react";

type Status = "idle" | "uploading" | "saving" | "done" | "error";

export type UploadPrefill = {
  trackId?: string;
  title?: string;
  artist?: string;
  bpm?: number;
  key?: string;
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

const emptyForm = {
  title: "",
  artist: "",
  bpm: "",
  key: "",
};

export default function UploadContent({
  prefill,
  onPrefillDone,
}: {
  prefill?: UploadPrefill | null;
  onPrefillDone?: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [attachTrackId, setAttachTrackId] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>("idle");
  const [message, setMessage] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!prefill) return;
    setAttachTrackId(prefill.trackId ?? null);
    setForm({
      title: prefill.title ?? "",
      artist: prefill.artist ?? "",
      bpm: prefill.bpm != null ? String(prefill.bpm) : "",
      key: prefill.key ?? "",
    });
    onPrefillDone?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefill]);

  const pickFile = (f: File | undefined | null) => {
    if (!f) return;
    setFile(f);
    setStatus("idle");
    setMessage("");
    if (!form.title) {
      setForm((prev) => ({
        ...prev,
        title: titleCase(f.name.replace(/\.[^.]+$/, "")),
      }));
    }
  };

  const update = (field: keyof typeof emptyForm, value: string) =>
    setForm((prev) => ({ ...prev, [field]: value }));

  const handleSubmit = async () => {
    if (!file) {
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
      // 1. Get a SAS upload URL from our API
      setStatus("uploading");
      setMessage("Preparing upload...");
      const sasRes = await fetch("/api/upload-sas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileName: file.name,
          bpm: form.bpm ? Number(form.bpm) : undefined,
          key: form.key,
          title: form.title,
          artist: form.artist,
        }),
      });
      if (!sasRes.ok) throw new Error("Failed to get upload URL");
      const { uploadUrl, blobName, displayName } = await sasRes.json();

      // 2. Upload the file directly from the browser to Azure Blob
      setMessage("Uploading to Azure...");
      const putRes = await fetch(uploadUrl, {
        method: "PUT",
        headers: { "x-ms-blob-type": "BlockBlob" },
        body: file,
      });
      if (!putRes.ok) throw new Error("Azure upload failed");

      // 3. Save the metadata to MongoDB
      setStatus("saving");
      setMessage("Saving track info...");
      const duration = await getDuration(file);
      const payload = {
        fileName: displayName || file.name,
        mimeType: file.type,
        fileSize: file.size,
        duration: duration || undefined,
        blobName,
        blobUrl: uploadUrl.split("?")[0],
      };

      // 4. Attach to an existing record, or create a new one
      const trackRes = attachTrackId
        ? await fetch(`/api/tracks/${attachTrackId}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              title: form.title,
              artist: form.artist,
              bpm: form.bpm ? Number(form.bpm) : undefined,
              key: form.key,
              ...payload,
            }),
          })
        : await fetch("/api/tracks", {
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

      setStatus("done");
      setMessage(
        attachTrackId
          ? `Audio attached to "${form.title}".`
          : `"${form.title}" saved to your library.`
      );
      setFile(null);
      setForm(emptyForm);
      setAttachTrackId(null);
      if (inputRef.current) inputRef.current.value = "";
    } catch (err) {
      setStatus("error");
      setMessage(err instanceof Error ? err.message : "Something went wrong");
    }
  };

  const busy = status === "uploading" || status === "saving";

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-6 py-16">
      <div className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight">Upload Music</h1>
        <p className="mt-2 text-muted-foreground">
          Drop a track, add the title, artist, BPM and key — it&apos;ll be stored
          in Azure with its details in your library.
        </p>
      </div>

      {/* Drop zone */}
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
        className={`mt-4 flex cursor-pointer flex-col items-center justify-center gap-4 rounded-2xl border-2 border-dashed px-6 py-16 text-center transition-all duration-200 ${
          dragOver
            ? "border-primary bg-primary/5"
            : "border-border bg-card hover:border-primary/50"
        }`}
      >
        <div className={`h-16 w-16 rounded-full flex items-center justify-center ${
          dragOver ? "bg-primary/20" : "bg-muted/50"
        }`}>
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            className="h-8 w-8 text-primary"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 16.5V9.75m0 0 3 3m-3-3-3 3M6.75 19.5a4.5 4.5 0 0 1-1.41-8.775 5.25 5.25 0 0 1 10.233-2.33 3 3 0 0 1 3.758 3.848A3.752 3.752 0 0 1 18 19.5H6.75Z"
            />
          </svg>
        </div>
        {file ? (
          <>
            <span className="font-medium text-lg">{file.name}</span>
            <span className="text-sm text-muted-foreground">
              {(file.size / 1024 / 1024).toFixed(1)} MB — click to change
            </span>
          </>
        ) : (
          <>
            <span className="font-medium text-lg">Drag & drop audio here</span>
            <span className="text-sm text-muted-foreground">
              or click to browse — MP3, WAV, FLAC
            </span>
          </>
        )}
        <input
          ref={inputRef}
          type="file"
          accept="audio/*"
          className="hidden"
          onChange={(e) => pickFile(e.target.files?.[0])}
        />
      </div>

      {/* Metadata form */}
      <div className="mt-8 grid gap-4 sm:grid-cols-2">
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
        <Field label="BPM">
          <input
            type="number"
            min={1}
            max={400}
            value={form.bpm}
            onChange={(e) => update("bpm", e.target.value)}
            placeholder="e.g. 122"
            className={inputCls}
          />
        </Field>
        <Field label="Key">
          <input
            value={form.key}
            onChange={(e) => update("key", e.target.value.toUpperCase())}
            placeholder="e.g. Am, C, F#"
            className={inputCls}
          />
        </Field>
      </div>

      {/* Status + submit */}
      {message && (
        <div className={`mt-6 rounded-xl px-4 py-3 text-sm ${
          status === "error" ? "bg-red-500/10 text-red-400" : "bg-primary/10 text-primary"
        }`}>
          {message}
        </div>
      )}
      {status === "done" && (
        <button
          onClick={() => {
            setStatus("idle");
            setMessage("");
            setFile(null);
            setForm(emptyForm);
            setAttachTrackId(null);
            if (inputRef.current) inputRef.current.value = "";
          }}
          className="mt-6 flex h-12 w-full items-center justify-center rounded-xl border border-border font-medium text-foreground transition-all duration-200 hover:bg-accent hover:scale-[1.02] sm:w-64"
        >
          Upload Another Track
        </button>
      )}
      <button
        onClick={handleSubmit}
        disabled={busy || !file}
        className="mt-4 flex h-12 w-full items-center justify-center rounded-xl bg-gradient-to-r from-primary to-primary/80 font-medium text-primary-foreground transition-all duration-200 hover:scale-[1.02] hover:shadow-lg hover:shadow-primary/25 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:scale-100 sm:w-64"
      >
        {busy ? (status === "uploading" ? "Uploading..." : "Saving...") : "Upload & Save"}
      </button>
    </main>
  );
}

const inputCls =
  "w-full rounded-xl border border-border/50 bg-muted/50 px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/60 outline-none transition-all duration-200 focus:border-primary/60 focus:bg-muted";

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="flex flex-col gap-2 text-sm font-medium">
      <span className="text-foreground/90">{label}</span>
      {children}
    </label>
  );
}
