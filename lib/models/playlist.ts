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
    trackIds: [{ type: Schema.Types.ObjectId, ref: "Track" }],
    trackParents: {
      type: Map,
      of: { type: Schema.Types.ObjectId, ref: "Track" },
      default: {},
    },
  },
  { timestamps: true }
);

export type PlaylistDoc = mongoose.InferSchemaType<typeof PlaylistSchema> & {
  _id: mongoose.Types.ObjectId;
};

export const Playlist =
  models.Playlist ?? model("Playlist", PlaylistSchema);
