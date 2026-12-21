# VS Code Evidence Capture Guide

`CafeFlow-New` has been opened in Visual Studio Code with the installed `frigga.code0-2.3.5` extension. Capture the 6 genuine editor screenshots below and save them in this directory (`docs/submission/screenshots/vscode/`):

1. **`vscode-01-project-structure.png`** — Explorer sidebar expanded showing `apps/api`, `apps/web`, `packages/contracts`, `docs/`, and `.github/workflows/ci.yml`.
2. **`vscode-02-frontend.png`** — Open `apps/web/src/features/ops/WaiterFloorPage.tsx` or `apps/web/src/layouts/WorkspaceLayout.tsx`.
3. **`vscode-03-backend.png`** — Open `apps/api/src/modules/orders/order.service.ts` or `apps/api/src/modules/payments/payment.routes.ts`.
4. **`vscode-04-tenant-security.png`** — Open `apps/api/src/middleware/resolveTenantContext.ts` side-by-side with `packages/contracts/src/index.ts` (`ROLE_PERMISSIONS`).
5. **`vscode-05-tests.png`** — Open `apps/api/src/tests/audit-readiness.test.ts` with the integrated terminal showing `pnpm test` passing (31/31 API + 1/1 Web).
6. **`vscode-06-git-history.png`** — Integrated terminal showing `git log --oneline -n 12` and `git branch` on `main`.
