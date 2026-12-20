import { ForbiddenError } from "../../shared/errors.js";
import { PlanModel, SubscriptionModel } from "./subscription.model.js";
import { StoreModel } from "../stores/store.model.js";

export async function ensureDefaultPlans() {
  const defaults = [
    {
      code: "starter",
      name: "Starter",
      description: "Single-branch cafe plan",
      maxStores: 1,
      maxStaff: 10,
      features: ["storefront", "qr_ordering", "kds", "pos"],
    },
    {
      code: "growth",
      name: "Growth",
      description: "Multi-branch cafe chain plan",
      maxStores: 5,
      maxStaff: 50,
      features: ["storefront", "qr_ordering", "kds", "pos", "inventory", "consolidated_reports"],
    },
  ];
  for (const p of defaults) {
    await PlanModel.updateOne({ code: p.code }, { $setOnInsert: p }, { upsert: true });
  }
}

export async function assertStoreCreationEntitlement(orgId: string) {
  const sub = await SubscriptionModel.findOne({ organizationId: orgId }).lean();
  if (!sub) return; // Organizations without explicit plan cap use default trial allowance

  if (sub.status === "expired" || sub.status === "cancelled") {
    throw new ForbiddenError(
      "Subscription is inactive. Cannot create additional stores.",
      "SUBSCRIPTION_INACTIVE"
    );
  }

  const plan = await PlanModel.findOne({ code: sub.planCode }).lean();
  if (!plan) return;

  const currentStoreCount = await StoreModel.countDocuments({
    organizationId: orgId,
    status: { $ne: "archived" },
  });

  if (currentStoreCount >= plan.maxStores) {
    throw new ForbiddenError(
      `Plan "${plan.name}" allows at most ${plan.maxStores} store(s). Upgrade required.`,
      "ENTITLEMENT_LIMIT_REACHED"
    );
  }
}
