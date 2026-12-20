import React, { useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { formatMoney } from "@cafeflow/contracts";
import { Coffee, QrCode, ShoppingBag, Plus, Minus, CheckCircle2, AlertTriangle } from "lucide-react";
import { apiRequest } from "../../services/api";
import { Badge, Button, Card, Input, Spinner } from "../../components/ui";

interface PublicStoreData {
  store: {
    slug: string;
    displayName: string;
    tagline: string;
    description: string;
    openingHours: string;
    phone: string;
    currency: string;
    deliveryFeeMinor: number;
    branding: { primaryHex: string; accentHex: string; surfaceHex: string };
  };
  categories: { _id: string; name: string; slug: string }[];
  products: {
    _id: string;
    categoryId: string;
    name: string;
    description: string;
    basePriceMinor: number;
    dietaryTags: string[];
    isAvailable: boolean;
  }[];
}

export function PublicStorefrontPage() {
  const { storeSlug = "" } = useParams();
  const [searchParams] = useSearchParams();
  const qrToken = searchParams.get("qr") || "";

  const [selectedCat, setSelectedCat] = useState("all");
  const [cart, setCart] = useState<Record<string, number>>({});
  const [channel, setChannel] = useState<"dine_in" | "takeaway" | "delivery">(qrToken ? "dine_in" : "takeaway");
  const [customerName, setCustomerName] = useState("Guest");
  const [customerPhone, setCustomerPhone] = useState("");
  const [address, setAddress] = useState({ line1: "", city: "", state: "", postalCode: "", phone: "" });
  const [orderResult, setOrderResult] = useState<{ orderNumber: string; totalMinor: number; tableCodeSnapshot?: string } | null>(null);
  const [submitError, setSubmitError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const storeQuery = useQuery({
    queryKey: ["public-store", storeSlug],
    queryFn: () => apiRequest<PublicStoreData>(`/public/stores/${encodeURIComponent(storeSlug)}`),
  });

  const qrQuery = useQuery({
    queryKey: ["public-qr", storeSlug, qrToken],
    enabled: Boolean(qrToken),
    queryFn: () =>
      apiRequest<{ valid: boolean; table: { tableCode: string; label: string; zone: string } }>(
        `/public/stores/${encodeURIComponent(storeSlug)}/qr/${encodeURIComponent(qrToken)}`
      ),
  });

  if (storeQuery.isLoading) return <Spinner label="Loading storefront..." />;
  if (storeQuery.isError || !storeQuery.data) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center p-6">
        <Card className="p-8 text-center max-w-md">
          <h1 className="text-lg font-bold">Storefront Unavailable</h1>
          <p className="text-xs text-ink-muted mt-1">{(storeQuery.error as Error)?.message}</p>
        </Card>
      </div>
    );
  }

  const { store, categories, products } = storeQuery.data;
  const visibleProducts =
    selectedCat === "all" ? products : products.filter((p) => p.categoryId === selectedCat);

  const cartEntries = Object.entries(cart).filter(([, qty]) => qty > 0);
  const cartSubtotalMinor = cartEntries.reduce((sum, [pid, qty]) => {
    const p = products.find((x) => x._id === pid);
    return sum + (p ? p.basePriceMinor * qty : 0);
  }, 0);

  const updateQty = (pid: string, delta: number) => {
    setCart((prev) => {
      const next = Math.max(0, (prev[pid] || 0) + delta);
      return { ...prev, [pid]: next };
    });
  };

  const handleOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError("");
    try {
      setSubmitting(true);
      const idempotencyKey = `web-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const res = await apiRequest<{
        order: { orderNumber: string; totalMinor: number; tableCodeSnapshot?: string };
      }>(`/public/stores/${encodeURIComponent(storeSlug)}/orders`, {
        method: "POST",
        headers: { "Idempotency-Key": idempotencyKey },
        body: JSON.stringify({
          channel,
          qrToken: channel === "dine_in" ? qrToken : undefined,
          customerName,
          customerPhone: customerPhone || undefined,
          paymentMethod: channel === "delivery" ? "cod" : "pay_at_counter",
          deliveryAddress: channel === "delivery" ? address : undefined,
          items: cartEntries.map(([productId, quantity]) => ({ productId, quantity })),
        }),
      });
      setOrderResult(res.order);
      setCart({});
    } catch (err) {
      setSubmitError((err as Error).message || "Could not place order");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen pb-16" style={{ backgroundColor: store.branding.surfaceHex }}>
      <header className="text-white px-4 py-6" style={{ backgroundColor: store.branding.primaryHex }}>
        <div className="max-w-4xl mx-auto space-y-1.5">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ backgroundColor: store.branding.accentHex }}>
              <Coffee size={20} />
            </div>
            <div>
              <h1 className="text-xl font-extrabold">{store.displayName}</h1>
              {store.tagline && <p className="text-xs text-white/80">{store.tagline}</p>}
            </div>
          </div>
          {store.openingHours && <p className="text-[11px] text-white/75 pt-1">{store.openingHours}</p>}
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 mt-5 space-y-5">
        {qrToken && qrQuery.data?.valid && (
          <Card className="p-3.5 flex items-center gap-3 border-emerald-200 bg-emerald-50/70">
            <QrCode size={18} className="text-emerald-700" />
            <div className="text-xs">
              <strong className="font-mono text-emerald-900">{qrQuery.data.table.tableCode}</strong>{" "}
              <span className="text-emerald-800">&bull; {qrQuery.data.table.label || qrQuery.data.table.zone}</span>
            </div>
          </Card>
        )}

        {qrToken && qrQuery.isError && (
          <Card className="p-3.5 flex items-center gap-2.5 border-red-200 bg-red-50 text-xs text-red-800">
            <AlertTriangle size={16} />
            <span>QR Table unavailable: {(qrQuery.error as Error).message}</span>
          </Card>
        )}

        {orderResult && (
          <Card className="p-5 border-emerald-300 bg-emerald-50 space-y-1">
            <div className="flex items-center gap-2 text-emerald-800 font-bold text-sm">
              <CheckCircle2 size={18} /> Order Confirmed — <span className="font-mono">{orderResult.orderNumber}</span>
            </div>
            <p className="text-xs text-emerald-900">
              Total: <strong className="tabular-nums">{formatMoney(orderResult.totalMinor, store.currency)}</strong>
              {orderResult.tableCodeSnapshot ? ` • Table ${orderResult.tableCodeSnapshot}` : ""}
            </p>
          </Card>
        )}

        {/* Categories */}
        <div className="flex gap-2 overflow-x-auto pb-1">
          <Button size="sm" variant={selectedCat === "all" ? "primary" : "secondary"} onClick={() => setSelectedCat("all")}>
            All
          </Button>
          {categories.map((c) => (
            <Button
              key={c._id}
              size="sm"
              variant={selectedCat === c._id ? "primary" : "secondary"}
              onClick={() => setSelectedCat(c._id)}
            >
              {c.name}
            </Button>
          ))}
        </div>

        {/* Product Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {visibleProducts.map((p) => {
            const qty = cart[p._id] || 0;
            return (
              <Card key={p._id} className="p-4 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-bold text-sm text-ink">{p.name}</h3>
                    <Badge tone={p.isAvailable ? "success" : "danger"}>
                      {p.isAvailable ? "Available" : "Sold Out"}
                    </Badge>
                  </div>
                  {p.description && <p className="text-xs text-ink-muted mt-1">{p.description}</p>}
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-border">
                  <span className="font-bold text-sm tabular-nums">{formatMoney(p.basePriceMinor, store.currency)}</span>
                  {p.isAvailable &&
                    (qty > 0 ? (
                      <div className="flex items-center gap-2">
                        <Button size="sm" variant="secondary" onClick={() => updateQty(p._id, -1)}>
                          <Minus size={12} />
                        </Button>
                        <span className="text-xs font-bold tabular-nums w-4 text-center">{qty}</span>
                        <Button size="sm" variant="secondary" onClick={() => updateQty(p._id, 1)}>
                          <Plus size={12} />
                        </Button>
                      </div>
                    ) : (
                      <Button size="sm" onClick={() => updateQty(p._id, 1)}>
                        <Plus size={12} /> Add
                      </Button>
                    ))}
                </div>
              </Card>
            );
          })}
        </div>

        {/* Checkout Card */}
        {cartEntries.length > 0 && (
          <Card className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-sm flex items-center gap-2">
                <ShoppingBag size={16} /> Your Order ({cartEntries.reduce((s, [, q]) => s + q, 0)} items)
              </h2>
              <span className="font-extrabold tabular-nums">{formatMoney(cartSubtotalMinor, store.currency)}</span>
            </div>

            <form onSubmit={handleOrder} className="space-y-3">
              <div className="flex gap-2">
                {(["dine_in", "takeaway", "delivery"] as const).map((ch) => (
                  <Button
                    key={ch}
                    type="button"
                    size="sm"
                    variant={channel === ch ? "primary" : "secondary"}
                    onClick={() => setChannel(ch)}
                  >
                    {ch.replace("_", " ").toUpperCase()}
                  </Button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input label="Your Name" required value={customerName} onChange={(e) => setCustomerName(e.target.value)} />
                <Input label="Phone (optional)" value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} />
              </div>

              {channel === "delivery" && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-border">
                  <Input label="Street / Flat" required value={address.line1} onChange={(e) => setAddress({ ...address, line1: e.target.value })} />
                  <Input label="City" required value={address.city} onChange={(e) => setAddress({ ...address, city: e.target.value })} />
                  <Input label="State" required value={address.state} onChange={(e) => setAddress({ ...address, state: e.target.value })} />
                  <Input label="Postal Code" required value={address.postalCode} onChange={(e) => setAddress({ ...address, postalCode: e.target.value })} />
                  <Input label="Delivery Phone" required value={address.phone} onChange={(e) => setAddress({ ...address, phone: e.target.value })} />
                </div>
              )}

              {submitError && <p className="text-xs text-red-700">{submitError}</p>}

              <Button type="submit" className="w-full" disabled={submitting}>
                {submitting ? "Placing Order..." : `Place ${channel.replace("_", " ")} Order`}
              </Button>
            </form>
          </Card>
        )}
      </main>
    </div>
  );
}
