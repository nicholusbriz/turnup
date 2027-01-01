import { cookies } from "next/headers";
import { randomUUID } from "crypto";
import { connectDB } from "@/lib/mongodb";
import { DownloadLog } from "@/lib/models/download-log";
import { DownloadSettings } from "@/lib/models/download-settings";
import { User } from "@/lib/models/user";
import { getSessionUser, type SessionUser } from "@/lib/auth";

export const GUEST_COOKIE = "atbriz_guest";

export type DownloadActor =
  | { type: "user"; user: SessionUser & { verified: boolean } }
  | { type: "guest"; guestId: string; isNew: boolean };

export type DownloadSettingsShape = {
  guestLimit: number | null;
  userLimit: number | null;
  requireVerifiedForBulk: boolean;
};

/** Fetch (or create) the singleton settings document. */
export async function getSettings(): Promise<DownloadSettingsShape> {
  await connectDB();
  let doc = await DownloadSettings.findOne().lean();
  if (!doc) {
    doc = await DownloadSettings.create({
      guestLimit: 5,
      userLimit: null,
      requireVerifiedForBulk: true,
    }).then((d) => d.toObject());
  }
  return {
    guestLimit: doc.guestLimit ?? null,
    userLimit: doc.userLimit ?? null,
    requireVerifiedForBulk: doc.requireVerifiedForBulk ?? true,
  };
}

/** Resolve who is downloading: logged-in user or anonymous guest. */
export async function resolveActor(): Promise<DownloadActor> {
  const session = await getSessionUser();
  if (session) {
    await connectDB();
    const u = await User.findById(session.id).select("verified").lean();
    return {
      type: "user",
      user: { ...session, verified: Boolean(u?.verified) },
    };
  }
  const store = await cookies();
  const existing = store.get(GUEST_COOKIE)?.value;
  return {
    type: "guest",
    guestId: existing || randomUUID(),
    isNew: !existing,
  };
}

export async function countDownloads(actor: DownloadActor): Promise<number> {
  await connectDB();
  return DownloadLog.countDocuments(
    actor.type === "user" ? { userId: actor.user.id } : { guestId: actor.guestId }
  );
}

/**
 * Check whether `count` downloads are allowed for this actor.
 * Returns remaining allowance info or an error reason.
 */
export async function checkQuota(
  actor: DownloadActor,
  count: number
): Promise<
  | { ok: true; limit: number | null; used: number; remaining: number | null }
  | { ok: false; reason: "limit" | "login-required" | "unverified"; used: number; limit: number | null }
> {
  // Verified users are never quota-limited.
  if (actor.type === "user" && actor.user.verified) {
    const used = await countDownloads(actor);
    return { ok: true, limit: null, used, remaining: null };
  }

  const settings = await getSettings();
  const limit = actor.type === "user" ? settings.userLimit : settings.guestLimit;

  if (actor.type === "guest" && limit === 0) {
    return { ok: false, reason: "login-required", used: 0, limit };
  }

  const used = await countDownloads(actor);
  if (limit != null && used + count > limit) {
    return { ok: false, reason: "limit", used, limit };
  }
  return {
    ok: true,
    limit,
    used,
    remaining: limit == null ? null : Math.max(0, limit - used - count),
  };
}

/** Bulk ("download all") requires a verified logged-in account when enabled. */
export async function checkBulkAllowed(
  actor: DownloadActor
): Promise<{ ok: true } | { ok: false; reason: "login-required" | "unverified" }> {
  const settings = await getSettings();
  if (actor.type === "guest") return { ok: false, reason: "login-required" };
  if (settings.requireVerifiedForBulk && !actor.user.verified) {
    return { ok: false, reason: "unverified" };
  }
  return { ok: true };
}

/** Remove the most recent log entry for this actor+track (failed fetch refund). */
export async function removeDownload(actor: DownloadActor, trackId: string) {
  await connectDB();
  const filter =
    actor.type === "user"
      ? { actorType: "user" as const, userId: actor.user.id, trackId }
      : { actorType: "guest" as const, guestId: actor.guestId, trackId };
  await DownloadLog.findOneAndDelete(filter, { sort: { createdAt: -1 } });
}

export async function logDownloads(
  actor: DownloadActor,
  trackIds: string[],
  opts: { playlistId?: string; bulk?: boolean } = {}
) {
  if (trackIds.length === 0) return;
  await connectDB();
  const base =
    actor.type === "user"
      ? { actorType: "user" as const, userId: actor.user.id }
      : { actorType: "guest" as const, guestId: actor.guestId };
  await DownloadLog.insertMany(
    trackIds.map((trackId) => ({
      ...base,
      trackId,
      playlistId: opts.playlistId,
      bulk: opts.bulk ?? false,
    }))
  );
}
