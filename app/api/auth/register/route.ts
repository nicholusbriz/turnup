import { NextRequest, NextResponse } from "next/server";
import {
  SESSION_COOKIE,
  createSessionToken,
  registerUser,
} from "@/lib/auth";

export async function POST(req: NextRequest) {
  try {
    const { email, password, djName, whatsapp } = await req.json().catch(() => ({}));

    if (typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return NextResponse.json({ error: "A valid email is required." }, { status: 400 });
    }
    if (typeof password !== "string" || password.length < 6) {
      return NextResponse.json({ error: "Password must be at least 6 characters." }, { status: 400 });
    }
    if (typeof djName !== "string" || !djName.trim()) {
      return NextResponse.json({ error: "DJ name is required." }, { status: 400 });
    }
    if (typeof whatsapp !== "string" || !whatsapp.trim()) {
      return NextResponse.json({ error: "WhatsApp number is required." }, { status: 400 });
    }

    const user = await registerUser({
      email,
      password,
      djName,
      whatsapp,
    });

    const token = await createSessionToken(user.id, user.role);
    const res = NextResponse.json({ user }, { status: 201 });
    res.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    return res;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Registration failed.";
    const status = message.includes("already exists") ? 409 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
