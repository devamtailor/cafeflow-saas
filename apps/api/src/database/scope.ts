import mongoose from "mongoose";
import type { TenantContext } from "../types/express.js";

export function toObjectId(id: string): mongoose.Types.ObjectId {
  return new mongoose.Types.ObjectId(id);
}

/**
 * Mandatory tenant scoping helper. Ensures every tenant-owned query carries
 * organizationId (and storeId when store-scoped) derived from verified TenantContext.
 */
export function scopeFilter<T extends Record<string, unknown>>(
  ctx: Pick<TenantContext, "orgId" | "storeId">,
  extra: T = {} as T
): T & { organizationId: mongoose.Types.ObjectId; storeId?: mongoose.Types.ObjectId } {
  return {
    ...extra,
    organizationId: toObjectId(ctx.orgId),
    ...(ctx.storeId ? { storeId: toObjectId(ctx.storeId) } : {}),
  };
}
