import { useRef, useState } from "react";
import { useUploadQueue, collectFilesFromDataTransfer } from "../../lib/uploadQueue";

interface UploadManagerProps {
  folderId?: string | null;
}

export function UploadManager({ folderId = null }: UploadManagerProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const queue = useUploadQueue({ folderId, concurrency: 4 });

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
        <p>Arrastra archivos o carpetas aquí</p>
        <div className="upload-dropzone__actions">
          <button type="button" onClick={() => inputRef.current?.click()}>
            Seleccionar archivos
          </button>
          <button type="button" onClick={() => folderInputRef.current?.click()}>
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

      <div className="upload-manager__controls">
        <span>Progreso global: {queue.overallProgress}%</span>
        {queue.isPaused ? (
          <button type="button" onClick={queue.resume}>
            Reanudar
          </button>
        ) : (
          <button type="button" onClick={queue.pause}>
            Pausar
          </button>
        )}
        <button type="button" onClick={queue.retryFailed}>
          Reintentar fallidos
        </button>
        <button type="button" onClick={queue.clearFinished}>
          Limpiar completados
        </button>
      </div>

      <ul className="upload-manager__list">
        {queue.items.map((item) => (
          <li key={item.id}>
            <span>{item.file.name}</span>
            <span>{item.status}</span>
            <span>{item.progress}%</span>
            {item.error ? <span>{item.error}</span> : null}
          </li>
        ))}
      </ul>
    </div>
  );
}