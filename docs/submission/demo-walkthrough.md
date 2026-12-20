# CafeFlow — 3–5 Minute Demo Walkthrough Script

**Demo Environment:** Local (`http://localhost:5174` after `pnpm seed:demo`) or Live Vercel URL once deployed.  
**Demo Accounts (Fictional Data, No Platform Admin):**
- Owner: `demo.owner@cafeflow.demo` / `DemoCafe2026!`
- Waiter: `demo.waiter@cafeflow.demo` / `DemoCafe2026!`

---

## Recording & Live Demo Script (4 Minutes)

1. **0:00–0:35 — Login & Multi-Tenant Workspace (`01-login.png`, `02-workspaces.png`):**
   - Sign in as `demo.owner@cafeflow.demo`.
   - Show the Organization & Branch switcher (`CafeFlow Demo Organization → The Coffee House — Demo`), explaining how tenant context is resolved server-side from active memberships.
2. **0:35–1:15 — Store Profile, Menu & Opaque QR Tables (`04-menu-management.png`, `05-tables-qr.png`):**
   - Open **Menu** to show categories and products with variants/add-ons.
   - Open **Tables & QR** to display generated PNG QR codes using opaque rotatable tokens (`/s/the-coffee-house-demo?qr=qr_...`) that never expose internal MongoDB ObjectIds.
3. **1:15–2:00 — Public Customer QR Ordering (`06-public-storefront-qr.png`):**
   - Open a table's QR link in a clean tab.
   - Highlight the mobile-first storefront with Table `T-01` locked in, add items to cart, and submit an order (server recalculates integer minor-unit totals and snapshots item prices).
4. **2:00–2:45 — Live Kitchen Display (KDS), POS & Waiter Floor (`07-kitchen-display-kds.png`, `08-pos-register.png`, `12-waiter-floor.png`):**
   - Open **Kitchen Display (KDS)** and advance the incoming ticket `queued → preparing → ready`.
   - Open **POS Register**, ring up a counter item, and capture a cash/sandbox payment.
   - Open **Waiter Floor** (`/floor`) to show live table occupancy and active dine-in orders.
5. **2:45–3:30 — Inventory, Purchase Orders & Sales Analytics (`09-inventory.png`, `10-sales-reports.png`):**
   - Open **Inventory** to show low-stock alert on Oat Milk, append-only stock movement ledger, and atomic PO receiving.
   - Open **Analytics** to show store revenue, channel breakdown, top products, and organization consolidated summary.
6. **3:30–4:00 — Role-Based Access Control & Tenant Isolation (`11-team-permissions.png`):**
   - Sign out and sign in as `demo.waiter@cafeflow.demo`.
   - Show that the sidebar automatically hides `Team`, `Subscription`, `Store Profile`, `Inventory`, and `Analytics` while backend `requirePermission()` and `resolveTenantContext()` enforce strict `403` isolation across roles and tenants.
