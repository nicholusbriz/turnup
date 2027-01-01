import { NextRequest, NextResponse } from "next/server";
import { removeDownload, resolveActor } from "@/lib/downloads";

type Ctx = { params: Promise<{ id: string }> };

// Called by the client when the file fetch fails after a download URL was
// issued, so the failed attempt does not count against the quota.
export async function POST(_req: NextRequest, ctx: Ctx) {
  try {
    const { id } = await ctx.params;
    const actor = await resolveActor();
    await removeDownload(actor, id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("POST /api/tracks/[id]/download/refund failed:", err);
    return NextResponse.json({ error: "Refund failed" }, { status: 500 });
  }
}
