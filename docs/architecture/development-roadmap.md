# CafeFlow — Phased Development Roadmap (Phases 0–6)

> **Milestone Rule:** **Phase 1 is a security-critical gate.** No menu, ordering, POS, or reporting module may be built until Phase 1 tenant isolation, RBAC, and session security pass all automated isolation tests.

---

## Phase 0: Architecture, Repository & Foundation
- **Scope:** Monorepo workspace (`npm` / `pnpm` workspaces), TypeScript strict configs, ESLint/Prettier, `packages/contracts`, `apps/api` bootstrap (Express, Helmet, CORS, Pino logger, Zod env config, `/health/live`, `/health/ready`, error handler), `apps/web` bootstrap (Vite, React, TS, Tailwind, TanStack Query, React Router), Docker Compose local MongoDB Replica Set (`rs0`), Vitest + Supertest harness.
- **Dependencies:** Approved Architecture Review (this baseline).
- **Expected Deliverables:** Building monorepo, passing health integration test, local replica-set script, OpenAPI generator wiring.
- **Acceptance Criteria:** `npm run build` and `npm test` pass cleanly from a fresh clone with `.env.example` copied.
- **Security Checks:** Fail-fast env validation; Helmet headers enabled; zero secrets in Git; log redaction verified.
- **Definition of Done:** Clean CI green on lint, typecheck, build, and health tests.

---

## Phase 1: Authentication, Organizations, Memberships, Stores & Tenant Isolation *(Security-Critical Gate)*
- **Scope:** `users`, `sessions`, `organizations`, `organizationMemberships`, `stores`, `storeMemberships`, `invitations`, `roles`, `permissions`, `auditLogs`; registration, email verification, login, rotating `HttpOnly` refresh cookies with reuse detection, logout, password reset; transactional org onboarding; invitations & workspace switching; centralized `resolveTenantContext` & `requirePermission`; initial Auth + Workspace Switcher UI.
- **Dependencies:** Phase 0 complete.
- **Expected Deliverables:** Working Auth + Multi-Org/Multi-Store API + UI + full **7-scenario Tenant Isolation Test Suite**.
- **Acceptance Criteria:** Users can create multiple orgs/stores, invite staff with scoped roles, switch workspaces, and all cross-tenant/privilege-escalation attempts are blocked.
- **Test Requirements:** Unit tests for RBAC resolver; Supertest tests for refresh reuse revocation, org onboarding transaction rollback, and all 7 tenant-isolation invariants.
- **Security Checks:** No `localStorage` tokens; mass-assignment blocked (`isPlatformAdmin`, `roleKey`); revoked member immediately blocked; sensitive mutations logged in `auditLogs`.
- **Definition of Done:** 100% pass on Phase 1 security & tenant-isolation test suite.

---

## Phase 2: Store Profiles, Branding, Menu & Products
- **Scope:** `storeProfiles`, `storeSettings`, `categories`, `products` (with variants & add-ons), `taxes`, `discounts`; S3-compatible + local dev image upload abstraction; Store Manager dashboard UI for profile, branding, opening hours, and menu CRUD.
- **Dependencies:** Phase 1 complete.
- **Expected Deliverables:** Store-scoped menu & profile management APIs + Owner/Manager UI + public `GET /api/v1/public/stores/:storeSlug` serializer.
- **Acceptance Criteria:** Store A's menu/profile edits never affect Store B; public endpoint exposes only published products and public store fields.
- **Test Requirements:** Upload MIME/size rejection tests, compound unique slug/category tests, cross-store menu isolation tests, RTL form tests.
- **Security Checks:** Strict magic-byte image validation (no raw SVG); public serializer strips private fields.
- **Definition of Done:** Verified CRUD + isolation tests + clean build.

---

## Phase 3: Tables, QR Codes, Public Customer Storefront & Ordering
- **Scope:** `tables`, `qrCodes` (opaque random tokens + rotation), `customers`, `orders` (purchase-time snapshots + `Idempotency-Key`), `payments` (COD / pay-at-counter); dedicated `/s/:storeSlug` mobile-first storefront with `?qr=:token` validation, guest & authenticated checkout, order confirmation & tracking.
- **Dependencies:** Phase 2 complete.
- **Expected Deliverables:** End-to-end QR Scan → Storefront → Cart → Server-Priced Order → Order Tracking flow + `/admin` Storefront Preview.
- **Acceptance Criteria:** Manipulated client prices ignored; inactive/rotated QR rejected; duplicate submissions return single order; Dine-In requires no delivery address; Delivery requires address.
- **Test Requirements:** Concurrency idempotency test, server-side pricing tamper test, QR rotation test, Playwright E2E mobile storefront journey.
- **Security Checks:** No Mongo `_id` in QR codes; guest order tracking requires signed token; storefront has zero admin chrome.
- **Definition of Done:** Full Playwright + Supertest + build green.

---

## Phase 4: Kitchen Display System (KDS), POS & Billing
- **Scope:** `kitchenTickets`, `refunds`; dedicated dark-mode KDS board (`/kds`) with item-level & ticket-level prep updates; touch-optimized POS register (`/pos`) for walk-in orders; explicit payment recording (`cash`, `card_pos`, `pay_at_counter`), receipt generation, and permission-gated refunds.
- **Dependencies:** Phase 3 complete.
- **Expected Deliverables:** KDS & POS surfaces, transactional order+ticket creation, refund audit trail.
- **Acceptance Criteria:** Cashier cannot issue refunds unless granted `refund:issue`; Kitchen Staff can only transition prep states; payment status remains independent of kitchen status.
- **Test Requirements:** Role-boundary tests for Cashier/Kitchen/Waiter, partial/full refund math tests, Playwright POS & KDS E2E.
- **Security Checks:** Payment mutations strictly backend-controlled and audit-logged.
- **Definition of Done:** End-to-end counter & kitchen workflows verified.

---

## Phase 5: Inventory, Suppliers, Customers & Reports
- **Scope:** `ingredients`, `inventoryItems`, `recipes`, append-only `stockMovements`, `suppliers`, `purchaseOrders`; low-stock job notifications; store-level & consolidated org-level sales reports (revenue, orders, AOV, top products, payment breakdown, date filters).
- **Dependencies:** Phase 4 complete.
- **Expected Deliverables:** Ledger-based inventory management + Store & Consolidated Org Analytics dashboards.
- **Acceptance Criteria:** Every stock change produces a traceable `stockMovements` entry; consolidated org reports aggregate strictly across authorized stores.
- **Test Requirements:** Aggregation accuracy tests with minor-unit precision, cross-org report isolation tests.
- **Security Checks:** Only `org_owner`/`org_admin` can view consolidated multi-branch reports.
- **Definition of Done:** Verified ledger accuracy and report isolation.

---

## Phase 6: SaaS Subscription Management & Commercial Readiness
- **Scope:** `subscriptions` (plans, store/staff limits, feature entitlements, trial/grace/suspension lifecycle), `reservations`, `staffShifts`, production observability, Pluggable Billing Provider adapter (only after commercial pricing is approved).
- **Dependencies:** Phase 5 complete + approved commercial pricing & gateway selection.
- **Expected Deliverables:** Entitlement middleware (`requireEntitlement`), plan limit enforcement, production runbooks.
- **Acceptance Criteria:** Exceeding store/staff plan limits returns clear `402`/`403 ENTITLEMENT_LIMIT_REACHED`; suspended orgs cannot accept new orders.
- **Security Checks:** Webhook signature verification + idempotency ledger.
- **Definition of Done:** Production readiness checklist passed.
