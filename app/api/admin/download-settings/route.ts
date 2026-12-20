import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { getSessionUser } from "@/lib/auth";
import { getSettings } from "@/lib/downloads";
import { DownloadSettings } from "@/lib/models/download-settings";

async function requireAdmin() {
  const session = await getSessionUser();
  if (!session) return { error: "Unauthorized", status: 401 } as const;
  if (session.role !== "super-admin") return { error: "Forbidden", status: 403 } as const;
  return { session } as const;
}

export async function GET() {
  const auth = await requireAdmin();
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const settings = await getSettings();
  return NextResponse.json({ settings });
}

export async function PUT(req: NextRequest) {
  const auth = await requireAdmin();
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await req.json().catch(() => ({}));
  const update: Record<string, unknown> = {};

  if ("guestLimit" in body) {
    const v = body.guestLimit;
    if (v === null) update.guestLimit = null;
    else {
      const n = Number(v);
      if (!Number.isFinite(n) || n < 0) {
        return NextResponse.json({ error: "guestLimit must be a number >= 0" }, { status: 400 });
      }
      update.guestLimit = Math.floor(n);
    }
  }
  if ("userLimit" in body) {
    const v = body.userLimit;
    if (v === null || v === "") update.userLimit = null;
    else {
      const n = Number(v);
      if (!Number.isFinite(n) || n < 0) {
        return NextResponse.json({ error: "userLimit must be a number >= 0" }, { status: 400 });
      }
      update.userLimit = Math.floor(n);
    }
  }
  if ("requireVerifiedForBulk" in body) {
    update.requireVerifiedForBulk = Boolean(body.requireVerifiedForBulk);
  }
  if (Object.keys(update).length === 0) {
    return NextResponse.json({ error: "Nothing to update" }, { status: 400 });
  }

  await connectDB();
  await DownloadSettings.findOneAndUpdate({}, update, { upsert: true });
  const settings = await getSettings();
  return NextResponse.json({ settings });
}
