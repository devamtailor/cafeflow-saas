import React, { useMemo, useState } from "react";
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
  LayoutGrid,
  Shield,
  Menu,
  X,
} from "lucide-react";
import { ROLE_PERMISSIONS, type PermissionKey } from "@cafeflow/contracts";
import { useAuth } from "../stores/authStore";
import { Button } from "../components/ui";

export function WorkspaceLayout() {
  const { orgId = "", storeId = "" } = useParams();
  const { user, workspaces, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const currentOrg = workspaces.find((w) => w.id === orgId);
  const currentStore = currentOrg?.stores.find((s) => s.id === storeId);

  const permissions = useMemo(() => {
    if (user?.isPlatformAdmin) return new Set<PermissionKey>(ROLE_PERMISSIONS.platform_admin);
    const set = new Set<PermissionKey>();
    if (currentOrg?.roleKey) {
      for (const p of ROLE_PERMISSIONS[currentOrg.roleKey] || []) set.add(p);
    }
    if (currentStore?.roleKey) {
      for (const p of ROLE_PERMISSIONS[currentStore.roleKey] || []) set.add(p);
    }
    return set;
  }, [user, currentOrg, currentStore]);

  const can = (perm: PermissionKey) => permissions.has(perm);

  const navItems: { to: string; label: string; icon: React.ComponentType<{ size?: number }>; visible: boolean }[] = [
    { to: `/org/${orgId}/store/${storeId}/orders`, label: "Orders", icon: ClipboardList, visible: Boolean(storeId) && can("order:read") },
    { to: `/org/${orgId}/store/${storeId}/floor`, label: "Waiter Floor", icon: LayoutGrid, visible: Boolean(storeId) && can("table:read") },
    { to: `/org/${orgId}/store/${storeId}/menu`, label: "Menu", icon: UtensilsCrossed, visible: Boolean(storeId) && can("menu:read") },
    { to: `/org/${orgId}/store/${storeId}/tables`, label: "Tables & QR", icon: QrCode, visible: Boolean(storeId) && can("table:manage") },
    { to: `/org/${orgId}/store/${storeId}/profile`, label: "Store Profile", icon: Store, visible: Boolean(storeId) && can("store:profile:write") },
    { to: `/org/${orgId}/store/${storeId}/inventory`, label: "Inventory", icon: Package, visible: Boolean(storeId) && can("inventory:read") },
    { to: `/org/${orgId}/store/${storeId}/reports`, label: "Analytics", icon: BarChart3, visible: Boolean(storeId) && can("report:store:read") },
    { to: `/org/${orgId}/members`, label: "Team", icon: Users, visible: can("member:read") },
    { to: `/org/${orgId}/subscription`, label: "Subscription", icon: CreditCard, visible: can("subscription:read") },
  ].filter((i) => i.visible);

  const sidebarContent = (
    <div className="flex flex-col justify-between h-full">
      <div className="space-y-5">
        <Link to="/workspaces" className="flex items-center gap-2.5" onClick={() => setMobileOpen(false)}>
          <div className="w-8 h-8 rounded-lg bg-espresso text-white flex items-center justify-center">
            <Coffee size={16} />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-extrabold text-ink truncate">{currentOrg?.name || "CafeFlow"}</p>
            <p className="text-[11px] text-ink-muted truncate">{currentStore?.name || "Organization"}</p>
          </div>
        </Link>

        <nav className="space-y-1" aria-label="Workspace navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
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

        {storeId && (can("pos:operate") || can("kitchen:read") || currentStore?.slug) && (
          <div className="pt-3 border-t border-border space-y-1.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-ink-muted px-2">
              Live Operations
            </p>
            {can("pos:operate") && (
              <Link
                to={`/org/${orgId}/store/${storeId}/pos`}
                className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold bg-subtle hover:bg-border/60 text-ink"
              >
                <Monitor size={14} /> POS Register
              </Link>
            )}
            {can("kitchen:read") && (
              <Link
                to={`/org/${orgId}/store/${storeId}/kds`}
                className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold bg-kds-surface text-white hover:opacity-90"
              >
                <Flame size={14} className="text-amber-400" /> Kitchen Display (KDS)
              </Link>
            )}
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

        {user?.isPlatformAdmin && (
          <div className="pt-3 border-t border-border">
            <Link
              to="/platform"
              className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100"
            >
              <Shield size={14} /> Platform Admin
            </Link>
          </div>
        )}
      </div>

      <div className="pt-3 border-t border-border space-y-2">
        <p className="text-[11px] text-ink-muted truncate">{user?.email}</p>
        <Button variant="ghost" size="sm" className="w-full justify-start" onClick={() => void logout()}>
          Sign Out
        </Button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-canvas flex flex-col md:flex-row">
      {/* Mobile Header */}
      <header className="md:hidden flex items-center justify-between px-4 py-3 bg-surface border-b border-border">
        <Link to="/workspaces" className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-espresso text-white flex items-center justify-center">
            <Coffee size={14} />
          </div>
          <span className="text-sm font-extrabold text-ink">{currentOrg?.name || "CafeFlow"}</span>
        </Link>
        <button
          type="button"
          aria-label="Toggle navigation"
          onClick={() => setMobileOpen((v) => !v)}
          className="p-2 rounded-lg hover:bg-subtle text-ink"
        >
          {mobileOpen ? <X size={18} /> : <Menu size={18} />}
        </button>
      </header>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <aside className="md:hidden bg-surface border-b border-border p-4">{sidebarContent}</aside>
      )}

      {/* Desktop Sidebar */}
      <aside className="hidden md:flex w-60 bg-surface border-r border-border flex-col p-4 shrink-0">
        {sidebarContent}
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-4 sm:p-6 overflow-y-auto">
        <Outlet />
      </main>
    </div>
  );
}
