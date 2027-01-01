import { NextRequest, NextResponse } from "next/server";

// GET /api/youtube/suggest?q=...
// Proxies YouTube's public autocomplete endpoint (no API key needed).
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get("q")?.trim();
  if (!q || q.length < 2) {
    return NextResponse.json({ suggestions: [] });
  }

  try {
    const url = new URL(
      "https://suggestqueries.google.com/complete/search"
    );
    url.searchParams.set("client", "firefox");
    url.searchParams.set("ds", "yt");
    url.searchParams.set("hl", "en");
    url.searchParams.set("q", q);

    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0" },
      next: { revalidate: 300 },
    });
    if (!res.ok) {
      return NextResponse.json({ suggestions: [] });
    }

    const data = await res.json();
    // Response shape: [query, [suggestion, ...], ...]
    const suggestions = Array.isArray(data?.[1])
      ? data[1].filter((s: unknown) => typeof s === "string").slice(0, 8)
      : [];

    return NextResponse.json({ suggestions });
  } catch {
    return NextResponse.json({ suggestions: [] });
  }
}
