import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import { apiRequest, setAccessToken } from "../services/api";
import type { RoleKey } from "@cafeflow/contracts";

export interface AuthUser {
  id: string;
  fullName: string;
  email: string;
  isPlatformAdmin: boolean;
}

export interface WorkspaceStore {
  id: string;
  name: string;
  code: string;
  slug: string;
  status: string;
  roleKey?: RoleKey;
}

export interface WorkspaceOrg {
  id: string;
  name: string;
  slug: string;
  roleKey: RoleKey;
  defaultCurrency: string;
  stores: WorkspaceStore[];
}

interface AuthContextValue {
  user: AuthUser | null;
  workspaces: WorkspaceOrg[];
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (fullName: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshWorkspaces: () => Promise<WorkspaceOrg[]>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [workspaces, setWorkspaces] = useState<WorkspaceOrg[]>([]);
  const [loading, setLoading] = useState(true);

  const refreshWorkspaces = useCallback(async () => {
    const data = await apiRequest<{ workspaces: WorkspaceOrg[] }>("/me/workspaces");
    setWorkspaces(data.workspaces || []);
    return data.workspaces || [];
  }, []);

  const hydrate = useCallback(async () => {
    try {
      const refreshed = await apiRequest<{ accessToken: string }>("/auth/refresh", {
        method: "POST",
        skipAuthRefresh: true,
      });
      setAccessToken(refreshed.accessToken);
      const me = await apiRequest<{ user: { _id: string; fullName: string; email: string; isPlatformAdmin: boolean } }>("/me");
      setUser({
        id: me.user._id,
        fullName: me.user.fullName,
        email: me.user.email,
        isPlatformAdmin: Boolean(me.user.isPlatformAdmin),
      });
      await refreshWorkspaces();
    } catch {
      setAccessToken(null);
      setUser(null);
      setWorkspaces([]);
    } finally {
      setLoading(false);
    }
  }, [refreshWorkspaces]);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await apiRequest<{ accessToken: string; user: AuthUser }>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      setAccessToken(res.accessToken);
      setUser(res.user);
      await refreshWorkspaces();
    },
    [refreshWorkspaces]
  );

  const register = useCallback(
    async (fullName: string, email: string, password: string) => {
      await apiRequest("/auth/register", {
        method: "POST",
        body: JSON.stringify({ fullName, email, password }),
      });
      await login(email, password);
    },
    [login]
  );

  const logout = useCallback(async () => {
    try {
      await apiRequest("/auth/logout", { method: "POST" });
    } catch {
      // ignore
    }
    setAccessToken(null);
    setUser(null);
    setWorkspaces([]);
  }, []);

  return (
    <AuthContext.Provider value={{ user, workspaces, loading, login, register, logout, refreshWorkspaces }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
