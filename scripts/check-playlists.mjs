import mongoose from "mongoose";
const uri = process.env.MONGODB_URI;
await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
const db = mongoose.connection.db;
const pls = await db.collection("playlists").find({}).project({ name:1, trackIds:1, autoSort:1, bpmMin:1, bpmMax:1 }).toArray();
console.log("Playlists:", pls.length);
for (const p of pls) {
  console.log(`- "${p.name}" | tracks:${(p.trackIds||[]).length} | autoSort:${p.autoSort ?? false} | bpmMin:${p.bpmMin ?? "-"} | bpmMax:${p.bpmMax ?? "-"}`);
}
const tracks = await db.collection("tracks").countDocuments({ bpm: { $gt: 0 } });
const total = await db.collection("tracks").countDocuments({});
console.log(`Tracks with BPM: ${tracks} / ${total}`);
await mongoose.disconnect();
