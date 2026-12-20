import mongoose, { Schema, type Document } from "mongoose";

export interface ITable extends Document {
  organizationId: mongoose.Types.ObjectId;
  storeId: mongoose.Types.ObjectId;
  tableCode: string;
  label: string;
  zone: string;
  capacity: number;
  status: "available" | "occupied" | "inactive";
  createdAt: Date;
  updatedAt: Date;
}

const tableSchema = new Schema<ITable>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
    storeId: { type: Schema.Types.ObjectId, ref: "Store", required: true },
    tableCode: { type: String, required: true, uppercase: true, trim: true },
    label: { type: String, trim: true, default: "" },
    zone: { type: String, trim: true, default: "Main Floor" },
    capacity: { type: Number, default: 4, min: 1, max: 30 },
    status: { type: String, enum: ["available", "occupied", "inactive"], default: "available" },
  },
  { timestamps: true }
);

tableSchema.index({ organizationId: 1, storeId: 1, tableCode: 1 }, { unique: true });

export const TableModel = mongoose.model<ITable>("Table", tableSchema);

export interface IQrCode extends Document {
  organizationId: mongoose.Types.ObjectId;
  storeId: mongoose.Types.ObjectId;
  tableId: mongoose.Types.ObjectId;
  token: string;
  isActive: boolean;
  rotatedAt: Date | null;
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
}

const qrCodeSchema = new Schema<IQrCode>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
    storeId: { type: Schema.Types.ObjectId, ref: "Store", required: true },
    tableId: { type: Schema.Types.ObjectId, ref: "Table", required: true, index: true },
    token: { type: String, required: true, unique: true },
    isActive: { type: Boolean, default: true },
    rotatedAt: { type: Date, default: null },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true }
);

export const QrCodeModel = mongoose.model<IQrCode>("QrCode", qrCodeSchema);
