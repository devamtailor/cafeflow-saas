# CafeFlow — Demo Access & Environment Disclosure

## 1. Environment Status
- **Local Staging / Demo Build:** Fully verified (`http://localhost:5174` web + `http://127.0.0.1:4000/api/v1` API + MongoDB).
- **Public Hosted Deployment (Vercel + Railway + MongoDB Atlas):** **Not yet deployed** (awaiting owner login & environment configuration in MongoDB Atlas, Railway, and Vercel per [staging-deployment-runbook.md](../implementation/staging-deployment-runbook.md)).
- **Screenshot Provenance:** All 12 screenshots in `docs/submission/screenshots/01-*.png` through `12-*.png` were captured via Playwright Chromium (`1440×900`) against the **local running staging build** seeded with `pnpm seed:demo`, not a public production URL.

---

## 2. Safe Fictional Demo Accounts (Local / Staging Demo Only)

Run `pnpm seed:demo` to initialize **CafeFlow Demo Organization** and **The Coffee House — Demo** with fictional menu items, tables, opaque QR codes, inventory, suppliers, sample orders, and kitchen tickets.

| Role | Email | Demo Password | Permissions / Scope |
|---|---|---|---|
| **Organization Owner (Demo)** | `demo.owner@cafeflow.demo` | `DemoCafe2026!` | Full demo org & store management; **no Platform Admin access** |
| **Store Manager (Demo)** | `demo.manager@cafeflow.demo` | `DemoCafe2026!` | Assigned demo store operations, menu, inventory, reports |
| **Waiter (Demo)** | `demo.waiter@cafeflow.demo` | `DemoCafe2026!` | Assigned demo store orders & `/floor` view only; admin nav hidden |

- **Public Storefront URL (Local):** `http://localhost:5174/s/the-coffee-house-demo`
- **Resetting Demo Data:** Drop the demo database and re-run `pnpm seed:demo`.
- **Security Note:** Never run `pnpm seed:demo` against a production database or reuse demo passwords in production.
