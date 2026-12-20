import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import mongoose from "mongoose";
import { createApp } from "../app.js";
import { connectDatabase, disconnectDatabase } from "../database/connection.js";
import { UserModel } from "../modules/users/user.model.js";

const TEST_URI = "mongodb://127.0.0.1:27017/cafeflow_new_test_phase6";

describe("Phase 6 — Subscriptions, Store-Limit Entitlements & Platform Administration", () => {
  const app = createApp();
  let platformToken = "";
  let ownerToken = "";
  let orgId = "";

  beforeAll(async () => {
    await connectDatabase(TEST_URI);
    await mongoose.connection.db!.dropDatabase();

    await request(app).post("/api/v1/auth/register").send({
      fullName: "Platform Admin",
      email: "root@cafeflow.test",
      password: "Password123!",
    });
    await UserModel.updateOne({ email: "root@cafeflow.test" }, { $set: { isPlatformAdmin: true } });
    platformToken = (
      await request(app).post("/api/v1/auth/login").send({
        email: "root@cafeflow.test",
        password: "Password123!",
      })
    ).body.data.accessToken;

    await request(app).post("/api/v1/auth/register").send({
      fullName: "Cafe Owner",
      email: "owner@p6.test",
      password: "Password123!",
    });
    ownerToken = (
      await request(app).post("/api/v1/auth/login").send({
        email: "owner@p6.test",
        password: "Password123!",
      })
    ).body.data.accessToken;

    const org = await request(app)
      .post("/api/v1/orgs")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        name: "Solo Cafe",
        slug: "solo-cafe",
        initialStore: { name: "Main", code: "M-1", slug: "solo-cafe-main" },
      });
    orgId = org.body.data.organization._id;
  });

  afterAll(async () => {
    await mongoose.connection.db!.dropDatabase();
    await disconnectDatabase();
  });

  it("Blocks non-platform-admins from platform routes, enforces starter 1-store limit, and allows upgrade via Platform Admin", async () => {
    // Ordinary org owner blocked from platform admin endpoints
    const unauthPlatform = await request(app)
      .get("/api/v1/platform/overview")
      .set("Authorization", `Bearer ${ownerToken}`);
    expect(unauthPlatform.status).toBe(403);
    expect(unauthPlatform.body.error.code).toBe("PLATFORM_ADMIN_ONLY");

    const selfUpgrade = await request(app)
      .put(`/api/v1/platform/organizations/${orgId}/subscription`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ planCode: "growth", status: "active" });
    expect(selfUpgrade.status).toBe(403);

    // Platform Admin assigns "starter" plan (maxStores = 1)
    const assignStarter = await request(app)
      .put(`/api/v1/platform/organizations/${orgId}/subscription`)
      .set("Authorization", `Bearer ${platformToken}`)
      .send({ planCode: "starter", status: "active" });
    expect(assignStarter.status).toBe(200);

    // Creating a 2nd store is blocked by entitlement limit (403 ENTITLEMENT_LIMIT_REACHED)
    const blockedStore = await request(app)
      .post(`/api/v1/orgs/${orgId}/stores`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ name: "Branch 2", code: "B-2", slug: "solo-cafe-branch-2" });
    expect(blockedStore.status).toBe(403);
    expect(blockedStore.body.error.code).toBe("ENTITLEMENT_LIMIT_REACHED");

    // Platform Admin upgrades to "growth" (maxStores = 5) -> 2nd store now succeeds!
    await request(app)
      .put(`/api/v1/platform/organizations/${orgId}/subscription`)
      .set("Authorization", `Bearer ${platformToken}`)
      .send({ planCode: "growth", status: "active" });

    const allowedStore = await request(app)
      .post(`/api/v1/orgs/${orgId}/stores`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ name: "Branch 2", code: "B-2", slug: "solo-cafe-branch-2" });
    expect(allowedStore.status).toBe(201);

    const overview = await request(app)
      .get("/api/v1/platform/overview")
      .set("Authorization", `Bearer ${platformToken}`);
    expect(overview.status).toBe(200);
    expect(overview.body.data.metrics.organizations).toBe(1);
    expect(overview.body.data.metrics.stores).toBe(2);
  });
});
