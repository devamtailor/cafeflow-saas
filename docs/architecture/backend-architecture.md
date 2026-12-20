# CafeFlow — Backend Architecture (`apps/api`)

---

## 1. Modular Monolith Layout

```text
apps/api/src/
├── config/
│   ├── env.ts                  # Zod-validated environment schema (fail-fast on boot)
│   ├── logger.ts               # Structured Pino JSON logger (redacts tokens/passwords)
│   └── storage.ts              # S3-compatible + local dev storage adapter interface
├── database/
│   ├── connection.ts           # Mongoose connection lifecycle & graceful shutdown
│   ├── transaction.ts          # withTransaction() helper (Replica Set aware)
│   └── scope.ts                # scopeFilter(ctx, filter) mandatory tenant scoping helper
├── middleware/
│   ├── requestId.ts            # Correlates every log & error response
│   ├── authenticate.ts         # Verifies short-lived Bearer JWT
│   ├── resolveTenantContext.ts # Verifies Org/Store membership & attaches frozen req.tenant
│   ├── requirePermission.ts    # RBAC permission guard
│   ├── validateRequest.ts      # Zod validation for body/params/query
│   ├── rateLimit.ts            # Route-tiered rate limiting
│   └── errorHandler.ts         # Centralized AppError -> JSON response mapper
├── jobs/
│   └── queue.ts                # Async job abstraction (in-process dev, BullMQ prod)
├── shared/
│   ├── errors.ts               # Typed domain error hierarchy (AppError subclasses)
│   ├── money.ts                # Integer minor-unit math & rounding helpers
│   └── response.ts             # Standardized envelope helpers
├── modules/
│   ├── auth/                   # routes, controller, service, session.model, schemas, tests
│   ├── users/
│   ├── organizations/
│   ├── memberships/
│   ├── invitations/
│   ├── stores/
│   ├── storeProfiles/
│   ├── roles/
│   ├── menu/                   # categories, products, taxes, discounts
│   ├── tables/                 # tables + opaque qrCodes
│   ├── customers/
│   ├── orders/
│   ├── payments/               # payments + refunds
│   ├── kitchen/                # KDS tickets
│   ├── pos/
│   ├── inventory/              # ingredients, recipes, stockMovements, suppliers
│   ├── reports/
│   ├── subscriptions/
│   └── auditLogs/
├── app.ts                      # Express app factory (testable without binding port)
└── server.ts                   # Bootstraps DB, seeds system roles/permissions, listens
```

---

## 2. Layer Responsibilities & Boundaries

1. **Routes (`*.routes.ts`):** Declarative wiring only — attaches `authenticate`, `resolveTenantContext`, `requirePermission`, `validateRequest`, and controller method.
2. **Controllers (`*.controller.ts`):** Thin HTTP adapters. Extracts validated input and `req.tenant`, calls exactly one Service method, and returns `sendSuccess(res, result)`. Zero Mongoose queries or business logic in controllers.
3. **Services (`*.service.ts`):** Authoritative domain layer. Every method accepts `ctx: TenantContext`, enforces business invariants, executes scoped DB queries/transactions, and writes `AuditLog` entries.
4. **Models (`*.model.ts`):** Mongoose schemas, compound indexes, and strict `toJSON` transforms (stripping sensitive fields).
5. **Repositories (optional per module):** Introduced when a module has complex aggregations (e.g., `reports`, `orders`, `inventory`) to isolate query composition from business orchestration.

---

## 3. MongoDB Transactions & Deployment Requirements

Multi-document atomicity is required for:
- **Organization Onboarding:** Creating `Organization` + `Store` + `StoreProfile` + `StoreSettings` + `OrganizationMembership` (`org_owner`).
- **Order Placement:** Creating `Order` + `KitchenTicket` + optional `Customer` upsert + `Payment` record (and Phase 5 `StockMovement` ledger entries).
- **Invitation Acceptance:** Marking `Invitation` accepted + creating `OrganizationMembership` & `StoreMembership`s.
- **Refund Issuance:** Creating `Refund` + updating `Order.paymentStatus` + writing `AuditLog`.

> **Deployment Requirement:** MongoDB multi-document ACID transactions **require a Replica Set** (even a single-node replica set `rs0` in local dev/CI via `mongod --replSet rs0` or Docker Compose). Standalone `mongod` cannot run transactions. `infrastructure/docker-compose.yml` (Phase 0) will initialize a local single-node replica set automatically.

---

## 4. Structured Logging & Error Handling

- **Structured Logs (`pino`):** Every log line includes `requestId`, `method`, `path`, `statusCode`, `durationMs`, and (when authenticated) `userId`, `orgId`, `storeId`.
- **Automatic Redaction:** `req.headers.authorization`, `req.headers.cookie`, `*.password`, `*.passwordHash`, `*.refreshToken`, `*.token` are redacted at logger configuration level.
- **Error Classes:** `ValidationError (400)`, `UnauthorizedError (401)`, `ForbiddenError (403)`, `NotFoundError (404)`, `ConflictError (409)`, `ServiceUnavailableError (503)`. Unknown errors return a generic `500 INTERNAL_ERROR` without stack traces in production.
