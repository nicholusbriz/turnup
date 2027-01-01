import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Track } from "@/lib/models/track";
import { deleteBlob } from "@/lib/azure";
import { titleCase, upperCase, normalizeBpm } from "@/lib/format";
import { getSessionUser } from "@/lib/auth";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    await connectDB();
    const { id } = await params;
    const existing = await Track.findById(id).select("blobName").lean();
    const text = await req.text();
    const body = text ? JSON.parse(text) : {};

    const update: Record<string, unknown> = {};
    if (body.title) update.title = titleCase(String(body.title));
    if (body.artist !== undefined) update.artist = titleCase(String(body.artist));
    if (body.bpm) update.bpm = normalizeBpm(Number(body.bpm));
    if (body.key !== undefined) update.key = upperCase(String(body.key));
    if (body.blobName !== undefined) update.blobName = body.blobName;
    if (body.blobUrl !== undefined) update.blobUrl = body.blobUrl;
    if (body.fileName !== undefined) update.fileName = body.fileName;
    if (body.mimeType !== undefined) update.mimeType = body.mimeType;
    if (body.fileSize) update.fileSize = Number(body.fileSize);
    if (body.duration) update.duration = Number(body.duration);
    if (typeof body.featured === "boolean") {
      const session = await getSessionUser();
      if (session?.role !== "super-admin") {
        return NextResponse.json(
          { error: "Only admins can feature tracks" },
          { status: 403 }
        );
      }
      update.featured = body.featured;
      update.featuredAt = body.featured ? new Date() : null;
    }

    const track = await Track.findByIdAndUpdate(id, update, {
      returnDocument: "after",
    });

    if (!track) {
      return NextResponse.json({ error: "Track not found" }, { status: 404 });
    }

    // Audio was replaced — remove the old blob so it isn't orphaned storage.
    if (
      update.blobName &&
      existing?.blobName &&
      existing.blobName !== update.blobName
    ) {
      try {
        await deleteBlob(existing.blobName);
      } catch (err) {
        console.error("Old blob delete failed:", err);
      }
    }

    return NextResponse.json({ track });
  } catch (err) {
    console.error("PATCH /api/tracks/[id] failed:", err);
    return NextResponse.json(
      { error: "Failed to update track" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest, { params }: Params) {
  try {
    await connectDB();
    const { id } = await params;
    const mode = new URL(req.url).searchParams.get("mode") ?? "all";

    const track = await Track.findById(id);
    if (!track) {
      return NextResponse.json({ error: "Track not found" }, { status: 404 });
    }

    if (track.blobName) {
      try {
        await deleteBlob(track.blobName);
      } catch (err) {
        console.error("Blob delete failed:", err);
      }
    }

    if (mode === "all") {
      await Track.findByIdAndDelete(id);
    } else {
      // "track" mode: remove the audio file, keep the details record
      await Track.findByIdAndUpdate(id, {
        $unset: { blobName: "", blobUrl: "", fileName: "", mimeType: "", fileSize: "", duration: "" },
      });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/tracks/[id] failed:", err);
    return NextResponse.json(
      { error: "Failed to delete track" },
      { status: 500 }
    );
  }
}
