import mongoose from "mongoose";

const tc = (v) =>
  v ? v.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase()) : v;

await mongoose.connect(process.env.MONGODB_URI);
const col = mongoose.connection.db.collection("tracks");
const docs = await col.find({}).toArray();

for (const d of docs) {
  const upd = {};
  if (d.title && d.title !== tc(d.title)) upd.title = tc(d.title);
  if (d.artist && d.artist !== tc(d.artist)) upd.artist = tc(d.artist);
  if (d.key && d.key !== d.key.toUpperCase()) upd.key = d.key.toUpperCase();
  if (Object.keys(upd).length) {
    await col.updateOne({ _id: d._id }, { $set: upd });
    console.log("fixed:", JSON.stringify(upd));
  }
}
console.log("done,", docs.length, "tracks checked");
await mongoose.disconnect();
