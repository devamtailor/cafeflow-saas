import { Router } from "express";
import { z } from "zod";
import { PAYMENT_METHODS } from "@cafeflow/contracts";
import { authenticate } from "../../middleware/authenticate.js";
import { resolveTenantContext } from "../../middleware/resolveTenantContext.js";
import { requirePermission } from "../../middleware/requirePermission.js";
import { validateRequest } from "../../middleware/validateRequest.js";
import { sendSuccess } from "../../shared/response.js";
import { StoreModel } from "../stores/store.model.js";
import { OrderModel, PaymentModel } from "../orders/order.model.js";
import { placeStoreOrder } from "../orders/order.service.js";
import { NotFoundError } from "../../shared/errors.js";

export const posRouter = Router({ mergeParams: true });
posRouter.use(authenticate, resolveTenantContext({ requireStore: true }));

const posOrderSchema = z.object({
  channel: z.enum(["pos", "dine_in", "takeaway"]).default("pos"),
  tableId: z.string().optional(),
  customerName: z.string().trim().max(80).default("Walk-in Guest"),
  customerPhone: z.string().trim().max(30).optional(),
  discountCode: z.string().optional(),
  notes: z.string().trim().max(300).optional(),
  capturePaymentNow: z.boolean().default(false),
  paymentMethod: z.enum(PAYMENT_METHODS).default("cash"),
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

posRouter.post(
  "/pos/orders",
  requirePermission("pos:operate"),
  validateRequest({ body: posOrderSchema }),
  async (req, res, next) => {
    try {
      const store = await StoreModel.findById(req.tenant!.storeId).select("currency").lean();
      if (!store) throw new NotFoundError("Store not found");

      const idempotencyKey = req.header("idempotency-key")?.trim() || undefined;
      const result = await placeStoreOrder({
        orgId: req.tenant!.orgId,
        storeId: req.tenant!.storeId!,
        currency: store.currency,
        channel: req.body.channel,
        tableId: req.body.tableId,
        items: req.body.items,
        discountCode: req.body.discountCode,
        customerName: req.body.customerName,
        customerPhone: req.body.customerPhone,
        notes: req.body.notes,
        idempotencyKey,
        actorUserId: req.tenant!.userId,
        requestId: req.requestId,
      });

      let order = result.order;
      if (req.body.capturePaymentNow && !result.idempotentReplay) {
        await PaymentModel.create({
          organizationId: req.tenant!.orgId,
          storeId: req.tenant!.storeId!,
          orderId: order._id,
          method: req.body.paymentMethod,
          amountMinor: order.totalMinor,
          status: "captured",
          provider: req.body.paymentMethod === "online" ? "sandbox" : "manual",
          recordedBy: req.tenant!.userId,
        });
        const updated = await OrderModel.findByIdAndUpdate(
          order._id,
          { $set: { paymentStatus: "paid" } },
          { new: true }
        ).lean();
        if (updated) order = updated;
      }

      return sendSuccess(res, { order, idempotentReplay: result.idempotentReplay }, 201);
    } catch (err) {
      next(err);
    }
  }
);
