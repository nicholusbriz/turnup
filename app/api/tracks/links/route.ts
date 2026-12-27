import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { getSessionUser } from "@/lib/auth";
import { Track } from "@/lib/models/track";
import {
  applyGlobalTrackLinks,
  conflictingGlobalParents,
  wouldCreateGlobalCycle,
} from "@/lib/track-links";

type LinkAction = "link" | "unlink";

// Global parent/child track links — applies across every playlist and drives
// auto-sort grouping. First id in childIds context is the parent.
export async function POST(req: NextRequest) {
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

    const { parentId, childIds, action } = body as Record<string, unknown>;
    if (
      typeof parentId !== "string" ||
      !mongoose.isValidObjectId(parentId) ||
      !Array.isArray(childIds) ||
      childIds.length === 0 ||
      !childIds.every(
        (id): id is string => typeof id === "string" && mongoose.isValidObjectId(id)
      ) ||
      new Set(childIds).size !== childIds.length ||
      childIds.includes(parentId) ||
      (action !== "link" && action !== "unlink")
    ) {
      return NextResponse.json({ error: "Invalid track link selection" }, { status: 400 });
    }

    const session = await getSessionUser();
    if (session?.role !== "super-admin") {
      return NextResponse.json(
        { error: "Only admins can link tracks" },
        { status: 403 }
      );
    }

    await connectDB();
    const parent = await Track.findById(parentId).select("_id").lean();
    if (!parent) {
      return NextResponse.json({ error: "Parent track not found" }, { status: 404 });
    }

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

    await applyGlobalTrackLinks(parentId, childIds, action as LinkAction);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("POST /api/tracks/links failed:", err);
    return NextResponse.json(
      { error: "Failed to update track links" },
      { status: 500 }
    );
  }
}
