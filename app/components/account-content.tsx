"use client";

import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import ArtistView, { EditProfileForm } from "./artist-view";
import { usePlayer } from "./player-context";

type SessionUser = {
  id: string;
  email: string;
  djName: string;
  whatsapp: string;
  bio?: string;
  genre?: string;
  location?: string;
  verified?: boolean;
  role: string;
  createdAt?: string;
};

type DownloadStatus = {
  mode: "user" | "guest";
  role?: string | null;
  verified?: boolean;
  guestLimit?: number | null;
  userLimit?: number | null;
  limit: number | null;
  used: number;
  remaining: number | null;
};

type MyDownload = {
  id: string;
  trackId: string | null;
  title: string;
  artist: string;
  bpm: number | null;
  key: string | null;
  playlist: string | null;
  bulk: boolean;
  createdAt: string;
};

type MyUpload = {
  _id: string;
  title: string;
  artist?: string;
  bpm?: number;
  key?: string;
  duration?: number;
  fileName: string;
  playUrl: string | null;
  featured?: boolean;
  createdAt?: string;
};

const inputCls =
  "w-full rounded-xl border border-border/50 bg-muted/40 px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 outline-none transition-all duration-200 focus:border-primary/60 focus:bg-muted/70";

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1.5 text-[13px] font-medium text-foreground/80">
      {label}
      {children}
    </label>
  );
}

function PasswordInput({
  value,
  onChange,
  placeholder,
  onEnter,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  onEnter?: () => void;
}) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input
        type={show ? "text" : "password"}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={`${inputCls} pr-10`}
        onKeyDown={(e) => e.key === "Enter" && onEnter?.()}
      />
      <button
        type="button"
        onClick={() => setShow((v) => !v)}
        aria-label={show ? "Hide password" : "Show password"}
        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors hover:text-foreground"
      >
        {show ? (
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24" />
            <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" />
            <path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61" />
            <line x1="2" y1="2" x2="22" y2="22" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
        )}
      </button>
    </div>
  );
}

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}d ago`;
  return new Date(iso).toLocaleDateString();
}

function DownloadIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </svg>
  );
}

function MusicIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 18V5l12-2v13" />
      <circle cx="6" cy="18" r="3" />
      <circle cx="18" cy="16" r="3" />
    </svg>
  );
}

export default function AccountContent() {
  const [tab, setTab] = useState<"login" | "register">("login");
  const [section, setSection] = useState<"profile" | "uploads" | "public" | "edit">("profile");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [loginForm, setLoginForm] = useState({ email: "", password: "" });
  const [regForm, setRegForm] = useState({
    djName: "",
    email: "",
    whatsapp: "",
    password: "",
  });
  const queryClient = useQueryClient();

  const { data, isLoading, isFetching } = useQuery<{ user: SessionUser | null }>({
    queryKey: ["auth-me"],
    queryFn: async () => {
      const r = await fetch("/api/auth/me");
      if (!r.ok) throw new Error();
      return r.json();
    },
  });
  const user = data?.user ?? null;

  const { data: quota } = useQuery<DownloadStatus>({
    queryKey: ["download-status"],
    queryFn: async () => {
      const r = await fetch("/api/download-status");
      if (!r.ok) throw new Error();
      return r.json();
    },
  });

  const { data: mine } = useQuery<{ mode: string; downloads: MyDownload[] }>({
    queryKey: ["my-downloads"],
    queryFn: async () => {
      const r = await fetch("/api/downloads/mine");
      if (!r.ok) throw new Error();
      return r.json();
    },
  });

  const { current, isPlaying: playerPlaying, play, setQueue } = usePlayer();

  const { data: uploadsData, isLoading: uploadsLoading } = useQuery<{ tracks: MyUpload[] }>({
    queryKey: ["my-uploads"],
    enabled: !!user && section === "uploads",
    queryFn: async () => {
      const r = await fetch("/api/uploads/mine");
      if (!r.ok) throw new Error();
      return r.json();
    },
  });
  const uploads = uploadsData?.tracks ?? [];

  // Refresh quota + history when downloads happen or auth state changes
  useEffect(() => {
    const refresh = () => {
      queryClient.invalidateQueries({ queryKey: ["download-status"] });
      queryClient.invalidateQueries({ queryKey: ["my-downloads"] });
    };
    window.addEventListener("atbriz:downloads-changed", refresh);
    window.addEventListener("atbriz:auth-changed", refresh);
    return () => {
      window.removeEventListener("atbriz:downloads-changed", refresh);
      window.removeEventListener("atbriz:auth-changed", refresh);
    };
  }, [queryClient]);

  const submitLogin = async () => {
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(loginForm),
      });
      const body = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(body.error || "Login failed");
      await queryClient.invalidateQueries({ queryKey: ["auth-me"] });
      window.dispatchEvent(new CustomEvent("atbriz:auth-changed"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed.");
    } finally {
      setBusy(false);
    }
  };

  const submitRegister = async () => {
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          djName: regForm.djName,
          email: regForm.email,
          whatsapp: regForm.whatsapp,
          password: regForm.password,
        }),
      });
      const body = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(body.error || "Registration failed");
      await queryClient.invalidateQueries({ queryKey: ["auth-me"] });
      window.dispatchEvent(new CustomEvent("atbriz:auth-changed"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed.");
    } finally {
      setBusy(false);
    }
  };

  const refreshAccount = () => {
    void queryClient.invalidateQueries({ queryKey: ["auth-me"] });
    void queryClient.invalidateQueries({ queryKey: ["download-status"] });
    void queryClient.invalidateQueries({ queryKey: ["my-downloads"] });
  };

  const logout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    await queryClient.invalidateQueries({ queryKey: ["auth-me"] });
    window.dispatchEvent(new CustomEvent("atbriz:auth-changed"));
  };

  const quotaText = quota
    ? quota.limit == null
      ? `${quota.used} downloads · Unlimited`
      : quota.limit === 0
        ? "Download limit reached"
        : `${quota.used} of ${quota.limit} downloads used`
    : null;

  const quotaPct =
    quota && quota.limit
      ? Math.min(100, Math.round((quota.used / quota.limit) * 100))
      : null;

  const renderHeader = () => (
    <div className="mb-6 flex items-center gap-3">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/atbriz-logo.png" alt="ATBRIZ" className="h-10 w-auto" />
      <div>
        <h1 className="text-lg font-bold leading-tight">Account</h1>
        <p className="text-xs text-muted-foreground">
          {user ? "Your profile & downloads" : "Sign in to your library"}
        </p>
      </div>
      <button
        onClick={refreshAccount}
        aria-label="Refresh"
        className="ml-auto rounded-full p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      >
        <svg viewBox="0 0 24 24" className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 12a9 9 0 1 1-2.64-6.36" />
          <path d="M21 3v6h-6" />
        </svg>
      </button>
    </div>
  );

  const renderQuotaCard = () => {
    if (!quota) return null;
    return (
      <div className="rounded-2xl border border-border/60 bg-card/60 p-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <DownloadIcon />
            </div>
            <div>
              <p className="text-sm font-bold">Download quota</p>
              <p className="text-xs text-muted-foreground">{quotaText}</p>
            </div>
          </div>
          {quota.mode === "guest" ? (
            <span className="rounded-full border border-border/60 bg-muted/50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              Guest
            </span>
          ) : (
            <span
              className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${
                user?.role === "super-admin"
                  ? "bg-amber-500/15 text-amber-400"
                  : "bg-primary/10 text-primary"
              }`}
            >
              {quota.role ?? user?.role ?? "member"}
            </span>
          )}
        </div>
        {quotaPct != null && (
          <div className="mt-4">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  quotaPct >= 100 ? "bg-red-500" : quotaPct >= 80 ? "bg-amber-500" : "bg-primary"
                }`}
                style={{ width: `${quotaPct}%` }}
              />
            </div>
            <p className="mt-1.5 text-[11px] text-muted-foreground">
              {quota.remaining != null
                ? `${quota.remaining} download${quota.remaining === 1 ? "" : "s"} remaining`
                : "No limit set"}
            </p>
          </div>
        )}
        {quota.mode === "guest" && (
          <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
            {quota.limit === 0
              ? "Guests can't download — create a free account to unlock downloads."
              : "Browsing as a guest. Create an account to keep your downloads and library in sync."}
          </p>
        )}
      </div>
    );
  };

  const renderDownloads = () => {
    const downloads = mine?.downloads ?? [];
    if (downloads.length === 0) return null;
    return (
      <div className="rounded-2xl border border-border/60 bg-card/60">
        <div className="flex items-center gap-2 border-b border-border/50 px-5 py-4">
          <MusicIcon className="h-4 w-4 text-primary" />
          <h3 className="text-sm font-bold">Recent downloads</h3>
          <span className="ml-auto rounded-full bg-muted px-2 py-0.5 text-[10px] font-bold text-muted-foreground">
            {downloads.length}
          </span>
        </div>
        <ul className="divide-y divide-border/40 px-5">
          {downloads.map((d) => (
            <li key={d.id} className="flex items-center gap-3 py-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted/60 text-muted-foreground">
                <MusicIcon className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{d.title}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {d.artist || "Unknown artist"}
                  {d.playlist ? ` · ${d.playlist}` : ""}
                  {d.bulk ? " · bulk" : ""}
                </p>
              </div>
              <span
                className="shrink-0 text-[11px] font-medium text-muted-foreground"
                title={new Date(d.createdAt).toLocaleString()}
              >
                {timeAgo(d.createdAt)}
              </span>
            </li>
          ))}
        </ul>
      </div>
    );
  };

  const playUpload = (t: MyUpload) => {
    if (!t.playUrl) return;
    if (current?._id === t._id) {
      play(t);
      return;
    }
    setQueue(uploads.filter((x) => x.playUrl));
    play(t);
  };

  const fmtDur = (s?: number) => {
    if (!s || !isFinite(s)) return "";
    return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  };

  const renderUploads = () => (
    <div className="rounded-2xl border border-border/60 bg-card/60">
      <div className="flex items-center gap-2 border-b border-border/50 px-5 py-4">
        <MusicIcon className="h-4 w-4 text-primary" />
        <h3 className="text-sm font-bold">Your uploads</h3>
        <span className="ml-auto rounded-full bg-muted px-2 py-0.5 text-[10px] font-bold text-muted-foreground">
          {uploads.length}
        </span>
      </div>
      {uploadsLoading ? (
        <div className="space-y-3 p-5">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="flex items-center gap-3">
              <div className="h-9 w-9 animate-pulse rounded-lg bg-muted/60" />
              <div className="flex-1 space-y-1.5">
                <div className="h-3 w-2/5 animate-pulse rounded bg-muted/60" />
                <div className="h-2.5 w-1/4 animate-pulse rounded bg-muted/40" />
              </div>
            </div>
          ))}
        </div>
      ) : uploads.length === 0 ? (
        <div className="flex flex-col items-center gap-2 px-5 py-12 text-center">
          <MusicIcon className="h-8 w-8 text-muted-foreground/30" />
          <p className="text-sm font-semibold">No uploads yet</p>
          <p className="text-xs text-muted-foreground">
            Tracks you upload will appear here and on your public page.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-border/40 px-5">
          {uploads.map((t, i) => {
            const isCurrent = current?._id === t._id;
            const isPlaying = isCurrent && playerPlaying;
            return (
              <li key={t._id} className="flex items-center gap-3 py-3">
                <span className="w-5 shrink-0 text-center text-[11px] tabular-nums text-muted-foreground">
                  {i + 1}
                </span>
                <button
                  onClick={() => playUpload(t)}
                  disabled={!t.playUrl}
                  aria-label={isPlaying ? "Pause" : "Play"}
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-all disabled:opacity-30 ${
                    isPlaying
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-foreground hover:bg-accent"
                  }`}
                >
                  {isPlaying ? (
                    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="currentColor">
                      <rect x="6" y="4" width="4" height="16" rx="1" />
                      <rect x="14" y="4" width="4" height="16" rx="1" />
                    </svg>
                  ) : (
                    <svg viewBox="0 0 24 24" className="ml-0.5 h-3.5 w-3.5" fill="currentColor">
                      <path d="M8 5v14l11-7z" />
                    </svg>
                  )}
                </button>
                <div className="min-w-0 flex-1">
                  <p className={`truncate text-sm font-medium ${isCurrent ? "text-primary" : ""}`}>
                    {t.title}
                    {t.featured && (
                      <span className="ml-1.5 text-[10px] font-bold uppercase tracking-wider text-red-500">★ Featured</span>
                    )}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {t.artist || "Unknown artist"}
                    {t.bpm != null && ` · ${t.bpm} BPM`}
                    {t.key && ` · ${t.key}`}
                  </p>
                </div>
                <span className="shrink-0 text-[11px] text-muted-foreground">
                  {t.createdAt ? timeAgo(t.createdAt) : fmtDur(t.duration)}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );

  /* ── Logged-in profile view ── */
  if (user) {
    return (
      <main className="flex h-full w-full flex-col overflow-y-auto panel-scroll scrollbar-thin">
        <div className={`mx-auto flex w-full flex-1 flex-col px-4 py-8 ${section !== "profile" ? "max-w-3xl" : "max-w-lg"}`}>
          {renderHeader()}

          {/* Sticky section tabs — stay on top while scrolling */}
          <div className="sticky top-0 z-20 -mx-4 mb-5 flex gap-1 border-b border-border/50 bg-background/95 px-4 py-2 backdrop-blur">
            {(
              [
                { id: "profile", label: "Profile" },
                { id: "uploads", label: "Uploads" },
                { id: "public", label: "Public page" },
                { id: "edit", label: "Edit profile" },
              ] as const
            ).map((s) => (
              <button
                key={s.id}
                onClick={() => setSection(s.id)}
                className={`rounded-lg px-4 py-1.5 text-sm font-semibold transition-colors ${
                  section === s.id
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          {section === "uploads" ? (
            renderUploads()
          ) : section === "public" ? (
            <div className="-mx-4">
              <ArtistView
                id={user.id}
                onBack={() => setSection("profile")}
                onEdit={() => setSection("edit")}
              />
            </div>
          ) : section === "edit" ? (
            <EditProfileForm
              artist={{
                id: user.id,
                djName: user.djName || "Artist",
                genre: user.genre ?? "",
                location: user.location ?? "",
                bio: user.bio ?? "",
                verified: Boolean(user.verified),
              }}
              onDone={() => setSection("public")}
            />
          ) : (
          <>
          {/* Profile card */}
          <div className="rounded-2xl border border-border/60 bg-card/60 p-6">
            <div className="flex items-center gap-4">
              <div className="relative">
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/15 text-2xl font-bold text-primary ring-2 ring-primary/20">
                  {(user.djName || user.email).charAt(0).toUpperCase()}
                </div>
                {quota?.verified && (
                  <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500 text-white">
                    <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  </span>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="truncate text-xl font-bold">{user.djName || "DJ"}</h2>
                <p className="truncate text-sm text-muted-foreground">{user.email}</p>
                {quota?.verified && (
                  <p className="mt-0.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                    Verified account
                  </p>
                )}
              </div>
              <span
                className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${
                  user.role === "super-admin"
                    ? "bg-amber-500/15 text-amber-400"
                    : "bg-primary/10 text-primary"
                }`}
              >
                {user.role}
              </span>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3 border-t border-border/50 pt-5 text-sm">
              <div className="rounded-xl bg-muted/40 px-3.5 py-3">
                <p className="text-[11px] uppercase tracking-wider text-muted-foreground">WhatsApp</p>
                <p className="mt-1 truncate font-medium">{user.whatsapp || "—"}</p>
              </div>
              <div className="rounded-xl bg-muted/40 px-3.5 py-3">
                <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Member since</p>
                <p className="mt-1 font-medium">
                  {user.createdAt ? new Date(user.createdAt).toLocaleDateString() : "—"}
                </p>
              </div>
            </div>

          </div>

          <div className="mt-4 space-y-4">
            {renderQuotaCard()}
            {renderDownloads()}
          </div>

          {/* Logout — pinned to the bottom of the profile */}
          <button
            onClick={logout}
            className="mt-6 flex w-full items-center justify-center gap-2 rounded-2xl border border-red-500/30 bg-red-500/5 py-3 text-sm font-semibold text-red-400 transition-colors hover:bg-red-500/10"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <polyline points="16 17 21 12 16 7" />
              <line x1="21" y1="12" x2="9" y2="12" />
            </svg>
            Log out
          </button>
          </>
          )}
        </div>
      </main>
    );
  }

  /* ── Login / Register ── */
  return (
    <main className="flex h-full w-full flex-col overflow-y-auto panel-scroll scrollbar-thin">
      <div className="mx-auto flex w-full max-w-lg flex-1 flex-col px-4 py-8">
        {renderHeader()}

        {/* Guest banner */}
        {quota?.mode === "guest" && (
          <div className="mb-5 flex items-center gap-3 rounded-2xl border border-primary/25 bg-primary/5 px-4 py-3.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                <circle cx="12" cy="7" r="4" />
              </svg>
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold">You're browsing as a guest</p>
              <p className="text-xs text-muted-foreground">
                {quota.limit == null
                  ? "Free downloads allowed"
                  : quota.limit === 0
                    ? "Log in to download tracks"
                    : quota.used >= quota.limit
                      ? `Free downloads used up (${quota.used}/${quota.limit}) — log in to continue`
                      : `${quota.used} of ${quota.limit} free downloads used`}
              </p>
            </div>
          </div>
        )}

        {/* Segmented tabs */}
        <div className="mb-5 grid grid-cols-2 rounded-xl border border-border/60 bg-muted/40 p-1">
          {(["login", "register"] as const).map((t) => (
            <button
              key={t}
              onClick={() => {
                setTab(t);
                setError("");
              }}
              className={`rounded-lg py-2 text-sm font-semibold transition-all ${
                tab === t
                  ? "bg-primary text-primary-foreground shadow"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {t === "login" ? "Sign in" : "Join as artist"}
            </button>
          ))}
        </div>

        <div className="rounded-2xl border border-border/60 bg-card/60 p-6">
          {tab === "login" ? (
            <div className="flex flex-col gap-4">
              <Field label="Email">
                <input
                  type="email"
                  value={loginForm.email}
                  onChange={(e) => setLoginForm((p) => ({ ...p, email: e.target.value }))}
                  placeholder="you@example.com"
                  className={inputCls}
                  onKeyDown={(e) => e.key === "Enter" && submitLogin()}
                />
              </Field>
              <Field label="Password">
                <PasswordInput
                  value={loginForm.password}
                  onChange={(v) => setLoginForm((p) => ({ ...p, password: v }))}
                  placeholder="••••••••"
                  onEnter={submitLogin}
                />
              </Field>
              <button
                onClick={submitLogin}
                disabled={busy || !loginForm.email || !loginForm.password}
                className="mt-1 flex items-center justify-center gap-2 rounded-xl bg-primary py-2.5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-40"
              >
                {busy ? "Signing in…" : "Sign in"}
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <MusicIcon />
                </div>
                <div>
                  <h3 className="text-base font-bold">Create your artist profile</h3>
                  <p className="text-xs text-muted-foreground">
                    Get your own page, share your sets, and grow your audience.
                  </p>
                </div>
              </div>
              <Field label="Artist name">
                <input
                  value={regForm.djName}
                  onChange={(e) => setRegForm((p) => ({ ...p, djName: e.target.value }))}
                  placeholder="e.g. DJ Spinall, DJ Cleo"
                  className={inputCls}
                  onKeyDown={(e) => e.key === "Enter" && submitRegister()}
                />
              </Field>
              <Field label="Email">
                <input
                  type="email"
                  value={regForm.email}
                  onChange={(e) => setRegForm((p) => ({ ...p, email: e.target.value }))}
                  placeholder="you@example.com"
                  className={inputCls}
                  onKeyDown={(e) => e.key === "Enter" && submitRegister()}
                />
              </Field>
              <Field label="WhatsApp number">
                <input
                  type="tel"
                  value={regForm.whatsapp}
                  onChange={(e) => setRegForm((p) => ({ ...p, whatsapp: e.target.value }))}
                  placeholder="+233..."
                  className={inputCls}
                  onKeyDown={(e) => e.key === "Enter" && submitRegister()}
                />
              </Field>
              <Field label="Password">
                <PasswordInput
                  value={regForm.password}
                  onChange={(v) => setRegForm((p) => ({ ...p, password: v }))}
                  placeholder="Min. 6 characters"
                  onEnter={submitRegister}
                />
              </Field>
              <button
                onClick={submitRegister}
                disabled={busy || !regForm.djName || !regForm.email || !regForm.whatsapp || !regForm.password}
                className="mt-1 flex items-center justify-center gap-2 rounded-xl bg-primary py-2.5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-40"
              >
                {busy ? "Creating profile…" : "Create artist profile"}
              </button>
            </div>
          )}

          {error && (
            <p className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-center text-sm text-red-400">
              {error}
            </p>
          )}
          {isLoading && <p className="mt-4 text-center text-xs text-muted-foreground">Loading…</p>}
        </div>

        <div className="mt-4 space-y-4">
          {renderQuotaCard()}
          {renderDownloads()}
        </div>
      </div>
    </main>
  );
}
