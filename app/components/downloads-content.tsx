"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";

type Settings = {
  guestLimit: number | null;
  userLimit: number | null;
  requireVerifiedForBulk: boolean;
};

type UserRow = {
  id: string;
  email: string;
  djName: string;
  whatsapp: string;
  role: string;
  verified: boolean;
  downloads: number;
};

type GuestRow = {
  guestId: string;
  downloads: number;
  lastDownload: string;
};

const inputCls =
  "w-full rounded-lg border border-border/50 bg-muted/50 px-3 py-2 text-sm text-foreground outline-none transition-all focus:border-primary/60 focus:bg-muted";

export default function DownloadsContent() {
  const queryClient = useQueryClient();
  const [guestLimit, setGuestLimit] = useState("");
  const [userLimit, setUserLimit] = useState("");
  const [requireVerified, setRequireVerified] = useState(true);
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState("");
  const [error, setError] = useState("");
  const [verifyBusy, setVerifyBusy] = useState<string | null>(null);

  const { data: settingsData } = useQuery<{ settings: Settings }>({
    queryKey: ["download-settings"],
    queryFn: async () => {
      const r = await fetch("/api/admin/download-settings");
      if (!r.ok) throw new Error();
      return r.json();
    },
  });

  // Prefill form once settings arrive
  if (settingsData && !settingsLoaded) {
    setGuestLimit(settingsData.settings.guestLimit?.toString() ?? "");
    setUserLimit(settingsData.settings.userLimit?.toString() ?? "");
    setRequireVerified(settingsData.settings.requireVerifiedForBulk);
    setSettingsLoaded(true);
  }

  const { data: usersData, isLoading } = useQuery<{ users: UserRow[] }>({
    queryKey: ["users"],
    queryFn: async () => {
      const r = await fetch("/api/users");
      if (!r.ok) throw new Error();
      return r.json();
    },
  });
  const users = usersData?.users ?? [];

  const { data: guestsData, isLoading: guestsLoading } = useQuery<{
    guests: GuestRow[];
  }>({
    queryKey: ["download-guests"],
    queryFn: async () => {
      const r = await fetch("/api/admin/download-guests");
      if (!r.ok) throw new Error();
      return r.json();
    },
  });
  const guests = guestsData?.guests ?? [];

  const saveSettings = async () => {
    setSaving(true);
    setError("");
    setSavedMsg("");
    try {
      const r = await fetch("/api/admin/download-settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          guestLimit: guestLimit.trim() === "" ? 0 : Number(guestLimit),
          userLimit: userLimit.trim() === "" ? null : Number(userLimit),
          requireVerifiedForBulk: requireVerified,
        }),
      });
      const body = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(body.error || "Save failed");
      queryClient.setQueryData(["download-settings"], { settings: body.settings });
      setSavedMsg("Settings saved.");
      setTimeout(() => setSavedMsg(""), 2500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed.");
    } finally {
      setSaving(false);
    }
  };

  const toggleVerified = async (u: UserRow) => {
    setVerifyBusy(u.id);
    setError("");
    try {
      const r = await fetch(`/api/users/${u.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ verified: !u.verified }),
      });
      if (!r.ok) throw new Error();
      await queryClient.invalidateQueries({ queryKey: ["users"] });
    } catch {
      setError("Could not update user.");
    } finally {
      setVerifyBusy(null);
    }
  };

  return (
    <main className="flex h-full w-full flex-col overflow-y-auto panel-scroll scrollbar-thin">
      <div className="mx-auto w-full max-w-2xl flex-1 px-4 py-6">
        <h2 className="text-lg font-semibold">Downloads</h2>
        <p className="mb-5 text-sm text-muted-foreground">
          Control who can download tracks and how many.
        </p>

        {/* ── Settings ── */}
        <div className="rounded-2xl border border-border/60 bg-card/60 p-5">
          <h3 className="mb-4 text-xs font-bold uppercase tracking-widest text-muted-foreground">
            Download rules
          </h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="flex flex-col gap-1.5 text-sm font-medium">
              <span className="text-foreground/90">Guest limit (not logged in)</span>
              <input
                type="number"
                min={0}
                value={guestLimit}
                onChange={(e) => setGuestLimit(e.target.value.replace(/\D/g, ""))}
                placeholder="5"
                className={inputCls}
              />
              <span className="text-[10px] text-muted-foreground">0 = guests cannot download</span>
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-medium">
              <span className="text-foreground/90">User limit (logged in)</span>
              <input
                type="number"
                min={0}
                value={userLimit}
                onChange={(e) => setUserLimit(e.target.value.replace(/\D/g, ""))}
                placeholder="Unlimited"
                className={inputCls}
              />
              <span className="text-[10px] text-muted-foreground">Empty = unlimited</span>
            </label>
          </div>

          <label className="mt-4 flex cursor-pointer items-center justify-between rounded-xl border border-border/50 bg-muted/30 px-4 py-3">
            <div>
              <p className="text-sm font-medium">Verified accounts for Download all</p>
              <p className="text-xs text-muted-foreground">
                Only verified users can bulk-download a whole playlist
              </p>
            </div>
            <button
              type="button"
              onClick={() => setRequireVerified((v) => !v)}
              className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${requireVerified ? "bg-primary" : "bg-muted"}`}
              aria-pressed={requireVerified}
            >
              <span
                className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${requireVerified ? "left-[22px]" : "left-0.5"}`}
              />
            </button>
          </label>

          <div className="mt-4 flex items-center gap-3">
            <button
              onClick={saveSettings}
              disabled={saving}
              className="rounded-xl bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-40"
            >
              {saving ? "Saving…" : "Save rules"}
            </button>
            {savedMsg && <span className="text-sm text-primary">{savedMsg}</span>}
            {error && <span className="text-sm text-red-400">{error}</span>}
          </div>
        </div>

        {/* ── Users ── */}
        <div className="mt-6">
          <h3 className="mb-3 text-xs font-bold uppercase tracking-widest text-muted-foreground">
            User verification &amp; usage
          </h3>
          {isLoading && <p className="text-sm text-muted-foreground">Loading users…</p>}
          <ul className="space-y-2">
            {users.map((u) => (
              <li
                key={u.id}
                className="flex items-center gap-3 rounded-xl border border-border/50 bg-muted/30 px-3.5 py-2.5"
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary">
                  {(u.djName || u.email).charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{u.djName || "—"}</p>
                  <p className="truncate text-xs text-muted-foreground">{u.email}</p>
                </div>
                <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
                  {u.downloads} downloads
                </span>
                <button
                  onClick={() => toggleVerified(u)}
                  disabled={verifyBusy === u.id}
                  className={`shrink-0 rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-wider transition-colors disabled:opacity-40 ${
                    u.verified
                      ? "bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25"
                      : "bg-muted text-muted-foreground hover:bg-accent hover:text-foreground"
                  }`}
                  title={u.verified ? "Verified — click to revoke" : "Not verified — click to verify"}
                >
                  {u.verified ? "Verified" : "Verify"}
                </button>
              </li>
            ))}
          </ul>
        </div>

        {/* ── Guests ── */}
        <div className="mt-6">
          <h3 className="mb-3 text-xs font-bold uppercase tracking-widest text-muted-foreground">
            Guest downloads
          </h3>
          {guestsLoading && (
            <p className="text-sm text-muted-foreground">Loading guests…</p>
          )}
          {!guestsLoading && guests.length === 0 && (
            <p className="text-sm text-muted-foreground">No guest downloads yet.</p>
          )}
          <ul className="space-y-2">
            {guests.map((g) => (
              <li
                key={g.guestId}
                className="flex items-center gap-3 rounded-xl border border-border/50 bg-muted/30 px-3.5 py-2.5"
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-muted text-sm">
                  <svg viewBox="0 0 24 24" className="h-4 w-4 text-muted-foreground" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                    <circle cx="12" cy="7" r="4" />
                  </svg>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-mono text-xs font-semibold">
                    {g.guestId.slice(0, 8)}…{g.guestId.slice(-4)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Last download:{" "}
                    {new Date(g.lastDownload).toLocaleString()}
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
                  {g.downloads} downloads
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </main>
  );
}
