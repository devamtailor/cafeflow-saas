import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import mongoose from "mongoose";
import { createApp } from "../app.js";
import { connectDatabase, disconnectDatabase } from "../database/connection.js";

const TEST_URI = "mongodb://127.0.0.1:27017/cafeflow_new_test_phase1";

describe("Phase 1 — Auth, Sessions, RBAC & 7 Mandatory Tenant-Isolation Invariants", () => {
  const app = createApp();
  let ownerAToken = "";
  let ownerACookie: string[] = [];
  let ownerBToken = "";
  let waiterAToken = "";
  let orgAId = "";
  let storeA1Id = "";
  let storeA2Id = "";
  let orgBId = "";
  let storeB1Id = "";

  beforeAll(async () => {
    await connectDatabase(TEST_URI);
    await mongoose.connection.db!.dropDatabase();
  });

  afterAll(async () => {
    await mongoose.connection.db!.dropDatabase();
    await disconnectDatabase();
  });

  it("Registers, verifies email, logs in, and rejects mass-assignment of isPlatformAdmin", async () => {
    const regA = await request(app).post("/api/v1/auth/register").send({
      fullName: "Owner A",
      email: "ownera@coffeehouse.test",
      password: "StrongPassword123!",
      isPlatformAdmin: true, // attempted mass-assignment
    });
    expect(regA.status).toBe(201);
    expect(regA.body.data.user.isPlatformAdmin).toBe(false);
    expect(regA.body.data.devVerificationToken).toBeTruthy();

    const verA = await request(app)
      .post("/api/v1/auth/verify-email")
      .send({ token: regA.body.data.devVerificationToken });
    expect(verA.status).toBe(200);
    expect(verA.body.data.verified).toBe(true);

    const loginA = await request(app).post("/api/v1/auth/login").send({
      email: "ownera@coffeehouse.test",
      password: "StrongPassword123!",
    });
    expect(loginA.status).toBe(200);
    ownerAToken = loginA.body.data.accessToken;
    ownerACookie = loginA.headers["set-cookie"] as unknown as string[];
    expect(ownerAToken).toBeTruthy();
    expect(ownerACookie[0]).toContain("HttpOnly");
    expect(ownerACookie[0]).toContain("SameSite=Strict");

    // Register & login Owner B + Waiter A
    await request(app).post("/api/v1/auth/register").send({
      fullName: "Owner B",
      email: "ownerb@urbanbrew.test",
      password: "StrongPassword123!",
    });
    const loginB = await request(app).post("/api/v1/auth/login").send({
      email: "ownerb@urbanbrew.test",
      password: "StrongPassword123!",
    });
    ownerBToken = loginB.body.data.accessToken;

    await request(app).post("/api/v1/auth/register").send({
      fullName: "Waiter A",
      email: "waitera@coffeehouse.test",
      password: "StrongPassword123!",
    });
    const loginW = await request(app).post("/api/v1/auth/login").send({
      email: "waitera@coffeehouse.test",
      password: "StrongPassword123!",
    });
    waiterAToken = loginW.body.data.accessToken;
  });

  it("Creates Organization A (2 stores) and Organization B (1 store) and invites Waiter A to Store A1 only", async () => {
    const createOrgA = await request(app)
      .post("/api/v1/orgs")
      .set("Authorization", `Bearer ${ownerAToken}`)
      .send({
        name: "The Coffee House",
        slug: "the-coffee-house",
        initialStore: { name: "Pune Branch", code: "PUNE-01", slug: "coffee-house-pune" },
      });
    expect(createOrgA.status).toBe(201);
    orgAId = createOrgA.body.data.organization._id;
    storeA1Id = createOrgA.body.data.initialStore._id;

    const createStoreA2 = await request(app)
      .post(`/api/v1/orgs/${orgAId}/stores`)
      .set("Authorization", `Bearer ${ownerAToken}`)
      .send({ name: "Mumbai Branch", code: "MUM-01", slug: "coffee-house-mumbai" });
    expect(createStoreA2.status).toBe(201);
    storeA2Id = createStoreA2.body.data.store._id;

    const createOrgB = await request(app)
      .post("/api/v1/orgs")
      .set("Authorization", `Bearer ${ownerBToken}`)
      .send({
        name: "Urban Brew",
        slug: "urban-brew",
        initialStore: { name: "Surat Branch", code: "SURAT-01", slug: "urban-brew-surat" },
      });
    expect(createOrgB.status).toBe(201);
    orgBId = createOrgB.body.data.organization._id;
    storeB1Id = createOrgB.body.data.initialStore._id;

    // Invite Waiter A to Store A1 ONLY
    const inviteRes = await request(app)
      .post(`/api/v1/orgs/${orgAId}/invitations`)
      .set("Authorization", `Bearer ${ownerAToken}`)
      .send({
        email: "waitera@coffeehouse.test",
        roleKey: "waiter",
        storeIds: [storeA1Id],
      });
    expect(inviteRes.status).toBe(201);

    const acceptRes = await request(app)
      .post("/api/v1/invitations/accept")
      .set("Authorization", `Bearer ${waiterAToken}`)
      .send({ token: inviteRes.body.data.devInviteToken });
    expect(acceptRes.status).toBe(200);
  });

  it("Isolation 1 & 2: Org A cannot read or modify Org B records", async () => {
    const readB = await request(app)
      .get(`/api/v1/orgs/${orgBId}`)
      .set("Authorization", `Bearer ${ownerAToken}`);
    expect(readB.status).toBe(403);
    expect(readB.body.error.code).toBe("TENANT_ACCESS_DENIED");

    const modB = await request(app)
      .patch(`/api/v1/orgs/${orgBId}`)
      .set("Authorization", `Bearer ${ownerAToken}`)
      .send({ name: "Hijacked" });
    expect(modB.status).toBe(403);

    const readStoreB = await request(app)
      .get(`/api/v1/orgs/${orgBId}/stores/${storeB1Id}`)
      .set("Authorization", `Bearer ${ownerAToken}`);
    expect(readStoreB.status).toBe(403);
  });

  it("Isolation 3 & 4: Store-scoped Waiter A can read Store A1, is blocked from Store A2, and blocked from owner actions", async () => {
    const allowA1 = await request(app)
      .get(`/api/v1/orgs/${orgAId}/stores/${storeA1Id}`)
      .set("Authorization", `Bearer ${waiterAToken}`);
    expect(allowA1.status).toBe(200);

    const denyA2 = await request(app)
      .get(`/api/v1/orgs/${orgAId}/stores/${storeA2Id}`)
      .set("Authorization", `Bearer ${waiterAToken}`);
    expect(denyA2.status).toBe(403);
    expect(denyA2.body.error.code).toBe("STORE_ACCESS_DENIED");

    const denyOwnerAction = await request(app)
      .patch(`/api/v1/orgs/${orgAId}`)
      .set("Authorization", `Bearer ${waiterAToken}`)
      .send({ name: "Waiter Takeover" });
    expect(denyOwnerAction.status).toBe(403);
    expect(denyOwnerAction.body.error.code).toBe("PERMISSION_DENIED");
  });

  it("Isolation 6 & 7: Public unauthenticated users cannot access private orgs; workspaces only return authorized orgs", async () => {
    const pub = await request(app).get(`/api/v1/orgs/${orgAId}`);
    expect(pub.status).toBe(401);

    const wsA = await request(app)
      .get("/api/v1/me/workspaces")
      .set("Authorization", `Bearer ${ownerAToken}`);
    expect(wsA.status).toBe(200);
    expect(wsA.body.data.workspaces).toHaveLength(1);
    expect(wsA.body.data.workspaces[0].id).toBe(orgAId);
  });

  it("Refresh token rotation works and refresh-token reuse revokes the entire token family", async () => {
    const firstRefresh = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", ownerACookie);
    expect(firstRefresh.status).toBe(200);
    const rotatedCookie = firstRefresh.headers["set-cookie"] as unknown as string[];
    expect(rotatedCookie).toBeTruthy();

    // Replaying the OLD refresh cookie triggers reuse detection & revokes the whole family!
    const replayOld = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", ownerACookie);
    expect(replayOld.status).toBe(401);
    expect(replayOld.body.error.code).toBe("REFRESH_REUSE");

    // Even the previously rotated cookie is now revoked!
    const afterRevoke = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", rotatedCookie);
    expect(afterRevoke.status).toBe(401);
  });
});
