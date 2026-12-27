import { connectDB } from "@/lib/mongodb";
import { Track } from "@/lib/models/track";

export type TrackLinkAction = "link" | "unlink";

// Children that already have a different global parent.
export async function conflictingGlobalParents(
  childIds: string[],
  parentId: string
): Promise<string[]> {
  const docs = await Track.find({ _id: { $in: childIds } })
    .select("parentTrackId")
    .lean();
  return docs
    .filter(
      (d) => d.parentTrackId && String(d.parentTrackId) !== parentId
    )
    .map((d) => String(d._id));
}

// True if making childId a child of parentId would create a cycle.
export async function wouldCreateGlobalCycle(
  parentId: string,
  childId: string
): Promise<boolean> {
  let current: string | null = parentId;
  const seen = new Set<string>();
  while (current) {
    if (current === childId || seen.has(current)) return true;
    seen.add(current);
    const doc = (await Track.findById(current)
      .select("parentTrackId")
      .lean()) as { parentTrackId?: unknown } | null;
    current = doc?.parentTrackId ? String(doc.parentTrackId) : null;
  }
  return false;
}

// Write (or clear) the global parentTrackId on child tracks.
export async function applyGlobalTrackLinks(
  parentId: string,
  childIds: string[],
  action: TrackLinkAction
) {
  await connectDB();
  if (action === "link") {
    await Track.updateMany(
      {
        _id: { $in: childIds },
        $or: [{ parentTrackId: null }, { parentTrackId: parentId }],
      },
      { $set: { parentTrackId: parentId } }
    );
  } else {
    await Track.updateMany(
      { _id: { $in: childIds }, parentTrackId: parentId },
      { $set: { parentTrackId: null } }
    );
  }
}
