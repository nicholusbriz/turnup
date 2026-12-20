import mongoose, { Schema, models, model } from "mongoose";

const RoleSchema = new Schema(
  {
    name: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },
    description: { type: String, trim: true, default: "" },
  },
  { timestamps: true }
);

export type RoleDoc = mongoose.InferSchemaType<typeof RoleSchema> & {
  _id: mongoose.Types.ObjectId;
};

export const Role = models.Role ?? model("Role", RoleSchema);
