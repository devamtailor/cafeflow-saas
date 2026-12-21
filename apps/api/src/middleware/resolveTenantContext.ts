import type { NextFunction, Request, Response } from "express";
import mongoose from "mongoose";
import { ROLE_PERMISSIONS, type PermissionKey, type RoleKey } from "@cafeflow/contracts";
import { ForbiddenError, NotFoundError, UnauthorizedError, ValidationError } from "../shared/errors.js";
import { OrganizationModel } from "../modules/organizations/organization.model.js";
import { OrganizationMembershipModel, StoreMembershipModel } from "../modules/memberships/membership.model.js";
import { StoreModel } from "../modules/stores/store.model.js";

/**
 * Derives immutable TenantContext strictly from authenticated user identity and
 * verified database memberships — NEVER trusting organizationId/storeId from req.body.
 */
export function resolveTenantContext(options: { requireStore?: boolean } = {}) {
  return async (req: Request, _res: Response, next: NextFunction) => {
    try {
      if (!req.auth) {
        throw new UnauthorizedError();
      }

      const orgId = typeof req.params.orgId === "string" ? req.params.orgId : "";
      if (!orgId || !mongoose.Types.ObjectId.isValid(orgId)) {
        throw new ValidationError("Valid organization ID is required in route");
      }

      const storeId = typeof req.params.storeId === "string" ? req.params.storeId : undefined;
      if (options.requireStore && (!storeId || !mongoose.Types.ObjectId.isValid(storeId))) {
        throw new ValidationError("Valid store ID is required in route");
      }

      // Platform admin bypass (still validates org & store existence!)
      if (req.auth.isPlatformAdmin) {
        const org = await OrganizationModel.findOne({
          _id: orgId,
          status: { $ne: "archived" },
        }).lean();
        if (!org) {
          throw new NotFoundError("Organization not found", "ORG_NOT_FOUND");
        }
        if (storeId) {
          const store = await StoreModel.findOne({ _id: storeId, organizationId: orgId }).lean();
          if (!store) throw new NotFoundError("Store not found in this organization", "STORE_NOT_FOUND");
        }
        req.tenant = Object.freeze({
          userId: req.auth.userId,
          orgId,
          storeId,
          orgRole: "platform_admin" as RoleKey,
          storeRole: storeId ? ("platform_admin" as RoleKey) : undefined,
          permissions: new Set<PermissionKey>(ROLE_PERMISSIONS.platform_admin),
          isPlatformAdmin: true,
        });
        return next();
      }

      // Verify active membership BEFORE querying OrganizationModel to prevent
      // tenant existence & suspension-status enumeration by unauthorized users.
      const orgMembership = await OrganizationMembershipModel.findOne({
        organizationId: orgId,
        userId: req.auth.userId,
        status: "active",
      }).lean();

      if (!orgMembership) {
        throw new ForbiddenError("You do not belong to this organization", "TENANT_ACCESS_DENIED");
      }

      const org = await OrganizationModel.findOne({
        _id: orgId,
        status: { $ne: "archived" },
      }).lean();
      if (!org) {
        throw new NotFoundError("Organization not found", "ORG_NOT_FOUND");
      }
      if (org.status === "suspended") {
        throw new ForbiddenError("Organization is currently suspended", "ORG_SUSPENDED");
      }

      const permissions = new Set<PermissionKey>(ROLE_PERMISSIONS[orgMembership.roleKey] || []);
      let storeRole: RoleKey | undefined;

      if (storeId) {
        if (!mongoose.Types.ObjectId.isValid(storeId)) {
          throw new ValidationError("Invalid store ID");
        }

        const isOrgWideRole =
          orgMembership.roleKey === "org_owner" || orgMembership.roleKey === "org_admin";

        if (!isOrgWideRole) {
          // Verify store membership BEFORE revealing whether storeId exists in this org
          const storeMembership = await StoreMembershipModel.findOne({
            organizationId: orgId,
            storeId,
            userId: req.auth.userId,
            status: "active",
          }).lean();

          if (!storeMembership) {
            throw new ForbiddenError("You do not have access to this store", "STORE_ACCESS_DENIED");
          }

          storeRole = storeMembership.roleKey;
          permissions.clear();
          for (const p of ROLE_PERMISSIONS[storeMembership.roleKey] || []) {
            permissions.add(p);
          }
        } else {
          storeRole = orgMembership.roleKey;
        }

        const store = await StoreModel.findOne({
          _id: storeId,
          organizationId: orgId,
          status: { $ne: "archived" },
        }).lean();

        if (!store) {
          throw new NotFoundError("Store not found in this organization", "STORE_NOT_FOUND");
        }
      }

      req.tenant = Object.freeze({
        userId: req.auth.userId,
        orgId,
        storeId,
        orgRole: orgMembership.roleKey,
        storeRole,
        permissions,
        isPlatformAdmin: false,
      });

      next();
    } catch (err) {
      next(err);
    }
  };
}
