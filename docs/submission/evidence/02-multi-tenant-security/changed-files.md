# Changed Files — Task 02: Multi-Tenant Authorization & Data Isolation Security Review

| File | Why Changed |
|---|---|
| `apps/api/src/middleware/resolveTenantContext.ts` | Verified active `OrganizationMembership` and `StoreMembership` *before* querying org/store existence or suspension status for non-platform-admins, eliminating tenant existence & suspension oracles. |
| `apps/api/src/modules/inventory/inventory.routes.ts` | Validated every `items[].inventoryItemId` in `POST /purchase-orders` belongs to `scopeFilter(req.tenant!)`, preventing cross-tenant SKU/name disclosure via `.populate()`. |
| `apps/api/src/modules/organizations/organization.service.ts` | Blocked `org_owner` role/status modification, blocked self-modification in `updateMemberStatusOrRole`, and blocked assigning `org_owner` or `platform_admin`. |
| `apps/api/src/tests/audit-readiness.test.ts` | Added 3 targeted regression tests proving non-member oracle elimination, cross-tenant PO item injection rejection (`404`), and `org_owner` demotion / self-modification rejection (`403`). |
