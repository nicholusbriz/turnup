"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

export type PlayerTrack = {
  _id: string;
  title: string;
  artist?: string;
  bpm?: number;
  key?: string;
  duration?: number;
  playUrl: string | null;
};

type PlayerContextValue = {
  current: PlayerTrack | null;
  isPlaying: boolean;
  progress: number; // 0-1
  duration: number; // seconds
  currentTime: number; // seconds
  play: (track: PlayerTrack) => void;
  toggle: () => void;
  seek: (fraction: number) => void;
  setQueue: (tracks: PlayerTrack[]) => void;
  playQueue: (tracks: PlayerTrack[]) => void;
  next: () => void;
  prev: () => void;
};

const PlayerContext = createContext<PlayerContextValue | null>(null);

export function usePlayer() {
  const ctx = useContext(PlayerContext);
  if (!ctx) throw new Error("usePlayer must be used inside PlayerProvider");
  return ctx;
}

export function PlayerProvider({ children }: { children: ReactNode }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const currentRef = useRef<PlayerTrack | null>(null);
  const queueRef = useRef<PlayerTrack[]>([]);
  const autoAdvanceRef = useRef(false);
  const [current, setCurrent] = useState<PlayerTrack | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);

  const requestPlayback = useCallback((audio: HTMLAudioElement) => {
    void audio.play().catch((error: unknown) => {
      if (error instanceof DOMException && error.name === "AbortError") return;
      console.error("Audio playback could not start:", error);
      setIsPlaying(false);
    });
  }, []);

  useEffect(() => {
    const audio = new Audio();
    audioRef.current = audio;

    const onTime = () => {
      setCurrentTime(audio.currentTime);
      setProgress(audio.duration ? audio.currentTime / audio.duration : 0);
    };
    const saveDuration = () => {
      const t = currentRef.current;
      const d = audio.duration;
      if (t && t.duration == null && isFinite(d) && d > 0) {
        const secs = Math.round(d);
        fetch(`/api/tracks/${t._id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ duration: secs }),
        }).then(() => {
          if (currentRef.current?._id === t._id) {
            currentRef.current = { ...currentRef.current, duration: secs };
          }
        });
        return true;
      }
      return false;
    };
    const onMeta = () => {
      setDuration(isFinite(audio.duration) ? audio.duration : 0);
      if (!saveDuration() && !isFinite(audio.duration)) {
        // Force the browser to compute duration for VBR/streamed files
        try {
          audio.currentTime = 1e7;
        } catch {}
      }
    };
    const onDurationChange = () => {
      setDuration(isFinite(audio.duration) ? audio.duration : 0);
      saveDuration();
    };
    const onEnd = () => {
      setIsPlaying(false);
      const q = queueRef.current;
      if (!autoAdvanceRef.current || !q.length) return;
      const cur = currentRef.current;
      const i = cur ? q.findIndex((t) => t._id === cur._id) : -1;
      const target = q[(i + 1) % q.length] ?? q[0];
      if (target) play(target);
    };
    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);
    const onError = (e: Event) => {
      const audioEl = e.target as HTMLAudioElement;
      console.error("Audio playback error:", {
        error: audioEl.error?.code,
        message: audioEl.error?.message,
        src: audioEl.src,
        networkState: audioEl.networkState,
        readyState: audioEl.readyState,
      });
    };

    audio.addEventListener("timeupdate", onTime);
    audio.addEventListener("loadedmetadata", onMeta);
    audio.addEventListener("durationchange", onDurationChange);
    audio.addEventListener("ended", onEnd);
    audio.addEventListener("play", onPlay);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("error", onError);

    return () => {
      audio.pause();
      audio.removeEventListener("timeupdate", onTime);
      audio.removeEventListener("loadedmetadata", onMeta);
      audio.removeEventListener("durationchange", onDurationChange);
      audio.removeEventListener("ended", onEnd);
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("error", onError);
    };
  }, []);

  const play = useCallback((track: PlayerTrack) => {
    const audio = audioRef.current;
    if (!audio || !track.playUrl) return;

    if (
      autoAdvanceRef.current &&
      !queueRef.current.some((t) => t._id === track._id)
    ) {
      autoAdvanceRef.current = false;
    }

    if (currentRef.current?._id === track._id) {
      if (audio.paused) requestPlayback(audio);
      else audio.pause();
      return;
    }

    audio.pause();
    audio.src = track.playUrl;
    audio.load();
    currentRef.current = track;
    setCurrent(track);
    setProgress(0);
    setCurrentTime(0);
    setDuration(0);
    requestPlayback(audio);
  }, [requestPlayback]);

  const toggle = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !currentRef.current) return;
    if (audio.paused) requestPlayback(audio);
    else audio.pause();
  }, [requestPlayback]);

  const setQueue = useCallback((tracks: PlayerTrack[]) => {
    queueRef.current = tracks;
  }, []);

  const playQueue = useCallback(
    (tracks: PlayerTrack[]) => {
      const list = tracks.filter((t) => t.playUrl);
      if (!list.length) return;
      queueRef.current = list;
      autoAdvanceRef.current = true;
      const first = list[0];
      if (currentRef.current?._id === first._id) {
        const audio = audioRef.current;
        if (audio?.paused) requestPlayback(audio);
        return;
      }
      play(first);
    },
    [play, requestPlayback]
  );

  const step = useCallback(
    (dir: 1 | -1) => {
      const q = queueRef.current;
      const cur = currentRef.current;
      if (!cur) return;
      const i = q.findIndex((t) => t._id === cur._id);
      let target = q[i + dir];
      if (!target && autoAdvanceRef.current && q.length) {
        target = dir === 1 ? q[0] : q[q.length - 1];
      }
      if (target) play(target);
    },
    [play]
  );

  const next = useCallback(() => step(1), [step]);
  const prev = useCallback(() => step(-1), [step]);

  // Keyboard shortcuts: Space = play/pause, ←/→ = previous/next track.
  // Ignored while typing in form fields.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (
        el &&
        (el.tagName === "INPUT" ||
          el.tagName === "TEXTAREA" ||
          el.tagName === "SELECT" ||
          el.isContentEditable)
      ) {
        return;
      }
      if (e.key === " ") {
        e.preventDefault();
        toggle();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        next();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        prev();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggle, next, prev]);

  const seek = useCallback((fraction: number) => {
    const audio = audioRef.current;
    if (!audio || !audio.duration) return;
    audio.currentTime = fraction * audio.duration;
    setProgress(fraction);
  }, []);

  return (
    <PlayerContext.Provider
      value={{
        current,
        isPlaying,
        progress,
        duration,
        currentTime,
        play,
        toggle,
        seek,
        setQueue,
        playQueue,
        next,
        prev,
      }}
    >
      {children}
    </PlayerContext.Provider>
  );
}
