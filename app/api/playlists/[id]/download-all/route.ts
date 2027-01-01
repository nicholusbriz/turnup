import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Playlist } from "@/lib/models/playlist";
import { Track } from "@/lib/models/track";
import { DownloadLog } from "@/lib/models/download-log";
import { getReadSasUrl } from "@/lib/azure";
import {
  checkBulkAllowed,
  checkQuota,
  logDownloads,
  resolveActor,
  type DownloadActor,
} from "@/lib/downloads";

type Ctx = { params: Promise<{ id: string }> };

const actorFilter = (actor: DownloadActor) =>
  actor.type === "user"
    ? { actorType: "user" as const, userId: actor.user.id }
    : { actorType: "guest" as const, guestId: actor.guestId };

// Download progress for this playlist: how many tracks exist vs how many
// this actor has already pulled (any successful download counts).
export async function GET(_req: NextRequest, ctx: Ctx) {
  try {
    const { id } = await ctx.params;
    const actor = await resolveActor();
    await connectDB();

    const playlist = await Playlist.findById(id).select("trackIds").lean();
    if (!playlist) {
      return NextResponse.json({ error: "Playlist not found" }, { status: 404 });
    }

    const tracks = await Track.find({ _id: { $in: playlist.trackIds } })
      .select("_id blobName")
      .lean();
    const downloadableIds = tracks
      .filter((t) => t.blobName)
      .map((t) => String(t._id));

    const logs = await DownloadLog.find({
      ...actorFilter(actor),
      trackId: { $in: downloadableIds },
    })
      .select("trackId")
      .lean();
    const downloaded = new Set(logs.map((l) => String(l.trackId)));

    return NextResponse.json({
      total: downloadableIds.length,
      downloaded: downloadableIds.filter((tid) => downloaded.has(tid)).length,
      newCount: downloadableIds.filter((tid) => !downloaded.has(tid)).length,
    });
  } catch (err) {
    console.error("GET /api/playlists/[id]/download-all failed:", err);
    return NextResponse.json({ error: "Download failed" }, { status: 500 });
  }
}

// Bulk download ("download all") for a playlist. Requires a verified
// logged-in account when enabled in download settings.
export async function POST(req: NextRequest, ctx: Ctx) {
  try {
    const { id } = await ctx.params;
    const body = await req.json().catch(() => ({}));
    const onlyNew = body?.onlyNew === true;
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
    let downloadable = tracks.filter((t) => t.blobName);

    // "Continue" mode — skip tracks this actor already has a download log for.
    if (onlyNew && downloadable.length > 0) {
      const logs = await DownloadLog.find({
        ...actorFilter(actor),
        trackId: { $in: downloadable.map((t) => t._id) },
      })
        .select("trackId")
        .lean();
      const seen = new Set(logs.map((l) => String(l.trackId)));
      downloadable = downloadable.filter((t) => !seen.has(String(t._id)));
    }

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

    // Return direct Azure SAS URLs — the quota check already happened for
    // the whole batch, and proxying every file through /api/tracks/[id]/file
    // meant one serverless invocation + DB query per track (a major source
    // of silent mid-zip failures).
    return NextResponse.json({
      downloads: downloadable.map((t) => ({
        id: String(t._id),
        url: getReadSasUrl(t.blobName!),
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
