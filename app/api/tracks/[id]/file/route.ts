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

    // Redirect to Azure so the browser downloads straight from blob storage —
    // the file bytes never pass through this server.
    return NextResponse.redirect(getReadSasUrl(track.blobName));
  } catch (err) {
    console.error("GET /api/tracks/[id]/file failed:", err);
    return NextResponse.json({ error: "Download failed" }, { status: 500 });
  }
}
