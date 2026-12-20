import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { env } from "../config/env.js";
import { connectDatabase, disconnectDatabase } from "./connection.js";
import { UserModel } from "../modules/users/user.model.js";
import { OrganizationModel } from "../modules/organizations/organization.model.js";
import { StoreModel } from "../modules/stores/store.model.js";
import { OrganizationMembershipModel } from "../modules/memberships/membership.model.js";
import { StoreProfileModel, StoreSettingsModel } from "../modules/storeProfiles/storeProfile.model.js";
import { CategoryModel, ProductModel, TaxModel } from "../modules/menu/menu.model.js";
import { QrCodeModel, TableModel } from "../modules/tables/table.model.js";
import { InventoryItemModel } from "../modules/inventory/inventory.model.js";
import { ensureDefaultPlans } from "../modules/subscriptions/entitlement.service.js";
import { SubscriptionModel } from "../modules/subscriptions/subscription.model.js";

async function seed() {
  await connectDatabase(env.MONGO_URI);
  await ensureDefaultPlans();

  const passwordHash = await bcrypt.hash("CafeFlow123!", 12);

  let platformAdmin = await UserModel.findOne({ email: "platform@cafeflow.local" });
  if (!platformAdmin) {
    platformAdmin = await UserModel.create({
      fullName: "Platform Admin",
      email: "platform@cafeflow.local",
      passwordHash,
      emailVerifiedAt: new Date(),
      isPlatformAdmin: true,
    });
  }

  let owner = await UserModel.findOne({ email: "owner@coffeehouse.local" });
  if (!owner) {
    owner = await UserModel.create({
      fullName: "Aarav Mehta",
      email: "owner@coffeehouse.local",
      passwordHash,
      emailVerifiedAt: new Date(),
    });
  }

  let org = await OrganizationModel.findOne({ slug: "the-coffee-house" });
  if (!org) {
    org = await OrganizationModel.create({
      name: "The Coffee House",
      slug: "the-coffee-house",
      defaultCurrency: "INR",
      timezone: "Asia/Kolkata",
      createdBy: owner._id,
    });
    await OrganizationMembershipModel.create({
      organizationId: org._id,
      userId: owner._id,
      roleKey: "org_owner",
      status: "active",
    });
    await SubscriptionModel.create({
      organizationId: org._id,
      planCode: "growth",
      status: "active",
    });
  }

  let pune = await StoreModel.findOne({ slug: "coffee-house-pune" });
  if (!pune) {
    pune = await StoreModel.create({
      organizationId: org._id,
      name: "Pune Flagship Roastery",
      code: "PNQ-01",
      slug: "coffee-house-pune",
      currency: "INR",
    });
    await StoreProfileModel.create({
      organizationId: org._id,
      storeId: pune._id,
      displayName: "The Coffee House — Pune",
      tagline: "Single-origin espresso & artisan sourdough bakes.",
      description: "Small-batch specialty coffee roasted daily in Koregaon Park.",
      phone: "+91 20 4123 8900",
      openingHours: "Mon–Sun • 07:30 AM – 10:30 PM",
      address: { line1: "Lane 7, Koregaon Park", city: "Pune", state: "Maharashtra", postalCode: "411001", country: "India" },
    });
    await StoreSettingsModel.create({ organizationId: org._id, storeId: pune._id, deliveryFeeMinor: 4000 });
    await TaxModel.create({ organizationId: org._id, storeId: pune._id, name: "GST 5%", rateBps: 500 });

    const catCoffee = await CategoryModel.create({
      organizationId: org._id,
      storeId: pune._id,
      name: "Specialty Coffee",
      slug: "specialty-coffee",
      sortOrder: 1,
    });
    const catBakery = await CategoryModel.create({
      organizationId: org._id,
      storeId: pune._id,
      name: "Artisan Bakery",
      slug: "artisan-bakery",
      sortOrder: 2,
    });

    await ProductModel.create([
      {
        organizationId: org._id,
        storeId: pune._id,
        categoryId: catCoffee._id,
        name: "Velvet Oat Flat White",
        description: "Double ristretto shot folded into micro-foamed oat milk.",
        basePriceMinor: 24000,
        dietaryTags: ["veg", "vegan"],
        variants: [{ name: "Regular", priceDeltaMinor: 0 }, { name: "Large", priceDeltaMinor: 4000 }],
        addons: [{ name: "Extra Espresso Shot", priceMinor: 5000 }],
      },
      {
        organizationId: org._id,
        storeId: pune._id,
        categoryId: catCoffee._id,
        name: "Single-Origin Pour Over",
        description: "Light-roast Chikmagalur estate beans with citrus & jasmine notes.",
        basePriceMinor: 22000,
        dietaryTags: ["veg", "vegan"],
      },
      {
        organizationId: org._id,
        storeId: pune._id,
        categoryId: catBakery._id,
        name: "French Butter Croissant",
        description: "Hand-laminated 27-layer flaky pastry baked every morning.",
        basePriceMinor: 19000,
        dietaryTags: ["veg"],
      },
    ]);

    for (const code of ["T-01", "T-02", "T-03"]) {
      const table = await TableModel.create({
        organizationId: org._id,
        storeId: pune._id,
        tableCode: code,
        label: `Table ${code}`,
        zone: "Main Floor",
        capacity: 4,
      });
      await QrCodeModel.create({
        organizationId: org._id,
        storeId: pune._id,
        tableId: table._id,
        token: `qr_seed_${code.toLowerCase()}_${crypto.randomBytes(6).toString("hex")}`,
        isActive: true,
        createdBy: owner._id,
      });
    }

    await InventoryItemModel.create({
      organizationId: org._id,
      storeId: pune._id,
      sku: "BEANS-HOUSE",
      name: "House Espresso Blend",
      unit: "kg",
      currentQty: 14,
      reorderLevel: 5,
      unitCostMinor: 85000,
    });
  }

  console.log("CafeFlow-New seed completed successfully.");
  await disconnectDatabase();
}

seed().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
