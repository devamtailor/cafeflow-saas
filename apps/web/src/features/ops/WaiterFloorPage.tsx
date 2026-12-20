import React, { useState } from "react";
import { useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { formatMoney, ROLE_PERMISSIONS, type OrderStatus } from "@cafeflow/contracts";
import { apiRequest } from "../../services/api";
import { useAuth } from "../../stores/authStore";
import { Badge, Button, Card, EmptyState, Spinner } from "../../components/ui";

interface FloorTable {
  _id: string;
  tableCode: string;
  label: string;
  zone: string;
  capacity: number;
  status: "available" | "occupied" | "inactive";
  qrUrl: string | null;
}

interface FloorOrder {
  _id: string;
  orderNumber: string;
  channel: string;
  tableCodeSnapshot?: string;
  orderStatus: OrderStatus;
  paymentStatus: string;
  totalMinor: number;
  currency: string;
  items: { nameSnapshot: string; quantity: number }[];
}

export function WaiterFloorPage() {
  const { orgId = "", storeId = "" } = useParams();
  const qc = useQueryClient();
  const { user, workspaces } = useAuth();
  const [selectedTableId, setSelectedTableId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const currentOrg = workspaces.find((w) => w.id === orgId);
  const currentStore = currentOrg?.stores.find((s) => s.id === storeId);
  const effectivePerms = new Set<string>(
    user?.isPlatformAdmin
      ? ROLE_PERMISSIONS.platform_admin
      : [
          ...(currentOrg ? ROLE_PERMISSIONS[currentOrg.roleKey] || [] : []),
          ...(currentStore?.roleKey ? ROLE_PERMISSIONS[currentStore.roleKey] || [] : []),
        ]
  );

  const canManageTable = effectivePerms.has("table:manage");
  const canTransitionOrder = effectivePerms.has("order:transition");

  const tablesQ = useQuery({
    queryKey: ["store", orgId, storeId, "floor", "tables"],
    refetchInterval: 10000,
    queryFn: () => apiRequest<{ tables: FloorTable[] }>(`/orgs/${orgId}/stores/${storeId}/tables`),
  });

  const ordersQ = useQuery({
    queryKey: ["store", orgId, storeId, "floor", "orders"],
    refetchInterval: 10000,
    queryFn: () => apiRequest<{ orders: FloorOrder[] }>(`/orgs/${orgId}/stores/${storeId}/orders`),
  });

  const updateTableStatus = useMutation({
    mutationFn: ({ tableId, status }: { tableId: string; status: "available" | "occupied" }) =>
      apiRequest(`/orgs/${orgId}/stores/${storeId}/tables/${tableId}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      }),
    onSuccess: () => {
      setFeedback("Table status updated.");
      void qc.invalidateQueries({ queryKey: ["store", orgId, storeId, "floor"] });
    },
    onError: (err: Error) => setFeedback(`Error: ${err.message}`),
  });

  const advanceOrder = useMutation({
    mutationFn: ({ orderId, status }: { orderId: string; status: OrderStatus }) =>
      apiRequest(`/orgs/${orgId}/stores/${storeId}/orders/${orderId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      }),
    onSuccess: () => {
      setFeedback("Order status updated.");
      void qc.invalidateQueries({ queryKey: ["store", orgId, storeId, "floor"] });
    },
    onError: (err: Error) => setFeedback(`Error: ${err.message}`),
  });

  if (tablesQ.isLoading || ordersQ.isLoading) return <Spinner label="Loading floor plan..." />;
  if (tablesQ.isError) {
    return (
      <Card className="p-6 text-sm text-red-700">
        Unable to load floor tables: {(tablesQ.error as Error).message}
      </Card>
    );
  }

  const tables = tablesQ.data?.tables || [];
  const activeOrders = (ordersQ.data?.orders || []).filter(
    (o) => o.orderStatus !== "completed" && o.orderStatus !== "cancelled"
  );

  const selectedTable = tables.find((t) => t._id === selectedTableId) || tables[0] || null;
  const selectedOrders = selectedTable
    ? activeOrders.filter((o) => o.tableCodeSnapshot === selectedTable.tableCode)
    : [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-extrabold text-ink">Waiter Floor View</h1>
          <p className="text-xs text-ink-muted">Live table occupancy, active dine-in orders, and quick table service actions.</p>
        </div>
        <div className="flex items-center gap-2">
          {feedback && (
            <Badge tone={feedback.startsWith("Error") ? "danger" : "success"}>{feedback}</Badge>
          )}
          <Button
            size="sm"
            variant="secondary"
            onClick={() => void qc.invalidateQueries({ queryKey: ["store", orgId, storeId, "floor"] })}
          >
            Refresh Floor
          </Button>
        </div>
      </div>

      {tables.length === 0 ? (
        <EmptyState title="No tables configured" description="Create store tables in Tables & QR to start floor service." />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Floor Grid */}
          <div className="lg:col-span-8 grid grid-cols-2 sm:grid-cols-3 gap-3">
            {tables.map((t) => {
              const tOrders = activeOrders.filter((o) => o.tableCodeSnapshot === t.tableCode);
              const isSelected = selectedTable?._id === t._id;
              const tone =
                t.status === "inactive"
                  ? "danger"
                  : t.status === "occupied" || tOrders.length > 0
                    ? "warning"
                    : "success";
              return (
                <button
                  key={t._id}
                  type="button"
                  onClick={() => setSelectedTableId(t._id)}
                  className={`p-4 rounded-xl border text-left transition space-y-2 ${
                    isSelected
                      ? "bg-surface border-espresso ring-2 ring-espresso/20"
                      : "bg-surface border-border hover:border-espresso/60"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-extrabold text-sm text-ink">{t.tableCode}</span>
                    <Badge tone={tone}>
                      {tOrders.length > 0 && t.status === "available" ? "active order" : t.status}
                    </Badge>
                  </div>
                  <p className="text-xs font-semibold text-ink truncate">{t.label || t.zone}</p>
                  <p className="text-[11px] text-ink-muted">
                    {t.capacity} seats • {tOrders.length} active order{tOrders.length === 1 ? "" : "s"}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Selected Table Panel */}
          {selectedTable && (
            <Card className="lg:col-span-4 p-5 space-y-4 h-fit">
              <div className="flex items-center justify-between border-b border-border pb-3">
                <div>
                  <h2 className="font-extrabold text-base text-ink">
                    Table {selectedTable.tableCode}
                  </h2>
                  <p className="text-xs text-ink-muted">
                    {selectedTable.zone} • {selectedTable.capacity} seats
                  </p>
                </div>
                <Badge tone={selectedTable.status === "available" ? "success" : "warning"}>
                  {selectedTable.status}
                </Badge>
              </div>

              {canManageTable && selectedTable.status !== "inactive" && (
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant={selectedTable.status === "occupied" ? "primary" : "secondary"}
                    className="flex-1"
                    onClick={() => updateTableStatus.mutate({ tableId: selectedTable._id, status: "occupied" })}
                  >
                    Mark Occupied
                  </Button>
                  <Button
                    size="sm"
                    variant={selectedTable.status === "available" ? "primary" : "secondary"}
                    className="flex-1"
                    onClick={() => updateTableStatus.mutate({ tableId: selectedTable._id, status: "available" })}
                  >
                    Mark Available
                  </Button>
                </div>
              )}

              {selectedTable.qrUrl && (
                <a
                  href={selectedTable.qrUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="block w-full text-center text-xs font-semibold py-2 px-3 rounded-lg border border-border hover:bg-subtle text-espresso"
                >
                  Open Table Ordering Menu
                </a>
              )}

              <div className="space-y-2.5 pt-2 border-t border-border">
                <h3 className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                  Active Orders ({selectedOrders.length})
                </h3>
                {selectedOrders.length === 0 ? (
                  <p className="text-xs text-ink-muted">No active dine-in orders for this table.</p>
                ) : (
                  selectedOrders.map((o) => (
                    <div key={o._id} className="p-3 rounded-lg bg-subtle space-y-2 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-bold">{o.orderNumber}</span>
                        <Badge tone="info">{o.orderStatus}</Badge>
                      </div>
                      <ul className="space-y-0.5 text-ink-muted">
                        {o.items.map((i, idx) => (
                          <li key={idx}>
                            {i.quantity}x {i.nameSnapshot}
                          </li>
                        ))}
                      </ul>
                      <div className="flex items-center justify-between pt-1">
                        <span className="font-bold tabular-nums">{formatMoney(o.totalMinor, o.currency)}</span>
                        {canTransitionOrder && o.orderStatus === "ready" && (
                          <Button
                            size="sm"
                            onClick={() => advanceOrder.mutate({ orderId: o._id, status: "completed" })}
                          >
                            Mark Served
                          </Button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
