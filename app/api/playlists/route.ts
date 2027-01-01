import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Playlist } from "@/lib/models/playlist";
import { getSessionUser } from "@/lib/auth";
import { titleCase } from "@/lib/format";

export async function GET() {
  try {
    await connectDB();
    const playlists = await Playlist.find({})
      .sort("-createdAt")
      .select("name trackIds createdAt autoSort bpmMin bpmMax ownerId")
      .lean();

    return NextResponse.json({
      playlists: playlists.map((p) => ({
        _id: p._id,
        name: p.name,
        trackCount: p.trackIds.length,
        autoSort: !!p.autoSort,
        bpmMin: p.bpmMin ?? null,
        bpmMax: p.bpmMax ?? null,
        ownerId: p.ownerId ? String(p.ownerId) : null,
        trackIds: p.trackIds.map((t: unknown) => String(t)),
        createdAt: p.createdAt,
      })),
    });
  } catch (err) {
    console.error("GET /api/playlists failed:", err);
    return NextResponse.json(
      { error: "Failed to fetch playlists" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json(
        { error: "Log in to create playlists" },
        { status: 401 }
      );
    }
    await connectDB();
    const body = await req.json();
    const name = body.name ? titleCase(String(body.name).trim()) : "";
    const bpmMin = body.bpmMin != null ? Number(body.bpmMin) : null;
    const bpmMax = body.bpmMax != null ? Number(body.bpmMax) : null;
    const hasRange =
      bpmMin != null && bpmMax != null && Number.isFinite(bpmMin) && Number.isFinite(bpmMax);
    if (
      !hasRange ||
      bpmMin! < 1 ||
      bpmMax! > 400 ||
      bpmMin! >= bpmMax!
    ) {
      return NextResponse.json(
        { error: "A valid BPM range is required (min < max, 1-400)" },
        { status: 400 }
      );
    }
    if (!name) {
      return NextResponse.json({ error: "Name is required" }, { status: 400 });
    }
    const playlist = await Playlist.create({
      name,
      ownerId: session.id,
      ...(hasRange ? { bpmMin: bpmMin!, bpmMax: bpmMax!, autoSort: true } : {}),
    });
    return NextResponse.json({ playlist }, { status: 201 });
  } catch (err) {
    console.error("POST /api/playlists failed:", err);
    return NextResponse.json(
      { error: "Failed to create playlist" },
      { status: 500 }
    );
  }
}
