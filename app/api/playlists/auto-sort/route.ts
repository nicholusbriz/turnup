import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Playlist } from "@/lib/models/playlist";
import { Track } from "@/lib/models/track";

// Populates every playlist that has a BPM range (bpmMin/bpmMax) with the
// library tracks whose BPM falls inside it. Re-running re-syncs membership.
export async function POST(req: NextRequest) {
  try {
    await connectDB();

    const body = await req.json().catch(() => ({}));
    const playlistId = typeof body.playlistId === "string" ? body.playlistId : null;

    const rangePlaylists = await Playlist.find({
      bpmMin: { $exists: true, $ne: null },
      bpmMax: { $exists: true, $ne: null },
      ...(playlistId ? { _id: playlistId } : {}),
    })
      .select("_id name bpmMin bpmMax")
      .lean();

    if (rangePlaylists.length === 0) {
      return NextResponse.json(
        { error: "No BPM-range playlists found. Create one with a BPM range first." },
        { status: 400 }
      );
    }

    const tracks = await Track.find({ bpm: { $gt: 0 } })
      .select("_id bpm")
      .lean();

    const results: { name: string; count: number }[] = [];
    const filedTrackIds = new Set<string>();

    for (const p of rangePlaylists) {
      const min = Number(p.bpmMin);
      const max = Number(p.bpmMax);
      const memberIds = tracks
        .filter((t) => {
          const bpm = Number(t.bpm);
          // Half-open range [min, max): boundary BPMs go to the higher playlist
          return Number.isFinite(bpm) && bpm >= min && bpm < max;
        })
        .map((t) => String(t._id));

      memberIds.forEach((id) => filedTrackIds.add(id));

      await Playlist.findByIdAndUpdate(p._id, {
        $set: { trackIds: memberIds, autoSort: true },
        $inc: { __v: 1 },
      });
      results.push({ name: p.name, count: memberIds.length });
    }

    return NextResponse.json({
      ok: true,
      playlists: results,
      totalTracksWithBpm: tracks.length,
      unfiledTracks: tracks.length - filedTrackIds.size,
    });
  } catch (err) {
    console.error("POST /api/playlists/auto-sort failed:", err);
    return NextResponse.json(
      { error: "Failed to auto-sort tracks" },
      { status: 500 }
    );
  }
}
