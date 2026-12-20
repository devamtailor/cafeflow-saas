# CafeFlow — Independent Multi-Tenant Restaurant & Cafe Management SaaS

**Status:** Clean-Room Architecture Baseline Complete (Pre-Implementation Review)

CafeFlow is a clean-room, multi-tenant **Restaurant & Cafe Management SaaS** engineered from the ground up as a TypeScript Modular Monolith (`React + Vite + Tailwind + TanStack Query` / `Node.js + Express + MongoDB + Mongoose + Zod`).

It supports multiple independent **Organizations**, multiple **Stores / Branches** per organization, permission-based **RBAC**, isolated **Public Customer Storefronts** (`/s/:storeSlug`), **Opaque QR Table Ordering**, **Kitchen Display System (KDS)**, **POS / Counter Register**, **Ledger-Based Inventory**, and **Consolidated Analytics**.

---

## Clean-Room Notice

This repository (`CafeFlow-New/`) is an independently designed and authored clean-room architecture. It shares **zero** source code, stylesheets, assets, schemas, or Git history with any prior prototype or upstream food-delivery template. Third-party npm dependencies introduced during implementation will be documented with their respective licenses.

---

## Monorepo Structure

```text
CafeFlow-New/
├── apps/
│   ├── web/                    # React + Vite + TypeScript + Tailwind frontend (7 isolated surfaces)
│   └── api/                    # Node + Express + TypeScript + Mongoose modular monolith (/api/v1)
├── packages/
│   └── contracts/              # Shared Zod schemas, DTOs, enums, and domain constants
├── docs/
│   ├── architecture/           # System, DB, API, Backend, Frontend, Security, Auth, Design, Roadmap, ADRs
│   ├── api/                    # OpenAPI specifications (generated in Phase 0+)
│   ├── security/               # Threat model
│   └── product/                # Product requirements & business integrity rules
├── infrastructure/             # Docker Compose (MongoDB Replica Set) & deployment configs
├── scripts/                    # Seed & local developer utility scripts
├── .env.example                # Environment variable reference (placeholders only)
├── .gitignore
├── LICENSE                     # MIT License
└── README.md
```

---

## Architecture Documentation Index

1. [System Architecture](./docs/architecture/system-architecture.md)
2. [Multi-Tenancy & Security Architecture](./docs/architecture/multi-tenancy-security.md)
3. [Authentication & Authorization](./docs/architecture/authentication-and-authorization.md)
4. [Database Design](./docs/architecture/database-design.md)
5. [API Design (`/api/v1`)](./docs/architecture/api-design.md)
6. [Backend Architecture](./docs/architecture/backend-architecture.md)
7. [Frontend Architecture](./docs/architecture/frontend-architecture.md)
8. [Original Design System](./docs/architecture/design-system.md)
9. [Security Threat Model](./docs/security/threat-model.md)
10. [Testing Strategy](./docs/architecture/testing-strategy.md)
11. [Product Requirements & Business Rules](./docs/product/product-requirements.md)
12. [Development Roadmap (Phases 0–6)](./docs/architecture/development-roadmap.md)
13. [Architecture Decisions (ADRs) & Unresolved Decisions](./docs/architecture/architecture-decisions.md)
14. [Implementation Plan](./docs/architecture/implementation-plan.md)

---

## Next Step

Implementation of **Phase 0 (Foundation)** and **Phase 1 (Auth, Organizations, Stores & Tenant Isolation Gate)** will begin only after explicit review and approval of this architecture baseline.
