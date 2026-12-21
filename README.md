# CafeFlow — Multi-Tenant Cafe & Restaurant Management SaaS

[![CI](https://github.com/devamtailor/cafeflow-saas/actions/workflows/ci.yml/badge.svg)](https://github.com/devamtailor/cafeflow-saas/actions/workflows/ci.yml)

**CafeFlow** is an independently architected, clean-room **multi-tenant MERN + TypeScript SaaS platform** (`pnpm` workspace monorepo) for independent cafes and multi-branch restaurant brands.

- **Public GitHub Repository:** https://github.com/devamtailor/cafeflow-saas
- **Public Hosted Deployment:** *Not publicly deployed yet* — Railway (`railway.json`), Vercel same-origin `/api/*` proxy (`apps/web/vercel.json`), and MongoDB Atlas runbook ([staging-deployment-runbook.md](./docs/implementation/staging-deployment-runbook.md)) are prepared and verified locally.
- **Submission Readiness Report:** [docs/submission/final-submission-readiness-report.md](./docs/submission/final-submission-readiness-report.md)
- **Centralized Evidence Index:** [docs/submission/evidence/evidence-index.md](./docs/submission/evidence/evidence-index.md)

---

## Business Problem & Solution

**Problem:** Growing cafe brands struggle with disconnected single-tenant tools for QR table ordering, counter POS, kitchen tickets, inventory tracking, and branch-level analytics — often lacking true tenant isolation, role-based access control, and concurrency-safe financial/inventory operations.

**Solution:** CafeFlow provides a single modular monolith with strict `Platform → Organization → Store` tenancy, server-derived tenant context, 8-role permission-based RBAC, opaque rotatable QR table ordering, mobile-first public storefronts (`/s/:storeSlug`), counter POS, Kitchen Display System (KDS), Waiter `/floor` management, append-only inventory ledgers, and store/organization analytics.

---

## Key Features

- **Multi-Tenant Security & Isolation:** Server-derived `resolveTenantContext` (checks active membership *before* org/store lookups to prevent existence/suspension oracles), `scopeFilter(req.tenant!)` across all tenant queries, and cross-document ownership checks on categories, suppliers, and PO inventory items.
- **8-Role Permission-Based RBAC:** `platform_admin`, `org_owner`, `org_admin`, `store_manager`, `cashier`, `kitchen_staff`, `waiter`, and `customer` enforced at Express middleware (`requirePermission`) and reflected via permission-filtered sidebar navigation.
- **Hardened Authentication & Sessions:** Short-lived in-memory JWT access tokens, `HttpOnly` rotating refresh cookies with token-family reuse detection, CSRF `Origin` validation, email verification, and password reset.
- **Storefront, Menu & Opaque QR Ordering:** Shared Zod validation contracts (`createProductSchema` / `updateProductSchema`), non-negative effective variant pricing, mobile-first `/s/:storeSlug` storefront, rotatable opaque QR tokens (`?qr=qr_...`), integer minor-unit server pricing, immutable order snapshots, and concurrency-safe `Idempotency-Key` order submission.
- **Live Operations & Financial Integrity:** Counter POS, 5s-polling dark-mode KDS, Waiter `/floor` view, transactional payment capture (blocking cancelled orders), partial vs. full refund status integrity, atomic concurrent refund/stock/PO-receive guards, and timing-safe HMAC-verified deduplicated sandbox webhooks.
- **Analytics & Subscriptions:** Date-filtered store sales, channel/payment breakdowns, top products, org-wide consolidated branch reporting, and plan branch-limit entitlements.

---

## Technology Stack

| Layer | Technologies |
|---|---|
| **Monorepo & Shared Contracts** | pnpm workspaces (`@cafeflow/contracts`, `@cafeflow/api`, `@cafeflow/web`), TypeScript 5.8, Zod |
| **Frontend (`apps/web`)** | React 19, Vite 6, TypeScript, Tailwind CSS, React Router 7, TanStack Query 5, Lucide Icons |
| **Backend (`apps/api`)** | Node.js 20, Express, Mongoose 8, MongoDB 7+ (Replica Set), Pino, Helmet, Multer, QRCode |
| **Testing & CI** | Vitest, Supertest, React Testing Library, Playwright (Chromium), GitHub Actions |

---

## Architecture & Repository Structure

```mermaid
flowchart LR
  Browser["Browser (Customer / Staff / Owner)"] --> Web["React + Vite SPA (apps/web)"]
  Web -->|"Same-origin /api/v1/* proxy"| API["Express + TS API (apps/api)"]
  API --> Auth["authenticate + verifyCsrfOrigin"]
  Auth --> Tenant["resolveTenantContext + requirePermission"]
  Tenant --> Services["Domain Services + withTransaction()"]
  Services --> Mongo[("MongoDB Replica Set")]
  Services --> Adapters["Email (Console/Resend) · Storage (Local/S3) · Payments (Sandbox)"]
```

```text
CafeFlow-New/
├── packages/contracts/      # Shared Zod schemas, ROLE_PERMISSIONS, enums, formatMoney()
├── apps/api/                # Modular Express + Mongoose backend + Vitest/Supertest suites
├── apps/web/                # React + Vite multi-surface UI (Store, POS, KDS, Floor, Storefront)
├── e2e/                     # Playwright Chromium E2E journeys
├── .github/workflows/ci.yml # GitHub Actions CI (build, typecheck, MongoDB 7 tests)
├── railway.json             # Railway API deployment config
├── apps/web/vercel.json     # Vercel SPA + same-origin /api/* proxy config
└── docs/
    ├── architecture/        # System, DB, API, RBAC, Security & Testing architecture docs
    ├── implementation/      # Production readiness audit, staging runbook & test results
    └── submission/          # Frigga Cloud Labs submission pack, screenshots & evidence/
```

See [Project Architecture](./docs/submission/project-architecture.md) for full request-flow and deployment diagrams.

---

## Prerequisites, Installation & Local Development

### Prerequisites
- Node.js `>= 20`, pnpm `9.15.0`
- MongoDB 7+ (standalone for local dev; Replica Set `rs0` required in production or when verifying multi-document ACID rollback)

### Setup
```bash
git clone https://github.com/devamtailor/cafeflow-saas.git
cd cafeflow-saas
pnpm install --frozen-lockfile
cp .env.example apps/api/.env
```

All environment variable names and safe placeholders are documented in [.env.example](./.env.example). In `NODE_ENV=production`, `validateEnv()` fails closed unless `COOKIE_SECURE=true`, `JWT_ACCESS_SECRET` (>= 32 chars, non-default), `SANDBOX_WEBHOOK_SECRET` (>= 24 chars, non-default), `APP_PUBLIC_URL` (`https://`), explicit `CORS_ALLOWED_ORIGINS` (never `*`), and non-blind `TRUST_PROXY` are configured.

### Local Commands
```bash
pnpm dev:api       # Start Express API on http://127.0.0.1:4000
pnpm dev:web       # Start Vite SPA on http://localhost:5174
pnpm seed:demo     # Seed fictional CafeFlow Demo Organization & The Coffee House — Demo
```

Demo account instructions and screenshot provenance are documented in [docs/submission/demo-access.md](./docs/submission/demo-access.md) and [docs/submission/demo-walkthrough.md](./docs/submission/demo-walkthrough.md).

---

## Database & Replica Set Requirements

- **Local Development:** Runs on standalone MongoDB (`mongodb://127.0.0.1:27017/cafeflow_saas`) or Docker Compose `rs0` (`docker-compose.yml`).
- **Production / Staging:** Requires a MongoDB Replica Set (e.g., MongoDB Atlas or `rs0`). `withTransaction()` **fails closed** with `503 ATOMIC_TRANSACTIONS_UNAVAILABLE` whenever `NODE_ENV === "production"` or `{ requireTransaction: true }` and a Replica Set is unavailable.

---

## Build & Testing Instructions

```bash
pnpm build                                     # Production build (contracts, api, web)
pnpm typecheck                                 # TypeScript check across all 3 packages
pnpm test                                      # Standalone MongoDB: 36 API passed (4 rs0 skipped) + 1 Web RTL passed
pnpm exec playwright test --reporter=list      # Live Chromium E2E (requires dev:api + dev:web)
```

To run the 4 Replica Set ACID commit & rollback tests (`replica-set-transactions.test.ts`), point `MONGO_REPLICA_URI` to an active Replica Set:
```bash
MONGO_REPLICA_URI="mongodb://127.0.0.1:27018/cafeflow_rs_test?replicaSet=rs0" \
  pnpm --filter @cafeflow/api exec vitest run src/tests/replica-set-transactions.test.ts
```

---

## Screenshots (Local Staging Build — Playwright)

| Public QR Storefront | Live Store Orders |
|---|---|
| ![Public QR Storefront](./docs/submission/screenshots/06-public-storefront-qr.png) | ![Orders Dashboard](./docs/submission/screenshots/03-orders-dashboard.png) |

| Kitchen Display System (KDS) | Waiter Floor View |
|---|---|
| ![KDS](./docs/submission/screenshots/07-kitchen-display-kds.png) | ![Waiter Floor](./docs/submission/screenshots/12-waiter-floor.png) |

All 12 application screenshots are in [docs/submission/screenshots/](./docs/submission/screenshots/), and Task 1–3 evidence packages are in [docs/submission/evidence/](./docs/submission/evidence/evidence-index.md).

---

## Security Considerations & Known Limitations

- **Security:** Verified against tenant existence oracles, cross-tenant IDOR/PO item injection, owner demotion, CSRF `Origin` bypass, concurrent refund/stock/PO/webhook/idempotency races, and mass assignment. See [Threat Model](./docs/security/threat-model.md).
- **Known Limitations:** Live Razorpay/Stripe payment credentials are intentionally deferred (sandbox mode only); live cloud deployment awaits Atlas/Railway/Vercel account setup; list endpoints currently cap at `.limit(100)` without cursor pagination; reports aggregate in memory. See [Limitations & Roadmap](./docs/submission/limitations-and-roadmap.md).

---

## Author

**Devam Tailor** — Software Developer Intern Candidate
