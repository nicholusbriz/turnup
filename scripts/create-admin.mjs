// Create (or promote) a super-admin account.
// Usage: node --env-file=.env.local scripts/create-admin.mjs <email> <password> <djName> [whatsapp]
import mongoose from "mongoose";
import bcrypt from "bcryptjs";

const [email, password, djName, whatsapp = ""] = process.argv.slice(2);

if (!email || !password || !djName) {
  console.error("Usage: node --env-file=.env.local scripts/create-admin.mjs <email> <password> <djName> [whatsapp]");
  process.exit(1);
}
if (password.length < 6) {
  console.error("Password must be at least 6 characters.");
  process.exit(1);
}

const uri = process.env.MONGODB_URI;
if (!uri) {
  console.error("MONGODB_URI is not set.");
  process.exit(1);
}

await mongoose.connect(uri);
const db = mongoose.connection.db;

// Ensure roles exist
await db.collection("roles").updateOne(
  { name: "super-admin" },
  { $setOnInsert: { name: "super-admin", description: "Full access to everything" } },
  { upsert: true }
);
await db.collection("roles").updateOne(
  { name: "user" },
  { $setOnInsert: { name: "user", description: "Default user role" } },
  { upsert: true }
);

const adminRole = await db.collection("roles").findOne({ name: "super-admin" });
const passwordHash = await bcrypt.hash(password, 10);

const result = await db.collection("users").updateOne(
  { email: email.trim().toLowerCase() },
  {
    $set: {
      email: email.trim().toLowerCase(),
      djName,
      whatsapp,
      role: adminRole._id,
      updatedAt: new Date(),
    },
    $setOnInsert: { passwordHash, createdAt: new Date() },
  },
  { upsert: true }
);

// If the user already existed we must also update the password hash
if (result.upsertedCount === 0) {
  await db.collection("users").updateOne(
    { email: email.trim().toLowerCase() },
    { $set: { passwordHash } }
  );
}

console.log(`${result.upsertedCount ? "Created" : "Updated"} super-admin: ${email} (${djName})`);
await mongoose.disconnect();
