"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import HomeContent from "./home-content";
import UploadContent from "./upload-content";
import LibraryContent from "./library-content";
import PlaylistsContent from "./playlists-content";
import HeaderPlayer from "./header-player";
import { PlayerProvider } from "./player-context";
import QueryProvider from "./query-provider";
import type { UploadPrefill } from "./upload-content";

const tabs = [
  { id: "home", label: "Home" },
  { id: "library", label: "Library" },
  { id: "playlists", label: "Playlists" },
  { id: "upload", label: "Upload" },
] as const;

type TabId = (typeof tabs)[number]["id"];

export default function SiteShell() {
  const [active, setActive] = useState<TabId>("home");
  const [prefill, setPrefill] = useState<UploadPrefill | null>(null);

  useEffect(() => {
    const saved = localStorage.getItem("atbriz:tab") as TabId | null;
    if (saved && tabs.some((t) => t.id === saved)) setActive(saved);
  }, []);

  const switchTab = (id: TabId) => {
    setActive(id);
    localStorage.setItem("atbriz:tab", id);
  };

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<UploadPrefill>).detail;
      setPrefill(detail);
      switchTab("upload");
    };
    window.addEventListener("atbriz:attach-track", handler);
    return () => window.removeEventListener("atbriz:attach-track", handler);
  }, []);

  return (
    <PlayerProvider>
      <QueryProvider>
      <div className="flex flex-1 flex-col bg-background text-foreground">
      <header className="border-b border-border">
        <div className="flex items-center gap-3 px-6 py-4 sm:px-10">
          <Image
            src="/atbriz-logo.png"
            alt="Atbriz DJ logo"
            width={44}
            height={44}
            className="rounded-full"
            priority
          />
          <div className="flex flex-col leading-tight">
            <span className="text-xl font-bold tracking-tight">
              ATBRIZ AJ
            </span>
            <span className="text-xs font-medium uppercase tracking-[0.25em] text-primary">
              FOMO Vibes
            </span>
          </div>
          <HeaderPlayer />
        </div>
        <nav className="flex items-center gap-1 px-6 sm:px-10">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => switchTab(tab.id)}
              className={`border-b-2 px-4 py-3 text-sm font-medium transition-colors ${
                active === tab.id
                  ? "border-primary text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </nav>
      </header>

      {active === "home" && <HomeContent />}
      {active === "library" && <LibraryContent />}
      {active === "playlists" && <PlaylistsContent />}
      {active === "upload" && (
        <UploadContent prefill={prefill} onPrefillDone={() => setPrefill(null)} />
      )}

      <footer className="border-t border-border px-6 py-8 text-center text-sm text-muted-foreground sm:px-10">
        &copy; 2026 Atbriz AJ — Atbriz FOMO Vibes
      </footer>
      </div>
      </QueryProvider>
    </PlayerProvider>
  );
}
