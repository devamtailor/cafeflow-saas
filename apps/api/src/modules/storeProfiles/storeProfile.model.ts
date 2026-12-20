import mongoose, { Schema, type Document } from "mongoose";

export interface IStoreProfile extends Document {
  organizationId: mongoose.Types.ObjectId;
  storeId: mongoose.Types.ObjectId;
  displayName: string;
  tagline: string;
  description: string;
  logoUrl: string;
  bannerUrl: string;
  address: {
    line1: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
  };
  phone: string;
  openingHours: string;
  branding: {
    primaryHex: string;
    accentHex: string;
    surfaceHex: string;
  };
  isPublicVisible: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const storeProfileSchema = new Schema<IStoreProfile>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
    storeId: { type: Schema.Types.ObjectId, ref: "Store", required: true, unique: true },
    displayName: { type: String, required: true, trim: true },
    tagline: { type: String, trim: true, default: "" },
    description: { type: String, trim: true, default: "" },
    logoUrl: { type: String, trim: true, default: "" },
    bannerUrl: { type: String, trim: true, default: "" },
    address: {
      line1: { type: String, default: "" },
      city: { type: String, default: "" },
      state: { type: String, default: "" },
      postalCode: { type: String, default: "" },
      country: { type: String, default: "India" },
    },
    phone: { type: String, default: "" },
    openingHours: { type: String, default: "Mon–Sun • 08:00 AM – 10:30 PM" },
    branding: {
      primaryHex: { type: String, default: "#3B2314" },
      accentHex: { type: String, default: "#B45309" },
      surfaceHex: { type: String, default: "#F8F7F4" },
    },
    isPublicVisible: { type: Boolean, default: true },
  },
  { timestamps: true }
);

storeProfileSchema.index({ organizationId: 1, storeId: 1 }, { unique: true });

export const StoreProfileModel = mongoose.model<IStoreProfile>("StoreProfile", storeProfileSchema);

export interface IStoreSettings extends Document {
  organizationId: mongoose.Types.ObjectId;
  storeId: mongoose.Types.ObjectId;
  acceptingDineIn: boolean;
  acceptingTakeaway: boolean;
  acceptingDelivery: boolean;
  allowGuestCheckout: boolean;
  deliveryFeeMinor: number;
  minDeliveryOrderMinor: number;
  orderNumberPrefix: string;
  gstNumber: string;
  createdAt: Date;
  updatedAt: Date;
}

const storeSettingsSchema = new Schema<IStoreSettings>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
    storeId: { type: Schema.Types.ObjectId, ref: "Store", required: true, unique: true },
    acceptingDineIn: { type: Boolean, default: true },
    acceptingTakeaway: { type: Boolean, default: true },
    acceptingDelivery: { type: Boolean, default: true },
    allowGuestCheckout: { type: Boolean, default: true },
    deliveryFeeMinor: { type: Number, default: 4000, min: 0 },
    minDeliveryOrderMinor: { type: Number, default: 0, min: 0 },
    orderNumberPrefix: { type: String, default: "CF", uppercase: true, trim: true },
    gstNumber: { type: String, default: "", trim: true },
  },
  { timestamps: true }
);

storeSettingsSchema.index({ organizationId: 1, storeId: 1 }, { unique: true });

export const StoreSettingsModel = mongoose.model<IStoreSettings>("StoreSettings", storeSettingsSchema);
