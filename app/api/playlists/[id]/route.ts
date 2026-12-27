import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { getSessionUser } from "@/lib/auth";
import { Playlist } from "@/lib/models/playlist";
import { Track } from "@/lib/models/track";
import { getReadSasUrl } from "@/lib/azure";
import { titleCase } from "@/lib/format";
import {
  normalizeTrackParents,
  serializeTrackParents,
} from "@/lib/playlist-track-parents";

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
    const legacyParents = normalizeTrackParents(playlist.trackParents);

    // Effective parent: global track link wins when the parent is in this
    // playlist, otherwise fall back to the legacy per-playlist link.
    const effectiveParent = new Map<string, string>();
    tracks.forEach((t) => {
      const id = String(t._id);
      const globalParent = t.parentTrackId ? String(t.parentTrackId) : null;
      if (globalParent && byId.has(globalParent)) {
        effectiveParent.set(id, globalParent);
        return;
      }
      const legacyParent = legacyParents.get(id);
      if (legacyParent) effectiveParent.set(id, legacyParent);
    });

    const childrenByParent = new Map<string, string[]>();
    effectiveParent.forEach((parentId, childId) => {
      const children = childrenByParent.get(parentId) ?? [];
      children.push(childId);
      childrenByParent.set(parentId, children);
    });
    const ordered = (playlist.trackIds as unknown[])
      .map((tid) => byId.get(String(tid)))
      .filter((t): t is NonNullable<typeof t> => Boolean(t))
      .map((t) => ({
        ...t,
        parentTrackId: effectiveParent.get(String(t._id)) ?? null,
        childTrackIds: childrenByParent.get(String(t._id)) ?? [],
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
    const session = await getSessionUser();
    await connectDB();
    const { id } = await ctx.params;

    const existing = await Playlist.findById(id).select("ownerId").lean();
    if (!existing) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    const canModify =
      session?.role === "super-admin" ||
      (session != null && String(existing.ownerId ?? "") === session.id);
    if (!canModify) {
      return NextResponse.json(
        { error: "Only the owner or an admin can modify this playlist" },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => ({}));

    const update: Record<string, unknown> = {};
    if (typeof body.name === "string" && body.name.trim()) {
      update.name = titleCase(body.name.trim());
    }
    if (body.add && typeof body.add === "string") {
      update.$addToSet = { trackIds: body.add };
    }
    const removeIds = Array.isArray(body.remove)
      ? body.remove.filter((v: unknown): v is string => typeof v === "string")
      : typeof body.remove === "string"
        ? [body.remove]
        : [];
    if (removeIds.length > 0) {
      const playlist = await Playlist.findById(id)
        .select("_id trackIds trackParents __v")
        .lean();
      if (!playlist) {
        return NextResponse.json({ error: "Not found" }, { status: 404 });
      }

      const removeSet = new Set(removeIds);
      const parents = normalizeTrackParents(playlist.trackParents);
      parents.forEach((parentId, childId) => {
        if (removeSet.has(childId) || removeSet.has(parentId)) {
          parents.delete(childId);
        }
      });

      const versionFilter =
        typeof playlist.__v === "number"
          ? { __v: playlist.__v }
          : { __v: { $exists: false } };
      const updatedPlaylist = await Playlist.findOneAndUpdate(
        { _id: id, ...versionFilter },
        {
          $pull: { trackIds: { $in: removeIds } },
          $set: { trackParents: serializeTrackParents(parents) },
          $inc: { __v: 1 },
        },
        { new: true }
      ).lean();
      if (!updatedPlaylist) {
        return NextResponse.json(
          { error: "Playlist changed while removing the track. Refresh and try again." },
          { status: 409 }
        );
      }
      return NextResponse.json({ playlist: updatedPlaylist });
    }
    if ("bpmMin" in body || "bpmMax" in body) {
      const min = body.bpmMin != null ? Number(body.bpmMin) : null;
      const max = body.bpmMax != null ? Number(body.bpmMax) : null;
      if (min == null && max == null) {
        update.$unset = { bpmMin: "", bpmMax: "" };
        update.autoSort = false;
      } else if (
        min == null ||
        max == null ||
        !Number.isFinite(min) ||
        !Number.isFinite(max) ||
        min < 1 ||
        max > 400 ||
        min >= max
      ) {
        return NextResponse.json(
          { error: "Invalid BPM range" },
          { status: 400 }
        );
      } else {
        update.bpmMin = min;
        update.bpmMax = max;
        update.autoSort = true;
      }
    }
    if (Object.keys(update).length === 0) {
      return NextResponse.json({ error: "Nothing to update" }, { status: 400 });
    }

    update.$inc = { __v: 1 };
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
    const session = await getSessionUser();
    await connectDB();
    const { id } = await ctx.params;

    const existing = await Playlist.findById(id).select("ownerId").lean();
    if (!existing) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    const canModify =
      session?.role === "super-admin" ||
      (session != null && String(existing.ownerId ?? "") === session.id);
    if (!canModify) {
      return NextResponse.json(
        { error: "Only the owner or an admin can delete this playlist" },
        { status: 403 }
      );
    }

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
