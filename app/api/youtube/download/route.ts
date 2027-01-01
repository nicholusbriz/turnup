import { NextRequest, NextResponse } from "next/server";
import { extractVideoId } from "@/lib/youtube-id";
import { startLocalDownload } from "@/lib/yt-dlp-local";

export const maxDuration = 60;

function mediaResponse(
  body: ReadableStream | NodeJS.ReadableStream,
  headers: Record<string, string>
) {
  // Node streams and web streams both work as Response bodies in the
  // Node.js runtime; cast through unknown for the type checker.
  return new NextResponse(body as unknown as BodyInit, { headers });
}

// GET /api/youtube/download?id=VIDEO_ID  (or ?url=full youtube url)
// - If YT_WORKER_URL + YT_WORKER_SECRET are set (Vercel/prod): proxies to the worker.
// - Otherwise (local dev): runs yt-dlp directly on this machine.
export async function GET(req: NextRequest) {
  const raw =
    req.nextUrl.searchParams.get("id") ||
    req.nextUrl.searchParams.get("url") ||
    "";
  const videoId = extractVideoId(raw);

  if (!videoId) {
    return NextResponse.json(
      { error: "Valid YouTube video id or URL is required" },
      { status: 400 }
    );
  }

  const youtubeUrl = `https://www.youtube.com/watch?v=${videoId}`;
  const previewParam = Number(req.nextUrl.searchParams.get("preview")) || 0;
  const previewSeconds = previewParam > 0 ? Math.min(previewParam, 120) : 0;
  const workerUrl = process.env.YT_WORKER_URL;
  const workerSecret = process.env.YT_WORKER_SECRET;

  // ── Path 1: self-hosted worker (production / Vercel) ──────────────
  if (workerUrl && workerSecret) {
    try {
      const upstream = await fetch(
        `${workerUrl.replace(/\/$/, "")}/download`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${workerSecret}`,
          },
          body: JSON.stringify({
            url: youtubeUrl,
            format: "mp3",
            previewSeconds,
          }),
        }
      );

      const contentType = upstream.headers.get("Content-Type") || "";
      if (!upstream.ok || !contentType.includes("audio")) {
        const body = await upstream.json().catch(() => ({}));
        return NextResponse.json(
          { error: body.error || "Worker download failed" },
          { status: upstream.ok ? 502 : upstream.status }
        );
      }

      const headers = new Headers({
        "Content-Type": contentType,
        "Cache-Control": "no-store",
      });
      for (const h of [
        "Content-Disposition",
        "X-Video-Title",
        "X-Video-Author",
        "X-Video-Duration",
      ]) {
        const v = upstream.headers.get(h);
        if (v) headers.set(h, v);
      }
      return new NextResponse(upstream.body, { headers });
    } catch (err) {
      console.error("Worker download failed:", err);
      return NextResponse.json(
        { error: "Failed to reach download worker" },
        { status: 502 }
      );
    }
  }

  // ── Path 2: local yt-dlp (dev only — never on Vercel) ─────────────
  if (process.env.VERCEL) {
    return NextResponse.json(
      { error: "YouTube download worker is not configured" },
      { status: 503 }
    );
  }

  try {
    const dl = await startLocalDownload(youtubeUrl, { previewSeconds });
    const enc = encodeURIComponent;
    return mediaResponse(dl.stream, {
      "Content-Type": dl.mimeType,
      "Content-Disposition": `${previewSeconds ? "inline" : "attachment"}; filename*=UTF-8''${enc(dl.fileName)}`,
      "X-Video-Title": enc(dl.title),
      "X-Video-Author": enc(dl.author),
      "X-Video-Duration": String(dl.durationSec),
      "Cache-Control": "no-store",
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Download failed";
    console.error("Local yt-dlp failed:", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
