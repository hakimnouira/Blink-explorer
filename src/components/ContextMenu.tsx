import { useEffect, useRef } from "react";
import {
  ClipboardPaste,
  Copy,
  ExternalLink,
  FolderPlus,
  FolderUp,
  Info,
  Link,
  Pencil,
  RefreshCw,
  Scissors,
  Trash2,
} from "lucide-react";
import type { FileEntry } from "../types/explorer";

interface ContextMenuProps {
  x: number;
  y: number;
  targetEntry: FileEntry | null;
  selectedCount: number;
  hasClipboard: boolean;
  onClose: () => void;
  onOpen: () => void;
  onOpenInNewTab: () => void;
  onCopy: () => void;
  onCut: () => void;
  onPaste: () => void;
  onRename: () => void;
  onDelete: () => void;
  onNewFolder: () => void;
  onCopyPath: () => void;
  onOpenInExplorer: () => void;
  onProperties: () => void;
  onRefresh: () => void;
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

export function ContextMenu({
  x,
  y,
  targetEntry,
  selectedCount,
  hasClipboard,
  onClose,
  onOpen,
  onOpenInNewTab,
  onCopy,
  onCut,
  onPaste,
  onRename,
  onDelete,
  onNewFolder,
  onCopyPath,
  onOpenInExplorer,
  onProperties,
  onRefresh,
}: ContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);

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

  const menuWidth = 236;
  const menuHeight = targetEntry ? 340 : 200;
  const clampedX = Math.min(x, window.innerWidth - menuWidth - 8);
  const clampedY = Math.min(y, window.innerHeight - menuHeight - 8);

  return (
    <div
      ref={menuRef}
      style={{ left: Math.max(8, clampedX), top: Math.max(8, clampedY), width: menuWidth }}
      className="fixed z-50 rounded-xl border border-neutral-200/90 bg-white/95 p-1.5 shadow-xl backdrop-blur-md select-none dark:border-neutral-700/80 dark:bg-neutral-900/95"
    >
      {targetEntry ? (
        <>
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
            <MenuItem
              icon={<FolderUp size={14} />}
              label="Open in new tab"
              onClick={() => {
                onClose();
                onOpenInNewTab();
              }}
            />
          )}

          <div className="my-1 border-t border-neutral-200/80 dark:border-neutral-800" />

          <MenuItem
            icon={<Scissors size={14} />}
            label="Cut"
            shortcut="Ctrl+X"
            onClick={() => {
              onClose();
              onCut();
            }}
          />
          <MenuItem
            icon={<Copy size={14} />}
            label="Copy"
            shortcut="Ctrl+C"
            onClick={() => {
              onClose();
              onCopy();
            }}
          />
          {targetEntry.isDir && (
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
          )}

          <div className="my-1 border-t border-neutral-200/80 dark:border-neutral-800" />

          {selectedCount === 1 && (
            <MenuItem
              icon={<Pencil size={14} />}
              label="Rename"
              shortcut="F2"
              onClick={() => {
                onClose();
                onRename();
              }}
            />
          )}
          <MenuItem
            icon={<Trash2 size={14} />}
            label={selectedCount > 1 ? `Delete (${selectedCount} items)` : "Delete"}
            shortcut="Del"
            danger
            onClick={() => {
              onClose();
              onDelete();
            }}
          />

          <div className="my-1 border-t border-neutral-200/80 dark:border-neutral-800" />

          <MenuItem
            icon={<Link size={14} />}
            label="Copy path"
            onClick={() => {
              onClose();
              onCopyPath();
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
        </>
      ) : (
        <>
          <MenuItem
            icon={<FolderPlus size={14} />}
            label="New folder"
            shortcut="Ctrl+Shift+N"
            onClick={() => {
              onClose();
              onNewFolder();
            }}
          />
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
            icon={<ExternalLink size={14} />}
            label="Open in Windows Explorer"
            onClick={() => {
              onClose();
              onOpenInExplorer();
            }}
          />
          <MenuItem
            icon={<Info size={14} />}
            label="Folder properties"
            onClick={() => {
              onClose();
              onProperties();
            }}
          />
        </>
      )}
    </div>
  );
}
