import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Playlist } from "@/lib/models/playlist";
import { Track } from "@/lib/models/track";
import { signDownloadToken } from "@/lib/download-token";
import {
  checkBulkAllowed,
  checkQuota,
  logDownloads,
  resolveActor,
} from "@/lib/downloads";

type Ctx = { params: Promise<{ id: string }> };

// Bulk download ("download all") for a playlist. Requires a verified
// logged-in account when enabled in download settings.
export async function POST(_req: NextRequest, ctx: Ctx) {
  try {
    const { id } = await ctx.params;
    const actor = await resolveActor();

    const bulk = await checkBulkAllowed(actor);
    if (!bulk.ok) {
      return NextResponse.json(
        {
          error:
            bulk.reason === "login-required"
              ? "Please log in to download all tracks."
              : "Your account must be verified to download all tracks.",
          reason: bulk.reason,
        },
        { status: bulk.reason === "login-required" ? 401 : 403 }
      );
    }

    await connectDB();
    const playlist = await Playlist.findById(id).select("trackIds").lean();
    if (!playlist) {
      return NextResponse.json({ error: "Playlist not found" }, { status: 404 });
    }

    const tracks = await Track.find({ _id: { $in: playlist.trackIds } })
      .select("_id blobName fileName title")
      .lean();
    const downloadable = tracks.filter((t) => t.blobName);

    const quota = await checkQuota(actor, downloadable.length);
    if (!quota.ok) {
      return NextResponse.json(
        {
          error: `Download limit reached (${quota.used}/${quota.limit}).`,
          reason: "limit",
          used: quota.used,
          limit: quota.limit,
        },
        { status: 403 }
      );
    }

    await logDownloads(
      actor,
      downloadable.map((t) => String(t._id)),
      { playlistId: id, bulk: true }
    );

    return NextResponse.json({
      downloads: downloadable.map((t) => ({
        id: String(t._id),
        url: `/api/tracks/${t._id}/file?t=${signDownloadToken(String(t._id))}`,
        fileName: t.fileName,
        title: t.title,
      })),
      remaining: quota.remaining,
      limit: quota.limit,
    });
  } catch (err) {
    console.error("POST /api/playlists/[id]/download-all failed:", err);
    return NextResponse.json({ error: "Download failed" }, { status: 500 });
  }
}
