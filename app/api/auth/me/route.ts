
import { connection, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";

export async function GET() {
  await connection();
  const user = await getSessionUser();
  return NextResponse.json({ user });
}
