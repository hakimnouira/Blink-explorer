import { useEffect, useRef, useState } from "react";
import {
  Archive,
  ChevronRight,
  ClipboardPaste,
  Copy,
  ExternalLink,
  FilePlus2,
  FolderPlus,
  FolderUp,
  Info,
  Link,
  MoreHorizontal,
  Pencil,
  RefreshCw,
  Scissors,
  Terminal,
  Trash2,
} from "lucide-react";
import type { FileEntry, SevenZipAction } from "../types/explorer";

interface ContextMenuProps {
  x: number;
  y: number;
  targetEntry: FileEntry | null;
  selectedCount: number;
  hasClipboard: boolean;
  sevenZipInstalled: boolean;
  onClose: () => void;
  onOpen: () => void;
  onOpenInNewTab: () => void;
  onCopy: () => void;
  onCut: () => void;
  onPaste: () => void;
  onRename: () => void;
  onDelete: () => void;
  onNewFolder: () => void;
  onNewTextFile: () => void;
  onCopyPath: () => void;
  onOpenInTerminal: () => void;
  onOpenInExplorer: () => void;
  onProperties: () => void;
  onRefresh: () => void;
  onSevenZip: (action: SevenZipAction) => void;
  onShowMoreOptions: () => void;
}

interface MenuItemProps {
  icon: React.ReactNode;
  label: string;
  shortcut?: string;
  danger?: boolean;
  disabled?: boolean;
  onClick: () => void;
}

function MenuItem({
  icon,
  label,
  shortcut,
  danger = false,
  disabled = false,
  onClick,
}: MenuItemProps) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left text-[13px] transition-colors disabled:opacity-40 ${
        danger
          ? "text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/50"
          : "text-neutral-800 hover:bg-neutral-100 dark:text-neutral-200 dark:hover:bg-neutral-800"
      }`}
    >
      <span className="shrink-0 opacity-80">{icon}</span>
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {shortcut && (
        <span className="text-[11px] text-neutral-400 dark:text-neutral-500">
          {shortcut}
        </span>
      )}
    </button>
  );
}

const ARCHIVE_EXTS = new Set(["zip", "7z", "rar", "tar", "gz", "bz2", "xz", "iso"]);

export function ContextMenu({
  x,
  y,
  targetEntry,
  selectedCount,
  hasClipboard,
  sevenZipInstalled,
  onClose,
  onOpen,
  onOpenInNewTab,
  onCopy,
  onCut,
  onPaste,
  onRename,
  onDelete,
  onNewFolder,
  onNewTextFile,
  onCopyPath,
  onOpenInTerminal,
  onOpenInExplorer,
  onProperties,
  onRefresh,
  onSevenZip,
  onShowMoreOptions,
}: ContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const [subMenu, setSubMenu] = useState<"7zip" | "new" | null>(null);

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [onClose]);

  const menuWidth = 256;
  const menuHeight = targetEntry ? 380 : 280;
  const clampedX = Math.min(x, window.innerWidth - menuWidth - 8);
  const clampedY = Math.min(y, window.innerHeight - menuHeight - 8);

  const isArchive = Boolean(
    targetEntry &&
      !targetEntry.isDir &&
      targetEntry.extension &&
      ARCHIVE_EXTS.has(targetEntry.extension.toLowerCase()),
  );
  const stem =
    targetEntry?.name.replace(/\.[^.]+$/, "") || targetEntry?.name || "Archive";

  return (
    <div
      ref={menuRef}
      style={{ left: Math.max(8, clampedX), top: Math.max(8, clampedY), width: menuWidth }}
      className="fixed z-50 rounded-xl border border-neutral-200/90 bg-white/95 p-1.5 shadow-xl backdrop-blur-md select-none dark:border-neutral-700/80 dark:bg-neutral-900/95"
    >
      {targetEntry ? (
        <>
          {/* Windows 11 Top Quick-Action Strip */}
          <div className="mb-1 flex items-center justify-around border-b border-neutral-200/80 pb-1.5 dark:border-neutral-800">
            <button
              type="button"
              title="Cut (Ctrl+X)"
              onClick={() => {
                onClose();
                onCut();
              }}
              className="rounded-md p-2 text-neutral-700 hover:bg-neutral-100 dark:text-neutral-200 dark:hover:bg-neutral-800"
            >
              <Scissors size={15} />
            </button>
            <button
              type="button"
              title="Copy (Ctrl+C)"
              onClick={() => {
                onClose();
                onCopy();
              }}
              className="rounded-md p-2 text-neutral-700 hover:bg-neutral-100 dark:text-neutral-200 dark:hover:bg-neutral-800"
            >
              <Copy size={15} />
            </button>
            {selectedCount === 1 && (
              <button
                type="button"
                title="Rename (F2)"
                onClick={() => {
                  onClose();
                  onRename();
                }}
                className="rounded-md p-2 text-neutral-700 hover:bg-neutral-100 dark:text-neutral-200 dark:hover:bg-neutral-800"
              >
                <Pencil size={15} />
              </button>
            )}
            <button
              type="button"
              title="Copy path"
              onClick={() => {
                onClose();
                onCopyPath();
              }}
              className="rounded-md p-2 text-neutral-700 hover:bg-neutral-100 dark:text-neutral-200 dark:hover:bg-neutral-800"
            >
              <Link size={15} />
            </button>
            <button
              type="button"
              title="Delete (Del)"
              onClick={() => {
                onClose();
                onDelete();
              }}
              className="rounded-md p-2 text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/50"
            >
              <Trash2 size={15} />
            </button>
          </div>

          <MenuItem
            icon={<ExternalLink size={14} />}
            label="Open"
            shortcut="Enter"
            onClick={() => {
              onClose();
              onOpen();
            }}
          />
          {targetEntry.isDir && (
            <>
              <MenuItem
                icon={<FolderUp size={14} />}
                label="Open in new tab"
                onClick={() => {
                  onClose();
                  onOpenInNewTab();
                }}
              />
              <MenuItem
                icon={<Terminal size={14} />}
                label="Open in Terminal"
                onClick={() => {
                  onClose();
                  onOpenInTerminal();
                }}
              />
              <MenuItem
                icon={<ClipboardPaste size={14} />}
                label="Paste into folder"
                shortcut="Ctrl+V"
                disabled={!hasClipboard}
                onClick={() => {
                  onClose();
                  onPaste();
                }}
              />
            </>
          )}

          {sevenZipInstalled && (
            <div
              className="relative"
              onMouseEnter={() => setSubMenu("7zip")}
              onMouseLeave={() => setSubMenu(null)}
            >
              <button
                type="button"
                onClick={() => setSubMenu((s) => (s === "7zip" ? null : "7zip"))}
                className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left text-[13px] text-neutral-800 hover:bg-neutral-100 dark:text-neutral-200 dark:hover:bg-neutral-800"
              >
                <Archive size={14} className="shrink-0 opacity-80" />
                <span className="flex-1">7-Zip</span>
                <ChevronRight size={13} className="opacity-60" />
              </button>

              {subMenu === "7zip" && (
                <div className="absolute top-0 left-full z-50 ml-1 w-56 rounded-xl border border-neutral-200 bg-white/95 p-1.5 shadow-xl backdrop-blur-md dark:border-neutral-700 dark:bg-neutral-900/95">
                  {isArchive && (
                    <>
                      <MenuItem
                        icon={<Archive size={14} />}
                        label="Open archive"
                        onClick={() => {
                          onClose();
                          onSevenZip("open_archive");
                        }}
                      />
                      <MenuItem
                        icon={<Archive size={14} />}
                        label="Extract files..."
                        onClick={() => {
                          onClose();
                          onSevenZip("extract_dialog");
                        }}
                      />
                      <MenuItem
                        icon={<Archive size={14} />}
                        label="Extract Here"
                        onClick={() => {
                          onClose();
                          onSevenZip("extract_here");
                        }}
                      />
                      <MenuItem
                        icon={<Archive size={14} />}
                        label={`Extract to "${stem}\\"`}
                        onClick={() => {
                          onClose();
                          onSevenZip("extract_to_folder");
                        }}
                      />
                      <div className="my-1 border-t border-neutral-200 dark:border-neutral-800" />
                    </>
                  )}
                  <MenuItem
                    icon={<Archive size={14} />}
                    label="Add to archive..."
                    onClick={() => {
                      onClose();
                      onSevenZip("add_dialog");
                    }}
                  />
                  <MenuItem
                    icon={<Archive size={14} />}
                    label={`Add to "${stem}.7z"`}
                    onClick={() => {
                      onClose();
                      onSevenZip("add_to_7z");
                    }}
                  />
                  <MenuItem
                    icon={<Archive size={14} />}
                    label={`Add to "${stem}.zip"`}
                    onClick={() => {
                      onClose();
                      onSevenZip("add_to_zip");
                    }}
                  />
                </div>
              )}
            </div>
          )}

          <div className="my-1 border-t border-neutral-200/80 dark:border-neutral-800" />

          <MenuItem
            icon={<ExternalLink size={14} />}
            label="Open in Windows Explorer"
            onClick={() => {
              onClose();
              onOpenInExplorer();
            }}
          />
          {selectedCount === 1 && (
            <MenuItem
              icon={<Info size={14} />}
              label="Properties"
              shortcut="Alt+Enter"
              onClick={() => {
                onClose();
                onProperties();
              }}
            />
          )}

          <div className="my-1 border-t border-neutral-200/80 dark:border-neutral-800" />

          <MenuItem
            icon={<MoreHorizontal size={14} />}
            label="Show more options"
            shortcut="Shift+F10"
            onClick={() => {
              onClose();
              onShowMoreOptions();
            }}
          />
        </>
      ) : (
        <>
          <div
            className="relative"
            onMouseEnter={() => setSubMenu("new")}
            onMouseLeave={() => setSubMenu(null)}
          >
            <button
              type="button"
              onClick={() => setSubMenu((s) => (s === "new" ? null : "new"))}
              className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left text-[13px] text-neutral-800 hover:bg-neutral-100 dark:text-neutral-200 dark:hover:bg-neutral-800"
            >
              <FolderPlus size={14} className="shrink-0 opacity-80" />
              <span className="flex-1">New</span>
              <ChevronRight size={13} className="opacity-60" />
            </button>
            {subMenu === "new" && (
              <div className="absolute top-0 left-full z-50 ml-1 w-48 rounded-xl border border-neutral-200 bg-white/95 p-1.5 shadow-xl backdrop-blur-md dark:border-neutral-700 dark:bg-neutral-900/95">
                <MenuItem
                  icon={<FolderPlus size={14} className="text-amber-500" />}
                  label="Folder"
                  shortcut="Ctrl+Shift+N"
                  onClick={() => {
                    onClose();
                    onNewFolder();
                  }}
                />
                <MenuItem
                  icon={<FilePlus2 size={14} className="text-blue-500" />}
                  label="Text Document"
                  onClick={() => {
                    onClose();
                    onNewTextFile();
                  }}
                />
              </div>
            )}
          </div>

          <MenuItem
            icon={<ClipboardPaste size={14} />}
            label="Paste"
            shortcut="Ctrl+V"
            disabled={!hasClipboard}
            onClick={() => {
              onClose();
              onPaste();
            }}
          />
          <MenuItem
            icon={<RefreshCw size={14} />}
            label="Refresh"
            shortcut="F5"
            onClick={() => {
              onClose();
              onRefresh();
            }}
          />

          <div className="my-1 border-t border-neutral-200/80 dark:border-neutral-800" />

          <MenuItem
            icon={<Terminal size={14} />}
            label="Open in Terminal"
            onClick={() => {
              onClose();
              onOpenInTerminal();
            }}
          />
          <MenuItem
            icon={<ExternalLink size={14} />}
            label="Open in Windows Explorer"
            onClick={() => {
              onClose();
              onOpenInExplorer();
            }}
          />
          <MenuItem
            icon={<Info size={14} />}
            label="Properties"
            onClick={() => {
              onClose();
              onProperties();
            }}
          />

          <div className="my-1 border-t border-neutral-200/80 dark:border-neutral-800" />

          <MenuItem
            icon={<MoreHorizontal size={14} />}
            label="Show more options"
            shortcut="Shift+F10"
            onClick={() => {
              onClose();
              onShowMoreOptions();
            }}
          />
        </>
      )}
    </div>
  );
}
