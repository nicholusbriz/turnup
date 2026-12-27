import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import { hash, compare } from "bcryptjs";
import { connectDB } from "@/lib/mongodb";
import { Role } from "@/lib/models/role";
import { User } from "@/lib/models/user";

export const SESSION_COOKIE = "atbriz_session";
const SESSION_MAX_AGE = 60 * 60 * 24 * 7; // 7 days

const secret = new TextEncoder().encode(
  process.env.AUTH_SECRET ?? "atbriz-dev-secret-change-me"
);

export type SessionUser = {
  id: string;
  email: string;
  djName: string;
  whatsapp: string;
  bio?: string;
  genre?: string;
  location?: string;
  verified?: boolean;
  role: string;
  createdAt?: string;
};

/** Seed the roles collection with the built-in roles (idempotent). */
export async function ensureRoles() {
  await connectDB();
  const defs = [
    { name: "super-admin", description: "Full access to everything" },
    { name: "user", description: "Default user role" },
  ];
  for (const def of defs) {
    await Role.findOneAndUpdate(
      { name: def.name },
      { $setOnInsert: def },
      { upsert: true }
    );
  }
}

export async function hashPassword(password: string) {
  return hash(password, 10);
}

export async function verifyPassword(password: string, hashValue: string) {
  return compare(password, hashValue);
}

export async function createSessionToken(userId: string, roleName: string) {
  return new SignJWT({ role: roleName })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE}s`)
    .sign(secret);
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret);
    if (!payload.sub) return null;
    await connectDB();
    const user = await User.findById(payload.sub)
      .select("email djName whatsapp bio genre location verified role createdAt")
      .populate("role", "name")
      .lean();
    if (!user) return null;
    const roleName =
      typeof user.role === "object" && user.role !== null && "name" in user.role
        ? String((user.role as { name: string }).name)
        : String(payload.role ?? "user");
    return {
      id: String(user._id),
      email: user.email,
      djName: user.djName ?? "",
      whatsapp: user.whatsapp ?? "",
      bio: user.bio ?? "",
      genre: user.genre ?? "",
      location: user.location ?? "",
      verified: Boolean(user.verified),
      role: roleName,
      createdAt:
        user.createdAt instanceof Date
          ? user.createdAt.toISOString()
          : user.createdAt
            ? String(user.createdAt)
            : undefined,
    };
  } catch {
    return null;
  }
}

export async function registerUser(input: {
  email: string;
  password: string;
  djName: string;
  whatsapp: string;
}) {
  await ensureRoles();
  const email = input.email.trim().toLowerCase();
  const existing = await User.findOne({ email }).lean();
  if (existing) throw new Error("An account with this email already exists.");

  const userRole = await Role.findOne({ name: "user" }).lean();
  if (!userRole) throw new Error("Default role is missing.");

  const passwordHash = await hashPassword(input.password);
  const user = await User.create({
    email,
    passwordHash,
    djName: input.djName.trim(),
    whatsapp: input.whatsapp.trim(),
    role: userRole._id,
  });
  return { id: String(user._id), email: user.email, role: "user" };
}

export async function authenticateUser(email: string, password: string) {
  await connectDB();
  const user = await User.findOne({ email: email.trim().toLowerCase() })
    .populate("role", "name")
    .lean();
  if (!user) return null;
  const ok = await verifyPassword(password, user.passwordHash);
  if (!ok) return null;
  const roleName =
    typeof user.role === "object" && user.role !== null && "name" in user.role
      ? String((user.role as { name: string }).name)
      : "user";
  return {
    id: String(user._id),
    email: user.email,
    djName: user.djName ?? "",
    whatsapp: user.whatsapp ?? "",
    role: roleName,
  };
}
