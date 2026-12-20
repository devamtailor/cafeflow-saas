# CafeFlow — Frontend Architecture (`apps/web`)

---

## 1. Seven Strictly Separated Product Surfaces

Unlike consumer delivery apps that mix admin panels into a single storefront shell, CafeFlow isolates **seven distinct application surfaces** with dedicated layouts, route prefixes, and navigation models:

| # | Surface | Route Prefix | Layout | Audience |
|---|---|---|---|---|
| 1 | **Platform Administration** | `/platform/*` | `PlatformLayout` | Platform Admins |
| 2 | **Organization Owner Dashboard** | `/org/:orgId/*` | `OrgLayout` | Org Owners & Org Admins |
| 3 | **Store Management Dashboard** | `/org/:orgId/store/:storeId/*` | `StoreLayout` | Store Managers, Org Owners/Admins |
| 4 | **POS / Counter Register** | `/org/:orgId/store/:storeId/pos` | `PosLayout` (full-screen touch-optimized) | Cashiers & Managers |
| 5 | **Kitchen Display System (KDS)** | `/org/:orgId/store/:storeId/kds` | `KdsLayout` (high-contrast dark kitchen board) | Kitchen Staff |
| 6 | **Waiter / Floor View** | `/org/:orgId/store/:storeId/floor` | `WaiterLayout` (mobile/tablet floor map) | Waiters |
| 7 | **Public Customer Storefront** | `/s/:storeSlug` | `StorefrontLayout` (zero admin chrome) | Cafe Guests & Customers |

---

## 2. Feature-Based Modular Structure

```text
apps/web/src/
├── app/
│   ├── router.tsx              # Lazy-loaded route tree per surface
│   ├── providers.tsx           # QueryClientProvider, AuthProvider, ThemeProvider, Toaster
│   └── guards/                 # RequireAuth, RequireWorkspace, RequirePermission
├── components/                 # Independently built design-system primitives (Button, Input, Modal, Table, Badge, EmptyState)
├── layouts/                    # PlatformLayout, OrgLayout, StoreLayout, PosLayout, KdsLayout, StorefrontLayout
├── features/
│   ├── auth/                   # Login, Register, VerifyEmail, ForgotPassword, AcceptInvite
│   ├── workspaces/             # Org/Store switcher & onboarding wizard
│   ├── store-profile/          # Branding, hours, storefront preview
│   ├── menu/                   # Categories, products, variants/addons editor
│   ├── tables-qr/              # Floor tables, QR generation, download/rotate
│   ├── storefront/             # Public cafe storefront, QR validation, guest/customer cart & checkout
│   ├── orders/                 # Order queue, detail drawer, status actions
│   ├── kitchen/                # Live KDS ticket board
│   ├── pos/                    # Fast counter register & bill tender
│   ├── inventory/              # Stock ledger & low-stock alerts (Phase 5)
│   └── reports/                # Store & consolidated org analytics (Phase 5)
├── hooks/                      # useTenant, usePermission, useDebounce
├── services/                   # Typed Axios/Fetch API client with single-flight token refresh interceptor
├── stores/                     # Minimal client UI state (auth access token in memory, local cart store)
└── styles/                     # Tailwind CSS v4/v3 tokens & base layer
```

---

## 3. State Management & API Client Strategy

- **Server State (TanStack Query):** All API data (workspaces, menu, tables, orders, KDS tickets, reports) is managed via TanStack Query with **tenant-scoped query keys** (`['store', orgId, storeId, 'orders', filters]`). Switching org or store automatically isolates caches — zero cross-tenant UI state bleed!
- **Client State:**
  - **Access Token:** Held strictly in memory (`AuthContext` / closure), never persisted to `localStorage`. On page reload, a silent `POST /api/v1/auth/refresh` restores the session using the `HttpOnly` cookie.
  - **Single-Flight Refresh Interceptor:** Concurrent `401` responses share a single in-flight refresh promise so multiple parallel requests never trigger false refresh-token reuse detection.
  - **Forms:** React Hook Form + `@hookform/resolvers/zod` consuming shared schemas from `packages/contracts`.
- **Permission-Based Navigation:** Sidebar items declare required `permission` keys (`usePermission('table:manage')`). Hiding UI links improves UX, while the backend remains the sole security authority.
