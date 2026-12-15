import { useEffect, useRef, useState } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import type { FileEntry } from "../types/explorer";
import { FileIcon } from "./FileIcon";

interface FileGridViewProps {
  entries: FileEntry[];
  selectedPath: string | null;
  onSelect: (entry: FileEntry) => void;
  onOpen: (entry: FileEntry) => void;
  onMiddleClickFolder: (entry: FileEntry) => void;
}

export function FileGridView({
  entries,
  selectedPath,
  onSelect,
  onOpen,
  onMiddleClickFolder,
}: FileGridViewProps) {
  const parentRef = useRef<HTMLDivElement>(null);
  const [columns, setColumns] = useState(5);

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

  return (
    <div
      ref={parentRef}
      className="h-full overflow-y-auto bg-white p-3 dark:bg-neutral-950"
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
                    title={entry.name}
                    className={`flex cursor-default flex-col items-center justify-start gap-2 rounded-xl p-2.5 text-center select-none transition-colors ${
                      isSelected
                        ? "bg-blue-500/15 text-blue-900 ring-1 ring-blue-500/40 dark:bg-blue-500/25 dark:text-blue-100"
                        : "text-neutral-800 hover:bg-neutral-100 dark:text-neutral-200 dark:hover:bg-neutral-900"
                    } ${entry.isHidden ? "opacity-65" : ""}`}
                  >
                    <FileIcon isDir={entry.isDir} extension={entry.extension} size={36} />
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
