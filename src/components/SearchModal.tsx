import { useEffect, useRef, useState } from "react";
import { CornerDownLeft, Loader2, Search, X } from "lucide-react";
import { formatBytes } from "../lib/format";
import { searchFiles } from "../lib/tauri";
import type { SearchEntry, SearchResultItem } from "../types/explorer";
import { FileIcon } from "./FileIcon";

interface SearchModalProps {
  currentFolder: string;
  currentDriveRoot: string;
  onSelectResult: (entry: SearchEntry) => void;
  onClose: () => void;
}

export function SearchModal({
  currentFolder,
  currentDriveRoot,
  onSelectResult,
  onClose,
}: SearchModalProps) {
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState<"folder" | "drive">("folder");
  const [results, setResults] = useState<SearchResultItem[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [searching, setSearching] = useState(false);
  const [stats, setStats] = useState<{ indexed: number; elapsedMs: number } | null>(
    null,
  );

  const inputRef = useRef<HTMLInputElement>(null);
  const reqIdRef = useRef(0);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      setStats(null);
      setSearching(false);
      return;
    }

    const reqId = ++reqIdRef.current;
    const root = scope === "folder" ? currentFolder : currentDriveRoot;
    setSearching(true);

    const timer = window.setTimeout(() => {
      searchFiles(root, trimmed, 100, reqId, (evt) => {
        if (reqIdRef.current !== reqId) return;
        if (evt.event === "results") {
          setResults(evt.data.items);
          setSelectedIndex(0);
        } else if (evt.event === "done") {
          setSearching(false);
          setStats({
            indexed: evt.data.totalIndexed,
            elapsedMs: evt.data.elapsedMs,
          });
        }
      }).catch(() => {
        if (reqIdRef.current === reqId) setSearching(false);
      });
    }, 60);

    return () => window.clearTimeout(timer);
  }, [query, scope, currentFolder, currentDriveRoot]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((prev) => Math.min(results.length - 1, prev + 1));
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex((prev) => Math.max(0, prev - 1));
      return;
    }
    if (e.key === "Enter" && results[selectedIndex]) {
      e.preventDefault();
      onSelectResult(results[selectedIndex].entry);
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/45 pt-20 p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        onKeyDown={handleKeyDown}
        className="flex w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-2xl dark:border-neutral-800 dark:bg-neutral-900"
      >
        {/* Search Header */}
        <div className="flex items-center gap-2.5 border-b border-neutral-200 px-4 py-3 dark:border-neutral-800">
          {searching ? (
            <Loader2 size={18} className="shrink-0 animate-spin text-blue-500" />
          ) : (
            <Search size={18} className="shrink-0 text-neutral-400" />
          )}
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search files and folders..."
            className="min-w-0 flex-1 bg-transparent text-sm text-neutral-900 outline-none placeholder:text-neutral-400 dark:text-neutral-100"
          />
          <div className="flex items-center rounded-lg border border-neutral-200 bg-neutral-100 p-0.5 text-[11px] dark:border-neutral-700 dark:bg-neutral-800">
            <button
              type="button"
              onClick={() => setScope("folder")}
              className={`rounded-md px-2 py-1 font-medium transition-colors ${
                scope === "folder"
                  ? "bg-white text-neutral-900 shadow-xs dark:bg-neutral-900 dark:text-neutral-100"
                  : "text-neutral-500 hover:text-neutral-800 dark:text-neutral-400"
              }`}
            >
              This Folder
            </button>
            <button
              type="button"
              onClick={() => setScope("drive")}
              className={`rounded-md px-2 py-1 font-medium transition-colors ${
                scope === "drive"
                  ? "bg-white text-neutral-900 shadow-xs dark:bg-neutral-900 dark:text-neutral-100"
                  : "text-neutral-500 hover:text-neutral-800 dark:text-neutral-400"
              }`}
            >
              Drive ({currentDriveRoot.slice(0, 2)})
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700 dark:hover:bg-neutral-800 dark:hover:text-neutral-200"
          >
            <X size={16} />
          </button>
        </div>

        {/* Results */}
        <div className="max-h-[420px] overflow-y-auto p-2">
          {!query.trim() ? (
            <div className="py-12 text-center text-xs text-neutral-400">
              Type to search instantly across{" "}
              <span className="font-medium text-neutral-600 dark:text-neutral-300">
                {scope === "folder" ? currentFolder : currentDriveRoot}
              </span>
            </div>
          ) : results.length === 0 && !searching ? (
            <div className="py-12 text-center text-xs text-neutral-400">
              No matching files or folders found
            </div>
          ) : (
            results.map((item, idx) => {
              const isSelected = idx === selectedIndex;
              return (
                <button
                  key={item.entry.path}
                  type="button"
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => {
                    onSelectResult(item.entry);
                    onClose();
                  }}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors ${
                    isSelected
                      ? "bg-blue-500/15 text-blue-900 dark:bg-blue-500/25 dark:text-blue-100"
                      : "text-neutral-800 hover:bg-neutral-100 dark:text-neutral-200 dark:hover:bg-neutral-800/70"
                  }`}
                >
                  <FileIcon
                    isDir={item.entry.isDir}
                    extension={item.entry.extension}
                    size={18}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[13px] font-medium">
                      {item.entry.name}
                    </div>
                    <div className="truncate text-[11px] text-neutral-500 dark:text-neutral-400">
                      {item.entry.parentPath}
                    </div>
                  </div>
                  {!item.entry.isDir && (
                    <span className="shrink-0 text-[11px] text-neutral-400 tabular-nums">
                      {formatBytes(item.entry.size)}
                    </span>
                  )}
                  {isSelected && (
                    <CornerDownLeft size={13} className="shrink-0 text-blue-500" />
                  )}
                </button>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-neutral-200 bg-neutral-50 px-4 py-2 text-[11px] text-neutral-500 dark:border-neutral-800 dark:bg-neutral-950/60 dark:text-neutral-400">
          <span>
            {stats
              ? `${stats.indexed.toLocaleString()} items indexed • ${stats.elapsedMs} ms`
              : "Instant Rust fuzzy search"}
          </span>
          <span>↑↓ Navigate • Enter Open • Esc Close</span>
        </div>
      </div>
    </div>
  );
}
