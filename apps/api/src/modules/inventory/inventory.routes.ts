import { Router } from "express";
import { z } from "zod";
import { authenticate } from "../../middleware/authenticate.js";
import { resolveTenantContext } from "../../middleware/resolveTenantContext.js";
import { requirePermission } from "../../middleware/requirePermission.js";
import { validateRequest } from "../../middleware/validateRequest.js";
import { scopeFilter } from "../../database/scope.js";
import { withTransaction } from "../../database/transaction.js";
import { sendSuccess } from "../../shared/response.js";
import { NotFoundError, ValidationError } from "../../shared/errors.js";
import {
  InventoryItemModel,
  PurchaseOrderModel,
  StockMovementModel,
  SupplierModel,
} from "./inventory.model.js";
import { recordAuditLog } from "../auditLogs/auditLog.model.js";

export const inventoryRouter = Router({ mergeParams: true });
inventoryRouter.use(authenticate, resolveTenantContext({ requireStore: true }));

inventoryRouter.get("/inventory/items", requirePermission("inventory:read"), async (req, res, next) => {
  try {
    const items = await InventoryItemModel.find(scopeFilter(req.tenant!)).sort({ name: 1 }).lean();
    const lowStock = items.filter((i) => i.currentQty <= i.reorderLevel);
    return sendSuccess(res, { items, lowStockCount: lowStock.length });
  } catch (err) {
    next(err);
  }
});

inventoryRouter.post(
  "/inventory/items",
  requirePermission("inventory:manage"),
  validateRequest({
    body: z.object({
      sku: z.string().trim().toUpperCase().min(2).max(30),
      name: z.string().trim().min(1).max(100),
      unit: z.string().trim().min(1).max(20).default("pcs"),
      initialQty: z.number().min(0).default(0),
      reorderLevel: z.number().min(0).default(10),
      unitCostMinor: z.number().int().min(0).default(0),
    }),
  }),
  async (req, res, next) => {
    try {
      const { initialQty, ...rest } = req.body;
      const item = await InventoryItemModel.create(
        scopeFilter(req.tenant!, { ...rest, currentQty: initialQty })
      );
      if (initialQty > 0) {
        await StockMovementModel.create(
          scopeFilter(req.tenant!, {
            inventoryItemId: item._id,
            deltaQty: initialQty,
            balanceAfter: initialQty,
            reason: "manual_adjustment",
            note: "Initial opening stock",
            actorUserId: req.tenant!.userId,
          })
        );
      }
      return sendSuccess(res, { item }, 201);
    } catch (err) {
      next(err);
    }
  }
);

inventoryRouter.post(
  "/inventory/movements",
  requirePermission("inventory:manage"),
  validateRequest({
    body: z.object({
      inventoryItemId: z.string().min(1),
      deltaQty: z.number().refine((n) => n !== 0, "deltaQty must be non-zero"),
      reason: z.enum(["purchase", "order_sale", "wastage", "manual_adjustment"]),
      note: z.string().trim().max(200).default(""),
    }),
  }),
  async (req, res, next) => {
    try {
      const result = await withTransaction(async (session) => {
        const opts = session ? { session } : {};
        const delta = req.body.deltaQty as number;

        // Atomic conditional $inc prevents concurrent negative stock race conditions!
        const query = scopeFilter(req.tenant!, {
          _id: req.body.inventoryItemId,
          ...(delta < 0 ? { currentQty: { $gte: Math.abs(delta) } } : {}),
        });

        const item = await InventoryItemModel.findOneAndUpdate(
          query,
          { $inc: { currentQty: delta } },
          { new: true, ...opts }
        );

        if (!item) {
          const exists = await InventoryItemModel.findOne(
            scopeFilter(req.tenant!, { _id: req.body.inventoryItemId }),
            null,
            opts
          ).lean();
          if (!exists) throw new NotFoundError("Inventory item not found in this store");
          throw new ValidationError("Insufficient stock balance for this movement");
        }

        const nextBalance = item.currentQty;

        const [movement] = await StockMovementModel.create(
          [
            scopeFilter(req.tenant!, {
              inventoryItemId: item._id,
              deltaQty: req.body.deltaQty,
              balanceAfter: nextBalance,
              reason: req.body.reason,
              note: req.body.note,
              actorUserId: req.tenant!.userId,
            }),
          ],
          opts
        );

        await recordAuditLog({
          organizationId: req.tenant!.orgId,
          storeId: req.tenant!.storeId,
          actorUserId: req.tenant!.userId,
          action: "STOCK_MOVEMENT_RECORDED",
          targetType: "InventoryItem",
          targetId: item._id.toString(),
          afterDiff: { deltaQty: req.body.deltaQty, balanceAfter: nextBalance, reason: req.body.reason },
          requestId: req.requestId,
        });

        return { item, movement: movement! };
      });

      return sendSuccess(res, result, 201);
    } catch (err) {
      next(err);
    }
  }
);

inventoryRouter.get("/inventory/movements", requirePermission("inventory:read"), async (req, res, next) => {
  try {
    const movements = await StockMovementModel.find(scopeFilter(req.tenant!))
      .populate("inventoryItemId", "sku name unit")
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    return sendSuccess(res, { movements });
  } catch (err) {
    next(err);
  }
});

inventoryRouter.get("/suppliers", requirePermission("inventory:read"), async (req, res, next) => {
  try {
    const suppliers = await SupplierModel.find(scopeFilter(req.tenant!)).sort({ name: 1 }).lean();
    return sendSuccess(res, { suppliers });
  } catch (err) {
    next(err);
  }
});

inventoryRouter.post(
  "/suppliers",
  requirePermission("inventory:manage"),
  validateRequest({
    body: z.object({
      name: z.string().trim().min(2).max(100),
      contactName: z.string().trim().max(80).default(""),
      phone: z.string().trim().max(30).default(""),
      email: z.string().trim().max(120).default(""),
    }),
  }),
  async (req, res, next) => {
    try {
      const supplier = await SupplierModel.create(scopeFilter(req.tenant!, req.body));
      return sendSuccess(res, { supplier }, 201);
    } catch (err) {
      next(err);
    }
  }
);

inventoryRouter.get("/purchase-orders", requirePermission("inventory:read"), async (req, res, next) => {
  try {
    const purchaseOrders = await PurchaseOrderModel.find(scopeFilter(req.tenant!))
      .populate("supplierId", "name contactName phone")
      .populate("items.inventoryItemId", "sku name unit")
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    return sendSuccess(res, { purchaseOrders });
  } catch (err) {
    next(err);
  }
});

inventoryRouter.post(
  "/purchase-orders",
  requirePermission("inventory:manage"),
  validateRequest({
    body: z.object({
      supplierId: z.string().min(1),
      items: z
        .array(
          z.object({
            inventoryItemId: z.string().min(1),
            quantity: z.number().min(1),
            unitCostMinor: z.number().int().min(0),
          })
        )
        .min(1),
    }),
  }),
  async (req, res, next) => {
    try {
      const supplier = await SupplierModel.findOne(
        scopeFilter(req.tenant!, { _id: req.body.supplierId })
      ).lean();
      if (!supplier) throw new NotFoundError("Supplier not found in this store");

      // Cross-document ownership check: every referenced inventoryItemId MUST belong to this store!
      const uniqueItemIds = [
        ...new Set(req.body.items.map((i: { inventoryItemId: string }) => i.inventoryItemId)),
      ];
      const validItemCount = await InventoryItemModel.countDocuments(
        scopeFilter(req.tenant!, { _id: { $in: uniqueItemIds } })
      );
      if (validItemCount !== uniqueItemIds.length) {
        throw new NotFoundError("One or more inventory items not found in this store");
      }

      const totalCostMinor = req.body.items.reduce(
        (sum: number, i: { quantity: number; unitCostMinor: number }) =>
          sum + Math.round(i.quantity * i.unitCostMinor),
        0
      );

      const po = await PurchaseOrderModel.create(
        scopeFilter(req.tenant!, {
          supplierId: supplier._id,
          items: req.body.items,
          totalCostMinor,
          status: "ordered",
        })
      );
      return sendSuccess(res, { purchaseOrder: po }, 201);
    } catch (err) {
      next(err);
    }
  }
);

inventoryRouter.patch(
  "/purchase-orders/:poId/receive",
  requirePermission("inventory:manage"),
  async (req, res, next) => {
    try {
      const po = await withTransaction(async (session) => {
        const opts = session ? { session } : {};
        // Atomic status claim prevents concurrent double-receipt of the same PO!
        const claimed = await PurchaseOrderModel.findOneAndUpdate(
          scopeFilter(req.tenant!, { _id: String(req.params.poId), status: "ordered" }),
          { $set: { status: "received", receivedAt: new Date() } },
          { new: true, ...opts }
        );
        if (!claimed) {
          const exists = await PurchaseOrderModel.findOne(
            scopeFilter(req.tenant!, { _id: String(req.params.poId) }),
            null,
            opts
          ).lean();
          if (!exists) throw new NotFoundError("Purchase order not found");
          throw new ValidationError("Purchase order already received or cancelled");
        }

        for (const line of claimed.items) {
          const updatedItem = await InventoryItemModel.findOneAndUpdate(
            scopeFilter(req.tenant!, { _id: line.inventoryItemId }),
            { $inc: { currentQty: line.quantity } },
            { new: true, ...opts }
          );
          if (updatedItem) {
            await StockMovementModel.create(
              [
                scopeFilter(req.tenant!, {
                  inventoryItemId: updatedItem._id,
                  deltaQty: line.quantity,
                  balanceAfter: updatedItem.currentQty,
                  reason: "purchase",
                  note: `Received PO ${claimed._id.toString()}`,
                  refId: claimed._id.toString(),
                  actorUserId: req.tenant!.userId,
                }),
              ],
              opts
            );
          }
        }
        return claimed;
      });

      return sendSuccess(res, { purchaseOrder: po });
    } catch (err) {
      next(err);
    }
  }
);
