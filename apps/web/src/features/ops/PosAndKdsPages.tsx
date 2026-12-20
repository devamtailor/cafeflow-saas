import React, { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { formatMoney, type KitchenTicketStatus } from "@cafeflow/contracts";
import { apiRequest } from "../../services/api";
import { Badge, Button, Card, Spinner } from "../../components/ui";

export function KdsPage() {
  const { orgId = "", storeId = "" } = useParams();
  const qc = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ["store", orgId, storeId, "kds"],
    refetchInterval: 5000,
    queryFn: () =>
      apiRequest<{
        tickets: {
          _id: string;
          orderNumber: string;
          channel: string;
          tableCodeSnapshot?: string;
          status: KitchenTicketStatus;
          items: { _id: string; nameSnapshot: string; quantity: number; itemStatus: string }[];
        }[];
      }>(`/orgs/${orgId}/stores/${storeId}/kitchen/tickets`),
  });

  const bump = useMutation({
    mutationFn: ({ ticketId, status }: { ticketId: string; status: KitchenTicketStatus }) =>
      apiRequest(`/orgs/${orgId}/stores/${storeId}/kitchen/tickets/${ticketId}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["store", orgId, storeId, "kds"] }),
  });

  const nextMap: Record<KitchenTicketStatus, KitchenTicketStatus | null> = {
    queued: "preparing",
    preparing: "ready",
    ready: "bumped",
    bumped: null,
  };

  return (
    <div className="min-h-screen bg-kds-canvas text-white p-6 space-y-5">
      <div className="flex items-center justify-between border-b border-kds-border pb-4">
        <div>
          <h1 className="text-xl font-extrabold">Kitchen Display System (KDS)</h1>
          <p className="text-xs text-neutral-400">Live store-scoped ticket queue (5s polling)</p>
        </div>
        <Link to={`/org/${orgId}/store/${storeId}/orders`} className="text-xs underline text-amber-400">
          Back to Store
        </Link>
      </div>

      {isLoading ? (
        <Spinner label="Loading kitchen queue..." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {(data?.tickets || []).map((t) => (
            <div key={t._id} className="bg-kds-surface border border-kds-border rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-mono font-bold text-sm text-amber-400">{t.orderNumber}</span>
                <Badge tone={t.status === "ready" ? "success" : "info"}>{t.status.toUpperCase()}</Badge>
              </div>
              <p className="text-xs text-neutral-400">
                {t.channel.toUpperCase()} {t.tableCodeSnapshot ? `• ${t.tableCodeSnapshot}` : ""}
              </p>
              <div className="space-y-1.5 text-sm">
                {t.items.map((i) => (
                  <div key={i._id} className="flex justify-between">
                    <span>{i.quantity}x {i.nameSnapshot}</span>
                  </div>
                ))}
              </div>
              {nextMap[t.status] && (
                <Button
                  className="w-full"
                  onClick={() => bump.mutate({ ticketId: t._id, status: nextMap[t.status]! })}
                >
                  Advance → {nextMap[t.status]}
                </Button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function PosPage() {
  const { orgId = "", storeId = "" } = useParams();
  const [cart, setCart] = useState<Record<string, number>>({});
  const [lastOrder, setLastOrder] = useState<string | null>(null);

  const { data } = useQuery({
    queryKey: ["store", orgId, storeId, "products"],
    queryFn: () =>
      apiRequest<{ products: { _id: string; name: string; basePriceMinor: number; isAvailable: boolean }[] }>(
        `/orgs/${orgId}/stores/${storeId}/products`
      ),
  });

  const products = data?.products || [];
  const entries = Object.entries(cart).filter(([, q]) => q > 0);
  const totalMinor = entries.reduce((sum, [id, q]) => {
    const p = products.find((x) => x._id === id);
    return sum + (p ? p.basePriceMinor * q : 0);
  }, 0);

  const submitPos = useMutation({
    mutationFn: () =>
      apiRequest<{ order: { orderNumber: string } }>(`/orgs/${orgId}/stores/${storeId}/pos/orders`, {
        method: "POST",
        body: JSON.stringify({
          channel: "pos",
          capturePaymentNow: true,
          paymentMethod: "cash",
          items: entries.map(([productId, quantity]) => ({ productId, quantity })),
        }),
      }),
    onSuccess: (res) => {
      setLastOrder(res.order.orderNumber);
      setCart({});
    },
  });

  return (
    <div className="min-h-screen bg-canvas p-5 space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-extrabold text-ink">POS Counter Register</h1>
        <Link to={`/org/${orgId}/store/${storeId}/orders`} className="text-xs font-semibold text-espresso underline">
          Exit POS
        </Link>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 grid grid-cols-2 sm:grid-cols-3 gap-3">
          {products.map((p) => (
            <button
              key={p._id}
              type="button"
              onClick={() => setCart((prev) => ({ ...prev, [p._id]: (prev[p._id] || 0) + 1 }))}
              className="p-4 rounded-xl bg-surface border border-border hover:border-espresso text-left space-y-1 transition"
            >
              <p className="font-bold text-sm text-ink">{p.name}</p>
              <p className="text-xs font-semibold text-crema tabular-nums">{formatMoney(p.basePriceMinor)}</p>
            </button>
          ))}
        </div>
        <Card className="lg:col-span-4 p-5 space-y-4 h-fit">
          <h2 className="font-bold text-sm">Current Ticket</h2>
          {entries.map(([id, q]) => {
            const p = products.find((x) => x._id === id);
            return (
              <div key={id} className="flex justify-between text-xs">
                <span>{q}x {p?.name}</span>
                <span className="tabular-nums">{formatMoney((p?.basePriceMinor || 0) * q)}</span>
              </div>
            );
          })}
          <div className="pt-3 border-t border-border flex justify-between font-extrabold">
            <span>Total</span>
            <span className="tabular-nums">{formatMoney(totalMinor)}</span>
          </div>
          <Button className="w-full" size="lg" disabled={!entries.length || submitPos.isPending} onClick={() => submitPos.mutate()}>
            {submitPos.isPending ? "Processing..." : "Charge Cash & Send to KDS"}
          </Button>
          {lastOrder && <p className="text-xs text-emerald-700 font-mono">Issued: {lastOrder}</p>}
        </Card>
      </div>
    </div>
  );
}

export function PlatformAdminPage() {
  const { data, isLoading } = useQuery({
    queryKey: ["platform", "overview"],
    queryFn: () =>
      apiRequest<{ metrics: { organizations: number; stores: number; users: number; orders: number } }>(
        "/platform/overview"
      ),
  });

  if (isLoading) return <Spinner />;
  const m = data?.metrics;

  return (
    <div className="min-h-screen bg-canvas p-6 max-w-5xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-extrabold text-ink">CafeFlow Platform Administration</h1>
        <Link to="/workspaces" className="text-xs font-semibold text-espresso underline">
          Workspaces
        </Link>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          { label: "Organizations", val: m?.organizations ?? 0 },
          { label: "Stores", val: m?.stores ?? 0 },
          { label: "Users", val: m?.users ?? 0 },
          { label: "Total Orders", val: m?.orders ?? 0 },
        ].map((c) => (
          <Card key={c.label} className="p-5">
            <p className="text-xs text-ink-muted font-semibold">{c.label}</p>
            <p className="text-2xl font-extrabold tabular-nums mt-1">{c.val}</p>
          </Card>
        ))}
      </div>
    </div>
  );
}
