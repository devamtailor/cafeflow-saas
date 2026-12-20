import mongoose, { type ClientSession } from "mongoose";
import { env } from "../config/env.js";
import { ServiceUnavailableError } from "../shared/errors.js";

let supportsTransactionsCache: boolean | null = null;

export function resetTransactionSupportCache() {
  supportsTransactionsCache = null;
}

async function checkTransactionSupport(): Promise<boolean> {
  if (supportsTransactionsCache !== null) return supportsTransactionsCache;
  try {
    const admin = mongoose.connection.db?.admin();
    if (!admin) return false;
    const info = await admin.command({ hello: 1 });
    supportsTransactionsCache = Boolean(info.setName);
    return supportsTransactionsCache;
  } catch {
    supportsTransactionsCache = false;
    return false;
  }
}

/**
 * Executes work inside a MongoDB ACID transaction when connected to a Replica Set.
 * In production (or when requireTransaction=true), FAILS CLOSED with 503 if replica-set
 * transactions are unavailable — never silently downgrading atomic financial/inventory writes.
 */
export async function withTransaction<T>(
  fn: (session: ClientSession | null) => Promise<T>,
  options: { requireTransaction?: boolean } = {}
): Promise<T> {
  const canTransact = await checkTransactionSupport();
  if (!canTransact) {
    if (env.NODE_ENV === "production" || options.requireTransaction) {
      throw new ServiceUnavailableError(
        "Atomic MongoDB Replica Set transactions are required but unavailable.",
        "ATOMIC_TRANSACTIONS_UNAVAILABLE"
      );
    }
    return fn(null);
  }

  const session = await mongoose.startSession();
  try {
    let result!: T;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}
