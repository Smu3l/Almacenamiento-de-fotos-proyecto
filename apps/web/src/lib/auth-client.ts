import { createAuthClient } from "better-auth/react";

/**
 * In development Vite proxies /api to the Hono server, so a relative base URL
 * keeps cookies first-party. Set VITE_API_BASE_URL to target another origin.
 */
const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/+$/, "");

export const authClient = createAuthClient({
  baseURL: `${apiBaseUrl}/api/auth`,
  fetchOptions: {
    credentials: "include",
  },
});

export const apiUrl = (path: string): string => `${apiBaseUrl}${path}`;
