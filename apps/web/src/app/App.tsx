import { Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "../stores/authStore";
import { LoginPage, RegisterPage, WorkspacesPage } from "../features/auth/AuthPages";
import { PublicStorefrontPage } from "../features/storefront/PublicStorefrontPage";
import { WorkspaceLayout } from "../layouts/WorkspaceLayout";
import { StoreMenuPage, StoreOrdersPage, StoreTablesPage } from "../features/store/StoreWorkspacePages";
import { StoreProfilePage } from "../features/store/StoreProfilePage";
import { StoreInventoryPage } from "../features/store/StoreInventoryPage";
import { StoreReportsPage } from "../features/store/StoreReportsPage";
import { OrgMembersPage, OrgSubscriptionPage } from "../features/org/OrgMembersAndSubscriptionPages";
import { KdsPage, PlatformAdminPage, PosPage } from "../features/ops/PosAndKdsPages";
import { WaiterFloorPage } from "../features/ops/WaiterFloorPage";
import { Spinner } from "../components/ui";

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <Spinner label="Restoring session..." />;
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        {/* Public Customer Storefront (isolated from staff/admin) */}
        <Route path="/s/:storeSlug" element={<PublicStorefrontPage />} />

        {/* Auth */}
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />

        {/* Authenticated Workspaces & Platform Admin */}
        <Route
          path="/workspaces"
          element={
            <RequireAuth>
              <WorkspacesPage />
            </RequireAuth>
          }
        />
        <Route
          path="/platform"
          element={
            <RequireAuth>
              <PlatformAdminPage />
            </RequireAuth>
          }
        />

        {/* Standalone Full-Screen Operational Surfaces */}
        <Route
          path="/org/:orgId/store/:storeId/pos"
          element={
            <RequireAuth>
              <PosPage />
            </RequireAuth>
          }
        />
        <Route
          path="/org/:orgId/store/:storeId/kds"
          element={
            <RequireAuth>
              <KdsPage />
            </RequireAuth>
          }
        />

        {/* Organization & Store Management Console */}
        <Route
          path="/org/:orgId"
          element={
            <RequireAuth>
              <WorkspaceLayout />
            </RequireAuth>
          }
        >
          <Route path="members" element={<OrgMembersPage />} />
          <Route path="subscription" element={<OrgSubscriptionPage />} />
          <Route path="store/:storeId/orders" element={<StoreOrdersPage />} />
          <Route path="store/:storeId/floor" element={<WaiterFloorPage />} />
          <Route path="store/:storeId/menu" element={<StoreMenuPage />} />
          <Route path="store/:storeId/tables" element={<StoreTablesPage />} />
          <Route path="store/:storeId/profile" element={<StoreProfilePage />} />
          <Route path="store/:storeId/inventory" element={<StoreInventoryPage />} />
          <Route path="store/:storeId/reports" element={<StoreReportsPage />} />
        </Route>

        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </AuthProvider>
  );
}
