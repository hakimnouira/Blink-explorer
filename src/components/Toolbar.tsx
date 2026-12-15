import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronRight,
  ClipboardPaste,
  Eye,
  EyeOff,
  FolderPlus,
  HardDrive,
  LayoutGrid,
  List,
  RefreshCw,
  Search,
  Settings,
  Star,
} from "lucide-react";
import { parseBreadcrumbs } from "../lib/format";
import type { SortDirection, SortField, ViewMode } from "../types/explorer";

interface ToolbarProps {
  path: string;
  canGoBack: boolean;
  canGoForward: boolean;
  canGoUp: boolean;
  loading: boolean;
  isPinned: boolean;
  showHidden: boolean;
  showFolderSizes: boolean;
  hasClipboard: boolean;
  viewMode: ViewMode;
  sortField: SortField;
  sortDirection: SortDirection;
  addressEditing: boolean;
  addressError: string | null;
  onSetAddressEditing: (editing: boolean) => void;
  onBack: () => void;
  onForward: () => void;
  onUp: () => void;
  onRefresh: () => void;
  onNavigate: (path: string) => void;
  onAddressSubmit: (rawPath: string) => void;
  onNewFolder: () => void;
  onPaste: () => void;
  onOpenSearch: () => void;
  onOpenSettings: () => void;
  onToggleFolderSizes: () => void;
  onTogglePin: () => void;
  onToggleHidden: () => void;
  onChangeViewMode: (mode: ViewMode) => void;
  onChangeSort: (field: SortField) => void;
}

export function Toolbar({
  path,
  canGoBack,
  canGoForward,
  canGoUp,
  loading,
  isPinned,
  showHidden,
  showFolderSizes,
  hasClipboard,
  viewMode,
  sortField,
  sortDirection,
  addressEditing,
  addressError,
  onSetAddressEditing,
  onBack,
  onForward,
  onUp,
  onRefresh,
  onNavigate,
  onAddressSubmit,
  onNewFolder,
  onPaste,
  onOpenSearch,
  onOpenSettings,
  onToggleFolderSizes,
  onTogglePin,
  onToggleHidden,
  onChangeViewMode,
  onChangeSort,
}: ToolbarProps) {
  const [draftPath, setDraftPath] = useState(path);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDraftPath(path);
  }, [path]);

  useEffect(() => {
    if (addressEditing) {
      setDraftPath(path);
      requestAnimationFrame(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      });
    }
  }, [addressEditing, path]);

  const segments = parseBreadcrumbs(path);

  return (
    <div className="flex flex-col border-b border-neutral-200/80 bg-white/95 dark:border-neutral-800 dark:bg-neutral-950/95">
      <div className="flex h-11 items-center gap-2 px-3">
        {/* Nav buttons */}
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            disabled={!canGoBack}
            onClick={onBack}
            title="Back (Alt+Left)"
            className="flex h-8 w-8 items-center justify-center rounded-md text-neutral-700 transition-colors hover:bg-neutral-100 disabled:opacity-35 disabled:hover:bg-transparent dark:text-neutral-300 dark:hover:bg-neutral-800"
          >
            <ArrowLeft size={16} />
          </button>
          <button
            type="button"
            disabled={!canGoForward}
            onClick={onForward}
            title="Forward (Alt+Right)"
            className="flex h-8 w-8 items-center justify-center rounded-md text-neutral-700 transition-colors hover:bg-neutral-100 disabled:opacity-35 disabled:hover:bg-transparent dark:text-neutral-300 dark:hover:bg-neutral-800"
          >
            <ArrowRight size={16} />
          </button>
          <button
            type="button"
            disabled={!canGoUp}
            onClick={onUp}
            title="Up one folder (Alt+Up)"
            className="flex h-8 w-8 items-center justify-center rounded-md text-neutral-700 transition-colors hover:bg-neutral-100 disabled:opacity-35 disabled:hover:bg-transparent dark:text-neutral-300 dark:hover:bg-neutral-800"
          >
            <ArrowUp size={16} />
          </button>
          <button
            type="button"
            onClick={onRefresh}
            title="Refresh (F5)"
            className="flex h-8 w-8 items-center justify-center rounded-md text-neutral-700 transition-colors hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800"
          >
            <RefreshCw size={15} className={loading ? "animate-spin text-blue-500" : ""} />
          </button>
        </div>

        {/* Breadcrumb / Editable Address Bar */}
        <div
          onClick={() => {
            if (!addressEditing) onSetAddressEditing(true);
          }}
          className={`flex h-8 min-w-0 flex-1 items-center rounded-lg border px-2 text-sm transition-colors ${
            addressEditing
              ? "border-blue-500 bg-white ring-2 ring-blue-500/20 dark:bg-neutral-900"
              : "cursor-text border-neutral-200 bg-neutral-100/80 hover:bg-neutral-100 dark:border-neutral-800 dark:bg-neutral-900/90 dark:hover:bg-neutral-900"
          }`}
        >
          {addressEditing ? (
            <form
              className="flex w-full items-center"
              onSubmit={(e) => {
                e.preventDefault();
                onAddressSubmit(draftPath);
              }}
            >
              <input
                ref={inputRef}
                type="text"
                value={draftPath}
                onChange={(e) => setDraftPath(e.target.value)}
                onBlur={() => onSetAddressEditing(false)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    e.stopPropagation();
                    setDraftPath(path);
                    onSetAddressEditing(false);
                  }
                }}
                className="w-full bg-transparent text-xs text-neutral-900 outline-none dark:text-neutral-100"
                placeholder="Enter a folder path (e.g. C:\Users)"
              />
            </form>
          ) : (
            <div className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto">
              {segments.map((seg, idx) => (
                <div key={seg.path} className="flex shrink-0 items-center">
                  {idx > 0 && (
                    <ChevronRight size={13} className="mx-0.5 text-neutral-400" />
                  )}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onNavigate(seg.path);
                    }}
                    className={`rounded px-1.5 py-0.5 text-xs transition-colors hover:bg-neutral-200/80 dark:hover:bg-neutral-800 ${
                      idx === segments.length - 1
                        ? "font-semibold text-neutral-900 dark:text-neutral-100"
                        : "text-neutral-600 dark:text-neutral-400"
                    }`}
                  >
                    {seg.label}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onOpenSearch}
            title="Instant search (Ctrl+K)"
            className="flex h-8 items-center gap-1.5 rounded-md border border-neutral-200 bg-neutral-50 px-2.5 text-xs text-neutral-600 transition-colors hover:bg-neutral-100 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-300 dark:hover:bg-neutral-800"
          >
            <Search size={14} />
            <span className="hidden sm:inline">Search</span>
            <kbd className="hidden rounded bg-neutral-200/80 px-1 py-0.5 text-[10px] text-neutral-500 md:inline dark:bg-neutral-800 dark:text-neutral-400">
              Ctrl+K
            </kbd>
          </button>

          <button
            type="button"
            onClick={onNewFolder}
            title="New folder (Ctrl+Shift+N)"
            className="flex h-8 w-8 items-center justify-center rounded-md text-neutral-600 transition-colors hover:bg-neutral-100 dark:text-neutral-400 dark:hover:bg-neutral-800"
          >
            <FolderPlus size={16} />
          </button>

          {hasClipboard && (
            <button
              type="button"
              onClick={onPaste}
              title="Paste (Ctrl+V)"
              className="flex h-8 items-center gap-1 rounded-md bg-blue-50 px-2 text-xs font-medium text-blue-600 transition-colors hover:bg-blue-100 dark:bg-blue-950/60 dark:text-blue-400 dark:hover:bg-blue-900/60"
            >
              <ClipboardPaste size={14} />
              <span>Paste</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleFolderSizes}
            title={showFolderSizes ? "Hide folder sizes" : "Calculate folder sizes"}
            className={`flex h-8 w-8 items-center justify-center rounded-md transition-colors hover:bg-neutral-100 dark:hover:bg-neutral-800 ${
              showFolderSizes
                ? "bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400"
                : "text-neutral-600 dark:text-neutral-400"
            }`}
          >
            <HardDrive size={15} />
          </button>

          <button
            type="button"
            onClick={onTogglePin}
            title={isPinned ? "Unpin from Favorites" : "Pin to Favorites"}
            className={`flex h-8 w-8 items-center justify-center rounded-md transition-colors hover:bg-neutral-100 dark:hover:bg-neutral-800 ${
              isPinned
                ? "text-amber-500"
                : "text-neutral-600 dark:text-neutral-400"
            }`}
          >
            <Star size={16} className={isPinned ? "fill-amber-400" : ""} />
          </button>

          <button
            type="button"
            onClick={onToggleHidden}
            title={showHidden ? "Hide hidden files" : "Show hidden files"}
            className={`flex h-8 w-8 items-center justify-center rounded-md transition-colors hover:bg-neutral-100 dark:hover:bg-neutral-800 ${
              showHidden
                ? "bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400"
                : "text-neutral-600 dark:text-neutral-400"
            }`}
          >
            {showHidden ? <Eye size={16} /> : <EyeOff size={16} />}
          </button>

          <select
            aria-label="Sort by"
            value={sortField}
            onChange={(e) => onChangeSort(e.target.value as SortField)}
            title={`Sort by (${sortDirection.toUpperCase()})`}
            className="h-8 rounded-md border border-neutral-200 bg-neutral-50 px-2 text-xs text-neutral-700 outline-none hover:bg-neutral-100 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-300 dark:hover:bg-neutral-800"
          >
            <option value="name">Name</option>
            <option value="modified">Date modified</option>
            <option value="type">Type</option>
            <option value="size">Size</option>
          </select>

          <div className="flex items-center rounded-lg border border-neutral-200 bg-neutral-100/70 p-0.5 dark:border-neutral-800 dark:bg-neutral-900">
            <button
              type="button"
              onClick={() => onChangeViewMode("list")}
              title="List view"
              className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors ${
                viewMode === "list"
                  ? "bg-white text-neutral-900 shadow-xs dark:bg-neutral-800 dark:text-neutral-100"
                  : "text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-200"
              }`}
            >
              <List size={15} />
            </button>
            <button
              type="button"
              onClick={() => onChangeViewMode("grid")}
              title="Grid view"
              className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors ${
                viewMode === "grid"
                  ? "bg-white text-neutral-900 shadow-xs dark:bg-neutral-800 dark:text-neutral-100"
                  : "text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-200"
              }`}
            >
              <LayoutGrid size={15} />
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenSettings}
            title="Settings (Ctrl+,)"
            className="flex h-8 w-8 items-center justify-center rounded-md text-neutral-600 transition-colors hover:bg-neutral-100 dark:text-neutral-400 dark:hover:bg-neutral-800"
          >
            <Settings size={16} />
          </button>
        </div>
      </div>

      {addressError && (
        <div className="border-t border-red-200 bg-red-50 px-3 py-1 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
          {addressError}
        </div>
      )}
    </div>
  );
}
