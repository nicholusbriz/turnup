import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Playlist } from "@/lib/models/playlist";
import { Track } from "@/lib/models/track";
import { getReadSasUrl } from "@/lib/azure";
import { titleCase } from "@/lib/format";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, ctx: Ctx) {
  try {
    await connectDB();
    const { id } = await ctx.params;
    const playlist = await Playlist.findById(id).lean();
    if (!playlist) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const tracks = await Track.find({ _id: { $in: playlist.trackIds } })
      .lean();
    const byId = new Map(tracks.map((t) => [String(t._id), t]));
    const ordered = (playlist.trackIds as unknown[])
      .map((tid) => byId.get(String(tid)))
      .filter((t): t is NonNullable<typeof t> => Boolean(t))
      .map((t) => ({
        ...t,
        playUrl: t.blobName ? getReadSasUrl(t.blobName) : null,
      }));

    return NextResponse.json({
      playlist: { _id: playlist._id, name: playlist.name },
      tracks: ordered,
    });
  } catch (err) {
    console.error("GET /api/playlists/[id] failed:", err);
    return NextResponse.json(
      { error: "Failed to fetch playlist" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest, ctx: Ctx) {
  try {
    await connectDB();
    const { id } = await ctx.params;
    const body = await req.json().catch(() => ({}));

    const update: Record<string, unknown> = {};
    if (typeof body.name === "string" && body.name.trim()) {
      update.name = titleCase(body.name.trim());
    }
    if (body.add && typeof body.add === "string") {
      update.$addToSet = { trackIds: body.add };
    }
    if (body.remove && typeof body.remove === "string") {
      update.$pull = { trackIds: body.remove };
    }
    if (Object.keys(update).length === 0) {
      return NextResponse.json({ error: "Nothing to update" }, { status: 400 });
    }

    const playlist = await Playlist.findByIdAndUpdate(id, update, {
      new: true,
    }).lean();
    if (!playlist) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    return NextResponse.json({ playlist });
  } catch (err) {
    console.error("PATCH /api/playlists/[id] failed:", err);
    return NextResponse.json(
      { error: "Failed to update playlist" },
      { status: 500 }
    );
  }
}

export async function DELETE(_req: NextRequest, ctx: Ctx) {
  try {
    await connectDB();
    const { id } = await ctx.params;
    await Playlist.findByIdAndDelete(id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/playlists/[id] failed:", err);
    return NextResponse.json(
      { error: "Failed to delete playlist" },
      { status: 500 }
    );
  }
}
