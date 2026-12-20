import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import mongoose from "mongoose";
import { createApp } from "../app.js";
import { connectDatabase, disconnectDatabase } from "../database/connection.js";

const TEST_URI = "mongodb://127.0.0.1:27017/cafeflow_new_test_phase5";

describe("Phase 5 — Inventory Ledger, Suppliers, PO Receipt & Multi-Branch Analytics", () => {
  const app = createApp();
  let token = "";
  let orgId = "";
  let store1Id = "";
  let store2Id = "";

  beforeAll(async () => {
    await connectDatabase(TEST_URI);
    await mongoose.connection.db!.dropDatabase();

    await request(app).post("/api/v1/auth/register").send({
      fullName: "Chain Owner",
      email: "chain@p5.test",
      password: "Password123!",
    });
    token = (
      await request(app).post("/api/v1/auth/login").send({
        email: "chain@p5.test",
        password: "Password123!",
      })
    ).body.data.accessToken;

    const org = await request(app)
      .post("/api/v1/orgs")
      .set("Authorization", `Bearer ${token}`)
      .send({
        name: "Chain Cafe",
        slug: "chain-cafe",
        initialStore: { name: "Pune", code: "PNQ", slug: "chain-pune" },
      });
    orgId = org.body.data.organization._id;
    store1Id = org.body.data.initialStore._id;

    const s2 = await request(app)
      .post(`/api/v1/orgs/${orgId}/stores`)
      .set("Authorization", `Bearer ${token}`)
      .send({ name: "Mumbai", code: "BOM", slug: "chain-mumbai" });
    store2Id = s2.body.data.store._id;
  });

  afterAll(async () => {
    await mongoose.connection.db!.dropDatabase();
    await disconnectDatabase();
  });

  it("Tracks traceable stock movements, prevents negative balance, and receives supplier PO", async () => {
    const itemRes = await request(app)
      .post(`/api/v1/orgs/${orgId}/stores/${store1Id}/inventory/items`)
      .set("Authorization", `Bearer ${token}`)
      .send({ sku: "BEANS-ETH", name: "Ethiopian Beans", unit: "kg", initialQty: 5, reorderLevel: 4 });
    expect(itemRes.status).toBe(201);
    const itemId = itemRes.body.data.item._id;

    // Consume 2kg -> balance 3kg (triggers lowStockCount = 1)
    const mov = await request(app)
      .post(`/api/v1/orgs/${orgId}/stores/${store1Id}/inventory/movements`)
      .set("Authorization", `Bearer ${token}`)
      .send({ inventoryItemId: itemId, deltaQty: -2, reason: "order_sale", note: "Morning service" });
    expect(mov.status).toBe(201);
    expect(mov.body.data.item.currentQty).toBe(3);

    // Negative balance blocked
    const overConsume = await request(app)
      .post(`/api/v1/orgs/${orgId}/stores/${store1Id}/inventory/movements`)
      .set("Authorization", `Bearer ${token}`)
      .send({ inventoryItemId: itemId, deltaQty: -10, reason: "wastage" });
    expect(overConsume.status).toBe(400);

    // Supplier + Purchase Order + Receive (+10kg -> 13kg)
    const sup = await request(app)
      .post(`/api/v1/orgs/${orgId}/stores/${store1Id}/suppliers`)
      .set("Authorization", `Bearer ${token}`)
      .send({ name: "Chikmagalur Roasters", phone: "9876543210" });
    const po = await request(app)
      .post(`/api/v1/orgs/${orgId}/stores/${store1Id}/purchase-orders`)
      .set("Authorization", `Bearer ${token}`)
      .send({
        supplierId: sup.body.data.supplier._id,
        items: [{ inventoryItemId: itemId, quantity: 10, unitCostMinor: 90000 }],
      });
    expect(po.status).toBe(201);

    const rec = await request(app)
      .patch(`/api/v1/orgs/${orgId}/stores/${store1Id}/purchase-orders/${po.body.data.purchaseOrder._id}/receive`)
      .set("Authorization", `Bearer ${token}`);
    expect(rec.status).toBe(200);

    const list = await request(app)
      .get(`/api/v1/orgs/${orgId}/stores/${store1Id}/inventory/items`)
      .set("Authorization", `Bearer ${token}`);
    expect(list.body.data.items[0].currentQty).toBe(13);
    expect(list.body.data.lowStockCount).toBe(0);
  });

  it("Computes accurate store-level & consolidated multi-branch organization analytics", async () => {
    const cat1 = await request(app)
      .post(`/api/v1/orgs/${orgId}/stores/${store1Id}/categories`)
      .set("Authorization", `Bearer ${token}`)
      .send({ name: "Drinks", slug: "drinks" });
    const prod1 = await request(app)
      .post(`/api/v1/orgs/${orgId}/stores/${store1Id}/products`)
      .set("Authorization", `Bearer ${token}`)
      .send({ categoryId: cat1.body.data.category._id, name: "Latte", basePriceMinor: 25000 });

    await request(app)
      .post(`/api/v1/orgs/${orgId}/stores/${store1Id}/pos/orders`)
      .set("Authorization", `Bearer ${token}`)
      .send({
        channel: "pos",
        capturePaymentNow: true,
        paymentMethod: "cash",
        items: [{ productId: prod1.body.data.product._id, quantity: 2 }],
      });

    const storeRep = await request(app)
      .get(`/api/v1/orgs/${orgId}/stores/${store1Id}/reports/sales`)
      .set("Authorization", `Bearer ${token}`);
    expect(storeRep.status).toBe(200);
    expect(storeRep.body.data.report.totalRevenueMinor).toBe(50000);
    expect(storeRep.body.data.report.orderCount).toBe(1);

    const orgRep = await request(app)
      .get(`/api/v1/orgs/${orgId}/reports/consolidated`)
      .set("Authorization", `Bearer ${token}`);
    expect(orgRep.status).toBe(200);
    expect(orgRep.body.data.consolidated.storeCount).toBe(2);
    expect(orgRep.body.data.consolidated.totalRevenueMinor).toBe(50000);
  });
});
