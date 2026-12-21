# CafeFlow-New — Remaining Work & Manual Dependencies

## 1. Git Commit & Push (Awaiting Explicit Authorization)
Tasks 01, 02, and 03 plus `docs/submission/evidence/` are verified locally on branch `code0/cafeflow-order-payment-inventory-audit` and intentionally **not committed or pushed** until explicitly authorized.

## 2. Manual CodeZero / Code0 VS Code Screenshots (Requires User in VS Code)
- Desktop GUI automation is unavailable to drive VS Code panes or capture macOS VS Code windows.
- Capture genuine VS Code window screenshots showing CodeZero prompts, responses, editor diffs, and terminal output for each CodeZero-assisted task.

## 3. Manual VS Code Workspace Screenshots (Requires User)
- Capture `vscode-01-project-structure.png` through `vscode-06-git-history.png` per `docs/submission/screenshots/vscode/README.md`.

## 4. Live Cloud Deployment (Requires User Accounts & Secret Manager)
- Connect MongoDB Atlas (Replica Set), Railway (`apps/api`), and Vercel (`apps/web` after updating `REPLACE_WITH_RAILWAY_API_HOST` in `apps/web/vercel.json`) per `docs/implementation/staging-deployment-runbook.md`.
- Run `pnpm seed:demo` against staging and execute the 20-point live smoke test.

## 5. Optional ZIP Packaging
- On request, package `docs/submission/evidence/` into a verified `.zip` archive preserving folder structure.
