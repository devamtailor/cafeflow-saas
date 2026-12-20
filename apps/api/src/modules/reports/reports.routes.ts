import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { resolveTenantContext } from "../../middleware/resolveTenantContext.js";
import { requirePermission } from "../../middleware/requirePermission.js";
import { scopeFilter } from "../../database/scope.js";
import { sendSuccess } from "../../shared/response.js";
import { OrderModel, PaymentModel } from "../orders/order.model.js";
import { StoreModel } from "../stores/store.model.js";

export const storeReportsRouter = Router({ mergeParams: true });
storeReportsRouter.use(authenticate, resolveTenantContext({ requireStore: true }));

storeReportsRouter.get("/reports/sales", requirePermission("report:store:read"), async (req, res, next) => {
  try {
    const dateFilter: Record<string, unknown> = {};
    if (typeof req.query.from === "string" || typeof req.query.to === "string") {
      const range: Record<string, Date> = {};
      if (typeof req.query.from === "string") range.$gte = new Date(req.query.from);
      if (typeof req.query.to === "string") range.$lte = new Date(req.query.to);
      dateFilter.createdAt = range;
    }

    const [orders, payments] = await Promise.all([
      OrderModel.find(
        scopeFilter(req.tenant!, { orderStatus: { $ne: "cancelled" }, ...dateFilter })
      ).lean(),
      PaymentModel.find(
        scopeFilter(req.tenant!, { status: "captured", ...dateFilter })
      ).lean(),
    ]);

    const totalRevenueMinor = orders.reduce((s, o) => s + o.totalMinor, 0);
    const orderCount = orders.length;
    const avgOrderValueMinor = orderCount > 0 ? Math.round(totalRevenueMinor / orderCount) : 0;

    const byChannel: Record<string, { count: number; revenueMinor: number }> = {};
    const productTotals = new Map<string, { name: string; qty: number; revenueMinor: number }>();

    for (const o of orders) {
      byChannel[o.channel] = byChannel[o.channel] || { count: 0, revenueMinor: 0 };
      byChannel[o.channel]!.count += 1;
      byChannel[o.channel]!.revenueMinor += o.totalMinor;

      for (const item of o.items) {
        const key = item.productId.toString();
        const curr = productTotals.get(key) || { name: item.nameSnapshot, qty: 0, revenueMinor: 0 };
        curr.qty += item.quantity;
        curr.revenueMinor += item.lineSubtotalMinor;
        productTotals.set(key, curr);
      }
    }

    const byPaymentMethod: Record<string, { count: number; amountMinor: number }> = {};
    for (const p of payments) {
      byPaymentMethod[p.method] = byPaymentMethod[p.method] || { count: 0, amountMinor: 0 };
      byPaymentMethod[p.method]!.count += 1;
      byPaymentMethod[p.method]!.amountMinor += p.amountMinor;
    }

    const topProducts = [...productTotals.values()]
      .sort((a, b) => b.revenueMinor - a.revenueMinor)
      .slice(0, 10);

    return sendSuccess(res, {
      report: {
        totalRevenueMinor,
        orderCount,
        avgOrderValueMinor,
        byChannel,
        byPaymentMethod,
        topProducts,
      },
    });
  } catch (err) {
    next(err);
  }
});

export const orgReportsRouter = Router({ mergeParams: true });
orgReportsRouter.use(authenticate, resolveTenantContext());

orgReportsRouter.get(
  "/reports/consolidated",
  requirePermission("report:org:read"),
  async (req, res, next) => {
    try {
      const [stores, orders] = await Promise.all([
        StoreModel.find({ organizationId: req.tenant!.orgId, status: { $ne: "archived" } }).lean(),
        OrderModel.find({
          organizationId: req.tenant!.orgId,
          orderStatus: { $ne: "cancelled" },
        }).lean(),
      ]);

      const storeStats = stores.map((store) => {
        const storeOrders = orders.filter((o) => o.storeId.toString() === store._id.toString());
        const revenueMinor = storeOrders.reduce((s, o) => s + o.totalMinor, 0);
        return {
          storeId: store._id.toString(),
          storeName: store.name,
          storeCode: store.code,
          orderCount: storeOrders.length,
          revenueMinor,
        };
      });

      const totalRevenueMinor = storeStats.reduce((s, x) => s + x.revenueMinor, 0);
      const totalOrders = storeStats.reduce((s, x) => s + x.orderCount, 0);

      return sendSuccess(res, {
        consolidated: {
          totalRevenueMinor,
          totalOrders,
          storeCount: stores.length,
          stores: storeStats,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);
