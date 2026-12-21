import crypto from "node:crypto";
import mongoose from "mongoose";
import {
  ORDER_STATUS_TRANSITIONS,
  type OrderChannel,
  type OrderStatus,
  type PaymentMethod,
} from "@cafeflow/contracts";
import { withTransaction } from "../../database/transaction.js";
import { calcPercentBps, clampNonNegative } from "../../shared/money.js";
import { NotFoundError, ValidationError } from "../../shared/errors.js";
import { DiscountModel, ProductModel, TaxModel } from "../menu/menu.model.js";
import { StoreSettingsModel } from "../storeProfiles/storeProfile.model.js";
import { QrCodeModel, TableModel } from "../tables/table.model.js";
import { CustomerModel, KitchenTicketModel, OrderModel, PaymentModel } from "./order.model.js";
import { recordAuditLog } from "../auditLogs/auditLog.model.js";

function sha256(val: string) {
  return crypto.createHash("sha256").update(val).digest("hex");
}

export interface PlaceOrderItemInput {
  productId: string;
  quantity: number;
  variantName?: string;
  addonNames?: string[];
  notes?: string;
}

export async function placeStoreOrder(params: {
  orgId: string;
  storeId: string;
  currency: string;
  channel: OrderChannel;
  items: PlaceOrderItemInput[];
  qrToken?: string;
  tableId?: string;
  discountCode?: string;
  paymentMethod?: PaymentMethod;
  customerUserId?: string | null;
  customerName?: string;
  customerPhone?: string;
  customerEmail?: string;
  deliveryAddress?: {
    line1: string;
    city: string;
    state: string;
    postalCode: string;
    phone: string;
  };
  notes?: string;
  idempotencyKey?: string;
  actorUserId?: string | null;
  requestId?: string;
}) {
  // 1. Idempotency check (safe against duplicate submits on flaky Wi-Fi)
  if (params.idempotencyKey) {
    const existing = await OrderModel.findOne({
      storeId: params.storeId,
      idempotencyKey: params.idempotencyKey,
    }).lean();
    if (existing) {
      return { order: existing, idempotentReplay: true, guestAccessToken: null };
    }
  }

  if (!params.items.length) {
    throw new ValidationError("Order must include at least one item");
  }

  const settings = await StoreSettingsModel.findOne({
    organizationId: params.orgId,
    storeId: params.storeId,
  }).lean();

  if (settings) {
    if (params.channel === "dine_in" && !settings.acceptingDineIn) {
      throw new ValidationError("Dine-in ordering is currently paused for this store");
    }
    if (params.channel === "takeaway" && !settings.acceptingTakeaway) {
      throw new ValidationError("Takeaway ordering is currently paused for this store");
    }
    if (params.channel === "delivery" && !settings.acceptingDelivery) {
      throw new ValidationError("Delivery ordering is currently paused for this store");
    }
  }

  // 2. Channel-specific validation
  let resolvedTableId: mongoose.Types.ObjectId | null = null;
  let tableCodeSnapshot: string | null = null;

  if (params.channel === "dine_in") {
    if (params.qrToken) {
      const qr = await QrCodeModel.findOne({
        organizationId: params.orgId,
        storeId: params.storeId,
        token: params.qrToken,
        isActive: true,
      }).lean();
      if (!qr) throw new NotFoundError("QR code is invalid or has been revoked", "QR_INVALID");
      const table = await TableModel.findOne({
        _id: qr.tableId,
        organizationId: params.orgId,
        storeId: params.storeId,
      }).lean();
      if (!table || table.status === "inactive") {
        throw new ValidationError("This table is currently inactive");
      }
      resolvedTableId = table._id as mongoose.Types.ObjectId;
      tableCodeSnapshot = table.tableCode;
    } else if (params.tableId) {
      const table = await TableModel.findOne({
        _id: params.tableId,
        organizationId: params.orgId,
        storeId: params.storeId,
      }).lean();
      if (!table || table.status === "inactive") {
        throw new ValidationError("Selected table is invalid or inactive");
      }
      resolvedTableId = table._id as mongoose.Types.ObjectId;
      tableCodeSnapshot = table.tableCode;
    } else {
      throw new ValidationError("Dine-in order requires a valid QR token or table selection");
    }
  }

  if (params.channel === "delivery") {
    const a = params.deliveryAddress;
    if (!a || !a.line1 || !a.city || !a.state || !a.postalCode || !a.phone) {
      throw new ValidationError("Complete delivery address is required for delivery orders");
    }
  }

  // 3. Authoritative server-side pricing from MongoDB
  const productIds = [...new Set(params.items.map((i) => i.productId))];
  const products = await ProductModel.find({
    _id: { $in: productIds },
    organizationId: params.orgId,
    storeId: params.storeId,
    deletedAt: null,
  }).lean();
  const productMap = new Map(products.map((p) => [p._id.toString(), p]));

  const activeTaxes = await TaxModel.find({
    organizationId: params.orgId,
    storeId: params.storeId,
    isActive: true,
  }).lean();
  const totalExclusiveTaxBps = activeTaxes
    .filter((t) => !t.inclusive)
    .reduce((sum, t) => sum + t.rateBps, 0);

  let subtotalMinor = 0;
  let taxMinor = 0;

  const itemSnapshots = params.items.map((item) => {
    const product = productMap.get(item.productId);
    if (!product) {
      throw new NotFoundError(`Product ${item.productId} not found in this store`);
    }
    if (!product.isAvailable) {
      throw new ValidationError(`Product "${product.name}" is currently unavailable`);
    }
    if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
      throw new ValidationError("Item quantity must be a positive integer");
    }

    let unitPriceMinor = product.basePriceMinor;
    let variantSnapshot: { name: string; priceDeltaMinor: number } | null = null;
    if (item.variantName) {
      const v = product.variants.find((x) => x.name === item.variantName);
      if (v) {
        unitPriceMinor += v.priceDeltaMinor;
        variantSnapshot = { name: v.name, priceDeltaMinor: v.priceDeltaMinor };
      }
    }

    const addonsSnapshot: { name: string; priceMinor: number }[] = [];
    for (const addonName of item.addonNames || []) {
      const a = product.addons.find((x) => x.name === addonName);
      if (a) {
        unitPriceMinor += a.priceMinor;
        addonsSnapshot.push({ name: a.name, priceMinor: a.priceMinor });
      }
    }

    const lineSubtotalMinor = clampNonNegative(unitPriceMinor * item.quantity);
    const lineTaxMinor = calcPercentBps(lineSubtotalMinor, totalExclusiveTaxBps);
    subtotalMinor += lineSubtotalMinor;
    taxMinor += lineTaxMinor;

    return {
      productId: product._id as mongoose.Types.ObjectId,
      nameSnapshot: product.name,
      variantSnapshot,
      addonsSnapshot,
      unitPriceMinor,
      quantity: item.quantity,
      lineSubtotalMinor,
      lineTaxMinor,
      notes: (item.notes || "").trim().slice(0, 200),
    };
  });

  // 4. Server-side discount calculation
  let discountMinor = 0;
  let appliedDiscountCode: string | null = null;
  if (params.discountCode) {
    const code = params.discountCode.trim().toUpperCase();
    const disc = await DiscountModel.findOne({
      organizationId: params.orgId,
      storeId: params.storeId,
      code,
      isActive: true,
    }).lean();
    if (!disc || (disc.expiresAt && disc.expiresAt < new Date())) {
      throw new ValidationError("Invalid or expired discount code");
    }
    if (subtotalMinor < disc.minOrderMinor) {
      throw new ValidationError("Order does not meet minimum value for this discount");
    }
    discountMinor =
      disc.type === "percent_bps"
        ? calcPercentBps(subtotalMinor, disc.value)
        : disc.value;
    if (disc.maxDiscountMinor !== null && discountMinor > disc.maxDiscountMinor) {
      discountMinor = disc.maxDiscountMinor;
    }
    discountMinor = Math.min(discountMinor, subtotalMinor);
    appliedDiscountCode = disc.code;
  }

  const deliveryFeeMinor =
    params.channel === "delivery" ? (settings?.deliveryFeeMinor ?? 4000) : 0;
  if (
    params.channel === "delivery" &&
    settings?.minDeliveryOrderMinor &&
    subtotalMinor < settings.minDeliveryOrderMinor
  ) {
    throw new ValidationError("Order subtotal is below minimum delivery order amount");
  }
  const totalMinor = clampNonNegative(subtotalMinor - discountMinor + taxMinor + deliveryFeeMinor);

  const prefix = settings?.orderNumberPrefix || "CF";
  const orderNumber = `${prefix}-${Date.now().toString(36).toUpperCase()}-${crypto
    .randomBytes(2)
    .toString("hex")
    .toUpperCase()}`;

  const rawGuestToken = crypto.randomBytes(24).toString("base64url");

  try {
    return await withTransaction(async (session) => {
    const opts = session ? { session } : {};

    // Upsert store-scoped customer profile
    let customerId: mongoose.Types.ObjectId | null = null;
    if (params.customerPhone || params.customerEmail || params.customerUserId) {
      const custFilter: Record<string, unknown> = {
        organizationId: params.orgId,
        storeId: params.storeId,
      };
      if (params.customerPhone) custFilter.phone = params.customerPhone;
      else if (params.customerEmail) custFilter.email = params.customerEmail.toLowerCase();
      else if (params.customerUserId) custFilter.userId = params.customerUserId;

      const customer = await CustomerModel.findOneAndUpdate(
        custFilter,
        {
          $setOnInsert: {
            organizationId: params.orgId,
            storeId: params.storeId,
            userId: params.customerUserId || null,
            fullName: params.customerName || "Guest",
            phone: params.customerPhone || "",
            email: (params.customerEmail || "").toLowerCase(),
          },
          $inc: { orderCount: 1, totalSpentMinor: totalMinor },
          $set: { lastOrderAt: new Date() },
        },
        { upsert: true, new: true, ...opts }
      );
      customerId = customer._id as mongoose.Types.ObjectId;
    }

    const [order] = await OrderModel.create(
      [
        {
          organizationId: params.orgId,
          storeId: params.storeId,
          orderNumber,
          ...(params.idempotencyKey ? { idempotencyKey: params.idempotencyKey } : {}),
          channel: params.channel,
          tableId: resolvedTableId,
          tableCodeSnapshot,
          customerId,
          customerUserId: params.customerUserId || null,
          customerName: params.customerName || "Guest",
          guestAccessTokenHash: sha256(rawGuestToken),
          items: itemSnapshots,
          subtotalMinor,
          discountCode: appliedDiscountCode,
          discountMinor,
          taxMinor,
          deliveryFeeMinor,
          totalMinor,
          currency: params.currency,
          orderStatus: "pending",
          paymentStatus: "unpaid",
          deliveryAddress: params.channel === "delivery" ? params.deliveryAddress : null,
          notes: (params.notes || "").trim().slice(0, 300),
        },
      ],
      opts
    );

    await KitchenTicketModel.create(
      [
        {
          organizationId: params.orgId,
          storeId: params.storeId,
          orderId: order!._id,
          orderNumber,
          channel: params.channel,
          tableCodeSnapshot,
          status: "queued",
          items: itemSnapshots.map((i) => ({
            nameSnapshot: i.nameSnapshot,
            quantity: i.quantity,
            notes: i.notes,
            itemStatus: "queued",
          })),
        },
      ],
      opts
    );

    if (params.paymentMethod) {
      await PaymentModel.create(
        [
          {
            organizationId: params.orgId,
            storeId: params.storeId,
            orderId: order!._id,
            method: params.paymentMethod,
            amountMinor: totalMinor,
            status: "pending",
            provider: params.paymentMethod === "online" ? "sandbox" : "manual",
            recordedBy: params.actorUserId || null,
          },
        ],
        opts
      );
    }

    return { order: order!.toObject(), idempotentReplay: false, guestAccessToken: rawGuestToken };
    });
  } catch (err) {
    // Handle concurrent duplicate submissions sharing the same idempotencyKey safely
    if (
      params.idempotencyKey &&
      typeof err === "object" &&
      err !== null &&
      "code" in err &&
      (err as { code?: number }).code === 11000
    ) {
      const existing = await OrderModel.findOne({
        storeId: params.storeId,
        idempotencyKey: params.idempotencyKey,
      }).lean();
      if (existing) {
        return { order: existing, idempotentReplay: true, guestAccessToken: null };
      }
    }
    throw err;
  }
}

export async function transitionOrderStatus(params: {
  orgId: string;
  storeId: string;
  orderId: string;
  nextStatus: OrderStatus;
  actorUserId: string;
  requestId: string;
}) {
  if (!mongoose.Types.ObjectId.isValid(params.orderId)) {
    throw new ValidationError("Invalid orderId");
  }
  const order = await OrderModel.findOne({
    _id: params.orderId,
    organizationId: params.orgId,
    storeId: params.storeId,
  });
  if (!order) throw new NotFoundError("Order not found in this store");

  const allowed = ORDER_STATUS_TRANSITIONS[order.orderStatus] || [];
  if (!allowed.includes(params.nextStatus)) {
    throw new ValidationError(
      `Invalid order status transition from ${order.orderStatus} to ${params.nextStatus}`
    );
  }

  const prev = order.orderStatus;
  order.orderStatus = params.nextStatus;
  await order.save();

  if (params.nextStatus === "cancelled") {
    await recordAuditLog({
      organizationId: params.orgId,
      storeId: params.storeId,
      actorUserId: params.actorUserId,
      action: "ORDER_CANCELLED",
      targetType: "Order",
      targetId: order._id.toString(),
      beforeDiff: { orderStatus: prev },
      afterDiff: { orderStatus: params.nextStatus },
      requestId: params.requestId,
    });
  }

  return order;
}
