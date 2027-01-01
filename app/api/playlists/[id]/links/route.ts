import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Playlist } from "@/lib/models/playlist";
import {
  normalizeTrackParents,
  serializeTrackParents,
} from "@/lib/playlist-track-parents";
import {
  applyGlobalTrackLinks,
  conflictingGlobalParents,
  wouldCreateGlobalCycle,
} from "@/lib/track-links";

type Ctx = { params: Promise<{ id: string }> };
type LinkAction = "link" | "unlink";

export async function POST(req: NextRequest, ctx: Ctx) {
  try {
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
    }

    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
    }

    const payload = body as Record<string, unknown>;
    const { parentId, childIds, action } = payload;
    if (
      typeof parentId !== "string" ||
      !mongoose.isValidObjectId(parentId) ||
      !Array.isArray(childIds) ||
      childIds.length === 0 ||
      !childIds.every((id): id is string => typeof id === "string" && mongoose.isValidObjectId(id)) ||
      new Set(childIds).size !== childIds.length ||
      childIds.includes(parentId) ||
      (action !== "link" && action !== "unlink")
    ) {
      return NextResponse.json({ error: "Invalid track link selection" }, { status: 400 });
    }

    await connectDB();
    const { id } = await ctx.params;
    const playlist = await Playlist.findById(id)
      .select("_id trackIds trackParents __v")
      .lean();
    if (!playlist) {
      return NextResponse.json({ error: "Playlist not found" }, { status: 404 });
    }

    const playlistTrackIds = new Set(playlist.trackIds.map((trackId: unknown) => String(trackId)));
    if (
      !playlistTrackIds.has(parentId) ||
      childIds.some((childId) => !playlistTrackIds.has(childId))
    ) {
      return NextResponse.json(
        { error: "The parent and children must all belong to this playlist" },
        { status: 409 }
      );
    }

    // Global links drive auto-sort grouping — enforce the same rules here.
    if (action === "link") {
      const conflicts = await conflictingGlobalParents(childIds, parentId);
      if (conflicts.length > 0) {
        return NextResponse.json(
          { error: "A track can have only one parent. Unlink it first." },
          { status: 409 }
        );
      }
      for (const childId of childIds) {
        if (await wouldCreateGlobalCycle(parentId, childId)) {
          return NextResponse.json(
            { error: "This link would create a cycle." },
            { status: 409 }
          );
        }
      }
    }

    const parents = normalizeTrackParents(playlist.trackParents);
    if (action === "link") {
      for (const childId of childIds) {
        const existingParentId = parents.get(childId);
        if (existingParentId && existingParentId !== parentId) {
          return NextResponse.json(
            { error: "A track can have only one parent in this playlist. Unlink it first." },
            { status: 409 }
          );
        }

        const ancestors = new Set<string>();
        let ancestorId: string | undefined = parentId;
        while (ancestorId) {
          if (ancestorId === childId || ancestors.has(ancestorId)) {
            return NextResponse.json(
              { error: "This link would create a cycle in the playlist hierarchy." },
              { status: 409 }
            );
          }
          ancestors.add(ancestorId);
          ancestorId = parents.get(ancestorId);
        }
      }
      childIds.forEach((childId) => parents.set(childId, parentId));
    } else {
      if (childIds.some((childId) => parents.get(childId) !== parentId)) {
        return NextResponse.json(
          { error: "Only direct children of the selected parent can be unlinked." },
          { status: 409 }
        );
      }
      childIds.forEach((childId) => parents.delete(childId));
    }

    const versionFilter =
      typeof playlist.__v === "number"
        ? { __v: playlist.__v }
        : { __v: { $exists: false } };
    const result = await Playlist.updateOne(
      { _id: id, ...versionFilter },
      {
        $set: { trackParents: serializeTrackParents(parents) },
        $inc: { __v: 1 },
      }
    );
    if (result.matchedCount !== 1) {
      return NextResponse.json(
        { error: "Playlist changed while linking tracks. Refresh and try again." },
        { status: 409 }
      );
    }

    // Mirror the link globally on the tracks so auto-sort keeps groups together.
    try {
      await applyGlobalTrackLinks(parentId, childIds, action);
    } catch (err) {
      console.error("Global track link sync failed:", err);
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("POST /api/playlists/[id]/links failed:", err);
    return NextResponse.json(
      { error: "Failed to update playlist track links" },
      { status: 500 }
    );
  }
}
