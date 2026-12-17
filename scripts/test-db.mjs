import mongoose from "mongoose";

const uri = process.env.MONGODB_URI;

if (!uri) {
  console.error("MONGODB_URI is not set. Run with: node --env-file=.env.local scripts/test-db.mjs");
  process.exit(1);
}

console.log("Connecting to MongoDB...");

try {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
  console.log("Connected:", mongoose.connection.name);
  console.log("Host:", mongoose.connection.host);

  // Quick round-trip: create + drop a temp collection
  const col = mongoose.connection.db.collection("_connection_test");
  await col.insertOne({ ping: new Date() });
  const doc = await col.findOne({ ping: { $exists: true } });
  console.log("Read/write test:", doc ? "OK" : "FAILED");
  await col.drop();

  await mongoose.disconnect();
  console.log("Done — connection works.");
} catch (err) {
  console.error("Connection FAILED:", err.message);
  process.exit(1);
}
