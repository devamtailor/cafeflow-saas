import { Routes, Route, Navigate } from "react-router-dom";
import { Card } from "../components/ui";

export default function App() {
  return (
    <Routes>
      <Route
        path="/"
        element={
          <div className="min-h-screen flex items-center justify-center p-6">
            <Card className="p-8 max-w-md w-full text-center space-y-2">
              <h1 className="text-xl font-extrabold text-espresso">CafeFlow SaaS</h1>
              <p className="text-sm text-ink-muted">
                Multi-Tenant Cafe & Restaurant Operating System — Phase 0 Foundation Ready.
              </p>
            </Card>
          </div>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
