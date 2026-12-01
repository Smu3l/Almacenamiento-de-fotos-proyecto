import { apiUrl } from "./auth-client";

export interface ApiFolder {
  id: string;
  userId: string;
  parentId: string | null;
  name: string;
  colorAccent: string | null;
  coverFileId: string | null;
  itemCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ApiFile {
  id: string;
  userId: string;
  folderId: string | null;
  originalName: string;
  mimeType: string;
  category: "image" | "video" | "audio" | "document" | "archive" | "other";
  sizeBytes: number;
  storageKey: string;
  thumbSmKey: string | null;
  thumbMdKey: string | null;
  width: number | null;
  height: number | null;
  durationSec: number | null;
  exifJson: Record<string, unknown> | null;
  isStarred: boolean;
  deletedAt: string | null;
  createdAt: string;
}

export interface FilesPage {
  files: ApiFile[];
  nextCursor: string | null;
}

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

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(apiUrl(path), {
    credentials: "include",
    ...init,
    headers: {
      Accept: "application/json",
      ...(init?.headers ?? {}),
    },
  });

  if (!response.ok) {
    let message = `HTTP ${response.status}`;
    try {
      const parsed = await response.json();
      message = parsed?.error?.message ?? message;
    } catch {
      // keep
    }
    throw new Error(message);
  }

  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export function fetchFolders(parentId: string | null): Promise<{ folders: ApiFolder[] }> {
  const qs = parentId ? `?parentId=${encodeURIComponent(parentId)}` : "?parentId=null";
  return request(`/api/folders${qs}`);
}

export function createFolder(name: string, parentId: string | null): Promise<{ folder: ApiFolder }> {
  return request("/api/folders", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, parentId }),
  });
}

export function renameFolder(id: string, name: string): Promise<{ folder: ApiFolder }> {
  return request(`/api/folders/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  });
}

export function moveFolder(id: string, parentId: string | null): Promise<{ folder: ApiFolder }> {
  return request(`/api/folders/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ parentId }),
  });
}

export function deleteFolder(id: string): Promise<{ success: boolean }> {
  return request(`/api/folders/${id}`, { method: "DELETE" });
}

export interface ListFilesParams {
  folderId: string | null;
  category?: string;
  cursor?: string | null;
  limit?: number;
  trashed?: boolean;
}

export function listFiles(params: ListFilesParams): Promise<FilesPage> {
  const search = new URLSearchParams();
  if (params.folderId) search.set("folderId", params.folderId);
  else search.set("folderId", "null");
  if (params.category && params.category !== "all") search.set("category", params.category);
  if (params.cursor) search.set("cursor", params.cursor);
  if (params.limit) search.set("limit", String(params.limit));
  if (params.trashed) search.set("trashed", "true");
  return request(`/api/files?${search.toString()}`);
}

export function updateFile(id: string, patch: { originalName?: string; folderId?: string | null }): Promise<{ file: ApiFile }> {
  return request(`/api/files/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
}

export function deleteFile(id: string, permanent = false): Promise<{ success: boolean }> {
  const qs = permanent ? "?permanent=true" : "";
  return request(`/api/files/${id}${qs}`, { method: "DELETE" });
}

export function thumbnailUrl(id: string, size: "sm" | "md" = "sm"): string {
  return apiUrl(`/api/files/${id}/thumbnail?size=${size}`);
}

export function contentUrl(id: string): string {
  return apiUrl(`/api/files/${id}/content`);
}

export function downloadUrl(id: string): string {
  return apiUrl(`/api/files/${id}/download`);
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const exponent = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** exponent;
  const decimals = exponent === 0 ? 0 : 1;
  return `${value.toFixed(decimals)} ${units[exponent]}`;
}

export function fileIcon(category: ApiFile["category"], mime: string): string {
  if (category === "image") return "IMG";
  if (category === "video") return "VID";
  if (category === "audio") return "AUD";
  if (category === "document") return "DOC";
  if (category === "archive") return "ZIP";
  return "BIN";
}
