import { useEffect, useRef } from "react";
import type React from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { FileCard } from "./FileCard";
import type { ApiFile } from "../../lib/api";

interface VirtualFileGridProps {
  files: ApiFile[];
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  fetchNextPage: () => void;
  viewMode: "grid" | "list";
  selectedIds: Set<string>;
  onToggleSelect: (id: string, index: number, event: React.MouseEvent) => void;
  onOpen: (index: number) => void;
  columns: number;
}

export function VirtualFileGrid({
  files,
  hasNextPage,
  isFetchingNextPage,
  fetchNextPage,
  viewMode,
  selectedIds,
  onToggleSelect,
  onOpen,
  columns,
}: VirtualFileGridProps) {
  const parentRef = useRef<HTMLDivElement | null>(null);
  const cols = viewMode === "list" ? 1 : Math.max(1, columns);
  const rowCount = Math.ceil(files.length / cols) || 1;

  const rowVirtualizer = useVirtualizer({
    count: rowCount,
    getScrollElement: () => parentRef.current,
    estimateSize: () => (viewMode === "list" ? 44 : 200),
    overscan: 6,
  });

  useEffect(() => {
    const rows = rowVirtualizer.getVirtualItems();
    if (!rows.length) return;
    const last = rows[rows.length - 1];
    if (last && last.index >= rowCount - 2 && hasNextPage && !isFetchingNextPage) {
      fetchNextPage();
    }
  }, [rowVirtualizer.getVirtualItems(), rowCount, hasNextPage, isFetchingNextPage, fetchNextPage]);

  return (
    <div ref={parentRef} className="virtual-grid__scroll">
      <div
        className="virtual-grid__inner"
        style={{ height: `${rowVirtualizer.getTotalSize()}px`, position: "relative" }}
      >
        {rowVirtualizer.getVirtualItems().map((virtualRow) => {
          const start = virtualRow.index * cols;
          const rowFiles = files.slice(start, start + cols);
          return (
            <div
              key={virtualRow.key}
              data-index={virtualRow.index}
              ref={rowVirtualizer.measureElement}
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                width: "100%",
                transform: `translateY(${virtualRow.start}px)`,
              }}
            >
              <div
                className="virtual-grid__row"
                style={{
                  display: "grid",
                  gridTemplateColumns: `repeat(${cols}, 1fr)`,
                  gap: "12px",
                }}
              >
                {rowFiles.map((file, i) => {
                  const globalIndex = start + i;
                  return (
                    <FileCard
                      key={file.id}
                      file={file}
                      viewMode={viewMode}
                      selected={selectedIds.has(file.id)}
                      onToggleSelect={(e) => onToggleSelect(file.id, globalIndex, e)}
                      onOpen={() => onOpen(globalIndex)}
                    />
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      {isFetchingNextPage ? <div className="virtual-grid__loading">Cargando más…</div> : null}
    </div>
  );
}
