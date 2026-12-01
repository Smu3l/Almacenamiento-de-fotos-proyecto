import { useCallback, useRef, useState } from "react";
import { apiUrl } from "./auth-client";

export type UploadStatus = "queued" | "uploading" | "done" | "error" | "paused";

export interface UploadItem {
  id: string;
  file: File;
  progress: number;
  status: UploadStatus;
  error: string | null;
  attempts: number;
}

export interface UploadQueueOptions {
  folderId?: string | null;
  concurrency?: number;
  onCompleted?: (item: UploadItem, response: unknown) => void;
}

export interface UploadQueue {
  items: UploadItem[];
  isPaused: boolean;
  addFiles: (files: File[]) => void;
  start: () => void;
  pause: () => void;
  resume: () => void;
  retryFailed: () => void;
  clearFinished: () => void;
  overallProgress: number;
}

function createId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return Math.random().toString(36).slice(2);
}

export function useUploadQueue(options: UploadQueueOptions = {}): UploadQueue {
  const concurrency = options.concurrency ?? 4;
  const folderId = options.folderId ?? null;

  const [items, setItems] = useState<UploadItem[]>([]);
  const [isPaused, setIsPaused] = useState(false);

  const itemsRef = useRef<UploadItem[]>([]);
  itemsRef.current = items;

  const pausedRef = useRef(false);
  const activeRef = useRef(0);
  const pumpScheduled = useRef(false);

  const updateItem = useCallback((id: string, patch: Partial<UploadItem>) => {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    );
  }, []);

  const uploadOne = useCallback(
    (item: UploadItem): Promise<void> => {
      return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("POST", apiUrl("/api/upload"), true);
        xhr.withCredentials = true;

        const form = new FormData();
        form.append("file", item.file, item.file.name);
        if (folderId) form.append("folderId", folderId);

        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable) {
            const progress = Math.round((event.loaded / event.total) * 100);
            updateItem(item.id, { progress, status: "uploading" });
          }
        };

        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            let response: unknown = null;
            try {
              response = JSON.parse(xhr.responseText);
            } catch {
              response = null;
            }
            updateItem(item.id, { progress: 100, status: "done" });
            options.onCompleted?.({ ...item, progress: 100, status: "done" }, response);
            resolve();
          } else {
            let message = `HTTP ${xhr.status}`;
            try {
              const parsed = JSON.parse(xhr.responseText);
              message = parsed?.error?.message ?? message;
            } catch {
              // keep message
            }
            updateItem(item.id, { status: "error", error: message });
            reject(new Error(message));
          }
        };

        xhr.onerror = () => {
          updateItem(item.id, { status: "error", error: "Error de red" });
          reject(new Error("Error de red"));
        };

        updateItem(item.id, { status: "uploading", progress: 0, attempts: item.attempts + 1 });
        xhr.send(form);
      });
    },
    [folderId, options, updateItem],
  );

  const pump = useCallback(() => {
    if (pausedRef.current) return;
    if (pumpScheduled.current) return;
    pumpScheduled.current = true;

    setTimeout(() => {
      pumpScheduled.current = false;
      const current = itemsRef.current;
      const queued = current.filter((i) => i.status === "queued");

      while (activeRef.current < concurrency && queued.length > 0) {
        const item = queued.shift()!;
        // mark as uploading handled in uploadOne; but ensure status
        activeRef.current += 1;
        uploadOne(item)
          .catch(() => undefined)
          .finally(() => {
            activeRef.current = Math.max(0, activeRef.current - 1);
            pump();
          });
      }
    }, 0);
  }, [concurrency, uploadOne]);

  const addFiles = useCallback(
    (files: File[]) => {
      const newItems: UploadItem[] = files.map((file) => ({
        id: createId(),
        file,
        progress: 0,
        status: "queued",
        error: null,
        attempts: 0,
      }));
      setItems((prev) => [...prev, ...newItems]);
      // pump after state update
      setTimeout(pump, 0);
    },
    [pump],
  );

  const start = useCallback(() => {
    pausedRef.current = false;
    setIsPaused(false);
    pump();
  }, [pump]);

  const pause = useCallback(() => {
    pausedRef.current = true;
    setIsPaused(true);
  }, []);

  const resume = useCallback(() => {
    pausedRef.current = false;
    setIsPaused(false);
    pump();
  }, [pump]);

  const retryFailed = useCallback(() => {
    setItems((prev) =>
      prev.map((item) =>
        item.status === "error" ? { ...item, status: "queued", progress: 0, error: null } : item,
      ),
    );
    pausedRef.current = false;
    setIsPaused(false);
    setTimeout(pump, 0);
  }, [pump]);

  const clearFinished = useCallback(() => {
    setItems((prev) => prev.filter((item) => item.status !== "done"));
  }, []);

  const overallProgress = items.length
    ? Math.round(items.reduce((acc, item) => acc + item.progress, 0) / items.length)
    : 0;

  return {
    items,
    isPaused,
    addFiles,
    start,
    pause,
    resume,
    retryFailed,
    clearFinished,
    overallProgress,
  };
}

export async function collectFilesFromDataTransfer(
  dataTransfer: DataTransfer,
): Promise<File[]> {
  const collected: File[] = [];
  const entries: any[] = [];

  for (let i = 0; i < dataTransfer.items.length; i += 1) {
    const item = dataTransfer.items[i];
    if (!item || item.kind !== "file") continue;
    const entry = (item as any).webkitGetAsEntry?.();
    if (entry) entries.push(entry);
    else {
      const file = item.getAsFile();
      if (file) collected.push(file);
    }
  }

  async function traverse(entry: any): Promise<void> {
    if (!entry) return;
    if (entry.isFile) {
      await new Promise<void>((resolve) => {
        entry.file((file: File) => {
          collected.push(file);
          resolve();
        });
      });
    } else if (entry.isDirectory) {
      const reader = entry.createReader();
      const readBatch = (): Promise<any[]> =>
        new Promise((resolve) => reader.readEntries((result: any[]) => resolve(result)));
      let batch = await readBatch();
      while (batch.length > 0) {
        for (const child of batch) {
          await traverse(child);
        }
        batch = await readBatch();
      }
    }
  }

  for (const entry of entries) {
    await traverse(entry);
  }

  return collected;
}