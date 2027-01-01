// Client helpers for YouTube search + audio download.

export type YouTubeSearchResult = {
  videoId: string;
  title: string;
  author: string;
  publishedAt?: string;
  thumbnail: string | null;
  durationSec?: number;
};

/** Metadata for a single video — used for pasted YouTube links. */
export async function fetchYouTubeVideo(
  videoId: string
): Promise<YouTubeSearchResult | null> {
  const r = await fetch(`/api/youtube/video?id=${encodeURIComponent(videoId)}`);
  if (!r.ok) return null;
  const body = await r.json().catch(() => ({}));
  return body.video ?? null;
}

export async function searchYouTube(q: string): Promise<YouTubeSearchResult[]> {
  const r = await fetch(`/api/youtube/search?q=${encodeURIComponent(q)}`);
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(body.error || "YouTube search failed");
  return body.videos || [];
}

/**
 * Download a YouTube video's audio through our API proxy.
 * Returns a Blob plus a suggested file name parsed from Content-Disposition.
 */
export async function fetchYouTubeAudio(
  videoId: string
): Promise<{
  blob: Blob;
  fileName: string;
  type: string;
  title?: string;
  author?: string;
  durationSec?: number;
}> {
  const r = await fetch(`/api/youtube/download?id=${encodeURIComponent(videoId)}`);
  if (!r.ok) {
    const body = await r.json().catch(() => ({}));
    throw new Error(body.error || "YouTube download failed");
  }

  const disposition = r.headers.get("Content-Disposition") || "";
  const utf8 = disposition.match(/filename\*=UTF-8''([^;]+)/i);
  const plain = disposition.match(/filename="?([^";]+)"?/i);
  const fileName = utf8
    ? decodeURIComponent(utf8[1])
    : plain?.[1] || `youtube-${videoId}.mp3`;

  const dec = (h: string | null) =>
    h ? decodeURIComponent(h) : undefined;

  const blob = await r.blob();
  return {
    blob,
    fileName,
    type: blob.type || r.headers.get("Content-Type") || "",
    title: dec(r.headers.get("X-Video-Title")),
    author: dec(r.headers.get("X-Video-Author")),
    durationSec: Number(r.headers.get("X-Video-Duration")) || undefined,
  };
}

/** Fetch a short audio preview clip (default 30s) as a playable Blob. */
export async function fetchYouTubePreview(
  videoId: string,
  seconds = 30
): Promise<Blob> {
  const r = await fetch(
    `/api/youtube/download?id=${encodeURIComponent(videoId)}&preview=${seconds}`
  );
  if (!r.ok) {
    const body = await r.json().catch(() => ({}));
    throw new Error(body.error || "Preview failed");
  }
  return r.blob();
}

/** Save a blob to the user's disk via a temporary object URL. */
export function saveBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
