import mongoose, { Schema, type Document } from "mongoose";

export interface ISession extends Document {
  userId: mongoose.Types.ObjectId;
  tokenFamilyId: string;
  refreshTokenHash: string;
  userAgent: string;
  ipAddress: string;
  revokedAt: Date | null;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const sessionSchema = new Schema<ISession>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    tokenFamilyId: { type: String, required: true, index: true },
    refreshTokenHash: { type: String, required: true, unique: true },
    userAgent: { type: String, default: "" },
    ipAddress: { type: String, default: "" },
    revokedAt: { type: Date, default: null },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true }
);

sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const SessionModel = mongoose.model<ISession>("Session", sessionSchema);
