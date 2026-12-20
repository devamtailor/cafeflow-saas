import mongoose, { Schema, type Document } from "mongoose";
import { DIETARY_TAGS, type DietaryTag } from "@cafeflow/contracts";

export interface ICategory extends Document {
  organizationId: mongoose.Types.ObjectId;
  storeId: mongoose.Types.ObjectId;
  name: string;
  slug: string;
  sortOrder: number;
  isVisible: boolean;
  deletedAt: Date | null;
}

const categorySchema = new Schema<ICategory>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
    storeId: { type: Schema.Types.ObjectId, ref: "Store", required: true },
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, lowercase: true, trim: true },
    sortOrder: { type: Number, default: 0 },
    isVisible: { type: Boolean, default: true },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

categorySchema.index({ organizationId: 1, storeId: 1, slug: 1 }, { unique: true });

export const CategoryModel = mongoose.model<ICategory>("Category", categorySchema);

export interface IProductVariant {
  _id: mongoose.Types.ObjectId;
  name: string;
  priceDeltaMinor: number;
}

export interface IProductAddon {
  _id: mongoose.Types.ObjectId;
  name: string;
  priceMinor: number;
}

export interface IProduct extends Document {
  organizationId: mongoose.Types.ObjectId;
  storeId: mongoose.Types.ObjectId;
  categoryId: mongoose.Types.ObjectId;
  name: string;
  description: string;
  sku: string;
  basePriceMinor: number;
  imageUrl: string;
  dietaryTags: DietaryTag[];
  prepTimeMins: number;
  isAvailable: boolean;
  isPublished: boolean;
  variants: IProductVariant[];
  addons: IProductAddon[];
  deletedAt: Date | null;
}

const productSchema = new Schema<IProduct>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
    storeId: { type: Schema.Types.ObjectId, ref: "Store", required: true },
    categoryId: { type: Schema.Types.ObjectId, ref: "Category", required: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, trim: true, default: "" },
    sku: { type: String, trim: true, default: "" },
    basePriceMinor: { type: Number, required: true, min: 0 },
    imageUrl: { type: String, trim: true, default: "" },
    dietaryTags: [{ type: String, enum: DIETARY_TAGS }],
    prepTimeMins: { type: Number, default: 10, min: 1 },
    isAvailable: { type: Boolean, default: true },
    isPublished: { type: Boolean, default: true },
    variants: [
      {
        name: { type: String, required: true, trim: true },
        priceDeltaMinor: { type: Number, default: 0 },
      },
    ],
    addons: [
      {
        name: { type: String, required: true, trim: true },
        priceMinor: { type: Number, required: true, min: 0 },
      },
    ],
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

productSchema.index({ organizationId: 1, storeId: 1, categoryId: 1, isPublished: 1 });

export const ProductModel = mongoose.model<IProduct>("Product", productSchema);

export interface ITax extends Document {
  organizationId: mongoose.Types.ObjectId;
  storeId: mongoose.Types.ObjectId;
  name: string;
  rateBps: number; // 500 = 5.00%
  inclusive: boolean;
  isActive: boolean;
}

const taxSchema = new Schema<ITax>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
    storeId: { type: Schema.Types.ObjectId, ref: "Store", required: true },
    name: { type: String, required: true, trim: true },
    rateBps: { type: Number, required: true, min: 0, max: 5000 },
    inclusive: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

taxSchema.index({ organizationId: 1, storeId: 1, isActive: 1 });

export const TaxModel = mongoose.model<ITax>("Tax", taxSchema);

export interface IDiscount extends Document {
  organizationId: mongoose.Types.ObjectId;
  storeId: mongoose.Types.ObjectId;
  code: string;
  type: "fixed_minor" | "percent_bps";
  value: number;
  minOrderMinor: number;
  maxDiscountMinor: number | null;
  isActive: boolean;
  expiresAt: Date | null;
}

const discountSchema = new Schema<IDiscount>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
    storeId: { type: Schema.Types.ObjectId, ref: "Store", required: true },
    code: { type: String, required: true, uppercase: true, trim: true },
    type: { type: String, enum: ["fixed_minor", "percent_bps"], required: true },
    value: { type: Number, required: true, min: 1 },
    minOrderMinor: { type: Number, default: 0, min: 0 },
    maxDiscountMinor: { type: Number, default: null },
    isActive: { type: Boolean, default: true },
    expiresAt: { type: Date, default: null },
  },
  { timestamps: true }
);

discountSchema.index({ organizationId: 1, storeId: 1, code: 1 }, { unique: true });

export const DiscountModel = mongoose.model<IDiscount>("Discount", discountSchema);
