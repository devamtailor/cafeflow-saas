# CafeFlow — Architecture Decision Records (ADRs) & Unresolved Decisions

---

## ADR-001: Modular Monolith over Microservices
- **Decision:** Build `apps/api` as a single TypeScript Express Modular Monolith with strict module boundaries (`src/modules/*`).
- **Context:** Commercial restaurant SaaS requires fast iteration, ACID transactions across orders/tickets/payments, and low operational overhead for a small engineering team.
- **Alternatives Considered:** (A) Microservices per domain (Auth, Menu, Orders, Inventory); (B) Serverless functions per route.
- **Reasoning:** Microservices introduce distributed transactions, network hops, and deployment complexity without immediate scale justification. Modular boundaries + internal job queue preserve a clean extraction path later.
- **Consequences:** Single deployable unit; requires discipline (lint/import rules) to prevent modules from reaching directly into another module's internal models.

## ADR-002: Pooled MongoDB with Strict Row-Level Tenant Scoping
- **Decision:** Use a shared MongoDB Replica Set with mandatory `organizationId` (+ `storeId`) on every tenant-owned collection and tenant-leading compound indexes.
- **Context:** Multi-branch restaurant chains need both isolated store operations and consolidated organization-wide reporting.
- **Alternatives Considered:** (A) Database-per-organization; (B) Cluster-per-organization.
- **Reasoning:** DB-per-tenant explodes connection pools and complicates cross-tenant migrations and platform administration. Pooled storage with centralized `resolveTenantContext` + `scopeFilter(ctx)` + automated isolation tests achieves strong isolation with low ops cost.
- **Consequences:** Every query MUST pass through `scopeFilter(ctx)`; Phase 1 isolation tests are a mandatory merge gate.

## ADR-003: Integer Minor Currency Units for All Financial Fields
- **Decision:** Store all prices, taxes, discounts, and totals as integers in minor currency units (`amountMinor`, e.g., `₹240.00 = 24000` paise) plus ISO `currency`.
- **Context:** JavaScript `Number` (IEEE-754 float) introduces rounding errors (`0.1 + 0.2 !== 0.3`) in tax/discount/refund calculations.
- **Alternatives Considered:** (A) Floating-point numbers; (B) MongoDB `Decimal128`.
- **Reasoning:** Integer minor units are exact, fast in JS/JSON/TypeScript, require zero serialization gymnastics, and match Stripe/Razorpay API conventions.
- **Consequences:** UI formats minor units via a single shared `formatMoney(amountMinor, currency)` helper.

## ADR-004: Short-Lived In-Memory Access JWT + Rotating `HttpOnly` Refresh Cookie
- **Decision:** Store 15m Access JWT in JS memory only; store 30d Refresh Token in `HttpOnly; Secure; SameSite=Strict` cookie backed by hashed `sessions` records with reuse-family revocation.
- **Context:** `localStorage` tokens are vulnerable to XSS exfiltration; pure cookie-auth on all endpoints increases CSRF surface.
- **Alternatives Considered:** (A) Long-lived JWT in `localStorage`; (B) Server-side sticky sessions for every API request.
- **Reasoning:** Hybrid approach eliminates XSS token theft from `localStorage`, blocks CSRF on mutations via `Authorization: Bearer`, and allows instant session revocation via `sessions`.
- **Consequences:** Frontend implements a single-flight refresh interceptor on startup and `401` responses.

## ADR-005: Opaque Random QR Tokens Instead of Internal IDs
- **Decision:** QR codes encode `${APP_PUBLIC_URL}/s/:storeSlug?qr=:opaqueToken` backed by `qrCodes` rather than MongoDB `_id`s or guessable table numbers.
- **Context:** Physical table QR codes can be photographed, tampered with, or abused remotely; stores also need to revoke/rotate individual table QRs.
- **Alternatives Considered:** (A) `?table=T-01` direct lookup; (B) `?tableId=<ObjectId>`.
- **Reasoning:** Opaque tokens hide internal database identifiers and allow instant per-table rotation without renaming physical table numbers (`T-01`).
- **Consequences:** Requires a small `qrCodes` collection with unique index on `token`.

## ADR-006: Embedded Purchase-Time Snapshots in `orders.items[]`
- **Decision:** Embed immutable item/variant/addon/price/tax snapshots directly inside `orders.items[]` rather than referencing live `products` prices.
- **Context:** Menu prices, names, and taxes change over time; historical invoices, GST reports, and refunds must remain legally accurate.
- **Alternatives Considered:** (A) Separate `orderItems` collection referencing live `products`.
- **Reasoning:** Single-document atomic reads/writes for orders with guaranteed historical immutability.
- **Consequences:** Product updates never mutate past orders.

---

## Unresolved Decisions (Requiring Stakeholder / Commercial Input Before Implementation)

| ID | Unresolved Decision | Options | Impacted Phase |
|---|---|---|---|
| **UD-01** | **Primary Payment Gateway for Online Payments** | Razorpay (India-first UPI/cards) vs. Stripe vs. dual adapter | Phase 4 / 6 |
| **UD-02** | **Email Provider for Verification & Invitations** | Resend vs. AWS SES vs. Postmark (local dev uses console/Mailpit) | Phase 1 |
| **UD-03** | **Realtime Transport for KDS** | TanStack Query polling (Phase 3–4) → SSE vs. WebSockets (`Socket.IO`) | Phase 4 |
| **UD-04** | **Customer Identity Scope Across Organizations** | Store-scoped customer profiles (default) vs. platform-wide customer wallet | Phase 3 |
| **UD-05** | **Tax Regime / GST Invoice Compliance Specifics** | Simple percentage taxes (`taxes` collection) vs. India CGST/SGST/HSN tax invoice schema | Phase 4 |
| **UD-06** | **SaaS Subscription Pricing & Tier Limits** | Exact store/staff quotas and pricing tiers (deliberately not invented) | Phase 6 |
| **UD-07** | **Package Manager Choice** | `pnpm` workspaces (recommended for speed & strict hoisting) vs. `npm` workspaces | Phase 0 |
