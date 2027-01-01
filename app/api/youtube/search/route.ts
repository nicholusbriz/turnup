import { NextRequest, NextResponse } from "next/server";

// YouTube returns durations as ISO 8601 (e.g. PT3M33S).
function parseIsoDuration(iso?: string): number | undefined {
  const m = iso?.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!m) return undefined;
  return (
    (Number(m[1]) || 0) * 3600 +
    (Number(m[2]) || 0) * 60 +
    (Number(m[3]) || 0)
  );
}

// GET /api/youtube/search?q=...
// YouTube Data API v3 search — requires YOUTUBE_API_KEY.
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get("q")?.trim();
  if (!q) {
    return NextResponse.json({ error: "q is required" }, { status: 400 });
  }

  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "YouTube API key not configured" },
      { status: 500 }
    );
  }

  try {
    const url = new URL("https://www.googleapis.com/youtube/v3/search");
    url.searchParams.set("part", "snippet");
    url.searchParams.set("type", "video");
    url.searchParams.set("maxResults", "20");
    url.searchParams.set("videoCategoryId", "10"); // Music
    url.searchParams.set("q", q);
    url.searchParams.set("key", apiKey);

    const res = await fetch(url, { next: { revalidate: 60 } });
    if (!res.ok) {
      const body = await res.text();
      console.error("YouTube search API error:", res.status, body);
      return NextResponse.json(
        { error: "YouTube search failed" },
        { status: 502 }
      );
    }

    const data = await res.json();
    const videos = (data.items || []).map((item: any) => {
      const snippet = item.snippet || {};
      const thumbs = snippet.thumbnails || {};
      return {
        videoId: item.id?.videoId,
        title: snippet.title,
        author: snippet.channelTitle,
        publishedAt: snippet.publishedAt,
        thumbnail:
          thumbs.medium?.url || thumbs.default?.url || null,
        durationSec: undefined as number | undefined,
      };
    });

    // Search API has no duration — one videos.list call fills it for all hits.
    const ids = videos.map((v: any) => v.videoId).filter(Boolean).join(",");
    if (ids) {
      const vurl = new URL("https://www.googleapis.com/youtube/v3/videos");
      vurl.searchParams.set("part", "contentDetails");
      vurl.searchParams.set("id", ids);
      vurl.searchParams.set("key", apiKey);
      const vres = await fetch(vurl, { next: { revalidate: 3600 } });
      if (vres.ok) {
        const vdata = await vres.json();
        const durMap = new Map<string, number | undefined>(
          (vdata.items || []).map((it: any) => [
            it.id,
            parseIsoDuration(it.contentDetails?.duration),
          ])
        );
        for (const v of videos) {
          v.durationSec = v.videoId ? durMap.get(v.videoId) : undefined;
        }
      }
    }

    return NextResponse.json({ videos });
  } catch (err) {
    console.error("GET /api/youtube/search failed:", err);
    return NextResponse.json(
      { error: "Search failed" },
      { status: 500 }
    );
  }
}
