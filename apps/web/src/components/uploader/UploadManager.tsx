import { useRef, useState } from "react";
import { useUploadQueue, collectFilesFromDataTransfer } from "../../lib/uploadQueue";

interface UploadManagerProps {
  folderId?: string | null;
}

function statusLabel(status: string): string {
  switch (status) {
    case "queued":
      return "En cola";
    case "uploading":
      return "Subiendo";
    case "done":
      return "Completado";
    case "error":
      return "Error";
    case "paused":
      return "Pausado";
    default:
      return status;
  }
}

export function UploadManager({ folderId = null }: UploadManagerProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const queue = useUploadQueue({ folderId, concurrency: 4 });
  const hasItems = queue.items.length > 0;
  const hasFailed = queue.items.some((item) => item.status === "error");
  const hasFinished = queue.items.some((item) => item.status === "done");

  const handleFiles = (files: File[]) => {
    if (files.length === 0) return;
    queue.addFiles(files);
    queue.start();
  };

  const onInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    handleFiles(files);
    event.target.value = "";
  };

  const onDragOver = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(true);
  };

  const onDragLeave = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
  };

  const onDrop = async (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    const files = await collectFilesFromDataTransfer(event.dataTransfer);
    handleFiles(files);
  };

  return (
    <div className="upload-manager">
      <div
        className={`upload-dropzone ${isDragging ? "is-dragging" : ""}`}
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
      >
        <div className="upload-dropzone__icon" aria-hidden="true">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="17 8 12 3 7 8" />
            <line x1="12" y1="3" x2="12" y2="15" />
          </svg>
        </div>
        <p className="upload-dropzone__title">Arrastra archivos o carpetas aquí</p>
        <p className="upload-dropzone__hint">o usa los botones para elegir desde tu dispositivo</p>
        <div className="upload-dropzone__actions flex gap-3">
          <button type="button" className="btn btn--ghost btn--compact" onClick={() => inputRef.current?.click()}>
            Seleccionar archivos
          </button>
          <button type="button" className="btn btn--ghost btn--compact" onClick={() => folderInputRef.current?.click()}>
            Seleccionar carpeta
          </button>
        </div>
        <input
          ref={inputRef}
          type="file"
          multiple
          hidden
          onChange={onInputChange}
        />
        <input
          ref={folderInputRef}
          type="file"
          multiple
          hidden
          // @ts-ignore - webkitdirectory is non-standard but supported by browsers
          webkitdirectory=""
          onChange={onInputChange}
        />
      </div>

      {hasItems ? (
        <div className="upload-queue glass">
          <div className="upload-queue__header">
            <div className="upload-queue__summary">
              <p className="upload-queue__title">Cola de subida</p>
              <p className="upload-queue__meta">
                {queue.items.length} archivo{queue.items.length === 1 ? "" : "s"} · {queue.overallProgress}% completado
              </p>
            </div>
            <div className="upload-queue__controls flex items-center gap-2">
              {queue.isPaused ? (
                <button type="button" className="btn btn--ghost btn--compact" onClick={queue.resume}>
                  Reanudar
                </button>
              ) : (
                <button type="button" className="btn btn--ghost btn--compact" onClick={queue.pause}>
                  Pausar
                </button>
              )}
              {hasFailed ? (
                <button type="button" className="btn btn--ghost btn--compact" onClick={queue.retryFailed}>
                  Reintentar fallidos
                </button>
              ) : null}
              {hasFinished ? (
                <button type="button" className="btn btn--ghost btn--compact" onClick={queue.clearFinished}>
                  Limpiar completados
                </button>
              ) : null}
            </div>
          </div>

          <div className="upload-queue__progress" role="progressbar" aria-valuenow={queue.overallProgress} aria-valuemin={0} aria-valuemax={100}>
            <span className="upload-queue__progress-fill" style={{ width: `${queue.overallProgress}%` }} />
          </div>

          <ul className="upload-queue__list">
            {queue.items.map((item) => (
              <li key={item.id} className="upload-queue__item">
                <div className="upload-queue__item-info">
                  <span className="upload-queue__item-name" title={item.file.name}>{item.file.name}</span>
                  <span className={`upload-queue__item-status upload-queue__item-status--${item.status}`}>
                    {statusLabel(item.status)}
                    {item.error ? ` · ${item.error}` : ""}
                  </span>
                </div>
                <span className="upload-queue__item-percent">{item.progress}%</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
