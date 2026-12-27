import mongoose, { Schema, models, model } from "mongoose";
import { titleCase, upperCase } from "@/lib/format";

const TrackSchema = new Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      set: titleCase,
    },
    artist: {
      type: String,
      trim: true,
      default: "",
      set: titleCase,
    },
    bpm: { type: Number, min: 1, max: 400 },
    key: { type: String, trim: true, uppercase: true, set: upperCase },
    duration: { type: Number }, // seconds
    fileName: { type: String, required: true },
    mimeType: { type: String },
    fileSize: { type: Number },
    blobName: { type: String },
    blobUrl: { type: String },
    uploaderId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    parentTrackId: {
      type: Schema.Types.ObjectId,
      ref: "Track",
      default: null,
    },
    featured: { type: Boolean, default: false },
    featuredAt: { type: Date, default: null },
  },
  { timestamps: true }
);

export type TrackDoc = mongoose.InferSchemaType<typeof TrackSchema> & {
  _id: mongoose.Types.ObjectId;
};

export const Track = models.Track ?? model("Track", TrackSchema);
