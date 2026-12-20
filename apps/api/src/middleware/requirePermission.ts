import type { NextFunction, Request, Response } from "express";
import type { PermissionKey } from "@cafeflow/contracts";
import { ForbiddenError, UnauthorizedError } from "../shared/errors.js";

export function requirePermission(permission: PermissionKey) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.tenant) {
      return next(new UnauthorizedError("Tenant context required"));
    }
    if (req.tenant.isPlatformAdmin || req.tenant.permissions.has(permission)) {
      return next();
    }
    return next(
      new ForbiddenError(`Missing required permission: ${permission}`, "PERMISSION_DENIED")
    );
  };
}

export function requirePlatformAdmin(req: Request, _res: Response, next: NextFunction) {
  if (!req.auth) {
    return next(new UnauthorizedError());
  }
  if (!req.auth.isPlatformAdmin) {
    return next(new ForbiddenError("Platform administrator access required", "PLATFORM_ADMIN_ONLY"));
  }
  return next();
}
