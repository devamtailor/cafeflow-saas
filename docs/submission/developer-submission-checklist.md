# Software Developer Intern — Submission Checklist

| Item | Status | Location / Notes |
|---|---|---|
| Clean-room independent MERN + TS repository | **DONE** | https://github.com/devamtailor/cafeflow-saas (`main`) |
| Typecheck, Build, Unit & Integration Tests (31 API + 1 Web) | **DONE** | `pnpm build && pnpm typecheck && pnpm test` |
| MongoDB Replica Set (`rs0`) ACID commit & rollback proof | **DONE** | `apps/api/src/tests/replica-set-transactions.test.ts` (4/4 PASS) |
| Live Chromium Playwright E2E journeys | **DONE** | `e2e/journeys.spec.ts` (3/3 PASS) |
| GitHub Actions CI workflow passing on `main` | **DONE** | `.github/workflows/ci.yml` (2/2 checks green on PR #1) |
| 12 real application screenshots (local staging build) | **DONE** | `docs/submission/screenshots/01-*.png` – `12-*.png` |
| Polished `README.md`, Architecture, Demo Access & Roadmap | **DONE** | `README.md`, `docs/submission/demo-access.md`, `limitations-and-roadmap.md` |
| Secret & `.env` hygiene verified | **DONE** | Zero `.env` files or real credentials in Git |
| Live Vercel + Railway + MongoDB Atlas deployment | **ACTION REQUIRED** | Authenticate Atlas, Railway, and Vercel; deploy per `docs/implementation/staging-deployment-runbook.md` & update `apps/web/vercel.json` |
| 3–5 Genuine Code0 usage examples (`frigga.code0-2.3.5` installed) | **ACTION REQUIRED** | Run 3–5 prepared tasks in VS Code's Code0 extension & save evidence in `docs/submission/code0-examples/` |
| 6 Genuine VS Code editor screenshots | **ACTION REQUIRED** | Capture `vscode-01`–`06` per `docs/submission/screenshots/vscode/README.md` |
| Final submission email/portal send | **ACTION REQUIRED** | Insert live Vercel URL into `docs/submission/submission-message.md` and submit |
