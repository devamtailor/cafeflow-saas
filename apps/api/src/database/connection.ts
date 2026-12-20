import mongoose from "mongoose";
import { logger } from "../config/logger.js";

mongoose.set("sanitizeFilter", true);

export async function connectDatabase(uri: string): Promise<void> {
  if (mongoose.connection.readyState === 1) return;
  await mongoose.connect(uri);
  logger.info("MongoDB connected");
}

export async function disconnectDatabase(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
    logger.info("MongoDB disconnected");
  }
}

export function isDatabaseReady(): boolean {
  return mongoose.connection.readyState === 1;
}
