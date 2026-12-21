import { describe, it, expect } from "vitest";
import { validateEnv } from "../config/env.js";
import { ConsoleEmailProvider, ResendEmailProvider } from "../config/email.js";
import { S3CompatibleStorageProvider, validateMagicBytes } from "../config/storage.js";

const VALID_PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);

describe("Staging & Production Security Config + External Adapters", () => {
  const validProdEnv = {
    NODE_ENV: "production",
    API_PORT: "4000",
    APP_PUBLIC_URL: "https://staging.cafeflow.example",
    CORS_ALLOWED_ORIGINS: "https://staging.cafeflow.example",
    TRUST_PROXY: "1",
    MONGO_URI: "mongodb://mongo-rs:27017/cafeflow_staging?replicaSet=rs0",
    JWT_ACCESS_SECRET: "a9f8e7d6c5b4a39281706f5e4d3c2b1a9f8e7d6c5b4a",
    COOKIE_SECURE: "true",
    SANDBOX_WEBHOOK_SECRET: "wh_9f8e7d6c5b4a39281706f5e4d3c2b1a",
    EMAIL_DRIVER: "console",
    STORAGE_DRIVER: "local",
  };

  it("accepts a hardened production environment configuration", () => {
    const parsed = validateEnv(validProdEnv);
    expect(parsed.NODE_ENV).toBe("production");
    expect(parsed.COOKIE_SECURE).toBe(true);
    expect(parsed.TRUST_PROXY_PARSED).toBe(1);
  });

  it("rejects COOKIE_SECURE=false in production", () => {
    expect(() => validateEnv({ ...validProdEnv, COOKIE_SECURE: "false" })).toThrow(/COOKIE_SECURE/);
  });

  it("rejects default or weak SANDBOX_WEBHOOK_SECRET in production", () => {
    expect(() =>
      validateEnv({ ...validProdEnv, SANDBOX_WEBHOOK_SECRET: "cafeflow-sandbox-webhook-secret" })
    ).toThrow(/SANDBOX_WEBHOOK_SECRET/);
    expect(() => validateEnv({ ...validProdEnv, SANDBOX_WEBHOOK_SECRET: "short" })).toThrow(
      /SANDBOX_WEBHOOK_SECRET/
    );
  });

  it("rejects TRUST_PROXY='true' (blind proxy trust) and wildcard CORS '*'", () => {
    expect(() => validateEnv({ ...validProdEnv, TRUST_PROXY: "true" })).toThrow(/TRUST_PROXY/);
    expect(() => validateEnv({ ...validProdEnv, CORS_ALLOWED_ORIGINS: "*" })).toThrow(
      /CORS_ALLOWED_ORIGINS/
    );
  });

  it("requires Resend and S3 credentials when those drivers are selected", () => {
    expect(() => validateEnv({ ...validProdEnv, EMAIL_DRIVER: "resend" })).toThrow(/RESEND_API_KEY/);
    expect(() => validateEnv({ ...validProdEnv, STORAGE_DRIVER: "s3" })).toThrow(/S3_ENDPOINT/);
  });

  it("Email providers: ConsoleEmailProvider and ResendEmailProvider dispatch cleanly", async () => {
    const consoleEmail = new ConsoleEmailProvider();
    const cRes = await consoleEmail.send({
      to: "owner@example.com",
      subject: "Verify your email",
      text: "Verify link",
    });
    expect(cRes.provider).toBe("console");

    let capturedUrl = "";
    let capturedAuth = "";
    const resend = new ResendEmailProvider("re_test_key_1234567890", "CafeFlow <noreply@cafeflow.test>", (async (
      url: string | URL | Request,
      init?: RequestInit
    ) => {
      capturedUrl = String(url);
      capturedAuth = (init?.headers as Record<string, string>)?.Authorization || "";
      return new Response(JSON.stringify({ id: "re_msg_001" }), { status: 200 });
    }) as typeof fetch);

    const rRes = await resend.send({
      to: "owner@example.com",
      subject: "Password Reset",
      text: "Reset instructions",
    });
    expect(capturedUrl).toBe("https://api.resend.com/emails");
    expect(capturedAuth).toBe("Bearer re_test_key_1234567890");
    expect(rRes).toEqual({ provider: "resend", messageId: "re_msg_001" });
  });

  it("Storage provider: S3CompatibleStorageProvider validates magic bytes and signs SigV4 PUT", async () => {
    expect(validateMagicBytes(VALID_PNG, "image/png")).toBe(true);
    expect(validateMagicBytes(Buffer.from("not-a-png"), "image/png")).toBe(false);

    let capturedMethod = "";
    let capturedAuth = "";
    let capturedUrl = "";
    const s3 = new S3CompatibleStorageProvider(
      {
        endpoint: "https://s3.example.com",
        region: "ap-south-1",
        bucket: "cafeflow-staging",
        accessKeyId: "AKIAEXAMPLE123",
        secretAccessKey: "SecretKeyExample456",
        publicBaseUrl: "https://cdn.cafeflow.example",
      },
      (async (url: string | URL | Request, init?: RequestInit) => {
        capturedUrl = String(url);
        capturedMethod = init?.method || "";
        capturedAuth = (init?.headers as Record<string, string>)?.Authorization || "";
        return new Response("", { status: 200 });
      }) as typeof fetch
    );

    await expect(
      s3.putImage({ buffer: Buffer.from("spoofed"), mimeType: "image/png", folder: "orgs/1/stores/2" })
    ).rejects.toThrow(/does not match/);

    const uploaded = await s3.putImage({
      buffer: VALID_PNG,
      mimeType: "image/png",
      folder: "orgs/org1/../org2/stores/store1",
    });
    expect(capturedMethod).toBe("PUT");
    expect(capturedAuth).toContain("AWS4-HMAC-SHA256 Credential=AKIAEXAMPLE123/");
    expect(capturedUrl).not.toContain("..");
    expect(uploaded.publicUrl.startsWith("https://cdn.cafeflow.example/")).toBe(true);
  });
});
