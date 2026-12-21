# CafeFlow — Known Limitations & Post-Pilot Roadmap

## Current Known Limitations (Transparent Disclosure)

1. **Hosted Deployment Pending Owner Accounts:** Railway (`railway.json`), Vercel same-origin proxy (`apps/web/vercel.json`), and MongoDB Atlas instructions are committed and verified locally, but live cloud deployment has not been executed because Vercel, Railway, and MongoDB Atlas accounts are not authenticated on this machine.
2. **External Payment Gateway (Sandbox Only):** Online payments use `SandboxPaymentAdapter` with timing-safe HMAC-SHA256 webhook verification, deduplication, and atomic refund guards. Live Razorpay/Stripe credentials are intentionally not configured.
3. **External Email & Object Storage:** `ResendEmailProvider` and `S3CompatibleStorageProvider` (AWS SigV4 + magic-byte validation) are implemented and unit-tested, while local development defaults to `ConsoleEmailProvider` and `LocalStorageProvider`.
4. **Pagination & Analytics Scale:** List endpoints (`orders`, `inventory/movements`, `purchase-orders`, `customers`, `audit-logs`) currently cap at `.limit(100)` without cursor pagination, and `reports.routes.ts` computes totals in Node memory rather than MongoDB `$group` aggregation pipelines.
5. **KDS Real-Time Transport:** KDS currently polls every 5 seconds via TanStack Query (`refetchInterval: 5000`); Server-Sent Events (SSE) are planned for high-volume kitchens.
6. **Inventory Auto-Deduction:** Stock movements are currently recorded manually and via atomic Purchase Order receiving; recipe-level automatic stock deduction on order placement is deferred to the next milestone.

---

## Prioritized Post-Pilot Roadmap

1. **P0 (Staging Launch):** Connect MongoDB Atlas Replica Set, deploy API to Railway, update `apps/web/vercel.json` Railway host, deploy Web to Vercel, and run live 20-point smoke tests.
2. **P1 (Commercial Readiness):** Wire live Razorpay/Stripe payment adapter, Resend transactional email domain, and Cloudflare R2 / AWS S3 media bucket.
3. **P2 (Scale & Operations):** Add cursor pagination across all list APIs, migrate analytics to MongoDB `$group` aggregations, add SSE push for KDS, and implement recipe-based inventory auto-deduction.
