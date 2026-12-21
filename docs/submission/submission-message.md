# Ready-to-Send Submission Message — Frigga Cloud Labs

> **Before sending:** Replace `[INSERT_LIVE_VERCEL_URL]` after connecting Vercel + Railway + MongoDB Atlas, and confirm you have completed 3–5 genuine Code0 examples in `docs/submission/code0-examples/`.

---

**Subject:** Software Developer Intern Assessment Submission — Devam Tailor (CafeFlow SaaS)

Hello Frigga Cloud Labs Team,

Please find my Software Developer Intern assessment submission for **CafeFlow — Multi-Tenant Cafe & Restaurant Management SaaS**, independently architected and built from the ground up using the MERN + TypeScript stack (`pnpm` monorepo).

- **Candidate:** Devam Tailor
- **Role:** Software Developer Intern
- **Project:** CafeFlow — Multi-Tenant Cafe & Restaurant Management SaaS
- **Public GitHub Repository:** https://github.com/devamtailor/cafeflow-saas
- **Live Demo URL:** `[INSERT_LIVE_VERCEL_URL]` *(deployment configs ready in `railway.json` and `apps/web/vercel.json`)*
- **README & Architecture:** https://github.com/devamtailor/cafeflow-saas#readme
- **Screenshots & Demo Walkthrough:** https://github.com/devamtailor/cafeflow-saas/tree/main/docs/submission
- **Code0 Usage Examples:** https://github.com/devamtailor/cafeflow-saas/blob/main/docs/submission/code0-usage-examples.md

### Implementation Highlights
- **Multi-Tenant Security & RBAC:** Server-derived `Organization → Store` tenant context (`resolveTenantContext`), scoped database queries (`scopeFilter`), 8-role `ROLE_PERMISSIONS` enforcement on both Express APIs and React navigation, rotating `HttpOnly` refresh cookies with reuse detection, and CSRF `Origin` validation.
- **Full Operational Workflows:** Dedicated public QR storefront (`/s/:storeSlug` with opaque rotatable QR tokens), server-side integer minor-unit pricing and immutable order snapshots, counter POS, Kitchen Display System (KDS), Waiter `/floor` management, append-only inventory ledger with Purchase Order receiving, and store/organization analytics.
- **Verification & CI:** Automated GitHub Actions CI, 31 API Vitest + Supertest tests, 4 live MongoDB Replica Set (`rs0`) ACID commit & mid-transaction rollback tests, and live Chromium Playwright E2E tests covering onboarding, ordering, POS, KDS, inventory, RBAC, and cross-tenant `403` isolation.

Thank you for reviewing my submission. I look forward to walking through the architecture and live demo in the next round.

Best regards,  
**Devam Tailor**
