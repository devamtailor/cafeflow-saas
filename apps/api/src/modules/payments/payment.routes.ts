import crypto from "node:crypto";
import mongoose, { Schema, type Document } from "mongoose";
import { Router } from "express";
import { z } from "zod";
import { PAYMENT_METHODS } from "@cafeflow/contracts";
import { authenticate } from "../../middleware/authenticate.js";
import { resolveTenantContext } from "../../middleware/resolveTenantContext.js";
import { requirePermission } from "../../middleware/requirePermission.js";
import { validateRequest } from "../../middleware/validateRequest.js";
import { scopeFilter } from "../../database/scope.js";
import { withTransaction } from "../../database/transaction.js";
import { env } from "../../config/env.js";
import { sendSuccess } from "../../shared/response.js";
import { NotFoundError, UnauthorizedError, ValidationError } from "../../shared/errors.js";
import { OrderModel, PaymentModel, RefundModel } from "../orders/order.model.js";
import { StoreProfileModel, StoreSettingsModel } from "../storeProfiles/storeProfile.model.js";
import { recordAuditLog } from "../auditLogs/auditLog.model.js";

/* ---------------- WEBHOOK IDEMPOTENCY LEDGER ---------------- */
interface IWebhookEvent extends Document {
  provider: string;
  externalEventId: string;
  eventType: string;
  processedAt: Date;
}

const webhookEventSchema = new Schema<IWebhookEvent>({
  provider: { type: String, required: true },
  externalEventId: { type: String, required: true, unique: true },
  eventType: { type: String, required: true },
  processedAt: { type: Date, default: Date.now },
});

export const WebhookEventModel = mongoose.model<IWebhookEvent>("WebhookEvent", webhookEventSchema);

export const paymentRouter = Router({ mergeParams: true });
paymentRouter.use(authenticate, resolveTenantContext({ requireStore: true }));

// Record payment (cash / pay_at_counter / card_pos / cod)
paymentRouter.post(
  "/orders/:orderId/payments",
  requirePermission("payment:record"),
  validateRequest({
    body: z.object({
      method: z.enum(PAYMENT_METHODS),
      amountMinor: z.number().int().min(1),
      externalRef: z.string().trim().max(100).optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const result = await withTransaction(async (session) => {
        const opts = session ? { session } : {};
        const order = await OrderModel.findOne(
          scopeFilter(req.tenant!, { _id: String(req.params.orderId) }),
          null,
          opts
        );
        if (!order) throw new NotFoundError("Order not found in this store");
        if (order.orderStatus === "cancelled") {
          throw new ValidationError("Cannot record payment for a cancelled order");
        }

        const [payment] = await PaymentModel.create(
          [
            scopeFilter(req.tenant!, {
              orderId: order._id,
              method: req.body.method,
              amountMinor: req.body.amountMinor,
              status: "captured",
              provider: req.body.method === "online" ? "sandbox" : "manual",
              externalRef: req.body.externalRef || "",
              recordedBy: req.tenant!.userId,
            }),
          ],
          opts
        );

        const allCaptured = await PaymentModel.find(
          scopeFilter(req.tenant!, { orderId: order._id, status: "captured" }),
          null,
          opts
        ).lean();
        const totalPaid = allCaptured.reduce((s, p) => s + p.amountMinor, 0);

        order.paymentStatus = totalPaid >= order.totalMinor ? "paid" : "partially_paid";
        await order.save(opts);

        await recordAuditLog({
          organizationId: req.tenant!.orgId,
          storeId: req.tenant!.storeId,
          actorUserId: req.tenant!.userId,
          action: "PAYMENT_RECORDED",
          targetType: "Payment",
          targetId: payment!._id.toString(),
          afterDiff: { orderId: order._id.toString(), method: payment!.method, amountMinor: payment!.amountMinor },
          requestId: req.requestId,
        });

        return { payment: payment!, orderPaymentStatus: order.paymentStatus };
      });

      return sendSuccess(res, result, 201);
    } catch (err) {
      next(err);
    }
  }
);

// Issue Refund (strictly permission-gated: refund:issue)
paymentRouter.post(
  "/orders/:orderId/refunds",
  requirePermission("refund:issue"),
  validateRequest({
    body: z.object({
      paymentId: z.string().min(1),
      amountMinor: z.number().int().min(1),
      reason: z.string().trim().min(3).max(240),
    }),
  }),
  async (req, res, next) => {
    try {
      const result = await withTransaction(async (session) => {
        const opts = session ? { session } : {};
        const order = await OrderModel.findOne(
          scopeFilter(req.tenant!, { _id: String(req.params.orderId) }),
          null,
          opts
        );
        if (!order) throw new NotFoundError("Order not found");

        // Atomic concurrency-safe balance reservation: prevents concurrent over-refunding!
        const updatedPayment = await PaymentModel.findOneAndUpdate(
          scopeFilter(req.tenant!, {
            _id: req.body.paymentId,
            orderId: String(req.params.orderId),
            status: "captured",
            $expr: {
              $lte: [
                { $add: [{ $ifNull: ["$refundedMinor", 0] }, req.body.amountMinor] },
                "$amountMinor",
              ],
            },
          }),
          { $inc: { refundedMinor: req.body.amountMinor } },
          { new: true, ...opts }
        );

        if (!updatedPayment) {
          const exists = await PaymentModel.findOne(
            scopeFilter(req.tenant!, {
              _id: req.body.paymentId,
              orderId: String(req.params.orderId),
              status: "captured",
            }),
            null,
            opts
          ).lean();
          if (!exists) throw new NotFoundError("Captured payment not found for this order");
          throw new ValidationError("Refund amount exceeds captured payment balance");
        }

        const [refund] = await RefundModel.create(
          [
            scopeFilter(req.tenant!, {
              orderId: order._id,
              paymentId: updatedPayment._id,
              amountMinor: req.body.amountMinor,
              reason: req.body.reason,
              status: "processed",
              issuedBy: req.tenant!.userId,
            }),
          ],
          opts
        );

        const allCaptured = await PaymentModel.find(
          scopeFilter(req.tenant!, { orderId: order._id, status: "captured" }),
          null,
          opts
        ).lean();
        const totalCaptured = allCaptured.reduce((s, p) => s + p.amountMinor, 0);
        const totalRefunded = allCaptured.reduce((s, p) => s + (p.refundedMinor || 0), 0);

        order.paymentStatus =
          totalRefunded >= totalCaptured
            ? "refunded"
            : totalCaptured - totalRefunded >= order.totalMinor
              ? "paid"
              : "partially_paid";
        await order.save(opts);

        await recordAuditLog({
          organizationId: req.tenant!.orgId,
          storeId: req.tenant!.storeId,
          actorUserId: req.tenant!.userId,
          action: "REFUND_ISSUED",
          targetType: "Refund",
          targetId: refund!._id.toString(),
          afterDiff: { orderId: order._id.toString(), amountMinor: refund!.amountMinor, reason: refund!.reason },
          requestId: req.requestId,
        });

        return { refund: refund!, orderPaymentStatus: order.paymentStatus };
      });

      return sendSuccess(res, result, 201);
    } catch (err) {
      next(err);
    }
  }
);

// GST-ready receipt data
paymentRouter.get("/orders/:orderId/receipt", requirePermission("order:read"), async (req, res, next) => {
  try {
    const [order, payments, profile, settings] = await Promise.all([
      OrderModel.findOne(scopeFilter(req.tenant!, { _id: String(req.params.orderId) })).lean(),
      PaymentModel.find(scopeFilter(req.tenant!, { orderId: String(req.params.orderId) })).lean(),
      StoreProfileModel.findOne(scopeFilter(req.tenant!)).lean(),
      StoreSettingsModel.findOne(scopeFilter(req.tenant!)).lean(),
    ]);
    if (!order) throw new NotFoundError("Order not found");

    return sendSuccess(res, {
      receipt: {
        orderNumber: order.orderNumber,
        issuedAt: order.createdAt,
        storeName: profile?.displayName || "CafeFlow Store",
        storeAddress: profile?.address || null,
        gstNumber: settings?.gstNumber || "",
        channel: order.channel,
        tableCode: order.tableCodeSnapshot,
        items: order.items,
        subtotalMinor: order.subtotalMinor,
        discountMinor: order.discountMinor,
        taxMinor: order.taxMinor,
        deliveryFeeMinor: order.deliveryFeeMinor,
        totalMinor: order.totalMinor,
        currency: order.currency,
        paymentStatus: order.paymentStatus,
        payments: payments.map((p) => ({ method: p.method, amountMinor: p.amountMinor, status: p.status })),
      },
    });
  } catch (err) {
    next(err);
  }
});

/* ---------------- SANDBOX PAYMENT WEBHOOK (HMAC + IDEMPOTENCY) ---------------- */
export const webhookRouter = Router();

webhookRouter.post("/payments/sandbox", async (req, res, next) => {
  try {
    const sig = req.header("x-sandbox-signature") || "";
    const expected = crypto
      .createHmac("sha256", env.SANDBOX_WEBHOOK_SECRET)
      .update(JSON.stringify(req.body))
      .digest("hex");

    const sigBuf = Buffer.from(sig, "utf8");
    const expBuf = Buffer.from(expected, "utf8");
    if (!sig || sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      throw new UnauthorizedError("Invalid webhook signature", "INVALID_WEBHOOK_SIGNATURE");
    }

    const { eventId, eventType, orderId, amountMinor } = req.body as {
      eventId?: string;
      eventType?: string;
      orderId?: string;
      amountMinor?: number;
    };
    if (!eventId || !eventType || !orderId) {
      throw new ValidationError("Missing required webhook fields");
    }

    try {
      await WebhookEventModel.create({
        provider: "sandbox",
        externalEventId: eventId,
        eventType,
      });
    } catch (dupErr) {
      if (
        typeof dupErr === "object" &&
        dupErr !== null &&
        "code" in dupErr &&
        (dupErr as { code?: number }).code === 11000
      ) {
        return sendSuccess(res, { duplicate: true, eventId });
      }
      throw dupErr;
    }

    if (eventType === "payment.captured") {
      await withTransaction(async (session) => {
        const opts = session ? { session } : {};
        const order = await OrderModel.findById(orderId, null, opts);
        if (order && order.orderStatus !== "cancelled") {
          await PaymentModel.create(
            [
              {
                organizationId: order.organizationId,
                storeId: order.storeId,
                orderId: order._id,
                method: "online",
                amountMinor: amountMinor || order.totalMinor,
                status: "captured",
                provider: "sandbox",
                externalRef: eventId,
              },
            ],
            opts
          );
          const allCaptured = await PaymentModel.find(
            { orderId: order._id, status: "captured" },
            null,
            opts
          ).lean();
          const totalPaid = allCaptured.reduce((s, p) => s + p.amountMinor, 0);
          order.paymentStatus = totalPaid >= order.totalMinor ? "paid" : "partially_paid";
          await order.save(opts);
        }
      });
    } else if (eventType === "payment.failed") {
      const order = await OrderModel.findById(orderId);
      if (order && order.paymentStatus !== "paid") {
        await PaymentModel.create({
          organizationId: order.organizationId,
          storeId: order.storeId,
          orderId: order._id,
          method: "online",
          amountMinor: amountMinor || order.totalMinor,
          status: "failed",
          provider: "sandbox",
          externalRef: eventId,
        });
        order.paymentStatus = "failed";
        await order.save();
      }
    }

    return sendSuccess(res, { processed: true, eventId });
  } catch (err) {
    next(err);
  }
});
