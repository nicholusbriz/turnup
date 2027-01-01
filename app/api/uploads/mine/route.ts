import { connection, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { getSessionUser } from "@/lib/auth";
import { Track } from "@/lib/models/track";
import { getReadSasUrl } from "@/lib/azure";

// Tracks uploaded by the logged-in user, newest first.
export async function GET() {
  await connection();
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    await connectDB();

    const tracks = await Track.find({ uploaderId: session.id })
      .sort({ createdAt: -1 })
      .lean();

    return NextResponse.json({
      tracks: tracks.map((t) => ({
        _id: String(t._id),
        title: t.title,
        artist: t.artist || undefined,
        bpm: t.bpm ?? undefined,
        key: t.key || undefined,
        duration: t.duration ?? undefined,
        fileName: t.fileName,
        playUrl: t.blobName ? getReadSasUrl(t.blobName) : null,
        featured: Boolean(t.featured),
        createdAt:
          t.createdAt instanceof Date
            ? t.createdAt.toISOString()
            : t.createdAt
              ? String(t.createdAt)
              : undefined,
      })),
    });
  } catch (err) {
    console.error("GET /api/uploads/mine failed:", err);
    return NextResponse.json(
      { error: "Failed to load uploads" },
      { status: 500 }
    );
  }
}
