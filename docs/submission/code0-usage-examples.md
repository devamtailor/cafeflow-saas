# Code0 Usage Examples — Honest Status & Ready-to-Execute Tasks

> **Honesty & Attribution Notice:** No genuine Code0 interaction transcripts or screenshots currently exist in this repository. All prior engineering work in this workspace was executed in Antigravity and is **not** represented as Code0 usage. Before sending the final Frigga Cloud Labs submission, execute 3–5 of the real CafeFlow-New tasks below directly inside **Code0**, save the genuine outputs/screenshots in `docs/submission/code0-examples/`, and fill in the observed results below.

---

## 5 Ready-to-Execute Real Tasks for Code0 (on `CafeFlow-New`)

### Task 1 — Frontend Validation Enhancement (Menu Product Form)
- **Target File:** `apps/web/src/features/store/StoreWorkspacePages.tsx`
- **Prompt to Run in Code0:** *"Inspect `StoreMenuPage` in `apps/web/src/features/store/StoreWorkspacePages.tsx`. Add client-side validation so negative or zero prices and missing category selection show clear inline error messages before submitting, and display API errors if `POST /products` fails."*
- **Verification:** `pnpm --filter @cafeflow/web typecheck && pnpm --filter @cafeflow/web build`
- **Evidence Path:** `docs/submission/code0-examples/example-01-menu-validation.md`

### Task 2 — Backend Role-Based Authorization Test (Cashier vs. Store Manager)
- **Target File:** `apps/api/src/tests/audit-readiness.test.ts`
- **Prompt to Run in Code0:** *"Add a Vitest + Supertest test in `apps/api/src/tests/audit-readiness.test.ts` verifying that a `cashier` can operate POS (`POST /pos/orders`) on their assigned branch, but receives `403` when attempting to create a menu product (`POST /products`) or invite a member (`POST /invitations`)."*
- **Verification:** `pnpm --filter @cafeflow/api test`
- **Evidence Path:** `docs/submission/code0-examples/example-02-cashier-rbac-test.md`

### Task 3 — API Pagination Improvement (Orders Listing)
- **Target File:** `apps/api/src/modules/orders/order.routes.ts`
- **Prompt to Run in Code0:** *"Inspect `GET /orders` in `apps/api/src/modules/orders/order.routes.ts`. Add optional `page` and `limit` query parameters (validated with Zod, max limit 100) and return `meta: { page, limit, total }` alongside `orders` without breaking existing callers."*
- **Verification:** `pnpm --filter @cafeflow/api test`
- **Evidence Path:** `docs/submission/code0-examples/example-03-orders-pagination.md`

### Task 4 — Tenant-Isolation Edge Case Review (Public Storefront & QR Token)
- **Target File:** `apps/api/src/modules/orders/public.routes.ts`
- **Prompt to Run in Code0:** *"Review `apps/api/src/modules/orders/public.routes.ts` for any cross-tenant or inactive-table leakage when a valid QR token from Store A is submitted against Store B's public slug `/api/v1/public/stores/:storeSlug/orders`. Confirm how it behaves and add a regression test if missing."*
- **Verification:** `pnpm --filter @cafeflow/api test`
- **Evidence Path:** `docs/submission/code0-examples/example-04-qr-cross-store-review.md`

### Task 5 — Frontend Loading & Error Recovery UX (Waiter Floor)
- **Target File:** `apps/web/src/features/ops/WaiterFloorPage.tsx`
- **Prompt to Run in Code0:** *"Review `WaiterFloorPage.tsx` and add a retry button when `tablesQ.isError` or `ordersQ.isError` occurs, plus a last-updated timestamp indicator so floor staff know the polling state."*
- **Verification:** `pnpm --filter @cafeflow/web typecheck && pnpm --filter @cafeflow/web build`
- **Evidence Path:** `docs/submission/code0-examples/example-05-waiter-floor-ux.md`
