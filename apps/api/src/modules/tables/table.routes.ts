import crypto from "node:crypto";
import { Router } from "express";
import QRCode from "qrcode";
import { z } from "zod";
import { authenticate } from "../../middleware/authenticate.js";
import { resolveTenantContext } from "../../middleware/resolveTenantContext.js";
import { requirePermission } from "../../middleware/requirePermission.js";
import { validateRequest } from "../../middleware/validateRequest.js";
import { scopeFilter } from "../../database/scope.js";
import { env } from "../../config/env.js";
import { sendSuccess } from "../../shared/response.js";
import { NotFoundError } from "../../shared/errors.js";
import { QrCodeModel, TableModel } from "./table.model.js";
import { StoreModel } from "../stores/store.model.js";

export const tableRouter = Router({ mergeParams: true });
tableRouter.use(authenticate, resolveTenantContext({ requireStore: true }));

function buildQrUrl(storeSlug: string, qrToken: string): string {
  const base = env.APP_PUBLIC_URL.replace(/\/+$/, "");
  return `${base}/s/${encodeURIComponent(storeSlug)}?qr=${encodeURIComponent(qrToken)}`;
}

async function generateQrImage(url: string): Promise<string> {
  return QRCode.toDataURL(url, { width: 280, margin: 2, color: { dark: "#1C1917", light: "#FFFFFF" } });
}

tableRouter.get("/tables", requirePermission("table:read"), async (req, res, next) => {
  try {
    const [store, tables, qrCodes] = await Promise.all([
      StoreModel.findById(req.tenant!.storeId).select("slug").lean(),
      TableModel.find(scopeFilter(req.tenant!)).sort({ tableCode: 1 }).lean(),
      QrCodeModel.find(scopeFilter(req.tenant!, { isActive: true })).lean(),
    ]);
    const qrByTable = new Map(qrCodes.map((q) => [q.tableId.toString(), q]));

    const enriched = await Promise.all(
      tables.map(async (t) => {
        const qr = qrByTable.get(t._id.toString());
        const qrUrl = qr && store ? buildQrUrl(store.slug, qr.token) : null;
        const qrDataUrl = qrUrl ? await generateQrImage(qrUrl) : null;
        return {
          ...t,
          qrToken: qr?.token || null,
          qrUrl,
          qrDataUrl,
        };
      })
    );

    return sendSuccess(res, { tables: enriched, storeSlug: store?.slug || "" });
  } catch (err) {
    next(err);
  }
});

tableRouter.post(
  "/tables",
  requirePermission("table:manage"),
  validateRequest({
    body: z.object({
      tableCode: z.string().trim().toUpperCase().min(1).max(20).regex(/^[A-Z0-9-]+$/),
      label: z.string().trim().max(80).default(""),
      zone: z.string().trim().max(60).default("Main Floor"),
      capacity: z.number().int().min(1).max(30).default(4),
    }),
  }),
  async (req, res, next) => {
    try {
      const store = await StoreModel.findById(req.tenant!.storeId).select("slug").lean();
      if (!store) throw new NotFoundError("Store not found");

      const table = await TableModel.create(scopeFilter(req.tenant!, req.body));
      const token = `qr_${crypto.randomBytes(18).toString("base64url")}`;
      await QrCodeModel.create(
        scopeFilter(req.tenant!, {
          tableId: table._id,
          token,
          isActive: true,
          createdBy: req.tenant!.userId,
        })
      );

      const qrUrl = buildQrUrl(store.slug, token);
      const qrDataUrl = await generateQrImage(qrUrl);

      return sendSuccess(
        res,
        { table: { ...table.toObject(), qrToken: token, qrUrl, qrDataUrl } },
        201
      );
    } catch (err) {
      next(err);
    }
  }
);

tableRouter.patch(
  "/tables/:tableId",
  requirePermission("table:manage"),
  validateRequest({
    body: z.object({
      label: z.string().trim().max(80).optional(),
      zone: z.string().trim().max(60).optional(),
      capacity: z.number().int().min(1).max(30).optional(),
      status: z.enum(["available", "occupied", "inactive"]).optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const table = await TableModel.findOneAndUpdate(
        scopeFilter(req.tenant!, { _id: String(req.params.tableId) }),
        { $set: req.body },
        { new: true }
      );
      if (!table) throw new NotFoundError("Table not found");
      return sendSuccess(res, { table });
    } catch (err) {
      next(err);
    }
  }
);

tableRouter.post(
  "/tables/:tableId/qr/rotate",
  requirePermission("table:manage"),
  async (req, res, next) => {
    try {
      const table = await TableModel.findOne(
        scopeFilter(req.tenant!, { _id: String(req.params.tableId) })
      ).lean();
      if (!table) throw new NotFoundError("Table not found");

      const store = await StoreModel.findById(req.tenant!.storeId).select("slug").lean();
      if (!store) throw new NotFoundError("Store not found");

      await QrCodeModel.updateMany(
        scopeFilter(req.tenant!, { tableId: table._id, isActive: true }),
        { $set: { isActive: false, rotatedAt: new Date() } }
      );

      const newToken = `qr_${crypto.randomBytes(18).toString("base64url")}`;
      await QrCodeModel.create(
        scopeFilter(req.tenant!, {
          tableId: table._id,
          token: newToken,
          isActive: true,
          createdBy: req.tenant!.userId,
        })
      );

      const qrUrl = buildQrUrl(store.slug, newToken);
      const qrDataUrl = await generateQrImage(qrUrl);

      return sendSuccess(res, { tableId: table._id, qrToken: newToken, qrUrl, qrDataUrl });
    } catch (err) {
      next(err);
    }
  }
);
