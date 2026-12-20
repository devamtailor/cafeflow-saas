import { Router } from "express";
import mongoose from "mongoose";
import { z } from "zod";
import { DIETARY_TAGS, slugSchema } from "@cafeflow/contracts";
import { authenticate } from "../../middleware/authenticate.js";
import { resolveTenantContext } from "../../middleware/resolveTenantContext.js";
import { requirePermission } from "../../middleware/requirePermission.js";
import { validateRequest } from "../../middleware/validateRequest.js";
import { scopeFilter } from "../../database/scope.js";
import { sendSuccess } from "../../shared/response.js";
import { NotFoundError } from "../../shared/errors.js";
import { CategoryModel, DiscountModel, ProductModel, TaxModel } from "./menu.model.js";

export const menuRouter = Router({ mergeParams: true });

menuRouter.use(authenticate, resolveTenantContext({ requireStore: true }));

/* ---------------- CATEGORIES ---------------- */
menuRouter.get("/categories", requirePermission("menu:read"), async (req, res, next) => {
  try {
    const categories = await CategoryModel.find(scopeFilter(req.tenant!, { deletedAt: null }))
      .sort({ sortOrder: 1, name: 1 })
      .lean();
    return sendSuccess(res, { categories });
  } catch (err) {
    next(err);
  }
});

menuRouter.post(
  "/categories",
  requirePermission("menu:write"),
  validateRequest({
    body: z.object({
      name: z.string().trim().min(1).max(60),
      slug: slugSchema,
      sortOrder: z.number().int().default(0),
      isVisible: z.boolean().default(true),
    }),
  }),
  async (req, res, next) => {
    try {
      const category = await CategoryModel.create(scopeFilter(req.tenant!, req.body));
      return sendSuccess(res, { category }, 201);
    } catch (err) {
      next(err);
    }
  }
);

menuRouter.patch(
  "/categories/:categoryId",
  requirePermission("menu:write"),
  validateRequest({
    body: z.object({
      name: z.string().trim().min(1).max(60).optional(),
      sortOrder: z.number().int().optional(),
      isVisible: z.boolean().optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const category = await CategoryModel.findOneAndUpdate(
        scopeFilter(req.tenant!, { _id: String(req.params.categoryId), deletedAt: null }),
        { $set: req.body },
        { new: true }
      );
      if (!category) throw new NotFoundError("Category not found");
      return sendSuccess(res, { category });
    } catch (err) {
      next(err);
    }
  }
);

menuRouter.delete("/categories/:categoryId", requirePermission("menu:write"), async (req, res, next) => {
  try {
    const category = await CategoryModel.findOneAndUpdate(
      scopeFilter(req.tenant!, { _id: String(req.params.categoryId), deletedAt: null }),
      { $set: { deletedAt: new Date(), isVisible: false } },
      { new: true }
    );
    if (!category) throw new NotFoundError("Category not found");
    return sendSuccess(res, { archived: true });
  } catch (err) {
    next(err);
  }
});

/* ---------------- PRODUCTS ---------------- */
const createProductSchema = z.object({
  categoryId: z.string().refine((v) => mongoose.Types.ObjectId.isValid(v), "Invalid categoryId"),
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(500).default(""),
  sku: z.string().trim().max(40).default(""),
  basePriceMinor: z.number().int().min(0),
  imageUrl: z.string().trim().max(500).default(""),
  dietaryTags: z.array(z.enum(DIETARY_TAGS)).default(["veg"]),
  prepTimeMins: z.number().int().min(1).max(180).default(10),
  isAvailable: z.boolean().default(true),
  isPublished: z.boolean().default(true),
  variants: z
    .array(z.object({ name: z.string().trim().min(1), priceDeltaMinor: z.number().int() }))
    .default([]),
  addons: z
    .array(z.object({ name: z.string().trim().min(1), priceMinor: z.number().int().min(0) }))
    .default([]),
});

menuRouter.get("/products", requirePermission("menu:read"), async (req, res, next) => {
  try {
    const products = await ProductModel.find(scopeFilter(req.tenant!, { deletedAt: null }))
      .populate("categoryId", "name slug")
      .sort({ createdAt: -1 })
      .lean();
    return sendSuccess(res, { products });
  } catch (err) {
    next(err);
  }
});

menuRouter.post(
  "/products",
  requirePermission("menu:write"),
  validateRequest({ body: createProductSchema }),
  async (req, res, next) => {
    try {
      // Cross-document ownership validation: category MUST belong to same org + store!
      const cat = await CategoryModel.findOne(
        scopeFilter(req.tenant!, { _id: req.body.categoryId, deletedAt: null })
      ).lean();
      if (!cat) throw new NotFoundError("Category not found in this store");

      const product = await ProductModel.create(scopeFilter(req.tenant!, req.body));
      return sendSuccess(res, { product }, 201);
    } catch (err) {
      next(err);
    }
  }
);

menuRouter.patch(
  "/products/:productId",
  requirePermission("menu:write"),
  validateRequest({ body: createProductSchema.partial() }),
  async (req, res, next) => {
    try {
      if (req.body.categoryId) {
        const cat = await CategoryModel.findOne(
          scopeFilter(req.tenant!, { _id: req.body.categoryId, deletedAt: null })
        ).lean();
        if (!cat) throw new NotFoundError("Category not found in this store");
      }
      const product = await ProductModel.findOneAndUpdate(
        scopeFilter(req.tenant!, { _id: String(req.params.productId), deletedAt: null }),
        { $set: req.body },
        { new: true }
      );
      if (!product) throw new NotFoundError("Product not found");
      return sendSuccess(res, { product });
    } catch (err) {
      next(err);
    }
  }
);

menuRouter.delete("/products/:productId", requirePermission("menu:write"), async (req, res, next) => {
  try {
    const product = await ProductModel.findOneAndUpdate(
      scopeFilter(req.tenant!, { _id: String(req.params.productId), deletedAt: null }),
      { $set: { deletedAt: new Date(), isPublished: false, isAvailable: false } },
      { new: true }
    );
    if (!product) throw new NotFoundError("Product not found");
    return sendSuccess(res, { archived: true });
  } catch (err) {
    next(err);
  }
});

/* ---------------- TAXES & DISCOUNTS ---------------- */
menuRouter.get("/taxes", requirePermission("menu:read"), async (req, res, next) => {
  try {
    const taxes = await TaxModel.find(scopeFilter(req.tenant!)).lean();
    return sendSuccess(res, { taxes });
  } catch (err) {
    next(err);
  }
});

menuRouter.post(
  "/taxes",
  requirePermission("store:settings:write"),
  validateRequest({
    body: z.object({
      name: z.string().trim().min(1).max(60),
      rateBps: z.number().int().min(0).max(5000),
      inclusive: z.boolean().default(false),
      isActive: z.boolean().default(true),
    }),
  }),
  async (req, res, next) => {
    try {
      const tax = await TaxModel.create(scopeFilter(req.tenant!, req.body));
      return sendSuccess(res, { tax }, 201);
    } catch (err) {
      next(err);
    }
  }
);

menuRouter.get("/discounts", requirePermission("menu:read"), async (req, res, next) => {
  try {
    const discounts = await DiscountModel.find(scopeFilter(req.tenant!)).lean();
    return sendSuccess(res, { discounts });
  } catch (err) {
    next(err);
  }
});

menuRouter.post(
  "/discounts",
  requirePermission("menu:write"),
  validateRequest({
    body: z.object({
      code: z.string().trim().toUpperCase().min(2).max(24),
      type: z.enum(["fixed_minor", "percent_bps"]),
      value: z.number().int().min(1),
      minOrderMinor: z.number().int().min(0).default(0),
      maxDiscountMinor: z.number().int().min(1).nullable().default(null),
      isActive: z.boolean().default(true),
    }),
  }),
  async (req, res, next) => {
    try {
      const discount = await DiscountModel.create(scopeFilter(req.tenant!, req.body));
      return sendSuccess(res, { discount }, 201);
    } catch (err) {
      next(err);
    }
  }
);
