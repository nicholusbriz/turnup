
import { connection, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { getSessionUser } from "@/lib/auth";
import { DownloadLog } from "@/lib/models/download-log";

export async function GET() {
  await connection();
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (session.role !== "super-admin") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    await connectDB();
    const guests = await DownloadLog.aggregate<{
      _id: string;
      downloads: number;
      lastDownload: Date;
    }>([
      { $match: { actorType: "guest", guestId: { $ne: null } } },
      {
        $group: {
          _id: "$guestId",
          downloads: { $sum: 1 },
          lastDownload: { $max: "$createdAt" },
        },
      },
      { $sort: { lastDownload: -1 } },
      { $limit: 200 },
    ]);

    return NextResponse.json({
      guests: guests.map((g) => ({
        guestId: g._id,
        downloads: g.downloads,
        lastDownload: g.lastDownload,
      })),
    });
  } catch (err) {
    console.error("GET /api/admin/download-guests failed:", err);
    return NextResponse.json({ error: "Failed to load guests" }, { status: 500 });
  }
}
