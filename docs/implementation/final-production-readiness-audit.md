# CafeFlow — Independent Final Production Readiness Audit

**Audit Date:** 2026-12-21  
**Project Audited:** `/Users/devamtailor/.t3/scratch/2026-12-20-step-1-get-the-project-bbf533e1/CafeFlow-New`  
**Baseline Audited:** Commit `1d04dff` (Phases 0–6 complete)  
**Legacy Repository Status:** `CafeFlow/` untouched at commit `9c248df`  
**Audit Method:** Direct source-code inspection across all backend modules, middleware, models, frontend surfaces, and configuration; targeted security/concurrency/transaction fixes; automated Vitest + Supertest verification; and live Chromium Playwright E2E execution.

---

## 1. Executive Summary

CafeFlow (`CafeFlow-New`) is an independently engineered, clean-room multi-tenant MERN + TypeScript modular monolith (`pnpm` workspace: `@cafeflow/contracts`, `@cafeflow/api`, `@cafeflow/web`).

During this independent audit, **3 Critical** and **4 High** backend defects were identified in the Phase 0–6 baseline and **remediated and regression-tested**:
- **CRITICAL-01:** `withTransaction()` silently fell back to non-transactional execution on standalone MongoDB even in production. **Fixed:** fails closed (`503 ATOMIC_TRANSACTIONS_UNAVAILABLE`) whenever `NODE_ENV === "production"` or `{ requireTransaction: true }`.
- **CRITICAL-02:** Inventory debit and Purchase Order receipt used read-then-save patterns vulnerable to concurrent negative stock and PO double-receipt race conditions. **Fixed:** replaced with atomic conditional MongoDB `findOneAndUpdate` guards inside `withTransaction()`.
- **CRITICAL-03:** Refund issuance checked remaining refundable balance in JS memory before inserting a refund, allowing concurrent over-refunding. **Fixed:** added `refundedMinor` on `Payment` and enforced an atomic `$expr` balance guard inside `withTransaction()`.
- **HIGH-01:** Suspended organizations were not blocked in `resolveTenantContext` or public storefront routes. **Fixed:** suspended orgs now return `403 ORG_SUSPENDED` (staff APIs) and `404 STOREFRONT_UNAVAILABLE` (public storefront).
- **HIGH-02:** Cookie-authenticated `POST /auth/refresh` and `POST /auth/logout` lacked explicit CSRF `Origin` validation and global CORS rejected origins with `500` instead of `403`. **Fixed:** added `verifyCsrfOrigin` and converted CORS rejection to `403 ForbiddenError`.
- **HIGH-03:** `GET /orgs/:orgId/stores` returned all org stores to store-scoped roles (Waiter/Cashier/Kitchen Staff). **Fixed:** scoped store list by active `StoreMembership` for store-scoped roles.
- **HIGH-04:** `StoreSettings` channel toggles (`acceptingDineIn`, `acceptingTakeaway`, `acceptingDelivery`) and `minDeliveryOrderMinor` were stored but not enforced during order creation. **Fixed:** enforced in `order.service.ts`.

After fixes, **all 24 API Vitest tests (8 suites)**, **1 Web RTL test**, **TypeScript checks**, **production builds**, and **2 live Playwright Chromium E2E suites (covering Journeys 1, 3, 4, 5, 6, 7, 12)** pass.

However, **significant non-security gaps remain before pilot or production**, primarily:
1. Several admin frontend pages (`Profile`, `Inventory`, `Reports`, `Members`, `Subscription`) currently render raw `<pre>{JSON.stringify(...)}</pre>` instead of interactive CRUD UIs, and there is no dedicated Waiter `/floor` UI or permission-filtered sidebar navigation.
2. Local MongoDB is standalone (Docker not installed on this workstation), so true multi-document ACID transaction rollback could only be verified structurally and via fail-closed `503` testing — not on a live Replica Set.
3. External adapters (Email, Payment Gateway, Object Storage) are local/sandbox implementations only; `SANDBOX_WEBHOOK_SECRET` and `COOKIE_SECURE` require strict production enforcement.

**Final Readiness Classification:** **Ready for staging** (after deploying with MongoDB Replica Set and HTTPS/env hardening; **not** ready for limited pilot or production review until frontend admin JSON views are replaced with real forms/tables and external adapters are wired).

---

## 2. Verified Completed Functionality

| Area | Verification Method | Status |
|---|---|---|
| Monorepo build (`contracts`, `api`, `web`) & `tsc --noEmit` | `pnpm build && pnpm typecheck` | **VERIFIED PASS** |
| Health & readiness (`/api/v1/health/live`, `/health/ready`, `/openapi.json`) | Vitest (`health.test.ts`, 3 tests) | **VERIFIED PASS** |
| Auth (register, email verify, login, logout, refresh rotation, reuse detection, revocation, password reset, CSRF origin check) | Vitest (`phase1-security.test.ts`, `audit-readiness.test.ts`) | **VERIFIED PASS** |
| Multi-tenant isolation (all 7 mandatory invariants + store-scoped Waiter store list + suspended org blocking) | Vitest (`phase1-security.test.ts`, `audit-readiness.test.ts`) + Playwright Journey 12 | **VERIFIED PASS** |
| StoreProfile, StoreSettings, magic-byte image upload validation, Menu Categories/Products/Variants/Add-ons, Taxes & Discounts | Vitest (`phase2-menu.test.ts`) + Playwright Journey 3 | **VERIFIED PASS** |
| Tables, Opaque QR tokens (`qr_...`), QR rotation, Public Storefront `/s/:storeSlug`, server-priced ordering, order snapshots, idempotency, channel/minimum toggles | Vitest (`phase3-ordering.test.ts`) + Playwright Journeys 4 & 5 | **VERIFIED PASS** |
| POS counter ordering, KDS ticket progression, Payments, GST receipts, HMAC-verified deduplicated Sandbox Webhooks, atomic Refund concurrency guard | Vitest (`phase4-ops.test.ts`, `audit-readiness.test.ts`) + Playwright Journeys 6 & 7 | **VERIFIED PASS** |
| Append-only `StockMovement` inventory ledger, atomic stock debit & PO receipt concurrency guards, Store & Org consolidated reports | Vitest (`phase5-inventory-reports.test.ts`, `audit-readiness.test.ts`) | **VERIFIED PASS** |
| Subscriptions, plan store-limit entitlements, Platform Admin org overview & suspension | Vitest (`phase6-saas.test.ts`, `audit-readiness.test.ts`) | **VERIFIED PASS** |

---

## 3. Critical Security & Integrity Findings

| ID | Severity | Finding | Location | Status |
|---|---|---|---|---|
| **CRIT-01** | **Critical** | `withTransaction()` silently fell back to non-transactional execution on standalone MongoDB without checking `NODE_ENV`, risking partial financial/inventory writes in production. | `apps/api/src/database/transaction.ts` | **FIXED & VERIFIED** |
| **CRIT-02** | **Critical** | `POST /inventory/movements` and `PATCH /purchase-orders/:poId/receive` checked stock / PO status in JS memory before saving, allowing concurrent negative stock and double-receipt of a PO. | `apps/api/src/modules/inventory/inventory.routes.ts` | **FIXED & VERIFIED** |
| **CRIT-03** | **Critical** | `POST /payments/:paymentId/refunds` summed prior refunds in JS memory before inserting, allowing concurrent requests to over-refund past the paid amount. | `apps/api/src/modules/orders/order.model.ts`, `apps/api/src/modules/payments/payment.routes.ts` | **FIXED & VERIFIED** |

---

## 4. High-Priority Findings

| ID | Severity | Finding | Location | Status |
|---|---|---|---|---|
| **HIGH-01** | **High** | Suspending an organization (`status: "suspended"`) did not block active staff API calls or public storefront ordering. | `apps/api/src/middleware/resolveTenantContext.ts`, `apps/api/src/modules/orders/public.routes.ts` | **FIXED & VERIFIED** |
| **HIGH-02** | **High** | Cookie-authenticated `/auth/refresh` and `/auth/logout` lacked explicit CSRF `Origin` checks, and global CORS returned `500` on disallowed origins. | `apps/api/src/modules/auth/auth.routes.ts`, `apps/api/src/app.ts` | **FIXED & VERIFIED** |
| **HIGH-03** | **High** | `GET /orgs/:orgId/stores` returned all organization branches to store-scoped roles (Waiter, Cashier, Kitchen Staff) rather than only their assigned branches. | `apps/api/src/modules/organizations/organization.routes.ts` | **FIXED & VERIFIED** |
| **HIGH-04** | **High** | `StoreSettings` channel toggles (`acceptingDineIn`, `acceptingTakeaway`, `acceptingDelivery`) and `minDeliveryOrderMinor` were not enforced by `order.service.ts`. | `apps/api/src/modules/orders/order.service.ts` | **FIXED & VERIFIED** |
| **HIGH-05** | **High** | Five frontend workspace pages (`Profile`, `Inventory`, `Reports`, `Members`, `Subscription`) render raw `JSON.stringify` output instead of interactive management UIs, and no dedicated Waiter `/floor` view exists yet. | `apps/web/src/features/store/StoreWorkspacePages.tsx` | **OPEN (Blocks Pilot/Prod)** |
| **HIGH-06** | **High** | `SANDBOX_WEBHOOK_SECRET` falls back to a hardcoded development default string (`"dev-sandbox-webhook-secret"`) if unset in env; must be strictly required and non-default in production. | `apps/api/src/modules/payments/payment.routes.ts` | **OPEN (Fix Before Prod)** |

---

## 5. Medium-Priority Findings

| ID | Severity | Finding | Location | Status |
|---|---|---|---|---|
| **MED-01** | **Medium** | `WorkspaceLayout` sidebar renders all navigation links regardless of the user's `ROLE_PERMISSIONS` (backend enforces 403 properly, but UI should hide unauthorized nav items). | `apps/web/src/layouts/WorkspaceLayout.tsx` | **OPEN** |
| **MED-02** | **Medium** | `Input` and `Select` components did not associate `<label htmlFor>` with `<input id>`, breaking accessibility and `getByLabel` testing. | `apps/web/src/components/ui.tsx` | **FIXED & VERIFIED** |
| **MED-03** | **Medium** | List endpoints (`orders`, `inventory/movements`, `customers`, `audit-logs`, `platform/organizations`) cap results at `.limit(100)` without cursor/page pagination metadata. | Multiple `*.routes.ts` | **OPEN** |
| **MED-04** | **Medium** | `reports.routes.ts` loads matching orders into Node.js memory to compute totals/top products instead of running a MongoDB `$group` aggregation pipeline. | `apps/api/src/modules/reports/reports.routes.ts` | **OPEN** |
| **MED-05** | **Medium** | `GET /tables` generates QR PNG data URLs dynamically for every table on every list request; should cache or generate on demand for venues with many tables. | `apps/api/src/modules/tables/table.routes.ts` | **OPEN** |
| **MED-06** | **Medium** | `LoginPage` checks `workspaces` state immediately after `await login(...)` in the same React render cycle before state settles; navigating to `/workspaces` reliably avoids stale closure redirects. | `apps/web/src/features/auth/AuthPages.tsx` | **OPEN** |
| **MED-07** | **Medium** | `Order` cancellation does not automatically reverse inventory consumption (no automatic recipe-based stock deduction on order placement exists yet; inventory movements are manual/PO-driven). | `apps/api/src/modules/orders/order.routes.ts` | **OPEN (Documented)** |

---

## 6. Low-Priority Findings

| ID | Severity | Finding | Location | Status |
|---|---|---|---|---|
| **LOW-01** | **Low** | `/api/v1/openapi.json` currently publishes a minimal stub (health endpoints only) rather than a full generated OpenAPI spec for all modules. | `apps/api/src/app.ts` | **OPEN** |
| **LOW-02** | **Low** | No dedicated rate-limit store (Redis) for multi-instance horizontal scaling; `express-rate-limit` currently uses in-memory storage. | `apps/api/src/middleware/rateLimit.ts` | **OPEN** |
| **LOW-03** | **Low** | `apps/api/src/app.ts` sets `trust proxy` nowhere; behind a reverse proxy (Nginx/Cloudflare/ALB), `req.ip` for rate limiting and audit logs will see the proxy IP unless `app.set("trust proxy", 1)` is configured. | `apps/api/src/app.ts` | **OPEN** |

---

## 7. Tenant-Isolation Test Results (Audit 2)

Executed via `pnpm --filter @cafeflow/api test` (`phase1-security.test.ts` + `audit-readiness.test.ts`) and Playwright (`e2e/journeys.spec.ts`):

1. **Org A cannot read Org B records:** **PASS** (`403`)
2. **Org A cannot modify Org B records:** **PASS** (`403`)
3. **Unauthorized store access rejected (Waiter on Branch 1 accessing Branch 2):** **PASS** (`403`)
4. **Waiter cannot perform owner-only operations:** **PASS** (`403`)
5. **Customer cannot access private org/store orders:** **PASS** (`403`)
6. **Public users cannot access private org settings:** **PASS** (`401`)
7. **Users cannot switch into organizations they do not belong to:** **PASS** (`403`)
8. **Store-scoped Waiter `GET /orgs/:orgId/stores` sees only assigned store:** **PASS** (verified in `audit-readiness.test.ts`)
9. **Suspended org blocks staff API (`403`) & public storefront (`404`):** **PASS** (verified in `audit-readiness.test.ts`)
10. **Browser direct cross-tenant URL navigation rejected with `403`:** **PASS** (verified in Playwright Journey 12)

---

## 8. Authentication Test Results (Audit 3)

Executed via `phase1-security.test.ts` and `audit-readiness.test.ts`:
- Registration + email verification + login + mass-assignment rejection (`isPlatformAdmin` ignored): **PASS**
- Refresh token rotation (old cookie invalidated on rotate): **PASS**
- Refresh token reuse detection (replaying rotated token revokes entire token family): **PASS**
- Logout + session revocation: **PASS**
- Password reset flow: **PASS**
- Cross-site `Origin` blocked with `403 CSRF_ORIGIN_MISMATCH` on `/auth/refresh` and `/auth/logout`: **PASS**
- HttpOnly + SameSite=Lax refresh cookie set on `/api/v1/auth`: **PASS** (Note: `COOKIE_SECURE=true` must be enabled in staging/production HTTPS env).

---

## 9. Financial & Order Integrity Results (Audit 4)

Executed via `phase3-ordering.test.ts`, `phase4-ops.test.ts`, and `audit-readiness.test.ts`:
- All monetary fields stored and computed in integer minor units (paise/cents): **VERIFIED**
- Client-manipulated prices ignored; server recalculates variants + add-ons + discounts + GST taxes: **PASS**
- Historical order snapshots (`nameSnapshot`, `unitBasePriceMinor`, `selectedVariant`, `selectedAddons`) immutable after product price updates: **PASS**
- Idempotency key prevents duplicate order creation: **PASS**
- Payment status independent of order status; invalid order transitions rejected (`400`): **PASS**
- HMAC-SHA256 webhook signature verification + invalid signature rejection (`401`) + duplicate webhook deduplication: **PASS**
- Concurrent refund race (`Promise.all` of two 100% refunds): **PASS** (exactly 1 succeeds with `201`, 1 fails with `400 REFUND_EXCEEDS_PAID`).

---

## 10. Inventory Integrity Results (Audit 5)

Executed via `phase5-inventory-reports.test.ts` and `audit-readiness.test.ts`:
- Append-only `StockMovement` ledger (no `PUT`/`PATCH`/`DELETE` routes exist on movements): **VERIFIED**
- Stock receipt + consumption + negative stock prevention (`400 INSUFFICIENT_STOCK`): **PASS**
- Concurrent stock debit race (`Promise.all` of two 7-unit debits against 10-unit stock): **PASS** (exactly 1 succeeds, 1 rejected with `400`, final stock `3`, never negative).
- Concurrent Purchase Order double-receive race (`Promise.all` of two `/receive` calls): **PASS** (exactly 1 succeeds, 1 rejected with `400`, stock incremented once).

---

## 11. MongoDB Transaction Findings (Audit 6)

- **Local Environment:** Homebrew `mongodb-community@9.0.9` runs as a standalone instance (`127.0.0.1:27017`). Docker is not installed on this workstation, so `docker-compose.yml` (`rs0` Replica Set) was verified by inspection, not executed locally.
- **`withTransaction()` Behavior:** Previously downgraded silently on standalone MongoDB in all environments (**CRIT-01**). Now explicitly checks `env.NODE_ENV === "production" || options?.requireTransaction`: if a Replica Set is unavailable, it aborts with `503 ServiceUnavailableError("ATOMIC_TRANSACTIONS_UNAVAILABLE")` instead of executing partial writes. Verified by automated test in `audit-readiness.test.ts`.
- **Indexes:** Tenant-scoped compound unique indexes exist across `Organization`, `Store`, `OrganizationMembership`, `StoreMembership`, `Category`, `Product`, `Table`, `QrCode`, `Order` (idempotency), `InventoryItem`, `Customer`, and `WebhookEvent`.

---

## 12. Frontend Audit Results (Audit 7)

Inspected all routes in `apps/web/src/App.tsx`, `WorkspaceLayout.tsx`, `AuthPages.tsx`, `StoreWorkspacePages.tsx`, `PosAndKdsPages.tsx`, and `PublicStorefrontPage.tsx`:
- **Working Interactive Surfaces:** Login, Register, Workspace Switcher & Org Onboarding, Store Orders (with live status transitions), Menu Management (categories + products), Tables & Opaque QR (create + PNG QR display + rotate token), POS Counter Register (cart + cash charge to KDS), KDS (5s polling + ticket bump), Public Customer Storefront `/s/:storeSlug` (QR dine-in + takeaway + cart + server-priced order confirmation), Platform Admin Overview metrics.
- **Confirmed Gaps:**
  - `StoreProfileAndReportsPage` renders raw `<pre>{JSON.stringify(data, null, 2)}</pre>` for Store Profile, Inventory, Reports, Org Members, and Subscription (**HIGH-05**).
  - No dedicated Waiter `/floor` UI yet (**HIGH-05**).
  - Sidebar does not filter links by `ROLE_PERMISSIONS` (**MED-01**).
  - No mock data is used in any production screen (all screens query `/api/v1` via TanStack Query).

---

## 13. Playwright End-to-End Results (Audit 8)

- **Tooling:** Installed `@playwright/test@1.66.1` and Chromium headless binary; ran against live `CafeFlow-New` API (`http://127.0.0.1:4000`) and Vite Web (`http://localhost:5174`) with isolated generated tenants.
- **Command Executed:** `pnpm exec playwright test --reporter=list`
- **Result:** **2 / 2 Playwright test specs PASSED (3.5s)**

| Documented Journey | Browser (Playwright) | API (Vitest/Supertest) | Honest Status |
|---|---|---|---|
| J1. New Owner Registration & Onboarding | **PASS** (`e2e/journeys.spec.ts`) | **PASS** (`phase1-security.test.ts`) | **VERIFIED E2E** |
| J2. Staff Invitation & Role Scoping | NOT RUN in browser | **PASS** (`phase1-security.test.ts`, `audit-readiness.test.ts`) | **API-ONLY** |
| J3. Store Profile & Menu Configuration | **PASS** (Menu CRUD in `e2e/journeys.spec.ts`) | **PASS** (`phase2-menu.test.ts`) | **VERIFIED E2E (Menu)** |
| J4. Table QR Generation & Dine-In Order | **PASS** (`e2e/journeys.spec.ts`) | **PASS** (`phase3-ordering.test.ts`) | **VERIFIED E2E** |
| J5. Takeaway / Delivery Guest Checkout | **PASS** (Takeaway in `e2e/journeys.spec.ts`) | **PASS** (`phase3-ordering.test.ts`) | **VERIFIED E2E (Takeaway)** |
| J6. POS Counter Order & Cash Payment | **PASS** (`e2e/journeys.spec.ts`) | **PASS** (`phase4-ops.test.ts`) | **VERIFIED E2E** |
| J7. KDS Order Preparation & Completion | **PASS** (`e2e/journeys.spec.ts`) | **PASS** (`phase4-ops.test.ts`) | **VERIFIED E2E** |
| J8. Payment Webhook & Refund Flow | NOT RUN in browser | **PASS** (`phase4-ops.test.ts`, `audit-readiness.test.ts`) | **API-ONLY** |
| J9. Inventory Receipt, Adjustment & PO | NOT RUN in browser (JSON view only) | **PASS** (`phase5-inventory-reports.test.ts`, `audit-readiness.test.ts`) | **API-ONLY** |
| J10. Multi-Store Consolidated Reporting | NOT RUN in browser (JSON view only) | **PASS** (`phase5-inventory-reports.test.ts`) | **API-ONLY** |
| J11. Platform Admin Org Suspension | NOT RUN in browser | **PASS** (`phase6-saas.test.ts`, `audit-readiness.test.ts`) | **API-ONLY** |
| J12. Multi-Tenant Isolation Attack | **PASS** (`e2e/journeys.spec.ts` — 403) | **PASS** (`phase1-security.test.ts`) | **VERIFIED E2E** |

---

## 14. External Integration Readiness (Audit 9)

- **Email (`ConsoleEmailProvider`):** Clean interface (`EmailProvider`); requires Resend/SES adapter implementation and verified sending domain before staging/production email delivery.
- **Payments (`SandboxPaymentAdapter`):** Clean interface (`PaymentProvider`); HMAC webhook verification + idempotency implemented. Must replace fallback `SANDBOX_WEBHOOK_SECRET` with mandatory env secret (**HIGH-06**) and integrate Razorpay/Stripe adapter before live payments.
- **Object Storage (`LocalStorageProvider`):** Magic-byte validation (`JPEG/PNG/WEBP`, 2 MB cap) implemented; must swap to S3/R2 adapter before multi-replica cloud deployment.
- **Production Security Config:** Set `NODE_ENV=production`, `COOKIE_SECURE=true`, HTTPS reverse proxy + `app.set("trust proxy", 1)`, strict `CORS_ALLOWED_ORIGINS`, strong 32+ char `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET`, and a real MongoDB Replica Set (`rs0` / Atlas).

---

## 15. Performance & Reliability Findings (Audit 10)

- **Frontend Bundle:** `dist/assets/index-*.js` is `406.18 kB` (`120.60 kB` gzip) and CSS is `15.93 kB` (`3.76 kB` gzip) — lean and well within target budgets; route-level `React.lazy` code-splitting can trim initial storefront load further.
- **Database & Query Hotspots:**
  - Add cursor/page pagination to list endpoints (**MED-03**).
  - Migrate `reports.routes.ts` from in-memory order iteration to MongoDB `$group` aggregation (**MED-04**).
  - Avoid regenerating QR PNG data URLs on every `GET /tables` call (**MED-05**).
  - Replace in-memory `express-rate-limit` with Redis store for multi-instance deployments (**LOW-02**).

---

## 16. Fixes Applied During This Audit

1. `apps/api/src/database/transaction.ts` — Fail-closed `503` in production or when `requireTransaction: true` if MongoDB Replica Set is unavailable (**CRIT-01**).
2. `apps/api/src/modules/inventory/inventory.routes.ts` — Atomic conditional `findOneAndUpdate` for stock debit and PO receipt inside `withTransaction()` (**CRIT-02**).
3. `apps/api/src/modules/orders/order.model.ts` & `apps/api/src/modules/payments/payment.routes.ts` — Added `refundedMinor` + atomic `$expr` balance guard for refunds inside `withTransaction()` (**CRIT-03**).
4. `apps/api/src/middleware/resolveTenantContext.ts` & `apps/api/src/modules/orders/public.routes.ts` — Blocked suspended organizations across staff and public APIs (**HIGH-01**).
5. `apps/api/src/modules/auth/auth.routes.ts` & `apps/api/src/app.ts` — Added CSRF `Origin` validation on cookie-authenticated auth routes and returned `403 ForbiddenError` on disallowed CORS origins (**HIGH-02**).
6. `apps/api/src/modules/organizations/organization.routes.ts` — Scoped `GET /orgs/:orgId/stores` to active `StoreMembership` for store-scoped roles (**HIGH-03**).
7. `apps/api/src/modules/orders/order.service.ts` — Enforced `StoreSettings` channel toggles and `minDeliveryOrderMinor` (**HIGH-04**).
8. `apps/web/src/components/ui.tsx` — Added `useId()` + `htmlFor`/`id` label association on `Input` and `Select` (**MED-02**).
9. `apps/api/src/tests/audit-readiness.test.ts`, `playwright.config.ts`, `e2e/journeys.spec.ts` — Added automated concurrency, CSRF, fail-closed transaction, suspended tenant, and live Chromium E2E tests.

---

## 17. Remaining Blockers Before Pilot / Production

1. **Frontend Admin CRUD UIs (HIGH-05):** Replace raw JSON views (`StoreProfile`, `Inventory`, `Reports`, `Members`, `Subscription`) with proper forms/tables, add permission-based sidebar filtering (`MED-01`), and build the Waiter `/floor` view.
2. **Replica Set Staging Test:** Run the full test suite and transaction-rollback tests against a live MongoDB Replica Set (`rs0` or Atlas).
3. **Production Secret & Proxy Hardening (HIGH-06, LOW-03):** Remove `SANDBOX_WEBHOOK_SECRET` fallback in production, enforce `COOKIE_SECURE=true`, and configure `trust proxy`.
4. **External Adapters:** Wire production Email (Resend/SES), S3/R2 object storage, and Payment Gateway (Razorpay/Stripe) when commercial credentials are approved.

---

## 18. Final Readiness Classification

**Classification:** **Ready for staging**

**Rationale:** The backend multi-tenant security model, authentication lifecycle, financial minor-unit pricing, atomic concurrency guards, and core customer/POS/KDS ordering flows are verified and pass all 24 API tests, 1 RTL test, and live Chromium Playwright E2E journeys. However, CafeFlow is **not yet ready for limited pilot or production review** due to raw-JSON admin views (`HIGH-05`), unverified live Replica Set rollback locally, and un-wired external email/storage/payment adapters.
