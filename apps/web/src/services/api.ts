import type { ApiErrorBody, ApiSuccess } from "@cafeflow/contracts";

const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://localhost:4000/api/v1";

let accessTokenInMemory: string | null = null;
let refreshInFlight: Promise<string | null> | null = null;

export function setAccessToken(token: string | null) {
  accessTokenInMemory = token;
}

export function getAccessToken(): string | null {
  return accessTokenInMemory;
}

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: unknown[];

  constructor(status: number, code: string, message: string, details?: unknown[]) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function tryRefreshAccessToken(): Promise<string | null> {
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = (async () => {
    try {
      const res = await fetch(`${API_BASE}/auth/refresh`, {
        method: "POST",
        credentials: "include",
      });
      if (!res.ok) {
        accessTokenInMemory = null;
        return null;
      }
      const json = (await res.json()) as ApiSuccess<{ accessToken: string }>;
      accessTokenInMemory = json.data.accessToken;
      return accessTokenInMemory;
    } catch {
      accessTokenInMemory = null;
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();
  return refreshInFlight;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit & { skipAuthRefresh?: boolean } = {}
): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!(options.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (accessTokenInMemory) {
    headers.set("Authorization", `Bearer ${accessTokenInMemory}`);
  }

  let res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    credentials: "include",
  });

  if (res.status === 401 && !options.skipAuthRefresh && !path.startsWith("/auth/")) {
    const refreshed = await tryRefreshAccessToken();
    if (refreshed) {
      headers.set("Authorization", `Bearer ${refreshed}`);
      res = await fetch(`${API_BASE}${path}`, {
        ...options,
        headers,
        credentials: "include",
      });
    }
  }

  const body = (await res.json().catch(() => null)) as ApiSuccess<T> | ApiErrorBody | null;

  if (!res.ok || !body || !body.success) {
    const err = body && !body.success ? body.error : undefined;
    throw new ApiClientError(
      res.status,
      err?.code || "REQUEST_FAILED",
      err?.message || `Request failed with status ${res.status}`,
      err?.details
    );
  }

  return body.data;
}
