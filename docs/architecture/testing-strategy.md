# CafeFlow — Testing & Quality Strategy

---

## 1. Test Pyramid & Approved Tooling

| Layer | Tooling | Scope & Speed Target |
|---|---|---|
| **Unit Tests** | Vitest | Pure business logic: minor-unit money math, tax/discount calculation, status transition state machine, Zod schemas, permission resolver (<5s) |
| **API & Integration Tests** | Vitest + Supertest + Isolated MongoDB Replica Set | Full Express middleware stack (`authenticate`, `resolveTenantContext`, `requirePermission`, `validateRequest`), transactions, compound indexes, idempotency (<30s) |
| **Dedicated Tenant-Isolation & RBAC Suite** | Vitest + Supertest | Exhaustive cross-org, cross-store, and role-boundary negative tests (mandatory gate on every PR) |
| **Frontend Component Tests** | Vitest + React Testing Library | Form validation, permission-gated navigation, cart calculations, storefront error/empty states |
| **End-to-End Browser Tests** | Playwright | Critical commercial user journeys across mobile & desktop viewports against live API + MongoDB |

> **Honesty Rule:** Tests are never reported as passed unless actually executed against the built codebase and real test database.

---

## 2. Mandatory Tenant-Isolation Test Matrix (Phase 1 Gate)

Every tenant-scoped module must pass all 7 isolation invariants before merge:

1. **Org A cannot read Org B records:** `GET /orgs/:orgBId/stores/:storeBId/...` with Org A Owner token → `403 TENANT_ACCESS_DENIED`.
2. **Org A cannot modify Org B records:** `PATCH`/`DELETE` on Org B's stores, products, tables, or orders with Org A token → `403`.
3. **Store-scoped user cannot access sibling store:** Store Manager assigned only to Pune Branch requesting Mumbai Branch (same Org) → `403 STORE_ACCESS_DENIED`.
4. **Role boundary enforcement:** Waiter attempting Owner/Manager actions (`store:profile:write`, `menu:write`, `refund:issue`, `member:invite`) → `403 PERMISSION_DENIED`.
5. **Customer order privacy:** Customer A attempting to read Customer B's order by `orderNumber` or forged query param → `403` / `404`.
6. **Public storefront isolation:** Unauthenticated caller hitting `/orgs/:orgId/...` → `401`; calling `/public/stores/:slug` verifies private fields (`email`, `updatedBy`, `costPrice`, inactive tables) are absent.
7. **Unauthorized org switching / revoked membership:** Suspended or removed member attempting to access previously authorized org/store → `403` immediately (even before 15m JWT expires).

---

## 3. Additional Critical Test Categories

- **Auth & Session Security:** Refresh token rotation, refresh token reuse family revocation, expired access token rejection, password reset revoking all sessions.
- **Financial & Order Integrity:** Manipulated client prices ignored, negative/fractional quantities rejected, duplicate `Idempotency-Key` returning exact single order under concurrent `Promise.all` requests, invalid status transitions rejected (`pending → completed` blocked).
- **QR & Storefront Edge Cases:** Rotated/revoked QR token rejected (`404`/`400`), inactive table rejected, store with `isAcceptingOrders: false` rejecting new public orders.
- **Playwright E2E Journeys (Phases 2–4):**
  1. Owner registers → creates Org & Store → configures StoreProfile → previews `/s/:slug`.
  2. Manager creates Menu + Table + QR → Customer scans QR URL → adds items → submits Dine-In order → Kitchen bumps ticket `Queued → Preparing → Ready` → Waiter completes.
  3. Cashier creates POS counter order → records Cash payment → verifies receipt & sales report count.
