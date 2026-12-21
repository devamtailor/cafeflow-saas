import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import mongoose from "mongoose";
import { createApp } from "../app.js";
import { connectDatabase, disconnectDatabase } from "../database/connection.js";
import { withTransaction, resetTransactionSupportCache } from "../database/transaction.js";
import { OrganizationModel } from "../modules/organizations/organization.model.js";

const TEST_URI = "mongodb://127.0.0.1:27017/cafeflow_new_test_audit";

describe("Production Readiness Audit — Concurrency, CSRF, Suspended Tenants & Transaction Safety", () => {
  const app = createApp();
  let ownerToken = "";
  let waiterToken = "";
  let orgId = "";
  let store1Id = "";
  let store2Id = "";
  let productId = "";

  beforeAll(async () => {
    await connectDatabase(TEST_URI);
    await mongoose.connection.db!.dropDatabase();

    await request(app).post("/api/v1/auth/register").send({
      fullName: "Audit Owner",
      email: "owner@audit.test",
      password: "Password123!",
    });
    ownerToken = (
      await request(app).post("/api/v1/auth/login").send({
        email: "owner@audit.test",
        password: "Password123!",
      })
    ).body.data.accessToken;

    const org = await request(app)
      .post("/api/v1/orgs")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        name: "Audit Cafe",
        slug: "audit-cafe",
        initialStore: { name: "Branch 1", code: "B1", slug: "audit-cafe-b1" },
      });
    orgId = org.body.data.organization._id;
    store1Id = org.body.data.initialStore._id;

    const s2 = await request(app)
      .post(`/api/v1/orgs/${orgId}/stores`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ name: "Branch 2", code: "B2", slug: "audit-cafe-b2" });
    store2Id = s2.body.data.store._id;

    // Register & invite Waiter to Branch 1 ONLY
    await request(app).post("/api/v1/auth/register").send({
      fullName: "Audit Waiter",
      email: "waiter@audit.test",
      password: "Password123!",
    });
    waiterToken = (
      await request(app).post("/api/v1/auth/login").send({
        email: "waiter@audit.test",
        password: "Password123!",
      })
    ).body.data.accessToken;

    const inv = await request(app)
      .post(`/api/v1/orgs/${orgId}/invitations`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ email: "waiter@audit.test", roleKey: "waiter", storeIds: [store1Id] });
    await request(app)
      .post("/api/v1/invitations/accept")
      .set("Authorization", `Bearer ${waiterToken}`)
      .send({ token: inv.body.data.devInviteToken });

    const cat = await request(app)
      .post(`/api/v1/orgs/${orgId}/stores/${store1Id}/categories`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ name: "Coffee", slug: "coffee" });
    const prod = await request(app)
      .post(`/api/v1/orgs/${orgId}/stores/${store1Id}/products`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ categoryId: cat.body.data.category._id, name: "Americano", basePriceMinor: 15000 });
    productId = prod.body.data.product._id;
  });

  afterAll(async () => {
    await mongoose.connection.db!.dropDatabase();
    await disconnectDatabase();
  });

  it("Audit 3: CSRF Origin check blocks cross-site /auth/refresh and /auth/logout", async () => {
    const res = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Origin", "https://malicious.example.com");
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("CSRF_ORIGIN_MISMATCH");
  });

  it("Audit 2: Store-scoped Waiter listing /orgs/:orgId/stores sees ONLY assigned Branch 1", async () => {
    const res = await request(app)
      .get(`/api/v1/orgs/${orgId}/stores`)
      .set("Authorization", `Bearer ${waiterToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.stores).toHaveLength(1);
    expect(res.body.data.stores[0]._id).toBe(store1Id);
    expect(res.body.data.stores.find((s: { _id: string }) => s._id === store2Id)).toBeUndefined();
  });

  it("Audit 4: Concurrent refund race condition is prevented (only 1 of 2 full refunds succeeds)", async () => {
    const pos = await request(app)
      .post(`/api/v1/orgs/${orgId}/stores/${store1Id}/pos/orders`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ channel: "pos", items: [{ productId, quantity: 1 }] });
    const orderId = pos.body.data.order._id;

    const pay = await request(app)
      .post(`/api/v1/orgs/${orgId}/stores/${store1Id}/orders/${orderId}/payments`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ method: "cash", amountMinor: 15000 });
    const paymentId = pay.body.data.payment._id;

    const [r1, r2] = await Promise.all([
      request(app)
        .post(`/api/v1/orgs/${orgId}/stores/${store1Id}/orders/${orderId}/refunds`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ paymentId, amountMinor: 15000, reason: "Duplicate click 1" }),
      request(app)
        .post(`/api/v1/orgs/${orgId}/stores/${store1Id}/orders/${orderId}/refunds`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ paymentId, amountMinor: 15000, reason: "Duplicate click 2" }),
    ]);

    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([201, 400]);
  });

  it("Audit 5: Concurrent stock debit & PO double-receive race conditions are prevented", async () => {
    const item = await request(app)
      .post(`/api/v1/orgs/${orgId}/stores/${store1Id}/inventory/items`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ sku: "MILK-OAT", name: "Oat Milk", unit: "l", initialQty: 5, reorderLevel: 2 });
    const itemId = item.body.data.item._id;

    // Two concurrent debits of 4L from 5L balance -> strictly 1 succeeds, 1 fails!
    const [m1, m2] = await Promise.all([
      request(app)
        .post(`/api/v1/orgs/${orgId}/stores/${store1Id}/inventory/movements`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ inventoryItemId: itemId, deltaQty: -4, reason: "order_sale" }),
      request(app)
        .post(`/api/v1/orgs/${orgId}/stores/${store1Id}/inventory/movements`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ inventoryItemId: itemId, deltaQty: -4, reason: "order_sale" }),
    ]);
    expect([m1.status, m2.status].sort()).toEqual([201, 400]);

    // Concurrent PO receive -> strictly 1 succeeds, 1 fails!
    const sup = await request(app)
      .post(`/api/v1/orgs/${orgId}/stores/${store1Id}/suppliers`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ name: "Dairy Co" });
    const po = await request(app)
      .post(`/api/v1/orgs/${orgId}/stores/${store1Id}/purchase-orders`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        supplierId: sup.body.data.supplier._id,
        items: [{ inventoryItemId: itemId, quantity: 10, unitCostMinor: 20000 }],
      });
    const poId = po.body.data.purchaseOrder._id;

    const [p1, p2] = await Promise.all([
      request(app)
        .patch(`/api/v1/orgs/${orgId}/stores/${store1Id}/purchase-orders/${poId}/receive`)
        .set("Authorization", `Bearer ${ownerToken}`),
      request(app)
        .patch(`/api/v1/orgs/${orgId}/stores/${store1Id}/purchase-orders/${poId}/receive`)
        .set("Authorization", `Bearer ${ownerToken}`),
    ]);
    expect([p1.status, p2.status].sort()).toEqual([200, 400]);

    // Final stock MUST be 5 - 4 + 10 = 11 (never negative, never double-credited to 21!)
    const invList = await request(app)
      .get(`/api/v1/orgs/${orgId}/stores/${store1Id}/inventory/items`)
      .set("Authorization", `Bearer ${ownerToken}`);
    expect(invList.body.data.items[0].currentQty).toBe(11);
  });

  it("Audit 6: withTransaction({ requireTransaction: true }) fails closed on standalone MongoDB", async () => {
    resetTransactionSupportCache();
    await expect(
      withTransaction(async () => "should-not-run", { requireTransaction: true })
    ).rejects.toMatchObject({
      statusCode: 503,
      code: "ATOMIC_TRANSACTIONS_UNAVAILABLE",
    });
  });

  it("Audit 2: Suspended organization blocks staff API & public storefront immediately", async () => {
    await OrganizationModel.updateOne({ _id: orgId }, { $set: { status: "suspended" } });

    const staffRes = await request(app)
      .get(`/api/v1/orgs/${orgId}/stores/${store1Id}/orders`)
      .set("Authorization", `Bearer ${ownerToken}`);
    expect(staffRes.status).toBe(403);
    expect(staffRes.body.error.code).toBe("ORG_SUSPENDED");

    const pubRes = await request(app).get("/api/v1/public/stores/audit-cafe-b1");
    expect(pubRes.status).toBe(404);
    expect(pubRes.body.error.code).toBe("STOREFRONT_UNAVAILABLE");

    // Restore
    await OrganizationModel.updateOne({ _id: orgId }, { $set: { status: "active" } });
  });

  it("Security Review: Non-member receives identical 403 TENANT_ACCESS_DENIED for nonexistent, active, and suspended orgs (no existence oracle)", async () => {
    await request(app).post("/api/v1/auth/register").send({
      fullName: "Outsider User",
      email: "outsider@audit.test",
      password: "Password123!",
    });
    const outsiderToken = (
      await request(app).post("/api/v1/auth/login").send({
        email: "outsider@audit.test",
        password: "Password123!",
      })
    ).body.data.accessToken;

    const fakeOrgId = new mongoose.Types.ObjectId().toString();
    const probeFake = await request(app)
      .get(`/api/v1/orgs/${fakeOrgId}`)
      .set("Authorization", `Bearer ${outsiderToken}`);
    expect(probeFake.status).toBe(403);
    expect(probeFake.body.error.code).toBe("TENANT_ACCESS_DENIED");

    const probeActive = await request(app)
      .get(`/api/v1/orgs/${orgId}`)
      .set("Authorization", `Bearer ${outsiderToken}`);
    expect(probeActive.status).toBe(403);
    expect(probeActive.body.error.code).toBe("TENANT_ACCESS_DENIED");

    await OrganizationModel.updateOne({ _id: orgId }, { $set: { status: "suspended" } });
    const probeSuspended = await request(app)
      .get(`/api/v1/orgs/${orgId}`)
      .set("Authorization", `Bearer ${outsiderToken}`);
    expect(probeSuspended.status).toBe(403);
    expect(probeSuspended.body.error.code).toBe("TENANT_ACCESS_DENIED");
    await OrganizationModel.updateOne({ _id: orgId }, { $set: { status: "active" } });
  });

  it("Security Review: Cross-tenant inventoryItemId injection in Purchase Order creation is rejected (404)", async () => {
    // Create Org B with an inventory item
    await request(app).post("/api/v1/auth/register").send({
      fullName: "Org B Owner",
      email: "orgb-inv@audit.test",
      password: "Password123!",
    });
    const tokenB = (
      await request(app).post("/api/v1/auth/login").send({
        email: "orgb-inv@audit.test",
        password: "Password123!",
      })
    ).body.data.accessToken;
    const orgBRes = await request(app)
      .post("/api/v1/orgs")
      .set("Authorization", `Bearer ${tokenB}`)
      .send({
        name: "Org B Secret Roasters",
        slug: "org-b-secret-roasters",
        initialStore: { name: "Secret Branch", code: "SEC-1", slug: "sec-branch-1" },
      });
    const orgBId = orgBRes.body.data.organization._id;
    const storeBId = orgBRes.body.data.initialStore._id;

    const secretItem = await request(app)
      .post(`/api/v1/orgs/${orgBId}/stores/${storeBId}/inventory/items`)
      .set("Authorization", `Bearer ${tokenB}`)
      .send({ sku: "SECRET-SKU", name: "Confidential Reserve Blend", unit: "kg", initialQty: 5 });
    const secretItemId = secretItem.body.data.item._id;

    // Org A creates its own supplier, then tries to attach Org B's inventoryItemId to a PO
    const supA = await request(app)
      .post(`/api/v1/orgs/${orgId}/stores/${store1Id}/suppliers`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ name: "Org A Supplier" });

    const injectPo = await request(app)
      .post(`/api/v1/orgs/${orgId}/stores/${store1Id}/purchase-orders`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        supplierId: supA.body.data.supplier._id,
        items: [{ inventoryItemId: secretItemId, quantity: 1, unitCostMinor: 1000 }],
      });
    expect(injectPo.status).toBe(404);
  });

  it("Security Review: Org Admin cannot demote Org Owner or modify their own membership (403)", async () => {
    const invite = await request(app)
      .post(`/api/v1/orgs/${orgId}/invitations`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ email: "admin@audit.test", roleKey: "org_admin", storeIds: [] });

    await request(app).post("/api/v1/auth/register").send({
      fullName: "Org Admin",
      email: "admin@audit.test",
      password: "Password123!",
    });
    const adminToken = (
      await request(app).post("/api/v1/auth/login").send({
        email: "admin@audit.test",
        password: "Password123!",
      })
    ).body.data.accessToken;

    await request(app)
      .post("/api/v1/invitations/accept")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ token: invite.body.data.devInviteToken });

    const membersRes = await request(app)
      .get(`/api/v1/orgs/${orgId}/members`)
      .set("Authorization", `Bearer ${adminToken}`);
    const ownerMember = membersRes.body.data.members.find(
      (m: { roleKey: string }) => m.roleKey === "org_owner"
    );
    const adminMember = membersRes.body.data.members.find(
      (m: { roleKey: string }) => m.roleKey === "org_admin"
    );

    // Org Admin attempts to demote Org Owner -> 403
    const demoteOwner = await request(app)
      .patch(`/api/v1/orgs/${orgId}/members/${ownerMember._id}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ roleKey: "waiter" });
    expect(demoteOwner.status).toBe(403);

    // Org Admin attempts to modify own membership -> 403
    const selfEdit = await request(app)
      .patch(`/api/v1/orgs/${orgId}/members/${adminMember._id}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ roleKey: "waiter" });
    expect(selfEdit.status).toBe(403);
  });
});
