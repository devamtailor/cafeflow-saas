# Task 02 — Focused Multi-Tenant Authorization & Data Isolation Security Review

Perform a focused security review of CafeFlow-New's multi-tenant authorization and data isolation:
1. Whether a user in Organization A can access Organization B resources by manipulating `organizationId` or `storeId`.
2. Whether product, order, inventory and report queries consistently use server-derived tenant scope.
3. Whether resource IDs from another tenant can be used in update, delete or read operations.
4. Whether role permissions are enforced server-side rather than relying on frontend navigation visibility.
5. Whether error responses leak information about resources belonging to other tenants.

Implement the smallest secure correction for every confirmed gap and add regression tests demonstrating cross-tenant access is rejected.
