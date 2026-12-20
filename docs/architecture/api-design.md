# CafeFlow — REST API Design (`/api/v1`)

---

## 1. Conventions, Envelopes & Error Format

- **Base Path:** `/api/v1`
- **Content-Type:** `application/json` (multipart only for presigned/local upload endpoints)
- **Idempotency:** `POST` order & payment endpoints accept `Idempotency-Key` header (UUID v4) enforced via compound unique index `{ storeId, idempotencyKey }`.
- **OpenAPI Specification:** Auto-generated from Zod schemas (`@asteasolutions/zod-to-openapi`) and served in dev at `/api/v1/docs` (disabled or admin-gated in production).

### Standard Success Response
```json
{
  "success": true,
  "data": {},
  "meta": {
    "requestId": "req_01J...",
    "pagination": { "page": 1, "limit": 20, "total": 84 }
  }
}
```

### Standard Error Response
```json
{
  "success": false,
  "error": {
    "code": "TENANT_ACCESS_DENIED",
    "message": "You do not have access to this store.",
    "details": [],
    "requestId": "req_01J..."
  }
}
```

---

## 2. Endpoint Catalogue

### 2.1 Health & Platform
| Method | Route | Auth | Permission | Purpose |
|---|---|---|---|---|
| `GET` | `/api/v1/health/live` | Public | None | Liveness check |
| `GET` | `/api/v1/health/ready` | Public | None | Readiness check (MongoDB ping) |

### 2.2 Authentication & Workspaces
| Method | Route | Auth | Validation / Notes |
|---|---|---|---|
| `POST` | `/api/v1/auth/register` | Public | Zod: `email`, strong `password`, `fullName`; sends verification token |
| `POST` | `/api/v1/auth/verify-email` | Public | Single-use hashed token |
| `POST` | `/api/v1/auth/login` | Public | Rate-limited; returns 15m `accessToken` + sets `HttpOnly` refresh cookie |
| `POST` | `/api/v1/auth/refresh` | Refresh Cookie | Rotates refresh token; revokes family on reuse |
| `POST` | `/api/v1/auth/logout` | Refresh Cookie / Bearer | Revokes active session & clears cookie |
| `POST` | `/api/v1/auth/forgot-password` | Public | Always returns `200` (prevents enumeration) |
| `POST` | `/api/v1/auth/reset-password` | Public | Single-use token; revokes all user sessions |
| `GET` | `/api/v1/me` | Bearer | Returns authenticated user profile |
| `GET` | `/api/v1/me/workspaces` | Bearer | Lists authorized organizations, roles, and assigned stores |

### 2.3 Organizations, Memberships & Invitations
| Method | Route | Auth | Permission | Tenant Context | Purpose |
|---|---|---|---|---|---|
| `POST` | `/api/v1/orgs` | Bearer | Verified User | Creates new Org + initial Store | Transactional org onboarding (`org_owner`) |
| `GET` | `/api/v1/orgs/:orgId` | Bearer | `org:read` | `orgId` | Fetch organization details |
| `PATCH` | `/api/v1/orgs/:orgId` | Bearer | `org:update` | `orgId` | Update org profile/settings (audit-logged) |
| `GET` | `/api/v1/orgs/:orgId/members` | Bearer | `member:read` | `orgId` | List organization & store memberships |
| `POST` | `/api/v1/orgs/:orgId/invitations` | Bearer | `member:invite` | `orgId` | Invite staff/admin with role & optional `storeIds` |
| `POST` | `/api/v1/invitations/accept` | Bearer | Verified Email | From signed token | Accept invite & create membership(s) |
| `PATCH` | `/api/v1/orgs/:orgId/members/:memberId` | Bearer | `member:manage` | `orgId` | Update role or suspend membership (audit-logged) |
| `GET` | `/api/v1/orgs/:orgId/audit-logs` | Bearer | `audit:read` | `orgId` | Paginated org audit trail |

### 2.4 Stores, Store Profiles & Settings
| Method | Route | Auth | Permission | Tenant Context | Purpose |
|---|---|---|---|---|---|
| `POST` | `/api/v1/orgs/:orgId/stores` | Bearer | `store:create` | `orgId` | Create branch + default `StoreProfile` & `StoreSettings` |
| `GET` | `/api/v1/orgs/:orgId/stores` | Bearer | `store:read` | `orgId` | List stores authorized for caller within org |
| `GET` | `/api/v1/orgs/:orgId/stores/:storeId/profile` | Bearer | `store:read` | `orgId`, `storeId` | Fetch store profile & branding |
| `PUT` | `/api/v1/orgs/:orgId/stores/:storeId/profile` | Bearer | `store:profile:write` | `orgId`, `storeId` | Update branding, hours, contact, visibility |
| `PUT` | `/api/v1/orgs/:orgId/stores/:storeId/settings` | Bearer | `store:settings:write` | `orgId`, `storeId` | Update order channels, delivery fees, tax defaults |

### 2.5 Menu, Categories, Products, Taxes & Discounts
| Method | Route | Auth | Permission | Tenant Context | Purpose |
|---|---|---|---|---|---|
| `GET/POST` | `/api/v1/orgs/:orgId/stores/:storeId/categories` | Bearer | `menu:read` / `menu:write` | `orgId`, `storeId` | List / create categories |
| `PATCH/DELETE` | `/api/v1/orgs/:orgId/stores/:storeId/categories/:id` | Bearer | `menu:write` | `orgId`, `storeId` | Update / archive category |
| `GET/POST` | `/api/v1/orgs/:orgId/stores/:storeId/products` | Bearer | `menu:read` / `menu:write` | `orgId`, `storeId` | List / create products with variants & addons |
| `PATCH/DELETE` | `/api/v1/orgs/:orgId/stores/:storeId/products/:id` | Bearer | `menu:write` | `orgId`, `storeId` | Update price, availability, or archive product |
| `GET/POST` | `/api/v1/orgs/:orgId/stores/:storeId/taxes` | Bearer | `store:settings:write` | `orgId`, `storeId` | Manage store tax rules (`rateBps`) |
| `GET/POST` | `/api/v1/orgs/:orgId/stores/:storeId/discounts` | Bearer | `menu:write` | `orgId`, `storeId` | Manage store promo codes |

### 2.6 Tables & QR Codes
| Method | Route | Auth | Permission | Tenant Context | Purpose |
|---|---|---|---|---|---|
| `GET/POST` | `/api/v1/orgs/:orgId/stores/:storeId/tables` | Bearer | `table:read` / `table:manage` | `orgId`, `storeId` | List / create tables |
| `PATCH` | `/api/v1/orgs/:orgId/stores/:storeId/tables/:tableId` | Bearer | `table:manage` | `orgId`, `storeId` | Edit label, capacity, or active/inactive status |
| `POST` | `/api/v1/orgs/:orgId/stores/:storeId/tables/:tableId/qr/rotate` | Bearer | `table:manage` | `orgId`, `storeId` | Revoke old QR token and issue new opaque token |
| `GET` | `/api/v1/orgs/:orgId/stores/:storeId/tables/:tableId/qr` | Bearer | `table:read` | `orgId`, `storeId` | Return QR PNG/SVG & `${APP_PUBLIC_URL}/s/:storeSlug?qr=:token` |

### 2.7 Public Customer Storefront (Explicitly Scoped & Sanitized)
| Method | Route | Auth | Purpose |
|---|---|---|---|
| `GET` | `/api/v1/public/stores/:storeSlug` | Public | Read-only published store profile, branding, hours, categories, and available products |
| `GET` | `/api/v1/public/stores/:storeSlug/qr/:qrToken` | Public | Validate opaque QR token belongs to `:storeSlug` and table is active (never leaks internal IDs) |
| `POST` | `/api/v1/public/stores/:storeSlug/orders` | Optional Bearer (Guest or Customer) | Create `dine_in` / `takeaway` / `delivery` order with `Idempotency-Key`; 100% server-side pricing |
| `GET` | `/api/v1/public/orders/:orderNumber` | Bearer or `X-Guest-Order-Token` | Track own order status & snapshot summary |

### 2.8 Store Orders, Kitchen (KDS), POS, Payments, Inventory & Reports
| Method | Route | Auth | Permission | Purpose |
|---|---|---|---|---|
| `GET` | `/api/v1/orgs/:orgId/stores/:storeId/orders` | Bearer | `order:read` | Filterable store order queue |
| `POST` | `/api/v1/orgs/:orgId/stores/:storeId/pos/orders` | Bearer | `pos:operate` | Create walk-in/counter POS order |
| `PATCH` | `/api/v1/orgs/:orgId/stores/:storeId/orders/:orderId/status` | Bearer | `order:transition` | Validated status transition |
| `GET/PATCH` | `/api/v1/orgs/:orgId/stores/:storeId/kitchen/tickets/:ticketId` | Bearer | `kitchen:operate` | KDS ticket & item-level prep updates |
| `POST` | `/api/v1/orgs/:orgId/stores/:storeId/orders/:orderId/payments` | Bearer | `payment:record` | Record cash/counter/POS payment (updates `paymentStatus` atomically) |
| `POST` | `/api/v1/orgs/:orgId/stores/:storeId/orders/:orderId/refunds` | Bearer | `refund:issue` | Issue partial/full refund (audit-logged) |
| `GET/POST` | `/api/v1/orgs/:orgId/stores/:storeId/inventory/movements` | Bearer | `inventory:manage` | Stock movement ledger & adjustments |
| `GET` | `/api/v1/orgs/:orgId/stores/:storeId/reports/sales` | Bearer | `report:store:read` | Date-filtered store revenue, order count, AOV, top items |
| `GET` | `/api/v1/orgs/:orgId/reports/consolidated` | Bearer | `report:org:read` | Cross-branch consolidated organization analytics |
