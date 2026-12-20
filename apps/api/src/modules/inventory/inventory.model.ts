import mongoose, { Schema, type Document } from "mongoose";

export interface IInventoryItem extends Document {
  organizationId: mongoose.Types.ObjectId;
  storeId: mongoose.Types.ObjectId;
  sku: string;
  name: string;
  unit: string; // g, ml, pcs, kg, l
  currentQty: number;
  reorderLevel: number;
  unitCostMinor: number;
}

const inventoryItemSchema = new Schema<IInventoryItem>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
    storeId: { type: Schema.Types.ObjectId, ref: "Store", required: true },
    sku: { type: String, required: true, uppercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    unit: { type: String, required: true, trim: true, default: "pcs" },
    currentQty: { type: Number, default: 0 },
    reorderLevel: { type: Number, default: 10, min: 0 },
    unitCostMinor: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true }
);

inventoryItemSchema.index({ organizationId: 1, storeId: 1, sku: 1 }, { unique: true });
export const InventoryItemModel = mongoose.model<IInventoryItem>("InventoryItem", inventoryItemSchema);

export interface IStockMovement extends Document {
  organizationId: mongoose.Types.ObjectId;
  storeId: mongoose.Types.ObjectId;
  inventoryItemId: mongoose.Types.ObjectId;
  deltaQty: number;
  balanceAfter: number;
  reason: "purchase" | "order_sale" | "wastage" | "manual_adjustment";
  note: string;
  refId?: string;
  actorUserId: mongoose.Types.ObjectId;
  createdAt: Date;
}

const stockMovementSchema = new Schema<IStockMovement>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
    storeId: { type: Schema.Types.ObjectId, ref: "Store", required: true },
    inventoryItemId: { type: Schema.Types.ObjectId, ref: "InventoryItem", required: true, index: true },
    deltaQty: { type: Number, required: true },
    balanceAfter: { type: Number, required: true },
    reason: {
      type: String,
      enum: ["purchase", "order_sale", "wastage", "manual_adjustment"],
      required: true,
    },
    note: { type: String, default: "" },
    refId: { type: String, default: "" },
    actorUserId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

stockMovementSchema.index({ organizationId: 1, storeId: 1, createdAt: -1 });
export const StockMovementModel = mongoose.model<IStockMovement>("StockMovement", stockMovementSchema);

export interface ISupplier extends Document {
  organizationId: mongoose.Types.ObjectId;
  storeId: mongoose.Types.ObjectId;
  name: string;
  contactName: string;
  phone: string;
  email: string;
}

const supplierSchema = new Schema<ISupplier>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
    storeId: { type: Schema.Types.ObjectId, ref: "Store", required: true },
    name: { type: String, required: true, trim: true },
    contactName: { type: String, default: "" },
    phone: { type: String, default: "" },
    email: { type: String, default: "" },
  },
  { timestamps: true }
);

export const SupplierModel = mongoose.model<ISupplier>("Supplier", supplierSchema);

export interface IPurchaseOrder extends Document {
  organizationId: mongoose.Types.ObjectId;
  storeId: mongoose.Types.ObjectId;
  supplierId: mongoose.Types.ObjectId;
  status: "draft" | "ordered" | "received" | "cancelled";
  items: { inventoryItemId: mongoose.Types.ObjectId; quantity: number; unitCostMinor: number }[];
  totalCostMinor: number;
  receivedAt?: Date | null;
}

const purchaseOrderSchema = new Schema<IPurchaseOrder>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
    storeId: { type: Schema.Types.ObjectId, ref: "Store", required: true },
    supplierId: { type: Schema.Types.ObjectId, ref: "Supplier", required: true },
    status: { type: String, enum: ["draft", "ordered", "received", "cancelled"], default: "ordered" },
    items: [
      {
        inventoryItemId: { type: Schema.Types.ObjectId, ref: "InventoryItem", required: true },
        quantity: { type: Number, required: true, min: 1 },
        unitCostMinor: { type: Number, required: true, min: 0 },
      },
    ],
    totalCostMinor: { type: Number, required: true, min: 0 },
    receivedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

export const PurchaseOrderModel = mongoose.model<IPurchaseOrder>("PurchaseOrder", purchaseOrderSchema);
