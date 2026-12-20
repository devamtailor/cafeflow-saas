import mongoose, { Schema, type Document } from "mongoose";

export interface IOrganization extends Document {
  name: string;
  slug: string;
  legalName?: string;
  defaultCurrency: string;
  timezone: string;
  status: "active" | "suspended" | "archived";
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const organizationSchema = new Schema<IOrganization>(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    legalName: { type: String, trim: true, default: "" },
    defaultCurrency: { type: String, default: "INR", uppercase: true, trim: true },
    timezone: { type: String, default: "Asia/Kolkata", trim: true },
    status: { type: String, enum: ["active", "suspended", "archived"], default: "active" },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true }
);

export const OrganizationModel = mongoose.model<IOrganization>("Organization", organizationSchema);
