import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Track } from "@/lib/models/track";
import { signDownloadToken } from "@/lib/download-token";
import {
  GUEST_COOKIE,
  checkQuota,
  logDownloads,
  resolveActor,
} from "@/lib/downloads";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, ctx: Ctx) {
  try {
    const { id } = await ctx.params;
    const actor = await resolveActor();

    await connectDB();
    const track = await Track.findById(id)
      .select("blobName fileName title")
      .lean();
    if (!track?.blobName) {
      return NextResponse.json({ error: "Track not found" }, { status: 404 });
    }

    const quota = await checkQuota(actor, 1);
    if (!quota.ok) {
      const messages: Record<string, string> = {
        limit:
          actor.type === "guest"
            ? `Download limit reached (${quota.used}/${quota.limit}). Please log in to download more.`
            : `Download limit reached (${quota.used}/${quota.limit}).`,
        "login-required": "Please log in to download tracks.",
        unverified: "Your account must be verified to download.",
      };
      return NextResponse.json(
        { error: messages[quota.reason], reason: quota.reason, used: quota.used, limit: quota.limit },
        { status: quota.reason === "login-required" ? 401 : 403 }
      );
    }

    await logDownloads(actor, [id]);

    const res = NextResponse.json({
      url: `/api/tracks/${id}/file?t=${signDownloadToken(id)}`,
      fileName: track.fileName,
      title: track.title,
      remaining: quota.remaining,
      limit: quota.limit,
    });
    if (actor.type === "guest" && actor.isNew) {
      res.cookies.set(GUEST_COOKIE, actor.guestId, {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 60 * 24 * 365,
      });
    }
    return res;
  } catch (err) {
    console.error("GET /api/tracks/[id]/download failed:", err);
    return NextResponse.json({ error: "Download failed" }, { status: 500 });
  }
}
