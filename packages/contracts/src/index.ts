import { z } from "zod";

/* ============================================================================
 * ROLES & PERMISSIONS
 * ========================================================================== */
export const ROLE_KEYS = [
  "platform_admin",
  "org_owner",
  "org_admin",
  "store_manager",
  "cashier",
  "kitchen_staff",
  "waiter",
  "customer",
] as const;

export type RoleKey = (typeof ROLE_KEYS)[number];

export const PERMISSION_KEYS = [
  "platform:manage",
  "org:read",
  "org:update",
  "org:delete",
  "billing:manage",
  "member:read",
  "member:invite",
  "member:manage",
  "audit:read",
  "store:create",
  "store:read",
  "store:manage",
  "store:profile:write",
  "store:settings:write",
  "menu:read",
  "menu:write",
  "table:read",
  "table:manage",
  "order:read",
  "order:create",
  "order:transition",
  "order:cancel",
  "order:serve",
  "kitchen:read",
  "kitchen:operate",
  "pos:operate",
  "payment:record",
  "refund:issue",
  "inventory:read",
  "inventory:manage",
  "customer:read",
  "report:store:read",
  "report:org:read",
  "subscription:read",
  "subscription:manage",
] as const;

export type PermissionKey = (typeof PERMISSION_KEYS)[number];

export const ROLE_PERMISSIONS: Record<RoleKey, readonly PermissionKey[]> = {
  platform_admin: [...PERMISSION_KEYS],
  org_owner: [
    "org:read",
    "org:update",
    "org:delete",
    "billing:manage",
    "member:read",
    "member:invite",
    "member:manage",
    "audit:read",
    "store:create",
    "store:read",
    "store:manage",
    "store:profile:write",
    "store:settings:write",
    "menu:read",
    "menu:write",
    "table:read",
    "table:manage",
    "order:read",
    "order:create",
    "order:transition",
    "order:cancel",
    "order:serve",
    "kitchen:read",
    "kitchen:operate",
    "pos:operate",
    "payment:record",
    "refund:issue",
    "inventory:read",
    "inventory:manage",
    "customer:read",
    "report:store:read",
    "report:org:read",
    "subscription:read",
    "subscription:manage",
  ],
  org_admin: [
    "org:read",
    "org:update",
    "member:read",
    "member:invite",
    "member:manage",
    "audit:read",
    "store:create",
    "store:read",
    "store:manage",
    "store:profile:write",
    "store:settings:write",
    "menu:read",
    "menu:write",
    "table:read",
    "table:manage",
    "order:read",
    "order:create",
    "order:transition",
    "order:cancel",
    "order:serve",
    "kitchen:read",
    "kitchen:operate",
    "pos:operate",
    "payment:record",
    "refund:issue",
    "inventory:read",
    "inventory:manage",
    "customer:read",
    "report:store:read",
    "report:org:read",
    "subscription:read",
  ],
  store_manager: [
    "org:read",
    "store:read",
    "store:profile:write",
    "store:settings:write",
    "member:read",
    "menu:read",
    "menu:write",
    "table:read",
    "table:manage",
    "order:read",
    "order:create",
    "order:transition",
    "order:cancel",
    "order:serve",
    "kitchen:read",
    "kitchen:operate",
    "pos:operate",
    "payment:record",
    "refund:issue",
    "inventory:read",
    "inventory:manage",
    "customer:read",
    "report:store:read",
  ],
  cashier: [
    "org:read",
    "store:read",
    "menu:read",
    "table:read",
    "order:read",
    "order:create",
    "pos:operate",
    "payment:record",
    "customer:read",
  ],
  kitchen_staff: ["org:read", "store:read", "order:read", "kitchen:read", "kitchen:operate"],
  waiter: ["org:read", "store:read", "menu:read", "table:read", "order:read", "order:create", "order:serve"],
  customer: [],
};

/* ============================================================================
 * ORDER, PAYMENT & KITCHEN ENUMS
 * ========================================================================== */
export const ORDER_CHANNELS = ["dine_in", "takeaway", "delivery", "pos"] as const;
export type OrderChannel = (typeof ORDER_CHANNELS)[number];

export const ORDER_STATUSES = [
  "pending",
  "confirmed",
  "preparing",
  "ready",
  "completed",
  "cancelled",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const ORDER_STATUS_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  pending: ["confirmed", "preparing", "cancelled"],
  confirmed: ["preparing", "cancelled"],
  preparing: ["ready", "cancelled"],
  ready: ["completed", "cancelled"],
  completed: [],
  cancelled: [],
};

export const PAYMENT_STATUSES = ["unpaid", "partially_paid", "paid", "refunded", "failed"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const PAYMENT_METHODS = ["cash", "cod", "pay_at_counter", "card_pos", "online"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const KITCHEN_TICKET_STATUSES = ["queued", "preparing", "ready", "bumped"] as const;
export type KitchenTicketStatus = (typeof KITCHEN_TICKET_STATUSES)[number];

export const DIETARY_TAGS = ["veg", "vegan", "egg", "non_veg", "gluten_free"] as const;
export type DietaryTag = (typeof DIETARY_TAGS)[number];

export const SUBSCRIPTION_STATUSES = [
  "trial",
  "active",
  "past_due",
  "grace_period",
  "cancelled",
  "expired",
] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

/* ============================================================================
 * SHARED ZOD SCHEMAS
 * ========================================================================== */
export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(2)
  .max(50)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug must use lowercase letters, digits, and hyphens");

export const hexColorSchema = z
  .string()
  .trim()
  .regex(/^#[0-9A-Fa-f]{6}$/, "Must be a valid 6-digit hex color");

export const registerSchema = z.object({
  fullName: z.string().trim().min(2).max(80),
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(8).max(128),
  phone: z.string().trim().max(30).optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(1),
});

export const createOrgSchema = z.object({
  name: z.string().trim().min(2).max(100),
  slug: slugSchema,
  defaultCurrency: z.string().trim().toUpperCase().length(3).default("INR"),
  timezone: z.string().trim().min(2).max(60).default("Asia/Kolkata"),
  initialStore: z.object({
    name: z.string().trim().min(2).max(100),
    code: z
      .string()
      .trim()
      .toUpperCase()
      .min(2)
      .max(20)
      .regex(/^[A-Z0-9-]+$/),
    slug: slugSchema,
  }),
});

export const createStoreSchema = z.object({
  name: z.string().trim().min(2).max(100),
  code: z
    .string()
    .trim()
    .toUpperCase()
    .min(2)
    .max(20)
    .regex(/^[A-Z0-9-]+$/),
  slug: slugSchema,
  timezone: z.string().trim().min(2).max(60).optional(),
  currency: z.string().trim().toUpperCase().length(3).optional(),
});

export const inviteMemberSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  roleKey: z.enum(["org_admin", "store_manager", "cashier", "kitchen_staff", "waiter"]),
  storeIds: z.array(z.string().min(1)).default([]),
});

export const objectIdSchema = z
  .string()
  .trim()
  .regex(/^[a-fA-F0-9]{24}$/, "Must be a valid 24-character ObjectId");

export const productVariantSchema = z.object({
  name: z.string().trim().min(1, "Variant name is required").max(60),
  priceDeltaMinor: z.number().int("Variant price delta must be an integer in minor units"),
});

export const productAddonSchema = z.object({
  name: z.string().trim().min(1, "Add-on name is required").max(60),
  priceMinor: z.number().int("Add-on price must be an integer in minor units").min(0, "Add-on price cannot be negative"),
});

function hasDuplicateNames(items: { name: string }[]): boolean {
  const seen = new Set<string>();
  for (const item of items) {
    const key = item.name.trim().toLowerCase();
    if (seen.has(key)) return true;
    seen.add(key);
  }
  return false;
}

const productBaseFields = z.object({
  categoryId: objectIdSchema,
  name: z.string().trim().min(1, "Product name is required").max(120),
  description: z.string().trim().max(500).default(""),
  sku: z.string().trim().max(40).default(""),
  basePriceMinor: z.number().int("Price must be an integer in minor units").min(0, "Price cannot be negative"),
  imageUrl: z.string().trim().max(500).default(""),
  dietaryTags: z.array(z.enum(DIETARY_TAGS)).default(["veg"]),
  prepTimeMins: z.number().int().min(1).max(180).default(10),
  isAvailable: z.boolean().default(true),
  isPublished: z.boolean().default(true),
  variants: z.array(productVariantSchema).max(30).default([]),
  addons: z.array(productAddonSchema).max(30).default([]),
});

export const createProductSchema = productBaseFields.superRefine((data, ctx) => {
  if (hasDuplicateNames(data.variants)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["variants"],
      message: "Variant names must be unique within a product",
    });
  }
  if (hasDuplicateNames(data.addons)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["addons"],
      message: "Add-on names must be unique within a product",
    });
  }
  data.variants.forEach((v, idx) => {
    if (data.basePriceMinor + v.priceDeltaMinor < 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["variants", idx, "priceDeltaMinor"],
        message: "Variant effective price (basePriceMinor + priceDeltaMinor) cannot be negative",
      });
    }
  });
});

export const updateProductSchema = productBaseFields
  .partial()
  .superRefine((data, ctx) => {
    if (Object.keys(data).length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "At least one product field must be provided for update",
      });
    }
    if (data.variants && hasDuplicateNames(data.variants)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["variants"],
        message: "Variant names must be unique within a product",
      });
    }
    if (data.addons && hasDuplicateNames(data.addons)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["addons"],
        message: "Add-on names must be unique within a product",
      });
    }
    if (data.basePriceMinor !== undefined && data.variants) {
      data.variants.forEach((v, idx) => {
        if (data.basePriceMinor! + v.priceDeltaMinor < 0) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["variants", idx, "priceDeltaMinor"],
            message: "Variant effective price (basePriceMinor + priceDeltaMinor) cannot be negative",
          });
        }
      });
    }
  });

/* ============================================================================
 * SHARED RESPONSE & MONEY HELPERS
 * ========================================================================== */
export interface ApiSuccess<T> {
  success: true;
  data: T;
  meta?: {
    requestId?: string;
    pagination?: { page: number; limit: number; total: number };
  };
}

export interface ApiErrorBody {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown[];
    requestId?: string;
  };
}

export function formatMoney(amountMinor: number, currency = "INR"): string {
  const major = amountMinor / 100;
  try {
    return new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", {
      style: "currency",
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(major);
  } catch {
    return `${currency} ${major.toFixed(2)}`;
  }
}
