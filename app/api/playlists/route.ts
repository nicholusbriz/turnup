import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Playlist } from "@/lib/models/playlist";
import { titleCase } from "@/lib/format";

export async function GET() {
  try {
    await connectDB();
    const playlists = await Playlist.find({})
      .sort("-createdAt")
      .select("name trackIds createdAt")
      .lean();

    return NextResponse.json({
      playlists: playlists.map((p) => ({
        _id: p._id,
        name: p.name,
        trackCount: p.trackIds.length,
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
    await connectDB();
    const body = await req.json();
    const name = body.name ? titleCase(String(body.name).trim()) : "";
    if (!name) {
      return NextResponse.json({ error: "Name is required" }, { status: 400 });
    }
    const playlist = await Playlist.create({ name });
    return NextResponse.json({ playlist }, { status: 201 });
  } catch (err) {
    console.error("POST /api/playlists failed:", err);
    return NextResponse.json(
      { error: "Failed to create playlist" },
      { status: 500 }
    );
  }
}
