import React, { useState } from "react";
import { useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { formatMoney } from "@cafeflow/contracts";
import { apiRequest } from "../../services/api";
import { Badge, Button, Card, EmptyState, Input, Select, Spinner } from "../../components/ui";

interface InventoryItem {
  _id: string;
  sku: string;
  name: string;
  unit: string;
  currentQty: number;
  reorderLevel: number;
  unitCostMinor: number;
}

interface StockMovement {
  _id: string;
  inventoryItemId?: { sku: string; name: string; unit: string };
  deltaQty: number;
  balanceAfter: number;
  reason: string;
  note: string;
  createdAt: string;
}

interface Supplier {
  _id: string;
  name: string;
  contactName: string;
  phone: string;
  email: string;
}

interface PurchaseOrder {
  _id: string;
  supplierId?: { name: string };
  status: "ordered" | "received" | "cancelled";
  totalCostMinor: number;
  createdAt: string;
  receivedAt?: string;
  items: { inventoryItemId?: { name: string; sku: string }; quantity: number; unitCostMinor: number }[];
}

export function StoreInventoryPage() {
  const { orgId = "", storeId = "" } = useParams();
  const qc = useQueryClient();

  const [sku, setSku] = useState("");
  const [name, setName] = useState("");
  const [unit, setUnit] = useState("kg");
  const [initialQty, setInitialQty] = useState("10");
  const [reorderLevel, setReorderLevel] = useState("5");
  const [unitCostRupees, setUnitCostRupees] = useState("500");

  const [adjItemId, setAdjItemId] = useState("");
  const [adjDelta, setAdjDelta] = useState("-1");
  const [adjReason, setAdjReason] = useState("manual_adjustment");
  const [adjNote, setAdjNote] = useState("");

  const [supName, setSupName] = useState("");
  const [supPhone, setSupPhone] = useState("");

  const [poSupplierId, setPoSupplierId] = useState("");
  const [poItemId, setPoItemId] = useState("");
  const [poQty, setPoQty] = useState("10");
  const [poCostRupees, setPoCostRupees] = useState("500");
  const [confirmReceiveId, setConfirmReceiveId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const itemsQ = useQuery({
    queryKey: ["store", orgId, storeId, "inventory", "items"],
    queryFn: () =>
      apiRequest<{ items: InventoryItem[]; lowStockCount: number }>(`/orgs/${orgId}/stores/${storeId}/inventory/items`),
  });

  const movementsQ = useQuery({
    queryKey: ["store", orgId, storeId, "inventory", "movements"],
    queryFn: () => apiRequest<{ movements: StockMovement[] }>(`/orgs/${orgId}/stores/${storeId}/inventory/movements`),
  });

  const suppliersQ = useQuery({
    queryKey: ["store", orgId, storeId, "suppliers"],
    queryFn: () => apiRequest<{ suppliers: Supplier[] }>(`/orgs/${orgId}/stores/${storeId}/suppliers`),
  });

  const posQ = useQuery({
    queryKey: ["store", orgId, storeId, "purchase-orders"],
    queryFn: () => apiRequest<{ purchaseOrders: PurchaseOrder[] }>(`/orgs/${orgId}/stores/${storeId}/purchase-orders`),
  });

  const invalidateAll = () => {
    void qc.invalidateQueries({ queryKey: ["store", orgId, storeId, "inventory"] });
    void qc.invalidateQueries({ queryKey: ["store", orgId, storeId, "suppliers"] });
    void qc.invalidateQueries({ queryKey: ["store", orgId, storeId, "purchase-orders"] });
  };

  const addItem = useMutation({
    mutationFn: () =>
      apiRequest(`/orgs/${orgId}/stores/${storeId}/inventory/items`, {
        method: "POST",
        body: JSON.stringify({
          sku: sku.toUpperCase(),
          name,
          unit,
          initialQty: Number(initialQty || 0),
          reorderLevel: Number(reorderLevel || 0),
          unitCostMinor: Math.round(Number(unitCostRupees || 0) * 100),
        }),
      }),
    onSuccess: () => {
      setSku("");
      setName("");
      setFeedback("Inventory SKU added.");
      invalidateAll();
    },
    onError: (err: Error) => setFeedback(`Error: ${err.message}`),
  });

  const recordMovement = useMutation({
    mutationFn: () =>
      apiRequest(`/orgs/${orgId}/stores/${storeId}/inventory/movements`, {
        method: "POST",
        body: JSON.stringify({
          inventoryItemId: adjItemId || itemsQ.data?.items[0]?._id,
          deltaQty: Number(adjDelta),
          reason: adjReason,
          note: adjNote,
        }),
      }),
    onSuccess: () => {
      setAdjNote("");
      setFeedback("Stock movement recorded atomically.");
      invalidateAll();
    },
    onError: (err: Error) => setFeedback(`Error: ${err.message}`),
  });

  const addSupplier = useMutation({
    mutationFn: () =>
      apiRequest(`/orgs/${orgId}/stores/${storeId}/suppliers`, {
        method: "POST",
        body: JSON.stringify({ name: supName, phone: supPhone }),
      }),
    onSuccess: () => {
      setSupName("");
      setSupPhone("");
      setFeedback("Supplier added.");
      invalidateAll();
    },
    onError: (err: Error) => setFeedback(`Error: ${err.message}`),
  });

  const createPo = useMutation({
    mutationFn: () =>
      apiRequest(`/orgs/${orgId}/stores/${storeId}/purchase-orders`, {
        method: "POST",
        body: JSON.stringify({
          supplierId: poSupplierId || suppliersQ.data?.suppliers[0]?._id,
          items: [
            {
              inventoryItemId: poItemId || itemsQ.data?.items[0]?._id,
              quantity: Number(poQty),
              unitCostMinor: Math.round(Number(poCostRupees || 0) * 100),
            },
          ],
        }),
      }),
    onSuccess: () => {
      setFeedback("Purchase order created.");
      invalidateAll();
    },
    onError: (err: Error) => setFeedback(`Error: ${err.message}`),
  });

  const receivePo = useMutation({
    mutationFn: (poId: string) =>
      apiRequest(`/orgs/${orgId}/stores/${storeId}/purchase-orders/${poId}/receive`, {
        method: "PATCH",
      }),
    onSuccess: () => {
      setConfirmReceiveId(null);
      setFeedback("Purchase order received and stock ledger updated.");
      invalidateAll();
    },
    onError: (err: Error) => setFeedback(`Error: ${err.message}`),
  });

  if (itemsQ.isLoading) return <Spinner label="Loading inventory..." />;
  if (itemsQ.isError) {
    return (
      <Card className="p-6 text-sm text-red-700">
        Unable to load inventory: {(itemsQ.error as Error).message}
      </Card>
    );
  }

  const items = itemsQ.data?.items || [];
  const lowStockCount = itemsQ.data?.lowStockCount || 0;
  const movements = movementsQ.data?.movements || [];
  const suppliers = suppliersQ.data?.suppliers || [];
  const purchaseOrders = posQ.data?.purchaseOrders || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-extrabold text-ink">Inventory & Purchase Orders</h1>
          <p className="text-xs text-ink-muted">Append-only stock ledger, low-stock alerts, suppliers, and atomic PO receiving.</p>
        </div>
        {feedback && (
          <Badge tone={feedback.startsWith("Error") ? "danger" : "success"}>{feedback}</Badge>
        )}
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-4">
          <p className="text-xs text-ink-muted font-semibold">Tracked SKUs</p>
          <p className="text-2xl font-extrabold tabular-nums mt-1">{items.length}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-ink-muted font-semibold">Low Stock Alerts</p>
          <p className={`text-2xl font-extrabold tabular-nums mt-1 ${lowStockCount > 0 ? "text-amber-700" : "text-emerald-700"}`}>
            {lowStockCount}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-ink-muted font-semibold">Suppliers</p>
          <p className="text-2xl font-extrabold tabular-nums mt-1">{suppliers.length}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-ink-muted font-semibold">Open Purchase Orders</p>
          <p className="text-2xl font-extrabold tabular-nums mt-1">
            {purchaseOrders.filter((p) => p.status === "ordered").length}
          </p>
        </Card>
      </div>

      {/* Forms: Add SKU & Adjust Stock */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-4 space-y-3">
          <h2 className="text-sm font-bold text-ink">Add Inventory SKU</h2>
          <form
            className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 items-end"
            onSubmit={(e) => {
              e.preventDefault();
              addItem.mutate();
            }}
          >
            <Input label="SKU" value={sku} onChange={(e) => setSku(e.target.value.toUpperCase())} placeholder="BEANS-01" required />
            <Input label="Item Name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Arabica Beans" required />
            <Input label="Unit" value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="kg" required />
            <Input label="Opening Qty" type="number" min="0" value={initialQty} onChange={(e) => setInitialQty(e.target.value)} />
            <Input label="Reorder Level" type="number" min="0" value={reorderLevel} onChange={(e) => setReorderLevel(e.target.value)} />
            <Input label="Unit Cost (₹)" type="number" min="0" value={unitCostRupees} onChange={(e) => setUnitCostRupees(e.target.value)} />
            <Button type="submit" disabled={!sku || !name || addItem.isPending} className="col-span-2 sm:col-span-3">
              {addItem.isPending ? "Adding..." : "Add Inventory Item"}
            </Button>
          </form>
        </Card>

        <Card className="p-4 space-y-3">
          <h2 className="text-sm font-bold text-ink">Record Stock Adjustment</h2>
          <form
            className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end"
            onSubmit={(e) => {
              e.preventDefault();
              recordMovement.mutate();
            }}
          >
            <Select label="Item" value={adjItemId || items[0]?._id || ""} onChange={(e) => setAdjItemId(e.target.value)}>
              {items.map((i) => (
                <option key={i._id} value={i._id}>
                  {i.sku} — {i.name} ({i.currentQty} {i.unit})
                </option>
              ))}
            </Select>
            <Select label="Reason" value={adjReason} onChange={(e) => setAdjReason(e.target.value)}>
              <option value="manual_adjustment">Manual Adjustment</option>
              <option value="purchase">Purchase</option>
              <option value="wastage">Wastage</option>
              <option value="order_sale">Order Consumption</option>
            </Select>
            <Input label="Delta Qty (+/-)" type="number" step="0.5" value={adjDelta} onChange={(e) => setAdjDelta(e.target.value)} required />
            <Input label="Note" value={adjNote} onChange={(e) => setAdjNote(e.target.value)} placeholder="Cycle count adjustment" />
            <Button type="submit" disabled={!items.length || Number(adjDelta) === 0 || recordMovement.isPending} className="sm:col-span-2">
              {recordMovement.isPending ? "Recording..." : "Record Stock Movement"}
            </Button>
          </form>
        </Card>
      </div>

      {/* Inventory Table */}
      <Card className="p-4 space-y-3">
        <h2 className="text-sm font-bold text-ink">Current Stock Levels</h2>
        {items.length === 0 ? (
          <EmptyState title="No inventory items" description="Add your first SKU above to start tracking stock." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border text-ink-muted">
                <tr>
                  <th className="py-2 pr-3">SKU</th>
                  <th className="py-2 pr-3">Item</th>
                  <th className="py-2 pr-3">On Hand</th>
                  <th className="py-2 pr-3">Reorder Level</th>
                  <th className="py-2 pr-3">Unit Cost</th>
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {items.map((i) => {
                  const isLow = i.currentQty <= i.reorderLevel;
                  return (
                    <tr key={i._id}>
                      <td className="py-2.5 pr-3 font-mono font-bold">{i.sku}</td>
                      <td className="py-2.5 pr-3 font-semibold text-ink">{i.name}</td>
                      <td className="py-2.5 pr-3 tabular-nums font-bold">
                        {i.currentQty} {i.unit}
                      </td>
                      <td className="py-2.5 pr-3 tabular-nums text-ink-muted">
                        {i.reorderLevel} {i.unit}
                      </td>
                      <td className="py-2.5 pr-3 tabular-nums">{formatMoney(i.unitCostMinor)}</td>
                      <td className="py-2.5">
                        <Badge tone={isLow ? "warning" : "success"}>{isLow ? "Low Stock" : "Healthy"}</Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Suppliers & Purchase Orders */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-4 space-y-3">
          <h2 className="text-sm font-bold text-ink">Suppliers</h2>
          <form
            className="flex flex-wrap gap-2 items-end"
            onSubmit={(e) => {
              e.preventDefault();
              addSupplier.mutate();
            }}
          >
            <Input label="Supplier Name" value={supName} onChange={(e) => setSupName(e.target.value)} placeholder="Coorg Estates" required />
            <Input label="Phone" value={supPhone} onChange={(e) => setSupPhone(e.target.value)} placeholder="+91 98..." />
            <Button type="submit" disabled={!supName || addSupplier.isPending}>Add Supplier</Button>
          </form>
          <div className="divide-y divide-border text-xs">
            {suppliers.map((s) => (
              <div key={s._id} className="py-2 flex justify-between">
                <span className="font-semibold text-ink">{s.name}</span>
                <span className="text-ink-muted">{s.phone || s.email || "—"}</span>
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-4 space-y-3">
          <h2 className="text-sm font-bold text-ink">Create Purchase Order</h2>
          <form
            className="grid grid-cols-2 gap-2.5 items-end"
            onSubmit={(e) => {
              e.preventDefault();
              createPo.mutate();
            }}
          >
            <Select label="Supplier" value={poSupplierId || suppliers[0]?._id || ""} onChange={(e) => setPoSupplierId(e.target.value)}>
              {suppliers.map((s) => (
                <option key={s._id} value={s._id}>{s.name}</option>
              ))}
            </Select>
            <Select label="Inventory Item" value={poItemId || items[0]?._id || ""} onChange={(e) => setPoItemId(e.target.value)}>
              {items.map((i) => (
                <option key={i._id} value={i._id}>{i.name}</option>
              ))}
            </Select>
            <Input label="Quantity" type="number" min="1" value={poQty} onChange={(e) => setPoQty(e.target.value)} />
            <Input label="Unit Cost (₹)" type="number" min="0" value={poCostRupees} onChange={(e) => setPoCostRupees(e.target.value)} />
            <Button type="submit" disabled={!suppliers.length || !items.length || createPo.isPending} className="col-span-2">
              Create Purchase Order
            </Button>
          </form>
        </Card>
      </div>

      {/* Purchase Orders List */}
      <Card className="p-4 space-y-3">
        <h2 className="text-sm font-bold text-ink">Purchase Orders</h2>
        {purchaseOrders.length === 0 ? (
          <p className="text-xs text-ink-muted">No purchase orders created yet.</p>
        ) : (
          <div className="space-y-2">
            {purchaseOrders.map((po) => (
              <div key={po._id} className="p-3 rounded-lg border border-border flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <p className="font-bold text-ink">
                    {po.supplierId?.name || "Supplier"} • <span className="tabular-nums">{formatMoney(po.totalCostMinor)}</span>
                  </p>
                  <p className="text-ink-muted">
                    {po.items.map((l) => `${l.quantity}x ${l.inventoryItemId?.name || "SKU"}`).join(", ")}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={po.status === "received" ? "success" : "warning"}>{po.status}</Badge>
                  {po.status === "ordered" &&
                    (confirmReceiveId === po._id ? (
                      <div className="flex items-center gap-1.5">
                        <Button size="sm" onClick={() => receivePo.mutate(po._id)} disabled={receivePo.isPending}>
                          Confirm Receive
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => setConfirmReceiveId(null)}>
                          Cancel
                        </Button>
                      </div>
                    ) : (
                      <Button size="sm" variant="secondary" onClick={() => setConfirmReceiveId(po._id)}>
                        Receive PO
                      </Button>
                    ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Stock Movement Ledger */}
      <Card className="p-4 space-y-3">
        <h2 className="text-sm font-bold text-ink">Stock Movement Ledger (Append-Only)</h2>
        {movements.length === 0 ? (
          <p className="text-xs text-ink-muted">No stock movements recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border text-ink-muted">
                <tr>
                  <th className="py-2 pr-3">Item</th>
                  <th className="py-2 pr-3">Delta</th>
                  <th className="py-2 pr-3">Balance After</th>
                  <th className="py-2 pr-3">Reason</th>
                  <th className="py-2">Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {movements.slice(0, 20).map((m) => (
                  <tr key={m._id}>
                    <td className="py-2 pr-3 font-semibold">{m.inventoryItemId?.name || "SKU"}</td>
                    <td className={`py-2 pr-3 font-bold tabular-nums ${m.deltaQty > 0 ? "text-emerald-700" : "text-red-700"}`}>
                      {m.deltaQty > 0 ? `+${m.deltaQty}` : m.deltaQty}
                    </td>
                    <td className="py-2 pr-3 tabular-nums">{m.balanceAfter}</td>
                    <td className="py-2 pr-3 font-mono text-[11px]">{m.reason}</td>
                    <td className="py-2 text-ink-muted">{m.note || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
