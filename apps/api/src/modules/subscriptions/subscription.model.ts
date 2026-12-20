import mongoose, { Schema, type Document } from "mongoose";
import { SUBSCRIPTION_STATUSES, type SubscriptionStatus } from "@cafeflow/contracts";

export interface IPlan extends Document {
  code: string;
  name: string;
  description: string;
  maxStores: number;
  maxStaff: number;
  features: string[];
  billingInterval: "monthly" | "annual" | "custom";
  priceMinor: number | null; // Configurable; null until commercial pricing is finalized
  isActive: boolean;
}

const planSchema = new Schema<IPlan>(
  {
    code: { type: String, required: true, unique: true, lowercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    maxStores: { type: Number, required: true, min: 1 },
    maxStaff: { type: Number, required: true, min: 1 },
    features: [{ type: String }],
    billingInterval: { type: String, enum: ["monthly", "annual", "custom"], default: "monthly" },
    priceMinor: { type: Number, default: null },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const PlanModel = mongoose.model<IPlan>("Plan", planSchema);

export interface ISubscription extends Document {
  organizationId: mongoose.Types.ObjectId;
  planCode: string;
  status: SubscriptionStatus;
  trialEndsAt?: Date | null;
  currentPeriodEnd?: Date | null;
  graceEndsAt?: Date | null;
}

const subscriptionSchema = new Schema<ISubscription>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true, unique: true },
    planCode: { type: String, required: true, lowercase: true, default: "trial_default" },
    status: { type: String, enum: SUBSCRIPTION_STATUSES, default: "trial" },
    trialEndsAt: { type: Date, default: () => new Date(Date.now() + 14 * 24 * 60 * 60 * 1000) },
    currentPeriodEnd: { type: Date, default: null },
    graceEndsAt: { type: Date, default: null },
  },
  { timestamps: true }
);

export const SubscriptionModel = mongoose.model<ISubscription>("Subscription", subscriptionSchema);
