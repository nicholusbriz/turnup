"use client";

import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";

type SessionUser = {
  id: string;
  email: string;
  djName: string;
  whatsapp: string;
  role: string;
  createdAt?: string;
};

type DownloadStatus = {
  mode: "user" | "guest";
  limit: number | null;
  used: number;
  remaining: number | null;
};

const inputCls =
  "w-full rounded-lg border border-border/50 bg-muted/50 px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/60 outline-none transition-all duration-200 focus:border-primary/60 focus:bg-muted";

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1.5 text-sm font-medium">
      <span className="text-foreground/90">{label}</span>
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
        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors hover:text-foreground"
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

export default function AccountContent() {
  const [tab, setTab] = useState<"login" | "register">("login");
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

  // Refresh quota when downloads happen or auth state changes
  useEffect(() => {
    const refresh = () =>
      queryClient.invalidateQueries({ queryKey: ["download-status"] });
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
  };

  const logout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    await queryClient.invalidateQueries({ queryKey: ["auth-me"] });
    window.dispatchEvent(new CustomEvent("atbriz:auth-changed"));
  };

  /* ── Logged-in profile view ── */
  if (user) {
    return (
      <main className="flex h-full w-full flex-col overflow-y-auto panel-scroll scrollbar-thin">
        <div className="relative mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-8">
          <button
            onClick={refreshAccount}
            aria-label="Refresh"
            className="absolute right-4 top-4 rounded-full p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <svg viewBox="0 0 24 24" className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 12a9 9 0 1 1-2.64-6.36" />
              <path d="M21 3v6h-6" />
            </svg>
          </button>

          {/* Download usage banner */}
          {quota && (
            <div className="mb-4 flex items-center justify-between rounded-xl border border-primary/30 bg-primary/10 px-4 py-3">
              <div className="flex items-center gap-2.5">
                <svg viewBox="0 0 24 24" className="h-4 w-4 text-primary" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="7 10 12 15 17 10" />
                  <line x1="12" y1="15" x2="12" y2="3" />
                </svg>
                <div>
                  <p className="text-sm font-semibold">Downloads</p>
                  <p className="text-xs text-muted-foreground">
                    {quota.limit == null
                      ? `${quota.used} used · Unlimited`
                      : quota.limit === 0
                        ? "Download limit reached"
                        : `${quota.used} of ${quota.limit} used`}
                  </p>
                </div>
              </div>
              <span className="rounded-full bg-primary/15 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-primary">
                {user.role}
              </span>
            </div>
          )}

          <div className="rounded-2xl border border-border/60 bg-card/60 p-6">
            <div className="flex items-center gap-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xl font-bold text-primary">
                {(user.djName || user.email).charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="truncate text-lg font-bold">{user.djName || "DJ"}</h2>
                <p className="truncate text-sm text-muted-foreground">{user.email}</p>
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

            <div className="mt-5 space-y-2 border-t border-border/50 pt-4 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">WhatsApp</span>
                <span className="font-medium">{user.whatsapp || "—"}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Member since</span>
                <span className="font-medium">
                  {user.createdAt
                    ? new Date(user.createdAt).toLocaleDateString()
                    : "—"}
                </span>
              </div>
            </div>

            <button
              onClick={logout}
              className="mt-6 w-full rounded-xl border border-red-500/40 py-2.5 text-sm font-semibold text-red-400 transition-colors hover:bg-red-500/10"
            >
              Log out
            </button>
          </div>
        </div>
      </main>
    );
  }

  /* ── Login / Register ── */
  return (
    <main className="flex h-full w-full flex-col overflow-y-auto panel-scroll scrollbar-thin">
      <div className="relative mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-8">
        <button
          onClick={refreshAccount}
          aria-label="Refresh"
          className="absolute right-4 top-4 rounded-full p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <svg viewBox="0 0 24 24" className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 12a9 9 0 1 1-2.64-6.36" />
            <path d="M21 3v6h-6" />
          </svg>
        </button>

        {/* Guest mode banner */}
        {quota?.mode === "guest" && (
          <div className="mb-4 flex items-center justify-between rounded-xl border border-primary/30 bg-primary/10 px-4 py-3">
            <div className="flex items-center gap-2.5">
              <svg viewBox="0 0 24 24" className="h-4 w-4 text-primary" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                <circle cx="12" cy="7" r="4" />
              </svg>
              <div>
                <p className="text-sm font-semibold">Guest mode</p>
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
            <span className="rounded-full bg-primary/15 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-primary">
              Guest
            </span>
          </div>
        )}

        {/* Tabs */}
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
              {t === "login" ? "Login" : "Register"}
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
                className="mt-1 rounded-xl bg-primary py-2.5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-40"
              >
                {busy ? "Signing in…" : "Login"}
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              <Field label="DJ Name">
                <input
                  value={regForm.djName}
                  onChange={(e) => setRegForm((p) => ({ ...p, djName: e.target.value }))}
                  placeholder="Your DJ name"
                  className={inputCls}
                />
              </Field>
              <Field label="Email">
                <input
                  type="email"
                  value={regForm.email}
                  onChange={(e) => setRegForm((p) => ({ ...p, email: e.target.value }))}
                  placeholder="you@example.com"
                  className={inputCls}
                />
              </Field>
              <Field label="WhatsApp Number">
                <input
                  type="tel"
                  value={regForm.whatsapp}
                  onChange={(e) => setRegForm((p) => ({ ...p, whatsapp: e.target.value }))}
                  placeholder="+233..."
                  className={inputCls}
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
                className="mt-1 rounded-xl bg-primary py-2.5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-40"
              >
                {busy ? "Creating account…" : "Create Account"}
              </button>
            </div>
          )}

          {error && <p className="mt-3 text-center text-sm text-red-400">{error}</p>}
          {isLoading && <p className="mt-3 text-center text-xs text-muted-foreground">Loading…</p>}
        </div>
      </div>
    </main>
  );
}
