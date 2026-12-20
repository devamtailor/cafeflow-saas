import type { PermissionKey, RoleKey } from "@cafeflow/contracts";

export interface AuthContext {
  userId: string;
  sessionId: string;
  email: string;
  isPlatformAdmin: boolean;
}

export interface TenantContext {
  userId: string;
  orgId: string;
  storeId?: string;
  orgRole: RoleKey;
  storeRole?: RoleKey;
  permissions: Set<PermissionKey>;
  isPlatformAdmin: boolean;
}

declare global {
  namespace Express {
    interface Request {
      requestId: string;
      auth?: AuthContext;
      tenant?: TenantContext;
    }
  }
}

export {};
