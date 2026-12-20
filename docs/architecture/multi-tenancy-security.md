# CafeFlow — Multi-Tenancy & Security Architecture

**Priority:** Highest architectural invariant. All business modules depend on the guarantees defined in this document.

---

## 1. Tenancy Model: Shared Database, Mandatory Row-Level Tenant Scoping

CafeFlow uses a **pooled MongoDB cluster with strict application-enforced tenant scoping** (`organizationId` + `storeId` on every tenant-owned document) combined with compound indexes that lead with tenant keys.

**Why Pooled + Strict Scoping (vs. Database-per-Tenant):**
- Operational simplicity for hundreds/thousands of small cafes (single connection pool, uniform migrations/indexes, fast onboarding).
- Cross-store organization reporting (e.g., consolidated sales across Pune + Mumbai + Ahmedabad branches) executes via indexed `organizationId` queries without cross-DB fan-out.
- **Compensating Controls:** Centralized `TenantContext` middleware, mandatory repository/query scoping helpers, service-level ownership verification, and automated cross-tenant isolation test suites.

---

## 2. Foundational Tenant Entities & Ownership Rules

```mermaid
erDiagram
    User ||--o{ OrganizationMembership : holds
    Organization ||--o{ OrganizationMembership : has
    Organization ||--o{ Store : owns
    Organization ||--o{ Invitation : sends
    User ||--o{ StoreMembership : assigned_to
    Store ||--o{ StoreMembership : has
    Role ||--o{ OrganizationMembership : grants
    Role ||--o{ StoreMembership : grants
    Role }o--o{ Permission : includes
    Organization ||--o{ AuditLog : records
```

| Entity | Scope | Ownership Rule |
|---|---|---|
| `User` | Platform | Global identity; holds zero or more org/store memberships |
| `Organization` | Platform | Billing & legal tenant boundary; owns 1..N `Store` records |
| `OrganizationMembership` | Organization | Links `User` ↔ `Organization` with `roleKey` & `status` (`active`, `suspended`) |
| `Store` | Organization | Belongs to **exactly one** `Organization` (`organizationId` immutable after creation) |
| `StoreMembership` | Organization + Store | Links `User` ↔ `Store` (`organizationId` must equal `Store.organizationId`) |
| `Invitation` | Organization (+ optional Store) | Signed hashed token, expiry, single-use; creates membership on acceptance |
| `Role` & `Permission` | Platform (+ future Org custom roles) | System roles seeded globally; `organizationId: null` for system roles, non-null for future custom org roles |
| `AuditLog` | Organization (+ optional Store) | Append-only record of sensitive security, config, and financial mutations |

---

## 3. Centralized Tenant Context Middleware (`resolveTenantContext`)

Tenant context is **never** accepted blindly from `req.body.organizationId` or `req.body.storeId`.

```mermaid
sequenceDiagram
    participant C as Client
    participant A as authenticate()
    participant T as resolveTenantContext()
    participant DB as MongoDB
    participant R as requirePermission()
    participant S as Domain Service

    C->>A: Request + Bearer Access JWT
    A->>A: Verify JWT signature & expiry -> req.auth = { userId, sessionId, isPlatformAdmin }
    A->>T: Next (route has :orgId and optional :storeId)
    T->>DB: Find active OrganizationMembership(userId, orgId)
    alt No active membership (and not Platform Admin)
        T-->>C: 403 TENANT_ACCESS_DENIED
    end
    opt Route includes :storeId
        T->>DB: Find Store(_id: storeId, organizationId: orgId, status != deleted)
        alt Store not found or belongs to another org
            T-->>C: 404 STORE_NOT_FOUND
        end
        T->>DB: Verify Org Owner/Admin OR active StoreMembership(userId, storeId)
        alt Not authorized for store
            T-->>C: 403 STORE_ACCESS_DENIED
        end
    end
    T->>R: Attach frozen req.tenant = { orgId, storeId, orgRole, storeRole, permissions }
    R->>S: Permission verified -> execute scoped query
```

### Mandatory Scoping Contract for Services & Repositories
1. **Context Injection:** Every tenant-scoped service method takes `ctx: TenantContext` (`{ userId, orgId, storeId, permissions }`) as its **first parameter**, never raw IDs from `req.body`.
2. **Scoped Filter Builder:** A shared helper `scopeFilter(ctx, extraFilter)` forces `{ organizationId: ctx.orgId, ...(ctx.storeId ? { storeId: ctx.storeId } : {}), ...extraFilter }` onto every `find`, `findOne`, `updateOne`, and `deleteOne` query.
3. **Cross-Reference Validation:** Before linking any referenced document (e.g., attaching `categoryId` to a `Product`, or `tableId` to an `Order`), the service queries the referenced document with `scopeFilter(ctx, { _id: refId })`. If absent, it fails with `404` / `400` — preventing cross-tenant foreign-key injection.
4. **Compound Unique Indexes:** All tenant-scoped unique constraints include tenant keys, e.g.:
   - `stores`: `{ organizationId: 1, code: 1 }` unique; `{ slug: 1 }` globally unique (public URL routing)
   - `tables`: `{ organizationId: 1, storeId: 1, tableCode: 1 }` unique
   - `categories`: `{ organizationId: 1, storeId: 1, slug: 1 }` unique
   - `products`: `{ organizationId: 1, storeId: 1, sku: 1 }` partial unique

---

## 4. Preventing IDOR & Cross-Tenant Leakage

| Attack Vector | Architectural Defense |
|---|---|
| Modifying `:orgId` or `:storeId` in URL | `resolveTenantContext` verifies active DB membership and `Store.organizationId === orgId` on every request |
| Passing another tenant's `productId` or `tableId` in `POST /orders` | Service queries `Product` / `Table` with `{ _id, organizationId, storeId }`; cross-tenant IDs return `404` |
| Customer passing `?customerId=<other>` on order history | Customer routes derive identity strictly from `req.auth.userId` or verified signed guest order token |
| Guessing MongoDB `ObjectId`s on public storefront | Public storefront endpoints use public `storeSlug` and opaque `qrToken`; private fields (`costPrice`, `updatedBy`, staff emails) are stripped by explicit response serializers |
| Unauthorized organization switching | Switching org calls `POST /api/v1/auth/switch-org` which verifies `OrganizationMembership` before returning active org metadata |

---

## 5. Audit Logging Policy

Every sensitive action writes an immutable `AuditLog` entry (`actorUserId`, `organizationId`, `storeId`, `action`, `targetType`, `targetId`, `beforeDiff`, `afterDiff`, `ipAddress`, `userAgent`, `requestId`, `createdAt`):
- Membership invitations, role changes, suspensions, removals
- Store creation, suspension, slug change, tax/settings change
- Order cancellations, manual payment recording, refunds
- Inventory manual adjustments
- Failed privileged authorization attempts (security telemetry)
