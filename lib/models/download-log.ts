import mongoose, { Schema, models, model } from "mongoose";

const DownloadLogSchema = new Schema(
  {
    actorType: { type: String, enum: ["user", "guest"], required: true },
    userId: { type: Schema.Types.ObjectId, ref: "User" },
    guestId: { type: String },
    trackId: { type: Schema.Types.ObjectId, ref: "Track" },
    playlistId: { type: Schema.Types.ObjectId, ref: "Playlist" },
    bulk: { type: Boolean, default: false },
  },
  { timestamps: true }
);

DownloadLogSchema.index({ userId: 1 });
DownloadLogSchema.index({ guestId: 1 });

export type DownloadLogDoc = mongoose.InferSchemaType<typeof DownloadLogSchema> & {
  _id: mongoose.Types.ObjectId;
};

export const DownloadLog =
  models.DownloadLog ?? model("DownloadLog", DownloadLogSchema);
