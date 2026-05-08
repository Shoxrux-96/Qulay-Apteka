const configuredBase = import.meta.env.VITE_API_BASE_URL?.trim();
const BASE = configuredBase?.replace(/\/$/, "") || "/api/v1";

export const apiUrl = (path: string) => `${BASE}${path.startsWith("/") ? path : `/${path}`}`;

export const TOKEN_KEY = "access_token";
export const REFRESH_KEY = "refresh_token";

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setTokens = (access: string, refresh: string) => {
  localStorage.setItem(TOKEN_KEY, access);
  localStorage.setItem(REFRESH_KEY, refresh);
};
export const clearTokens = () => {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(REFRESH_KEY);
};

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(apiUrl(path), {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (res.status === 204) return null as T;

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    // If the server says this entity is blocked, redirect immediately
    if (res.status === 403 && data?.detail === "blocked") {
      clearTokens();
      window.location.href = "/blocked";
      return null as T;
    }
    const err = new Error(data?.detail || `Request failed: ${res.status}`) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }
  return data as T;
}

export const api = {
  get: <T = unknown>(path: string) => request<T>("GET", path),
  post: <T = unknown>(path: string, body?: unknown) => request<T>("POST", path, body),
  put: <T = unknown>(path: string, body?: unknown) => request<T>("PUT", path, body),
  patch: <T = unknown>(path: string, body?: unknown) => request<T>("PATCH", path, body),
  delete: <T = unknown>(path: string) => request<T>("DELETE", path),
};
