import mongoose, { Schema, models, model } from "mongoose";

const UserSchema = new Schema(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },
    passwordHash: { type: String, required: true },
    djName: { type: String, trim: true, default: "" },
    whatsapp: { type: String, trim: true, default: "" },
    bio: { type: String, trim: true, default: "" },
    genre: { type: String, trim: true, default: "" },
    location: { type: String, trim: true, default: "" },
    avatarUrl: { type: String, trim: true, default: "" },
    verified: { type: Boolean, default: false },
    role: {
      type: Schema.Types.ObjectId,
      ref: "Role",
      required: true,
    },
  },
  { timestamps: true }
);

export type UserDoc = mongoose.InferSchemaType<typeof UserSchema> & {
  _id: mongoose.Types.ObjectId;
};

export const User = models.User ?? model("User", UserSchema);
