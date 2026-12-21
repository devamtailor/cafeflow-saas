import React, { useState } from "react";
import { useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { formatMoney, ROLE_PERMISSIONS, type RoleKey } from "@cafeflow/contracts";
import { apiRequest } from "../../services/api";
import { useAuth } from "../../stores/authStore";
import { Badge, Button, Card, EmptyState, Input, Select, Spinner } from "../../components/ui";

interface OrgMember {
  _id: string;
  roleKey: RoleKey;
  status: "active" | "suspended";
  userId?: { _id: string; fullName: string; email: string };
}

interface PendingInvite {
  _id: string;
  email: string;
  roleKey: RoleKey;
  status: string;
  expiresAt: string;
}

export function OrgMembersPage() {
  const { orgId = "" } = useParams();
  const qc = useQueryClient();
  const { user, workspaces } = useAuth();
  const currentOrg = workspaces.find((w) => w.id === orgId);

  const perms = user?.isPlatformAdmin
    ? ROLE_PERMISSIONS.platform_admin
    : currentOrg
      ? ROLE_PERMISSIONS[currentOrg.roleKey] || []
      : [];
  const canInvite = perms.includes("member:invite");
  const canManage = perms.includes("member:manage");

  const [email, setEmail] = useState("");
  const [roleKey, setRoleKey] = useState<RoleKey>("waiter");
  const [storeId, setStoreId] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [lastToken, setLastToken] = useState<string | null>(null);

  const membersQ = useQuery({
    queryKey: ["org", orgId, "members"],
    queryFn: () =>
      apiRequest<{ members: OrgMember[]; invitations?: PendingInvite[] }>(`/orgs/${orgId}/members`),
  });

  const inviteMut = useMutation({
    mutationFn: () =>
      apiRequest<{ invitation: PendingInvite; devInviteToken?: string }>(`/orgs/${orgId}/invitations`, {
        method: "POST",
        body: JSON.stringify({
          email,
          roleKey,
          storeIds: storeId ? [storeId] : [],
        }),
      }),
    onSuccess: (res) => {
      setEmail("");
      setLastToken(res.devInviteToken || null);
      setFeedback(`Invitation sent to ${res.invitation.email}.`);
      void qc.invalidateQueries({ queryKey: ["org", orgId, "members"] });
    },
    onError: (err: Error) => setFeedback(`Error: ${err.message}`),
  });

  const updateMember = useMutation({
    mutationFn: ({ memberId, body }: { memberId: string; body: { roleKey?: RoleKey; status?: "active" | "suspended" } }) =>
      apiRequest(`/orgs/${orgId}/members/${memberId}`, {
        method: "PATCH",
        body: JSON.stringify(body),
      }),
    onSuccess: () => {
      setFeedback("Member updated.");
      void qc.invalidateQueries({ queryKey: ["org", orgId, "members"] });
    },
    onError: (err: Error) => setFeedback(`Error: ${err.message}`),
  });

  if (membersQ.isLoading) return <Spinner label="Loading team members..." />;
  if (membersQ.isError) {
    return (
      <Card className="p-6 space-y-1">
        <h2 className="text-sm font-bold text-red-700">Access Denied</h2>
        <p className="text-xs text-ink-muted">{(membersQ.error as Error).message}</p>
      </Card>
    );
  }

  const members = membersQ.data?.members || [];
  const invitations = membersQ.data?.invitations || [];
  const stores = currentOrg?.stores || [];

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-extrabold text-ink">Team & Role Management</h1>
          <p className="text-xs text-ink-muted">Manage organization members, store assignments, and staff invitations.</p>
        </div>
        {feedback && (
          <Badge tone={feedback.startsWith("Error") ? "danger" : "success"}>{feedback}</Badge>
        )}
      </div>

      {canInvite && (
        <Card className="p-4 space-y-3">
          <h2 className="text-sm font-bold text-ink">Invite Team Member</h2>
          <form
            className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
            onSubmit={(e) => {
              e.preventDefault();
              setFeedback(null);
              inviteMut.mutate();
            }}
          >
            <Input label="Staff Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="waiter@cafe.com" required />
            <Select label="Role" value={roleKey} onChange={(e) => setRoleKey(e.target.value as RoleKey)}>
              <option value="org_admin">Org Admin</option>
              <option value="store_manager">Store Manager</option>
              <option value="cashier">Cashier</option>
              <option value="kitchen_staff">Kitchen Staff</option>
              <option value="waiter">Waiter</option>
            </Select>
            <Select label="Assign Branch (Optional)" value={storeId} onChange={(e) => setStoreId(e.target.value)}>
              <option value="">All / Org-Level</option>
              {stores.map((s) => (
                <option key={s.id} value={s.id}>{s.name} ({s.code})</option>
              ))}
            </Select>
            <Button type="submit" disabled={!email || inviteMut.isPending}>
              {inviteMut.isPending ? "Inviting..." : "Send Invite"}
            </Button>
          </form>
          {lastToken && (
            <p className="text-[11px] font-mono bg-subtle p-2 rounded text-ink-muted break-all">
              Dev Invite Token: {lastToken}
            </p>
          )}
        </Card>
      )}

      <Card className="p-4 space-y-3">
        <h2 className="text-sm font-bold text-ink">Active Members ({members.length})</h2>
        {members.length === 0 ? (
          <EmptyState title="No members" description="Invite team members above to assign store roles." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border text-ink-muted">
                <tr>
                  <th className="py-2 pr-3">Name</th>
                  <th className="py-2 pr-3">Email</th>
                  <th className="py-2 pr-3">Role</th>
                  <th className="py-2 pr-3">Status</th>
                  {canManage && <th className="py-2">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {members.map((m) => {
                  const isSelf = m.userId?._id === user?.id;
                  const isOwner = m.roleKey === "org_owner";
                  return (
                    <tr key={m._id}>
                      <td className="py-2.5 pr-3 font-semibold text-ink">{m.userId?.fullName || "User"}</td>
                      <td className="py-2.5 pr-3 text-ink-muted">{m.userId?.email || "—"}</td>
                      <td className="py-2.5 pr-3">
                        <Badge tone="info">{m.roleKey.replace("_", " ")}</Badge>
                      </td>
                      <td className="py-2.5 pr-3">
                        <Badge tone={m.status === "active" ? "success" : "danger"}>{m.status}</Badge>
                      </td>
                      {canManage && (
                        <td className="py-2.5">
                          {isOwner || isSelf ? (
                            <span className="text-[11px] text-ink-muted">{isSelf ? "Current user" : "Protected owner"}</span>
                          ) : (
                            <div className="flex items-center gap-2">
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() =>
                                  updateMember.mutate({
                                    memberId: m._id,
                                    body: { status: m.status === "active" ? "suspended" : "active" },
                                  })
                                }
                              >
                                {m.status === "active" ? "Suspend" : "Activate"}
                              </Button>
                            </div>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {invitations.length > 0 && (
        <Card className="p-4 space-y-2">
          <h2 className="text-sm font-bold text-ink">Pending Invitations</h2>
          <div className="divide-y divide-border text-xs">
            {invitations.map((inv) => (
              <div key={inv._id} className="py-2 flex items-center justify-between">
                <span>
                  <strong className="text-ink">{inv.email}</strong> • {inv.roleKey}
                </span>
                <Badge tone="warning">{inv.status}</Badge>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}

interface Plan {
  code: string;
  name: string;
  description: string;
  maxStores: number;
  maxStaff: number;
  features: string[];
  billingInterval: string;
  priceMinor: number | null;
}

interface Subscription {
  planCode: string;
  status: string;
  currentPeriodEnd?: string;
}

export function OrgSubscriptionPage() {
  const { orgId = "" } = useParams();
  const subQ = useQuery({
    queryKey: ["org", orgId, "subscription"],
    queryFn: () =>
      apiRequest<{
        subscription: Subscription | null;
        activePlan: Plan | null;
        availablePlans: Plan[];
        usage: { storeCount: number };
      }>(`/orgs/${orgId}/subscription`),
  });

  if (subQ.isLoading) return <Spinner label="Loading subscription..." />;
  if (subQ.isError) {
    return (
      <Card className="p-6 text-sm text-red-700">
        Unable to load subscription: {(subQ.error as Error).message}
      </Card>
    );
  }

  const { subscription, activePlan, availablePlans = [], usage } = subQ.data!;
  const maxStores = activePlan?.maxStores ?? 1;
  const pct = Math.min(100, Math.round(((usage?.storeCount || 0) / Math.max(1, maxStores)) * 100));

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h1 className="text-xl font-extrabold text-ink">Subscription & Entitlements</h1>
        <p className="text-xs text-ink-muted">Review your current plan tier, branch quota, and available SaaS plans.</p>
      </div>

      <Card className="p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs text-ink-muted font-semibold">Active Plan</p>
            <h2 className="text-lg font-extrabold text-ink">{activePlan?.name || subscription?.planCode || "Starter"}</h2>
          </div>
          <Badge tone={subscription?.status === "active" || subscription?.status === "trial" ? "success" : "warning"}>
            {(subscription?.status || "trial").toUpperCase()}
          </Badge>
        </div>

        <div className="space-y-1.5">
          <div className="flex justify-between text-xs font-semibold">
            <span>Branch Usage</span>
            <span className="tabular-nums">
              {usage?.storeCount || 0} / {maxStores} stores
            </span>
          </div>
          <div className="h-2 rounded-full bg-subtle overflow-hidden">
            <div className="h-full bg-espresso rounded-full" style={{ width: `${pct}%` }} />
          </div>
        </div>

        <p className="text-xs text-ink-muted bg-subtle p-3 rounded-lg">
          <strong>Billing Status:</strong> Automated commercial billing is not connected in this staging environment. Plan upgrades and downgrades are provisioned by CafeFlow Platform Administration.
        </p>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {availablePlans.map((p) => {
          const isCurrent = p.code === activePlan?.code;
          return (
            <Card key={p.code} className={`p-5 space-y-3 ${isCurrent ? "ring-2 ring-espresso" : ""}`}>
              <div className="flex items-center justify-between">
                <h3 className="font-extrabold text-sm text-ink">{p.name}</h3>
                {isCurrent && <Badge tone="success">Current</Badge>}
              </div>
              <p className="text-xs text-ink-muted">{p.description || "Multi-tenant cafe management tier."}</p>
              <p className="text-lg font-extrabold tabular-nums text-ink">
                {p.priceMinor !== null ? `${formatMoney(p.priceMinor)} / ${p.billingInterval}` : "Custom Pricing"}
              </p>
              <ul className="text-xs text-ink-muted space-y-1 pt-2 border-t border-border">
                <li>Up to {p.maxStores} branches</li>
                <li>Up to {p.maxStaff} staff accounts</li>
                {p.features.map((f) => (
                  <li key={f}>• {f}</li>
                ))}
              </ul>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
