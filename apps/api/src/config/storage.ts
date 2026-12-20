import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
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

function validateMagicBytes(buffer: Buffer, mimeType: string): boolean {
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

class LocalStorageProvider implements StorageProvider {
  private readonly baseDir: string;

  constructor() {
    this.baseDir = path.resolve(process.cwd(), "uploads");
  }

  async putImage(params: {
    buffer: Buffer;
    mimeType: string;
    folder: string;
  }): Promise<StoredObject> {
    const ext = ALLOWED_MIME[params.mimeType];
    if (!ext) {
      throw new ValidationError("Only JPEG, PNG, and WebP images are permitted");
    }
    if (params.buffer.length === 0 || params.buffer.length > MAX_BYTES) {
      throw new ValidationError("Image size must be between 1 byte and 5MB");
    }
    if (!validateMagicBytes(params.buffer, params.mimeType)) {
      throw new ValidationError("File content does not match declared image MIME type");
    }

    const safeFolder = params.folder.replace(/[^a-zA-Z0-9/_-]/g, "");
    const fileName = `${crypto.randomUUID()}${ext}`;
    const key = `${safeFolder}/${fileName}`;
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

export const storageProvider: StorageProvider = new LocalStorageProvider();
