import { useEffect, useRef, useState } from "react";
import {
  ArrowDownUp,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  ClipboardPaste,
  Copy,
  Eye,
  EyeOff,
  FilePlus2,
  FolderPlus,
  HardDrive,
  LayoutGrid,
  Link,
  List,
  MoreHorizontal,
  PanelRight,
  Pencil,
  Plus,
  RefreshCw,
  Scissors,
  Search,
  Settings,
  Star,
  Terminal,
  Trash2,
} from "lucide-react";
import { getFolderTitle, parseBreadcrumbs } from "../lib/format";
import type { SkinId, SortDirection, SortField, ViewMode } from "../types/explorer";
import { Win11FolderIcon } from "./FileIcon";

interface ToolbarProps {
  path: string;
  skin: SkinId;
  canGoBack: boolean;
  canGoForward: boolean;
  canGoUp: boolean;
  loading: boolean;
  isPinned: boolean;
  showHidden: boolean;
  showFolderSizes: boolean;
  detailsOpen: boolean;
  hasClipboard: boolean;
  selectedCount: number;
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
  onNewTextFile: () => void;
  onCut: () => void;
  onCopy: () => void;
  onPaste: () => void;
  onRename: () => void;
  onCopyPath: () => void;
  onDelete: () => void;
  onSelectAll: () => void;
  onOpenSearch: () => void;
  onOpenTerminal: () => void;
  onOpenInExplorer: () => void;
  onOpenSettings: () => void;
  onToggleDetails: () => void;
  onToggleFolderSizes: () => void;
  onTogglePin: () => void;
  onToggleHidden: () => void;
  onChangeViewMode: (mode: ViewMode) => void;
  onChangeSort: (field: SortField) => void;
}

export function Toolbar({
  path,
  skin,
  canGoBack,
  canGoForward,
  canGoUp,
  loading,
  isPinned,
  showHidden,
  showFolderSizes,
  detailsOpen,
  hasClipboard,
  selectedCount,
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
  onNewTextFile,
  onCut,
  onCopy,
  onPaste,
  onRename,
  onCopyPath,
  onDelete,
  onSelectAll,
  onOpenSearch,
  onOpenTerminal,
  onOpenInExplorer,
  onOpenSettings,
  onToggleDetails,
  onToggleFolderSizes,
  onTogglePin,
  onToggleHidden,
  onChangeViewMode,
  onChangeSort,
}: ToolbarProps) {
  const [draftPath, setDraftPath] = useState(path);
  const [openMenu, setOpenMenu] = useState<"new" | "sort" | "view" | "more" | null>(
    null,
  );
  const inputRef = useRef<HTMLInputElement>(null);
  const cmdBarRef = useRef<HTMLDivElement>(null);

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

  useEffect(() => {
    if (!openMenu) return;
    const onDown = (e: MouseEvent) => {
      if (cmdBarRef.current && !cmdBarRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    window.addEventListener("mousedown", onDown);
    return () => window.removeEventListener("mousedown", onDown);
  }, [openMenu]);

  const segments = parseBreadcrumbs(path);
  const isWin11 = skin === "win11";
  const folderTitle = getFolderTitle(path);

  const addressBarEl = (
    <div
      onClick={() => {
        if (!addressEditing) onSetAddressEditing(true);
      }}
      className={`flex h-8 min-w-0 flex-1 items-center rounded-md border px-2.5 text-sm transition-colors ${
        addressEditing
          ? isWin11
            ? "border-[var(--win11-border)] border-b-2 border-b-[var(--win11-accent)] bg-white dark:bg-neutral-900"
            : "border-blue-500 bg-white ring-2 ring-blue-500/20 dark:bg-neutral-900"
          : isWin11
            ? "cursor-text border-[var(--win11-border)] bg-[var(--win11-pill-bg)] hover:opacity-95"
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
          {isWin11 && <Win11FolderIcon size={15} className="mr-1.5" />}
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
                className={`rounded px-1.5 py-0.5 text-xs transition-colors hover:bg-black/[0.06] dark:hover:bg-white/[0.08] ${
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
  );

  if (isWin11) {
    return (
      <div ref={cmdBarRef} className="flex flex-col border-b border-[var(--win11-border)]">
        {/* Windows 11 Row 1: Navigation Bar + Search Box */}
        <div className="flex h-11 items-center gap-2 bg-[var(--win11-navbar-bg)] px-3">
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              disabled={!canGoBack}
              onClick={onBack}
              title="Back (Alt+Left)"
              className="flex h-8 w-8 items-center justify-center rounded-md text-neutral-700 transition-colors hover:bg-black/[0.05] disabled:opacity-35 disabled:hover:bg-transparent dark:text-neutral-300 dark:hover:bg-white/[0.07]"
            >
              <ArrowLeft size={16} />
            </button>
            <button
              type="button"
              disabled={!canGoForward}
              onClick={onForward}
              title="Forward (Alt+Right)"
              className="flex h-8 w-8 items-center justify-center rounded-md text-neutral-700 transition-colors hover:bg-black/[0.05] disabled:opacity-35 disabled:hover:bg-transparent dark:text-neutral-300 dark:hover:bg-white/[0.07]"
            >
              <ArrowRight size={16} />
            </button>
            <button
              type="button"
              disabled={!canGoUp}
              onClick={onUp}
              title="Up one folder (Alt+Up)"
              className="flex h-8 w-8 items-center justify-center rounded-md text-neutral-700 transition-colors hover:bg-black/[0.05] disabled:opacity-35 disabled:hover:bg-transparent dark:text-neutral-300 dark:hover:bg-white/[0.07]"
            >
              <ArrowUp size={16} />
            </button>
            <button
              type="button"
              onClick={onRefresh}
              title="Refresh (F5)"
              className="flex h-8 w-8 items-center justify-center rounded-md text-neutral-700 transition-colors hover:bg-black/[0.05] dark:text-neutral-300 dark:hover:bg-white/[0.07]"
            >
              <RefreshCw
                size={15}
                className={loading ? "animate-spin text-[var(--win11-accent)]" : ""}
              />
            </button>
          </div>

          {addressBarEl}

          {/* Windows 11 Search Box */}
          <button
            type="button"
            onClick={onOpenSearch}
            title="Search (Ctrl+K)"
            className="flex h-8 w-60 shrink-0 items-center justify-between gap-2 rounded-md border border-[var(--win11-border)] bg-[var(--win11-pill-bg)] px-3 text-left text-xs text-neutral-500 transition-colors hover:opacity-95 dark:text-neutral-400"
          >
            <span className="truncate">Search {folderTitle}</span>
            <Search size={14} className="shrink-0" />
          </button>
        </div>

        {/* Windows 11 Row 2: Authentic Command Bar */}
        <div className="relative flex h-12 items-center justify-between gap-2 border-t border-[var(--win11-border)] bg-[var(--win11-cmdbar-bg)] px-3 select-none">
          <div className="flex items-center gap-1">
            {/* + New dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenMenu((m) => (m === "new" ? null : "new"))}
                className="flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-neutral-800 transition-colors hover:bg-black/[0.05] dark:text-neutral-200 dark:hover:bg-white/[0.07]"
              >
                <Plus size={15} className="text-[var(--win11-accent)]" />
                <span>New</span>
                <ChevronDown size={12} className="opacity-65" />
              </button>
              {openMenu === "new" && (
                <div className="absolute top-9 left-0 z-50 w-48 rounded-lg border border-neutral-200 bg-white p-1 shadow-xl dark:border-neutral-700 dark:bg-neutral-900">
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      onNewFolder();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left text-xs text-neutral-800 hover:bg-black/[0.05] dark:text-neutral-200 dark:hover:bg-white/[0.07]"
                  >
                    <FolderPlus size={14} className="text-amber-500" />
                    <span className="flex-1">Folder</span>
                    <span className="text-[10px] text-neutral-400">Ctrl+Shift+N</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      onNewTextFile();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left text-xs text-neutral-800 hover:bg-black/[0.05] dark:text-neutral-200 dark:hover:bg-white/[0.07]"
                  >
                    <FilePlus2 size={14} className="text-blue-500" />
                    <span>Text Document</span>
                  </button>
                </div>
              )}
            </div>

            <div className="mx-1 h-5 w-px bg-neutral-300/80 dark:bg-neutral-700" />

            <button
              type="button"
              disabled={selectedCount === 0}
              onClick={onCut}
              title="Cut (Ctrl+X)"
              className="flex h-8 w-8 items-center justify-center rounded-md text-neutral-700 transition-colors hover:bg-black/[0.05] disabled:opacity-35 disabled:hover:bg-transparent dark:text-neutral-300 dark:hover:bg-white/[0.07]"
            >
              <Scissors size={15} />
            </button>
            <button
              type="button"
              disabled={selectedCount === 0}
              onClick={onCopy}
              title="Copy (Ctrl+C)"
              className="flex h-8 w-8 items-center justify-center rounded-md text-neutral-700 transition-colors hover:bg-black/[0.05] disabled:opacity-35 disabled:hover:bg-transparent dark:text-neutral-300 dark:hover:bg-white/[0.07]"
            >
              <Copy size={15} />
            </button>
            <button
              type="button"
              disabled={!hasClipboard}
              onClick={onPaste}
              title="Paste (Ctrl+V)"
              className="flex h-8 w-8 items-center justify-center rounded-md text-neutral-700 transition-colors hover:bg-black/[0.05] disabled:opacity-35 disabled:hover:bg-transparent dark:text-neutral-300 dark:hover:bg-white/[0.07]"
            >
              <ClipboardPaste size={15} />
            </button>
            <button
              type="button"
              disabled={selectedCount !== 1}
              onClick={onRename}
              title="Rename (F2)"
              className="flex h-8 w-8 items-center justify-center rounded-md text-neutral-700 transition-colors hover:bg-black/[0.05] disabled:opacity-35 disabled:hover:bg-transparent dark:text-neutral-300 dark:hover:bg-white/[0.07]"
            >
              <Pencil size={15} />
            </button>
            <button
              type="button"
              onClick={onCopyPath}
              title="Copy path"
              className="flex h-8 w-8 items-center justify-center rounded-md text-neutral-700 transition-colors hover:bg-black/[0.05] dark:text-neutral-300 dark:hover:bg-white/[0.07]"
            >
              <Link size={15} />
            </button>
            <button
              type="button"
              disabled={selectedCount === 0}
              onClick={onDelete}
              title="Delete (Del)"
              className="flex h-8 w-8 items-center justify-center rounded-md text-neutral-700 transition-colors hover:bg-black/[0.05] disabled:opacity-35 disabled:hover:bg-transparent dark:text-neutral-300 dark:hover:bg-white/[0.07]"
            >
              <Trash2 size={15} />
            </button>

            <div className="mx-1 h-5 w-px bg-neutral-300/80 dark:bg-neutral-700" />

            {/* Sort dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenMenu((m) => (m === "sort" ? null : "sort"))}
                className="flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs text-neutral-800 transition-colors hover:bg-black/[0.05] dark:text-neutral-200 dark:hover:bg-white/[0.07]"
              >
                <ArrowDownUp size={14} />
                <span>Sort</span>
                <ChevronDown size={12} className="opacity-65" />
              </button>
              {openMenu === "sort" && (
                <div className="absolute top-9 left-0 z-50 w-44 rounded-lg border border-neutral-200 bg-white p-1 shadow-xl dark:border-neutral-700 dark:bg-neutral-900">
                  {(
                    [
                      ["name", "Name"],
                      ["modified", "Date modified"],
                      ["type", "Type"],
                      ["size", "Size"],
                    ] as [SortField, string][]
                  ).map(([field, label]) => (
                    <button
                      key={field}
                      type="button"
                      onClick={() => {
                        setOpenMenu(null);
                        onChangeSort(field);
                      }}
                      className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-xs text-neutral-800 hover:bg-black/[0.05] dark:text-neutral-200 dark:hover:bg-white/[0.07]"
                    >
                      <span>{label}</span>
                      {sortField === field && (
                        <span className="text-[10px] font-semibold text-[var(--win11-accent)]">
                          {sortDirection.toUpperCase()}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* View dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenMenu((m) => (m === "view" ? null : "view"))}
                className="flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs text-neutral-800 transition-colors hover:bg-black/[0.05] dark:text-neutral-200 dark:hover:bg-white/[0.07]"
              >
                {viewMode === "list" ? <List size={15} /> : <LayoutGrid size={15} />}
                <span>View</span>
                <ChevronDown size={12} className="opacity-65" />
              </button>
              {openMenu === "view" && (
                <div className="absolute top-9 left-0 z-50 w-48 rounded-lg border border-neutral-200 bg-white p-1 shadow-xl dark:border-neutral-700 dark:bg-neutral-900">
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      onChangeViewMode("grid");
                    }}
                    className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs text-neutral-800 hover:bg-black/[0.05] dark:text-neutral-200 dark:hover:bg-white/[0.07]"
                  >
                    <LayoutGrid size={14} />
                    <span className="flex-1">Large icons</span>
                    {viewMode === "grid" && <Check size={13} className="text-[var(--win11-accent)]" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      onChangeViewMode("list");
                    }}
                    className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs text-neutral-800 hover:bg-black/[0.05] dark:text-neutral-200 dark:hover:bg-white/[0.07]"
                  >
                    <List size={14} />
                    <span className="flex-1">Details</span>
                    {viewMode === "list" && <Check size={13} className="text-[var(--win11-accent)]" />}
                  </button>
                  <div className="my-1 border-t border-neutral-200 dark:border-neutral-800" />
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      onToggleHidden();
                    }}
                    className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs text-neutral-800 hover:bg-black/[0.05] dark:text-neutral-200 dark:hover:bg-white/[0.07]"
                  >
                    {showHidden ? <Eye size={14} /> : <EyeOff size={14} />}
                    <span className="flex-1">Hidden items</span>
                    {showHidden && <Check size={13} className="text-[var(--win11-accent)]" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      onToggleFolderSizes();
                    }}
                    className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs text-neutral-800 hover:bg-black/[0.05] dark:text-neutral-200 dark:hover:bg-white/[0.07]"
                  >
                    <HardDrive size={14} />
                    <span className="flex-1">Folder sizes</span>
                    {showFolderSizes && <Check size={13} className="text-[var(--win11-accent)]" />}
                  </button>
                </div>
              )}
            </div>

            {/* ... More dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenMenu((m) => (m === "more" ? null : "more"))}
                title="See more"
                className="flex h-8 w-8 items-center justify-center rounded-md text-neutral-700 transition-colors hover:bg-black/[0.05] dark:text-neutral-300 dark:hover:bg-white/[0.07]"
              >
                <MoreHorizontal size={16} />
              </button>
              {openMenu === "more" && (
                <div className="absolute top-9 left-0 z-50 w-52 rounded-lg border border-neutral-200 bg-white p-1 shadow-xl dark:border-neutral-700 dark:bg-neutral-900">
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      onTogglePin();
                    }}
                    className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs text-neutral-800 hover:bg-black/[0.05] dark:text-neutral-200 dark:hover:bg-white/[0.07]"
                  >
                    <Star size={14} className={isPinned ? "fill-amber-400 text-amber-500" : ""} />
                    <span>{isPinned ? "Unpin from Quick access" : "Pin to Quick access"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      onSelectAll();
                    }}
                    className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-xs text-neutral-800 hover:bg-black/[0.05] dark:text-neutral-200 dark:hover:bg-white/[0.07]"
                  >
                    <span>Select all</span>
                    <span className="text-[10px] text-neutral-400">Ctrl+A</span>
                  </button>
                  <div className="my-1 border-t border-neutral-200 dark:border-neutral-800" />
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      onOpenTerminal();
                    }}
                    className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs text-neutral-800 hover:bg-black/[0.05] dark:text-neutral-200 dark:hover:bg-white/[0.07]"
                  >
                    <Terminal size={14} />
                    <span>Open in Terminal</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      onOpenInExplorer();
                    }}
                    className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs text-neutral-800 hover:bg-black/[0.05] dark:text-neutral-200 dark:hover:bg-white/[0.07]"
                  >
                    <FolderPlus size={14} />
                    <span>Open in Windows Explorer</span>
                  </button>
                  <div className="my-1 border-t border-neutral-200 dark:border-neutral-800" />
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      onOpenSettings();
                    }}
                    className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-xs text-neutral-800 hover:bg-black/[0.05] dark:text-neutral-200 dark:hover:bg-white/[0.07]"
                  >
                    <span className="flex items-center gap-2">
                      <Settings size={14} />
                      <span>Options</span>
                    </span>
                    <span className="text-[10px] text-neutral-400">Ctrl+,</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Right: Details Pane Toggle */}
          <button
            type="button"
            onClick={onToggleDetails}
            title="Show or hide the Details pane"
            className={`flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors ${
              detailsOpen
                ? "bg-black/[0.07] text-[var(--win11-accent)] dark:bg-white/[0.1]"
                : "text-neutral-700 hover:bg-black/[0.05] dark:text-neutral-300 dark:hover:bg-white/[0.07]"
            }`}
          >
            <PanelRight size={15} />
            <span>Details</span>
          </button>
        </div>

        {addressError && (
          <div className="border-t border-red-200 bg-red-50 px-3 py-1 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
            {addressError}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col border-b border-neutral-200/80 bg-white/95 dark:border-neutral-800 dark:bg-neutral-950/95">
      <div className="flex h-11 items-center gap-2 px-3">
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

        {addressBarEl}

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
