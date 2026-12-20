import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { getSessionUser } from "@/lib/auth";
import { User } from "@/lib/models/user";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, ctx: Ctx) {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (session.role !== "super-admin") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { id } = await ctx.params;
    const body = await req.json().catch(() => ({}));
    if (typeof body.verified !== "boolean") {
      return NextResponse.json({ error: "verified (boolean) is required" }, { status: 400 });
    }

    await connectDB();
    const user = await User.findByIdAndUpdate(
      id,
      { $set: { verified: body.verified, updatedAt: new Date() } },
      { new: true }
    )
      .select("email djName verified")
      .lean();
    if (!user) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    return NextResponse.json({ user });
  } catch (err) {
    console.error("PATCH /api/users/[id] failed:", err);
    return NextResponse.json({ error: "Failed to update user" }, { status: 500 });
  }
}
