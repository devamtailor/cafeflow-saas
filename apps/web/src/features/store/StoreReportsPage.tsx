import React, { useState } from "react";
import { useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { formatMoney, ROLE_PERMISSIONS } from "@cafeflow/contracts";
import { apiRequest } from "../../services/api";
import { useAuth } from "../../stores/authStore";
import { Card, EmptyState, Input, Spinner } from "../../components/ui";

interface StoreSalesReport {
  totalRevenueMinor: number;
  orderCount: number;
  avgOrderValueMinor: number;
  byChannel: Record<string, { count: number; revenueMinor: number }>;
  byPaymentMethod: Record<string, { count: number; amountMinor: number }>;
  topProducts: { name: string; qty: number; revenueMinor: number }[];
}

interface OrgConsolidatedReport {
  totalRevenueMinor: number;
  totalOrders: number;
  storeCount: number;
  stores: { storeId: string; storeName: string; storeCode: string; orderCount: number; revenueMinor: number }[];
}

export function StoreReportsPage() {
  const { orgId = "", storeId = "" } = useParams();
  const { user, workspaces } = useAuth();
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const currentOrg = workspaces.find((w) => w.id === orgId);
  const currency = currentOrg?.defaultCurrency || "INR";
  const canReadOrgReport =
    Boolean(user?.isPlatformAdmin) ||
    Boolean(currentOrg && ROLE_PERMISSIONS[currentOrg.roleKey]?.includes("report:org:read"));

  const qs = new URLSearchParams();
  if (fromDate) qs.set("from", new Date(`${fromDate}T00:00:00`).toISOString());
  if (toDate) qs.set("to", new Date(`${toDate}T23:59:59`).toISOString());
  const suffix = qs.toString() ? `?${qs.toString()}` : "";

  const salesQ = useQuery({
    queryKey: ["store", orgId, storeId, "reports", "sales", fromDate, toDate],
    queryFn: () => apiRequest<{ report: StoreSalesReport }>(`/orgs/${orgId}/stores/${storeId}/reports/sales${suffix}`),
  });

  const orgReportQ = useQuery({
    queryKey: ["org", orgId, "reports", "consolidated"],
    enabled: canReadOrgReport,
    queryFn: () => apiRequest<{ consolidated: OrgConsolidatedReport }>(`/orgs/${orgId}/reports/consolidated`),
  });

  if (salesQ.isLoading) return <Spinner label="Loading analytics..." />;
  if (salesQ.isError) {
    return (
      <Card className="p-6 text-sm text-red-700">
        Unable to load sales report: {(salesQ.error as Error).message}
      </Card>
    );
  }

  const report = salesQ.data!.report;
  const channels = Object.entries(report.byChannel);
  const payments = Object.entries(report.byPaymentMethod);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-extrabold text-ink">Sales & Revenue Analytics</h1>
          <p className="text-xs text-ink-muted">Live store-level metrics calculated from persisted MongoDB orders & captured payments.</p>
        </div>
        <div className="flex flex-wrap gap-2 items-end">
          <Input label="From" type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
          <Input label="To" type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
        </div>
      </div>

      {/* Store KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="p-5">
          <p className="text-xs text-ink-muted font-semibold">Total Store Revenue</p>
          <p className="text-2xl font-extrabold tabular-nums mt-1 text-ink">
            {formatMoney(report.totalRevenueMinor, currency)}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs text-ink-muted font-semibold">Completed / Active Orders</p>
          <p className="text-2xl font-extrabold tabular-nums mt-1 text-ink">{report.orderCount}</p>
        </Card>
        <Card className="p-5">
          <p className="text-xs text-ink-muted font-semibold">Average Order Value</p>
          <p className="text-2xl font-extrabold tabular-nums mt-1 text-ink">
            {formatMoney(report.avgOrderValueMinor, currency)}
          </p>
        </Card>
      </div>

      {/* Channel & Payment Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-5 space-y-3">
          <h2 className="text-sm font-bold text-ink">Revenue by Channel</h2>
          {channels.length === 0 ? (
            <p className="text-xs text-ink-muted">No orders in selected period.</p>
          ) : (
            <div className="space-y-3">
              {channels.map(([channel, stats]) => {
                const pct = report.totalRevenueMinor > 0 ? Math.round((stats.revenueMinor / report.totalRevenueMinor) * 100) : 0;
                return (
                  <div key={channel} className="space-y-1 text-xs">
                    <div className="flex justify-between font-semibold">
                      <span className="uppercase">{channel.replace("_", " ")} ({stats.count})</span>
                      <span className="tabular-nums">{formatMoney(stats.revenueMinor, currency)} ({pct}%)</span>
                    </div>
                    <div className="h-2 rounded-full bg-subtle overflow-hidden">
                      <div className="h-full bg-espresso rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <Card className="p-5 space-y-3">
          <h2 className="text-sm font-bold text-ink">Captured Payments by Method</h2>
          {payments.length === 0 ? (
            <p className="text-xs text-ink-muted">No captured payments in selected period.</p>
          ) : (
            <div className="divide-y divide-border text-xs">
              {payments.map(([method, stats]) => (
                <div key={method} className="py-2 flex justify-between">
                  <span className="uppercase font-semibold">{method.replace("_", " ")} ({stats.count})</span>
                  <span className="tabular-nums font-bold">{formatMoney(stats.amountMinor, currency)}</span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Top Products */}
      <Card className="p-5 space-y-3">
        <h2 className="text-sm font-bold text-ink">Top Products</h2>
        {report.topProducts.length === 0 ? (
          <EmptyState title="No sales data yet" description="Place orders through Storefront or POS to populate product rankings." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border text-ink-muted">
                <tr>
                  <th className="py-2 pr-3">Product</th>
                  <th className="py-2 pr-3">Units Sold</th>
                  <th className="py-2">Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {report.topProducts.map((p) => (
                  <tr key={p.name}>
                    <td className="py-2 pr-3 font-semibold text-ink">{p.name}</td>
                    <td className="py-2 pr-3 tabular-nums">{p.qty}</td>
                    <td className="py-2 tabular-nums font-bold">{formatMoney(p.revenueMinor, currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Organization Consolidated Report (Org Owner / Org Admin only) */}
      {canReadOrgReport && orgReportQ.data?.consolidated && (
        <Card className="p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-ink">Organization Consolidated Summary</h2>
              <p className="text-xs text-ink-muted">
                Across {orgReportQ.data.consolidated.storeCount} branches •{" "}
                {orgReportQ.data.consolidated.totalOrders} orders •{" "}
                {formatMoney(orgReportQ.data.consolidated.totalRevenueMinor, currency)}
              </p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border text-ink-muted">
                <tr>
                  <th className="py-2 pr-3">Branch</th>
                  <th className="py-2 pr-3">Code</th>
                  <th className="py-2 pr-3">Orders</th>
                  <th className="py-2">Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {orgReportQ.data.consolidated.stores.map((s) => (
                  <tr key={s.storeId}>
                    <td className="py-2 pr-3 font-semibold text-ink">{s.storeName}</td>
                    <td className="py-2 pr-3 font-mono">{s.storeCode}</td>
                    <td className="py-2 pr-3 tabular-nums">{s.orderCount}</td>
                    <td className="py-2 tabular-nums font-bold">{formatMoney(s.revenueMinor, currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
