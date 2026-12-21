import mongoose, { Schema, type Document } from "mongoose";
import {
  KITCHEN_TICKET_STATUSES,
  ORDER_CHANNELS,
  ORDER_STATUSES,
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
  type KitchenTicketStatus,
  type OrderChannel,
  type OrderStatus,
  type PaymentMethod,
  type PaymentStatus,
} from "@cafeflow/contracts";

export interface ICustomer extends Document {
  organizationId: mongoose.Types.ObjectId;
  storeId: mongoose.Types.ObjectId;
  userId?: mongoose.Types.ObjectId | null;
  fullName: string;
  phone: string;
  email: string;
  orderCount: number;
  totalSpentMinor: number;
  lastOrderAt: Date | null;
}

const customerSchema = new Schema<ICustomer>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
    storeId: { type: Schema.Types.ObjectId, ref: "Store", required: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    fullName: { type: String, required: true, trim: true },
    phone: { type: String, trim: true, default: "" },
    email: { type: String, trim: true, lowercase: true, default: "" },
    orderCount: { type: Number, default: 0 },
    totalSpentMinor: { type: Number, default: 0 },
    lastOrderAt: { type: Date, default: null },
  },
  { timestamps: true }
);

customerSchema.index({ organizationId: 1, storeId: 1, phone: 1 });
export const CustomerModel = mongoose.model<ICustomer>("Customer", customerSchema);

export interface IOrderItemSnapshot {
  _id?: mongoose.Types.ObjectId;
  productId: mongoose.Types.ObjectId;
  nameSnapshot: string;
  variantSnapshot?: { name: string; priceDeltaMinor: number } | null;
  addonsSnapshot: { name: string; priceMinor: number }[];
  unitPriceMinor: number;
  quantity: number;
  lineSubtotalMinor: number;
  lineTaxMinor: number;
  notes: string;
}

export interface IOrder extends Document {
  organizationId: mongoose.Types.ObjectId;
  storeId: mongoose.Types.ObjectId;
  orderNumber: string;
  idempotencyKey?: string;
  channel: OrderChannel;
  tableId?: mongoose.Types.ObjectId | null;
  tableCodeSnapshot?: string | null;
  customerId?: mongoose.Types.ObjectId | null;
  customerUserId?: mongoose.Types.ObjectId | null;
  customerName: string;
  guestAccessTokenHash?: string | null;
  items: IOrderItemSnapshot[];
  subtotalMinor: number;
  discountCode?: string | null;
  discountMinor: number;
  taxMinor: number;
  deliveryFeeMinor: number;
  totalMinor: number;
  currency: string;
  orderStatus: OrderStatus;
  paymentStatus: PaymentStatus;
  deliveryAddress?: {
    line1: string;
    city: string;
    state: string;
    postalCode: string;
    phone: string;
  } | null;
  notes: string;
  createdAt: Date;
  updatedAt: Date;
}

const orderSchema = new Schema<IOrder>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
    storeId: { type: Schema.Types.ObjectId, ref: "Store", required: true },
    orderNumber: { type: String, required: true },
    idempotencyKey: { type: String, default: undefined },
    channel: { type: String, enum: ORDER_CHANNELS, required: true },
    tableId: { type: Schema.Types.ObjectId, ref: "Table", default: null },
    tableCodeSnapshot: { type: String, default: null },
    customerId: { type: Schema.Types.ObjectId, ref: "Customer", default: null },
    customerUserId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    customerName: { type: String, default: "Guest" },
    guestAccessTokenHash: { type: String, select: false, default: null },
    items: [
      {
        productId: { type: Schema.Types.ObjectId, ref: "Product", required: true },
        nameSnapshot: { type: String, required: true },
        variantSnapshot: {
          name: String,
          priceDeltaMinor: Number,
        },
        addonsSnapshot: [{ name: String, priceMinor: Number }],
        unitPriceMinor: { type: Number, required: true, min: 0 },
        quantity: { type: Number, required: true, min: 1 },
        lineSubtotalMinor: { type: Number, required: true, min: 0 },
        lineTaxMinor: { type: Number, default: 0, min: 0 },
        notes: { type: String, default: "" },
      },
    ],
    subtotalMinor: { type: Number, required: true, min: 0 },
    discountCode: { type: String, default: null },
    discountMinor: { type: Number, default: 0, min: 0 },
    taxMinor: { type: Number, default: 0, min: 0 },
    deliveryFeeMinor: { type: Number, default: 0, min: 0 },
    totalMinor: { type: Number, required: true, min: 0 },
    currency: { type: String, default: "INR" },
    orderStatus: { type: String, enum: ORDER_STATUSES, default: "pending" },
    paymentStatus: { type: String, enum: PAYMENT_STATUSES, default: "unpaid" },
    deliveryAddress: {
      line1: String,
      city: String,
      state: String,
      postalCode: String,
      phone: String,
    },
    notes: { type: String, default: "" },
  },
  { timestamps: true }
);

orderSchema.index({ storeId: 1, orderNumber: 1 }, { unique: true });
orderSchema.index(
  { storeId: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: "string" } } }
);
orderSchema.index({ organizationId: 1, storeId: 1, createdAt: -1 });

export const OrderModel = mongoose.model<IOrder>("Order", orderSchema);

export interface IPayment extends Document {
  organizationId: mongoose.Types.ObjectId;
  storeId: mongoose.Types.ObjectId;
  orderId: mongoose.Types.ObjectId;
  method: PaymentMethod;
  amountMinor: number;
  refundedMinor: number;
  status: "pending" | "captured" | "failed";
  provider: string;
  externalRef?: string;
  recordedBy?: mongoose.Types.ObjectId | null;
  createdAt: Date;
}

const paymentSchema = new Schema<IPayment>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
    storeId: { type: Schema.Types.ObjectId, ref: "Store", required: true },
    orderId: { type: Schema.Types.ObjectId, ref: "Order", required: true, index: true },
    method: { type: String, enum: PAYMENT_METHODS, required: true },
    amountMinor: { type: Number, required: true, min: 0 },
    refundedMinor: { type: Number, default: 0, min: 0 },
    status: { type: String, enum: ["pending", "captured", "failed"], default: "pending" },
    provider: { type: String, default: "manual" },
    externalRef: { type: String, default: "" },
    recordedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true }
);

export const PaymentModel = mongoose.model<IPayment>("Payment", paymentSchema);

export interface IRefund extends Document {
  organizationId: mongoose.Types.ObjectId;
  storeId: mongoose.Types.ObjectId;
  orderId: mongoose.Types.ObjectId;
  paymentId: mongoose.Types.ObjectId;
  amountMinor: number;
  reason: string;
  status: "processed" | "failed";
  issuedBy: mongoose.Types.ObjectId;
  createdAt: Date;
}

const refundSchema = new Schema<IRefund>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
    storeId: { type: Schema.Types.ObjectId, ref: "Store", required: true },
    orderId: { type: Schema.Types.ObjectId, ref: "Order", required: true, index: true },
    paymentId: { type: Schema.Types.ObjectId, ref: "Payment", required: true },
    amountMinor: { type: Number, required: true, min: 1 },
    reason: { type: String, required: true, trim: true },
    status: { type: String, enum: ["processed", "failed"], default: "processed" },
    issuedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true }
);

export const RefundModel = mongoose.model<IRefund>("Refund", refundSchema);

export interface IKitchenTicket extends Document {
  organizationId: mongoose.Types.ObjectId;
  storeId: mongoose.Types.ObjectId;
  orderId: mongoose.Types.ObjectId;
  orderNumber: string;
  channel: OrderChannel;
  tableCodeSnapshot?: string | null;
  status: KitchenTicketStatus;
  items: {
    _id?: mongoose.Types.ObjectId;
    nameSnapshot: string;
    quantity: number;
    notes: string;
    itemStatus: "queued" | "preparing" | "ready";
  }[];
  startedAt?: Date | null;
  readyAt?: Date | null;
  bumpedAt?: Date | null;
  createdAt: Date;
}

const kitchenTicketSchema = new Schema<IKitchenTicket>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
    storeId: { type: Schema.Types.ObjectId, ref: "Store", required: true },
    orderId: { type: Schema.Types.ObjectId, ref: "Order", required: true, unique: true },
    orderNumber: { type: String, required: true },
    channel: { type: String, enum: ORDER_CHANNELS, required: true },
    tableCodeSnapshot: { type: String, default: null },
    status: { type: String, enum: KITCHEN_TICKET_STATUSES, default: "queued" },
    items: [
      {
        nameSnapshot: { type: String, required: true },
        quantity: { type: Number, required: true, min: 1 },
        notes: { type: String, default: "" },
        itemStatus: { type: String, enum: ["queued", "preparing", "ready"], default: "queued" },
      },
    ],
    startedAt: { type: Date, default: null },
    readyAt: { type: Date, default: null },
    bumpedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

kitchenTicketSchema.index({ organizationId: 1, storeId: 1, status: 1, createdAt: 1 });

export const KitchenTicketModel = mongoose.model<IKitchenTicket>("KitchenTicket", kitchenTicketSchema);
