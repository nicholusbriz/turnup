import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Track } from "@/lib/models/track";
import { getReadSasUrl } from "@/lib/azure";
import { verifyDownloadToken } from "@/lib/download-token";

type Ctx = { params: Promise<{ id: string }> };

// Same-origin proxy for authorized downloads. The quota-checked download
// endpoint hands out a short-lived token; this route streams the blob so the
// browser never does a cross-origin fetch to Azure (no CORS needed).
export async function GET(req: NextRequest, ctx: Ctx) {
  try {
    const { id } = await ctx.params;
    const token = req.nextUrl.searchParams.get("t") ?? "";
    if (!verifyDownloadToken(id, token)) {
      return NextResponse.json({ error: "Invalid or expired download link" }, { status: 403 });
    }

    await connectDB();
    const track = await Track.findById(id).select("blobName fileName").lean();
    if (!track?.blobName) {
      return NextResponse.json({ error: "Track not found" }, { status: 404 });
    }

    const upstream = await fetch(getReadSasUrl(track.blobName));
    if (!upstream.ok || !upstream.body) {
      return NextResponse.json({ error: "File fetch failed" }, { status: 502 });
    }

    const fileName = track.fileName || `${id}.mp3`;
    return new Response(upstream.body, {
      headers: {
        "Content-Type": upstream.headers.get("Content-Type") ?? "audio/mpeg",
        "Content-Disposition": `attachment; filename="${encodeURIComponent(fileName)}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    console.error("GET /api/tracks/[id]/file failed:", err);
    return NextResponse.json({ error: "Download failed" }, { status: 500 });
  }
}
