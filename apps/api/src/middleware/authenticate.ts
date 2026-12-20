import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { UnauthorizedError } from "../shared/errors.js";
import { SessionModel } from "../modules/auth/session.model.js";
import { UserModel } from "../modules/users/user.model.js";

interface AccessTokenPayload {
  sub: string;
  sid: string;
  email: string;
  isPlatformAdmin: boolean;
}

export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  try {
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith("Bearer ") ? authHeader.slice(7).trim() : null;
    if (!token) {
      throw new UnauthorizedError("Missing Bearer access token");
    }

    let payload: AccessTokenPayload;
    try {
      payload = jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessTokenPayload;
    } catch {
      throw new UnauthorizedError("Invalid or expired access token", "TOKEN_INVALID");
    }

    const [session, user] = await Promise.all([
      SessionModel.findOne({ _id: payload.sid, userId: payload.sub, revokedAt: null }).lean(),
      UserModel.findOne({ _id: payload.sub, status: "active" }).select("_id email isPlatformAdmin").lean(),
    ]);

    if (!session || session.expiresAt < new Date()) {
      throw new UnauthorizedError("Session has been revoked or expired", "SESSION_REVOKED");
    }
    if (!user) {
      throw new UnauthorizedError("Account is inactive or not found", "ACCOUNT_INACTIVE");
    }

    req.auth = {
      userId: user._id.toString(),
      sessionId: session._id.toString(),
      email: user.email,
      isPlatformAdmin: Boolean(user.isPlatformAdmin),
    };
    next();
  } catch (err) {
    next(err);
  }
}

export async function optionalAuthenticate(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith("Bearer ")) {
    return next();
  }
  return authenticate(req, res, next);
}
