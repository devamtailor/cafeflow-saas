# CafeFlow — Complete Database Architecture (MongoDB / Mongoose)

---

## 1. Collection Evaluation: MVP vs. Deferred Phases

To avoid premature schema sprawl, every candidate collection is explicitly phased:

| Phase | Approved Collections | Rationale |
|---|---|---|
| **Phase 1 (Core Multi-Tenant Identity)** | `users`, `sessions`, `organizations`, `organizationMemberships`, `stores`, `storeMemberships`, `invitations`, `roles`, `permissions`, `auditLogs` | Security-critical SaaS foundation; zero business data before tenant isolation is verified |
| **Phase 2 (Storefront & Menu)** | `storeProfiles`, `storeSettings`, `categories`, `products` *(with embedded `variants[]` & `addonGroups[]`)*, `taxes`, `discounts` | Embedding variants/addons inside `products` avoids multi-collection joins on every storefront load while snapshots freeze order history |
| **Phase 3 (Tables, QR & Ordering)** | `tables`, `qrCodes`, `customers`, `orders` *(with embedded purchase-time `items[]` snapshots)*, `payments` | Core revenue loop (QR dine-in, takeaway, delivery) with immutable financial snapshots |
| **Phase 4 (Kitchen, POS & Billing)** | `kitchenTickets`, `refunds` | Decouples kitchen prep workflow from payment/order lifecycle; supports partial/full refunds |
| **Phase 5 (Inventory & Operations)** | `inventoryItems`, `ingredients`, `recipes`, `stockMovements`, `suppliers`, `purchaseOrders` | Traceable ledger-based inventory without blocking Phases 1–4 |
| **Phase 6 (Commercial SaaS)** | `subscriptions`, `reservations`, `staffShifts` | Billing entitlements & secondary hospitality workflows |

> **Design Decision — Embedded vs. Separate Collections:**
> - `orderItems` are **embedded as purchase-time snapshots** inside `orders` (`items[]`) rather than a separate collection, because every order fetch requires its items, orders are bounded in size (typically 1–50 lines), and snapshots must never drift when `products` change.
> - `productVariants` and `productAddons` are **embedded** inside `products` (`variants[]`, `addons[]`) for single-query storefront reads, with stable `variantId`/`addonId` ObjectIds so order snapshots reference exact selections.

---

## 2. Core Entity-Relationship Diagram

```mermaid
erDiagram
    organizations ||--o{ stores : owns
    organizations ||--o{ organizationMemberships : has
    users ||--o{ organizationMemberships : holds
    stores ||--o{ storeMemberships : assigns
    users ||--o{ storeMemberships : holds
    stores ||--|| storeProfiles : branded_by
    stores ||--|| storeSettings : configured_by
    stores ||--o{ categories : organizes
    categories ||--o{ products : contains
    stores ||--o{ tables : has
    tables ||--o{ qrCodes : mapped_to
    stores ||--o{ orders : receives
    orders ||--o{ payments : settled_by
    orders ||--o{ kitchenTickets : dispatched_to
    stores ||--o{ inventoryItems : tracks
    inventoryItems ||--o{ stockMovements : ledger
```

---

## 3. Financial Precision & Deletion Strategy

- **Money Representation:** Every price, tax, discount, and total is stored as an **integer in minor currency units** (`amountMinor: Number`, e.g., `₹240.00` → `24000` paise) plus ISO 4217 `currency` (`"INR"`). Rounding uses half-to-even / standard integer rounding at line-tax boundary.
- **Archival / Soft Deletion:** Legal, financial, and audit records (`organizations`, `stores`, `orders`, `payments`, `refunds`, `stockMovements`, `auditLogs`) are **never hard-deleted**; they use `status: "archived" | "suspended"` and `deletedAt: Date | null`.

---

## 4. Detailed Collection Specifications (Approved MVP + Core Operations)

### 4.1 `users`
- **Ownership:** Platform-global.
- **Fields:** `_id`, `email` (String, required, unique, lowercase), `passwordHash` (String, required, `select: false`), `fullName` (String, required), `phone` (String, optional), `emailVerifiedAt` (Date | null), `isPlatformAdmin` (Boolean, default `false`), `status` (`active` | `suspended`), `lastLoginAt` (Date | null), `timestamps`.
- **Indexes:** `{ email: 1 }` unique.
- **Sensitive Fields:** `passwordHash`, `isPlatformAdmin` (never mass-assignable).

### 4.2 `sessions`
- **Ownership:** Platform-global (linked to `userId`).
- **Fields:** `_id`, `userId` (ObjectId → `users`, required), `tokenFamilyId` (String UUID, required), `refreshTokenHash` (String SHA-256, required), `userAgent` (String), `ipAddress` (String), `revokedAt` (Date | null), `expiresAt` (Date, required), `timestamps`.
- **Indexes:** `{ refreshTokenHash: 1 }` unique; `{ userId: 1, revokedAt: 1 }`; TTL index `{ expiresAt: 1 }` (`expireAfterSeconds: 0`).

### 4.3 `organizations`
- **Ownership:** Platform-global (tenant root).
- **Fields:** `_id`, `name` (String, required, 2–100 chars), `slug` (String, required, unique, lowercase), `legalName` (String), `defaultCurrency` (String, default `"INR"`), `timezone` (String, default `"Asia/Kolkata"`), `status` (`active` | `suspended` | `archived`), `createdBy` (ObjectId → `users`), `timestamps`.
- **Indexes:** `{ slug: 1 }` unique.

### 4.4 `organizationMemberships`
- **Ownership:** `organizationId`.
- **Fields:** `_id`, `organizationId` (ObjectId → `organizations`, required), `userId` (ObjectId → `users`, required), `roleKey` (String enum, required), `status` (`active` | `suspended`), `invitedBy` (ObjectId → `users`), `timestamps`.
- **Indexes:** `{ organizationId: 1, userId: 1 }` **compound unique**; `{ userId: 1, status: 1 }`.

### 4.5 `stores`
- **Ownership:** `organizationId` (immutable).
- **Fields:** `_id`, `organizationId` (ObjectId → `organizations`, required), `name` (String, required), `code` (String, required, uppercase e.g. `PUNE-01`), `slug` (String, required, globally unique for `/s/:storeSlug`), `status` (`active` | `paused` | `suspended` | `archived`), `timezone` (String), `currency` (String), `timestamps`.
- **Indexes:** `{ slug: 1 }` unique; `{ organizationId: 1, code: 1 }` **compound unique**; `{ organizationId: 1, status: 1 }`.

### 4.6 `storeMemberships`
- **Ownership:** `organizationId` + `storeId`.
- **Fields:** `_id`, `organizationId` (ObjectId, required), `storeId` (ObjectId → `stores`, required), `userId` (ObjectId → `users`, required), `roleKey` (String enum: `store_manager` | `cashier` | `kitchen_staff` | `waiter`), `status` (`active` | `suspended`), `timestamps`.
- **Indexes:** `{ organizationId: 1, storeId: 1, userId: 1 }` **compound unique**; `{ userId: 1, organizationId: 1 }`.

### 4.7 `invitations`, `roles`, `permissions`, `auditLogs`
- **`invitations`:** `organizationId`, `storeIds[]`, `email`, `roleKey`, `tokenHash` (unique), `expiresAt` (TTL), `acceptedAt`, `invitedBy`.
- **`roles`:** `organizationId` (`null` for system roles), `key` (unique per org), `name`, `permissionKeys[]`.
- **`permissions`:** `key` (unique, e.g. `order:transition`), `description`, `scope` (`platform` | `org` | `store`).
- **`auditLogs`:** `organizationId`, `storeId`, `actorUserId`, `action`, `targetType`, `targetId`, `beforeDiff`, `afterDiff`, `ipAddress`, `requestId`, `createdAt`. Indexes: `{ organizationId: 1, createdAt: -1 }`, `{ organizationId: 1, storeId: 1, action: 1 }`.

### 4.8 `storeProfiles` & `storeSettings`
- **`storeProfiles`** (1:1 with `stores`): `organizationId`, `storeId` (unique), `displayName`, `tagline`, `description`, `logoKey` (S3 object key), `bannerKey`, `address` (`line1`, `city`, `state`, `postalCode`, `country`), `phone`, `openingHours[]` (`dayOfWeek`, `openTime`, `closeTime`, `isClosed`), `branding` (`primaryHex`, `accentHex`, `surfaceHex`), `isPublicVisible` (Boolean).
- **`storeSettings`** (1:1 with `stores`): `organizationId`, `storeId` (unique), `acceptingDineIn`, `acceptingTakeaway`, `acceptingDelivery`, `allowGuestCheckout`, `defaultTaxIds[]`, `deliveryFeeMinor`, `minDeliveryOrderMinor`, `orderNumberPrefix`.

### 4.9 `categories`, `products`, `taxes`, `discounts`
- **`categories`:** `organizationId`, `storeId`, `name`, `slug`, `sortOrder`, `isVisible`, `deletedAt`. Compound unique: `{ organizationId: 1, storeId: 1, slug: 1 }`.
- **`products`:** `organizationId`, `storeId`, `categoryId`, `name`, `description`, `sku`, `basePriceMinor` (Int ≥ 0), `imageKey`, `dietaryTags[]` (`veg` | `vegan` | `egg` | `non_veg` | `gluten_free`), `isAvailable`, `isPublished`, `taxIds[]`, `variants[]` (`_id`, `name`, `priceDeltaMinor`), `addonGroups[]` (`_id`, `name`, `minSelect`, `maxSelect`, `options[]`), `deletedAt`. Compound indexes: `{ organizationId: 1, storeId: 1, categoryId: 1, isPublished: 1 }`.
- **`taxes`:** `organizationId`, `storeId`, `name` (e.g., `GST 5%`), `rateBps` (basis points, e.g. `500` = 5.00%), `inclusive` (Boolean), `isActive`.
- **`discounts`:** `organizationId`, `storeId`, `code` (compound unique per store), `type` (`fixed_minor` | `percent_bps`), `value`, `minOrderMinor`, `maxDiscountMinor`, `startsAt`, `endsAt`, `isActive`.

### 4.10 `tables` & `qrCodes`
- **`tables`:** `organizationId`, `storeId`, `tableCode` (e.g. `T-01`), `label`, `zone` (e.g. `Patio`), `capacity` (1–30), `status` (`available` | `occupied` | `inactive`). Compound unique: `{ organizationId: 1, storeId: 1, tableCode: 1 }`.
- **`qrCodes`:** `organizationId`, `storeId`, `tableId`, `token` (opaque URL-safe random token, unique — **never exposes internal MongoDB `_id`**), `isActive`, `rotatedAt`, `createdBy`. Revoking/regenerating sets old `isActive: false` and creates a fresh token.

### 4.11 `orders`, `payments`, `refunds`, `kitchenTickets`, `customers`
- **`customers`:** `organizationId`, `storeId`, `userId` (nullable for guests), `fullName`, `phone`, `email`, `orderCount`, `lastOrderAt`. Compound index: `{ organizationId: 1, storeId: 1, phone: 1 }`.
- **`orders`:**
  - `organizationId`, `storeId`, `orderNumber` (unique per store, e.g. `CF-20261221-0042`), `idempotencyKey` (compound unique `{ storeId: 1, idempotencyKey: 1 }` sparse)
  - `channel` (`dine_in` | `takeaway` | `delivery` | `pos`)
  - `tableId`, `tableCodeSnapshot`, `customerId`, `customerUserId` (nullable), `guestAccessTokenHash` (for guest order tracking)
  - `items[]` (**purchase-time snapshot**: `productId`, `nameSnapshot`, `variantSnapshot`, `addonsSnapshot[]`, `unitPriceMinor`, `quantity`, `lineSubtotalMinor`, `lineTaxMinor`, `notes`)
  - `subtotalMinor`, `discountMinor`, `taxMinor`, `deliveryFeeMinor`, `totalMinor`, `currency`
  - `orderStatus` (`pending` | `confirmed` | `preparing` | `ready` | `completed` | `cancelled`)
  - `paymentStatus` (`unpaid` | `partially_paid` | `paid` | `refunded` | `failed`) — **strictly independent from `orderStatus`**
  - `deliveryAddress` (required only when `channel === "delivery"`)
  - Indexes: `{ organizationId: 1, storeId: 1, createdAt: -1 }`, `{ organizationId: 1, storeId: 1, orderStatus: 1 }`.
- **`payments`:** `organizationId`, `storeId`, `orderId`, `method` (`cash` | `cod` | `pay_at_counter` | `card_pos` | `online`), `amountMinor`, `status` (`pending` | `captured` | `failed`), `externalRef` (optional gateway ID — **never card PAN/CVV**), `recordedBy`, `timestamps`.
- **`refunds`:** `organizationId`, `storeId`, `orderId`, `paymentId`, `amountMinor`, `reason`, `status`, `issuedBy`, `timestamps`.
- **`kitchenTickets`:** `organizationId`, `storeId`, `orderId`, `ticketNumber`, `status` (`queued` | `preparing` | `ready` | `bumped`), `items[]` (`orderItemId`, `nameSnapshot`, `qty`, `notes`, `itemStatus`), `startedAt`, `readyAt`, `bumpedAt`.

### 4.12 Inventory (Phase 5)
- `inventoryItems` / `ingredients` (`organizationId`, `storeId`, `sku`, `name`, `unit`, `currentQty`, `reorderLevel`)
- `recipes` (`organizationId`, `storeId`, `productId`, `ingredients[]`: `{ ingredientId, qtyPerUnit }`)
- `stockMovements` (append-only ledger: `organizationId`, `storeId`, `ingredientId`, `deltaQty`, `reason`: `order_sale` | `purchase` | `wastage` | `manual_adjustment`, `refId`, `actorUserId`, `createdAt`)
- `suppliers` & `purchaseOrders` (scoped to `organizationId` + `storeId`).
