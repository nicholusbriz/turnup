import { NextRequest, NextResponse } from "next/server";
import { getUploadSasUrl } from "@/lib/azure";
import { normalizeBpm, titleCase } from "@/lib/format";

export async function POST(req: NextRequest) {
  try {
    const { fileName, bpm, key, title, artist } = await req.json();

    if (!fileName || typeof fileName !== "string") {
      return NextResponse.json(
        { error: "fileName is required" },
        { status: 400 }
      );
    }

    const ext = fileName.includes(".")
      ? fileName.slice(fileName.lastIndexOf("."))
      : "";

    // Display name: BPM_Key_Title_Artist (falls back to original name)
    const bpmLabel = bpm ? normalizeBpm(Number(bpm)) : null;
    const base = [
      bpmLabel,
      key ? String(key).toUpperCase() : null,
      title ? titleCase(String(title)) : null,
      artist ? titleCase(String(artist)) : null,
    ]
      .filter((p) => p != null && String(p).trim() !== "")
      .map((p) => String(p).trim())
      .join("_");

    const displayName = base
      ? `${base.replace(/[^\w\- ]+/g, "_")}${ext}`
      : fileName;

    const safeName = displayName.replace(/[^\w.\-() ]+/g, "_");
    const blobName = `${Date.now()}-${safeName}`;

    const { uploadUrl, blobUrl } = getUploadSasUrl(blobName);

    return NextResponse.json({ uploadUrl, blobUrl, blobName, displayName });
  } catch (err) {
    console.error("POST /api/upload-sas failed:", err);
    return NextResponse.json(
      { error: "Failed to generate upload URL" },
      { status: 500 }
    );
  }
}
