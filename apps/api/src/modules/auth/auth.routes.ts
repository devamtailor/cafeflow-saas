import { Router, type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import { loginSchema, registerSchema } from "@cafeflow/contracts";
import { env } from "../../config/env.js";
import { ForbiddenError } from "../../shared/errors.js";
import { validateRequest } from "../../middleware/validateRequest.js";
import { authRateLimiter } from "../../middleware/rateLimit.js";
import { authenticate } from "../../middleware/authenticate.js";
import { sendSuccess } from "../../shared/response.js";
import * as authService from "./auth.service.js";
import { UserModel } from "../users/user.model.js";

export const authRouter = Router();

const allowedOrigins = env.CORS_ALLOWED_ORIGINS.split(",")
  .map((o) => o.trim())
  .filter(Boolean);

function verifyCsrfOrigin(req: Request, _res: Response, next: NextFunction) {
  const origin = req.header("origin");
  if (origin && !allowedOrigins.includes(origin)) {
    return next(new ForbiddenError("Cross-site request origin not permitted", "CSRF_ORIGIN_MISMATCH"));
  }
  return next();
}

authRouter.post(
  "/register",
  authRateLimiter,
  validateRequest({ body: registerSchema }),
  async (req, res, next) => {
    try {
      const data = await authService.registerUser(req.body);
      return sendSuccess(res, data, 201);
    } catch (err) {
      next(err);
    }
  }
);

authRouter.post(
  "/verify-email",
  validateRequest({ body: z.object({ token: z.string().min(10) }) }),
  async (req, res, next) => {
    try {
      const data = await authService.verifyEmail(req.body.token);
      return sendSuccess(res, data);
    } catch (err) {
      next(err);
    }
  }
);

authRouter.post(
  "/login",
  authRateLimiter,
  validateRequest({ body: loginSchema }),
  async (req, res, next) => {
    try {
      const result = await authService.loginUser(req.body, {
        userAgent: req.header("user-agent") || "",
        ipAddress: req.ip || "",
      });
      res.cookie(
        authService.REFRESH_COOKIE_NAME,
        result.refreshToken,
        authService.getRefreshCookieOptions()
      );
      return sendSuccess(res, { accessToken: result.accessToken, user: result.user });
    } catch (err) {
      next(err);
    }
  }
);

authRouter.post("/refresh", verifyCsrfOrigin, async (req, res, next) => {
  try {
    const rawCookie = req.cookies?.[authService.REFRESH_COOKIE_NAME];
    const result = await authService.refreshSession(rawCookie, {
      userAgent: req.header("user-agent") || "",
      ipAddress: req.ip || "",
      requestId: req.requestId,
    });
    res.cookie(
      authService.REFRESH_COOKIE_NAME,
      result.refreshToken,
      authService.getRefreshCookieOptions()
    );
    return sendSuccess(res, { accessToken: result.accessToken });
  } catch (err) {
    next(err);
  }
});

authRouter.post("/logout", verifyCsrfOrigin, async (req, res, next) => {
  try {
    const rawCookie = req.cookies?.[authService.REFRESH_COOKIE_NAME];
    await authService.logoutSession(rawCookie, req.auth?.sessionId);
    res.clearCookie(authService.REFRESH_COOKIE_NAME, { path: "/api/v1/auth" });
    return sendSuccess(res, { loggedOut: true });
  } catch (err) {
    next(err);
  }
});

authRouter.post(
  "/forgot-password",
  authRateLimiter,
  validateRequest({ body: z.object({ email: z.string().email() }) }),
  async (req, res, next) => {
    try {
      const data = await authService.requestPasswordReset(req.body.email);
      return sendSuccess(res, data);
    } catch (err) {
      next(err);
    }
  }
);

authRouter.post(
  "/reset-password",
  authRateLimiter,
  validateRequest({
    body: z.object({ token: z.string().min(10), newPassword: z.string().min(8).max(128) }),
  }),
  async (req, res, next) => {
    try {
      const data = await authService.resetPassword(req.body.token, req.body.newPassword);
      return sendSuccess(res, data);
    } catch (err) {
      next(err);
    }
  }
);

export const meRouter = Router();

meRouter.get("/", authenticate, async (req, res, next) => {
  try {
    const user = await UserModel.findById(req.auth!.userId)
      .select("_id fullName email phone emailVerifiedAt isPlatformAdmin status createdAt")
      .lean();
    return sendSuccess(res, { user });
  } catch (err) {
    next(err);
  }
});

meRouter.get("/workspaces", authenticate, async (req, res, next) => {
  try {
    const workspaces = await authService.listUserWorkspaces(req.auth!.userId);
    return sendSuccess(res, { workspaces });
  } catch (err) {
    next(err);
  }
});

meRouter.get("/sessions", authenticate, async (req, res, next) => {
  try {
    const sessions = await authService.listActiveSessions(req.auth!.userId);
    return sendSuccess(res, { sessions });
  } catch (err) {
    next(err);
  }
});

meRouter.delete("/sessions/:sessionId", authenticate, async (req, res, next) => {
  try {
    const data = await authService.revokeUserSession(req.auth!.userId, String(req.params.sessionId || ""));
    return sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
});
