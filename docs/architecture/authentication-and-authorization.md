# CafeFlow — Authentication & Authorization Architecture

---

## 1. Authentication Lifecycle & Token Architecture

CafeFlow uses **short-lived stateless JWT Access Tokens** paired with **database-backed rotating Refresh Token Sessions**.

| Artifact | Lifetime | Storage | Purpose |
|---|---|---|---|
| **Access Token (JWT)** | 15 minutes (`JWT_ACCESS_TTL`) | In-memory JS state (NOT `localStorage`) | Authenticates API calls via `Authorization: Bearer <token>` |
| **Refresh Token** | 30 days (`REFRESH_TOKEN_TTL_DAYS`) | `HttpOnly; Secure; SameSite=Strict; Path=/api/v1/auth` cookie | Rotates access token via `POST /api/v1/auth/refresh` |
| **Session Record (`sessions`)** | Matches refresh token | MongoDB (stores **SHA-256 hash** of refresh token, never raw token) | Enables instant revocation, device listing, and reuse detection |

### Refresh Token Rotation & Reuse Detection
1. On login, server creates a `Session` with `tokenFamilyId`, `refreshTokenHash`, `userAgent`, `ipAddress`, and `expiresAt`.
2. When `POST /api/v1/auth/refresh` is called:
   - Server hashes the cookie token and looks up the active `Session`.
   - **If token was already rotated/revoked (reuse detected):** Server immediately revokes the **entire `tokenFamilyId`** (invalidating both attacker and victim sessions) and writes a `SECURITY_REFRESH_REUSE` audit log.
   - **If valid:** Server rotates the refresh token, stores the new hash, sets the new `HttpOnly` cookie, and returns a fresh 15m Access Token.
3. **CSRF Protection:** Because the refresh cookie uses `SameSite=Strict` and state-changing API routes require the `Authorization: Bearer` header (never read from cookies), cross-site form/fetch CSRF attacks cannot forge authenticated mutations. On `/api/v1/auth/refresh` and `/logout`, we additionally validate the `Origin` header against `CORS_ALLOWED_ORIGINS`.

### Password Hashing, Email Verification & Password Reset
- **Password Hashing:** `argon2id` (preferred) or `bcryptjs` (cost ≥ 12) — never logged, never returned in any serializer (`select: false` on `passwordHash`).
- **Email Verification:** Signed single-use random token (32 bytes, stored as SHA-256 hash, 24h TTL). Required before creating paid organizations or accepting owner privileges.
- **Password Reset:** Single-use hashed token (30 min TTL). Submitting a new password revokes **all active sessions** for that user.
- **Account Lockout / Rate Limiting:** Per-IP + per-email sliding window rate limit on `/auth/login` (e.g., 10 attempts / 15 min) with generic `"Invalid email or password"` responses to prevent account enumeration.

---

## 2. Permission-Based RBAC Architecture

CafeFlow replaces binary `isAdmin` checks with **fine-grained `resource:action` permissions** mapped to roles. Future custom organization roles require zero schema redesign because `Role` documents already carry `organizationId: ObjectId | null`.

### Role Hierarchy & Permission Matrix

| Role Key | Scope | Core Permissions |
|---|---|---|
| `platform_admin` | Platform | `platform:*` (support impersonation audited, org suspension, plan management) |
| `org_owner` | Organization (all stores) | All org & store permissions including `org:delete`, `billing:manage`, `member:manage`, `store:create`, `report:org:read`, `audit:read` |
| `org_admin` | Organization (all stores) | `org:update`, `store:create`, `store:manage`, `member:invite`, `menu:write`, `table:manage`, `order:*`, `inventory:manage`, `report:org:read` (cannot delete org or transfer ownership) |
| `store_manager` | Assigned Store(s) | `store:profile:write`, `store:settings:write`, `menu:write`, `table:manage`, `order:*`, `kitchen:operate`, `pos:operate`, `payment:record`, `refund:issue`, `inventory:manage`, `report:store:read`, `staff:store:manage` |
| `cashier` | Assigned Store(s) | `menu:read`, `order:read`, `order:create`, `pos:operate`, `payment:record`, `receipt:print` |
| `kitchen_staff` | Assigned Store(s) | `order:read`, `kitchen:read`, `kitchen:operate` (`Pending → Preparing → Ready` ticket updates) |
| `waiter` | Assigned Store(s) | `menu:read`, `table:read`, `order:create`, `order:read`, `order:serve` (`Ready → Completed` for dine-in) |
| `customer` | Public + Own Orders | `storefront:read`, `order:self:create`, `order:self:read` |

### Permission Resolution Rules
1. If user is `platform_admin`: granted platform permissions (every cross-tenant support action is audit-logged).
2. On an organization-scoped route (`/orgs/:orgId/...`): resolve active `OrganizationMembership` → load permissions for `membership.roleId`.
3. On a store-scoped route (`/orgs/:orgId/stores/:storeId/...`):
   - If user's `OrganizationMembership` role is `org_owner` or `org_admin`, they inherit store permissions for all stores in that organization.
   - Otherwise, resolve active `StoreMembership(userId, orgId, storeId)` → load permissions for `storeMembership.roleId`.
4. **Backend-Only Authority:** Frontend hides unauthorized navigation items purely for UX; every mutation and private read enforces `requirePermission(...)` in Express middleware AND domain checks inside services.

---

## 3. Organization Onboarding, Invitations & Context Switching

1. **Onboarding (`POST /api/v1/orgs`):** Verified user creates an Organization + initial Store in a single MongoDB transaction, automatically creating an active `OrganizationMembership` with role `org_owner`.
2. **Invitations (`POST /api/v1/orgs/:orgId/invitations`):** Owner/Admin invites an email with a target role (and optional `storeIds`). System stores a hashed single-use token (72h TTL) and queues an invitation email.
3. **Acceptance (`POST /api/v1/invitations/accept`):** Authenticated user (whose verified email matches the invitation) accepts; transaction creates `OrganizationMembership` (+ `StoreMembership`s) and marks invitation `accepted`.
4. **Switching Organizations / Stores:** Frontend calls `GET /api/v1/me/workspaces` to list authorized orgs & stores and switches active URL/context (`/org/:orgId/store/:storeId/...`). Every API call carries explicit verified tenant IDs so multiple browser tabs on different stores never corrupt each other's state.
