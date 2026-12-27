import mongoose from "mongoose";
import { connectDB } from "@/lib/mongodb";
import { User } from "@/lib/models/user";
import { Track } from "@/lib/models/track";

export const ARTIST_SELECT =
  "djName bio genre location avatarUrl verified role createdAt";

export function populatedRoleName(role: unknown): string {
  if (typeof role === "object" && role !== null && "name" in role) {
    return String((role as { name: string }).name);
  }
  return "";
}

/**
 * Fetch an artist profile + the tracks their public page should show.
 * Super-admins (the platform owner) get the full catalog; every other
 * artist only sees tracks they uploaded.
 */
export async function getArtistWithTracks(id: string) {
  if (!mongoose.Types.ObjectId.isValid(id)) return null;
  await connectDB();

  const artist = await User.findById(id)
    .select(ARTIST_SELECT)
    .populate("role", "name")
    .lean();
  if (!artist) return null;

  const isAdmin = populatedRoleName(artist.role) === "super-admin";
  const raw = await Track.find(isAdmin ? {} : { uploaderId: artist._id }).lean();
  const tracks = raw.sort((a, b) => {
    const fa = a.featured ? 0 : 1;
    const fb = b.featured ? 0 : 1;
    if (fa !== fb) return fa - fb;
    const bpmA = a.bpm ?? Number.POSITIVE_INFINITY;
    const bpmB = b.bpm ?? Number.POSITIVE_INFINITY;
    if (bpmA !== bpmB) return bpmA - bpmB;
    return String(a._id).localeCompare(String(b._id));
  });

  return { artist, tracks, isAdmin };
}
