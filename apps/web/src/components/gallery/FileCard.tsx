import type React from "react";
import { apiUrl } from "../../lib/auth-client";
import type { ApiFile } from "../../lib/api";
import { fileIcon, formatBytes } from "../../lib/api";

interface FileCardProps {
  file: ApiFile;
  viewMode: "grid" | "list";
  selected: boolean;
  onToggleSelect: (event: React.MouseEvent) => void;
  onOpen: () => void;
}

export function FileCard({ file, viewMode, selected, onToggleSelect, onOpen }: FileCardProps) {
  const isImage = file.category === "image";
  const isVideo = file.category === "video";

  if (viewMode === "list") {
    return (
      <div
        className={`file-row ${selected ? "is-selected" : ""}`}
        onClick={(e) => {
          if (e.ctrlKey || e.metaKey || e.shiftKey) onToggleSelect(e);
          else onOpen();
        }}
      >
        <span className="file-row__icon">{fileIcon(file.category, file.mimeType)}</span>
        <span className="file-row__name">{file.originalName}</span>
        <span className="file-row__meta">{file.mimeType}</span>
        <span className="file-row__meta">{formatBytes(file.sizeBytes)}</span>
        <span className="file-row__meta">{new Date(file.createdAt).toLocaleDateString()}</span>
        <button
          type="button"
          className="file-row__select"
          onClick={(e) => {
            e.stopPropagation();
            onToggleSelect(e);
          }}
        >
          {selected ? "✓" : ""}
        </button>
      </div>
    );
  }

  return (
    <div
      className={`file-card ${selected ? "is-selected" : ""}`}
      onClick={(e) => {
        if (e.ctrlKey || e.metaKey || e.shiftKey) {
          onToggleSelect(e);
        } else {
          onOpen();
        }
      }}
    >
      <div className="file-card__thumb">
        {isImage || isVideo ? (
          <img
            src={apiUrl(`/api/files/${file.id}/thumbnail?size=sm`)}
            alt={file.originalName}
            loading="lazy"
            draggable={false}
          />
        ) : (
          <div className="file-card__placeholder">{fileIcon(file.category, file.mimeType)}</div>
        )}
        {selected ? <div className="file-card__check">✓</div> : null}
      </div>
      <div className="file-card__info">
        <p className="file-card__name">{file.originalName}</p>
        <p className="file-card__meta">
          {formatBytes(file.sizeBytes)} · {file.mimeType.split("/")[1] ?? file.mimeType}
        </p>
      </div>
    </div>
  );
}
