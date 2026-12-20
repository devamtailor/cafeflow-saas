import { Router } from "express";
import { z } from "zod";
import { SUBSCRIPTION_STATUSES } from "@cafeflow/contracts";
import { authenticate } from "../../middleware/authenticate.js";
import { resolveTenantContext } from "../../middleware/resolveTenantContext.js";
import { requirePermission, requirePlatformAdmin } from "../../middleware/requirePermission.js";
import { validateRequest } from "../../middleware/validateRequest.js";
import { sendSuccess } from "../../shared/response.js";
import { NotFoundError } from "../../shared/errors.js";
import { PlanModel, SubscriptionModel } from "./subscription.model.js";
import { ensureDefaultPlans } from "./entitlement.service.js";
import { OrganizationModel } from "../organizations/organization.model.js";
import { StoreModel } from "../stores/store.model.js";
import { UserModel } from "../users/user.model.js";
import { OrderModel } from "../orders/order.model.js";
import { recordAuditLog } from "../auditLogs/auditLog.model.js";

export const orgSubscriptionRouter = Router({ mergeParams: true });
orgSubscriptionRouter.use(authenticate, resolveTenantContext());

orgSubscriptionRouter.get(
  "/subscription",
  requirePermission("subscription:read"),
  async (req, res, next) => {
    try {
      await ensureDefaultPlans();
      const [subscription, plans, storeCount] = await Promise.all([
        SubscriptionModel.findOne({ organizationId: req.tenant!.orgId }).lean(),
        PlanModel.find({ isActive: true }).lean(),
        StoreModel.countDocuments({ organizationId: req.tenant!.orgId, status: { $ne: "archived" } }),
      ]);
      const activePlan = subscription
        ? plans.find((p) => p.code === subscription.planCode) || null
        : null;
      return sendSuccess(res, { subscription, activePlan, availablePlans: plans, usage: { storeCount } });
    } catch (err) {
      next(err);
    }
  }
);

export const platformRouter = Router();
platformRouter.use(authenticate, requirePlatformAdmin);

platformRouter.get("/overview", async (_req, res, next) => {
  try {
    const [organizations, stores, users, orders] = await Promise.all([
      OrganizationModel.countDocuments(),
      StoreModel.countDocuments(),
      UserModel.countDocuments(),
      OrderModel.countDocuments(),
    ]);
    return sendSuccess(res, { metrics: { organizations, stores, users, orders } });
  } catch (err) {
    next(err);
  }
});

platformRouter.get("/organizations", async (_req, res, next) => {
  try {
    const [organizations, subscriptions] = await Promise.all([
      OrganizationModel.find().sort({ createdAt: -1 }).limit(100).lean(),
      SubscriptionModel.find().lean(),
    ]);
    const subMap = new Map(subscriptions.map((s) => [s.organizationId.toString(), s]));
    return sendSuccess(res, {
      organizations: organizations.map((o) => ({
        ...o,
        subscription: subMap.get(o._id.toString()) || null,
      })),
    });
  } catch (err) {
    next(err);
  }
});

platformRouter.get("/plans", async (_req, res, next) => {
  try {
    await ensureDefaultPlans();
    const plans = await PlanModel.find().sort({ maxStores: 1 }).lean();
    return sendSuccess(res, { plans });
  } catch (err) {
    next(err);
  }
});

platformRouter.post(
  "/plans",
  validateRequest({
    body: z.object({
      code: z.string().trim().toLowerCase().min(2).max(30),
      name: z.string().trim().min(2).max(60),
      description: z.string().trim().max(240).default(""),
      maxStores: z.number().int().min(1),
      maxStaff: z.number().int().min(1),
      features: z.array(z.string()).default([]),
      billingInterval: z.enum(["monthly", "annual", "custom"]).default("monthly"),
      priceMinor: z.number().int().min(0).nullable().default(null),
    }),
  }),
  async (req, res, next) => {
    try {
      const plan = await PlanModel.create(req.body);
      return sendSuccess(res, { plan }, 201);
    } catch (err) {
      next(err);
    }
  }
);

platformRouter.put(
  "/organizations/:orgId/subscription",
  validateRequest({
    body: z.object({
      planCode: z.string().trim().toLowerCase(),
      status: z.enum(SUBSCRIPTION_STATUSES).default("active"),
    }),
  }),
  async (req, res, next) => {
    try {
      await ensureDefaultPlans();
      const orgId = String(req.params.orgId);
      const [org, plan] = await Promise.all([
        OrganizationModel.findById(orgId).lean(),
        PlanModel.findOne({ code: req.body.planCode }).lean(),
      ]);
      if (!org) throw new NotFoundError("Organization not found");
      if (!plan) throw new NotFoundError("Plan not found");

      const subscription = await SubscriptionModel.findOneAndUpdate(
        { organizationId: orgId },
        { $set: { planCode: plan.code, status: req.body.status } },
        { upsert: true, new: true }
      );

      await recordAuditLog({
        organizationId: orgId,
        actorUserId: req.auth!.userId,
        action: "SUBSCRIPTION_UPDATED",
        targetType: "Subscription",
        targetId: subscription._id.toString(),
        afterDiff: { planCode: plan.code, status: req.body.status },
        requestId: req.requestId,
      });

      return sendSuccess(res, { subscription, plan });
    } catch (err) {
      next(err);
    }
  }
);
