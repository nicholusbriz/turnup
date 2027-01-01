import { NextRequest, NextResponse } from "next/server";

// GET /api/youtube/video?id=...
// Metadata for a single video (title, channel, duration, thumbnail) —
// used when the user pastes a direct YouTube link.
export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id")?.trim();
  if (!id) {
    return NextResponse.json({ error: "id is required" }, { status: 400 });
  }

  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "YouTube API key not configured" },
      { status: 500 }
    );
  }

  try {
    const url = new URL("https://www.googleapis.com/youtube/v3/videos");
    url.searchParams.set("part", "snippet,contentDetails");
    url.searchParams.set("id", id);
    url.searchParams.set("key", apiKey);

    const res = await fetch(url, { next: { revalidate: 3600 } });
    if (!res.ok) {
      return NextResponse.json({ error: "YouTube lookup failed" }, { status: 502 });
    }

    const data = await res.json();
    const item = data.items?.[0];
    if (!item) {
      return NextResponse.json({ error: "Video not found" }, { status: 404 });
    }

    const snippet = item.snippet || {};
    const thumbs = snippet.thumbnails || {};
    const m = String(item.contentDetails?.duration || "").match(
      /PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/
    );
    const durationSec = m
      ? (Number(m[1]) || 0) * 3600 + (Number(m[2]) || 0) * 60 + (Number(m[3]) || 0)
      : undefined;

    return NextResponse.json({
      video: {
        videoId: item.id,
        title: snippet.title,
        author: snippet.channelTitle,
        publishedAt: snippet.publishedAt,
        thumbnail: thumbs.medium?.url || thumbs.default?.url || null,
        durationSec,
      },
    });
  } catch (err) {
    console.error("GET /api/youtube/video failed:", err);
    return NextResponse.json({ error: "Lookup failed" }, { status: 500 });
  }
}
