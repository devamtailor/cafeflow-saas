# CafeFlow — Project Overview

## Problem Statement
Independent cafes and growing multi-branch restaurant brands often rely on disconnected tools for QR table ordering, counter POS, kitchen tickets, inventory tracking, and branch-level sales reporting. Existing single-tenant templates lack true tenant isolation, role-based staff access, atomic financial/inventory concurrency safeguards, and separation between public customer ordering and internal staff consoles.

## Solution
**CafeFlow** is an independently authored, clean-room **multi-tenant MERN + TypeScript SaaS platform** built as a modular monolith (`pnpm` workspaces). It provides:
- Isolated multi-organization and multi-branch tenancy (`Organization → Store`).
- Permission-based RBAC across 8 roles with server-side enforcement and permission-filtered UI navigation.
- Opaque rotatable QR table ordering mapped to a dedicated mobile-first public storefront (`/s/:storeSlug`).
- Real-time operational surfaces: POS Counter Register, Kitchen Display System (KDS), and Waiter Floor view.
- Server-calculated integer minor-unit pricing, immutable order snapshots, atomic refund & stock concurrency guards, and Replica Set ACID transaction verification.
