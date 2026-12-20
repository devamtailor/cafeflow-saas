import mongoose, { type ClientSession } from "mongoose";

let supportsTransactionsCache: boolean | null = null;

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
 * On standalone local MongoDB instances, executes directly while preserving interface compatibility.
 */
export async function withTransaction<T>(
  fn: (session: ClientSession | null) => Promise<T>
): Promise<T> {
  const canTransact = await checkTransactionSupport();
  if (!canTransact) {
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
