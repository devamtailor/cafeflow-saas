# Changed Files — Task 03: Order Lifecycle, Payment Consistency, Idempotency & Inventory Audit

| File | Why Changed |
|---|---|
| `apps/api/src/modules/orders/order.service.ts` | Handled concurrent `E11000` on `idempotencyKey` by returning the persisted order cleanly (`idempotentReplay: true`), and validated `orderId` ObjectId in `transitionOrderStatus` (`400` instead of `CastError`). |
| `apps/api/src/modules/payments/payment.routes.ts` | Wrapped `POST /orders/:orderId/payments` in `withTransaction()` and rejected payments on cancelled orders (`400`); fixed partial vs full refund `order.paymentStatus` calculation; made sandbox webhook deduplication concurrency-safe (`11000` -> `{ duplicate: true }`), transactional, and cancelled-order/partial-amount aware. |
| `apps/api/src/tests/phase4-ops.test.ts` | Added regression test verifying cancelled-order payment rejection (`400`), invalid `orderId` rejection (`400`), partial vs full refund status (`partially_paid` -> `refunded`), concurrent duplicate webhook replay (`Promise.all`), and concurrent identical `idempotency-key` order creation (`Promise.all`). |
