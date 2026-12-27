"use client";

import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import ArtistContent, {
  type ArtistProfile,
  type ArtistTrack,
} from "./artist-content";

const inputCls =
  "w-full rounded-xl border border-border/50 bg-muted/40 px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 outline-none transition-all duration-200 focus:border-primary/60 focus:bg-muted/70";

export function EditProfileForm({
  artist,
  onDone,
}: {
  artist: ArtistProfile;
  onDone: () => void;
}) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    djName: artist.djName,
    genre: artist.genre ?? "",
    location: artist.location ?? "",
    bio: artist.bio ?? "",
  });
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  const save = async () => {
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api/auth/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const body = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(body.error || "Save failed");
      setSaved(true);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["artist", artist.id] }),
        queryClient.invalidateQueries({ queryKey: ["artists"] }),
        queryClient.invalidateQueries({ queryKey: ["auth-me"] }),
        queryClient.invalidateQueries({ queryKey: ["tracks"] }),
        queryClient.invalidateQueries({ queryKey: ["playlist"] }),
      ]);
      window.dispatchEvent(new CustomEvent("atbriz:auth-changed"));
      setTimeout(onDone, 600);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed.");
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (saved) {
      const t = setTimeout(() => setSaved(false), 2500);
      return () => clearTimeout(t);
    }
  }, [saved]);

  return (
    <div className="mx-auto w-full max-w-2xl px-4 pb-24 pt-8">
      <div className="rounded-2xl border border-border/60 bg-card/60 p-6">
        <div className="mb-5 flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 20h9" />
              <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
            </svg>
          </div>
          <div>
            <h2 className="text-base font-bold">Edit your public profile</h2>
            <p className="text-xs text-muted-foreground">
              This is what fans see on your artist page.
            </p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="flex flex-col gap-1.5 text-[13px] font-medium text-foreground/80 sm:col-span-2">
            Artist name
            <input
              value={form.djName}
              onChange={(e) => setForm((p) => ({ ...p, djName: e.target.value }))}
              placeholder="Your artist name"
              className={inputCls}
            />
          </label>
          <label className="flex flex-col gap-1.5 text-[13px] font-medium text-foreground/80">
            Genre
            <input
              value={form.genre}
              onChange={(e) => setForm((p) => ({ ...p, genre: e.target.value }))}
              placeholder="e.g. Amapiano, Afro House"
              className={inputCls}
            />
          </label>
          <label className="flex flex-col gap-1.5 text-[13px] font-medium text-foreground/80">
            Location
            <input
              value={form.location}
              onChange={(e) => setForm((p) => ({ ...p, location: e.target.value }))}
              placeholder="e.g. Kampala, Uganda"
              className={inputCls}
            />
          </label>
          <label className="flex flex-col gap-1.5 text-[13px] font-medium text-foreground/80 sm:col-span-2">
            Bio
            <textarea
              value={form.bio}
              onChange={(e) => setForm((p) => ({ ...p, bio: e.target.value }))}
              placeholder="Tell fans about your sound, sets and story…"
              rows={4}
              className={`${inputCls} resize-none`}
            />
          </label>
        </div>

        <div className="mt-5 flex items-center gap-3">
          <button
            onClick={save}
            disabled={busy || !form.djName.trim()}
            className="rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-40"
          >
            {busy ? "Saving…" : "Save profile"}
          </button>
          <button
            onClick={onDone}
            className="rounded-xl border border-border/60 px-5 py-2.5 text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground"
          >
            Cancel
          </button>
          {saved && (
            <span className="text-xs font-semibold text-emerald-400">Profile saved</span>
          )}
        </div>
        {error && <p className="mt-3 text-sm text-red-400">{error}</p>}
      </div>
    </div>
  );
}

export default function ArtistView({
  id,
  onBack,
  onEdit,
}: {
  id: string;
  onBack: () => void;
  onEdit?: () => void;
}) {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);

  const { data, isLoading, isError } = useQuery<{
    artist: ArtistProfile;
    tracks: ArtistTrack[];
  }>({
    queryKey: ["artist", id],
    queryFn: async () => {
      const r = await fetch(`/api/artists/${id}`);
      if (!r.ok) throw new Error();
      return r.json();
    },
  });

  const { data: me } = useQuery<{ user: { id: string } | null }>({
    queryKey: ["auth-me"],
    queryFn: async () => {
      const r = await fetch("/api/auth/me");
      if (!r.ok) throw new Error();
      return r.json();
    },
  });

  const isOwner = !!me?.user && me.user.id === id;

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
        <p className="text-sm font-semibold">Artist not found</p>
        <button
          onClick={onBack}
          className="text-xs font-semibold text-primary hover:underline"
        >
          ← Back to Discover
        </button>
      </div>
    );
  }

  if (editing && isOwner) {
    return <EditProfileForm artist={data.artist} onDone={() => setEditing(false)} />;
  }

  return (
    <div>
      {isOwner && (
        <div className="sticky top-0 z-10 flex justify-end px-4 pt-3">
          <button
            onClick={() => (onEdit ? onEdit() : setEditing(true))}
            className="flex items-center gap-1.5 rounded-full border border-border/60 bg-card/90 px-3.5 py-1.5 text-xs font-bold text-foreground shadow-lg backdrop-blur transition-colors hover:border-primary/60 hover:text-primary"
          >
            <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 20h9" />
              <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
            </svg>
            Edit profile
          </button>
        </div>
      )}
      <ArtistContent
        artist={data.artist}
        tracks={data.tracks}
        onBack={onBack}
      />
    </div>
  );
}
