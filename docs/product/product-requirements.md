# CafeFlow — Product Requirements & Business Rules

---

## 1. Product Areas & Functional Workflows (A–K)

### A. Organization Onboarding
- Self-service registration with email verification.
- Transactional onboarding wizard: create Organization (name, slug, currency, timezone) + initial Store (branch name, code, public slug).
- Invite team members via email with role (`org_admin`, `store_manager`, `cashier`, `kitchen_staff`, `waiter`) and store assignment(s).
- Workspace switcher allowing multi-org users to move cleanly between authorized organizations and branches.

### B. Store Management
- Per-store profile: display name, tagline, description, logo/banner upload (via storage abstraction), physical address, phone, weekly opening hours, and brand colors.
- Per-store operational settings: toggle Dine-In / Takeaway / Delivery channels, guest checkout toggle, tax rules, delivery fee, and store pause/suspension.

### C. Menu Management
- Store-scoped Categories (ordered, hideable) and Products (name, description, image, base price in minor units, dietary tags, availability toggle, published toggle).
- Variants (e.g., Regular / Large, Oat Milk) and Add-on Groups (min/max selection rules) stored per product.

### D. Table & QR Management
- Floor/zone table directory (`tableCode`, `label`, `zone`, `capacity`, `available | occupied | inactive`).
- Opaque random QR token per table mapping to `${APP_PUBLIC_URL}/s/:storeSlug?qr=:token` — never exposing MongoDB `_id`.
- Rotate/revoke QR codes instantly if a physical table tent is damaged or misused.

### E. Ordering (Dine-In · Takeaway · Delivery · POS)
- Unified order engine supporting all four channels with channel-specific validation (e.g., Dine-In requires active table; Delivery requires delivery address).
- 100% server-side calculation of item prices, variant deltas, add-ons, store taxes, discounts, and delivery fees.
- `Idempotency-Key` enforcement to prevent duplicate orders on flaky cafe Wi-Fi.
- Validated order status state machine (`pending → confirmed → preparing → ready → completed`, with permission-gated `cancelled` from pre-completed states).

### F. Kitchen Display System (KDS)
- Dedicated dark-mode store-scoped ticket board showing incoming orders, item notes/modifiers, elapsed prep timers, item-level completion checkboxes, and 1-tap ticket status bumps (`queued → preparing → ready → bumped`).

### G. POS & Billing
- Touch-optimized counter register for walk-in orders.
- Explicit payment recording (`cash`, `cod`, `pay_at_counter`, `card_pos`, pluggable `online`), printable/downloadable receipts, partial/full refund workflows, and end-of-day payment reconciliation.

### H. Inventory (Phase 5)
- Ingredients, store inventory items, product-to-ingredient recipes, append-only `stockMovements` ledger (`order_sale`, `purchase`, `wastage`, `manual_adjustment`), reorder-level low-stock notifications, suppliers, and purchase orders.

### I. Customers
- Guest checkout (with signed order tracking token) and optional customer accounts with cross-visit order history.
- Store-scoped customer profiles with privacy controls (no cross-tenant customer data sharing).

### J. Reports & Analytics (Phase 5)
- Store-level reports: gross/net revenue, order count, average order value (AOV), top-selling products, sales by channel and payment method, inventory usage, all filterable by date range.
- Organization-level consolidated reporting aggregating across all authorized branches.

### K. SaaS Subscription Management (Phase 6)
- Plan & entitlement model (`free`, `starter`, `growth`, `enterprise` placeholders — **no arbitrary commercial pricing hardcoded before business approval**): store limits, staff limits, feature flags (KDS, Inventory, Multi-Branch Analytics), trial lifecycle, renewal, downgrade, expiry, and grace period.

---

## 2. Mandatory Business Logic & Data Integrity Rules (1–14)

1. **Single Organization per Store:** Every `Store` belongs to exactly one `Organization`; `organizationId` is immutable after creation.
2. **Authorized Store Ownership:** Every `Order` belongs to one verified, active `Store` within one `Organization`.
3. **Server-Authoritative Pricing:** Client-submitted prices, tax amounts, discounts, and totals are always ignored; the server computes all amounts from MongoDB `Product`, `Tax`, and `Discount` records.
4. **Immutable Purchase-Time Snapshots:** `Order.items[]` embeds `nameSnapshot`, `variantSnapshot`, `addonsSnapshot`, `unitPriceMinor`, and `lineTaxMinor` at order time — later menu edits or deletions never alter historical orders or receipts.
5. **Independent Payment & Order Status:** `orderStatus` tracks kitchen/fulfillment progress while `paymentStatus` (`unpaid | partially_paid | paid | refunded | failed`) tracks financial settlement independently.
6. **Authorized Payment Mutations Only:** Clients cannot directly set `paymentStatus: "paid"`; only authorized staff payment recording (`payment:record`) or verified payment webhooks can transition payment status.
7. **Strict Order Status Transitions:** Server enforces the valid transition graph and rejects backward/skipped jumps with `400 INVALID_STATUS_TRANSITION`.
8. **Idempotent Order Submission:** Duplicate `POST /orders` calls with the same `(storeId, Idempotency-Key)` return the original order rather than creating a second ticket.
9. **Traceable Inventory Ledger:** Stock quantities are never arbitrarily overwritten without an append-only `stockMovements` record citing reason and actor/order reference.
10. **Strict Customer Data Scope:** Customers may only read their own orders (via authenticated `userId` or verified guest tracking token).
11. **Opaque Public QR Tokens:** QR codes encode an unguessable random `qrToken`, never internal MongoDB `_id`s or tenant IDs.
12. **Sanitized Public Storefront APIs:** `/api/v1/public/stores/:storeSlug` returns only published, visible store info and published menu items — stripping internal settings, staff details, and private emails.
13. **Safe Organization & Record Archival:** Archiving an organization or store uses soft-archival (`status: "archived"`) so legally/financially required orders, payments, refunds, and audit logs are never accidentally destroyed.
14. **Consistent Financial Precision:** All monetary values are stored and calculated in integer minor units (`paise`/`cents`) with explicit currency code and deterministic integer rounding at line-tax calculation.
