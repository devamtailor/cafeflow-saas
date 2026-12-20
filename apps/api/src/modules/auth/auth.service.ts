import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { env } from "../../config/env.js";
import { emailProvider } from "../../jobs/queue.js";
import { ConflictError, NotFoundError, UnauthorizedError, ValidationError } from "../../shared/errors.js";
import { UserModel } from "../users/user.model.js";
import { SessionModel } from "./session.model.js";
import { OrganizationMembershipModel, StoreMembershipModel } from "../memberships/membership.model.js";
import { OrganizationModel } from "../organizations/organization.model.js";
import { StoreModel } from "../stores/store.model.js";
import { recordAuditLog } from "../auditLogs/auditLog.model.js";

export const REFRESH_COOKIE_NAME = "cafeflow_refresh";

function sha256(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function signAccessToken(user: { _id: unknown; email: string; isPlatformAdmin: boolean }, sessionId: string) {
  return jwt.sign(
    {
      sub: String(user._id),
      sid: sessionId,
      email: user.email,
      isPlatformAdmin: Boolean(user.isPlatformAdmin),
    },
    env.JWT_ACCESS_SECRET,
    { expiresIn: env.JWT_ACCESS_TTL as jwt.SignOptions["expiresIn"] }
  );
}

export function getRefreshCookieOptions() {
  return {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: "strict" as const,
    path: "/api/v1/auth",
    maxAge: env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
  };
}

export async function registerUser(input: {
  fullName: string;
  email: string;
  password: string;
  phone?: string;
}) {
  const email = input.email.trim().toLowerCase();
  const existing = await UserModel.findOne({ email }).lean();
  if (existing) {
    throw new ConflictError("An account with this email already exists", "EMAIL_TAKEN");
  }

  const passwordHash = await bcrypt.hash(input.password, 12);
  const rawVerifyToken = crypto.randomBytes(32).toString("hex");

  const user = await UserModel.create({
    fullName: input.fullName.trim(),
    email,
    phone: input.phone || "",
    passwordHash,
    emailVerifyTokenHash: sha256(rawVerifyToken),
    // In non-production dev/test, we still emit verification token so verify-email can be tested end-to-end
    emailVerifiedAt: null,
  });

  await emailProvider.send({
    to: user.email,
    subject: "Verify your CafeFlow email",
    text: `Verification token: ${rawVerifyToken}`,
  });

  return {
    user: {
      id: user._id.toString(),
      fullName: user.fullName,
      email: user.email,
      emailVerified: false,
      isPlatformAdmin: false,
    },
    ...(env.NODE_ENV !== "production" ? { devVerificationToken: rawVerifyToken } : {}),
  };
}

export async function verifyEmail(token: string) {
  const hash = sha256(token.trim());
  const user = await UserModel.findOne({ emailVerifyTokenHash: hash }).select("+emailVerifyTokenHash");
  if (!user) {
    throw new ValidationError("Invalid or expired email verification token");
  }
  user.emailVerifiedAt = new Date();
  user.emailVerifyTokenHash = null;
  await user.save();
  return { verified: true, email: user.email };
}

export async function loginUser(
  input: { email: string; password: string },
  meta: { userAgent: string; ipAddress: string }
) {
  const email = input.email.trim().toLowerCase();
  const user = await UserModel.findOne({ email }).select("+passwordHash");
  if (!user || !(await bcrypt.compare(input.password, user.passwordHash))) {
    throw new UnauthorizedError("Invalid email or password", "INVALID_CREDENTIALS");
  }
  if (user.status !== "active") {
    throw new UnauthorizedError("Account is suspended", "ACCOUNT_SUSPENDED");
  }

  const rawRefresh = crypto.randomBytes(48).toString("base64url");
  const tokenFamilyId = crypto.randomUUID();
  const expiresAt = new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);

  const session = await SessionModel.create({
    userId: user._id,
    tokenFamilyId,
    refreshTokenHash: sha256(rawRefresh),
    userAgent: meta.userAgent,
    ipAddress: meta.ipAddress,
    expiresAt,
  });

  user.lastLoginAt = new Date();
  await user.save();

  const accessToken = signAccessToken(user, session._id.toString());
  return {
    accessToken,
    refreshToken: rawRefresh,
    user: {
      id: user._id.toString(),
      fullName: user.fullName,
      email: user.email,
      emailVerified: Boolean(user.emailVerifiedAt),
      isPlatformAdmin: Boolean(user.isPlatformAdmin),
    },
  };
}

export async function refreshSession(
  rawRefresh: string | undefined,
  meta: { userAgent: string; ipAddress: string; requestId: string }
) {
  if (!rawRefresh) {
    throw new UnauthorizedError("Refresh token missing", "REFRESH_MISSING");
  }

  const hash = sha256(rawRefresh);
  const existing = await SessionModel.findOne({ refreshTokenHash: hash });
  if (!existing) {
    throw new UnauthorizedError("Invalid refresh token", "REFRESH_INVALID");
  }

  // REUSE DETECTION: If this token was already rotated/revoked, revoke the entire token family!
  if (existing.revokedAt) {
    await SessionModel.updateMany(
      { tokenFamilyId: existing.tokenFamilyId, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );
    await recordAuditLog({
      actorUserId: existing.userId.toString(),
      action: "SECURITY_REFRESH_REUSE",
      targetType: "Session",
      targetId: existing.tokenFamilyId,
      ipAddress: meta.ipAddress,
      requestId: meta.requestId,
    });
    throw new UnauthorizedError("Refresh token reuse detected; session family revoked", "REFRESH_REUSE");
  }

  if (existing.expiresAt < new Date()) {
    throw new UnauthorizedError("Refresh session expired", "REFRESH_EXPIRED");
  }

  const user = await UserModel.findOne({ _id: existing.userId, status: "active" });
  if (!user) {
    throw new UnauthorizedError("User account inactive");
  }

  // Rotate token
  existing.revokedAt = new Date();
  await existing.save();

  const nextRawRefresh = crypto.randomBytes(48).toString("base64url");
  const nextSession = await SessionModel.create({
    userId: user._id,
    tokenFamilyId: existing.tokenFamilyId,
    refreshTokenHash: sha256(nextRawRefresh),
    userAgent: meta.userAgent,
    ipAddress: meta.ipAddress,
    expiresAt: new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000),
  });

  const accessToken = signAccessToken(user, nextSession._id.toString());
  return { accessToken, refreshToken: nextRawRefresh };
}

export async function logoutSession(rawRefresh?: string, sessionId?: string) {
  if (rawRefresh) {
    await SessionModel.updateOne(
      { refreshTokenHash: sha256(rawRefresh), revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );
  } else if (sessionId) {
    await SessionModel.updateOne(
      { _id: sessionId, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );
  }
  return { loggedOut: true };
}

export async function requestPasswordReset(email: string) {
  const user = await UserModel.findOne({ email: email.trim().toLowerCase() });
  if (!user) {
    return { message: "If an account exists for that email, a reset link has been sent." };
  }
  const rawToken = crypto.randomBytes(32).toString("hex");
  user.passwordResetTokenHash = sha256(rawToken);
  user.passwordResetExpiresAt = new Date(Date.now() + 30 * 60 * 1000);
  await user.save();

  await emailProvider.send({
    to: user.email,
    subject: "Reset your CafeFlow password",
    text: `Password reset token: ${rawToken}`,
  });

  return {
    message: "If an account exists for that email, a reset link has been sent.",
    ...(env.NODE_ENV !== "production" ? { devResetToken: rawToken } : {}),
  };
}

export async function resetPassword(token: string, newPassword: string) {
  const user = await UserModel.findOne({
    passwordResetTokenHash: sha256(token.trim()),
    passwordResetExpiresAt: { $gt: new Date() },
  }).select("+passwordResetTokenHash +passwordResetExpiresAt");

  if (!user) {
    throw new ValidationError("Invalid or expired password reset token");
  }

  user.passwordHash = await bcrypt.hash(newPassword, 12);
  user.passwordResetTokenHash = null;
  user.passwordResetExpiresAt = null;
  await user.save();

  // Revoke ALL active sessions on password reset
  await SessionModel.updateMany(
    { userId: user._id, revokedAt: null },
    { $set: { revokedAt: new Date() } }
  );

  return { reset: true };
}

export async function listUserWorkspaces(userId: string) {
  const memberships = await OrganizationMembershipModel.find({
    userId,
    status: "active",
  }).lean();

  const orgIds = memberships.map((m) => m.organizationId);
  const [orgs, allStores, storeMemberships] = await Promise.all([
    OrganizationModel.find({ _id: { $in: orgIds }, status: { $ne: "archived" } }).lean(),
    StoreModel.find({ organizationId: { $in: orgIds }, status: { $ne: "archived" } }).lean(),
    StoreMembershipModel.find({ userId, organizationId: { $in: orgIds }, status: "active" }).lean(),
  ]);

  const orgMap = new Map(orgs.map((o) => [o._id.toString(), o]));
  const storeMemberMap = new Map(storeMemberships.map((sm) => [sm.storeId.toString(), sm]));

  return memberships
    .map((m) => {
      const org = orgMap.get(m.organizationId.toString());
      if (!org) return null;
      const isOrgWide = m.roleKey === "org_owner" || m.roleKey === "org_admin";
      const stores = allStores
        .filter((s) => s.organizationId.toString() === org._id.toString())
        .filter((s) => isOrgWide || storeMemberMap.has(s._id.toString()))
        .map((s) => ({
          id: s._id.toString(),
          name: s.name,
          code: s.code,
          slug: s.slug,
          status: s.status,
          roleKey: isOrgWide ? m.roleKey : storeMemberMap.get(s._id.toString())?.roleKey,
        }));

      return {
        id: org._id.toString(),
        name: org.name,
        slug: org.slug,
        roleKey: m.roleKey,
        defaultCurrency: org.defaultCurrency,
        stores,
      };
    })
    .filter(Boolean);
}

export async function listActiveSessions(userId: string) {
  const sessions = await SessionModel.find({
    userId,
    revokedAt: null,
    expiresAt: { $gt: new Date() },
  })
    .select("_id userAgent ipAddress createdAt expiresAt")
    .sort({ createdAt: -1 })
    .lean();
  return sessions;
}

export async function revokeUserSession(userId: string, sessionId: string) {
  const res = await SessionModel.updateOne(
    { _id: sessionId, userId, revokedAt: null },
    { $set: { revokedAt: new Date() } }
  );
  if (res.matchedCount === 0) {
    throw new NotFoundError("Active session not found");
  }
  return { revoked: true };
}
