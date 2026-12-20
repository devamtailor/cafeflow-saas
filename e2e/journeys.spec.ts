import { test, expect } from "@playwright/test";

const API = "http://127.0.0.1:4000/api/v1";

test.describe("CafeFlow-New Playwright E2E Journeys", () => {
  test("Journeys 1, 3, 4, 5, 6, 7: Onboarding -> Menu -> QR Dine-In -> Takeaway -> POS -> KDS", async ({
    page,
  }) => {
    const suffix = Date.now().toString(36);
    const email = `e2e-${suffix}@cafeflow.test`;
    const orgSlug = `e2e-org-${suffix}`;
    const storeSlug = `e2e-store-${suffix}`;

    // Journey 1: Register & Create Organization + First Store
    await page.goto("/register");
    await page.getByLabel("Full Name").fill("E2E Owner");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password (min 8 chars)").fill("Password123!");
    await page.getByRole("button", { name: "Create Account" }).click();

    await page.waitForURL("**/workspaces");
    await page.getByLabel("Organization Name").fill("E2E Roastery");
    await page.getByLabel("Organization Slug").fill(orgSlug);
    await page.getByLabel("First Branch Name").fill("Koregaon Park");
    await page.getByLabel("Branch Code").fill("KP-01");
    await page.getByLabel("Public Storefront Slug").fill(storeSlug);
    await page.getByRole("button", { name: "Launch Organization" }).click();

    await page.waitForURL("**/orders");
    const ordersUrl = page.url();
    const match = ordersUrl.match(/\/org\/([^/]+)\/store\/([^/]+)\/orders/);
    expect(match).not.toBeNull();
    const [, orgId, storeId] = match!;

    // Journey 3: Menu Management (Create Category & Product)
    await page.getByRole("link", { name: "Menu" }).click();
    await page.waitForURL("**/menu");
    await page.getByLabel("New Category").fill("Specialty Coffee");
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await page.waitForTimeout(300);
    await page.getByLabel("Product Name").fill("Cold Brew Tonic");
    await page.getByLabel("Price (₹)").fill("240");
    await page.getByRole("button", { name: "Add Item" }).click();
    await expect(page.getByText("Cold Brew Tonic")).toBeVisible();

    // Journey 4: Create Table & Opaque QR Code
    await page.getByRole("link", { name: "Tables & QR" }).click();
    await page.waitForURL("**/tables");
    await page.getByLabel("Table Code").fill("T-01");
    await page.getByLabel("Label").fill("Patio Corner");
    await page.getByRole("button", { name: "Add Table & QR" }).click();
    await expect(page.getByText("T-01")).toBeVisible();
    const qrUrlText = await page.locator("p.font-mono").first().innerText();
    expect(qrUrlText).toContain(`/s/${storeSlug}?qr=qr_`);

    // Journey 4: Public Storefront with QR token & Dine-In order
    const qrPath = new URL(qrUrlText).pathname + new URL(qrUrlText).search;
    await page.goto(qrPath);
    await expect(page.getByText("Koregaon Park")).toBeVisible();
    await expect(page.getByText("T-01")).toBeVisible();
    await page.getByRole("button", { name: /Add/i }).first().click();
    await page.getByRole("button", { name: /Place dine in Order/i }).click();
    await expect(page.getByText(/Order Confirmed/i)).toBeVisible();

    // Journey 5: Takeaway Guest Checkout on same Storefront
    await page.goto(`/s/${storeSlug}`);
    await page.getByRole("button", { name: /Add/i }).first().click();
    await page.getByRole("button", { name: /Place takeaway Order/i }).click();
    await expect(page.getByText(/Order Confirmed/i)).toBeVisible();

    // Journey 6: POS Counter Order + Cash Payment
    await page.goto(`/org/${orgId}/store/${storeId}/pos`);
    await expect(page.getByText("POS Counter Register")).toBeVisible();
    await page.getByRole("button", { name: /Cold Brew Tonic/i }).click();
    await page.getByRole("button", { name: /Charge Cash & Send to KDS/i }).click();
    await expect(page.getByText(/Issued: CF-/i)).toBeVisible();

    // Journey 7: KDS Ticket Preparation
    await page.goto(`/org/${orgId}/store/${storeId}/kds`);
    await expect(page.getByText("Kitchen Display System (KDS)")).toBeVisible();
    const advanceBtn = page.getByRole("button", { name: /Advance → preparing/i }).first();
    await expect(advanceBtn).toBeVisible();
    await advanceBtn.click();
    await expect(page.getByRole("button", { name: /Advance → ready/i }).first()).toBeVisible();

    // Verify Store Orders screen shows live orders
    await page.goto(`/org/${orgId}/store/${storeId}/orders`);
    await expect(page.getByText("Store Orders")).toBeVisible();
    await expect(page.getByText("Cold Brew Tonic").first()).toBeVisible();

    // Health check sanity
    const healthRes = await page.request.get(`${API}/health/live`);
    expect(healthRes.status()).toBe(200);
  });

  test("Journey 12: Cross-tenant direct URL access is rejected by API (403)", async ({ page, request }) => {
    const suffix = Date.now().toString(36) + "iso";

    // Create Org B via API as a completely separate tenant
    const regB = await request.post(`${API}/auth/register`, {
      data: { fullName: "Tenant B Owner", email: `b-${suffix}@cafeflow.test`, password: "Password123!" },
    });
    expect(regB.status()).toBe(201);
    const loginB = await request.post(`${API}/auth/login`, {
      data: { email: `b-${suffix}@cafeflow.test`, password: "Password123!" },
    });
    const tokenB = (await loginB.json()).data.accessToken;
    const orgBRes = await request.post(`${API}/orgs`, {
      headers: { Authorization: `Bearer ${tokenB}` },
      data: {
        name: "Tenant B Roasters",
        slug: `tenant-b-${suffix}`,
        initialStore: {
          name: "Branch B",
          code: "BR-B",
          slug: `branch-b-${suffix}`,
        },
      },
    });
    expect(orgBRes.status()).toBe(201);
    const orgBData = (await orgBRes.json()).data;
    const orgBId = orgBData.organization._id;
    const storeBId = orgBData.initialStore._id;

    // Register Tenant A in the browser
    await page.goto("/register");
    await page.getByLabel("Full Name").fill("Tenant A Tester");
    await page.getByLabel("Email").fill(`a-${suffix}@cafeflow.test`);
    await page.getByLabel("Password (min 8 chars)").fill("Password123!");
    await page.getByRole("button", { name: "Create Account" }).click();
    await page.waitForURL("**/workspaces");

    // Tenant A attempts to open Tenant B's live store orders URL directly
    const [ordersResponse] = await Promise.all([
      page.waitForResponse((res) => res.url().includes(`/orgs/${orgBId}/stores/${storeBId}/orders`)),
      page.goto(`/org/${orgBId}/store/${storeBId}/orders`),
    ]);
    expect(ordersResponse.status()).toBe(403);
  });
});
