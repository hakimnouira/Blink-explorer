import { useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Download,
  FileText,
  Folder,
  HardDrive,
  Image,
  Monitor,
  Music,
  Pin,
  Video,
  X,
} from "lucide-react";
import { formatBytes } from "../lib/format";
import type { DriveInfo, PinnedFavorite, QuickAccessItem, SkinId } from "../types/explorer";

interface SidebarProps {
  currentPath: string;
  skin: SkinId;
  quickAccess: QuickAccessItem[];
  favorites: PinnedFavorite[];
  drives: DriveInfo[];
  onNavigate: (path: string) => void;
  onOpenInNewTab: (path: string) => void;
  onUnpinFavorite: (path: string) => void;
  onDropOnDestination: (sourcePaths: string[], destDir: string, copyMode: boolean) => void;
}

function QuickIcon({ icon }: { icon: string }) {
  switch (icon) {
    case "monitor":
      return <Monitor size={15} className="shrink-0 text-sky-500" />;
    case "download":
      return <Download size={15} className="shrink-0 text-blue-500" />;
    case "file-text":
      return <FileText size={15} className="shrink-0 text-amber-500" />;
    case "image":
      return <Image size={15} className="shrink-0 text-emerald-500" />;
    case "music":
      return <Music size={15} className="shrink-0 text-pink-500" />;
    case "video":
      return <Video size={15} className="shrink-0 text-purple-500" />;
    default:
      return <Folder size={15} className="shrink-0 text-amber-500" />;
  }
}

export function Sidebar({
  currentPath,
  skin,
  quickAccess,
  favorites,
  drives,
  onNavigate,
  onOpenInNewTab,
  onUnpinFavorite,
  onDropOnDestination,
}: SidebarProps) {
  const [dragOverPath, setDragOverPath] = useState<string | null>(null);
  const [qaOpen, setQaOpen] = useState(true);
  const [pcOpen, setPcOpen] = useState(true);
  const isWin11 = skin === "win11";
  const normalizedCurrent = currentPath.toLowerCase().replace(/[\\/]+$/, "");

  const isSelected = (path: string) =>
    path.toLowerCase().replace(/[\\/]+$/, "") === normalizedCurrent;

  const makeDropHandlers = (destPath: string) => ({
    onDragOver: (e: React.DragEvent) => {
      if (e.dataTransfer.types.includes("application/x-blink-paths")) {
        e.preventDefault();
        e.dataTransfer.dropEffect = e.ctrlKey ? "copy" : "move";
        if (dragOverPath !== destPath) setDragOverPath(destPath);
      }
    },
    onDragLeave: () => {
      if (dragOverPath === destPath) setDragOverPath(null);
    },
    onDrop: (e: React.DragEvent) => {
      setDragOverPath(null);
      const raw = e.dataTransfer.getData("application/x-blink-paths");
      if (!raw) return;
      e.preventDefault();
      try {
        const paths = JSON.parse(raw) as string[];
        if (Array.isArray(paths) && paths.length > 0) {
          onDropOnDestination(paths, destPath, e.ctrlKey);
        }
      } catch {
        // Ignore invalid payload
      }
    },
  });

  const itemClass = (active: boolean, isDrop: boolean) => {
    if (isWin11) {
      if (isDrop) return "bg-blue-500/20 ring-1 ring-blue-500";
      if (active) {
        return "relative bg-black/[0.05] font-medium text-neutral-900 dark:bg-white/[0.08] dark:text-neutral-100";
      }
      return "text-neutral-800 hover:bg-black/[0.04] dark:text-neutral-200 dark:hover:bg-white/[0.05]";
    }
    if (isDrop) return "bg-blue-500/20 ring-1 ring-blue-500";
    if (active) {
      return "bg-blue-500/12 font-medium text-blue-700 dark:bg-blue-500/20 dark:text-blue-300";
    }
    return "text-neutral-700 hover:bg-neutral-200/60 dark:text-neutral-300 dark:hover:bg-neutral-800/70";
  };

  return (
    <aside
      className={`flex h-full w-60 shrink-0 flex-col gap-5 overflow-y-auto p-2.5 select-none ${
        isWin11
          ? "border-r border-[var(--win11-border)] bg-[var(--win11-sidebar-bg)]"
          : "border-r border-neutral-200/80 bg-neutral-50/90 dark:border-neutral-800 dark:bg-neutral-900/60"
      }`}
    >
      {/* Quick Access */}
      <section>
        {isWin11 ? (
          <button
            type="button"
            onClick={() => setQaOpen((v) => !v)}
            className="mb-1 flex w-full items-center gap-1.5 rounded px-1.5 py-1 text-left text-[12px] font-semibold text-neutral-700 hover:bg-black/[0.04] dark:text-neutral-200 dark:hover:bg-white/[0.05]"
          >
            {qaOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
            <span>Quick access</span>
          </button>
        ) : (
          <div className="mb-1.5 px-2 text-[11px] font-semibold tracking-wider text-neutral-500 uppercase dark:text-neutral-400">
            Quick Access
          </div>
        )}
        {(!isWin11 || qaOpen) && (
          <div className="flex flex-col gap-0.5">
          {quickAccess.map((item) => {
            const active = isSelected(item.path);
            const isDrop = dragOverPath === item.path;
            return (
              <button
                key={item.id}
                type="button"
                {...makeDropHandlers(item.path)}
                onClick={() => onNavigate(item.path)}
                onMouseDown={(e) => {
                  if (e.button === 1) {
                    e.preventDefault();
                    onOpenInNewTab(item.path);
                  }
                }}
                title={item.path}
                className={`flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left text-[13px] transition-colors ${itemClass(
                  active,
                  isDrop,
                )}`}
              >
                {isWin11 && active && (
                  <span className="absolute left-0 h-4 w-[3px] rounded-full bg-[var(--win11-accent)]" />
                )}
                <QuickIcon icon={item.icon} />
                <span className="truncate">{item.name}</span>
              </button>
            );
          })}
          </div>
        )}
      </section>

      {/* Pinned Favorites */}
      {favorites.length > 0 && (
        <section>
          <div
            className={`mb-1.5 px-2 text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 ${
              isWin11 ? "" : "tracking-wider uppercase"
            }`}
          >
            Favorites
          </div>
          <div className="flex flex-col gap-0.5">
            {favorites.map((fav) => {
              const active = isSelected(fav.path);
              const isDrop = dragOverPath === fav.path;
              return (
                <div
                  key={fav.path}
                  {...makeDropHandlers(fav.path)}
                  onClick={() => onNavigate(fav.path)}
                  onMouseDown={(e) => {
                    if (e.button === 1) {
                      e.preventDefault();
                      onOpenInNewTab(fav.path);
                    }
                  }}
                  title={fav.path}
                  className={`group flex cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[13px] transition-colors ${itemClass(
                    active,
                    isDrop,
                  )}`}
                >
                  {isWin11 && active && (
                    <span className="absolute left-0 h-4 w-[3px] rounded-full bg-[var(--win11-accent)]" />
                  )}
                  <Pin size={14} className="shrink-0 text-amber-500" />
                  <span className="min-w-0 flex-1 truncate">{fav.name}</span>
                  <button
                    type="button"
                    aria-label={`Unpin ${fav.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onUnpinFavorite(fav.path);
                    }}
                    className="rounded p-0.5 text-neutral-400 opacity-0 transition-opacity group-hover:opacity-100 hover:bg-neutral-300/60 hover:text-neutral-700 dark:hover:bg-neutral-700 dark:hover:text-neutral-200"
                  >
                    <X size={12} />
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Drives */}
      <section>
        {isWin11 ? (
          <button
            type="button"
            onClick={() => setPcOpen((v) => !v)}
            className="mb-1 flex w-full items-center gap-1.5 rounded px-1.5 py-1 text-left text-[12px] font-semibold text-neutral-700 hover:bg-black/[0.04] dark:text-neutral-200 dark:hover:bg-white/[0.05]"
          >
            {pcOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
            <span>This PC</span>
          </button>
        ) : (
          <div className="mb-1.5 px-2 text-[11px] font-semibold tracking-wider text-neutral-500 uppercase dark:text-neutral-400">
            Drives
          </div>
        )}
        {(!isWin11 || pcOpen) && (
          <div className="flex flex-col gap-1.5">
          {drives.map((drive) => {
            const active = isSelected(drive.path);
            const isDrop = dragOverPath === drive.path;
            const ratio =
              drive.totalBytes > 0 ? drive.usedBytes / drive.totalBytes : 0;
            const pct = Math.min(100, Math.round(ratio * 100));
            const barColor = isWin11
              ? pct >= 90
                ? "bg-[#DA2626]"
                : "bg-[#26A0DA]"
              : pct >= 90
                ? "bg-red-500"
                : pct >= 80
                  ? "bg-amber-500"
                  : "bg-blue-500";

            return (
              <button
                key={drive.path}
                type="button"
                {...makeDropHandlers(drive.path)}
                onClick={() => onNavigate(drive.path)}
                onMouseDown={(e) => {
                  if (e.button === 1) {
                    e.preventDefault();
                    onOpenInNewTab(drive.path);
                  }
                }}
                title={`${drive.label} (${drive.letter}:) — ${formatBytes(drive.freeBytes)} free of ${formatBytes(drive.totalBytes)}`}
                className={`flex flex-col gap-1.5 rounded-md px-2.5 py-2 text-left transition-colors ${itemClass(
                  active,
                  isDrop,
                )}`}
              >
                {isWin11 && active && (
                  <span className="absolute top-2.5 left-0 h-4 w-[3px] rounded-full bg-[var(--win11-accent)]" />
                )}
                <div className="flex items-center gap-2">
                  <HardDrive size={15} className="shrink-0 text-neutral-500 dark:text-neutral-400" />
                  <span className="min-w-0 flex-1 truncate text-[13px] font-medium">
                    {drive.label} ({drive.letter}:)
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800">
                  <div
                    className={`h-full rounded-full transition-all ${barColor}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                  {formatBytes(drive.freeBytes)} free of {formatBytes(drive.totalBytes)}
                </div>
              </button>
            );
          })}
          </div>
        )}
      </section>
    </aside>
  );
}
