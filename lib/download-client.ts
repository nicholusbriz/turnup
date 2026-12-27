// Client helpers for quota-controlled track downloads.

export type TrackDownloadInfo = {
  url: string;
  fileName?: string;
  title?: string;
  remaining: number | null;
  limit: number | null;
};

export class DownloadApiError extends Error {
  reason?: string;
  used?: number;
  limit?: number | null;
  constructor(message: string, extra: { reason?: string; used?: number; limit?: number | null } = {}) {
    super(message);
    this.reason = extra.reason;
    this.used = extra.used;
    this.limit = extra.limit;
  }
}

/** Fetch a quota-checked download URL for one track. */
export async function getTrackDownloadUrl(trackId: string): Promise<TrackDownloadInfo> {
  const r = await fetch(`/api/tracks/${trackId}/download`);
  const body = await r.json().catch(() => ({}));
  if (!r.ok) {
    throw new DownloadApiError(body.error || "Download failed", {
      reason: body.reason,
      used: body.used,
      limit: body.limit,
    });
  }
  return body as TrackDownloadInfo;
}

export type BulkDownloadItem = {
  id: string;
  url: string;
  fileName?: string;
  title?: string;
};

/** Bulk-download an entire playlist (requires verified account). */
export async function getPlaylistDownloadAll(
  playlistId: string
): Promise<{ downloads: BulkDownloadItem[] }> {
  const r = await fetch(`/api/playlists/${playlistId}/download-all`, {
    method: "POST",
  });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) {
    throw new DownloadApiError(body.error || "Download failed", {
      reason: body.reason,
      used: body.used,
      limit: body.limit,
    });
  }
  return body as { downloads: BulkDownloadItem[] };
}

/** Fetch an issued download URL as a Blob; refunds quota on failure. */
export async function fetchBlob(url: string, trackId: string): Promise<Blob> {
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error("File fetch failed");
    return await res.blob();
  } catch (err) {
    void refundDownload(trackId);
    throw err;
  }
}

/** Bundle entries into a ZIP and trigger a browser download. */
export async function saveZip(
  entries: { name: string; blob: Blob }[],
  zipName: string
): Promise<void> {
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  for (const e of entries) zip.file(e.name, e.blob);
  const blob = await zip.generateAsync({ type: "blob" });
  const url = URL.createObjectURL(blob);
  saveRemoteFile(url, zipName);
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  window.dispatchEvent(new CustomEvent("atbriz:downloads-changed"));
}

const activeTrackDownloads = new Set<string>();

/**
 * Single-track download with duplicate-tap protection — repeated calls for
 * the same track while one is in flight resolve immediately without
 * consuming another quota log or triggering a second file save.
 */
export async function downloadTrackOnce(
  trackId: string,
  fallbackName: string
): Promise<void> {
  if (activeTrackDownloads.has(trackId)) return;
  activeTrackDownloads.add(trackId);
  try {
    const info = await getTrackDownloadUrl(trackId);
    await fetchAndSaveDownload(info, trackId, fallbackName);
  } finally {
    activeTrackDownloads.delete(trackId);
  }
}

/** Report a failed file fetch so the download doesn't count against quota. */
export async function refundDownload(trackId: string): Promise<void> {
  try {
    await fetch(`/api/tracks/${trackId}/download/refund`, { method: "POST" });
  } catch {
    // Best-effort — never block the UI on a refund failure.
  }
}

/**
 * Fetch an issued download URL, save it, and refund the quota log if the
 * file fetch fails. `trackId` is used for the refund.
 */
export async function fetchAndSaveDownload(
  info: { url: string; fileName?: string },
  trackId: string,
  fallbackName: string
): Promise<void> {
  try {
    const res = await fetch(info.url);
    if (!res.ok) throw new Error("File fetch failed");
    const blob = await res.blob();
    const objUrl = URL.createObjectURL(blob);
    saveRemoteFile(objUrl, info.fileName || fallbackName);
    setTimeout(() => URL.revokeObjectURL(objUrl), 10000);
    window.dispatchEvent(new CustomEvent("atbriz:downloads-changed"));
  } catch (err) {
    void refundDownload(trackId);
    throw err;
  }
}

/** Trigger a browser download for an already-fetched blob URL. */
export function saveRemoteFile(url: string, fileName: string) {
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
}
