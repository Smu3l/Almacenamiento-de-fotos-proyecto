import { useEffect, useMemo, useRef, useState } from "react";
import type React from "react";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { authClient, apiUrl } from "../../lib/auth-client";
import { describeAuthError } from "../../lib/auth-errors";
import { sessionQueryOptions, type SessionUser } from "../../lib/session";
import { FolderTree } from "../../components/explorer/FolderTree";
import { VirtualFileGrid } from "../../components/gallery/VirtualFileGrid";
import { UniversalViewer } from "../../components/viewer/UniversalViewer";
import { UploadManager } from "../../components/uploader/UploadManager";
import {
  listFiles,
  fetchFolders,
  createFolder,
  renameFolder,
  deleteFolder,
  updateFile,
  deleteFile,
  formatBytes,
  type ApiFile,
  type ApiFolder,
} from "../../lib/api";

export const Route = createFileRoute("/_authenticated/dashboard")({
  component: DashboardPage,
});

function initialsOf(user: SessionUser): string {
  const source = user.name.trim() || user.email;
  return source
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
}

const CATEGORIES: { key: string; label: string }[] = [
  { key: "all", label: "Todos" },
  { key: "image", label: "Fotos" },
  { key: "video", label: "Videos" },
  { key: "document", label: "Documentos" },
  { key: "archive", label: "Comprimidos" },
  { key: "audio", label: "Audio" },
];

function DashboardPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: session } = useQuery(sessionQueryOptions);

  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [breadcrumbs, setBreadcrumbs] = useState<{ id: string | null; name: string }[]>([
    { id: null, name: "Mi unidad" },
  ]);
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [category, setCategory] = useState<string>("all");
  const [trashed, setTrashed] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [lastSelectedIndex, setLastSelectedIndex] = useState<number | null>(null);
  const [columns, setColumns] = useState(4);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);

  const gridRef = useRef<HTMLDivElement | null>(null);

  // Compute columns based on container width
  useEffect(() => {
    const update = () => {
      const width = gridRef.current?.clientWidth ?? window.innerWidth;
      if (width < 640) setColumns(2);
      else if (width < 900) setColumns(3);
      else if (width < 1280) setColumns(4);
      else setColumns(6);
    };
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  // Files infinite query
  const filesQuery = useInfiniteQuery({
    queryKey: ["files", currentFolderId, category, trashed],
    queryFn: ({ pageParam }) =>
      listFiles({
        folderId: currentFolderId,
        category,
        cursor: pageParam ?? null,
        limit: 60,
        trashed,
      }),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
  });

  const files: ApiFile[] = useMemo(
    () => filesQuery.data?.pages.flatMap((p) => p.files) ?? [],
    [filesQuery.data],
  );

  const signOut = useMutation({
    mutationFn: async () => {
      const { error } = await authClient.signOut();
      if (error) throw new Error(describeAuthError(error.code, error.message));
    },
    onSuccess: async () => {
      await queryClient.cancelQueries({ queryKey: sessionQueryOptions.queryKey });
      queryClient.setQueryData(sessionQueryOptions.queryKey, null);
      await navigate({ to: "/login", replace: true });
    },
  });

  if (!session) return null;
  const { user } = session;

  const navigateFolder = (folderId: string | null, name?: string) => {
    setSelectedIds(new Set());
    setLastSelectedIndex(null);
    setCurrentFolderId(folderId);
    if (folderId === null) {
      setBreadcrumbs([{ id: null, name: "Mi unidad" }]);
    } else if (name) {
      // build path by finding; fallback append
      setBreadcrumbs((prev) => {
        const idx = prev.findIndex((b) => b.id === folderId);
        if (idx >= 0) return prev.slice(0, idx + 1);
        return [...prev, { id: folderId, name }];
      });
    }
    setTrashed(false);
  };

  const handleBreadcrumb = (index: number) => {
    const target = breadcrumbs[index];
    if (!target) return;
    setBreadcrumbs(breadcrumbs.slice(0, index + 1));
    setCurrentFolderId(target.id);
    setSelectedIds(new Set());
    setLastSelectedIndex(null);
    setTrashed(false);
  };

  const handleToggleSelect = (id: string, index: number, event: React.MouseEvent) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (event.shiftKey && lastSelectedIndex !== null) {
        const start = Math.min(lastSelectedIndex, index);
        const end = Math.max(lastSelectedIndex, index);
        const rangeIds = files.slice(start, end + 1).map((f) => f.id);
        if (!(event.ctrlKey || event.metaKey)) next.clear();
        rangeIds.forEach((rid) => next.add(rid));
      } else if (event.ctrlKey || event.metaKey) {
        if (next.has(id)) next.delete(id);
        else next.add(id);
      } else {
        next.clear();
        next.add(id);
      }
      return next;
    });
    setLastSelectedIndex(index);
  };

  const handleOpen = (index: number) => {
    setViewerIndex(index);
  };

  // Folder actions
  const handleCreateFolder = async () => {
    const name = window.prompt("Nombre de la nueva carpeta:");
    if (!name) return;
    try {
      await createFolder(name.trim(), currentFolderId);
      queryClient.invalidateQueries({ queryKey: ["folders"] });
    } catch (e) {
      alert((e as Error).message);
    }
  };

  const handleRenameFolder = async (folder: ApiFolder) => {
    const name = window.prompt("Nuevo nombre:", folder.name);
    if (!name || name === folder.name) return;
    try {
      await renameFolder(folder.id, name.trim());
      queryClient.invalidateQueries({ queryKey: ["folders"] });
    } catch (e) {
      alert((e as Error).message);
    }
  };

  const handleDeleteFolder = async (folder: ApiFolder) => {
    if (!confirm(`¿Eliminar la carpeta "${folder.name}"?`)) return;
    try {
      await deleteFolder(folder.id);
      if (currentFolderId === folder.id) navigateFolder(null);
      queryClient.invalidateQueries({ queryKey: ["folders"] });
    } catch (e) {
      alert((e as Error).message);
    }
  };

  // File actions (single)
  const handleRenameFile = async (file: ApiFile) => {
    const name = window.prompt("Nuevo nombre:", file.originalName);
    if (!name || name === file.originalName) return;
    try {
      await updateFile(file.id, { originalName: name.trim() });
      filesQuery.refetch();
    } catch (e) {
      alert((e as Error).message);
    }
  };

  const handleMoveFile = async (file: ApiFile) => {
    const target = window.prompt("ID de carpeta destino (vacío para raíz):", file.folderId ?? "");
    try {
      await updateFile(file.id, { folderId: target ? target.trim() : null });
      filesQuery.refetch();
    } catch (e) {
      alert((e as Error).message);
    }
  };

  const handleDeleteFile = async (file: ApiFile, permanent = false) => {
    if (!confirm(permanent ? "¿Borrar definitivamente?" : "¿Mover a papelera?")) return;
    try {
      await deleteFile(file.id, permanent);
      filesQuery.refetch();
      queryClient.invalidateQueries({ queryKey: ["files"] });
    } catch (e) {
      alert((e as Error).message);
    }
  };

  // Batch actions
  const handleBatchDelete = async (permanent = false) => {
    if (selectedIds.size === 0) return;
    if (!confirm(permanent ? "¿Borrar definitivamente la selección?" : "¿Mover selección a papelera?")) return;
    try {
      await Promise.all([...selectedIds].map((id) => deleteFile(id, permanent)));
      setSelectedIds(new Set());
      filesQuery.refetch();
    } catch (e) {
      alert((e as Error).message);
    }
  };

  const handleBatchMove = async () => {
    if (selectedIds.size === 0) return;
    const target = window.prompt("ID de carpeta destino (vacío para raíz):", "");
    try {
      await Promise.all([...selectedIds].map((id) => updateFile(id, { folderId: target ? target.trim() : null })));
      setSelectedIds(new Set());
      filesQuery.refetch();
    } catch (e) {
      alert((e as Error).message);
    }
  };

  const handleDownloadSelected = () => {
    selectedIds.forEach((id) => {
      const f = files.find((x) => x.id === id);
      if (!f) return;
      const a = document.createElement("a");
      a.href = apiUrl(`/api/files/${id}/download`);
      a.download = f.originalName;
      document.body.appendChild(a);
      a.click();
      a.remove();
    });
  };

  const storageRatio =
    user.storageQuotaBytes > 0
      ? Math.min(user.storageUsedBytes / user.storageQuotaBytes, 1)
      : 0;

  return (
    <div className="explorer">
      <aside className="explorer__sidebar glass">
        <div className="explorer__sidebar-top">
          <div className="explorer__brand">
            <span className="dashboard__mark">V</span>
            <div>
              <p className="dashboard__brand-name">{import.meta.env.VITE_APP_NAME || "Velum"}</p>
              <p className="dashboard__brand-sub">Archivo personal</p>
            </div>
          </div>

          <div className="explorer__section">
            <p className="explorer__section-label">Carpetas</p>
            <FolderTree currentFolderId={currentFolderId} onNavigate={(id, name) => navigateFolder(id, name)} />
          </div>

          <div className="explorer__section">
            <p className="explorer__section-label">Almacenamiento</p>
            <div className="meter" role="presentation">
              <span className="meter__fill" style={{ width: `${Math.max(storageRatio * 100, 2)}%` }} />
            </div>
            <p className="explorer__storage-meta">
              {formatBytes(user.storageUsedBytes)} de {formatBytes(user.storageQuotaBytes)}
            </p>
          </div>
        </div>

        <div className="explorer__sidebar-bottom">
          <div className="explorer__user">
            <p className="explorer__user-name">{user.name}</p>
            <p className="explorer__user-email">{user.email}</p>
          </div>
          <button
            type="button"
            className="btn btn--ghost btn--compact"
            onClick={() => signOut.mutate()}
            disabled={signOut.isPending}
          >
            {signOut.isPending ? "Saliendo…" : "Cerrar sesión"}
          </button>
        </div>
      </aside>

      <main className="explorer__main">
        <header className="explorer__topbar glass">
          <div className="explorer__topbar-left">
            <nav className="breadcrumbs" aria-label="Ruta">
              {breadcrumbs.map((b, i) => (
                <span key={`${b.id ?? "root"}-${i}`} className="breadcrumbs__item">
                  {i > 0 ? <span className="breadcrumbs__sep">/</span> : null}
                  <button
                    type="button"
                    className={`breadcrumbs__link ${i === breadcrumbs.length - 1 ? "is-current" : ""}`}
                    onClick={() => handleBreadcrumb(i)}
                  >
                    {b.name}
                  </button>
                </span>
              ))}
            </nav>
          </div>
          <div className="explorer__topbar-right">
            <div className="explorer__filters">
              {CATEGORIES.map((c) => (
                <button
                  key={c.key}
                  type="button"
                  className={`chip ${category === c.key && !trashed ? "is-active" : ""}`}
                  onClick={() => {
                    setCategory(c.key);
                    setTrashed(false);
                  }}
                >
                  {c.label}
                </button>
              ))}
              <button
                type="button"
                className={`chip ${trashed ? "is-active" : ""}`}
                onClick={() => setTrashed(true)}
              >
                Papelera
              </button>
            </div>
            <div className="explorer__view-toggle">
              <button
                type="button"
                className={`icon-btn ${viewMode === "grid" ? "is-active" : ""}`}
                onClick={() => setViewMode("grid")}
                aria-label="Vista cuadrícula"
              >
                ▦
              </button>
              <button
                type="button"
                className={`icon-btn ${viewMode === "list" ? "is-active" : ""}`}
                onClick={() => setViewMode("list")}
                aria-label="Vista lista"
              >
                ☰
              </button>
            </div>
            <button type="button" className="btn btn--primary btn--compact" onClick={handleCreateFolder}>
              Nueva carpeta
            </button>
          </div>
        </header>

        <div className="explorer__upload">
          <UploadManager folderId={currentFolderId} />
        </div>

        <div className="explorer__content" ref={gridRef}>
          {filesQuery.isLoading ? (
            <div className="explorer__loading">Cargando archivos…</div>
          ) : files.length === 0 ? (
            <div className="explorer__empty">
              <div className="explorer__empty-icon" aria-hidden="true">
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
                </svg>
              </div>
              <p className="explorer__empty-title">Esta carpeta está vacía</p>
              <p className="explorer__empty-subtitle">
                Sube fotos, videos o documentos arrastrándolos aquí o usa los botones superiores.
              </p>
            </div>
          ) : (
            <VirtualFileGrid
              files={files}
              hasNextPage={!!filesQuery.hasNextPage}
              isFetchingNextPage={filesQuery.isFetchingNextPage}
              fetchNextPage={() => filesQuery.fetchNextPage()}
              viewMode={viewMode}
              selectedIds={selectedIds}
              onToggleSelect={handleToggleSelect}
              onOpen={handleOpen}
              columns={columns}
            />
          )}
        </div>

        {selectedIds.size > 0 ? (
          <div className="batch-bar glass-elevated">
            <span>{selectedIds.size} seleccionados</span>
            <button type="button" onClick={handleBatchMove}>
              Mover
            </button>
            <button type="button" onClick={handleDownloadSelected}>
              Descargar
            </button>
            <button type="button" onClick={() => handleBatchDelete(false)}>
              Papelera
            </button>
            <button type="button" onClick={() => handleBatchDelete(true)}>
              Borrar definitivo
            </button>
            <button type="button" onClick={() => setSelectedIds(new Set())}>
              Limpiar
            </button>
          </div>
        ) : null}

        {viewerIndex !== null ? (
          <UniversalViewer
            files={files}
            index={viewerIndex}
            onClose={() => setViewerIndex(null)}
            onIndexChange={setViewerIndex}
          />
        ) : null}
      </main>
    </div>
  );
}
