import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Track } from "@/lib/models/track";
import { User } from "@/lib/models/user";
import { getSessionUser } from "@/lib/auth";
import { getReadSasUrl } from "@/lib/azure";
import { titleCase, upperCase, normalizeBpm } from "@/lib/format";

export async function GET(req: NextRequest) {
  try {
    await connectDB();
    const { searchParams } = new URL(req.url);
    const sort = searchParams.get("sort") ?? "-createdAt";

    const tracks = await Track.find({})
      .sort(sort)
      .lean();

    const result = tracks.map((t) => ({
      ...t,
      playUrl: t.blobName ? getReadSasUrl(t.blobName) : null,
    }));

    return NextResponse.json({ tracks: result });
  } catch (err) {
    console.error("GET /api/tracks failed:", err);
    return NextResponse.json(
      { error: "Failed to fetch tracks" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    await connectDB();
    const body = await req.json();

    // Attribute the upload to the logged-in artist; default the artist name
    // to their profile name when they didn't type one.
    const session = await getSessionUser();
    let uploader: { _id: unknown; djName?: string } | null = null;
    if (session) {
      uploader = await User.findById(session.id).select("djName").lean();
    }
    const artist =
      (body.artist ? titleCase(String(body.artist)) : "") ||
      (uploader?.djName ? titleCase(String(uploader.djName)) : "");

    const track = await Track.create({
      title: body.title ? titleCase(String(body.title)) : body.title,
      artist: artist || undefined,
      bpm: body.bpm ? normalizeBpm(Number(body.bpm)) : undefined,
      key: body.key ? upperCase(String(body.key)) : body.key,
      duration: body.duration ? Number(body.duration) : undefined,
      fileName: body.fileName,
      mimeType: body.mimeType,
      fileSize: body.fileSize ? Number(body.fileSize) : undefined,
      blobName: body.blobName,
      blobUrl: body.blobUrl,
      uploaderId: uploader ? uploader._id : undefined,
    });

    return NextResponse.json({ track }, { status: 201 });
  } catch (err) {
    console.error("POST /api/tracks failed:", err);
    return NextResponse.json(
      { error: "Failed to create track" },
      { status: 500 }
    );
  }
}
