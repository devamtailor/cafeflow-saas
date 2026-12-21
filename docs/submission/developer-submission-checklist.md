# Software Developer Intern — Submission Checklist

| Item | Status | Location / Notes |
|---|---|---|
| Clean-room independent MERN + TS repository | **DONE** | https://github.com/devamtailor/cafeflow-saas |
| Typecheck, Build, Unit & Integration Tests (36 API + 1 Web) | **DONE** | `pnpm build && pnpm typecheck && pnpm test` (4 `rs0` tests skipped when `MONGO_REPLICA_URI` unset) |
| MongoDB Replica Set (`rs0`) ACID commit & rollback proof | **DONE** | `replica-set-transactions.test.ts` (**4/4 PASS** on live local `rs0`) |
| Live Chromium Playwright E2E journeys | **DONE** | `e2e/journeys.spec.ts` (**3/3 PASS**) |
| Task 01, 02 & 03 centralized evidence packages | **DONE** | `docs/submission/evidence/01-*`, `02-*`, `03-*` |
| 12 baseline Playwright screenshots + 5 task screenshots | **DONE** | `docs/submission/screenshots/` & `docs/submission/evidence/*/screenshots/` |
| Polished `README.md`, Architecture, Demo Access, Walkthrough & Readiness Report | **DONE** | `README.md`, `docs/submission/final-submission-readiness-report.md` |
| Secret & `.env` hygiene verified (legacy `CafeFlow/` untouched) | **DONE** | Zero `.env` files or real credentials in Git; legacy repo at `9c248df` |
| Genuine CodeZero / Code0 examples (3–5 target) | **PARTIAL (1/3–5)** | **Example 01 captured** (9 genuine VS Code + Code0 PNGs in `docs/submission/screenshots/code0-examples/01-product-validation/`); capture 2–4 more genuine Code0 runs manually if required |
| Commit & push Tasks 1–3 + evidence to GitHub `main` | **ACTION REQUIRED** | Awaiting explicit authorization to commit & push from branch `code0/cafeflow-order-payment-inventory-audit` / merge to `main` |
| Live Vercel + Railway + MongoDB Atlas deployment | **ACTION REQUIRED** | Connect owner accounts & env secrets per `docs/implementation/staging-deployment-runbook.md` and update `apps/web/vercel.json` |
| Final submission send | **ACTION REQUIRED** | Finalize `docs/submission/submission-message.md` and submit via Frigga Cloud Labs' official channel |
