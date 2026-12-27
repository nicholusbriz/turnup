
import { connection, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { getSessionUser } from "@/lib/auth";
import { User } from "@/lib/models/user";
import { Track } from "@/lib/models/track";
import { titleCase } from "@/lib/format";

export async function GET() {
  await connection();
  const user = await getSessionUser();
  return NextResponse.json({ user });
}

// Update own artist profile (djName, bio, genre, location, whatsapp).
export async function PATCH(req: Request) {
  await connection();
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const updates: Record<string, string> = {};
  for (const field of ["djName", "bio", "genre", "location", "whatsapp"] as const) {
    if (typeof body[field] === "string") {
      updates[field] = body[field].trim().slice(0, field === "bio" ? 1000 : 120);
    }
  }
  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: "Nothing to update" }, { status: 400 });
  }

  await connectDB();
  const before = await User.findById(session.id).select("djName").lean();
  const oldName = (before?.djName ?? "").trim();

  const user = await User.findByIdAndUpdate(session.id, { $set: updates }, { new: true })
    .select("email djName whatsapp bio genre location verified role createdAt")
    .populate("role", "name")
    .lean();
  if (!user) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  // Keep track artist labels in sync: when the artist name changes, rewrite
  // the artist text on their tracks that matched the old name (or were blank).
  const newName = (user.djName ?? "").trim();
  if (updates.djName !== undefined && newName && newName !== oldName) {
    const or: Record<string, unknown>[] = [{ artist: "" }, { artist: { $exists: false } }];
    for (const variant of new Set([oldName, titleCase(oldName)])) {
      if (variant) or.push({ artist: variant });
    }
    await Track.updateMany(
      { uploaderId: user._id, $or: or },
      { $set: { artist: titleCase(newName) } }
    );
  }

  const roleName =
    typeof user.role === "object" && user.role !== null && "name" in user.role
      ? String((user.role as { name: string }).name)
      : session.role;

  return NextResponse.json({
    user: {
      id: String(user._id),
      email: user.email,
      djName: user.djName ?? "",
      whatsapp: user.whatsapp ?? "",
      bio: user.bio ?? "",
      genre: user.genre ?? "",
      location: user.location ?? "",
      verified: Boolean(user.verified),
      role: roleName,
      createdAt:
        user.createdAt instanceof Date
          ? user.createdAt.toISOString()
          : user.createdAt
            ? String(user.createdAt)
            : undefined,
    },
  });
}
