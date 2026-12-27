import { connection, NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/mongodb";
import { User } from "@/lib/models/user";
import { Track } from "@/lib/models/track";

// Public artist directory: every user who has uploaded at least one track,
// with their public profile fields and track count.
export async function GET() {
  await connection();
  try {
    await connectDB();

    const uploaderIds = await Track.distinct("uploaderId", {
      uploaderId: { $ne: null },
    });
    const validIds = uploaderIds.filter((id) =>
      mongoose.Types.ObjectId.isValid(id)
    );
    if (validIds.length === 0) {
      return NextResponse.json({ artists: [] });
    }

    const [artists, counts] = await Promise.all([
      User.find({ _id: { $in: validIds } })
        .select("djName bio genre location avatarUrl verified createdAt")
        .lean(),
      Track.aggregate<{ _id: mongoose.Types.ObjectId; count: number }>([
        { $match: { uploaderId: { $in: validIds } } },
        { $group: { _id: "$uploaderId", count: { $sum: 1 } } },
      ]),
    ]);

    const countMap = new Map(counts.map((c) => [String(c._id), c.count]));

    const result = artists
      .map((a) => ({
        id: String(a._id),
        djName: a.djName || "Artist",
        bio: a.bio || "",
        genre: a.genre || "",
        location: a.location || "",
        avatarUrl: a.avatarUrl || "",
        verified: Boolean(a.verified),
        trackCount: countMap.get(String(a._id)) ?? 0,
      }))
      .filter((a) => a.trackCount > 0)
      .sort((a, b) => b.trackCount - a.trackCount || a.djName.localeCompare(b.djName));

    return NextResponse.json({ artists: result });
  } catch (err) {
    console.error("GET /api/artists failed:", err);
    return NextResponse.json(
      { error: "Failed to load artists" },
      { status: 500 }
    );
  }
}
