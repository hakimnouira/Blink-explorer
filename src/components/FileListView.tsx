import { useRef, useState } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { ArrowDown, ArrowUp } from "lucide-react";
import { formatBytes, formatDate } from "../lib/format";
import type { FileEntry, SkinId, SortDirection, SortField } from "../types/explorer";
import { EntryThumbnail } from "./FileIcon";

interface FileListViewProps {
  entries: FileEntry[];
  skin: SkinId;
  selectedPaths: string[];
  cutPaths: Set<string>;
  folderSizes: Record<string, number>;
  showFolderSizes: boolean;
  sortField: SortField;
  sortDirection: SortDirection;
  onSortChange: (field: SortField) => void;
  onSelect: (entry: FileEntry, e: React.MouseEvent) => void;
  onClearSelection: () => void;
  onOpen: (entry: FileEntry) => void;
  onMiddleClickFolder: (entry: FileEntry) => void;
  onContextMenu: (entry: FileEntry | null, e: React.MouseEvent) => void;
  onDropOnFolder: (sourcePaths: string[], destDir: string, copyMode: boolean) => void;
}

export function FileListView({
  entries,
  skin,
  selectedPaths,
  cutPaths,
  folderSizes,
  showFolderSizes,
  sortField,
  sortDirection,
  onSortChange,
  onSelect,
  onClearSelection,
  onOpen,
  onMiddleClickFolder,
  onContextMenu,
  onDropOnFolder,
}: FileListViewProps) {
  const parentRef = useRef<HTMLDivElement>(null);
  const [dragOverPath, setDragOverPath] = useState<string | null>(null);
  const selectedSet = new Set(selectedPaths);

  const rowVirtualizer = useVirtualizer({
    count: entries.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => (skin === "win11" ? 29 : 34),
    overscan: 15,
  });

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) return null;
    return sortDirection === "asc" ? (
      <ArrowUp size={12} className="ml-1 inline" />
    ) : (
      <ArrowDown size={12} className="ml-1 inline" />
    );
  };

  const isWin11 = skin === "win11";

  return (
    <div
      className={`flex h-full flex-col overflow-hidden ${
        isWin11 ? "bg-[var(--win11-canvas-bg)]" : "bg-white dark:bg-neutral-950"
      }`}
    >
      {/* Column Header */}
      <div
        className={`grid grid-cols-[minmax(220px,1fr)_170px_140px_100px] items-center px-4 py-1.5 text-xs font-medium text-neutral-500 select-none dark:text-neutral-400 ${
          isWin11
            ? "border-b border-[var(--win11-border)] bg-[var(--win11-canvas-bg)]"
            : "border-b border-neutral-200/80 bg-neutral-50/90 dark:border-neutral-800 dark:bg-neutral-900/70"
        }`}
      >
        <button
          type="button"
          onClick={() => onSortChange("name")}
          className={`text-left hover:text-neutral-900 dark:hover:text-neutral-100 ${
            isWin11 ? "border-r border-[var(--win11-border)] pr-2" : ""
          }`}
        >
          Name {renderSortIcon("name")}
        </button>
        <button
          type="button"
          onClick={() => onSortChange("modified")}
          className={`text-left hover:text-neutral-900 dark:hover:text-neutral-100 ${
            isWin11 ? "border-r border-[var(--win11-border)] px-2" : ""
          }`}
        >
          Date modified {renderSortIcon("modified")}
        </button>
        <button
          type="button"
          onClick={() => onSortChange("type")}
          className={`text-left hover:text-neutral-900 dark:hover:text-neutral-100 ${
            isWin11 ? "border-r border-[var(--win11-border)] px-2" : ""
          }`}
        >
          Type {renderSortIcon("type")}
        </button>
        <button
          type="button"
          onClick={() => onSortChange("size")}
          className="text-right hover:text-neutral-900 dark:hover:text-neutral-100"
        >
          Size {renderSortIcon("size")}
        </button>
      </div>

      {/* Virtualized Rows */}
      <div
        ref={parentRef}
        onClick={(e) => {
          if (e.target === e.currentTarget) onClearSelection();
        }}
        onContextMenu={(e) => {
          if (e.target === e.currentTarget) {
            e.preventDefault();
            onContextMenu(null, e);
          }
        }}
        className="min-h-0 flex-1 overflow-y-auto px-2 py-1"
      >
        <div
          style={{
            height: `${rowVirtualizer.getTotalSize()}px`,
            width: "100%",
            position: "relative",
          }}
        >
          {rowVirtualizer.getVirtualItems().map((virtualRow) => {
            const entry = entries[virtualRow.index];
            const isSelected = selectedSet.has(entry.path);
            const isCut = cutPaths.has(entry.path);
            const isDropTarget = dragOverPath === entry.path;

            return (
              <div
                key={entry.path}
                draggable
                onDragStart={(e) => {
                  const paths = isSelected ? selectedPaths : [entry.path];
                  e.dataTransfer.setData(
                    "application/x-blink-paths",
                    JSON.stringify(paths),
                  );
                  e.dataTransfer.effectAllowed = "copyMove";
                }}
                onDragOver={(e) => {
                  if (!entry.isDir) return;
                  if (e.dataTransfer.types.includes("application/x-blink-paths")) {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = e.ctrlKey ? "copy" : "move";
                    if (dragOverPath !== entry.path) setDragOverPath(entry.path);
                  }
                }}
                onDragLeave={() => {
                  if (dragOverPath === entry.path) setDragOverPath(null);
                }}
                onDrop={(e) => {
                  if (!entry.isDir) return;
                  setDragOverPath(null);
                  const raw = e.dataTransfer.getData("application/x-blink-paths");
                  if (!raw) return;
                  e.preventDefault();
                  e.stopPropagation();
                  try {
                    const paths = JSON.parse(raw) as string[];
                    if (Array.isArray(paths) && paths.length > 0) {
                      onDropOnFolder(paths, entry.path, e.ctrlKey);
                    }
                  } catch {
                    // Ignore invalid payload
                  }
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelect(entry, e);
                }}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  onOpen(entry);
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onContextMenu(entry, e);
                }}
                onMouseDown={(e) => {
                  if (e.button === 1 && entry.isDir) {
                    e.preventDefault();
                    onMiddleClickFolder(entry);
                  }
                }}
                style={{
                  position: "absolute",
                  top: 0,
                  left: 0,
                  width: "100%",
                  height: `${virtualRow.size}px`,
                  transform: `translateY(${virtualRow.start}px)`,
                }}
                className={`grid cursor-default grid-cols-[minmax(220px,1fr)_170px_140px_100px] items-center rounded-md px-2 text-[13px] select-none transition-colors ${
                  isDropTarget
                    ? "bg-blue-500/20 ring-1 ring-blue-500"
                    : isWin11
                      ? isSelected
                        ? "bg-[var(--win11-selected)] ring-1 ring-[var(--win11-selected-border)] text-neutral-900 dark:text-neutral-100"
                        : "text-neutral-800 hover:bg-[var(--win11-hover)] dark:text-neutral-200"
                      : isSelected
                        ? "bg-blue-500/15 text-blue-900 dark:bg-blue-500/25 dark:text-blue-100"
                        : "text-neutral-800 hover:bg-neutral-100 dark:text-neutral-200 dark:hover:bg-neutral-900"
                } ${isCut ? "opacity-45" : entry.isHidden ? "opacity-65" : ""}`}
              >
                <div className="flex min-w-0 items-center gap-2.5 pr-3">
                  <EntryThumbnail
                    path={entry.path}
                    isDir={entry.isDir}
                    extension={entry.extension}
                    size={18}
                    skin={skin}
                  />
                  <span className="truncate">{entry.name}</span>
                </div>
                <div className="truncate text-xs text-neutral-500 dark:text-neutral-400">
                  {formatDate(entry.modifiedMs)}
                </div>
                <div className="truncate text-xs text-neutral-500 dark:text-neutral-400">
                  {entry.fileType}
                </div>
                <div className="text-right text-xs text-neutral-500 tabular-nums dark:text-neutral-400">
                  {entry.isDir
                    ? showFolderSizes
                      ? folderSizes[entry.path] !== undefined
                        ? formatBytes(folderSizes[entry.path])
                        : "..."
                      : "—"
                    : formatBytes(entry.size)}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
