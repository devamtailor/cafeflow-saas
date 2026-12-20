import mongoose, { Schema, type Document } from "mongoose";

export interface IStore extends Document {
  organizationId: mongoose.Types.ObjectId;
  name: string;
  code: string;
  slug: string;
  status: "active" | "paused" | "suspended" | "archived";
  timezone: string;
  currency: string;
  createdAt: Date;
  updatedAt: Date;
}

const storeSchema = new Schema<IStore>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true, immutable: true },
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, uppercase: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    status: { type: String, enum: ["active", "paused", "suspended", "archived"], default: "active" },
    timezone: { type: String, default: "Asia/Kolkata" },
    currency: { type: String, default: "INR", uppercase: true },
  },
  { timestamps: true }
);

storeSchema.index({ organizationId: 1, code: 1 }, { unique: true });
storeSchema.index({ organizationId: 1, status: 1 });

export const StoreModel = mongoose.model<IStore>("Store", storeSchema);
