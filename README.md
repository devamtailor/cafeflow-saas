# CafeFlow — Multi-Tenant Cafe & Restaurant Management SaaS

[![CI](https://github.com/devamtailor/cafeflow-saas/actions/workflows/ci.yml/badge.svg)](https://github.com/devamtailor/cafeflow-saas/actions/workflows/ci.yml)

**CafeFlow** is an independently architected, full-stack multi-tenant SaaS platform built with the **MERN + TypeScript** stack (`pnpm` monorepo). It enables independent cafes and multi-branch restaurant chains to manage store profiles, menus, opaque QR table ordering, public customer storefronts, counter POS, Kitchen Display Systems (KDS), waiter floor operations, append-only inventory ledgers, purchase orders, consolidated analytics, and role-based team access from one unified platform.

- **Public GitHub Repository:** https://github.com/devamtailor/cafeflow-saas
- **Hosted Demo URL:** *Ready for Vercel + Railway + MongoDB Atlas deployment* — see [Staging Deployment Runbook](./docs/implementation/staging-deployment-runbook.md)
- **Developer Submission Pack:** [docs/submission/](./docs/submission/developer-submission-checklist.md)

---

## Key Features

- **Multi-Tenant Organization & Branch Hierarchy:** `Platform → Organization → Store/Branch` with server-derived tenant context (`resolveTenantContext`) and scoped Mongoose queries (`scopeFilter`) preventing IDOR and cross-tenant data leakage.
- **8-Role Permission-Based RBAC:** `platform_admin`, `org_owner`, `org_admin`, `store_manager`, `cashier`, `kitchen_staff`, `waiter`, and `customer` enforced both at Express service boundaries and via permission-filtered frontend navigation.
- **Hardened Authentication & Sessions:** Short-lived in-memory JWT access tokens, `HttpOnly` rotating refresh cookies with reuse-family revocation, CSRF `Origin` validation, email verification, and password reset flows.
- **Dedicated Public Storefront & Opaque QR Ordering:** Mobile-first customer storefront at `/s/:storeSlug` with opaque rotatable QR tokens (`?qr=qr_...`), server-side integer minor-unit pricing (paise/cents), immutable order item snapshots, and idempotent order submission.
- **Live Operations (POS, KDS, Waiter Floor):** Counter POS register with cash capture, dark-mode Kitchen Display System with 5s live polling, and Waiter `/floor` table occupancy & active dine-in order panel.
- **Atomic Financial & Inventory Integrity:** Multi-document MongoDB Replica Set transactions (`withTransaction()` fails closed with `503` in production when Replica Set is unavailable), atomic conditional stock debit & PO receipt guards, and atomic refund balance guards.
- **Store & Organization Analytics + Subscriptions:** Date-filtered store sales, channel/payment breakdowns, top products, org-wide consolidated branch reporting, and plan store-limit entitlements.

---

## Technology Stack

| Layer | Technologies |
|---|---|
| **Monorepo & Contracts** | pnpm workspaces (`@cafeflow/contracts`, `@cafeflow/api`, `@cafeflow/web`), TypeScript 5.8, Zod |
| **Frontend (`apps/web`)** | React 19, Vite 6, TypeScript, Tailwind CSS, React Router 7, TanStack Query 5, Lucide Icons |
| **Backend (`apps/api`)** | Node.js 20, Express, Mongoose 8, MongoDB 7+ (Replica Set), Pino, Helmet, Multer, QRCode |
| **Testing & CI** | Vitest, Supertest, React Testing Library, Playwright (Chromium), GitHub Actions |
| **Deployment Config** | Vercel (`apps/web/vercel.json` same-origin `/api/*` proxy), Railway (`railway.json`), MongoDB Atlas |

---

## System Architecture

```mermaid
flowchart LR
  Browser["Browser (Customer / Staff / Owner)"] --> Web["Vercel React + Vite SPA"]
  Web -->|"Same-origin /api/v1/* proxy"| API["Railway Express + TypeScript API"]
  API --> Auth["authenticate + verifyCsrfOrigin"]
  Auth --> Tenant["resolveTenantContext + requirePermission"]
  Tenant --> Services["Domain Services & Atomic Transactions"]
  Services --> Mongo[("MongoDB Atlas Replica Set")]
  Services --> Adapters["Email (Console/Resend) · Storage (Local/S3) · Payments (Sandbox)"]
```

For full details on request flow, tenant isolation, and database collections, see [Project Architecture](./docs/submission/project-architecture.md) and [docs/architecture/](./docs/architecture/system-architecture.md).

---

## Screenshots (Captured from Live Application)

| Public QR Storefront | Live Store Orders |
|---|---|
| ![Public QR Storefront](./docs/submission/screenshots/06-public-storefront-qr.png) | ![Orders Dashboard](./docs/submission/screenshots/03-orders-dashboard.png) |

| Kitchen Display System (KDS) | POS Counter Register |
|---|---|
| ![KDS](./docs/submission/screenshots/07-kitchen-display-kds.png) | ![POS Register](./docs/submission/screenshots/08-pos-register.png) |

| Waiter Floor View | Inventory & Purchase Orders |
|---|---|
| ![Waiter Floor](./docs/submission/screenshots/12-waiter-floor.png) | ![Inventory](./docs/submission/screenshots/09-inventory.png) |

All 12 application screenshots are available in [docs/submission/screenshots/](./docs/submission/screenshots/).

---

## Local Installation & Setup

### Prerequisites
- Node.js `>= 20`
- pnpm `9.15.0` (`npm install -g pnpm@9.15.0`)
- MongoDB 7+ (standalone for local dev, or Replica Set `rs0` via `docker-compose.yml`)

### Setup & Run
```bash
git clone https://github.com/devamtailor/cafeflow-saas.git
cd cafeflow-saas
pnpm install --frozen-lockfile
cp .env.example apps/api/.env
```

Start MongoDB, then run the API (`:4000`) and Web (`:5174`) in separate terminals:
```bash
pnpm dev:api
pnpm dev:web
```

### Seed Fictional Demo Data (Development Only)
```bash
pnpm seed:demo
```
**Development-Only Demo Accounts** *(fictional data, zero Platform Admin privileges)*:
- **Demo Owner:** `demo.owner@cafeflow.demo` / `DemoCafe2026!`
- **Demo Store Manager:** `demo.manager@cafeflow.demo` / `DemoCafe2026!`
- **Demo Waiter:** `demo.waiter@cafeflow.demo` / `DemoCafe2026!`
- **Demo Public Storefront:** `http://localhost:5174/s/the-coffee-house-demo`

---

## Build & Testing Commands

```bash
pnpm typecheck                                 # TypeScript check across all 3 packages
pnpm build                                     # Production build (contracts, api, web)
pnpm test                                      # 31 API Vitest tests + 1 Web RTL test
pnpm exec playwright test --reporter=list      # Live Chromium E2E journeys (requires dev:api + dev:web)
```

For full verification logs including live MongoDB Replica Set (`rs0`) ACID commit & rollback proofs, see [Staging Test Results](./docs/implementation/staging-test-results.md).

---

## Environment Variables Reference

All variable names and safe placeholders are documented in [.env.example](./.env.example). In `NODE_ENV=production`, `validateEnv()` enforces fail-closed checks on `COOKIE_SECURE=true`, strong `JWT_ACCESS_SECRET` (>= 32 chars), strong `SANDBOX_WEBHOOK_SECRET` (>= 24 chars), `https://` `APP_PUBLIC_URL`, explicit `CORS_ALLOWED_ORIGINS` (never `*`), and non-blind `TRUST_PROXY`.

---

## Security, Known Limitations & Roadmap

- **Security:** Tenant isolation verified across all 7 mandatory invariants + browser cross-tenant `403` tests; atomic concurrency guards on stock debits, PO receipts, and refunds; timing-safe HMAC webhook verification; magic-byte upload validation. See [Threat Model](./docs/security/threat-model.md).
- **Known Limitations:** Commercial payment gateway (Razorpay/Stripe live credentials) is intentionally deferred to sandbox mode; list endpoints currently cap at `.limit(100)` without cursor pagination; reports aggregate in memory rather than MongoDB `$group`.
- **Roadmap:** Live Razorpay/Stripe adapter, cursor-based pagination, MongoDB aggregation pipeline analytics, SSE push for KDS, and recipe-based automatic inventory deduction.

---

## Author

**Devam Tailor** — Software Developer Intern Candidate  
Independently designed and engineered as a clean-room multi-tenant SaaS application.
