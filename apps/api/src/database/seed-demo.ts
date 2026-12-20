import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { env } from "../config/env.js";
import { connectDatabase, disconnectDatabase } from "./connection.js";
import { UserModel } from "../modules/users/user.model.js";
import { OrganizationModel } from "../modules/organizations/organization.model.js";
import { StoreModel } from "../modules/stores/store.model.js";
import { OrganizationMembershipModel, StoreMembershipModel } from "../modules/memberships/membership.model.js";
import { StoreProfileModel, StoreSettingsModel } from "../modules/storeProfiles/storeProfile.model.js";
import { CategoryModel, ProductModel, TaxModel } from "../modules/menu/menu.model.js";
import { QrCodeModel, TableModel } from "../modules/tables/table.model.js";
import { InventoryItemModel, StockMovementModel, SupplierModel } from "../modules/inventory/inventory.model.js";
import { KitchenTicketModel, OrderModel, PaymentModel } from "../modules/orders/order.model.js";
import { ensureDefaultPlans } from "../modules/subscriptions/entitlement.service.js";
import { SubscriptionModel } from "../modules/subscriptions/subscription.model.js";

async function seedDemo() {
  await connectDatabase(env.MONGO_URI);
  await ensureDefaultPlans();

  const demoPassHash = await bcrypt.hash("DemoCafe2026!", 12);

  // Least-privilege demo accounts (NO platform admin privileges!)
  let demoOwner = await UserModel.findOne({ email: "demo.owner@cafeflow.demo" });
  if (!demoOwner) {
    demoOwner = await UserModel.create({
      fullName: "Demo Cafe Owner",
      email: "demo.owner@cafeflow.demo",
      passwordHash: demoPassHash,
      emailVerifiedAt: new Date(),
      isPlatformAdmin: false,
    });
  }

  let demoManager = await UserModel.findOne({ email: "demo.manager@cafeflow.demo" });
  if (!demoManager) {
    demoManager = await UserModel.create({
      fullName: "Demo Store Manager",
      email: "demo.manager@cafeflow.demo",
      passwordHash: demoPassHash,
      emailVerifiedAt: new Date(),
      isPlatformAdmin: false,
    });
  }

  let demoWaiter = await UserModel.findOne({ email: "demo.waiter@cafeflow.demo" });
  if (!demoWaiter) {
    demoWaiter = await UserModel.create({
      fullName: "Demo Floor Waiter",
      email: "demo.waiter@cafeflow.demo",
      passwordHash: demoPassHash,
      emailVerifiedAt: new Date(),
      isPlatformAdmin: false,
    });
  }

  let org = await OrganizationModel.findOne({ slug: "cafeflow-demo-org" });
  if (!org) {
    org = await OrganizationModel.create({
      name: "CafeFlow Demo Organization",
      slug: "cafeflow-demo-org",
      defaultCurrency: "INR",
      timezone: "Asia/Kolkata",
      createdBy: demoOwner._id,
    });

    await OrganizationMembershipModel.create([
      { organizationId: org._id, userId: demoOwner._id, roleKey: "org_owner", status: "active" },
      { organizationId: org._id, userId: demoManager._id, roleKey: "store_manager", status: "active" },
      { organizationId: org._id, userId: demoWaiter._id, roleKey: "waiter", status: "active" },
    ]);

    await SubscriptionModel.create({
      organizationId: org._id,
      planCode: "growth",
      status: "active",
    });
  }

  let store = await StoreModel.findOne({ slug: "the-coffee-house-demo" });
  if (!store) {
    store = await StoreModel.create({
      organizationId: org._id,
      name: "The Coffee House — Demo",
      code: "DEMO-01",
      slug: "the-coffee-house-demo",
      currency: "INR",
    });

    await StoreMembershipModel.create([
      { organizationId: org._id, storeId: store._id, userId: demoManager._id, roleKey: "store_manager", status: "active" },
      { organizationId: org._id, storeId: store._id, userId: demoWaiter._id, roleKey: "waiter", status: "active" },
    ]);

    await StoreProfileModel.create({
      organizationId: org._id,
      storeId: store._id,
      displayName: "The Coffee House — Demo",
      tagline: "Specialty espresso, pour-overs & artisanal bakes (Demo Environment)",
      description: "Fictional cafe storefront demonstrating CafeFlow multi-tenant QR ordering, POS, KDS, and inventory.",
      phone: "+91 20 5550 0199",
      openingHours: "Mon–Sun • 08:00 AM – 10:30 PM",
      isPublicVisible: true,
      address: {
        line1: "42 Roastery Lane, Koregaon Park",
        city: "Pune",
        state: "Maharashtra",
        postalCode: "411001",
        country: "India",
      },
    });

    await StoreSettingsModel.create({
      organizationId: org._id,
      storeId: store._id,
      acceptingDineIn: true,
      acceptingTakeaway: true,
      acceptingDelivery: true,
      deliveryFeeMinor: 4000,
      minDeliveryOrderMinor: 15000,
      orderNumberPrefix: "DEMO",
      gstNumber: "27DEMOGST1234Z5",
    });

    await TaxModel.create({
      organizationId: org._id,
      storeId: store._id,
      name: "GST 5%",
      rateBps: 500,
    });

    const [catCoffee, catCold, catBakery] = await CategoryModel.create([
      { organizationId: org._id, storeId: store._id, name: "Specialty Espresso", slug: "specialty-espresso", sortOrder: 1 },
      { organizationId: org._id, storeId: store._id, name: "Cold Brews", slug: "cold-brews", sortOrder: 2 },
      { organizationId: org._id, storeId: store._id, name: "Artisan Bakery", slug: "artisan-bakery", sortOrder: 3 },
    ]);

    const products = await ProductModel.create([
      {
        organizationId: org._id,
        storeId: store._id,
        categoryId: catCoffee!._id,
        name: "Velvet Oat Flat White",
        description: "Double ristretto shot folded into micro-foamed oat milk.",
        basePriceMinor: 24000,
        dietaryTags: ["veg", "vegan"],
        variants: [
          { name: "Regular", priceDeltaMinor: 0 },
          { name: "Large", priceDeltaMinor: 4000 },
        ],
        addons: [{ name: "Extra Espresso Shot", priceMinor: 5000 }],
      },
      {
        organizationId: org._id,
        storeId: store._id,
        categoryId: catCoffee!._id,
        name: "Hazelnut Cortado",
        description: "Equal parts espresso and steamed milk with roasted hazelnut notes.",
        basePriceMinor: 21000,
        dietaryTags: ["veg"],
      },
      {
        organizationId: org._id,
        storeId: store._id,
        categoryId: catCold!._id,
        name: "Citrus Cold Brew Tonic",
        description: "18-hour Chikmagalur cold brew topped with botanical tonic & orange peel.",
        basePriceMinor: 26000,
        dietaryTags: ["veg", "vegan"],
      },
      {
        organizationId: org._id,
        storeId: store._id,
        categoryId: catBakery!._id,
        name: "French Butter Croissant",
        description: "Hand-laminated 27-layer flaky pastry baked every morning.",
        basePriceMinor: 19000,
        dietaryTags: ["veg"],
      },
    ]);

    const tables = [];
    for (const [code, label, zone] of [
      ["T-01", "Window Alcove", "Main Floor"],
      ["T-02", "Roaster Bar", "Main Floor"],
      ["T-03", "Garden Patio", "Outdoor"],
      ["T-04", "Corner Booth", "Main Floor"],
    ] as const) {
      const t = await TableModel.create({
        organizationId: org._id,
        storeId: store._id,
        tableCode: code,
        label,
        zone,
        capacity: 4,
        status: code === "T-01" ? "occupied" : "available",
      });
      await QrCodeModel.create({
        organizationId: org._id,
        storeId: store._id,
        tableId: t._id,
        token: `qr_demo_${code.toLowerCase()}_${crypto.randomBytes(6).toString("hex")}`,
        isActive: true,
        createdBy: demoOwner._id,
      });
      tables.push(t);
    }

    const [beans, oatMilk] = await InventoryItemModel.create([
      {
        organizationId: org._id,
        storeId: store._id,
        sku: "BEANS-CHIK",
        name: "Chikmagalur Estate Arabica",
        unit: "kg",
        currentQty: 18,
        reorderLevel: 5,
        unitCostMinor: 92000,
      },
      {
        organizationId: org._id,
        storeId: store._id,
        sku: "MILK-OAT",
        name: "Barista Oat Milk",
        unit: "L",
        currentQty: 4,
        reorderLevel: 6,
        unitCostMinor: 24000,
      },
    ]);

    await StockMovementModel.create([
      {
        organizationId: org._id,
        storeId: store._id,
        inventoryItemId: beans!._id,
        deltaQty: 18,
        balanceAfter: 18,
        reason: "purchase",
        note: "Demo opening inventory",
        actorUserId: demoOwner._id,
      },
      {
        organizationId: org._id,
        storeId: store._id,
        inventoryItemId: oatMilk!._id,
        deltaQty: 4,
        balanceAfter: 4,
        reason: "purchase",
        note: "Demo opening inventory (low stock alert example)",
        actorUserId: demoOwner._id,
      },
    ]);

    await SupplierModel.create({
      organizationId: org._id,
      storeId: store._id,
      name: "Malnad Coffee Roasters (Demo Supplier)",
      contactName: "Rohan Kulkarni",
      phone: "+91 80 5550 0122",
      email: "supply@malnad.demo",
    });

    // Sample Dine-In Active Order + Kitchen Ticket
    const sampleOrder = await OrderModel.create({
      organizationId: org._id,
      storeId: store._id,
      orderNumber: "DEMO-1001",
      channel: "dine_in",
      tableId: tables[0]!._id,
      tableCodeSnapshot: "T-01",
      customerName: "Ananya Sharma (Demo)",
      orderStatus: "preparing",
      paymentStatus: "paid",
      currency: "INR",
      subtotalMinor: 43000,
      discountMinor: 0,
      taxMinor: 2150,
      deliveryFeeMinor: 0,
      totalMinor: 45150,
      items: [
        {
          productId: products[0]!._id,
          nameSnapshot: products[0]!.name,
          unitPriceMinor: 24000,
          quantity: 1,
          lineSubtotalMinor: 24000,
        },
        {
          productId: products[3]!._id,
          nameSnapshot: products[3]!.name,
          unitPriceMinor: 19000,
          quantity: 1,
          lineSubtotalMinor: 19000,
        },
      ],
    });

    await PaymentModel.create({
      organizationId: org._id,
      storeId: store._id,
      orderId: sampleOrder._id,
      method: "cash",
      amountMinor: 45150,
      refundedMinor: 0,
      status: "captured",
      provider: "manual",
      recordedBy: demoManager._id,
    });

    await KitchenTicketModel.create({
      organizationId: org._id,
      storeId: store._id,
      orderId: sampleOrder._id,
      orderNumber: sampleOrder.orderNumber,
      channel: "dine_in",
      tableCodeSnapshot: "T-01",
      status: "preparing",
      items: sampleOrder.items.map((i) => ({
        nameSnapshot: i.nameSnapshot,
        quantity: i.quantity,
        itemStatus: "preparing",
      })),
    });
  }

  console.log("CafeFlow-New demo seed completed (CafeFlow Demo Organization / The Coffee House — Demo).");
  await disconnectDatabase();
}

seedDemo().catch((err) => {
  console.error("Demo seed failed:", err);
  process.exit(1);
});
