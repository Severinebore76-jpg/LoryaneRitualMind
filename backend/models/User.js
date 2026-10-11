import mongoose from "mongoose";
import { randomUUID } from "node:crypto";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const userSchema = new mongoose.Schema(
  {
    pseudo: {
      type: String,
      trim: true,
      maxlength: 50,
      default: null,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
      match: EMAIL_PATTERN,
    },
    password: {
      type: String,
      required: true,
      select: false,
    },
    passwordResetHash: { type: String, select: false },
    passwordResetExpiresAt: { type: Date, select: false },
    tokenVersion: { type: Number, default: 0, min: 0, select: false },
    avatar: {
      type: String,
      default: null,
    },
    loryaneId: {
      type: String,
      default: randomUUID,
    },
    role: {
      type: String,
      enum: ["user", "founder"],
      default: "user",
    },
    isFreemium: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_document, result) {
        delete result.password;
        delete result.passwordResetHash;
        delete result.passwordResetExpiresAt;
        delete result.tokenVersion;
        delete result.__v;
        return result;
      },
    },
  }
);

userSchema.index(
  { loryaneId: 1 },
  {
    unique: true,
    partialFilterExpression: { loryaneId: { $type: "string" } },
  }
);

const User = mongoose.models.User ?? mongoose.model("User", userSchema);

export default User;
