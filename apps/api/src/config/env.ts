import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const WEAK_PLACEHOLDERS = [
  "dev-sandbox-webhook-secret",
  "cafeflow-sandbox-webhook-secret",
  "sandbox-dev-secret",
  "cafeflow-dev-access-secret-change-in-prod-32",
  "replace_with",
  "changeme",
  "secret",
];

function isWeakSecret(val: string): boolean {
  const lower = val.toLowerCase();
  return WEAK_PLACEHOLDERS.some((p) => lower.includes(p));
}

function parseTrustProxy(val: string | undefined): boolean | number | string {
  if (!val || val === "false" || val === "0") return false;
  if (/^\d+$/.test(val)) return Number(val);
  // Allow explicit Express trust proxy subnets like "loopback" or "uniquelocal"
  if (val === "true") {
    throw new Error(
      "TRUST_PROXY must not be set to boolean 'true' (blindly trusts all forwarded headers); specify an integer hop count (e.g. '1') or subnet (e.g. 'loopback')"
    );
  }
  return val;
}

export const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().positive().optional(),
    API_PORT: z.coerce.number().int().positive().default(4000),
    UPLOADS_DIR: z.string().optional(),
    APP_PUBLIC_URL: z.string().url().default("http://localhost:5174"),
    CORS_ALLOWED_ORIGINS: z.string().default("http://localhost:5174"),
    TRUST_PROXY: z.string().optional().default("false"),
    MONGO_URI: z.string().min(1).default("mongodb://127.0.0.1:27017/cafeflow_saas"),
    JWT_ACCESS_SECRET: z.string().min(16).default("cafeflow-dev-access-secret-change-in-prod-32"),
    JWT_ACCESS_TTL: z.string().default("15m"),
    REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(30),
    COOKIE_SECURE: z
      .string()
      .optional()
      .transform((v) => v === "true"),
    COOKIE_DOMAIN: z.string().optional(),
    SANDBOX_WEBHOOK_SECRET: z.string().min(8).default("cafeflow-sandbox-webhook-secret"),
    STORAGE_DRIVER: z.enum(["local", "s3"]).default("local"),
    S3_ENDPOINT: z.string().url().optional(),
    S3_REGION: z.string().default("auto"),
    S3_BUCKET: z.string().optional(),
    S3_ACCESS_KEY_ID: z.string().optional(),
    S3_SECRET_ACCESS_KEY: z.string().optional(),
    S3_PUBLIC_BASE_URL: z.string().url().optional(),
    EMAIL_DRIVER: z.enum(["console", "resend"]).default("console"),
    RESEND_API_KEY: z.string().optional(),
    EMAIL_FROM: z.string().optional(),
    LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
    RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60_000),
    RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(300),
  })
  .superRefine((data, ctx) => {
    try {
      parseTrustProxy(data.TRUST_PROXY);
    } catch (e) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["TRUST_PROXY"],
        message: (e as Error).message,
      });
    }

    const origins = data.CORS_ALLOWED_ORIGINS.split(",")
      .map((o) => o.trim())
      .filter(Boolean);
    if (origins.length === 0 || origins.includes("*")) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["CORS_ALLOWED_ORIGINS"],
        message: "CORS_ALLOWED_ORIGINS must explicitly list allowed origins and never use '*'",
      });
    }

    if (data.EMAIL_DRIVER === "resend") {
      if (!data.RESEND_API_KEY || data.RESEND_API_KEY.length < 10) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["RESEND_API_KEY"],
          message: "RESEND_API_KEY is required when EMAIL_DRIVER=resend",
        });
      }
      if (!data.EMAIL_FROM) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["EMAIL_FROM"],
          message: "EMAIL_FROM is required when EMAIL_DRIVER=resend",
        });
      }
    }

    if (data.STORAGE_DRIVER === "s3") {
      for (const field of ["S3_ENDPOINT", "S3_BUCKET", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY"] as const) {
        if (!data[field]) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [field],
            message: `${field} is required when STORAGE_DRIVER=s3`,
          });
        }
      }
    }

    if (data.NODE_ENV === "production") {
      if (!data.COOKIE_SECURE) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["COOKIE_SECURE"],
          message: "COOKIE_SECURE must be 'true' in production",
        });
      }
      if (data.JWT_ACCESS_SECRET.length < 32 || isWeakSecret(data.JWT_ACCESS_SECRET)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["JWT_ACCESS_SECRET"],
          message: "JWT_ACCESS_SECRET must be >= 32 characters and non-default in production",
        });
      }
      if (data.SANDBOX_WEBHOOK_SECRET.length < 24 || isWeakSecret(data.SANDBOX_WEBHOOK_SECRET)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["SANDBOX_WEBHOOK_SECRET"],
          message: "SANDBOX_WEBHOOK_SECRET must be >= 24 characters and non-default in production",
        });
      }
      if (!data.APP_PUBLIC_URL.startsWith("https://")) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["APP_PUBLIC_URL"],
          message: "APP_PUBLIC_URL must use https:// in production",
        });
      }
    }
  });

export type Env = z.infer<typeof envSchema> & {
  TRUST_PROXY_PARSED: boolean | number | string;
};

export function validateEnv(raw: Record<string, string | undefined>): Env {
  const parsed = envSchema.safeParse(raw);
  if (!parsed.success) {
    const err = new Error(
      `Invalid environment configuration: ${JSON.stringify(parsed.error.flatten().fieldErrors)}`
    );
    (err as Error & { fieldErrors?: unknown }).fieldErrors = parsed.error.flatten().fieldErrors;
    throw err;
  }
  return {
    ...parsed.data,
    API_PORT: parsed.data.PORT ?? parsed.data.API_PORT,
    TRUST_PROXY_PARSED: parseTrustProxy(parsed.data.TRUST_PROXY),
  };
}

export const env: Env = (() => {
  try {
    return validateEnv(process.env);
  } catch (err) {
    console.error((err as Error).message);
    process.exit(1);
  }
})();
