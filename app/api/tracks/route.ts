import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Track } from "@/lib/models/track";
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

    const track = await Track.create({
      title: body.title ? titleCase(String(body.title)) : body.title,
      artist: body.artist ? titleCase(String(body.artist)) : body.artist,
      bpm: body.bpm ? normalizeBpm(Number(body.bpm)) : undefined,
      key: body.key ? upperCase(String(body.key)) : body.key,
      duration: body.duration ? Number(body.duration) : undefined,
      fileName: body.fileName,
      mimeType: body.mimeType,
      fileSize: body.fileSize ? Number(body.fileSize) : undefined,
      blobName: body.blobName,
      blobUrl: body.blobUrl,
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
