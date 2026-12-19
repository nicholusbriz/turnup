import mongoose from "mongoose";
await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
const doc = await mongoose.connection.db.collection("playlists").findOne({ name: /Test Range/ });
console.log(JSON.stringify(doc, null, 2));
await mongoose.disconnect();
