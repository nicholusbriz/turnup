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

    const tabHandler = (e: Event) => {
      const detail = (e as CustomEvent<TabId>).detail;
      if (tabs.some((t) => t.id === detail)) {
        switchTab(detail);
      }
    };
    window.addEventListener("atbriz:switch-tab", tabHandler);

    return () => {
      window.removeEventListener("atbriz:attach-track", handler);
      window.removeEventListener("atbriz:switch-tab", tabHandler);
    };
  }, []);

  return (
    <PlayerProvider>
      <QueryProvider>
      <div className="flex flex-1 flex-col bg-background text-foreground">
      <header className="sticky top-0 z-50 border-b border-border/50 bg-background/80 backdrop-blur-xl">
        <div className="flex items-center gap-4 px-6 py-5 sm:px-10">
          <div className="relative group">
            <div className="absolute -inset-1 rounded-full bg-gradient-to-r from-primary/50 to-primary/20 blur-sm opacity-0 group-hover:opacity-100 transition-opacity duration-500"></div>
            <Image
              src="/atbriz-logo.png"
              alt="Atbriz DJ logo"
              width={52}
              height={52}
              className="relative rounded-full ring-2 ring-border/50"
              priority
            />
          </div>
          <div className="flex flex-col leading-tight">
            <span className="text-2xl font-bold tracking-tight">
              ATBRIZ
              <span className="bg-gradient-to-r from-primary to-primary/80 bg-clip-text text-transparent text-sm align-bottom ml-1">
                DJ
              </span>
            </span>
          </div>
          <div className="flex-1"></div>
          <HeaderPlayer />
        </div>
        <nav className="flex items-center gap-1 px-6 sm:px-10">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => switchTab(tab.id)}
              className={`relative px-5 py-3 text-sm font-medium transition-all duration-200 ${
                active === tab.id
                  ? "text-foreground"
                  : "text-muted-foreground hover:text-foreground/80"
              }`}
            >
              {active === tab.id && (
                <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-gradient-to-r from-primary via-primary/80 to-primary rounded-full"></span>
              )}
              {tab.label}
            </button>
          ))}
        </nav>
      </header>

      <div className="flex-1 relative">
        <div style={{ display: active === "home" ? "block" : "none" }}>
          <HomeContent />
        </div>
        <div style={{ display: active === "library" ? "block" : "none" }}>
          <LibraryContent />
        </div>
        <div style={{ display: active === "playlists" ? "block" : "none" }}>
          <PlaylistsContent />
        </div>
        <div style={{ display: active === "upload" ? "block" : "none" }}>
          <UploadContent prefill={prefill} onPrefillDone={() => setPrefill(null)} />
        </div>
      </div>

      <footer className="border-t border-border/50 px-6 py-8 text-center text-sm text-muted-foreground sm:px-10">
        <p>&copy; 2026 Atbriz AJ — Atbriz DJ</p>
      </footer>
      </div>
      </QueryProvider>
    </PlayerProvider>
  );
}
