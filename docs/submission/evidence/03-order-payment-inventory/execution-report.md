# Execution Report — Task 03: Order Lifecycle, Payment Consistency, Idempotency & Inventory Audit

**Status:** COMPLETE (Locally Verified; Intentionally Uncommitted)  
**Branch:** `code0/cafeflow-order-payment-inventory-audit`  
**Authoring Tool:** Antigravity (Playwright screenshots are genuine application captures, **not** CodeZero screenshots)

## 1. Root Cause of CodeZero Test Failures
- **Finding:** CodeZero's reported failures (`8 failed, 1 passed, 1 skipped`, `listen EACCES 127.0.0.1` in `health.test.ts`, and MongoDB connection timeouts) were **100% caused by CodeZero's restricted execution sandbox** blocking loopback socket binding (`listen`) and local TCP connections to `127.0.0.1:27017` — **not** by application defects or a down MongoDB instance.
- **Proof:** On the same Mac outside CodeZero's sandbox, `mongosh --eval 'db.adminCommand({ping:1})'` returned `{ ok: 1 }`, and all 3 `health.test.ts` tests plus all database-backed API suites passed immediately without modifying any test harness.

## 2. Confirmed Application Defects Found & Fixed
1. **Payment allowed on `cancelled` orders & non-atomic payment capture (`apps/api/src/modules/payments/payment.routes.ts:55-86`):** `POST /orders/:orderId/payments` did not reject cancelled orders and ran `PaymentModel.create` + `order.save()` outside `withTransaction()`. **Fixed:** Wrapped in `withTransaction()` and rejected cancelled orders with `400 ValidationError`.
2. **Partial refund overwrote `order.paymentStatus` to `"refunded"` (`apps/api/src/modules/payments/payment.routes.ts:163`):** Any partial refund unconditionally marked the entire order `"refunded"`. **Fixed:** Recomputed `totalCaptured` and `totalRefunded` across the order's captured payments inside the transaction (`totalRefunded >= totalCaptured ? "refunded" : totalCaptured - totalRefunded >= order.totalMinor ? "paid" : "partially_paid"`).
3. **Concurrent duplicate webhook race & partial webhook capture (`apps/api/src/modules/payments/payment.routes.ts:246-289`):** Checking `WebhookEventModel.findOne` before `create` allowed concurrent duplicate deliveries to hit `E11000` (HTTP `500`), and `payment.captured` blindly marked partial captures `"paid"` even on cancelled orders. **Fixed:** Handled unique index `11000` cleanly as `{ duplicate: true }`, wrapped capture in `withTransaction()`, guarded against cancelled orders, and computed `paid` vs `partially_paid` from captured totals.
4. **Concurrent `idempotencyKey` race & unvalidated `orderId` (`apps/api/src/modules/orders/order.service.ts:56-65, 366-380`):** Concurrent identical `idempotencyKey` submissions could hit `E11000` instead of replaying cleanly, and `transitionOrderStatus` did not validate `orderId` as an ObjectId (`CastError` instead of `400`). **Fixed:** Caught `11000` on `idempotencyKey` to return `{ order: existing, idempotentReplay: true }` and validated `orderId` upfront (`400`).

## 3. Exact Verification Results (`test-results.txt`)
- **`pnpm typecheck`:** **PASS** (0 errors across `contracts`, `api`, `web`).
- **`pnpm --filter @cafeflow/api exec vitest run` (standalone MongoDB):** **36 passed, 0 failed, 4 skipped** (`replica-set-transactions.test.ts` skipped because `MONGO_REPLICA_URI` is unset on standalone MongoDB). Includes **3/3 PASS** in `phase4-ops.test.ts` and **3/3 PASS** in `health.test.ts`.
- **`pnpm --filter @cafeflow/web exec vitest run`:** **1 passed, 0 failed, 0 skipped**.
- **Live Local MongoDB Replica Set (`rs0`, port `27018`):** `MONGO_REPLICA_URI="mongodb://127.0.0.1:27018/cafeflow_rs_test?replicaSet=rs0" pnpm --filter @cafeflow/api exec vitest run src/tests/replica-set-transactions.test.ts` -> **4 passed, 0 failed, 0 skipped** (real ACID commit + mid-transaction inventory/ledger rollback + mid-transaction payment/refund rollback).
- **Playwright Screenshots Captured:** `screenshots/01-order-lifecycle-status.png`, `screenshots/02-pos-cash-capture.png`.
