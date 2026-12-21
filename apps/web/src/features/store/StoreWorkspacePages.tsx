import React, { useState } from "react";
import { useParams } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { formatMoney, type OrderStatus } from "@cafeflow/contracts";
import { apiRequest } from "../../services/api";
import { Badge, Button, Card, EmptyState, Input, Spinner } from "../../components/ui";

export function StoreOrdersPage() {
  const { orgId = "", storeId = "" } = useParams();
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ["store", orgId, storeId, "orders"],
    queryFn: () =>
      apiRequest<{
        orders: {
          _id: string;
          orderNumber: string;
          channel: string;
          tableCodeSnapshot?: string;
          customerName: string;
          orderStatus: OrderStatus;
          paymentStatus: string;
          totalMinor: number;
          currency: string;
          items: { nameSnapshot: string; quantity: number; lineSubtotalMinor: number }[];
        }[];
      }>(`/orgs/${orgId}/stores/${storeId}/orders`),
  });

  const transition = useMutation({
    mutationFn: ({ orderId, status }: { orderId: string; status: OrderStatus }) =>
      apiRequest(`/orgs/${orgId}/stores/${storeId}/orders/${orderId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["store", orgId, storeId, "orders"] }),
  });

  if (isLoading) return <Spinner />;
  const orders = data?.orders || [];

  const nextStatus: Partial<Record<OrderStatus, OrderStatus>> = {
    pending: "preparing",
    confirmed: "preparing",
    preparing: "ready",
    ready: "completed",
  };

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-extrabold text-ink">Store Orders</h1>
      {orders.length === 0 ? (
        <EmptyState title="No orders yet" description="Orders from QR storefront, takeaway, delivery, and POS will appear here." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {orders.map((o) => (
            <Card key={o._id} className="p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <span className="font-mono text-xs font-bold">{o.orderNumber}</span>
                  <span className="text-xs text-ink-muted ml-2">
                    {o.channel.toUpperCase()} {o.tableCodeSnapshot ? `• ${o.tableCodeSnapshot}` : ""}
                  </span>
                </div>
                <div className="flex gap-1.5">
                  <Badge tone={o.orderStatus === "completed" ? "success" : "warning"}>{o.orderStatus}</Badge>
                  <Badge tone={o.paymentStatus === "paid" ? "success" : "neutral"}>{o.paymentStatus}</Badge>
                </div>
              </div>
              <div className="text-xs space-y-1 bg-subtle p-2.5 rounded-lg">
                {o.items.map((i, idx) => (
                  <div key={idx} className="flex justify-between">
                    <span>{i.quantity}x {i.nameSnapshot}</span>
                    <span className="tabular-nums">{formatMoney(i.lineSubtotalMinor, o.currency)}</span>
                  </div>
                ))}
              </div>
              <div className="flex items-center justify-between pt-1">
                <span className="font-bold text-sm tabular-nums">{formatMoney(o.totalMinor, o.currency)}</span>
                {nextStatus[o.orderStatus] && (
                  <Button
                    size="sm"
                    onClick={() => transition.mutate({ orderId: o._id, status: nextStatus[o.orderStatus]! })}
                  >
                    Mark {nextStatus[o.orderStatus]}
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export function StoreTablesPage() {
  const { orgId = "", storeId = "" } = useParams();
  const qc = useQueryClient();
  const [tableCode, setTableCode] = useState("");
  const [label, setLabel] = useState("");

  const { data, isLoading } = useQuery({
    queryKey: ["store", orgId, storeId, "tables"],
    queryFn: () =>
      apiRequest<{
        tables: { _id: string; tableCode: string; label: string; status: string; qrUrl: string; qrDataUrl: string }[];
      }>(`/orgs/${orgId}/stores/${storeId}/tables`),
  });

  const createTable = useMutation({
    mutationFn: () =>
      apiRequest(`/orgs/${orgId}/stores/${storeId}/tables`, {
        method: "POST",
        body: JSON.stringify({ tableCode, label }),
      }),
    onSuccess: () => {
      setTableCode("");
      setLabel("");
      void qc.invalidateQueries({ queryKey: ["store", orgId, storeId, "tables"] });
    },
  });

  const rotateQr = useMutation({
    mutationFn: (tableId: string) =>
      apiRequest(`/orgs/${orgId}/stores/${storeId}/tables/${tableId}/qr/rotate`, { method: "POST" }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["store", orgId, storeId, "tables"] }),
  });

  if (isLoading) return <Spinner />;

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-extrabold text-ink">Tables & Opaque QR Codes</h1>
      <Card className="p-4 flex flex-wrap gap-3 items-end">
        <Input label="Table Code" value={tableCode} onChange={(e) => setTableCode(e.target.value.toUpperCase())} placeholder="T-04" />
        <Input label="Label" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Window Booth" />
        <Button onClick={() => createTable.mutate()} disabled={!tableCode}>
          Add Table & QR
        </Button>
      </Card>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {(data?.tables || []).map((t) => (
          <Card key={t._id} className="p-4 space-y-3 text-center">
            <div className="flex items-center justify-between">
              <span className="font-mono font-bold text-sm">{t.tableCode}</span>
              <Badge tone={t.status === "inactive" ? "danger" : "success"}>{t.status}</Badge>
            </div>
            {t.qrDataUrl && <img src={t.qrDataUrl} alt={t.tableCode} className="w-40 h-40 mx-auto" />}
            <p className="text-[10px] font-mono text-ink-muted break-all">{t.qrUrl}</p>
            <Button size="sm" variant="secondary" className="w-full" onClick={() => rotateQr.mutate(t._id)}>
              Rotate QR Token
            </Button>
          </Card>
        ))}
      </div>
    </div>
  );
}

export function StoreMenuPage() {
  const { orgId = "", storeId = "" } = useParams();
  const qc = useQueryClient();
  const [catName, setCatName] = useState("");
  const [prodName, setProdName] = useState("");
  const [prodPrice, setProdPrice] = useState("200");
  const [selectedCat, setSelectedCat] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const catsQuery = useQuery({
    queryKey: ["store", orgId, storeId, "categories"],
    queryFn: () => apiRequest<{ categories: { _id: string; name: string; slug: string }[] }>(`/orgs/${orgId}/stores/${storeId}/categories`),
  });
  const prodsQuery = useQuery({
    queryKey: ["store", orgId, storeId, "products"],
    queryFn: () => apiRequest<{ products: { _id: string; name: string; basePriceMinor: number; isAvailable: boolean }[] }>(`/orgs/${orgId}/stores/${storeId}/products`),
  });

  const addCat = useMutation({
    mutationFn: () =>
      apiRequest(`/orgs/${orgId}/stores/${storeId}/categories`, {
        method: "POST",
        body: JSON.stringify({
          name: catName.trim(),
          slug: catName.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, ""),
        }),
      }),
    onSuccess: () => {
      setCatName("");
      setFormError(null);
      void qc.invalidateQueries({ queryKey: ["store", orgId, storeId, "categories"] });
    },
    onError: (err: Error) => setFormError(err.message),
  });

  const addProd = useMutation({
    mutationFn: ({ categoryId, name, basePriceMinor }: { categoryId: string; name: string; basePriceMinor: number }) =>
      apiRequest(`/orgs/${orgId}/stores/${storeId}/products`, {
        method: "POST",
        body: JSON.stringify({ categoryId, name, basePriceMinor }),
      }),
    onSuccess: () => {
      setProdName("");
      setFormError(null);
      void qc.invalidateQueries({ queryKey: ["store", orgId, storeId, "products"] });
    },
    onError: (err: Error) => setFormError(err.message),
  });

  const handleAddProduct = () => {
    const trimmedName = prodName.trim();
    const categoryId = selectedCat || catsQuery.data?.categories[0]?._id || "";
    const parsedPrice = Number(prodPrice);

    if (!trimmedName) {
      setFormError("Product name is required.");
      return;
    }
    if (!categoryId) {
      setFormError("Create and select a category before adding a product.");
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setFormError("Price must be a valid non-negative number.");
      return;
    }

    setFormError(null);
    addProd.mutate({
      categoryId,
      name: trimmedName,
      basePriceMinor: Math.round(parsedPrice * 100),
    });
  };

  const categories = catsQuery.data?.categories || [];

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-extrabold text-ink">Menu & Products</h1>
      {formError && (
        <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 font-medium">
          {formError}
        </div>
      )}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card className="p-4 flex gap-2 items-end">
          <Input label="New Category" value={catName} onChange={(e) => setCatName(e.target.value)} placeholder="Cold Brew" />
          <Button onClick={() => addCat.mutate()} disabled={!catName.trim() || addCat.isPending}>Add</Button>
        </Card>
        <Card className="p-4 flex flex-wrap gap-2 items-end">
          <Input label="Product Name" value={prodName} onChange={(e) => setProdName(e.target.value)} placeholder="Iced Mocha" />
          <Input
            label="Price (₹)"
            type="number"
            min="0"
            step="0.01"
            value={prodPrice}
            onChange={(e) => setProdPrice(e.target.value)}
            className="w-24"
          />
          <select
            aria-label="Category"
            className="h-9 px-2 rounded-lg border border-border text-xs bg-surface"
            value={selectedCat || categories[0]?._id || ""}
            onChange={(e) => setSelectedCat(e.target.value)}
          >
            {categories.length === 0 ? (
              <option value="">No categories yet</option>
            ) : (
              categories.map((c) => (
                <option key={c._id} value={c._id}>{c.name}</option>
              ))
            )}
          </select>
          <Button onClick={handleAddProduct} disabled={!prodName.trim() || categories.length === 0 || addProd.isPending}>
            Add Item
          </Button>
        </Card>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {(prodsQuery.data?.products || []).map((p) => (
          <Card key={p._id} className="p-4 flex items-center justify-between">
            <div>
              <p className="font-bold text-sm">{p.name}</p>
              <p className="text-xs text-ink-muted tabular-nums">{formatMoney(p.basePriceMinor)}</p>
            </div>
            <Badge tone={p.isAvailable ? "success" : "danger"}>{p.isAvailable ? "Available" : "Unavailable"}</Badge>
          </Card>
        ))}
      </div>
    </div>
  );
}
