import crypto from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { ORDER_CHANNELS, PAYMENT_METHODS } from "@cafeflow/contracts";
import { optionalAuthenticate } from "../../middleware/authenticate.js";
import { validateRequest } from "../../middleware/validateRequest.js";
import { sendSuccess } from "../../shared/response.js";
import { ForbiddenError, NotFoundError, ValidationError } from "../../shared/errors.js";
import { StoreModel } from "../stores/store.model.js";
import { OrganizationModel } from "../organizations/organization.model.js";
import { StoreProfileModel, StoreSettingsModel } from "../storeProfiles/storeProfile.model.js";
import { CategoryModel, ProductModel } from "../menu/menu.model.js";
import { QrCodeModel, TableModel } from "../tables/table.model.js";
import { OrderModel } from "./order.model.js";
import { placeStoreOrder } from "./order.service.js";

export const publicStoreRouter = Router();

// Public sanitized storefront (ONLY explicitly public fields!)
publicStoreRouter.get("/stores/:storeSlug", async (req, res, next) => {
  try {
    const slug = String(req.params.storeSlug || "").trim().toLowerCase();
    const store = await StoreModel.findOne({ slug, status: "active" }).lean();
    if (!store) throw new NotFoundError("Storefront not found", "STOREFRONT_NOT_FOUND");
    const org = await OrganizationModel.findOne({ _id: store.organizationId, status: "active" }).lean();
    if (!org) throw new NotFoundError("Storefront is currently unavailable", "STOREFRONT_UNAVAILABLE");

    const [profile, settings, categories, products] = await Promise.all([
      StoreProfileModel.findOne({ organizationId: store.organizationId, storeId: store._id }).lean(),
      StoreSettingsModel.findOne({ organizationId: store.organizationId, storeId: store._id }).lean(),
      CategoryModel.find({
        organizationId: store.organizationId,
        storeId: store._id,
        isVisible: true,
        deletedAt: null,
      })
        .sort({ sortOrder: 1, name: 1 })
        .select("_id name slug sortOrder")
        .lean(),
      ProductModel.find({
        organizationId: store.organizationId,
        storeId: store._id,
        isPublished: true,
        deletedAt: null,
      })
        .select("_id categoryId name description basePriceMinor imageUrl dietaryTags prepTimeMins isAvailable variants addons")
        .lean(),
    ]);

    if (profile && !profile.isPublicVisible) {
      throw new NotFoundError("Storefront is currently hidden", "STOREFRONT_HIDDEN");
    }

    return sendSuccess(res, {
      store: {
        slug: store.slug,
        displayName: profile?.displayName || store.name,
        tagline: profile?.tagline || "",
        description: profile?.description || "",
        logoUrl: profile?.logoUrl || "",
        bannerUrl: profile?.bannerUrl || "",
        address: profile?.address || null,
        phone: profile?.phone || "",
        openingHours: profile?.openingHours || "",
        branding: profile?.branding || { primaryHex: "#3B2314", accentHex: "#B45309", surfaceHex: "#F8F7F4" },
        currency: store.currency,
        channels: {
          dineIn: settings?.acceptingDineIn ?? true,
          takeaway: settings?.acceptingTakeaway ?? true,
          delivery: settings?.acceptingDelivery ?? true,
        },
        deliveryFeeMinor: settings?.deliveryFeeMinor ?? 4000,
      },
      categories,
      products,
    });
  } catch (err) {
    next(err);
  }
});

// Public opaque QR validation
publicStoreRouter.get("/stores/:storeSlug/qr/:qrToken", async (req, res, next) => {
  try {
    const slug = String(req.params.storeSlug || "").trim().toLowerCase();
    const qrToken = String(req.params.qrToken || "").trim();

    const store = await StoreModel.findOne({ slug, status: "active" }).lean();
    if (!store) throw new NotFoundError("Store not found");

    const qr = await QrCodeModel.findOne({
      organizationId: store.organizationId,
      storeId: store._id,
      token: qrToken,
      isActive: true,
    }).lean();
    if (!qr) throw new NotFoundError("QR code is invalid or has been rotated", "QR_INVALID");

    const table = await TableModel.findOne({
      _id: qr.tableId,
      organizationId: store.organizationId,
      storeId: store._id,
    }).lean();
    if (!table || table.status === "inactive") {
      throw new ValidationError("This table is currently inactive");
    }

    return sendSuccess(res, {
      valid: true,
      table: { tableCode: table.tableCode, label: table.label, zone: table.zone, capacity: table.capacity },
    });
  } catch (err) {
    next(err);
  }
});

const publicOrderSchema = z.object({
  channel: z.enum(["dine_in", "takeaway", "delivery"]),
  qrToken: z.string().optional(),
  discountCode: z.string().optional(),
  paymentMethod: z.enum(PAYMENT_METHODS).optional(),
  customerName: z.string().trim().min(1).max(80).default("Guest"),
  customerPhone: z.string().trim().max(30).optional(),
  customerEmail: z.string().trim().email().optional(),
  notes: z.string().trim().max(300).optional(),
  deliveryAddress: z
    .object({
      line1: z.string().trim().min(2),
      city: z.string().trim().min(2),
      state: z.string().trim().min(2),
      postalCode: z.string().trim().min(3),
      phone: z.string().trim().min(6),
    })
    .optional(),
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        quantity: z.number().int().min(1).max(99),
        variantName: z.string().optional(),
        addonNames: z.array(z.string()).optional(),
        notes: z.string().max(200).optional(),
      })
    )
    .min(1),
});

// Public guest or authenticated customer order creation
publicStoreRouter.post(
  "/stores/:storeSlug/orders",
  optionalAuthenticate,
  validateRequest({ body: publicOrderSchema }),
  async (req, res, next) => {
    try {
      const slug = String(req.params.storeSlug || "").trim().toLowerCase();
      const store = await StoreModel.findOne({ slug, status: "active" }).lean();
      if (!store) throw new NotFoundError("Storefront not found");
      const org = await OrganizationModel.findOne({ _id: store.organizationId, status: "active" }).lean();
      if (!org) throw new NotFoundError("Storefront is currently unavailable", "STOREFRONT_UNAVAILABLE");

      const idempotencyKey = req.header("idempotency-key")?.trim() || undefined;
      const result = await placeStoreOrder({
        orgId: store.organizationId.toString(),
        storeId: store._id.toString(),
        currency: store.currency,
        channel: req.body.channel,
        items: req.body.items,
        qrToken: req.body.qrToken,
        discountCode: req.body.discountCode,
        paymentMethod:
          req.body.paymentMethod || (req.body.channel === "delivery" ? "cod" : "pay_at_counter"),
        customerUserId: req.auth?.userId || null,
        customerName: req.body.customerName,
        customerPhone: req.body.customerPhone,
        customerEmail: req.body.customerEmail,
        deliveryAddress: req.body.deliveryAddress,
        notes: req.body.notes,
        idempotencyKey,
        requestId: req.requestId,
      });

      return sendSuccess(
        res,
        {
          order: result.order,
          guestAccessToken: result.guestAccessToken,
          idempotentReplay: result.idempotentReplay,
        },
        result.idempotentReplay ? 200 : 201
      );
    } catch (err) {
      next(err);
    }
  }
);

// Track own order (requires authenticated owner OR valid X-Guest-Order-Token!)
publicStoreRouter.get("/orders/:orderNumber", optionalAuthenticate, async (req, res, next) => {
  try {
    const orderNumber = String(req.params.orderNumber || "").trim();
    const order = await OrderModel.findOne({ orderNumber }).select("+guestAccessTokenHash").lean();
    if (!order) throw new NotFoundError("Order not found");

    const guestToken = req.header("x-guest-order-token")?.trim();
    const tokenMatches =
      guestToken &&
      order.guestAccessTokenHash &&
      crypto.createHash("sha256").update(guestToken).digest("hex") === order.guestAccessTokenHash;
    const ownerMatches = req.auth?.userId && order.customerUserId?.toString() === req.auth.userId;

    if (!tokenMatches && !ownerMatches) {
      throw new ForbiddenError("You are not authorized to view this order", "ORDER_ACCESS_DENIED");
    }

    const { guestAccessTokenHash: _hidden, ...safeOrder } = order;
    return sendSuccess(res, { order: safeOrder });
  } catch (err) {
    next(err);
  }
});

export { ORDER_CHANNELS };
