
import { connection, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { getSessionUser } from "@/lib/auth";
import { User } from "@/lib/models/user";
import { DownloadLog } from "@/lib/models/download-log";

export async function GET() {
  await connection();
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.role !== "super-admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await connectDB();
  const [users, counts] = await Promise.all([
    User.find()
      .select("email djName whatsapp role verified createdAt")
      .populate("role", "name")
      .sort({ createdAt: -1 })
      .lean(),
    DownloadLog.aggregate<{ _id: unknown; count: number }>([
      { $match: { actorType: "user", userId: { $ne: null } } },
      { $group: { _id: "$userId", count: { $sum: 1 } } },
    ]),
  ]);
  const countByUser = new Map(
    counts.map((c) => [String(c._id), c.count])
  );

  return NextResponse.json({
    users: users.map((u) => ({
      id: String(u._id),
      email: u.email,
      djName: u.djName ?? "",
      whatsapp: u.whatsapp ?? "",
      verified: Boolean(u.verified),
      downloads: countByUser.get(String(u._id)) ?? 0,
      role:
        typeof u.role === "object" && u.role !== null && "name" in u.role
          ? String((u.role as { name: string }).name)
          : "user",
      createdAt: u.createdAt,
    })),
  });
}
