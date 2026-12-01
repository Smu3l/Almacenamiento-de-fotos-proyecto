import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { fetchFolders, type ApiFolder } from "../../lib/api";

interface FolderTreeProps {
  currentFolderId: string | null;
  onNavigate: (folderId: string | null, name?: string) => void;
  parentId?: string | null;
  depth?: number;
}

function FolderTreeNode({
  folder,
  currentFolderId,
  onNavigate,
  depth,
}: {
  folder: ApiFolder;
  currentFolderId: string | null;
  onNavigate: (folderId: string | null, name?: string) => void;
  depth: number;
}) {
  const [expanded, setExpanded] = useState(false);
  const { data } = useQuery({
    queryKey: ["folders", folder.id],
    queryFn: () => fetchFolders(folder.id),
    enabled: expanded,
  });

  const isActive = currentFolderId === folder.id;

  return (
    <div>
      <div
        className={`folder-tree__node ${isActive ? "is-active" : ""}`}
        style={{ paddingLeft: `${depth * 14 + 8}px` }}
      >
        <button
          type="button"
          className="folder-tree__toggle"
          onClick={(e) => {
            e.stopPropagation();
            setExpanded((v) => !v);
          }}
          aria-label={expanded ? "Contraer" : "Expandir"}
        >
          {expanded ? "▾" : "▸"}
        </button>
        <button
          type="button"
          className="folder-tree__label"
          onClick={() => onNavigate(folder.id, folder.name)}
        >
          <span className="folder-tree__icon"> </span>
          {folder.name}
        </button>
      </div>
      {expanded && data?.folders?.map((child) => (
        <FolderTreeNode
          key={child.id}
          folder={child}
          currentFolderId={currentFolderId}
          onNavigate={onNavigate}
          depth={depth + 1}
        />
      ))}
    </div>
  );
}

export function FolderTree({
  currentFolderId,
  onNavigate,
  parentId = null,
  depth = 0,
}: FolderTreeProps) {
  const { data, isLoading } = useQuery({
    queryKey: ["folders", parentId],
    queryFn: () => fetchFolders(parentId),
  });

  if (isLoading) {
    return <div className="folder-tree__loading">Cargando…</div>;
  }

  if (parentId === null) {
    // Root entry + top-level folders
    return (
      <div className="folder-tree">
        <button
          type="button"
          className={`folder-tree__root ${currentFolderId === null ? "is-active" : ""}`}
          onClick={() => onNavigate(null, "Mi unidad")}
        >
          Mi unidad
        </button>
        {data?.folders?.map((folder) => (
          <FolderTreeNode
            key={folder.id}
            folder={folder}
            currentFolderId={currentFolderId}
            onNavigate={onNavigate}
            depth={1}
          />
        ))}
      </div>
    );
  }

  return (
    <div className="folder-tree">
      {data?.folders?.map((folder) => (
        <FolderTreeNode
          key={folder.id}
          folder={folder}
          currentFolderId={currentFolderId}
          onNavigate={onNavigate}
          depth={depth}
        />
      ))}
    </div>
  );
}
