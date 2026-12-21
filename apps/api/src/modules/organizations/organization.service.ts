import crypto from "node:crypto";
import mongoose from "mongoose";
import type { RoleKey } from "@cafeflow/contracts";
import type { TenantContext } from "../../types/express.js";
import { withTransaction } from "../../database/transaction.js";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../../shared/errors.js";
import { OrganizationModel } from "./organization.model.js";
import { StoreModel } from "../stores/store.model.js";
import { OrganizationMembershipModel, StoreMembershipModel } from "../memberships/membership.model.js";
import { InvitationModel } from "../invitations/invitation.model.js";
import { AuditLogModel, recordAuditLog } from "../auditLogs/auditLog.model.js";
import { emailProvider } from "../../jobs/queue.js";
import { env } from "../../config/env.js";

function sha256(val: string) {
  return crypto.createHash("sha256").update(val).digest("hex");
}

export async function createOrganizationWithInitialStore(
  userId: string,
  input: {
    name: string;
    slug: string;
    defaultCurrency: string;
    timezone: string;
    initialStore: { name: string; code: string; slug: string };
  },
  requestId: string
) {
  return withTransaction(async (session) => {
    const opts = session ? { session } : {};
    const existingOrg = await OrganizationModel.findOne({ slug: input.slug }, null, opts);
    if (existingOrg) throw new ConflictError("Organization slug already taken");

    const existingStore = await StoreModel.findOne({ slug: input.initialStore.slug }, null, opts);
    if (existingStore) throw new ConflictError("Store slug already taken");

    const [org] = await OrganizationModel.create(
      [
        {
          name: input.name,
          slug: input.slug,
          defaultCurrency: input.defaultCurrency,
          timezone: input.timezone,
          createdBy: new mongoose.Types.ObjectId(userId),
        },
      ],
      opts
    );

    const [store] = await StoreModel.create(
      [
        {
          organizationId: org!._id,
          name: input.initialStore.name,
          code: input.initialStore.code,
          slug: input.initialStore.slug,
          currency: input.defaultCurrency,
          timezone: input.timezone,
        },
      ],
      opts
    );

    await OrganizationMembershipModel.create(
      [
        {
          organizationId: org!._id,
          userId: new mongoose.Types.ObjectId(userId),
          roleKey: "org_owner",
          status: "active",
        },
      ],
      opts
    );

    await recordAuditLog({
      organizationId: org!._id.toString(),
      storeId: store!._id.toString(),
      actorUserId: userId,
      action: "ORG_CREATED",
      targetType: "Organization",
      targetId: org!._id.toString(),
      afterDiff: { name: org!.name, slug: org!.slug, initialStoreSlug: store!.slug },
      requestId,
    });

    return { organization: org!, initialStore: store! };
  });
}

export async function getOrganization(ctx: TenantContext) {
  const org = await OrganizationModel.findById(ctx.orgId).lean();
  if (!org) throw new NotFoundError("Organization not found");
  return org;
}

export async function updateOrganization(
  ctx: TenantContext,
  input: { name?: string; legalName?: string; timezone?: string; defaultCurrency?: string },
  requestId: string
) {
  const org = await OrganizationModel.findById(ctx.orgId);
  if (!org) throw new NotFoundError("Organization not found");
  const before = { name: org.name, legalName: org.legalName, timezone: org.timezone };
  if (input.name !== undefined) org.name = input.name;
  if (input.legalName !== undefined) org.legalName = input.legalName;
  if (input.timezone !== undefined) org.timezone = input.timezone;
  if (input.defaultCurrency !== undefined) org.defaultCurrency = input.defaultCurrency;
  await org.save();

  await recordAuditLog({
    organizationId: ctx.orgId,
    actorUserId: ctx.userId,
    action: "ORG_UPDATED",
    targetType: "Organization",
    targetId: ctx.orgId,
    beforeDiff: before,
    afterDiff: { name: org.name, legalName: org.legalName, timezone: org.timezone },
    requestId,
  });
  return org;
}

export async function listOrganizationMembers(ctx: TenantContext) {
  const [members, storeAssignments] = await Promise.all([
    OrganizationMembershipModel.find({ organizationId: ctx.orgId })
      .populate("userId", "fullName email status")
      .sort({ createdAt: -1 })
      .lean(),
    StoreMembershipModel.find({ organizationId: ctx.orgId })
      .populate("storeId", "name code slug")
      .lean(),
  ]);
  return { members, storeAssignments };
}

export async function createInvitation(
  ctx: TenantContext,
  input: { email: string; roleKey: RoleKey; storeIds: string[] },
  requestId: string
) {
  if (input.roleKey === "platform_admin" || input.roleKey === "org_owner") {
    throw new ForbiddenError("Cannot invite users directly as platform_admin or org_owner");
  }

  // Validate all requested storeIds belong to ctx.orgId!
  const validatedStoreIds: mongoose.Types.ObjectId[] = [];
  if (input.storeIds.length > 0) {
    const stores = await StoreModel.find({
      _id: { $in: input.storeIds },
      organizationId: ctx.orgId,
    }).lean();
    if (stores.length !== input.storeIds.length) {
      throw new ValidationError("One or more storeIds do not belong to this organization");
    }
    for (const s of stores) validatedStoreIds.push(s._id as mongoose.Types.ObjectId);
  }

  const rawToken = crypto.randomBytes(32).toString("hex");
  const invitation = await InvitationModel.create({
    organizationId: new mongoose.Types.ObjectId(ctx.orgId),
    storeIds: validatedStoreIds,
    email: input.email.trim().toLowerCase(),
    roleKey: input.roleKey,
    tokenHash: sha256(rawToken),
    expiresAt: new Date(Date.now() + 72 * 60 * 60 * 1000),
    invitedBy: new mongoose.Types.ObjectId(ctx.userId),
  });

  await emailProvider.send({
    to: invitation.email,
    subject: "You have been invited to CafeFlow",
    text: `Invitation token: ${rawToken}`,
  });

  await recordAuditLog({
    organizationId: ctx.orgId,
    actorUserId: ctx.userId,
    action: "MEMBER_INVITED",
    targetType: "Invitation",
    targetId: invitation._id.toString(),
    afterDiff: { email: invitation.email, roleKey: invitation.roleKey, storeCount: validatedStoreIds.length },
    requestId,
  });

  return {
    invitation: {
      id: invitation._id.toString(),
      email: invitation.email,
      roleKey: invitation.roleKey,
      expiresAt: invitation.expiresAt,
    },
    ...(env.NODE_ENV !== "production" ? { devInviteToken: rawToken } : {}),
  };
}

export async function acceptInvitation(userId: string, userEmail: string, rawToken: string, requestId: string) {
  const invite = await InvitationModel.findOne({ tokenHash: sha256(rawToken.trim()) });
  if (!invite || invite.revokedAt || invite.acceptedAt || invite.expiresAt < new Date()) {
    throw new ValidationError("Invitation is invalid, revoked, already accepted, or expired");
  }
  if (invite.email.toLowerCase() !== userEmail.toLowerCase()) {
    throw new ForbiddenError("This invitation was issued for a different email address");
  }

  return withTransaction(async (session) => {
    const opts = session ? { session } : {};
    await OrganizationMembershipModel.updateOne(
      { organizationId: invite.organizationId, userId: new mongoose.Types.ObjectId(userId) },
      {
        $set: {
          roleKey: invite.roleKey,
          status: "active",
          invitedBy: invite.invitedBy,
        },
      },
      { upsert: true, ...opts }
    );

    for (const storeId of invite.storeIds) {
      await StoreMembershipModel.updateOne(
        {
          organizationId: invite.organizationId,
          storeId,
          userId: new mongoose.Types.ObjectId(userId),
        },
        { $set: { roleKey: invite.roleKey, status: "active" } },
        { upsert: true, ...opts }
      );
    }

    invite.acceptedAt = new Date();
    await invite.save(opts);

    await recordAuditLog({
      organizationId: invite.organizationId.toString(),
      actorUserId: userId,
      action: "INVITATION_ACCEPTED",
      targetType: "Invitation",
      targetId: invite._id.toString(),
      afterDiff: { roleKey: invite.roleKey },
      requestId,
    });

    return {
      accepted: true,
      organizationId: invite.organizationId.toString(),
      roleKey: invite.roleKey,
    };
  });
}

export async function updateMemberStatusOrRole(
  ctx: TenantContext,
  memberId: string,
  input: { roleKey?: RoleKey; status?: "active" | "suspended" },
  requestId: string
) {
  const membership = await OrganizationMembershipModel.findOne({
    _id: memberId,
    organizationId: ctx.orgId,
  });
  if (!membership) throw new NotFoundError("Member not found in this organization");
  if (membership.userId.toString() === ctx.userId) {
    throw new ForbiddenError("Cannot modify your own organization membership");
  }
  if (membership.roleKey === "org_owner") {
    throw new ForbiddenError("Cannot modify or suspend organization owner");
  }
  if (input.roleKey === "platform_admin" || input.roleKey === "org_owner") {
    throw new ForbiddenError("Cannot assign platform_admin or org_owner role");
  }

  const before = { roleKey: membership.roleKey, status: membership.status };
  if (input.roleKey) membership.roleKey = input.roleKey;
  if (input.status) membership.status = input.status;
  await membership.save();

  await recordAuditLog({
    organizationId: ctx.orgId,
    actorUserId: ctx.userId,
    action: "MEMBER_UPDATED",
    targetType: "OrganizationMembership",
    targetId: membership._id.toString(),
    beforeDiff: before,
    afterDiff: { roleKey: membership.roleKey, status: membership.status },
    requestId,
  });

  return membership;
}

export async function listAuditLogs(ctx: TenantContext, limit = 50) {
  return AuditLogModel.find({ organizationId: ctx.orgId })
    .sort({ createdAt: -1 })
    .limit(Math.min(limit, 200))
    .lean();
}
