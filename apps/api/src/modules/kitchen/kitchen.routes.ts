import { Router } from "express";
import { z } from "zod";
import { KITCHEN_TICKET_STATUSES } from "@cafeflow/contracts";
import { authenticate } from "../../middleware/authenticate.js";
import { resolveTenantContext } from "../../middleware/resolveTenantContext.js";
import { requirePermission } from "../../middleware/requirePermission.js";
import { validateRequest } from "../../middleware/validateRequest.js";
import { scopeFilter } from "../../database/scope.js";
import { sendSuccess } from "../../shared/response.js";
import { NotFoundError } from "../../shared/errors.js";
import { KitchenTicketModel, OrderModel } from "../orders/order.model.js";

export const kitchenRouter = Router({ mergeParams: true });
kitchenRouter.use(authenticate, resolveTenantContext({ requireStore: true }));

kitchenRouter.get("/kitchen/tickets", requirePermission("kitchen:read"), async (req, res, next) => {
  try {
    const includeBumped = req.query.includeBumped === "true";
    const filter = scopeFilter(
      req.tenant!,
      includeBumped ? {} : { status: { $in: ["queued", "preparing", "ready"] } }
    );
    const tickets = await KitchenTicketModel.find(filter).sort({ createdAt: 1 }).limit(100).lean();
    return sendSuccess(res, { tickets });
  } catch (err) {
    next(err);
  }
});

kitchenRouter.patch(
  "/kitchen/tickets/:ticketId",
  requirePermission("kitchen:operate"),
  validateRequest({ body: z.object({ status: z.enum(KITCHEN_TICKET_STATUSES) }) }),
  async (req, res, next) => {
    try {
      const ticket = await KitchenTicketModel.findOne(
        scopeFilter(req.tenant!, { _id: String(req.params.ticketId) })
      );
      if (!ticket) throw new NotFoundError("Kitchen ticket not found");

      ticket.status = req.body.status;
      if (req.body.status === "preparing" && !ticket.startedAt) ticket.startedAt = new Date();
      if (req.body.status === "ready") ticket.readyAt = new Date();
      if (req.body.status === "bumped") ticket.bumpedAt = new Date();
      await ticket.save();

      // Synchronize parent Order.orderStatus (never touches paymentStatus!)
      const mappedOrderStatus =
        req.body.status === "preparing"
          ? "preparing"
          : req.body.status === "ready"
          ? "ready"
          : req.body.status === "bumped"
          ? "completed"
          : null;

      if (mappedOrderStatus) {
        await OrderModel.updateOne(
          scopeFilter(req.tenant!, { _id: ticket.orderId, orderStatus: { $ne: "cancelled" } }),
          { $set: { orderStatus: mappedOrderStatus } }
        );
      }

      return sendSuccess(res, { ticket });
    } catch (err) {
      next(err);
    }
  }
);

kitchenRouter.patch(
  "/kitchen/tickets/:ticketId/items/:itemId",
  requirePermission("kitchen:operate"),
  validateRequest({ body: z.object({ itemStatus: z.enum(["queued", "preparing", "ready"]) }) }),
  async (req, res, next) => {
    try {
      const ticket = await KitchenTicketModel.findOne(
        scopeFilter(req.tenant!, { _id: String(req.params.ticketId) })
      );
      if (!ticket) throw new NotFoundError("Kitchen ticket not found");

      const item = ticket.items.find((i) => i._id?.toString() === String(req.params.itemId));
      if (!item) throw new NotFoundError("Ticket item not found");

      item.itemStatus = req.body.itemStatus;
      await ticket.save();

      return sendSuccess(res, { ticket });
    } catch (err) {
      next(err);
    }
  }
);
