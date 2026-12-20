# CafeFlow — Implementation Plan & Consistency Verification

> **Execution Gate:** Per project governance, implementation does **not** begin until this architecture package is reviewed and explicitly approved.

---

## 1. Cross-Document Consistency Audit (Pre-Implementation Check)

Before freezing the architecture baseline, all 14 architecture/security/product documents were cross-checked for contradictions:

| Check | Result | Resolution / Confirmation |
|---|---|---|
| Tenant hierarchy across DB, API, Frontend | **Consistent** | `Platform → Organization → Store` enforced identically in `stores.organizationId`, `/api/v1/orgs/:orgId/stores/:storeId/*`, and `/org/:orgId/store/:storeId/*` |
| Role keys across Auth, DB, Frontend | **Consistent** | 8 roles (`platform_admin`, `org_owner`, `org_admin`, `store_manager`, `cashier`, `kitchen_staff`, `waiter`, `customer`) mapped to `resource:action` permissions |
| Storefront route & QR token format | **Consistent** | Public storefront `/s/:storeSlug` paired with opaque `?qr=:token` resolved via `GET /api/v1/public/stores/:storeSlug/qr/:qrToken` |
| Financial representation | **Consistent** | Integer minor units (`*Minor`) + ISO `currency` across `products`, `orders`, `payments`, `refunds`, and `reports` |
| MongoDB transaction requirement | **Consistent** | Explicitly requires MongoDB Replica Set (`rs0`) in local Docker/Homebrew dev and Atlas in production |
| Clean-room separation from legacy `CafeFlow/` | **Verified** | `CafeFlow-New/` is a separate directory with an independent Git repository and zero copied source files or assets |

---

## 2. Recommended First Implementation Milestone (After Approval)

### Milestone A: Phase 0 + Phase 1 (Foundation + Security-Critical Multi-Tenant Core)
1. **Phase 0 (Days 1–2):**
   - Initialize monorepo `package.json` workspaces (`apps/api`, `apps/web`, `packages/contracts`), strict `tsconfig.base.json`, ESLint, Vitest.
   - Add `infrastructure/docker-compose.yml` running MongoDB single-node Replica Set (`rs0`) for local transactions.
   - Build `apps/api` core shell (`env.ts`, `logger.ts`, `errors.ts`, `errorHandler.ts`, `requestId.ts`, `connection.ts`, `transaction.ts`, `scope.ts`, `/api/v1/health/*`).
   - Build `apps/web` core shell (Vite, React, TS, Tailwind design tokens, TanStack Query, React Router).
2. **Phase 1 (Days 3–7 — Security Gate):**
   - Implement `users`, `sessions`, `roles`, `permissions`, `organizations`, `organizationMemberships`, `stores`, `storeMemberships`, `invitations`, `auditLogs`.
   - Implement Auth endpoints (register, verify email, login, rotating `HttpOnly` refresh cookie + reuse detection, logout, password reset).
   - Implement `authenticate`, `resolveTenantContext`, and `requirePermission` middleware.
   - Implement transactional `POST /api/v1/orgs`, `POST /api/v1/orgs/:orgId/stores`, `POST /api/v1/orgs/:orgId/invitations`, and `GET /api/v1/me/workspaces`.
   - Write and execute the **mandatory 7-scenario Tenant-Isolation & RBAC Test Suite** via Vitest + Supertest before moving to Phase 2.
3. **Phase 1 Frontend:**
   - Implement Auth flows (in-memory access token + single-flight refresh interceptor), Organization Onboarding Wizard, Workspace Switcher, and Role-Protected Layout shells.
