import { LayoutGrid, List } from "lucide-react";
import { formatBytes } from "../lib/format";
import type { FileEntry, SkinId, ViewMode } from "../types/explorer";

interface StatusBarProps {
  totalCount: number;
  selectedEntries: FileEntry[];
  skippedCount: number;
  loading: boolean;
  skin: SkinId;
  viewMode: ViewMode;
  onChangeViewMode: (mode: ViewMode) => void;
}

export function StatusBar({
  totalCount,
  selectedEntries,
  skippedCount,
  loading,
  skin,
  viewMode,
  onChangeViewMode,
}: StatusBarProps) {
  const isWin11 = skin === "win11";
  const selectedSize = selectedEntries.reduce(
    (sum, item) => sum + (item.isDir ? 0 : item.size),
    0,
  );

  return (
    <footer
      className={`flex h-7 shrink-0 items-center justify-between px-3 text-[11px] text-neutral-600 select-none dark:text-neutral-400 ${
        isWin11
          ? "border-t border-[var(--win11-border)] bg-[var(--win11-statusbar-bg)]"
          : "border-t border-neutral-200/80 bg-neutral-50/90 dark:border-neutral-800 dark:bg-neutral-900/90"
      }`}
    >
      <div className="flex items-center gap-3">
        <span>
          {totalCount} {totalCount === 1 ? "item" : "items"}
        </span>
        {selectedEntries.length === 1 && (
          <span className="max-w-[400px] truncate border-l border-neutral-300/70 pl-3 dark:border-neutral-700">
            Selected:{" "}
            <strong className="font-medium text-neutral-700 dark:text-neutral-200">
              {selectedEntries[0].name}
            </strong>
            {!selectedEntries[0].isDir &&
              ` (${formatBytes(selectedEntries[0].size)})`}
          </span>
        )}
        {selectedEntries.length > 1 && (
          <span className="border-l border-neutral-300/70 pl-3 dark:border-neutral-700">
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

      {isWin11 ? (
        <div className="flex items-center gap-1">
          {loading && <span className="mr-2 text-neutral-400">Working on it...</span>}
          <button
            type="button"
            onClick={() => onChangeViewMode("list")}
            title="Details view"
            className={`rounded p-1 transition-colors ${
              viewMode === "list"
                ? "bg-black/10 text-neutral-900 dark:bg-white/15 dark:text-neutral-100"
                : "text-neutral-500 hover:bg-black/5 dark:hover:bg-white/10"
            }`}
          >
            <List size={13} />
          </button>
          <button
            type="button"
            onClick={() => onChangeViewMode("grid")}
            title="Large icons view"
            className={`rounded p-1 transition-colors ${
              viewMode === "grid"
                ? "bg-black/10 text-neutral-900 dark:bg-white/15 dark:text-neutral-100"
                : "text-neutral-500 hover:bg-black/5 dark:hover:bg-white/10"
            }`}
          >
            <LayoutGrid size={13} />
          </button>
        </div>
      ) : (
        <div>{loading ? "Loading..." : "Ready"}</div>
      )}
    </footer>
  );
}
