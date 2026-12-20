import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import path from "node:path";
import { env } from "./config/env.js";
import { requestIdMiddleware } from "./middleware/requestId.js";
import { globalRateLimiter } from "./middleware/rateLimit.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { isDatabaseReady } from "./database/connection.js";
import { sendSuccess } from "./shared/response.js";
import { ForbiddenError } from "./shared/errors.js";
import { authRouter, meRouter } from "./modules/auth/auth.routes.js";
import { orgRouter, invitationRouter } from "./modules/organizations/organization.routes.js";
import { storeProfileRouter } from "./modules/storeProfiles/storeProfile.routes.js";
import { menuRouter } from "./modules/menu/menu.routes.js";
import { tableRouter } from "./modules/tables/table.routes.js";
import { orderRouter } from "./modules/orders/order.routes.js";
import { publicStoreRouter } from "./modules/orders/public.routes.js";
import { kitchenRouter } from "./modules/kitchen/kitchen.routes.js";
import { posRouter } from "./modules/pos/pos.routes.js";
import { paymentRouter, webhookRouter } from "./modules/payments/payment.routes.js";
import { inventoryRouter } from "./modules/inventory/inventory.routes.js";
import { orgReportsRouter, storeReportsRouter } from "./modules/reports/reports.routes.js";
import { orgSubscriptionRouter, platformRouter } from "./modules/subscriptions/subscription.routes.js";

export function createApp() {
  const app = express();

  if (env.TRUST_PROXY_PARSED !== false) {
    app.set("trust proxy", env.TRUST_PROXY_PARSED);
  }

  const allowedOrigins = env.CORS_ALLOWED_ORIGINS.split(",")
    .map((o) => o.trim())
    .filter(Boolean);

  app.use(requestIdMiddleware);
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: "cross-origin" },
    })
  );
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(new ForbiddenError("Cross-site origin not permitted", "CSRF_ORIGIN_MISMATCH"));
      },
      credentials: true,
    })
  );
  app.use(cookieParser());
  app.use(express.json({ limit: "1mb" }));
  app.use(express.urlencoded({ extended: true, limit: "1mb" }));
  app.use(globalRateLimiter);

  app.use("/uploads", express.static(path.resolve(env.UPLOADS_DIR || path.resolve(process.cwd(), "uploads"))));

  const v1 = express.Router();

  v1.get("/health/live", (_req, res) => {
    return sendSuccess(res, {
      status: "ok",
      service: "cafeflow-api",
      uptimeSec: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  });

  v1.get("/health/ready", (_req, res) => {
    const dbReady = isDatabaseReady();
    if (!dbReady) {
      return res.status(503).json({
        success: false,
        error: { code: "NOT_READY", message: "Database connection is not ready" },
      });
    }
    return sendSuccess(res, { status: "ready", database: "connected" });
  });

  v1.get("/openapi.json", (_req, res) => {
    return res.json({
      openapi: "3.1.0",
      info: {
        title: "CafeFlow Multi-Tenant SaaS API",
        version: "1.0.0",
        description: "Multi-tenant cafe & restaurant management REST API (/api/v1)",
      },
      servers: [{ url: "/api/v1" }],
      paths: {
        "/health/live": { get: { summary: "Liveness probe" } },
        "/health/ready": { get: { summary: "Readiness probe" } },
      },
    });
  });

  v1.use("/auth", authRouter);
  v1.use("/me", meRouter);
  v1.use("/orgs", orgRouter);
  v1.use("/orgs/:orgId", orgReportsRouter);
  v1.use("/orgs/:orgId", orgSubscriptionRouter);
  v1.use("/platform", platformRouter);
  v1.use("/orgs/:orgId/stores/:storeId", storeProfileRouter);
  v1.use("/orgs/:orgId/stores/:storeId", menuRouter);
  v1.use("/orgs/:orgId/stores/:storeId", tableRouter);
  v1.use("/orgs/:orgId/stores/:storeId", orderRouter);
  v1.use("/orgs/:orgId/stores/:storeId", kitchenRouter);
  v1.use("/orgs/:orgId/stores/:storeId", posRouter);
  v1.use("/orgs/:orgId/stores/:storeId", paymentRouter);
  v1.use("/orgs/:orgId/stores/:storeId", inventoryRouter);
  v1.use("/orgs/:orgId/stores/:storeId", storeReportsRouter);
  v1.use("/webhooks", webhookRouter);
  v1.use("/public", publicStoreRouter);
  v1.use("/invitations", invitationRouter);

  app.use("/api/v1", v1);

  app.use((_req, res) => {
    return res.status(404).json({
      success: false,
      error: { code: "ROUTE_NOT_FOUND", message: "API route not found" },
    });
  });

  app.use(errorHandler);
  return app;
}
