import { useEffect, useRef, useState } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import type { FileEntry, SkinId } from "../types/explorer";
import { EntryThumbnail } from "./FileIcon";

interface FileGridViewProps {
  entries: FileEntry[];
  skin: SkinId;
  selectedPaths: string[];
  cutPaths: Set<string>;
  onSelect: (entry: FileEntry, e: React.MouseEvent) => void;
  onClearSelection: () => void;
  onOpen: (entry: FileEntry) => void;
  onMiddleClickFolder: (entry: FileEntry) => void;
  onContextMenu: (entry: FileEntry | null, e: React.MouseEvent) => void;
  onDropOnFolder: (sourcePaths: string[], destDir: string, copyMode: boolean) => void;
}

export function FileGridView({
  entries,
  skin,
  selectedPaths,
  cutPaths,
  onSelect,
  onClearSelection,
  onOpen,
  onMiddleClickFolder,
  onContextMenu,
  onDropOnFolder,
}: FileGridViewProps) {
  const parentRef = useRef<HTMLDivElement>(null);
  const [columns, setColumns] = useState(5);
  const [dragOverPath, setDragOverPath] = useState<string | null>(null);
  const selectedSet = new Set(selectedPaths);

  useEffect(() => {
    const el = parentRef.current;
    if (!el) return;

    const updateCols = (width: number) => {
      setColumns(Math.max(2, Math.floor((width - 24) / 128)));
    };

    updateCols(el.clientWidth);
    const observer = new ResizeObserver((items) => {
      for (const item of items) {
        updateCols(item.contentRect.width);
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const rowCount = Math.ceil(entries.length / columns);

  const rowVirtualizer = useVirtualizer({
    count: rowCount,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 116,
    overscan: 8,
  });

  const isWin11 = skin === "win11";

  return (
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
      className={`h-full overflow-y-auto p-3 ${
        isWin11 ? "bg-[var(--win11-canvas-bg)]" : "bg-white dark:bg-neutral-950"
      }`}
    >
      <div
        style={{
          height: `${rowVirtualizer.getTotalSize()}px`,
          width: "100%",
          position: "relative",
        }}
      >
        {rowVirtualizer.getVirtualItems().map((virtualRow) => {
          const startIdx = virtualRow.index * columns;
          const rowEntries = entries.slice(startIdx, startIdx + columns);

          return (
            <div
              key={virtualRow.index}
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                width: "100%",
                height: `${virtualRow.size}px`,
                transform: `translateY(${virtualRow.start}px)`,
                gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
              }}
              className="grid gap-2"
            >
              {rowEntries.map((entry) => {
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
                    title={entry.name}
                    className={`flex cursor-default flex-col items-center justify-start gap-2 rounded-xl p-2.5 text-center select-none transition-colors ${
                      isDropTarget
                        ? "bg-blue-500/20 ring-2 ring-blue-500"
                        : isWin11
                          ? isSelected
                            ? "bg-[var(--win11-selected)] ring-1 ring-[var(--win11-selected-border)] text-neutral-900 dark:text-neutral-100"
                            : "text-neutral-800 hover:bg-[var(--win11-hover)] dark:text-neutral-200"
                          : isSelected
                            ? "bg-blue-500/15 text-blue-900 ring-1 ring-blue-500/40 dark:bg-blue-500/25 dark:text-blue-100"
                            : "text-neutral-800 hover:bg-neutral-100 dark:text-neutral-200 dark:hover:bg-neutral-900"
                    } ${isCut ? "opacity-45" : entry.isHidden ? "opacity-65" : ""}`}
                  >
                    <EntryThumbnail
                      path={entry.path}
                      isDir={entry.isDir}
                      extension={entry.extension}
                      size={44}
                      skin={skin}
                    />
                    <span className="line-clamp-2 w-full text-xs leading-tight break-words">
                      {entry.name}
                    </span>
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}
