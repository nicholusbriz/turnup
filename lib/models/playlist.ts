import mongoose, { Schema, models, model } from "mongoose";
import { titleCase } from "@/lib/format";

const PlaylistSchema = new Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      set: titleCase,
    },
    ownerId: { type: Schema.Types.ObjectId, ref: "User", index: true },
    trackIds: [{ type: Schema.Types.ObjectId, ref: "Track" }],
    trackParents: {
      type: Map,
      of: { type: Schema.Types.ObjectId, ref: "Track" },
      default: {},
    },
    autoSort: { type: Boolean, default: false },
    bpmMin: { type: Number, min: 1, max: 400 },
    bpmMax: { type: Number, min: 1, max: 400 },
  },
  { timestamps: true }
);

export type PlaylistDoc = mongoose.InferSchemaType<typeof PlaylistSchema> & {
  _id: mongoose.Types.ObjectId;
};

export const Playlist =
  models.Playlist ?? model("Playlist", PlaylistSchema);
