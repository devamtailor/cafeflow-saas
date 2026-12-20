import { Router } from "express";
import { z } from "zod";
import { createOrgSchema, createStoreSchema, inviteMemberSchema } from "@cafeflow/contracts";
import { authenticate } from "../../middleware/authenticate.js";
import { resolveTenantContext } from "../../middleware/resolveTenantContext.js";
import { requirePermission } from "../../middleware/requirePermission.js";
import { validateRequest } from "../../middleware/validateRequest.js";
import { sendSuccess } from "../../shared/response.js";
import * as orgService from "./organization.service.js";
import { StoreModel } from "../stores/store.model.js";
import { StoreMembershipModel } from "../memberships/membership.model.js";
import { ConflictError, NotFoundError } from "../../shared/errors.js";
import { recordAuditLog } from "../auditLogs/auditLog.model.js";
import { assertStoreCreationEntitlement } from "../subscriptions/entitlement.service.js";

export const orgRouter = Router();

// Create Organization + Initial Store
orgRouter.post(
  "/",
  authenticate,
  validateRequest({ body: createOrgSchema }),
  async (req, res, next) => {
    try {
      const data = await orgService.createOrganizationWithInitialStore(
        req.auth!.userId,
        req.body,
        req.requestId
      );
      return sendSuccess(res, data, 201);
    } catch (err) {
      next(err);
    }
  }
);

// Get Organization
orgRouter.get(
  "/:orgId",
  authenticate,
  resolveTenantContext(),
  requirePermission("org:read"),
  async (req, res, next) => {
    try {
      const organization = await orgService.getOrganization(req.tenant!);
      return sendSuccess(res, { organization });
    } catch (err) {
      next(err);
    }
  }
);

// Update Organization
orgRouter.patch(
  "/:orgId",
  authenticate,
  resolveTenantContext(),
  requirePermission("org:update"),
  validateRequest({
    body: z.object({
      name: z.string().trim().min(2).max(100).optional(),
      legalName: z.string().trim().max(120).optional(),
      timezone: z.string().trim().max(60).optional(),
      defaultCurrency: z.string().trim().toUpperCase().length(3).optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const organization = await orgService.updateOrganization(req.tenant!, req.body, req.requestId);
      return sendSuccess(res, { organization });
    } catch (err) {
      next(err);
    }
  }
);

// Members & Invitations
orgRouter.get(
  "/:orgId/members",
  authenticate,
  resolveTenantContext(),
  requirePermission("member:read"),
  async (req, res, next) => {
    try {
      const data = await orgService.listOrganizationMembers(req.tenant!);
      return sendSuccess(res, data);
    } catch (err) {
      next(err);
    }
  }
);

orgRouter.post(
  "/:orgId/invitations",
  authenticate,
  resolveTenantContext(),
  requirePermission("member:invite"),
  validateRequest({ body: inviteMemberSchema }),
  async (req, res, next) => {
    try {
      const data = await orgService.createInvitation(req.tenant!, req.body, req.requestId);
      return sendSuccess(res, data, 201);
    } catch (err) {
      next(err);
    }
  }
);

orgRouter.patch(
  "/:orgId/members/:memberId",
  authenticate,
  resolveTenantContext(),
  requirePermission("member:manage"),
  validateRequest({
    body: z.object({
      roleKey: z.enum(["org_admin", "store_manager", "cashier", "kitchen_staff", "waiter"]).optional(),
      status: z.enum(["active", "suspended"]).optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const membership = await orgService.updateMemberStatusOrRole(
        req.tenant!,
        String(req.params.memberId || ""),
        req.body,
        req.requestId
      );
      return sendSuccess(res, { membership });
    } catch (err) {
      next(err);
    }
  }
);

// Audit Logs
orgRouter.get(
  "/:orgId/audit-logs",
  authenticate,
  resolveTenantContext(),
  requirePermission("audit:read"),
  async (req, res, next) => {
    try {
      const logs = await orgService.listAuditLogs(req.tenant!, Number(req.query.limit || 50));
      return sendSuccess(res, { logs });
    } catch (err) {
      next(err);
    }
  }
);

// Stores under Organization
orgRouter.get(
  "/:orgId/stores",
  authenticate,
  resolveTenantContext(),
  requirePermission("store:read"),
  async (req, res, next) => {
    try {
      const isOrgWide =
        req.tenant!.isPlatformAdmin ||
        req.tenant!.orgRole === "org_owner" ||
        req.tenant!.orgRole === "org_admin";

      const filter: Record<string, unknown> = {
        organizationId: req.tenant!.orgId,
        status: { $ne: "archived" },
      };

      if (!isOrgWide) {
        const assigned = await StoreMembershipModel.find({
          organizationId: req.tenant!.orgId,
          userId: req.tenant!.userId,
          status: "active",
        })
          .select("storeId")
          .lean();
        filter._id = { $in: assigned.map((a) => a.storeId) };
      }

      const stores = await StoreModel.find(filter).sort({ createdAt: 1 }).lean();
      return sendSuccess(res, { stores });
    } catch (err) {
      next(err);
    }
  }
);

orgRouter.post(
  "/:orgId/stores",
  authenticate,
  resolveTenantContext(),
  requirePermission("store:create"),
  validateRequest({ body: createStoreSchema }),
  async (req, res, next) => {
    try {
      await assertStoreCreationEntitlement(req.tenant!.orgId);
      const dup = await StoreModel.findOne({ slug: req.body.slug }).lean();
      if (dup) throw new ConflictError("Store slug already in use");

      const store = await StoreModel.create({
        organizationId: req.tenant!.orgId,
        name: req.body.name,
        code: req.body.code,
        slug: req.body.slug,
        timezone: req.body.timezone || "Asia/Kolkata",
        currency: req.body.currency || "INR",
      });

      await recordAuditLog({
        organizationId: req.tenant!.orgId,
        storeId: store._id.toString(),
        actorUserId: req.tenant!.userId,
        action: "STORE_CREATED",
        targetType: "Store",
        targetId: store._id.toString(),
        afterDiff: { name: store.name, code: store.code, slug: store.slug },
        requestId: req.requestId,
      });

      return sendSuccess(res, { store }, 201);
    } catch (err) {
      next(err);
    }
  }
);

orgRouter.get(
  "/:orgId/stores/:storeId",
  authenticate,
  resolveTenantContext({ requireStore: true }),
  requirePermission("store:read"),
  async (req, res, next) => {
    try {
      const store = await StoreModel.findOne({
        _id: req.tenant!.storeId,
        organizationId: req.tenant!.orgId,
      }).lean();
      if (!store) throw new NotFoundError("Store not found");
      return sendSuccess(res, { store });
    } catch (err) {
      next(err);
    }
  }
);

export const invitationRouter = Router();

invitationRouter.post(
  "/accept",
  authenticate,
  validateRequest({ body: z.object({ token: z.string().min(10) }) }),
  async (req, res, next) => {
    try {
      const data = await orgService.acceptInvitation(
        req.auth!.userId,
        req.auth!.email,
        req.body.token,
        req.requestId
      );
      return sendSuccess(res, data);
    } catch (err) {
      next(err);
    }
  }
);
