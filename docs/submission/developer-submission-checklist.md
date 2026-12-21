# Software Developer Intern — Submission Checklist

| Item | Status | Location / Notes |
|---|---|---|
| Clean-room independent MERN + TS repository | **DONE** | `CafeFlow-New` -> `devamtailor/cafeflow-saas` |
| Typecheck, Build, Unit & Integration Tests (31 API + 1 Web) | **DONE** | `pnpm build && pnpm typecheck && pnpm test` |
| MongoDB Replica Set (`rs0`) ACID commit & rollback proof | **DONE** | `apps/api/src/tests/replica-set-transactions.test.ts` (4/4 PASS) |
| Live Chromium Playwright E2E journeys | **DONE** | `e2e/journeys.spec.ts` (3/3 PASS) |
| GitHub Actions CI workflow on `main` | **DONE** | `.github/workflows/ci.yml` |
| 12 real application screenshots | **DONE** | `docs/submission/screenshots/01-*.png` – `12-*.png` |
| Polished `README.md` & Architecture docs | **DONE** | `README.md`, `docs/submission/project-architecture.md` |
| Secret & `.env` hygiene verified | **DONE** | Zero `.env` files or real credentials in Git |
| Live Vercel + Railway + Atlas deployment | **ACTION REQUIRED** | Connect user accounts & set env vars per `docs/implementation/staging-deployment-runbook.md`, update `apps/web/vercel.json` Railway host, and run live smoke tests |
| 3–5 Genuine Code0 usage examples | **ACTION REQUIRED** | Execute the 5 prepared tasks in Code0 and save genuine logs/screenshots in `docs/submission/code0-examples/` |
| Final submission email/portal send | **ACTION REQUIRED** | Paste finalized `docs/submission/submission-message.md` into Frigga Cloud Labs submission channel |
