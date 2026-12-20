import mongoose, { Schema, models, model } from "mongoose";

const DownloadSettingsSchema = new Schema(
  {
    // Max tracks an anonymous (guest) visitor may download. null = unlimited.
    guestLimit: { type: Number, default: 5, min: 0 },
    // Max tracks a logged-in user may download. null = unlimited.
    userLimit: { type: Number, default: null, min: 0 },
    // Require a verified account for bulk ("download all") actions.
    requireVerifiedForBulk: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export type DownloadSettingsDoc = mongoose.InferSchemaType<
  typeof DownloadSettingsSchema
> & { _id: mongoose.Types.ObjectId };

export const DownloadSettings =
  models.DownloadSettings ?? model("DownloadSettings", DownloadSettingsSchema);
