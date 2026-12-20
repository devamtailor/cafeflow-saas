import mongoose, { Schema, type Document } from "mongoose";
import { ROLE_KEYS, type RoleKey } from "@cafeflow/contracts";

export interface IOrganizationMembership extends Document {
  organizationId: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  roleKey: RoleKey;
  status: "active" | "suspended";
  invitedBy?: mongoose.Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const orgMembershipSchema = new Schema<IOrganizationMembership>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    roleKey: { type: String, enum: ROLE_KEYS, required: true },
    status: { type: String, enum: ["active", "suspended"], default: "active" },
    invitedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true }
);

orgMembershipSchema.index({ organizationId: 1, userId: 1 }, { unique: true });
orgMembershipSchema.index({ userId: 1, status: 1 });

export const OrganizationMembershipModel = mongoose.model<IOrganizationMembership>(
  "OrganizationMembership",
  orgMembershipSchema
);

export interface IStoreMembership extends Document {
  organizationId: mongoose.Types.ObjectId;
  storeId: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  roleKey: RoleKey;
  status: "active" | "suspended";
  createdAt: Date;
  updatedAt: Date;
}

const storeMembershipSchema = new Schema<IStoreMembership>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
    storeId: { type: Schema.Types.ObjectId, ref: "Store", required: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    roleKey: { type: String, enum: ROLE_KEYS, required: true },
    status: { type: String, enum: ["active", "suspended"], default: "active" },
  },
  { timestamps: true }
);

storeMembershipSchema.index({ organizationId: 1, storeId: 1, userId: 1 }, { unique: true });
storeMembershipSchema.index({ userId: 1, organizationId: 1, status: 1 });

export const StoreMembershipModel = mongoose.model<IStoreMembership>(
  "StoreMembership",
  storeMembershipSchema
);
