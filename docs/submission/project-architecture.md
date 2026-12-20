# CafeFlow — System & Deployment Architecture

## 1. Request & Security Data Flow

```mermaid
flowchart TD
  Browser["Browser (Customer / Staff / Owner)"] --> Web["React 19 + Vite SPA (apps/web)"]
  Web -->|"HTTPS /api/v1/* (Same-Origin Proxy)"| Express["Express + TypeScript API (apps/api)"]
  Express --> Security["Helmet · CORS · RequestId · Rate Limiter"]
  Security --> Auth["authenticate (JWT) / verifyCsrfOrigin (Refresh Cookie)"]
  Auth --> Tenant["resolveTenantContext (Verifies Active Org + Store Membership & Org Status)"]
  Tenant --> RBAC["requirePermission (ROLE_PERMISSIONS Matrix)"]
  RBAC --> Validation["validateRequest (Shared @cafeflow/contracts Zod Schemas)"]
  Validation --> Service["Domain Service + withTransaction()"]
  Service --> Mongo[("MongoDB Replica Set (Tenant-Scoped Queries via scopeFilter)")]
```

### Layer Responsibilities
1. **Shared Contracts (`packages/contracts`):** Single source of truth for Zod validation schemas, `ROLE_PERMISSIONS`, order/payment/kitchen status enums, and `formatMoney()` integer minor-unit formatting.
2. **Authentication & Session Layer:** Short-lived in-memory access JWT (`15m`) paired with rotating `HttpOnly` refresh cookies (`SameSite=Lax`, `Secure` enforced in production) and refresh-family reuse detection.
3. **Tenant Context & Authorization:** `resolveTenantContext` derives tenant identity exclusively from verified `OrganizationMembership` and `StoreMembership` records, rejects suspended organizations (`403` staff / `404` public), and attaches `req.tenant`. Every database query is scoped via `scopeFilter(req.tenant)`.
4. **Atomic Persistence:** Critical multi-document operations (stock debit + ledger entry, PO receipt + stock credit, payment refund + balance update) execute inside `withTransaction()`, which fails closed (`503 ATOMIC_TRANSACTIONS_UNAVAILABLE`) in production when MongoDB is not running as a Replica Set.

---

## 2. Hosted Deployment Architecture (Vercel + Railway + MongoDB Atlas)

```mermaid
flowchart LR
  User["Evaluator / Customer Browser"] -->|"HTTPS"| Vercel["Vercel (apps/web static SPA)"]
  Vercel -->|"vercel.json Rewrite: /api/* & /uploads/*"| Railway["Railway (apps/api Node.js 20)"]
  Railway -->|"TLS + Replica Set URI"| Atlas[("MongoDB Atlas Cluster")]
  Railway -->|"Resend API"| Resend["Resend Email (Optional)"]
  Railway -->|"AWS SigV4 PUT"| S3["S3 / Cloudflare R2 (Optional)"]
```

- **Same-Origin Cookie Security:** `apps/web/vercel.json` proxies `/api/:path*` and `/uploads/:path*` to the Railway API host, keeping `HttpOnly` refresh cookies strictly first-party on the Vercel origin without weakening CSRF `Origin` checks.
- **Railway Service Config:** `railway.json` builds `@cafeflow/contracts` and `@cafeflow/api`, binds to Railway's assigned `PORT`, mounts optional persistent `UPLOADS_DIR`, and probes `/api/v1/health/live`.
