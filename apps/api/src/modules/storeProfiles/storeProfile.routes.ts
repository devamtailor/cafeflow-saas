import { Router } from "express";
import multer from "multer";
import { z } from "zod";
import { hexColorSchema } from "@cafeflow/contracts";
import { authenticate } from "../../middleware/authenticate.js";
import { resolveTenantContext } from "../../middleware/resolveTenantContext.js";
import { requirePermission } from "../../middleware/requirePermission.js";
import { validateRequest } from "../../middleware/validateRequest.js";
import { sendSuccess } from "../../shared/response.js";
import { ValidationError } from "../../shared/errors.js";
import { storageProvider } from "../../config/storage.js";
import { StoreProfileModel, StoreSettingsModel } from "./storeProfile.model.js";
import { StoreModel } from "../stores/store.model.js";
import { scopeFilter } from "../../database/scope.js";
import { recordAuditLog } from "../auditLogs/auditLog.model.js";

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

export const storeProfileRouter = Router({ mergeParams: true });

storeProfileRouter.use(authenticate, resolveTenantContext({ requireStore: true }));

async function getOrCreateProfile(orgId: string, storeId: string) {
  let profile = await StoreProfileModel.findOne({ organizationId: orgId, storeId });
  if (!profile) {
    const store = await StoreModel.findById(storeId).lean();
    profile = await StoreProfileModel.create({
      organizationId: orgId,
      storeId,
      displayName: store?.name || "CafeFlow Store",
    });
  }
  return profile;
}

async function getOrCreateSettings(orgId: string, storeId: string) {
  let settings = await StoreSettingsModel.findOne({ organizationId: orgId, storeId });
  if (!settings) {
    settings = await StoreSettingsModel.create({ organizationId: orgId, storeId });
  }
  return settings;
}

storeProfileRouter.get("/profile", requirePermission("store:read"), async (req, res, next) => {
  try {
    const profile = await getOrCreateProfile(req.tenant!.orgId, req.tenant!.storeId!);
    return sendSuccess(res, { profile });
  } catch (err) {
    next(err);
  }
});

const updateProfileSchema = z.object({
  displayName: z.string().trim().min(2).max(100).optional(),
  tagline: z.string().trim().max(160).optional(),
  description: z.string().trim().max(600).optional(),
  logoUrl: z.string().trim().max(400).optional(),
  bannerUrl: z.string().trim().max(400).optional(),
  phone: z.string().trim().max(30).optional(),
  openingHours: z.string().trim().max(140).optional(),
  isPublicVisible: z.boolean().optional(),
  address: z
    .object({
      line1: z.string().trim().max(160).default(""),
      city: z.string().trim().max(80).default(""),
      state: z.string().trim().max(80).default(""),
      postalCode: z.string().trim().max(20).default(""),
      country: z.string().trim().max(60).default("India"),
    })
    .optional(),
  branding: z
    .object({
      primaryHex: hexColorSchema.optional(),
      accentHex: hexColorSchema.optional(),
      surfaceHex: hexColorSchema.optional(),
    })
    .optional(),
});

storeProfileRouter.put(
  "/profile",
  requirePermission("store:profile:write"),
  validateRequest({ body: updateProfileSchema }),
  async (req, res, next) => {
    try {
      const profile = await getOrCreateProfile(req.tenant!.orgId, req.tenant!.storeId!);
      const { branding, address, ...rest } = req.body;
      Object.assign(profile, rest);
      if (address) profile.address = address;
      if (branding) {
        profile.branding = {
          primaryHex: branding.primaryHex ?? profile.branding.primaryHex,
          accentHex: branding.accentHex ?? profile.branding.accentHex,
          surfaceHex: branding.surfaceHex ?? profile.branding.surfaceHex,
        };
      }
      await profile.save();

      await recordAuditLog({
        organizationId: req.tenant!.orgId,
        storeId: req.tenant!.storeId,
        actorUserId: req.tenant!.userId,
        action: "STORE_PROFILE_UPDATED",
        targetType: "StoreProfile",
        targetId: profile._id.toString(),
        requestId: req.requestId,
      });

      return sendSuccess(res, { profile });
    } catch (err) {
      next(err);
    }
  }
);

storeProfileRouter.get("/settings", requirePermission("store:read"), async (req, res, next) => {
  try {
    const settings = await getOrCreateSettings(req.tenant!.orgId, req.tenant!.storeId!);
    return sendSuccess(res, { settings });
  } catch (err) {
    next(err);
  }
});

const updateSettingsSchema = z.object({
  acceptingDineIn: z.boolean().optional(),
  acceptingTakeaway: z.boolean().optional(),
  acceptingDelivery: z.boolean().optional(),
  allowGuestCheckout: z.boolean().optional(),
  deliveryFeeMinor: z.number().int().min(0).optional(),
  minDeliveryOrderMinor: z.number().int().min(0).optional(),
  orderNumberPrefix: z.string().trim().toUpperCase().min(2).max(6).optional(),
  gstNumber: z.string().trim().max(30).optional(),
});

storeProfileRouter.put(
  "/settings",
  requirePermission("store:settings:write"),
  validateRequest({ body: updateSettingsSchema }),
  async (req, res, next) => {
    try {
      const settings = await getOrCreateSettings(req.tenant!.orgId, req.tenant!.storeId!);
      Object.assign(settings, req.body);
      await settings.save();

      await recordAuditLog({
        organizationId: req.tenant!.orgId,
        storeId: req.tenant!.storeId,
        actorUserId: req.tenant!.userId,
        action: "STORE_SETTINGS_UPDATED",
        targetType: "StoreSettings",
        targetId: settings._id.toString(),
        requestId: req.requestId,
      });

      return sendSuccess(res, { settings });
    } catch (err) {
      next(err);
    }
  }
);

storeProfileRouter.post(
  "/uploads/image",
  requirePermission("store:profile:write"),
  upload.single("file"),
  async (req, res, next) => {
    try {
      if (!req.file) throw new ValidationError("Image file is required");
      const stored = await storageProvider.putImage({
        buffer: req.file.buffer,
        mimeType: req.file.mimetype,
        folder: `orgs/${req.tenant!.orgId}/stores/${req.tenant!.storeId}`,
      });
      return sendSuccess(res, { file: stored }, 201);
    } catch (err) {
      next(err);
    }
  }
);

export { scopeFilter };
