import { queryOptions } from "@tanstack/react-query";
import { apiUrl } from "./auth-client";

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  image: string | null;
  emailVerified: boolean;
  storageUsedBytes: number;
  storageQuotaBytes: number;
  createdAt: string;
}

export interface SessionResponse {
  user: SessionUser;
  session: {
    id: string;
    expiresAt: string;
  };
}

async function fetchSession(): Promise<SessionResponse | null> {
  const response = await fetch(apiUrl("/api/me"), {
    credentials: "include",
    headers: { Accept: "application/json" },
  });

  if (response.status === 401) {
    return null;
  }

  if (!response.ok) {
    throw new Error(
      `No se pudo validar la sesión (HTTP ${response.status}).`,
    );
  }

  return (await response.json()) as SessionResponse;
}

export const sessionQueryOptions = queryOptions({
  queryKey: ["auth", "session"] as const,
  queryFn: fetchSession,
  staleTime: 30_000,
  retry: false,
});
