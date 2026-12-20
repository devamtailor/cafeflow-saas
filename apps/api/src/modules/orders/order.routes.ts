import { Router } from "express";
import { z } from "zod";
import { ORDER_STATUSES } from "@cafeflow/contracts";
import { authenticate } from "../../middleware/authenticate.js";
import { resolveTenantContext } from "../../middleware/resolveTenantContext.js";
import { requirePermission } from "../../middleware/requirePermission.js";
import { validateRequest } from "../../middleware/validateRequest.js";
import { scopeFilter } from "../../database/scope.js";
import { sendSuccess } from "../../shared/response.js";
import { CustomerModel, OrderModel } from "./order.model.js";
import { transitionOrderStatus } from "./order.service.js";

export const orderRouter = Router({ mergeParams: true });
orderRouter.use(authenticate, resolveTenantContext({ requireStore: true }));

orderRouter.get("/orders", requirePermission("order:read"), async (req, res, next) => {
  try {
    const extra: Record<string, unknown> = {};
    if (typeof req.query.status === "string" && req.query.status !== "all") {
      extra.orderStatus = req.query.status;
    }
    if (typeof req.query.channel === "string" && req.query.channel !== "all") {
      extra.channel = req.query.channel;
    }

    const orders = await OrderModel.find(scopeFilter(req.tenant!, extra))
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    return sendSuccess(res, { orders });
  } catch (err) {
    next(err);
  }
});

orderRouter.patch(
  "/orders/:orderId/status",
  requirePermission("order:transition"),
  validateRequest({ body: z.object({ status: z.enum(ORDER_STATUSES) }) }),
  async (req, res, next) => {
    try {
      const order = await transitionOrderStatus({
        orgId: req.tenant!.orgId,
        storeId: req.tenant!.storeId!,
        orderId: String(req.params.orderId),
        nextStatus: req.body.status,
        actorUserId: req.tenant!.userId,
        requestId: req.requestId,
      });
      return sendSuccess(res, { order });
    } catch (err) {
      next(err);
    }
  }
);

orderRouter.get("/customers", requirePermission("customer:read"), async (req, res, next) => {
  try {
    const customers = await CustomerModel.find(scopeFilter(req.tenant!))
      .sort({ lastOrderAt: -1 })
      .limit(100)
      .lean();
    return sendSuccess(res, { customers });
  } catch (err) {
    next(err);
  }
});
