# Task 03 — Order Lifecycle, Payment Consistency, Idempotency & Inventory Audit (Recovery)

Recover and complete Task 3 after CodeZero's sandbox reported `listen EACCES` on `127.0.0.1` and MongoDB connection timeouts:
1. Inspect current Git branch, working tree, API test setup, MongoDB configuration, and Replica Set availability.
2. Determine whether failures were caused by the execution environment, missing MongoDB, or actual application defects.
3. Audit order creation, status transitions, idempotency, payment callbacks, refunds, inventory updates, and tenant isolation.
4. Fix only confirmed application defects and add focused regression tests.
5. Run API tests, Replica Set transaction tests, web tests, and typecheck separately; record exact pass, fail, and skip counts.
6. Capture genuine Playwright screenshots where possible and store all Task 3 evidence in `docs/submission/evidence/03-order-payment-inventory/`. Do not commit or push.
