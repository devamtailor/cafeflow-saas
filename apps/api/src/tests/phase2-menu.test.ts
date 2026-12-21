import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import mongoose from "mongoose";
import { createApp } from "../app.js";
import { connectDatabase, disconnectDatabase } from "../database/connection.js";

const TEST_URI = "mongodb://127.0.0.1:27017/cafeflow_new_test_phase2";

describe("Phase 2 — Store Profiles, Branding, Menu, Taxes, Discounts & Cross-Tenant Guards", () => {
  const app = createApp();
  let tokenA = "";
  let tokenB = "";
  let orgA = "";
  let storeA = "";
  let orgB = "";
  let storeB = "";
  let catBId = "";

  beforeAll(async () => {
    await connectDatabase(TEST_URI);
    await mongoose.connection.db!.dropDatabase();

    await request(app).post("/api/v1/auth/register").send({ fullName: "Owner A", email: "a@p2.test", password: "Password123!" });
    tokenA = (await request(app).post("/api/v1/auth/login").send({ email: "a@p2.test", password: "Password123!" })).body.data.accessToken;
    const resA = await request(app)
      .post("/api/v1/orgs")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ name: "Org A", slug: "org-a-p2", initialStore: { name: "Store A", code: "SA-1", slug: "store-a-p2" } });
    orgA = resA.body.data.organization._id;
    storeA = resA.body.data.initialStore._id;

    await request(app).post("/api/v1/auth/register").send({ fullName: "Owner B", email: "b@p2.test", password: "Password123!" });
    tokenB = (await request(app).post("/api/v1/auth/login").send({ email: "b@p2.test", password: "Password123!" })).body.data.accessToken;
    const resB = await request(app)
      .post("/api/v1/orgs")
      .set("Authorization", `Bearer ${tokenB}`)
      .send({ name: "Org B", slug: "org-b-p2", initialStore: { name: "Store B", code: "SB-1", slug: "store-b-p2" } });
    orgB = resB.body.data.organization._id;
    storeB = resB.body.data.initialStore._id;

    const cB = await request(app)
      .post(`/api/v1/orgs/${orgB}/stores/${storeB}/categories`)
      .set("Authorization", `Bearer ${tokenB}`)
      .send({ name: "Tea", slug: "tea" });
    catBId = cB.body.data.category._id;
  });

  afterAll(async () => {
    await mongoose.connection.db!.dropDatabase();
    await disconnectDatabase();
  });

  it("Updates StoreProfile branding, StoreSettings, Taxes, and Discounts", async () => {
    const prof = await request(app)
      .put(`/api/v1/orgs/${orgA}/stores/${storeA}/profile`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ displayName: "Roastery Flagship", branding: { primaryHex: "#2C1810" } });
    expect(prof.status).toBe(200);
    expect(prof.body.data.profile.displayName).toBe("Roastery Flagship");

    const tax = await request(app)
      .post(`/api/v1/orgs/${orgA}/stores/${storeA}/taxes`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ name: "GST 5%", rateBps: 500 });
    expect(tax.status).toBe(201);

    const disc = await request(app)
      .post(`/api/v1/orgs/${orgA}/stores/${storeA}/discounts`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ code: "WELCOME10", type: "percent_bps", value: 1000, minOrderMinor: 20000 });
    expect(disc.status).toBe(201);
  });

  it("Creates category & product with variants/addons, and blocks cross-tenant categoryId assignment", async () => {
    // Attempt to create product in Store A using Org B's categoryId -> 404!
    const crossCat = await request(app)
      .post(`/api/v1/orgs/${orgA}/stores/${storeA}/products`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ categoryId: catBId, name: "Cross Tenant Hack", basePriceMinor: 15000 });
    expect(crossCat.status).toBe(404);

    const catA = await request(app)
      .post(`/api/v1/orgs/${orgA}/stores/${storeA}/categories`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ name: "Espresso", slug: "espresso" });
    expect(catA.status).toBe(201);

    const prod = await request(app)
      .post(`/api/v1/orgs/${orgA}/stores/${storeA}/products`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        categoryId: catA.body.data.category._id,
        name: "Oat Flat White",
        basePriceMinor: 24000,
        variants: [{ name: "Large", priceDeltaMinor: 4000 }],
        addons: [{ name: "Extra Shot", priceMinor: 5000 }],
      });
    expect(prod.status).toBe(201);
    expect(prod.body.data.product.variants).toHaveLength(1);
    expect(prod.body.data.product.addons).toHaveLength(1);
  });

  it("Rejects invalid product create/update payloads (empty name, negative price, negative variant effective price, duplicate names, empty PATCH, invalid IDs)", async () => {
    const catsRes = await request(app)
      .get(`/api/v1/orgs/${orgA}/stores/${storeA}/categories`)
      .set("Authorization", `Bearer ${tokenA}`);
    const catAId = catsRes.body.data.categories[0]._id;

    // 1. Whitespace-only name -> 400
    const emptyName = await request(app)
      .post(`/api/v1/orgs/${orgA}/stores/${storeA}/products`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ categoryId: catAId, name: "   ", basePriceMinor: 10000 });
    expect(emptyName.status).toBe(400);

    // 2. Negative & float basePriceMinor -> 400
    const negPrice = await request(app)
      .post(`/api/v1/orgs/${orgA}/stores/${storeA}/products`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ categoryId: catAId, name: "Negative Latte", basePriceMinor: -500 });
    expect(negPrice.status).toBe(400);

    const floatPrice = await request(app)
      .post(`/api/v1/orgs/${orgA}/stores/${storeA}/products`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ categoryId: catAId, name: "Float Latte", basePriceMinor: 199.5 });
    expect(floatPrice.status).toBe(400);

    // 3. Missing or malformed categoryId -> 400
    const badCat = await request(app)
      .post(`/api/v1/orgs/${orgA}/stores/${storeA}/products`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ categoryId: "not-an-objectid", name: "Bad Cat", basePriceMinor: 10000 });
    expect(badCat.status).toBe(400);

    // 4. Variant driving effective price negative -> 400
    const negVariant = await request(app)
      .post(`/api/v1/orgs/${orgA}/stores/${storeA}/products`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        categoryId: catAId,
        name: "Discounted Espresso",
        basePriceMinor: 10000,
        variants: [{ name: "Half Cup", priceDeltaMinor: -15000 }],
      });
    expect(negVariant.status).toBe(400);

    // 5. Duplicate variant & add-on names (case-insensitive) -> 400
    const dupVariant = await request(app)
      .post(`/api/v1/orgs/${orgA}/stores/${storeA}/products`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        categoryId: catAId,
        name: "Mocha",
        basePriceMinor: 20000,
        variants: [
          { name: "Large", priceDeltaMinor: 3000 },
          { name: "large", priceDeltaMinor: 4000 },
        ],
      });
    expect(dupVariant.status).toBe(400);

    const negAddon = await request(app)
      .post(`/api/v1/orgs/${orgA}/stores/${storeA}/products`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        categoryId: catAId,
        name: "Mocha",
        basePriceMinor: 20000,
        addons: [{ name: "Syrup", priceMinor: -100 }],
      });
    expect(negAddon.status).toBe(400);

    // 6. Create valid product, then test PATCH validations
    const created = await request(app)
      .post(`/api/v1/orgs/${orgA}/stores/${storeA}/products`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        categoryId: catAId,
        name: "Cortado",
        basePriceMinor: 15000,
        variants: [{ name: "Small", priceDeltaMinor: -5000 }],
      });
    expect(created.status).toBe(201);
    const productId = created.body.data.product._id;

    // Empty PATCH body -> 400
    const emptyPatch = await request(app)
      .patch(`/api/v1/orgs/${orgA}/stores/${storeA}/products/${productId}`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({});
    expect(emptyPatch.status).toBe(400);

    // Invalid productId param -> 400
    const badProdId = await request(app)
      .patch(`/api/v1/orgs/${orgA}/stores/${storeA}/products/invalid-id`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ name: "Updated" });
    expect(badProdId.status).toBe(400);

    // Lowering basePriceMinor below existing negative variant delta -> 400
    const patchNegEffective = await request(app)
      .patch(`/api/v1/orgs/${orgA}/stores/${storeA}/products/${productId}`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ basePriceMinor: 3000 });
    expect(patchNegEffective.status).toBe(400);

    // Valid PATCH -> 200
    const validPatch = await request(app)
      .patch(`/api/v1/orgs/${orgA}/stores/${storeA}/products/${productId}`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ basePriceMinor: 18000, name: "Hazelnut Cortado" });
    expect(validPatch.status).toBe(200);
    expect(validPatch.body.data.product.name).toBe("Hazelnut Cortado");
    expect(validPatch.body.data.product.basePriceMinor).toBe(18000);
  });
});
