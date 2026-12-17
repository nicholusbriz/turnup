import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/mongodb";
import { Track } from "@/lib/models/track";

export async function POST(req: NextRequest) {
  try {
    await connectDB();
    const body = await req.json().catch(() => ({}));
    const ids: string[] = Array.isArray(body.ids) ? body.ids : [];
    const action = body.action === "unlink" ? "unlink" : "link";

    const unique = [...new Set(ids.filter((id) => mongoose.isValidObjectId(id)))];
    if (unique.length < 2) {
      return NextResponse.json({ error: "Need at least 2 tracks" }, { status: 400 });
    }

    const ops = [];
    for (let i = 0; i < unique.length; i++) {
      for (let j = i + 1; j < unique.length; j++) {
        const a = unique[i];
        const b = unique[j];
        const op =
          action === "link"
            ? { $addToSet: { linkedIds: b } }
            : { $pull: { linkedIds: b } };
        const opRev =
          action === "link"
            ? { $addToSet: { linkedIds: a } }
            : { $pull: { linkedIds: a } };
        ops.push(
          { updateOne: { filter: { _id: a }, update: op } },
          { updateOne: { filter: { _id: b }, update: opRev } }
        );
      }
    }

    await Track.bulkWrite(ops);
    return NextResponse.json({ ok: true, linked: unique.length });
  } catch (err) {
    console.error("POST /api/tracks/link failed:", err);
    return NextResponse.json(
      { error: "Failed to update links" },
      { status: 500 }
    );
  }
}
