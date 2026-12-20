import { test, expect } from "@playwright/test";

const API = "http://127.0.0.1:4000/api/v1";

test.describe("CafeFlow-New — Complete Staging Browser E2E Suite", () => {
  test("Journeys 1, 3, 4, 5, 6, 7, 9, 10, 11 + Waiter Floor: Full Owner & Store Operations", async ({
    page,
  }) => {
    const suffix = Date.now().toString(36);
    const email = `owner-${suffix}@cafeflow.test`;
    const orgSlug = `org-${suffix}`;
    const storeSlug = `store-${suffix}`;

    // J1: Register & Create Organization + First Store
    await page.goto("/register");
    await page.getByLabel("Full Name").fill("E2E Owner");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password (min 8 chars)").fill("Password123!");
    await page.getByRole("button", { name: "Create Account" }).click();

    await page.waitForURL("**/workspaces");
    await page.getByLabel("Organization Name").fill("Roast House");
    await page.getByLabel("Organization Slug").fill(orgSlug);
    await page.getByLabel("First Branch Name").fill("Indiranagar");
    await page.getByLabel("Branch Code").fill("IND-01");
    await page.getByLabel("Public Storefront Slug").fill(storeSlug);
    await page.getByRole("button", { name: "Launch Organization" }).click();

    await page.waitForURL("**/orders");
    const match = page.url().match(/\/org\/([^/]+)\/store\/([^/]+)\/orders/);
    expect(match).not.toBeNull();
    const [, orgId, storeId] = match!;

    // J3a: Store Profile Configuration (interactive form, no raw JSON)
    await page.getByRole("link", { name: "Store Profile" }).click();
    await page.waitForURL("**/profile");
    await page.getByLabel("Tagline").fill("Single-origin craft roasters");
    await page.getByLabel("Opening Hours").fill("08:00 AM – 10:00 PM");
    await page.getByRole("button", { name: "Save Store Profile" }).click();
    await expect(page.getByText("Store profile saved.")).toBeVisible();

    // J3b: Menu Management (Create Category & Product)
    await page.getByRole("link", { name: "Menu" }).click();
    await page.waitForURL("**/menu");
    await page.getByLabel("New Category").fill("Specialty Coffee");
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await page.waitForTimeout(300);
    await page.getByLabel("Product Name").fill("Cold Brew Tonic");
    await page.getByLabel("Price (₹)").fill("240");
    await page.getByRole("button", { name: "Add Item" }).click();
    await expect(page.getByText("Cold Brew Tonic")).toBeVisible();

    // J4a: Create Table & Opaque QR Code
    await page.getByRole("link", { name: "Tables & QR" }).click();
    await page.waitForURL("**/tables");
    await page.getByLabel("Table Code").fill("T-01");
    await page.getByLabel("Label").fill("Patio Corner");
    await page.getByRole("button", { name: "Add Table & QR" }).click();
    await expect(page.getByText("T-01")).toBeVisible();
    const qrUrlText = await page.locator("p.font-mono").first().innerText();
    expect(qrUrlText).toContain(`/s/${storeSlug}?qr=qr_`);

    // J4b: Public Storefront with QR token & Dine-In order
    const qrPath = new URL(qrUrlText).pathname + new URL(qrUrlText).search;
    await page.goto(qrPath);
    await expect(page.getByText("Indiranagar")).toBeVisible();
    await expect(page.getByText("T-01")).toBeVisible();
    await page.getByRole("button", { name: /Add/i }).first().click();
    await page.getByRole("button", { name: /Place dine in Order/i }).click();
    await expect(page.getByText(/Order Confirmed/i)).toBeVisible();

    // J5: Takeaway Guest Checkout on Public Storefront
    await page.goto(`/s/${storeSlug}`);
    await page.getByRole("button", { name: /Add/i }).first().click();
    await page.getByRole("button", { name: /Place takeaway Order/i }).click();
    await expect(page.getByText(/Order Confirmed/i)).toBeVisible();

    // J6: POS Counter Order + Cash Payment
    await page.goto(`/org/${orgId}/store/${storeId}/pos`);
    await expect(page.getByText("POS Counter Register")).toBeVisible();
    await page.getByRole("button", { name: /Cold Brew Tonic/i }).click();
    await page.getByRole("button", { name: /Charge Cash & Send to KDS/i }).click();
    await expect(page.getByText(/Issued: CF-/i)).toBeVisible();

    // J7: KDS Ticket Preparation
    await page.goto(`/org/${orgId}/store/${storeId}/kds`);
    await expect(page.getByText("Kitchen Display System (KDS)")).toBeVisible();
    const advanceBtn = page.getByRole("button", { name: /Advance → preparing/i }).first();
    await expect(advanceBtn).toBeVisible();
    await advanceBtn.click();
    await expect(page.getByRole("button", { name: /Advance → ready/i }).first()).toBeVisible();

    // Waiter Floor View
    await page.goto(`/org/${orgId}/store/${storeId}/floor`);
    await expect(page.getByText("Waiter Floor View")).toBeVisible();
    await expect(page.getByText("Table T-01")).toBeVisible();
    await page.getByRole("button", { name: "Mark Occupied" }).click();
    await expect(page.getByText("Table status updated.")).toBeVisible();

    // J9: Inventory SKU, Adjustment, Supplier, Purchase Order & Atomic Receive
    await page.getByRole("link", { name: "Inventory" }).click();
    await page.waitForURL("**/inventory");
    await page.getByLabel("SKU").fill("BEANS-01");
    await page.getByLabel("Item Name").fill("Arabica Beans");
    await page.getByRole("button", { name: "Add Inventory Item" }).click();
    await expect(page.getByText("Inventory SKU added.")).toBeVisible();

    await page.getByLabel("Supplier Name").fill("Coorg Estates");
    await page.getByRole("button", { name: "Add Supplier" }).click();
    await expect(page.getByText("Supplier added.")).toBeVisible();

    await page.getByRole("button", { name: "Create Purchase Order" }).click();
    await expect(page.getByText("Purchase order created.")).toBeVisible();

    await page.getByRole("button", { name: "Receive PO" }).first().click();
    await page.getByRole("button", { name: "Confirm Receive" }).click();
    await expect(page.getByText("Purchase order received and stock ledger updated.")).toBeVisible();

    // J10: Sales & Organization Consolidated Analytics
    await page.getByRole("link", { name: "Analytics" }).click();
    await page.waitForURL("**/reports");
    await expect(page.getByText("Sales & Revenue Analytics")).toBeVisible();
    await expect(page.getByText("Cold Brew Tonic")).toBeVisible();
    await expect(page.getByText("Organization Consolidated Summary")).toBeVisible();

    // J11: Subscription & Entitlements
    await page.getByRole("link", { name: "Subscription" }).click();
    await page.waitForURL("**/subscription");
    await expect(page.getByText("Subscription & Entitlements")).toBeVisible();
    await expect(page.getByText("1 / 1 stores")).toBeVisible();
  });

  test("Journey 2 + Role Scoping: Owner invites Waiter -> Waiter sees permission-filtered sidebar", async ({
    page,
    request,
  }) => {
    const suffix = Date.now().toString(36) + "role";
    const ownerEmail = `own-${suffix}@cafeflow.test`;
    const waiterEmail = `waiter-${suffix}@cafeflow.test`;

    // Owner registers & launches org in browser
    await page.goto("/register");
    await page.getByLabel("Full Name").fill("Role Owner");
    await page.getByLabel("Email").fill(ownerEmail);
    await page.getByLabel("Password (min 8 chars)").fill("Password123!");
    await page.getByRole("button", { name: "Create Account" }).click();
    await page.waitForURL("**/workspaces");

    await page.getByLabel("Organization Name").fill("Role Cafe");
    await page.getByLabel("Organization Slug").fill(`role-org-${suffix}`);
    await page.getByLabel("First Branch Name").fill("Main Branch");
    await page.getByLabel("Branch Code").fill("MB-01");
    await page.getByLabel("Public Storefront Slug").fill(`role-store-${suffix}`);
    await page.getByRole("button", { name: "Launch Organization" }).click();
    await page.waitForURL("**/orders");
    const match = page.url().match(/\/org\/([^/]+)\/store\/([^/]+)\/orders/);
    const [, orgId, storeId] = match!;

    // Owner invites Waiter via Team UI
    await page.getByRole("link", { name: "Team" }).click();
    await page.waitForURL("**/members");
    await page.getByLabel("Staff Email").fill(waiterEmail);
    await page.getByLabel("Role").selectOption("waiter");
    await page.getByLabel("Assign Branch (Optional)").selectOption(storeId);
    await page.getByRole("button", { name: "Send Invite" }).click();
    await expect(page.getByText(`Invitation sent to ${waiterEmail}.`)).toBeVisible();

    const tokenText = await page.getByText(/Dev Invite Token:/).innerText();
    const inviteToken = tokenText.replace("Dev Invite Token:", "").trim();

    // Waiter registers and accepts invitation via API
    const wReg = await request.post(`${API}/auth/register`, {
      data: { fullName: "Floor Waiter", email: waiterEmail, password: "Password123!" },
    });
    expect(wReg.status()).toBe(201);
    const wLogin = await request.post(`${API}/auth/login`, {
      data: { email: waiterEmail, password: "Password123!" },
    });
    const wToken = (await wLogin.json()).data.accessToken;
    const wAccept = await request.post(`${API}/invitations/accept`, {
      headers: { Authorization: `Bearer ${wToken}` },
      data: { token: inviteToken },
    });
    expect(wAccept.status()).toBe(200);

    // Owner signs out, Waiter logs in
    await page.getByRole("button", { name: "Sign Out" }).click();
    await page.waitForURL("**/login");
    await page.getByLabel("Email").fill(waiterEmail);
    await page.getByLabel("Password").fill("Password123!");
    await page.getByRole("button", { name: "Sign In" }).click();
    await page.waitForURL("**/workspaces");

    // Waiter navigates to their assigned store floor
    await page.goto(`/org/${orgId}/store/${storeId}/floor`);
    await expect(page.getByText("Waiter Floor View")).toBeVisible();

    // Verify permission-filtered sidebar: Waiter sees Orders & Waiter Floor, NOT Team/Subscription/Store Profile/Inventory/Analytics
    await expect(page.getByRole("link", { name: "Orders" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Waiter Floor" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Team" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Subscription" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Store Profile" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Inventory" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Analytics" })).toHaveCount(0);
  });

  test("Journey 12: Cross-tenant direct URL access is rejected by API (403)", async ({ page, request }) => {
    const suffix = Date.now().toString(36) + "iso";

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

    await page.goto("/register");
    await page.getByLabel("Full Name").fill("Tenant A Tester");
    await page.getByLabel("Email").fill(`a-${suffix}@cafeflow.test`);
    await page.getByLabel("Password (min 8 chars)").fill("Password123!");
    await page.getByRole("button", { name: "Create Account" }).click();
    await page.waitForURL("**/workspaces");

    const [ordersResponse] = await Promise.all([
      page.waitForResponse((res) => res.url().includes(`/orgs/${orgBId}/stores/${storeBId}/orders`)),
      page.goto(`/org/${orgBId}/store/${storeBId}/orders`),
    ]);
    expect(ordersResponse.status()).toBe(403);
  });
});
