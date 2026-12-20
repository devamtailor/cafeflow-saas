import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { env } from "./env.js";
import { ValidationError } from "../shared/errors.js";

const ALLOWED_MIME: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

const MAX_BYTES = 5 * 1024 * 1024; // 5MB

export interface StoredObject {
  key: string;
  publicUrl: string;
  mimeType: string;
  sizeBytes: number;
}

export interface StorageProvider {
  putImage(params: {
    buffer: Buffer;
    mimeType: string;
    folder: string;
  }): Promise<StoredObject>;
}

export function validateMagicBytes(buffer: Buffer, mimeType: string): boolean {
  if (mimeType === "image/png") {
    return buffer.subarray(0, 8).toString("hex") === "89504e470d0a1a0a";
  }
  if (mimeType === "image/jpeg") {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === "image/webp") {
    return (
      buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
      buffer.subarray(8, 12).toString("ascii") === "WEBP"
    );
  }
  return false;
}

function assertValidImage(buffer: Buffer, mimeType: string): string {
  const ext = ALLOWED_MIME[mimeType];
  if (!ext) {
    throw new ValidationError("Only JPEG, PNG, and WebP images are permitted");
  }
  if (buffer.length === 0 || buffer.length > MAX_BYTES) {
    throw new ValidationError("Image size must be between 1 byte and 5MB");
  }
  if (!validateMagicBytes(buffer, mimeType)) {
    throw new ValidationError("File content does not match declared image MIME type");
  }
  return ext;
}

function sanitizeKey(folder: string, ext: string): string {
  const safeFolder = folder
    .replace(/\.\./g, "")
    .replace(/[^a-zA-Z0-9/_-]/g, "")
    .replace(/^\/+|\/+$/g, "");
  return `${safeFolder}/${crypto.randomUUID()}${ext}`;
}

export class LocalStorageProvider implements StorageProvider {
  private readonly baseDir: string;

  constructor(baseDir = path.resolve(process.cwd(), "uploads")) {
    this.baseDir = baseDir;
  }

  async putImage(params: {
    buffer: Buffer;
    mimeType: string;
    folder: string;
  }): Promise<StoredObject> {
    const ext = assertValidImage(params.buffer, params.mimeType);
    const key = sanitizeKey(params.folder, ext);
    const fullPath = path.join(this.baseDir, key);

    await fs.mkdir(path.dirname(fullPath), { recursive: true });
    await fs.writeFile(fullPath, params.buffer);

    return {
      key,
      publicUrl: `/uploads/${key}`,
      mimeType: params.mimeType,
      sizeBytes: params.buffer.length,
    };
  }
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return crypto.createHmac("sha256", key).update(data, "utf8").digest();
}

export interface S3Config {
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  publicBaseUrl?: string;
}

export class S3CompatibleStorageProvider implements StorageProvider {
  constructor(
    private readonly config: S3Config,
    private readonly fetchImpl: typeof fetch = fetch
  ) {}

  async putImage(params: {
    buffer: Buffer;
    mimeType: string;
    folder: string;
  }): Promise<StoredObject> {
    const ext = assertValidImage(params.buffer, params.mimeType);
    const key = sanitizeKey(params.folder, ext);

    const endpointUrl = new URL(this.config.endpoint);
    const objectPath = `/${this.config.bucket}/${key}`;
    const targetUrl = `${endpointUrl.origin}${objectPath}`;

    const now = new Date();
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
    const dateStamp = amzDate.slice(0, 8);
    const payloadHash = crypto.createHash("sha256").update(params.buffer).digest("hex");

    const canonicalHeaders =
      `content-type:${params.mimeType}\n` +
      `host:${endpointUrl.host}\n` +
      `x-amz-content-sha256:${payloadHash}\n` +
      `x-amz-date:${amzDate}\n`;
    const signedHeaders = "content-type;host;x-amz-content-sha256;x-amz-date";
    const canonicalRequest = [
      "PUT",
      objectPath,
      "",
      canonicalHeaders,
      signedHeaders,
      payloadHash,
    ].join("\n");

    const credentialScope = `${dateStamp}/${this.config.region}/s3/aws4_request`;
    const stringToSign = [
      "AWS4-HMAC-SHA256",
      amzDate,
      credentialScope,
      crypto.createHash("sha256").update(canonicalRequest).digest("hex"),
    ].join("\n");

    const kDate = hmacSha256(`AWS4${this.config.secretAccessKey}`, dateStamp);
    const kRegion = hmacSha256(kDate, this.config.region);
    const kService = hmacSha256(kRegion, "s3");
    const kSigning = hmacSha256(kService, "aws4_request");
    const signature = crypto.createHmac("sha256", kSigning).update(stringToSign).digest("hex");

    const authHeader = `AWS4-HMAC-SHA256 Credential=${this.config.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

    const res = await this.fetchImpl(targetUrl, {
      method: "PUT",
      headers: {
        "Content-Type": params.mimeType,
        "x-amz-content-sha256": payloadHash,
        "x-amz-date": amzDate,
        Authorization: authHeader,
      },
      body: new Uint8Array(params.buffer),
    });

    if (!res.ok) {
      throw new Error(`S3 upload failed: HTTP ${res.status}`);
    }

    const publicBase = (this.config.publicBaseUrl || `${endpointUrl.origin}/${this.config.bucket}`).replace(/\/+$/, "");
    return {
      key,
      publicUrl: `${publicBase}/${key}`,
      mimeType: params.mimeType,
      sizeBytes: params.buffer.length,
    };
  }
}

export function createStorageProvider(config = env): StorageProvider {
  if (
    config.STORAGE_DRIVER === "s3" &&
    config.S3_ENDPOINT &&
    config.S3_BUCKET &&
    config.S3_ACCESS_KEY_ID &&
    config.S3_SECRET_ACCESS_KEY
  ) {
    return new S3CompatibleStorageProvider({
      endpoint: config.S3_ENDPOINT,
      region: config.S3_REGION,
      bucket: config.S3_BUCKET,
      accessKeyId: config.S3_ACCESS_KEY_ID,
      secretAccessKey: config.S3_SECRET_ACCESS_KEY,
      publicBaseUrl: config.S3_PUBLIC_BASE_URL,
    });
  }
  return new LocalStorageProvider(config.UPLOADS_DIR || path.resolve(process.cwd(), "uploads"));
}

export const storageProvider: StorageProvider = createStorageProvider();
