
import { connection, NextResponse } from "next/server";
import {
  countDownloads,
  getSettings,
  resolveActor,
} from "@/lib/downloads";

// Public endpoint: returns the current visitor's download quota status so the
// UI can show remaining downloads for guests and logged-in users alike.
export async function GET() {
  await connection();
  try {
    const actor = await resolveActor();
    const settings = await getSettings();
    const used = await countDownloads(actor);
    const isUnlimited = actor.type === "user" && actor.user.verified;
    const limit = isUnlimited
      ? null
      : actor.type === "user"
        ? settings.userLimit
        : settings.guestLimit;

    return NextResponse.json({
      mode: actor.type,
      role: actor.type === "user" ? actor.user.role : null,
      verified: actor.type === "user" ? actor.user.verified : false,
      guestLimit: settings.guestLimit,
      userLimit: settings.userLimit,
      limit,
      used,
      remaining: limit == null ? null : Math.max(0, limit - used),
    });
  } catch (err) {
    console.error("GET /api/download-status failed:", err);
    return NextResponse.json({ error: "Failed to load quota" }, { status: 500 });
  }
}
