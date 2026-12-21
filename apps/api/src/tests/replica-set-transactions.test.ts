import { describe, it, expect, beforeAll, afterAll } from "vitest";
import mongoose from "mongoose";
import { withTransaction } from "../database/transaction.js";
import { InventoryItemModel, StockMovementModel } from "../modules/inventory/inventory.model.js";
import { PaymentModel, RefundModel } from "../modules/orders/order.model.js";

const REPLICA_URI = process.env.MONGO_REPLICA_URI;

describe.skipIf(!REPLICA_URI)("MongoDB Replica Set — True Multi-Document ACID Transactions", () => {
  beforeAll(async () => {
    await mongoose.connect(REPLICA_URI!);
    await mongoose.connection.db!.dropDatabase();
    // Ensure collections exist before starting multi-document transactions (MongoDB requirement)
    await Promise.all([
      InventoryItemModel.createCollection(),
      StockMovementModel.createCollection(),
      PaymentModel.createCollection(),
      RefundModel.createCollection(),
    ]);
  });

  afterAll(async () => {
    if (mongoose.connection.readyState === 1) {
      await mongoose.connection.db!.dropDatabase();
      await mongoose.disconnect();
    }
  });

  it("verifies active Replica Set membership (rs0)", async () => {
    const hello = await mongoose.connection.db!.admin().command({ hello: 1 });
    expect(hello.setName).toBe("rs0");
    expect(hello.isWritablePrimary).toBe(true);
  });

  it("commits multi-document inventory debit + ledger entry atomically", async () => {
    const orgId = new mongoose.Types.ObjectId();
    const storeId = new mongoose.Types.ObjectId();
    const userId = new mongoose.Types.ObjectId();

    const item = await InventoryItemModel.create({
      organizationId: orgId,
      storeId,
      sku: "RS-COMMIT-01",
      name: "House Espresso Beans",
      unit: "kg",
      currentQty: 20,
      reorderLevel: 5,
      unitCostMinor: 90000,
    });

    await withTransaction(
      async (session) => {
        expect(session).not.toBeNull();
        const updated = await InventoryItemModel.findOneAndUpdate(
          { _id: item._id, currentQty: { $gte: 4 } },
          { $inc: { currentQty: -4 } },
          { new: true, session: session! }
        );
        expect(updated?.currentQty).toBe(16);

        await StockMovementModel.create(
          [
            {
              organizationId: orgId,
              storeId,
              inventoryItemId: item._id,
              deltaQty: -4,
              balanceAfter: 16,
              reason: "order_sale",
              note: "Replica set commit test",
              actorUserId: userId,
            },
          ],
          { session: session! }
        );
      },
      { requireTransaction: true }
    );

    const persistedItem = await InventoryItemModel.findById(item._id).lean();
    const movements = await StockMovementModel.find({ inventoryItemId: item._id }).lean();
    expect(persistedItem?.currentQty).toBe(16);
    expect(movements).toHaveLength(1);
  });

  it("rolls back BOTH inventory debit and ledger insert on mid-transaction failure", async () => {
    const orgId = new mongoose.Types.ObjectId();
    const storeId = new mongoose.Types.ObjectId();
    const userId = new mongoose.Types.ObjectId();

    const item = await InventoryItemModel.create({
      organizationId: orgId,
      storeId,
      sku: "RS-ROLLBACK-01",
      name: "Oat Milk Cartons",
      unit: "L",
      currentQty: 20,
      reorderLevel: 4,
      unitCostMinor: 25000,
    });

    await expect(
      withTransaction(
        async (session) => {
          expect(session).not.toBeNull();
          // Write #1: decrement inventory
          await InventoryItemModel.findOneAndUpdate(
            { _id: item._id, currentQty: { $gte: 5 } },
            { $inc: { currentQty: -5 } },
            { new: true, session: session! }
          );
          // Write #2: insert ledger movement
          await StockMovementModel.create(
            [
              {
                organizationId: orgId,
                storeId,
                inventoryItemId: item._id,
                deltaQty: -5,
                balanceAfter: 15,
                reason: "wastage",
                note: "Should be rolled back",
                actorUserId: userId,
              },
            ],
            { session: session! }
          );
          // Simulated crash / downstream error after writes
          throw new Error("SIMULATED_MID_TRANSACTION_FAILURE");
        },
        { requireTransaction: true }
      )
    ).rejects.toThrow("SIMULATED_MID_TRANSACTION_FAILURE");

    // Verify ZERO partial state persisted
    const persistedItem = await InventoryItemModel.findById(item._id).lean();
    const movements = await StockMovementModel.find({ inventoryItemId: item._id }).lean();
    expect(persistedItem?.currentQty).toBe(20);
    expect(movements).toHaveLength(0);
  });

  it("rolls back Payment.refundedMinor and Refund record on mid-transaction failure", async () => {
    const orgId = new mongoose.Types.ObjectId();
    const storeId = new mongoose.Types.ObjectId();
    const orderId = new mongoose.Types.ObjectId();
    const userId = new mongoose.Types.ObjectId();

    const payment = await PaymentModel.create({
      organizationId: orgId,
      storeId,
      orderId,
      method: "cash",
      amountMinor: 50000,
      refundedMinor: 0,
      status: "captured",
      provider: "manual",
      recordedBy: userId,
    });

    await expect(
      withTransaction(
        async (session) => {
          expect(session).not.toBeNull();
          await PaymentModel.findOneAndUpdate(
            { _id: payment._id },
            { $inc: { refundedMinor: 20000 } },
            { new: true, session: session! }
          );
          await RefundModel.create(
            [
              {
                organizationId: orgId,
                storeId,
                orderId,
                paymentId: payment._id,
                amountMinor: 20000,
                reason: "Should be rolled back",
                issuedBy: userId,
              },
            ],
            { session: session! }
          );
          throw new Error("SIMULATED_REFUND_FAILURE");
        },
        { requireTransaction: true }
      )
    ).rejects.toThrow("SIMULATED_REFUND_FAILURE");

    const persistedPayment = await PaymentModel.findById(payment._id).lean();
    const refunds = await RefundModel.find({ paymentId: payment._id }).lean();
    expect(persistedPayment?.refundedMinor).toBe(0);
    expect(refunds).toHaveLength(0);
  });
});
