import { formatBytes } from "../lib/format";
import type { FileEntry } from "../types/explorer";

interface StatusBarProps {
  totalCount: number;
  selectedEntries: FileEntry[];
  skippedCount: number;
  loading: boolean;
}

export function StatusBar({
  totalCount,
  selectedEntries,
  skippedCount,
  loading,
}: StatusBarProps) {
  const selectedSize = selectedEntries.reduce(
    (sum, item) => sum + (item.isDir ? 0 : item.size),
    0,
  );

  return (
    <footer className="flex h-7 shrink-0 items-center justify-between border-t border-neutral-200/80 bg-neutral-50/90 px-3 text-[11px] text-neutral-500 select-none dark:border-neutral-800 dark:bg-neutral-900/90 dark:text-neutral-400">
      <div className="flex items-center gap-3">
        <span>
          {totalCount} {totalCount === 1 ? "item" : "items"}
        </span>
        {selectedEntries.length === 1 && (
          <span className="max-w-[400px] truncate">
            Selected:{" "}
            <strong className="font-medium text-neutral-700 dark:text-neutral-200">
              {selectedEntries[0].name}
            </strong>
            {!selectedEntries[0].isDir &&
              ` (${formatBytes(selectedEntries[0].size)})`}
          </span>
        )}
        {selectedEntries.length > 1 && (
          <span>
            {selectedEntries.length} items selected
            {selectedSize > 0 ? ` (${formatBytes(selectedSize)})` : ""}
          </span>
        )}
        {skippedCount > 0 && (
          <span className="text-amber-600 dark:text-amber-400">
            {skippedCount} inaccessible{" "}
            {skippedCount === 1 ? "item" : "items"} skipped
          </span>
        )}
      </div>

      <div>{loading ? "Loading..." : "Ready"}</div>
    </footer>
  );
}
