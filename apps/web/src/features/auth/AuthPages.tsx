import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Coffee } from "lucide-react";
import { Button, Card, Input } from "../../components/ui";
import { useAuth } from "../../stores/authStore";
import { apiRequest } from "../../services/api";

export function LoginPage() {
  const { login, workspaces } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      setBusy(true);
      await login(email, password);
      const firstOrg = workspaces[0];
      if (firstOrg?.stores[0]) {
        navigate(`/org/${firstOrg.id}/store/${firstOrg.stores[0].id}/orders`);
      } else {
        navigate("/workspaces");
      }
    } catch (err) {
      setError((err as Error).message || "Sign in failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas flex items-center justify-center p-4">
      <Card className="w-full max-w-md p-7 space-y-5">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-espresso text-white flex items-center justify-center">
            <Coffee size={18} />
          </div>
          <div>
            <h1 className="text-lg font-extrabold text-ink leading-tight">CafeFlow SaaS</h1>
            <p className="text-xs text-ink-muted">Sign in to your workspace</p>
          </div>
        </div>

        <form onSubmit={onSubmit} className="space-y-3.5">
          <Input label="Work Email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="owner@coffeehouse.local" />
          <Input label="Password" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
          {error && <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}
          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? "Signing in..." : "Sign In"}
          </Button>
        </form>

        <div className="text-xs text-ink-muted flex items-center justify-between pt-2 border-t border-border">
          <span>New to CafeFlow?</span>
          <Link to="/register" className="font-semibold text-espresso hover:underline">
            Create account
          </Link>
        </div>
      </Card>
    </div>
  );
}

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      setBusy(true);
      await register(fullName, email, password);
      navigate("/workspaces");
    } catch (err) {
      setError((err as Error).message || "Registration failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas flex items-center justify-center p-4">
      <Card className="w-full max-w-md p-7 space-y-5">
        <div>
          <h1 className="text-lg font-extrabold text-ink">Create CafeFlow Account</h1>
          <p className="text-xs text-ink-muted">Start managing your cafe branches in minutes.</p>
        </div>
        <form onSubmit={onSubmit} className="space-y-3.5">
          <Input label="Full Name" required value={fullName} onChange={(e) => setFullName(e.target.value)} />
          <Input label="Email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <Input label="Password (min 8 chars)" type="password" minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} />
          {error && <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}
          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? "Creating account..." : "Create Account"}
          </Button>
        </form>
        <p className="text-xs text-ink-muted text-center">
          Already have an account?{" "}
          <Link to="/login" className="font-semibold text-espresso hover:underline">
            Sign in
          </Link>
        </p>
      </Card>
    </div>
  );
}

export function WorkspacesPage() {
  const { user, workspaces, refreshWorkspaces, logout } = useAuth();
  const navigate = useNavigate();
  const [orgName, setOrgName] = useState("");
  const [orgSlug, setOrgSlug] = useState("");
  const [storeName, setStoreName] = useState("");
  const [storeCode, setStoreCode] = useState("BR-01");
  const [storeSlug, setStoreSlug] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const handleCreateOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      setBusy(true);
      const res = await apiRequest<{ organization: { _id: string }; initialStore: { _id: string } }>("/orgs", {
        method: "POST",
        body: JSON.stringify({
          name: orgName,
          slug: orgSlug,
          initialStore: { name: storeName, code: storeCode, slug: storeSlug },
        }),
      });
      await refreshWorkspaces();
      navigate(`/org/${res.organization._id}/store/${res.initialStore._id}/orders`);
    } catch (err) {
      setError((err as Error).message || "Failed to create organization");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas p-6">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-extrabold text-ink">Workspaces</h1>
            <p className="text-xs text-ink-muted">Signed in as {user?.email}</p>
          </div>
          <div className="flex items-center gap-2">
            {user?.isPlatformAdmin && (
              <Button variant="secondary" onClick={() => navigate("/platform")}>
                Platform Admin
              </Button>
            )}
            <Button variant="ghost" onClick={() => void logout()}>
              Sign Out
            </Button>
          </div>
        </div>

        {workspaces.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {workspaces.map((org) => (
              <Card key={org.id} className="p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="font-bold text-ink">{org.name}</h2>
                    <p className="text-xs font-mono text-ink-muted">{org.slug} &bull; {org.roleKey}</p>
                  </div>
                </div>
                <div className="space-y-1.5">
                  {org.stores.map((s) => (
                    <Link
                      key={s.id}
                      to={`/org/${org.id}/store/${s.id}/orders`}
                      className="flex items-center justify-between px-3 py-2 rounded-lg border border-border hover:bg-subtle text-xs font-semibold"
                    >
                      <span>{s.name} ({s.code})</span>
                      <span className="text-espresso">Open →</span>
                    </Link>
                  ))}
                </div>
              </Card>
            ))}
          </div>
        )}

        <Card className="p-6 space-y-4">
          <h2 className="text-base font-bold text-ink">Create New Organization & First Store</h2>
          <form onSubmit={handleCreateOrg} className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Input label="Organization Name" required value={orgName} onChange={(e) => setOrgName(e.target.value)} placeholder="The Coffee House" />
            <Input label="Organization Slug" required value={orgSlug} onChange={(e) => setOrgSlug(e.target.value.toLowerCase())} placeholder="the-coffee-house" />
            <Input label="First Branch Name" required value={storeName} onChange={(e) => setStoreName(e.target.value)} placeholder="Pune Flagship" />
            <Input label="Branch Code" required value={storeCode} onChange={(e) => setStoreCode(e.target.value.toUpperCase())} placeholder="PNQ-01" />
            <Input label="Public Storefront Slug" required value={storeSlug} onChange={(e) => setStoreSlug(e.target.value.toLowerCase())} placeholder="coffee-house-pune" />
            <div className="flex items-end">
              <Button type="submit" disabled={busy} className="w-full">
                {busy ? "Creating..." : "Launch Organization"}
              </Button>
            </div>
          </form>
          {error && <p className="text-xs text-red-700">{error}</p>}
        </Card>
      </div>
    </div>
  );
}
