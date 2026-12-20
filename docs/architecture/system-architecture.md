# CafeFlow — System Architecture

**Document Status:** Architecture Baseline (Pre-Implementation Review)  
**Architectural Style:** Multi-Tenant Modular Monolith (TypeScript / Node.js / Express / MongoDB / React)

---

## 1. Architectural Philosophy

CafeFlow is designed as a **commercial multi-tenant SaaS** for independent cafes, specialty roasteries, and multi-branch restaurant chains. We deliberately select a **Modular Monolith** over microservices:
- **Strong module boundaries** inside `apps/api/src/modules/*` enforce clean ownership of models, schemas, services, and routes.
- **Zero distributed-system tax** in Phases 0–5 (no cross-service network latency, no distributed saga complexity, single atomic deployment, straightforward MongoDB multi-document transactions).
- **Future extraction readiness**: Modules communicate through explicit service interfaces and an internal event/job abstraction (`apps/api/src/jobs/`), allowing high-throughput subsystems (e.g., reporting, notifications, or POS sync) to be extracted later without rewriting domain rules.

---

## 2. High-Level System Context

```mermaid
flowchart TB
    subgraph Clients["Client Surfaces (apps/web)"]
        PA["Platform Admin Console"]
        OO["Organization Owner Dashboard"]
        SM["Store Manager Dashboard"]
        POS["POS / Counter Register"]
        KDS["Kitchen Display System (KDS)"]
        WT["Waiter / Floor View"]
        SF["Public Customer Storefront (/s/:storeSlug)"]
    end

    subgraph Edge["Edge & Transport"]
        HTTPS["HTTPS / Reverse Proxy / CDN"]
    end

    subgraph API["CafeFlow Modular Monolith (apps/api — /api/v1)"]
        MW["Security Pipeline: Helmet · CORS · Rate Limit · Request ID · Auth · Tenant Context · RBAC"]
        MODS["Domain Modules: Auth · Orgs · Stores · Menu · Tables/QR · Orders · Kitchen · POS · Inventory · Reports · Audit"]
        JOBS["Background Job Queue Abstraction (Emails, Reports, Low-Stock Alerts)"]
        STOR["S3-Compatible Object Storage Abstraction"]
    end

    subgraph Data["Data & External Abstractions"]
        MDB[("MongoDB (Replica Set)")]
        OBJ[("Object Storage (S3 / R2 / Local Dev)")]
        MAIL["Email Provider Abstraction"]
        PAY["Payment Gateway Adapter (Future / Pluggable)"]
    end

    Clients --> HTTPS --> MW --> MODS
    MODS --> MDB
    MODS --> STOR --> OBJ
    MODS --> JOBS --> MAIL
    MODS -.-> PAY
```

---

## 3. Multi-Tenant Hierarchy

Every operational record belongs to a strict two-level tenant hierarchy:

```mermaid
flowchart LR
    P["Platform"] --> O1["Org A: The Coffee House"]
    P --> O2["Org B: Urban Brew"]
    O1 --> S1["Store: Pune Branch"]
    O1 --> S2["Store: Mumbai Branch"]
    O1 --> S3["Store: Ahmedabad Branch"]
    O2 --> S4["Store: Pune Branch"]
    O2 --> S5["Store: Surat Branch"]
    S1 --> D1["StoreProfile · Menu · Tables/QR · Orders · KDS · POS · Inventory · Staff · Reports"]
```

- **Organizations** represent legal/billing business accounts.
- **Stores (Branches)** represent physical cafe/restaurant locations under exactly one Organization.
- **Users** have a single platform identity and may hold memberships in multiple Organizations (`OrganizationMembership`) and multiple Stores (`StoreMembership`), switching context via verified session/request scope.

---

## 4. Shared Contracts (`packages/contracts`)

To eliminate frontend/backend drift, `packages/contracts/` holds:
- Shared Zod validation schemas (request DTOs, query params, enums).
- Shared TypeScript types (`RoleKey`, `PermissionKey`, `OrderStatus`, `PaymentStatus`, `OrderChannel`, `ApiResponse<T>`).
- Shared domain constants (status transition tables, currency minor-unit helpers).

---

## 5. Infrastructure Abstractions

| Concern | Local Development Default | Cloud / Production Target |
|---|---|---|
| Database | Local MongoDB single-node Replica Set (`rs0`) via Docker or Homebrew | Managed MongoDB Atlas Replica Set |
| Object Storage | Local disk adapter (`STORAGE_DRIVER=local`) with strict MIME/size checks | S3-compatible bucket (AWS S3 / Cloudflare R2) via presigned URLs |
| Background Jobs | In-process async queue adapter (logged, non-blocking) | Redis + BullMQ worker process (same codebase) |
| Observability | Structured JSON logging (`pino`) with `requestId`, `orgId`, `storeId`, `userId` | Log aggregator + OpenTelemetry traces + `/api/v1/health/ready` |
| Realtime (KDS / Order Status) | Polling via TanStack Query (`refetchInterval`) in Phase 3–4 | Server-Sent Events (SSE) or store-scoped WebSocket channel in Phase 4+ |

---

## 6. Request Lifecycle (End-to-End)

1. **Ingress:** Request arrives at `/api/v1/...`; `requestId` attached; Helmet security headers, strict CORS, and IP/route rate limiters run.
2. **Authentication:** For protected routes, `authenticate` verifies short-lived Bearer JWT (`sub`, `sid`) and checks session validity.
3. **Tenant Context Resolution:** `resolveTenantContext` extracts `:orgId` / `:storeId`, verifies `OrganizationMembership` and `StoreMembership` in MongoDB, verifies `Store.organizationId === orgId`, and attaches an immutable `req.tenant` object.
4. **Authorization:** `requirePermission('order:transition')` checks the resolved effective permission set (Platform Admin override or Role → Permission grant).
5. **Validation:** `validateRequest(zodSchema)` validates `body`, `params`, and `query` — rejecting unknown/malformed inputs with `400 VALIDATION_ERROR`.
6. **Service Execution:** Service layer executes domain rules, scopes every Mongoose query with `{ organizationId, storeId }`, runs MongoDB transactions where multi-document atomicity is required, and emits `AuditLog` entries for sensitive mutations.
7. **Response:** Standardized JSON envelope (`{ success: true, data, meta }`) or centralized error handler (`{ success: false, error: { code, message, details, requestId } }`).
