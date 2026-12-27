import { connection, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { DownloadLog } from "@/lib/models/download-log";
import { resolveActor } from "@/lib/downloads";

// Returns the current visitor's recent download history — works for both
// logged-in users and anonymous guests (via the guest cookie).
export async function GET() {
  await connection();
  try {
    await connectDB();
    const actor = await resolveActor();
    const filter =
      actor.type === "user"
        ? { actorType: "user" as const, userId: actor.user.id }
        : { actorType: "guest" as const, guestId: actor.guestId };

    const logs = await DownloadLog.find(filter)
      .sort({ createdAt: -1 })
      .limit(50)
      .populate("trackId", "title artist bpm key")
      .populate("playlistId", "name")
      .lean();

    const downloads = logs.map((l) => {
      const track = l.trackId as unknown as
        | { _id: unknown; title?: string; artist?: string; bpm?: number; key?: string }
        | null;
      const playlist = l.playlistId as unknown as { name?: string } | null;
      return {
        id: String(l._id),
        trackId: l.trackId ? String(l.trackId) : null,
        title: track?.title ?? "Unknown track",
        artist: track?.artist ?? "",
        bpm: track?.bpm ?? null,
        key: track?.key ?? null,
        playlist: playlist?.name ?? null,
        bulk: Boolean(l.bulk),
        createdAt: l.createdAt,
      };
    });

    return NextResponse.json({ mode: actor.type, downloads });
  } catch (err) {
    console.error("GET /api/downloads/mine failed:", err);
    return NextResponse.json(
      { error: "Failed to load download history" },
      { status: 500 }
    );
  }
}
