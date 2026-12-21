# Code0 Evidence — Example 01: Product Validation

**Collection Status:** **INCOMPLETE** — Genuine VS Code + Code0 screenshots have **not** yet been captured.

> **Honest Provenance Disclosure:** Inspection of `~/Library/Application Support/Code/User/globalStorage/frigga.code0/agent-sessions/` confirmed no saved Code0 transcript for Product Validation exists on disk. The uncommitted Product Validation changes currently in the working tree (`packages/contracts/src/index.ts`, `apps/api/src/modules/menu/menu.routes.ts`, `apps/web/src/features/store/StoreWorkspacePages.tsx`, `apps/api/src/tests/phase2-menu.test.ts`) were authored in Antigravity/T3 Code, **not** by Code0. Do **not** represent Antigravity changes as Code0 output without genuinely running Code0 in VS Code.

---

## Required Genuine VS Code Desktop Screenshots (All 5 Missing)

Save genuine macOS captures of the **actual Visual Studio Code desktop window** (`Cmd + Shift + 4`, then `Space`, then click the VS Code window) into this directory (`docs/submission/code0-examples/01-product-validation/`):

| Filename | Purpose | Status |
|---|---|---|
| `01-code0-prompt.png` | VS Code window showing the `frigga.code0` extension panel with the real Product Validation prompt submitted by you. | **MISSING (Manual Capture Required)** |
| `02-code0-response.png` | VS Code window showing Code0's genuine response, findings, and recommendations. | **MISSING (Manual Capture Required)** |
| `03-code-changes.png` | VS Code editor showing the modified Product Validation source code (`packages/contracts/src/index.ts` / `apps/api/src/modules/menu/menu.routes.ts` / `StoreWorkspacePages.tsx`) with file paths visible. | **MISSING (Manual Capture Required)** |
| `04-git-diff.png` | VS Code Source Control diff view showing the actual changes made during the task. | **MISSING (Manual Capture Required)** |
| `05-test-results.png` | VS Code integrated terminal showing `pnpm --filter @cafeflow/api exec vitest run src/tests/phase2-menu.test.ts` and its completed output. | **MISSING (Manual Capture Required)** |

---

## Verified Local Product Validation Test Command & Result

```bash
pnpm --filter @cafeflow/api exec vitest run src/tests/phase2-menu.test.ts
```

**Actual Result (2026-12-21 14:33 IST):**
- `Test Files: 1 passed (1)`
- `Tests: 3 passed (3)` (`1.72s`)
  - Updates StoreProfile branding, StoreSettings, Taxes, and Discounts (33ms)
  - Creates category & product with variants/addons, and blocks cross-tenant categoryId assignment (28ms)
  - Rejects invalid product create/update payloads (empty name, negative price, negative variant effective price, duplicate names, empty PATCH, invalid IDs) (97ms)
