import { ExternalLink, Info, X } from "lucide-react";
import { formatBytes, formatDate } from "../lib/format";
import type { FileEntry, SkinId } from "../types/explorer";
import { EntryThumbnail, Win11FolderIcon } from "./FileIcon";

interface DetailsPaneProps {
  skin: SkinId;
  currentPath: string;
  folderTitle: string;
  totalItems: number;
  selectedEntries: FileEntry[];
  onOpen: (entry: FileEntry) => void;
  onProperties: (path: string) => void;
  onOpenInExplorer: (path: string) => void;
  onClose: () => void;
}

export function DetailsPane({
  skin,
  currentPath,
  folderTitle,
  totalItems,
  selectedEntries,
  onOpen,
  onProperties,
  onOpenInExplorer,
  onClose,
}: DetailsPaneProps) {
  const isWin11 = skin === "win11";
  const single = selectedEntries.length === 1 ? selectedEntries[0] : null;
  const totalSelectedSize = selectedEntries.reduce(
    (sum, item) => sum + (item.isDir ? 0 : item.size),
    0,
  );

  return (
    <aside
      className={`flex h-full w-72 shrink-0 flex-col overflow-y-auto p-4 select-none ${
        isWin11
          ? "border-l border-[var(--win11-border)] bg-[var(--win11-sidebar-bg)]"
          : "border-l border-neutral-200/80 bg-neutral-50/90 dark:border-neutral-800 dark:bg-neutral-900/60"
      }`}
    >
      <div className="mb-4 flex items-center justify-between">
        <span className="text-xs font-semibold text-neutral-700 dark:text-neutral-200">
          Details
        </span>
        <button
          type="button"
          onClick={onClose}
          title="Close Details pane"
          className="rounded p-1 text-neutral-400 hover:bg-black/5 hover:text-neutral-700 dark:hover:bg-white/10 dark:hover:text-neutral-200"
        >
          <X size={14} />
        </button>
      </div>

      {single ? (
        <div className="space-y-4">
          <div className="flex flex-col items-center gap-2 rounded-xl border border-neutral-200/70 bg-white/80 p-4 text-center dark:border-neutral-800 dark:bg-neutral-950/60">
            <EntryThumbnail
              path={single.path}
              isDir={single.isDir}
              extension={single.extension}
              size={72}
              skin={skin}
            />
            <div className="w-full truncate text-xs font-semibold text-neutral-900 dark:text-neutral-100">
              {single.name}
            </div>
            <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
              {single.fileType}
            </div>
          </div>

          <dl className="space-y-2.5 text-xs">
            {!single.isDir && (
              <div>
                <dt className="text-[11px] text-neutral-500 dark:text-neutral-400">Size</dt>
                <dd className="text-neutral-800 dark:text-neutral-200">
                  {formatBytes(single.size)}
                </dd>
              </div>
            )}
            <div>
              <dt className="text-[11px] text-neutral-500 dark:text-neutral-400">
                Date modified
              </dt>
              <dd className="text-neutral-800 dark:text-neutral-200">
                {formatDate(single.modifiedMs)}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] text-neutral-500 dark:text-neutral-400">Path</dt>
              <dd className="break-all text-[11px] text-neutral-600 dark:text-neutral-300">
                {single.path}
              </dd>
            </div>
          </dl>

          <div className="flex flex-col gap-1.5 pt-2">
            <button
              type="button"
              onClick={() => onOpen(single)}
              className="flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
            >
              <ExternalLink size={13} />
              <span>Open</span>
            </button>
            <button
              type="button"
              onClick={() => onProperties(single.path)}
              className="flex items-center justify-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200 dark:hover:bg-neutral-800"
            >
              <Info size={13} />
              <span>Properties</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenInExplorer(single.path)}
              className="flex items-center justify-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200 dark:hover:bg-neutral-800"
            >
              <ExternalLink size={13} />
              <span>Open in Windows Explorer</span>
            </button>
          </div>
        </div>
      ) : selectedEntries.length > 1 ? (
        <div className="space-y-3 text-xs">
          <div className="rounded-xl border border-neutral-200/70 bg-white/80 p-4 text-center dark:border-neutral-800 dark:bg-neutral-950/60">
            <div className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
              {selectedEntries.length} items selected
            </div>
            {totalSelectedSize > 0 && (
              <div className="mt-1 text-[11px] text-neutral-500">
                Total size: {formatBytes(totalSelectedSize)}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-col items-center gap-2 rounded-xl border border-neutral-200/70 bg-white/80 p-4 text-center dark:border-neutral-800 dark:bg-neutral-950/60">
            <Win11FolderIcon size={64} />
            <div className="w-full truncate text-xs font-semibold text-neutral-900 dark:text-neutral-100">
              {folderTitle}
            </div>
            <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
              {totalItems} {totalItems === 1 ? "item" : "items"}
            </div>
          </div>
          <div className="text-xs">
            <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
              Location
            </div>
            <div className="mt-0.5 break-all text-[11px] text-neutral-700 dark:text-neutral-300">
              {currentPath}
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}
