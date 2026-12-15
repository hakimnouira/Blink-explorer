import { useRef } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { ArrowDown, ArrowUp } from "lucide-react";
import { formatBytes, formatDate } from "../lib/format";
import type { FileEntry, SortDirection, SortField } from "../types/explorer";
import { FileIcon } from "./FileIcon";

interface FileListViewProps {
  entries: FileEntry[];
  selectedPath: string | null;
  sortField: SortField;
  sortDirection: SortDirection;
  onSortChange: (field: SortField) => void;
  onSelect: (entry: FileEntry) => void;
  onOpen: (entry: FileEntry) => void;
  onMiddleClickFolder: (entry: FileEntry) => void;
}

export function FileListView({
  entries,
  selectedPath,
  sortField,
  sortDirection,
  onSortChange,
  onSelect,
  onOpen,
  onMiddleClickFolder,
}: FileListViewProps) {
  const parentRef = useRef<HTMLDivElement>(null);

  const rowVirtualizer = useVirtualizer({
    count: entries.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 34,
    overscan: 15,
  });

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) return null;
    return sortDirection === "asc" ? (
      <ArrowUp size={12} className="inline ml-1" />
    ) : (
      <ArrowDown size={12} className="inline ml-1" />
    );
  };

  return (
    <div className="flex h-full flex-col overflow-hidden bg-white dark:bg-neutral-950">
      {/* Column Header */}
      <div className="grid grid-cols-[minmax(220px,1fr)_170px_140px_100px] items-center border-b border-neutral-200/80 bg-neutral-50/90 px-4 py-1.5 text-xs font-medium text-neutral-500 select-none dark:border-neutral-800 dark:bg-neutral-900/70 dark:text-neutral-400">
        <button
          type="button"
          onClick={() => onSortChange("name")}
          className="text-left hover:text-neutral-900 dark:hover:text-neutral-100"
        >
          Name {renderSortIcon("name")}
        </button>
        <button
          type="button"
          onClick={() => onSortChange("modified")}
          className="text-left hover:text-neutral-900 dark:hover:text-neutral-100"
        >
          Date modified {renderSortIcon("modified")}
        </button>
        <button
          type="button"
          onClick={() => onSortChange("type")}
          className="text-left hover:text-neutral-900 dark:hover:text-neutral-100"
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
      <div ref={parentRef} className="min-h-0 flex-1 overflow-y-auto px-2 py-1">
        <div
          style={{
            height: `${rowVirtualizer.getTotalSize()}px`,
            width: "100%",
            position: "relative",
          }}
        >
          {rowVirtualizer.getVirtualItems().map((virtualRow) => {
            const entry = entries[virtualRow.index];
            const isSelected = entry.path === selectedPath;

            return (
              <div
                key={entry.path}
                onClick={() => onSelect(entry)}
                onDoubleClick={() => onOpen(entry)}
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
                  isSelected
                    ? "bg-blue-500/15 text-blue-900 dark:bg-blue-500/25 dark:text-blue-100"
                    : "text-neutral-800 hover:bg-neutral-100 dark:text-neutral-200 dark:hover:bg-neutral-900"
                } ${entry.isHidden ? "opacity-65" : ""}`}
              >
                <div className="flex min-w-0 items-center gap-2.5 pr-3">
                  <FileIcon isDir={entry.isDir} extension={entry.extension} size={17} />
                  <span className="truncate">{entry.name}</span>
                </div>
                <div className="truncate text-xs text-neutral-500 dark:text-neutral-400">
                  {formatDate(entry.modifiedMs)}
                </div>
                <div className="truncate text-xs text-neutral-500 dark:text-neutral-400">
                  {entry.fileType}
                </div>
                <div className="text-right text-xs text-neutral-500 tabular-nums dark:text-neutral-400">
                  {entry.isDir ? "—" : formatBytes(entry.size)}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
