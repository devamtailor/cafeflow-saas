# Changed Files — Task 01: Product Validation

| File | Why Changed |
|---|---|
| `packages/contracts/src/index.ts` | Added shared `objectIdSchema`, `productVariantSchema`, `productAddonSchema`, `createProductSchema`, and `updateProductSchema` with cross-field variant price and duplicate-name validation. |
| `apps/api/src/modules/menu/menu.routes.ts` | Switched `POST /products` and `PATCH /products/:productId` to shared contracts, validated `productId` ObjectId, and enforced non-negative effective variant pricing across partial updates. |
| `apps/web/src/features/store/StoreWorkspacePages.tsx` | Added trimmed name, non-negative finite price, and required category validation with visible inline `role="alert"` error feedback in `StoreMenuPage`. |
| `apps/api/src/tests/phase2-menu.test.ts` | Added regression tests covering empty names, negative/float prices, invalid `categoryId`, negative variant effective prices on `POST`/`PATCH`, duplicate names, negative add-ons, empty `PATCH`, and invalid `productId`. |
