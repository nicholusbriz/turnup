import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Playlist } from "@/lib/models/playlist";
import { Track } from "@/lib/models/track";

type RangePlaylist = {
  _id: unknown;
  name: string;
  bpmMin: unknown;
  bpmMax: unknown;
};

const inRange = (bpm: number, p: RangePlaylist) =>
  bpm >= Number(p.bpmMin) && bpm < Number(p.bpmMax);

// Populates every playlist that has a BPM range (bpmMin/bpmMax) with the
// library tracks whose BPM falls inside it. Re-running re-syncs membership.
// Linked tracks (parentTrackId) follow their root parent's folder when their
// own BPM is inside that folder's range; otherwise the link is removed and
// the track is filed by its own BPM.
export async function POST(req: NextRequest) {
  try {
    await connectDB();

    const body = await req.json().catch(() => ({}));
    const playlistId = typeof body.playlistId === "string" ? body.playlistId : null;

    const rangePlaylists = (await Playlist.find({
      bpmMin: { $exists: true, $ne: null },
      bpmMax: { $exists: true, $ne: null },
      ...(playlistId ? { _id: playlistId } : {}),
    })
      .select("_id name bpmMin bpmMax")
      .lean()) as RangePlaylist[];

    if (rangePlaylists.length === 0) {
      return NextResponse.json(
        { error: "No BPM-range playlists found. Create one with a BPM range first." },
        { status: 400 }
      );
    }

    const tracks = await Track.find({ bpm: { $gt: 0 } })
      .select("_id bpm parentTrackId")
      .lean();

    const byId = new Map(tracks.map((t) => [String(t._id), t]));

    // Each track's "home" folder by its own BPM (half-open [min, max)).
    const homeOf = new Map<string, RangePlaylist | null>();
    for (const t of tracks) {
      const bpm = Number(t.bpm);
      homeOf.set(
        String(t._id),
        Number.isFinite(bpm)
          ? rangePlaylists.find((p) => inRange(bpm, p)) ?? null
          : null
      );
    }

    // Global parent links — only when the parent is also a BPM-known track.
    const parentOf = new Map<string, string>();
    tracks.forEach((t) => {
      if (t.parentTrackId) {
        const pid = String(t.parentTrackId);
        if (byId.has(pid)) parentOf.set(String(t._id), pid);
      }
    });

    const rootOf = (id: string): string => {
      let cur = id;
      const seen = new Set<string>();
      while (parentOf.has(cur) && !seen.has(cur)) {
        seen.add(cur);
        cur = parentOf.get(cur)!;
      }
      return cur;
    };

    // Assign every track to a playlist.
    const assign = new Map<string, RangePlaylist | null>();
    const unlinkIds: string[] = [];
    for (const t of tracks) {
      const id = String(t._id);
      const bpm = Number(t.bpm);
      const pid = parentOf.get(id);
      const home = homeOf.get(id) ?? null;

      if (!pid) {
        assign.set(id, home);
        continue;
      }

      const target = homeOf.get(rootOf(id)) ?? null;
      if (target && Number.isFinite(bpm) && inRange(bpm, target)) {
        // Inside the parent's folder range — follow the group.
        assign.set(id, target);
      } else if (target) {
        // Outside the parent's folder range — auto-unlink, file by own BPM.
        unlinkIds.push(id);
        assign.set(id, home);
      } else {
        // Parent has no folder — keep the link, file by own BPM.
        assign.set(id, home);
      }
    }

    // Group assignments into playlist membership.
    const membersByPlaylist = new Map<string, string[]>();
    const filedTrackIds = new Set<string>();
    for (const p of rangePlaylists) {
      membersByPlaylist.set(String(p._id), []);
    }
    for (const [trackId, p] of assign) {
      if (!p) continue;
      const key = String(p._id);
      membersByPlaylist.get(key)!.push(trackId);
      filedTrackIds.add(trackId);
    }

    // Auto-unlink out-of-range children.
    if (unlinkIds.length > 0) {
      await Track.updateMany(
        { _id: { $in: unlinkIds } },
        { $set: { parentTrackId: null } }
      );
    }

    const results: { name: string; count: number }[] = [];
    for (const p of rangePlaylists) {
      const memberIds = membersByPlaylist.get(String(p._id))!;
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
      unlinkedTracks: unlinkIds.length,
    });
  } catch (err) {
    console.error("POST /api/playlists/auto-sort failed:", err);
    return NextResponse.json(
      { error: "Failed to auto-sort tracks" },
      { status: 500 }
    );
  }
}
