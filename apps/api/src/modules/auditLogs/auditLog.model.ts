import mongoose, { Schema, type Document } from "mongoose";

export interface IAuditLog extends Document {
  organizationId?: mongoose.Types.ObjectId | null;
  storeId?: mongoose.Types.ObjectId | null;
  actorUserId?: mongoose.Types.ObjectId | null;
  action: string;
  targetType: string;
  targetId?: string;
  beforeDiff?: Record<string, unknown> | null;
  afterDiff?: Record<string, unknown> | null;
  ipAddress?: string;
  requestId?: string;
  createdAt: Date;
}

const auditLogSchema = new Schema<IAuditLog>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization", default: null },
    storeId: { type: Schema.Types.ObjectId, ref: "Store", default: null },
    actorUserId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    action: { type: String, required: true },
    targetType: { type: String, required: true },
    targetId: { type: String, default: "" },
    beforeDiff: { type: Schema.Types.Mixed, default: null },
    afterDiff: { type: Schema.Types.Mixed, default: null },
    ipAddress: { type: String, default: "" },
    requestId: { type: String, default: "" },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

auditLogSchema.index({ organizationId: 1, createdAt: -1 });
auditLogSchema.index({ organizationId: 1, storeId: 1, action: 1 });

export const AuditLogModel = mongoose.model<IAuditLog>("AuditLog", auditLogSchema);

export async function recordAuditLog(params: {
  organizationId?: string | null;
  storeId?: string | null;
  actorUserId?: string | null;
  action: string;
  targetType: string;
  targetId?: string;
  beforeDiff?: Record<string, unknown> | null;
  afterDiff?: Record<string, unknown> | null;
  ipAddress?: string;
  requestId?: string;
}) {
  await AuditLogModel.create({
    organizationId: params.organizationId ? new mongoose.Types.ObjectId(params.organizationId) : null,
    storeId: params.storeId ? new mongoose.Types.ObjectId(params.storeId) : null,
    actorUserId: params.actorUserId ? new mongoose.Types.ObjectId(params.actorUserId) : null,
    action: params.action,
    targetType: params.targetType,
    targetId: params.targetId || "",
    beforeDiff: params.beforeDiff || null,
    afterDiff: params.afterDiff || null,
    ipAddress: params.ipAddress || "",
    requestId: params.requestId || "",
  });
}
