import mongoose, { Schema, type Document } from "mongoose";
import { ROLE_KEYS, type RoleKey } from "@cafeflow/contracts";

export interface IInvitation extends Document {
  organizationId: mongoose.Types.ObjectId;
  storeIds: mongoose.Types.ObjectId[];
  email: string;
  roleKey: RoleKey;
  tokenHash: string;
  expiresAt: Date;
  acceptedAt: Date | null;
  revokedAt: Date | null;
  invitedBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const invitationSchema = new Schema<IInvitation>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
    storeIds: [{ type: Schema.Types.ObjectId, ref: "Store" }],
    email: { type: String, required: true, lowercase: true, trim: true },
    roleKey: { type: String, enum: ROLE_KEYS, required: true },
    tokenHash: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true },
    acceptedAt: { type: Date, default: null },
    revokedAt: { type: Date, default: null },
    invitedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true }
);

export const InvitationModel = mongoose.model<IInvitation>("Invitation", invitationSchema);
