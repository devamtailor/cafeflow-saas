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

  it("Task 3 Audit: Rejects payment on cancelled order, handles partial vs full refund status, concurrent webhook replay & concurrent idempotency", async () => {
    // 1. Create POS order and cancel it -> recording payment must fail with 400
    const cancelOrd = await request(app)
      .post(`/api/v1/orgs/${orgId}/stores/${storeId}/pos/orders`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ channel: "pos", items: [{ productId, quantity: 1 }] });
    const cancelledId = cancelOrd.body.data.order._id;

    const cancelled = await request(app)
      .patch(`/api/v1/orgs/${orgId}/stores/${storeId}/orders/${cancelledId}/status`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ status: "cancelled" });
    expect(cancelled.status).toBe(200);

    const payCancelled = await request(app)
      .post(`/api/v1/orgs/${orgId}/stores/${storeId}/orders/${cancelledId}/payments`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ method: "cash", amountMinor: 18000 });
    expect(payCancelled.status).toBe(400);

    // Invalid orderId on status transition -> clean 400
    const badOrderId = await request(app)
      .patch(`/api/v1/orgs/${orgId}/stores/${storeId}/orders/not-an-id/status`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ status: "preparing" });
    expect(badOrderId.status).toBe(400);

    // 2. Partial refund sets partially_paid; remaining full refund sets refunded
    const payOrd = await request(app)
      .post(`/api/v1/orgs/${orgId}/stores/${storeId}/pos/orders`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ channel: "pos", items: [{ productId, quantity: 1 }] });
    const payOrdId = payOrd.body.data.order._id;
    const totalMinor = payOrd.body.data.order.totalMinor;

    const cap = await request(app)
      .post(`/api/v1/orgs/${orgId}/stores/${storeId}/orders/${payOrdId}/payments`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ method: "cash", amountMinor: totalMinor });
    expect(cap.status).toBe(201);
    const paymentId = cap.body.data.payment._id;

    const partialRef = await request(app)
      .post(`/api/v1/orgs/${orgId}/stores/${storeId}/orders/${payOrdId}/refunds`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ paymentId, amountMinor: 5000, reason: "Partial item adjustment" });
    expect(partialRef.status).toBe(201);
    expect(partialRef.body.data.orderPaymentStatus).toBe("partially_paid");

    const restRef = await request(app)
      .post(`/api/v1/orgs/${orgId}/stores/${storeId}/orders/${payOrdId}/refunds`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ paymentId, amountMinor: totalMinor - 5000, reason: "Remaining refund" });
    expect(restRef.status).toBe(201);
    expect(restRef.body.data.orderPaymentStatus).toBe("refunded");

    // 3. Concurrent identical webhook delivery deduplicates cleanly (no 500)
    const whOrd = await request(app)
      .post(`/api/v1/orgs/${orgId}/stores/${storeId}/pos/orders`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ channel: "pos", items: [{ productId, quantity: 1 }] });
    const whPayload = {
      eventId: "evt_concurrent_replay_001",
      eventType: "payment.captured",
      orderId: whOrd.body.data.order._id,
      amountMinor: whOrd.body.data.order.totalMinor,
    };
    const whSig = crypto
      .createHmac("sha256", "cafeflow-sandbox-webhook-secret")
      .update(JSON.stringify(whPayload))
      .digest("hex");

    const [wh1, wh2] = await Promise.all([
      request(app).post("/api/v1/webhooks/payments/sandbox").set("x-sandbox-signature", whSig).send(whPayload),
      request(app).post("/api/v1/webhooks/payments/sandbox").set("x-sandbox-signature", whSig).send(whPayload),
    ]);
    expect(wh1.status).toBe(200);
    expect(wh2.status).toBe(200);
    expect([wh1.body.data.duplicate, wh2.body.data.duplicate].filter(Boolean)).toHaveLength(1);

    // 4. Concurrent idempotency-key order creation returns the exact same order
    const idemKey = `idem_concurrent_${Date.now()}`;
    const [o1, o2] = await Promise.all([
      request(app)
        .post(`/api/v1/orgs/${orgId}/stores/${storeId}/pos/orders`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .set("Idempotency-Key", idemKey)
        .send({ channel: "pos", items: [{ productId, quantity: 1 }] }),
      request(app)
        .post(`/api/v1/orgs/${orgId}/stores/${storeId}/pos/orders`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .set("Idempotency-Key", idemKey)
        .send({ channel: "pos", items: [{ productId, quantity: 1 }] }),
    ]);
    expect(o1.status).toBe(201);
    expect(o2.status).toBe(201);
    expect(o1.body.data.order._id).toBe(o2.body.data.order._id);
  });
});
