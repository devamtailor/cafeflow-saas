import React from "react";
import { Link, NavLink, Outlet, useParams } from "react-router-dom";
import {
  Coffee,
  ClipboardList,
  UtensilsCrossed,
  QrCode,
  Store,
  Package,
  BarChart3,
  Users,
  CreditCard,
  Monitor,
  Flame,
  ExternalLink,
} from "lucide-react";
import { useAuth } from "../stores/authStore";
import { Button } from "../components/ui";

export function WorkspaceLayout() {
  const { orgId = "", storeId = "" } = useParams();
  const { user, workspaces, logout } = useAuth();

  const currentOrg = workspaces.find((w) => w.id === orgId);
  const currentStore = currentOrg?.stores.find((s) => s.id === storeId);

  const navItems = [
    { to: `/org/${orgId}/store/${storeId}/orders`, label: "Orders", icon: ClipboardList },
    { to: `/org/${orgId}/store/${storeId}/menu`, label: "Menu", icon: UtensilsCrossed },
    { to: `/org/${orgId}/store/${storeId}/tables`, label: "Tables & QR", icon: QrCode },
    { to: `/org/${orgId}/store/${storeId}/profile`, label: "Store Profile", icon: Store },
    { to: `/org/${orgId}/store/${storeId}/inventory`, label: "Inventory", icon: Package },
    { to: `/org/${orgId}/store/${storeId}/reports`, label: "Analytics", icon: BarChart3 },
    { to: `/org/${orgId}/members`, label: "Team", icon: Users },
    { to: `/org/${orgId}/subscription`, label: "Subscription", icon: CreditCard },
  ];

  return (
    <div className="min-h-screen bg-canvas flex">
      {/* Sidebar */}
      <aside className="w-60 bg-surface border-r border-border flex flex-col justify-between p-4 shrink-0">
        <div className="space-y-5">
          <Link to="/workspaces" className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-espresso text-white flex items-center justify-center">
              <Coffee size={16} />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-extrabold text-ink truncate">{currentOrg?.name || "CafeFlow"}</p>
              <p className="text-[11px] text-ink-muted truncate">{currentStore?.name || "Organization"}</p>
            </div>
          </Link>

          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold transition ${
                      isActive ? "bg-espresso text-white" : "text-ink-muted hover:bg-subtle hover:text-ink"
                    }`
                  }
                >
                  <Icon size={15} />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>

          {storeId && (
            <div className="pt-3 border-t border-border space-y-1.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-ink-muted px-2">
                Live Operations
              </p>
              <Link
                to={`/org/${orgId}/store/${storeId}/pos`}
                className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold bg-subtle hover:bg-border/60 text-ink"
              >
                <Monitor size={14} /> POS Register
              </Link>
              <Link
                to={`/org/${orgId}/store/${storeId}/kds`}
                className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold bg-kds-surface text-white hover:opacity-90"
              >
                <Flame size={14} className="text-amber-400" /> Kitchen Display (KDS)
              </Link>
              {currentStore?.slug && (
                <Link
                  to={`/s/${currentStore.slug}`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold border border-border hover:bg-subtle text-espresso"
                >
                  <ExternalLink size={14} /> Public Storefront
                </Link>
              )}
            </div>
          )}
        </div>

        <div className="pt-3 border-t border-border space-y-2">
          <p className="text-[11px] text-ink-muted truncate">{user?.email}</p>
          <Button variant="ghost" size="sm" className="w-full justify-start" onClick={() => void logout()}>
            Sign Out
          </Button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-6 overflow-y-auto">
        <Outlet />
      </main>
    </div>
  );
}
