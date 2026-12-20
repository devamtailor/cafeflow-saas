# CafeFlow — Original Design System Specification

**Design Principle:** *Calm Commercial Clarity.* CafeFlow should feel like a precision hospitality operating system (inspired by Linear, Stripe Dashboard, and Toast/Petpooja operational clarity) — warm, restrained, legible under bright cafe lighting and dark kitchen environments, with zero generic template gradients or decorative clutter.

---

## 1. Brand Identity & Logo Direction
- **Brand Name:** CafeFlow
- **Logo Mark:** Minimal geometric monogram combining a clean cup silhouette with a subtle continuous flow line (1.5px stroke, works cleanly at `16px` favicon through `48px` monochrome header mark).
- **Voice:** Crisp, operational, zero marketing fluff inside staff consoles; warm and concise on customer storefronts.

---

## 2. Color Palette & Semantic Tokens

### Platform & Owner/Store Admin Tokens (Light Default)
| Token | Hex | Usage |
|---|---|---|
| `--bg-canvas` | `#F8F7F4` | Warm off-white workspace canvas |
| `--bg-surface` | `#FFFFFF` | Cards, data tables, modals |
| `--bg-subtle` | `#F1EFEA` | Table headers, secondary panels, hover fills |
| `--border-default` | `#E4E0D8` | Hairline 1px structural borders |
| `--text-primary` | `#1C1917` | Deep warm charcoal headings & body |
| `--text-secondary` | `#57534E` | Metadata, helper text, column labels |
| `--brand-espresso` | `#3B2314` | Primary CTA buttons, active sidebar indicator |
| `--brand-amber` | `#B45309` | Restrained coffee-crema accent & highlights |
| `--status-success` | `#15803D` | Ready, Active, Paid |
| `--status-warning` | `#B45309` | Pending, Low Stock |
| `--status-info` | `#0369A1` | Preparing, In Progress |
| `--status-danger` | `#B91C1C` | Cancelled, Inactive, Overdue, Errors |

### Kitchen Display System (KDS) High-Contrast Dark Tokens
- Canvas `#0E0F12`, Ticket Surface `#181A20`, Borders `#2B2E38`, High-contrast ticket age timers (green `<5m`, amber `5–12m`, red `>12m`) for rapid glanceability from 2 meters away.

### Tenant Branding Guardrails (Public Storefront `/s/:storeSlug`)
- Each store configures `primaryHex`, `accentHex`, and `surfaceHex` in `StoreProfile`.
- Contrast guard automatically computes WCAG AA foreground text (`#FFFFFF` vs `#1C1917`) against tenant-chosen `primaryHex` so custom cafe colors never break legibility.

---

## 3. Typography, Spacing & Grid

- **Font Stack:**
  - UI & Headings: `Inter` / `Plus Jakarta Sans` (tabular numerals `font-variant-numeric: tabular-nums` enforced on all prices, totals, timers, and KPI tables).
  - Codes / Order Refs / Table IDs: `JetBrains Mono` (`T-01`, `CF-20261221-0042`).
- **Type Scale:** `12px` caption/badge · `13px` dense table/POS metadata · `14px` body · `16px` card title · `20px` section heading · `24–28px` page title.
- **Spacing Scale:** Strict `4px` base grid (`4, 8, 12, 16, 20, 24, 32, 48`).
- **Breakpoints:** Mobile `<640px` (storefront & waiter first), Tablet `640–1024px` (POS & floor map), Desktop `1024–1440px` (owner/store dashboards), Wide `>1440px` (KDS multi-column board).

---

## 4. Core Component System (`apps/web/src/components/`)

- **Buttons:** Primary (`espresso` solid), Secondary (1px border white surface), Ghost, Danger; min height `36px` (desktop), `44px` (touch POS / mobile storefront); explicit loading spinner + disabled state.
- **Inputs & Forms:** 1px neutral border, clear focus ring, inline Zod validation message below field, required asterisk, never placeholder-only labels.
- **Data Tables:** Sticky header, subtle row hover, right-aligned tabular currency columns, explicit pagination footer, keyboard-navigable.
- **Cards:** `12px` radius, `1px solid var(--border-default)`, restrained `0 1px 2px rgba(0,0,0,0.04)` shadow — no heavy drop shadows.
- **Modals & Drawers:** Slide-over detail drawer for Order / Product inspection (preserves list context); centered modal only for destructive confirmations and quick create forms.
- **States:** Every view implements explicit **Skeleton Loading**, **Actionable Empty State** (icon + 1-line explanation + primary CTA), and **Recoverable Error State** (retry button + `requestId`).

---

## 5. Role-Tailored Experience Matrix

| Surface | Visual Hierarchy & Key Ergonomics |
|---|---|
| **Platform Admin** | Dense tenant directory, org status controls, global health & audit search |
| **Cafe Owner** | Multi-branch switcher at top-left, consolidated branch KPI strip, store cards, team/billing |
| **Store Manager** | Left sidebar (Overview, Orders, Menu, Tables/QR, Store Profile, Inventory, Staff, Reports) |
| **Cashier / POS** | Split 65/35 screen: fast touch category/item grid on left, live order ticket & cash/UPI tender pad on right |
| **Kitchen Staff (KDS)** | Full-screen dark multi-column ticket board (`Queued → Preparing → Ready`), large 1-tap bump buttons, elapsed timers |
| **Public Storefront** | Mobile-first single/two-column menu, store header + hours + table badge, sticky bottom cart bar, zero admin chrome |
