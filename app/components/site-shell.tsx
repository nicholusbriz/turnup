"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import HomeContent from "./home-content";
import UploadContent from "./upload-content";
import LibraryContent from "./library-content";
import PlaylistsContent from "./playlists-content";
import AccountContent from "./account-content";
import UsersContent from "./users-content";
import DownloadsContent from "./downloads-content";
import NotesContent from "./notes-content";
import ArtistView from "./artist-view";
import PlayerBar from "./player-bar";
import QueryProvider from "./query-provider";
import type { UploadPrefill } from "./upload-content";

const tabs = [
  {
    id: "playlists",
    label: "Playlists",
    icon: (
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <line x1="8" y1="6" x2="21" y2="6" />
        <line x1="8" y1="12" x2="21" y2="12" />
        <line x1="8" y1="18" x2="21" y2="18" />
        <line x1="3" y1="6" x2="3.01" y2="6" />
        <line x1="3" y1="12" x2="3.01" y2="12" />
        <line x1="3" y1="18" x2="3.01" y2="18" />
      </svg>
    ),
  },
  {
    id: "home",
    label: "Discover",
    icon: (
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
        <polyline points="9 22 9 12 15 12 15 22" />
      </svg>
    ),
  },
  {
    id: "library",
    label: "Library",
    icon: (
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M9 18V5l12-2v13" />
        <circle cx="6" cy="18" r="3" />
        <circle cx="18" cy="16" r="3" />
      </svg>
    ),
  },
  {
    id: "upload",
    label: "Upload",
    icon: (
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
        <polyline points="17 8 12 3 7 8" />
        <line x1="12" y1="3" x2="12" y2="15" />
      </svg>
    ),
  },
  {
    id: "notes",
    label: "Notes",
    icon: (
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
        <polyline points="14 2 14 8 20 8" />
        <line x1="16" y1="13" x2="8" y2="13" />
        <line x1="16" y1="17" x2="8" y2="17" />
        <polyline points="10 9 9 9 8 9" />
      </svg>
    ),
  },
  {
    id: "account",
    label: "Account",
    icon: (
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
        <circle cx="12" cy="7" r="4" />
      </svg>
    ),
  },
] as const;

const usersTab = {
  id: "users",
  label: "Users",
  icon: (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  ),
} as const;

const downloadsTab = {
  id: "downloads",
  label: "Downloads",
  icon: (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </svg>
  ),
} as const;

type TabId = (typeof tabs)[number]["id"] | "users" | "downloads";
type SearchTabId = Extract<TabId, "home" | "library" | "playlists">;
type Theme = "dark" | "light";

const applyTheme = (theme: Theme) => {
  document.documentElement.dataset.theme = theme;
  document.documentElement.classList.toggle("dark", theme === "dark");
};

export default function SiteShell() {
  const [active, setActive] = useState<TabId>("playlists");
  const [prefill, setPrefill] = useState<UploadPrefill | null>(null);
  const [prefillVersion, setPrefillVersion] = useState(0);
  const [navOpen, setNavOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [playlistSearchName, setPlaylistSearchName] = useState<string | null>(null);
  const [searchResult, setSearchResult] = useState<{
    tab: SearchTabId;
    query: string;
    count: number;
  } | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [showNewYear, setShowNewYear] = useState(false);
  const [nyMsgIndex, setNyMsgIndex] = useState(0);

  // Bottom nav bar stays clean — extra links live in the hamburger menu only.
  const bottomTabs = tabs;
  const accountTab = tabs.find((t) => t.id === "account")!;
  // Everyone gets Account; admin-only links appear for super-admins.
  const menuTabs = isAdmin
    ? [accountTab, usersTab, downloadsTab]
    : [accountTab];

  const searchPlaceholder =
    active === "home"
      ? "Search Discover…"
      : active === "library"
        ? "Search your library…"
        : active === "playlists"
          ? playlistSearchName
            ? `Search in ${playlistSearchName}…`
            : "Search your playlists…"
          : active === "upload"
            ? "Search your library before uploading…"
            : "";
  const updateSearchCount = useCallback(
    (tab: SearchTabId, count: number | null) => {
      if (active !== tab) return;
      if (!searchQuery.trim() || count === null) {
        setSearchResult(null);
        return;
      }
      setSearchResult({ tab, query: searchQuery.trim(), count });
    },
    [active, searchQuery]
  );
  const reportDiscoverCount = useCallback(
    (count: number | null) => updateSearchCount("home", count),
    [updateSearchCount]
  );
  const reportLibraryCount = useCallback(
    (count: number | null) => updateSearchCount("library", count),
    [updateSearchCount]
  );
  const reportPlaylistCount = useCallback(
    (count: number | null) => updateSearchCount("playlists", count),
    [updateSearchCount]
  );
  const visibleSearchCount =
    searchResult?.tab === active && searchResult.query === searchQuery.trim()
      ? searchResult.count
      : null;

  const NY_MESSAGES = [
    "From all of us at Atbriz — here's to a year full of great music and good vibes. Enjoy every moment. 🎉",
    "New year, new sound. Let the music take you somewhere new. 🎶",
    "2027 is loading — turn it up and ride the wave. 🔊",
    "Wishing you a year filled with bass, melody, and moments you'll never forget.",
    "Cheers to 2027 — may your playlist never end and your vibe stay high. 🥂",
  ];

  const showSearch =
    active !== "account" && active !== "users" && active !== "downloads" && active !== "notes";

  const renderSearchField = (inputId: string) => (
    <div className="mx-auto flex w-full max-w-xl min-w-0 items-center gap-2 rounded-full border border-primary/30 bg-primary/5 px-3 py-1.5 transition-colors focus-within:border-primary/70 focus-within:bg-primary/10 sm:px-4">
      <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-primary" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="11" cy="11" r="8" />
        <path d="m21 21-4.3-4.3" />
      </svg>
      <input
        type="text"
        name={inputId}
        id={inputId}
        autoComplete="one-time-code"
        data-lpignore="true"
        data-1p-ignore="true"
        data-form-type="other"
        aria-label={searchPlaceholder}
        value={searchQuery}
        onChange={(e) => setSearchQuery(e.target.value)}
        placeholder={searchPlaceholder}
        className="min-w-0 flex-1 bg-transparent text-sm outline-none focus-visible:outline-none placeholder:text-muted-foreground/50"
      />
      {searchQuery && (
        <button
          onClick={() => setSearchQuery("")}
          aria-label="Clear search"
          className="shrink-0 text-muted-foreground transition-colors hover:text-foreground"
        >
          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
        </button>
      )}
      {visibleSearchCount !== null && (
        <span
          aria-live="polite"
          className="shrink-0 whitespace-nowrap text-[10px] font-medium text-muted-foreground"
        >
          {visibleSearchCount} {visibleSearchCount === 1 ? "track" : "tracks"}
        </span>
      )}
    </div>
  );

  useEffect(() => {
    const savedTheme = window.localStorage.getItem("atbriz:theme");
    applyTheme(savedTheme === "light" ? "light" : "dark");
    setShowNewYear(window.localStorage.getItem("atbriz:hide-newyear") !== "1");
  }, []);

  useEffect(() => {
    if (!showNewYear) return;
    const id = setInterval(() => setNyMsgIndex((i) => i + 1), 4000);
    return () => clearInterval(id);
  }, [showNewYear]);

  // Refresh admin status on mount and whenever the tab changes
  // (login/logout happen on the Account tab).
  useEffect(() => {
    const check = async () => {
      try {
        const r = await fetch("/api/auth/me");
        const body = await r.json().catch(() => ({}));
        setIsAdmin(body?.user?.role === "super-admin");
      } catch {
        setIsAdmin(false);
      }
    };
    void check();
    window.addEventListener("atbriz:tab-changed", check);
    window.addEventListener("atbriz:auth-changed", check);
    return () => {
      window.removeEventListener("atbriz:tab-changed", check);
      window.removeEventListener("atbriz:auth-changed", check);
    };
  }, []);

  const toggleTheme = () => {
    const nextTheme: Theme =
      document.documentElement.dataset.theme === "light" ? "dark" : "light";
    applyTheme(nextTheme);
    window.localStorage.setItem("atbriz:theme", nextTheme);
  };

  const [artistId, setArtistId] = useState<string | null>(null);

  const switchTab = (id: TabId) => {
    setActive(id);
    setArtistId(null);
    setNavOpen(false);
    window.dispatchEvent(new CustomEvent("atbriz:tab-changed", { detail: id }));
  };

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<UploadPrefill>).detail;
      setPrefill(detail);
      setPrefillVersion((version) => version + 1);
      setActive("upload");
    };
    const tabHandler = (e: Event) => {
      const detail = (e as CustomEvent<TabId>).detail;
      if ((tabs as readonly { id: string }[]).some((t) => t.id === detail) || detail === "users" || detail === "downloads") {
        switchTab(detail);
      }
    };
    const artistHandler = (e: Event) => {
      const detail = (e as CustomEvent<{ id: string }>).detail;
      if (detail?.id) setArtistId(detail.id);
    };
    window.addEventListener("atbriz:attach-track", handler);
    window.addEventListener("atbriz:switch-tab", tabHandler);
    window.addEventListener("atbriz:view-artist", artistHandler);
    return () => {
      window.removeEventListener("atbriz:attach-track", handler);
      window.removeEventListener("atbriz:switch-tab", tabHandler);
      window.removeEventListener("atbriz:view-artist", artistHandler);
    };
  }, []);

  return (
    <QueryProvider>
        <div className="app-shell">

          {/* ── Global title bar (all screens) ──────────────────────────── */}
          <header
            className="app-shell-topbar relative z-50 flex flex-col bg-sidebar px-3 md:px-5"
            style={{ height: "var(--topbar-height)" }}
          >
            <div className="flex min-h-0 w-full flex-1 items-center justify-between gap-2">
            <div className="flex min-w-0 shrink-0 items-center gap-2.5 rounded-2xl bg-gradient-to-r from-primary/10 via-card/80 to-primary/5 py-1.5 pl-1.5 pr-3.5 shadow-lg shadow-primary/10">
              <div className="relative shrink-0">
                <Image
                  src="/atbriz-logo.png"
                  alt="Atbriz logo"
                  width={32}
                  height={32}
                  className="logo-glow h-8 w-8 rounded-full ring-2 ring-primary/50 shadow-md shadow-primary/40"
                  priority
                />
                <span className="absolute -bottom-0.5 -right-0.5 flex h-3 items-end gap-px">
                  <span className="eq-bar-1 w-0.5 rounded-full bg-primary" style={{ height: "60%" }} />
                  <span className="eq-bar-2 w-0.5 rounded-full bg-primary" style={{ height: "100%" }} />
                  <span className="eq-bar-3 w-0.5 rounded-full bg-primary" style={{ height: "40%" }} />
                </span>
              </div>
              <span className="flex flex-col leading-none">
                <span className="whitespace-nowrap text-base font-bold tracking-[0.2em] text-foreground md:text-sm">
                  ATBRIZ
                </span>
                <span className="mt-0.5 whitespace-nowrap text-[8px] font-semibold uppercase tracking-[0.3em] text-primary/80">
                  Promotions
                </span>
              </span>
            </div>

            {showSearch && (
              <div className="mx-2 min-w-0 flex-1 justify-center md:mx-6 flex">
                {renderSearchField("track-search")}
              </div>
            )}

            <div className={`flex shrink-0 items-center gap-1 ${active === "upload" ? "ml-auto" : ""}`}>
              <button
                onClick={toggleTheme}
                aria-label="Toggle light and dark theme"
                title="Toggle light and dark theme"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <svg viewBox="0 0 24 24" className="theme-toggle-sun h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" />
                </svg>
                <svg viewBox="0 0 24 24" className="theme-toggle-moon h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M20.9 13A9 9 0 0 1 11 3.1 9 9 0 1 0 20.9 13Z" />
                </svg>
              </button>

              {/* Hamburger — Account for everyone, admin links for super-admins */}
              <button
                onClick={() => setNavOpen((v) => !v)}
                aria-label="Toggle navigation"
                aria-expanded={navOpen}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              >
                {navOpen ? (
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M18 6 6 18M6 6l12 12" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="3" y1="6" x2="21" y2="6" />
                    <line x1="3" y1="12" x2="21" y2="12" />
                    <line x1="3" y1="18" x2="21" y2="18" />
                  </svg>
                )}
              </button>
            </div>
            </div>

            {/* ── Dropdown nav — clean strip below the title bar ── */}
            {navOpen && (
              <nav className="absolute right-0 top-full z-50 w-60 overflow-hidden border-b border-sidebar-border bg-sidebar shadow-lg">
                <div className="flex flex-col gap-0.5 px-2 py-2">
                  {menuTabs.map((tab) => {
                    const isActive = active === tab.id;
                    return (
                      <button
                        key={tab.id}
                        onClick={() => switchTab(tab.id)}
                        className={`relative flex items-center gap-3 px-3 py-3 text-sm font-medium transition-colors duration-150 ${isActive
                          ? "bg-primary/10 text-primary"
                          : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
                          }`}
                      >
                        {isActive && (
                          <span className="absolute left-0 top-1/2 h-5 w-0.5 -translate-y-1/2 rounded-full bg-primary" />
                        )}
                        {tab.icon}
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
                </div>
              </nav>
            )}
          </header>

          {/* ── Primary navigation ──────────────────────────────────────── */}
          <nav
            aria-label="Primary navigation"
            className="app-shell-nav scrollbar-hide flex items-center justify-start overflow-x-auto border-b border-sidebar-border bg-sidebar px-1 sm:justify-around"
          >
            {bottomTabs.map((tab) => {
              const isActive = active === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => switchTab(tab.id)}
                  aria-current={isActive ? "page" : undefined}
                  className={`flex h-full shrink-0 items-center justify-center gap-1.5 whitespace-nowrap px-3 text-[11px] font-medium transition-colors sm:flex-1 sm:px-1 ${isActive ? "text-primary" : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
                    }`}
                >
                  <span className="shrink-0 [&>svg]:h-4 [&>svg]:w-4">{tab.icon}</span>
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
          </nav>

          {/* ── Main content area ────────────────────────────────────────── */}
          <main className="app-shell-main">
            <div className="relative flex-1 min-h-0">
              {artistId && (
                <div className="absolute inset-0 overflow-y-auto panel-scroll scrollbar-thin">
                  <ArtistView id={artistId} onBack={() => setArtistId(null)} />
                </div>
              )}
              {!artistId && (<>
              <div className={`absolute inset-0 ${active === "home" ? "block" : "hidden"}`}>
                <HomeContent
                  searchQuery={searchQuery}
                  onSearchResultCountChange={reportDiscoverCount}
                />
              </div>
              <div className={`absolute inset-0 ${active === "library" ? "block" : "hidden"}`}>
                <LibraryContent
                  searchQuery={searchQuery}
                  onSearchResultCountChange={reportLibraryCount}
                />
              </div>
              <div className={`absolute inset-0 ${active === "playlists" ? "block" : "hidden"}`}>
                <PlaylistsContent
                  searchQuery={searchQuery}
                  onSearchScopeChange={setPlaylistSearchName}
                  onSearchResultCountChange={reportPlaylistCount}
                />
              </div>
              <div className={`absolute inset-0 ${active === "upload" ? "block" : "hidden"}`}>
                <UploadContent key={prefillVersion} prefill={prefill} searchQuery={searchQuery} />
              </div>
              <div className={`absolute inset-0 ${active === "notes" ? "block" : "hidden"}`}>
                <NotesContent />
              </div>
              <div className={`absolute inset-0 ${active === "account" ? "block" : "hidden"}`}>
                <AccountContent />
              </div>
              <div className={`absolute inset-0 ${active === "users" ? "block" : "hidden"}`}>
                <UsersContent />
              </div>
              <div className={`absolute inset-0 ${active === "downloads" ? "block" : "hidden"}`}>
                <DownloadsContent />
              </div>
              </>)}
            </div>

          </main>

          {/* ── Player dock ──────────────────────────────────────────────── */}
          <div className="app-shell-player">
            <PlayerBar />
          </div>

          {/* ── New Year greeting card ───────────────────────────────────── */}
          {showNewYear && (
            <div className="ny-card-in fixed bottom-24 right-4 z-40 w-64 md:bottom-6 md:right-6">
              <div className="relative overflow-hidden rounded-2xl border border-yellow-500/30 bg-gradient-to-br from-yellow-500/15 via-card to-red-500/10 p-4 shadow-2xl shadow-yellow-500/10 backdrop-blur-md">
                <div className="pointer-events-none absolute -right-6 -top-6 text-6xl opacity-20">🎆</div>
                <button
                  onClick={() => {
                    setShowNewYear(false);
                    window.localStorage.setItem("atbriz:hide-newyear", "1");
                  }}
                  aria-label="Dismiss"
                  className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                >
                  <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                    <path d="M18 6 6 18M6 6l12 12" />
                  </svg>
                </button>
                <p className="mt-1 text-lg font-bold leading-tight text-foreground">
                  Happy New Year
                  <span className="block bg-gradient-to-r from-yellow-400 to-red-400 bg-clip-text text-transparent">2027</span>
                </p>
                <p
                  key={nyMsgIndex}
                  className="ny-msg-in mt-1.5 text-xs leading-relaxed text-muted-foreground"
                >
                  {NY_MESSAGES[nyMsgIndex % NY_MESSAGES.length]}
                </p>
              </div>
            </div>
          )}

        </div>
    </QueryProvider>
  );
}
