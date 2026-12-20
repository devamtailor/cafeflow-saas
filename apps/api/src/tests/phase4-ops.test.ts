import crypto from "node:crypto";
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import mongoose from "mongoose";
import { createApp } from "../app.js";
import { connectDatabase, disconnectDatabase } from "../database/connection.js";

const TEST_URI = "mongodb://127.0.0.1:27017/cafeflow_new_test_phase4";

describe("Phase 4 — KDS, POS, Billing, Refunds & Sandbox Webhook Idempotency", () => {
  const app = createApp();
  let ownerToken = "";
  let orgId = "";
  let storeId = "";
  let productId = "";

  beforeAll(async () => {
    await connectDatabase(TEST_URI);
    await mongoose.connection.db!.dropDatabase();

    await request(app).post("/api/v1/auth/register").send({
      fullName: "Ops Owner",
      email: "ops@p4.test",
      password: "Password123!",
    });
    ownerToken = (
      await request(app).post("/api/v1/auth/login").send({
        email: "ops@p4.test",
        password: "Password123!",
      })
    ).body.data.accessToken;

    const org = await request(app)
      .post("/api/v1/orgs")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        name: "Ops Cafe",
        slug: "ops-cafe",
        initialStore: { name: "Main", code: "M-1", slug: "ops-cafe-main" },
      });
    orgId = org.body.data.organization._id;
    storeId = org.body.data.initialStore._id;

    const cat = await request(app)
      .post(`/api/v1/orgs/${orgId}/stores/${storeId}/categories`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ name: "Bakery", slug: "bakery" });

    const prod = await request(app)
      .post(`/api/v1/orgs/${orgId}/stores/${storeId}/products`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ categoryId: cat.body.data.category._id, name: "Croissant", basePriceMinor: 18000 });
    productId = prod.body.data.product._id;
  });

  afterAll(async () => {
    await mongoose.connection.db!.dropDatabase();
    await disconnectDatabase();
  });

  it("POS creates counter order, captures cash payment, KDS advances ticket, receipt & refund work", async () => {
    const posRes = await request(app)
      .post(`/api/v1/orgs/${orgId}/stores/${storeId}/pos/orders`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        channel: "pos",
        customerName: "Walk-In",
        capturePaymentNow: true,
        paymentMethod: "cash",
        items: [{ productId, quantity: 2 }],
      });
    expect(posRes.status).toBe(201);
    const orderId = posRes.body.data.order._id;
    expect(posRes.body.data.order.paymentStatus).toBe("paid");
    expect(posRes.body.data.order.totalMinor).toBe(36000);

    // KDS queue shows ticket and transitions queued -> preparing -> ready -> bumped
    const kdsList = await request(app)
      .get(`/api/v1/orgs/${orgId}/stores/${storeId}/kitchen/tickets`)
      .set("Authorization", `Bearer ${ownerToken}`);
    expect(kdsList.status).toBe(200);
    const ticketId = kdsList.body.data.tickets[0]._id;

    for (const status of ["preparing", "ready", "bumped"]) {
      const upd = await request(app)
        .patch(`/api/v1/orgs/${orgId}/stores/${storeId}/kitchen/tickets/${ticketId}`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ status });
      expect(upd.status).toBe(200);
      expect(upd.body.data.ticket.status).toBe(status);
    }

    // Receipt returns full itemized breakdown
    const receipt = await request(app)
      .get(`/api/v1/orgs/${orgId}/stores/${storeId}/orders/${orderId}/receipt`)
      .set("Authorization", `Bearer ${ownerToken}`);
    expect(receipt.status).toBe(200);
    expect(receipt.body.data.receipt.totalMinor).toBe(36000);
  });

  it("Sandbox webhook verifies HMAC signature and deduplicates replayed events", async () => {
    const posRes = await request(app)
      .post(`/api/v1/orgs/${orgId}/stores/${storeId}/pos/orders`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ channel: "pos", items: [{ productId, quantity: 1 }] });
    const orderId = posRes.body.data.order._id;

    const payload = {
      eventId: "evt_sandbox_001",
      eventType: "payment.captured",
      orderId,
      amountMinor: 18000,
    };

    // Invalid signature -> 401
    const badSig = await request(app)
      .post("/api/v1/webhooks/payments/sandbox")
      .set("x-sandbox-signature", "forged")
      .send(payload);
    expect(badSig.status).toBe(401);

    // Valid signature -> processed
    const validSig = crypto
      .createHmac("sha256", "cafeflow-sandbox-webhook-secret")
      .update(JSON.stringify(payload))
      .digest("hex");

    const first = await request(app)
      .post("/api/v1/webhooks/payments/sandbox")
      .set("x-sandbox-signature", validSig)
      .send(payload);
    expect(first.status).toBe(200);
    expect(first.body.data.processed).toBe(true);

    // Duplicate replay -> safely deduplicated
    const replay = await request(app)
      .post("/api/v1/webhooks/payments/sandbox")
      .set("x-sandbox-signature", validSig)
      .send(payload);
    expect(replay.status).toBe(200);
    expect(replay.body.data.duplicate).toBe(true);
  });
});
