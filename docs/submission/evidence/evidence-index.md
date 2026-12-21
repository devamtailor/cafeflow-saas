# CafeFlow-New — Centralized Evidence Index

All development, security, and verification evidence for `CafeFlow-New` is organized under `docs/submission/evidence/`. Evidence types are explicitly separated so Playwright application screenshots, VS Code captures, terminal outputs, and genuine CodeZero/Code0 screenshots are never conflated.

| Task ID | Task Name | Evidence Folder | Git Diff | Terminal Test Output | Playwright App Screenshots | Genuine CodeZero / VS Code Screenshots | Status |
|---|---|---|---|---|---|---|---|
| **01** | Product Creation & Update Validation | [`01-product-validation/`](./01-product-validation/) | `git-diff.patch` | `test-results.txt` (`phase2-menu.test.ts`: 3/3 PASS) | `01-negative-price-validation.png`, `02-menu-valid-state.png` | **9 PNGs captured** in [`../screenshots/code0-examples/01-product-validation/`](../screenshots/code0-examples/01-product-validation/README.md) | **COMPLETE (Uncommitted)** |
| **02** | Multi-Tenant Authorization & Data Isolation Security Review | [`02-multi-tenant-security/`](./02-multi-tenant-security/) | `git-diff.patch` | `test-results.txt` (`phase1-security` + `audit-readiness`: 15/15 PASS) | `01-waiter-rbac-sidebar.png` | Pending manual CodeZero capture if included as Example 02 | **COMPLETE (Uncommitted)** |
| **03** | Order Lifecycle, Payment Consistency, Idempotency & Inventory Audit | [`03-order-payment-inventory/`](./03-order-payment-inventory/) | `git-diff.patch` | `test-results.txt` (typecheck PASS + 36 API + 4 `rs0` + 1 Web PASS) | `01-order-lifecycle-status.png`, `02-pos-cash-capture.png` | Pending manual CodeZero capture if included as Example 03 | **COMPLETE (Uncommitted)** |

## Related Central Documents
- [Final Submission Readiness Report](../final-submission-readiness-report.md)
- [Overall Task Status](./overall-task-status.md)
- [Remaining Work](./remaining-work.md)
- [12 Baseline Playwright Application Screenshots](../screenshots/)
- [VS Code Editor Capture Guide](../screenshots/vscode/README.md)
