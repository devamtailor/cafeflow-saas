# CafeFlow-New — Staging Deployment Runbook

**Status:** Deployment NOT performed (awaiting owner-provided staging infrastructure & secrets).  
**Target Environment:** Staging only (never deploy directly to production from this runbook without production review).

---

## 1. Required Staging Infrastructure

1. **MongoDB Replica Set (Mandatory):**
   - MongoDB 7+ Replica Set (e.g., MongoDB Atlas M0/M10 staging cluster or self-hosted `rs0` via `docker-compose.yml`).
   - Standalone MongoDB will **fail closed** with `503 ATOMIC_TRANSACTIONS_UNAVAILABLE` when `NODE_ENV=production`.
   - Use a dedicated staging database (e.g., `cafeflow_staging`) completely isolated from development and production.
2. **HTTPS Reverse Proxy / TLS Termination:**
   - Terminate TLS at Nginx, Caddy, AWS ALB, or Cloudflare.
   - Set `TRUST_PROXY=1` (exact number of trusted proxy hops; never `true`).
3. **Object Storage (Staging Bucket):**
   - S3 or Cloudflare R2 staging bucket (`STORAGE_DRIVER=s3`) with IAM credentials scoped exclusively to that bucket.
4. **Transactional Email (Staging):**
   - Resend staging API key + verified staging sender domain (`EMAIL_DRIVER=resend`), or Mailpit/Console (`EMAIL_DRIVER=console`) for internal-only staging.

---

## 2. Required Staging Environment Variables

Configure via your hosting provider's secret manager (NEVER commit `.env` files):

| Variable | Staging Requirement |
|---|---|
| `NODE_ENV` | `production` |
| `API_PORT` | `4000` (or platform port) |
| `APP_PUBLIC_URL` | `https://staging.cafeflow.example` (must be `https://`) |
| `CORS_ALLOWED_ORIGINS` | `https://staging.cafeflow.example` (explicit origin list, never `*`) |
| `TRUST_PROXY` | `1` (number of trusted reverse-proxy hops) |
| `MONGO_URI` | `mongodb+srv://...` (Replica Set URI) |
| `JWT_ACCESS_SECRET` | Random >= 32-byte hex secret |
| `COOKIE_SECURE` | `true` (enforced by `validateEnv()`) |
| `COOKIE_DOMAIN` | Staging cookie domain (if cross-subdomain) |
| `SANDBOX_WEBHOOK_SECRET` | Random >= 24-byte hex secret (non-default enforced) |
| `EMAIL_DRIVER` | `resend` (or `console`) |
| `RESEND_API_KEY` | Required if `EMAIL_DRIVER=resend` |
| `EMAIL_FROM` | Required if `EMAIL_DRIVER=resend` |
| `STORAGE_DRIVER` | `s3` (or `local` for single-node ephemeral staging) |
| `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_PUBLIC_BASE_URL` | Required if `STORAGE_DRIVER=s3` |
| `VITE_API_BASE_URL` | `https://api-staging.cafeflow.example/api/v1` |

---

## 3. Build, Database Initialization & Verification Procedure

```bash
# 1. Install dependencies cleanly from lockfile
pnpm install --frozen-lockfile

# 2. Build contracts, API, and Web static bundle
pnpm build

# 3. Verify database connectivity & indexes (Mongoose syncs indexes on boot)
node apps/api/dist/server.js

# 4. Run staging smoke checks
curl -fsS https://api-staging.cafeflow.example/api/v1/health/live
curl -fsS https://api-staging.cafeflow.example/api/v1/health/ready
```

Optional staging seed (ONLY on empty staging DB, NEVER production):
```bash
pnpm seed
```

---

## 4. Backup, Rollback & Recovery Procedures

### Application Rollback
1. Re-deploy the previous immutable container image / Git release tag (`2a793b9` or prior staging tag).
2. Verify `/api/v1/health/ready` returns `200`.

### Database Backup & Recovery
1. Enable automated daily snapshots + Point-in-Time Recovery (oplog) on the MongoDB Replica Set cluster before running pilot traffic.
2. Before any schema or data migration, take an on-demand `mongodump --uri="$MONGO_URI" --archive=pre-migration.gz --gzip`.
3. To restore: stop API writes, run `mongorestore --uri="$MONGO_URI" --archive=pre-migration.gz --gzip --drop`, restart API, and run `/health/ready` + smoke tests.
