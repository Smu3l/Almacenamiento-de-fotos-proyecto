import { createAuthClient } from "better-auth/react";

/**
 * In development Vite proxies /api to the Hono server, so a relative base URL
 * keeps cookies first-party. Set VITE_API_BASE_URL to target another origin.
 */
const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/+$/, "");
const authOrigin =
  apiBaseUrl || (typeof window !== "undefined" ? window.location.origin : "http://localhost:5173");

export const authClient = createAuthClient({
  baseURL: `${authOrigin}/api/auth`,
  fetchOptions: {
    credentials: "include",
  },
});

export const apiUrl = (path: string): string => `${apiBaseUrl}${path}`;