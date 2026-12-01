import { useEffect, useState, useCallback, useRef } from "react";
import type React from "react";
import { contentUrl, downloadUrl, thumbnailUrl, type ApiFile } from "../../lib/api";

interface UniversalViewerProps {
  files: ApiFile[];
  index: number;
  onClose: () => void;
  onIndexChange: (index: number) => void;
}

function exifValue(exif: Record<string, unknown> | null, keys: string[]): string | null {
  if (!exif) return null;
  for (const key of keys) {
    const v = exif[key];
    if (v !== undefined && v !== null && String(v).trim() !== "") {
      return String(v);
    }
  }
  return null;
}

function isTextLike(file: ApiFile): boolean {
  const m = file.mimeType.toLowerCase();
  return (
    m.startsWith("text/") ||
    m === "application/json" ||
    m === "application/xml" ||
    m === "application/javascript" ||
    m === "application/x-yaml" ||
    /\.(txt|md|json|xml|js|ts|css|html|csv|log)$/i.test(file.originalName)
  );
}

function isPdf(file: ApiFile): boolean {
  return file.mimeType === "application/pdf" || /\.pdf$/i.test(file.originalName);
}

export function UniversalViewer({ files, index, onClose, onIndexChange }: UniversalViewerProps) {
  const file = files[index];
  const [showOriginal, setShowOriginal] = useState(false);
  const [exifOpen, setExifOpen] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const dragStart = useRef<{ x: number; y: number; px: number; py: number } | null>(null);
  const [textContent, setTextContent] = useState<string | null>(null);
  const [textLoading, setTextLoading] = useState(false);

  // Reset per-file state
  useEffect(() => {
    setShowOriginal(false);
    setExifOpen(false);
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setTextContent(null);
  }, [file?.id]);

  // Keyboard navigation
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowLeft" && index > 0) onIndexChange(index - 1);
      else if (e.key === "ArrowRight" && index < files.length - 1) onIndexChange(index + 1);
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [index, files.length, onClose, onIndexChange]);

  // Preload adjacent thumbnails
  useEffect(() => {
    for (const offset of [-1, 1]) {
      const adj = files[index + offset];
      if (adj && adj.category === "image" && adj.thumbMdKey) {
        const img = new Image();
        img.src = thumbnailUrl(adj.id, "md");
      }
    }
  }, [index, files]);

  // Load text content
  useEffect(() => {
    if (!file || !isTextLike(file)) return;
    let cancelled = false;
    setTextLoading(true);
    fetch(contentUrl(file.id), { credentials: "include" })
      .then((r) => r.text())
      .then((t) => {
        if (!cancelled) setTextContent(t.slice(0, 200000));
      })
      .catch(() => {
        if (!cancelled) setTextContent(null);
      })
      .finally(() => {
        if (!cancelled) setTextLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [file?.id]);

  const handleWheel = useCallback((e: React.WheelEvent) => {
    e.preventDefault();
    setZoom((z) => {
      const next = e.deltaY < 0 ? z * 1.15 : z / 1.15;
      return Math.min(Math.max(next, 1), 6);
    });
  }, []);

  const handleMouseDown = (e: React.MouseEvent) => {
    if (zoom <= 1) return;
    setDragging(true);
    dragStart.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y };
  };
  const handleMouseMove = (e: React.MouseEvent) => {
    if (!dragging || !dragStart.current) return;
    setPan({
      x: dragStart.current.px + (e.clientX - dragStart.current.x),
      y: dragStart.current.py + (e.clientY - dragStart.current.y),
    });
  };
  const handleMouseUp = () => setDragging(false);

  if (!file) return null;

  const isImage = file.category === "image";
  const isVideo = file.category === "video";
  const isAudio = file.category === "audio";

  const camera = exifValue(file.exifJson, ["Make", "Camera", "camera"]);
  const model = exifValue(file.exifJson, ["Model", "cameraModel"]);
  const lens = exifValue(file.exifJson, ["LensModel", "Lens", "lens"]);
  const iso = exifValue(file.exifJson, ["ISO", "ISOSpeedRatings", "iso"]);
  const aperture = exifValue(file.exifJson, ["FNumber", "ApertureValue", "aperture"]);
  const date = exifValue(file.exifJson, ["DateTimeOriginal", "CreateDate", "date", "DateTime"]);
  const dims = file.width && file.height ? `${file.width} × ${file.height}` : null;

  return (
    <div className="viewer-overlay" role="dialog" aria-modal="true">
      <div className="viewer-backdrop" onClick={onClose} />
      <div className="viewer-shell">
        <header className="viewer-header">
          <div className="viewer-title">
            <span className="viewer-title__name">{file.originalName}</span>
            <span className="viewer-title__meta">
              {file.mimeType} · {formatBytesLocal(file.sizeBytes)}
            </span>
          </div>
          <div className="viewer-header__actions">
            {isImage ? (
              <button type="button" onClick={() => setShowOriginal((v) => !v)}>
                {showOriginal ? "Miniatura MD" : "Original"}
              </button>
            ) : null}
            {isImage ? (
              <button type="button" onClick={() => setExifOpen((v) => !v)}>
                Metadatos
              </button>
            ) : null}
            <a href={downloadUrl(file.id)} className="viewer-btn">
              Descargar
            </a>
            <button type="button" onClick={onClose}>
              Cerrar
            </button>
          </div>
        </header>

        <div className="viewer-body">
          <button
            type="button"
            className="viewer-nav viewer-nav--prev"
            disabled={index <= 0}
            onClick={() => onIndexChange(index - 1)}
          >
            ‹
          </button>

          <div className="viewer-content">
            {isImage ? (
              <div
                className="viewer-image-wrap"
                onWheel={handleWheel}
                onMouseDown={handleMouseDown}
                onMouseMove={handleMouseMove}
                onMouseUp={handleMouseUp}
                onMouseLeave={handleMouseUp}
              >
                <img
                  src={
                    showOriginal
                      ? contentUrl(file.id)
                      : thumbnailUrl(file.id, "md")
                  }
                  alt={file.originalName}
                  draggable={false}
                  style={{
                    transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                    cursor: zoom > 1 ? "grab" : "default",
                  }}
                />
              </div>
            ) : isVideo ? (
              <video
                src={contentUrl(file.id)}
                controls
                preload="metadata"
                className="viewer-video"
              />
            ) : isAudio ? (
              <div className="viewer-audio">
                <div className="viewer-audio__icon">AUD</div>
                <p>{file.originalName}</p>
                <audio src={contentUrl(file.id)} controls preload="metadata" />
              </div>
            ) : isPdf(file) ? (
              <iframe src={contentUrl(file.id)} className="viewer-iframe" title={file.originalName} />
            ) : isTextLike(file) ? (
              <div className="viewer-text">
                {textLoading ? (
                  <p>Cargando…</p>
                ) : (
                  <pre>{textContent ?? "No se pudo cargar el contenido."}</pre>
                )}
              </div>
            ) : (
              <div className="viewer-card">
                <div className="viewer-card__icon">{fileIconLocal(file.category)}</div>
                <h3>{file.originalName}</h3>
                <p>Tipo: {file.mimeType}</p>
                <p>Tamaño: {formatBytesLocal(file.sizeBytes)}</p>
                <a href={downloadUrl(file.id)} className="btn btn--primary">
                  Descargar
                </a>
              </div>
            )}
          </div>

          <button
            type="button"
            className="viewer-nav viewer-nav--next"
            disabled={index >= files.length - 1}
            onClick={() => onIndexChange(index + 1)}
          >
            ›
          </button>
        </div>

        {isImage && exifOpen ? (
          <aside className="viewer-exif">
            <h4>Metadatos EXIF</h4>
            <dl>
              {camera ? (
                <>
                  <dt>Cámara</dt>
                  <dd>{camera}</dd>
                </>
              ) : null}
              {model ? (
                <>
                  <dt>Modelo</dt>
                  <dd>{model}</dd>
                </>
              ) : null}
              {lens ? (
                <>
                  <dt>Lente</dt>
                  <dd>{lens}</dd>
                </>
              ) : null}
              {iso ? (
                <>
                  <dt>ISO</dt>
                  <dd>{iso}</dd>
                </>
              ) : null}
              {aperture ? (
                <>
                  <dt>Apertura</dt>
                  <dd>{aperture}</dd>
                </>
              ) : null}
              {date ? (
                <>
                  <dt>Fecha</dt>
                  <dd>{date}</dd>
                </>
              ) : null}
              {dims ? (
                <>
                  <dt>Dimensiones</dt>
                  <dd>{dims}</dd>
                </>
              ) : null}
              {!camera && !model && !lens && !iso && !aperture && !date && !dims ? (
                <dd>Sin metadatos EXIF.</dd>
              ) : null}
            </dl>
          </aside>
        ) : null}
      </div>
    </div>
  );
}

function formatBytesLocal(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const exponent = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** exponent;
  const decimals = exponent === 0 ? 0 : 1;
  return `${value.toFixed(decimals)} ${units[exponent]}`;
}

function fileIconLocal(category: ApiFile["category"]): string {
  switch (category) {
    case "image":
      return "IMG";
    case "video":
      return "VID";
    case "audio":
      return "AUD";
    case "document":
      return "DOC";
    case "archive":
      return "ZIP";
    default:
      return "BIN";
  }
}
