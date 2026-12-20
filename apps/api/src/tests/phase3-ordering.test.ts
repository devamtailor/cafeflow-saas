import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import mongoose from "mongoose";
import { createApp } from "../app.js";
import { connectDatabase, disconnectDatabase } from "../database/connection.js";

const TEST_URI = "mongodb://127.0.0.1:27017/cafeflow_new_test_phase3";

describe("Phase 3 — Opaque QR, Public Storefront, Server Pricing, Snapshots, Idempotency & Privacy", () => {
  const app = createApp();
  let token = "";
  let orgId = "";
  let storeId = "";
  let productId = "";
  let tableId = "";
  let qrToken = "";

  beforeAll(async () => {
    await connectDatabase(TEST_URI);
    await mongoose.connection.db!.dropDatabase();

    await request(app).post("/api/v1/auth/register").send({
      fullName: "Cafe Owner",
      email: "owner@p3.test",
      password: "Password123!",
    });
    token = (
      await request(app).post("/api/v1/auth/login").send({
        email: "owner@p3.test",
        password: "Password123!",
      })
    ).body.data.accessToken;

    const org = await request(app)
      .post("/api/v1/orgs")
      .set("Authorization", `Bearer ${token}`)
      .send({
        name: "Roast Lab",
        slug: "roast-lab",
        initialStore: { name: "Pune Cafe", code: "PNQ-1", slug: "roast-lab-pune" },
      });
    orgId = org.body.data.organization._id;
    storeId = org.body.data.initialStore._id;

    const cat = await request(app)
      .post(`/api/v1/orgs/${orgId}/stores/${storeId}/categories`)
      .set("Authorization", `Bearer ${token}`)
      .send({ name: "Coffee", slug: "coffee" });

    const prod = await request(app)
      .post(`/api/v1/orgs/${orgId}/stores/${storeId}/products`)
      .set("Authorization", `Bearer ${token}`)
      .send({
        categoryId: cat.body.data.category._id,
        name: "Pour Over",
        basePriceMinor: 20000, // ₹200.00
      });
    productId = prod.body.data.product._id;

    await request(app)
      .post(`/api/v1/orgs/${orgId}/stores/${storeId}/taxes`)
      .set("Authorization", `Bearer ${token}`)
      .send({ name: "GST 5%", rateBps: 500 });

    const tbl = await request(app)
      .post(`/api/v1/orgs/${orgId}/stores/${storeId}/tables`)
      .set("Authorization", `Bearer ${token}`)
      .send({ tableCode: "T-01", label: "Window", capacity: 2 });
    tableId = tbl.body.data.table._id;
    qrToken = tbl.body.data.table.qrToken;
  });

  afterAll(async () => {
    await mongoose.connection.db!.dropDatabase();
    await disconnectDatabase();
  });

  it("Validates opaque QR token, rotates QR, and rejects old revoked QR token", async () => {
    expect(qrToken.startsWith("qr_")).toBe(true);
    const valid = await request(app).get(`/api/v1/public/stores/roast-lab-pune/qr/${qrToken}`);
    expect(valid.status).toBe(200);
    expect(valid.body.data.table.tableCode).toBe("T-01");

    const rotated = await request(app)
      .post(`/api/v1/orgs/${orgId}/stores/${storeId}/tables/${tableId}/qr/rotate`)
      .set("Authorization", `Bearer ${token}`);
    expect(rotated.status).toBe(200);
    const oldQr = qrToken;
    qrToken = rotated.body.data.qrToken;
    expect(qrToken).not.toBe(oldQr);

    const oldCheck = await request(app).get(`/api/v1/public/stores/roast-lab-pune/qr/${oldQr}`);
    expect(oldCheck.status).toBe(404);
  });

  it("Places dine-in order with server-authoritative pricing, idempotency, immutable snapshots & guest privacy", async () => {
    const idempKey = "idem-order-001";
    const orderRes = await request(app)
      .post("/api/v1/public/stores/roast-lab-pune/orders")
      .set("Idempotency-Key", idempKey)
      .send({
        channel: "dine_in",
        qrToken,
        customerName: "Priya",
        items: [{ productId, quantity: 2 }],
      });
    expect(orderRes.status).toBe(201);
    const order = orderRes.body.data.order;
    const guestToken = orderRes.body.data.guestAccessToken;
    // 2 * 20000 = 40000 subtotal + 5% GST (2000) = 42000
    expect(order.subtotalMinor).toBe(40000);
    expect(order.taxMinor).toBe(2000);
    expect(order.totalMinor).toBe(42000);
    expect(order.tableCodeSnapshot).toBe("T-01");

    // Duplicate submission with same Idempotency-Key returns same order (200 replay)
    const replay = await request(app)
      .post("/api/v1/public/stores/roast-lab-pune/orders")
      .set("Idempotency-Key", idempKey)
      .send({
        channel: "dine_in",
        qrToken,
        customerName: "Priya",
        items: [{ productId, quantity: 2 }],
      });
    expect(replay.status).toBe(200);
    expect(replay.body.data.idempotentReplay).toBe(true);
    expect(replay.body.data.order._id).toBe(order._id);

    // Edit product price & name -> historical order snapshot MUST remain unchanged!
    await request(app)
      .patch(`/api/v1/orgs/${orgId}/stores/${storeId}/products/${productId}`)
      .set("Authorization", `Bearer ${token}`)
      .send({ name: "Renamed Coffee", basePriceMinor: 99900 });

    // Unauthorized guest cannot read order (403)
    const unauthTrack = await request(app).get(`/api/v1/public/orders/${order.orderNumber}`);
    expect(unauthTrack.status).toBe(403);

    // Authorized guest with X-Guest-Order-Token reads immutable snapshot
    const authTrack = await request(app)
      .get(`/api/v1/public/orders/${order.orderNumber}`)
      .set("X-Guest-Order-Token", guestToken);
    expect(authTrack.status).toBe(200);
    expect(authTrack.body.data.order.items[0].nameSnapshot).toBe("Pour Over");
    expect(authTrack.body.data.order.items[0].unitPriceMinor).toBe(20000);
  });
});
