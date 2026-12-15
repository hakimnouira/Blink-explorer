import { Folder, Plus, X } from "lucide-react";
import type { SkinId, TabState } from "../types/explorer";
import { Win11FolderIcon } from "./FileIcon";

interface TabBarProps {
  tabs: TabState[];
  activeTabId: string;
  skin: SkinId;
  onSelectTab: (tabId: string) => void;
  onCloseTab: (tabId: string) => void;
  onNewTab: () => void;
}

export function TabBar({
  tabs,
  activeTabId,
  skin,
  onSelectTab,
  onCloseTab,
  onNewTab,
}: TabBarProps) {
  const isWin11 = skin === "win11";

  return (
    <div
      className={`flex h-10 items-end gap-1 px-2 pt-1.5 select-none ${
        isWin11
          ? "bg-[var(--win11-tabstrip-bg)]"
          : "border-b border-neutral-200/80 bg-neutral-100/90 dark:border-neutral-800 dark:bg-neutral-900/95"
      }`}
    >
      <div className="flex min-w-0 flex-1 items-end gap-1 overflow-x-auto">
        {tabs.map((tab, idx) => {
          const isActive = tab.id === activeTabId;
          const nextIsActive = tabs[idx + 1]?.id === activeTabId;
          return (
            <div key={tab.id} className="flex items-end">
              <div
                onClick={() => onSelectTab(tab.id)}
                onMouseDown={(e) => {
                  if (e.button === 1) {
                    e.preventDefault();
                    onCloseTab(tab.id);
                  }
                }}
                title={tab.path}
                className={`group flex h-8 max-w-[230px] min-w-[130px] cursor-pointer items-center gap-2 rounded-t-lg px-3 text-xs font-medium transition-colors ${
                  isWin11
                    ? isActive
                      ? "bg-[var(--win11-tab-active-bg)] text-neutral-900 shadow-xs dark:text-neutral-100"
                      : "text-neutral-700 hover:bg-[var(--win11-tab-hover-bg)] dark:text-neutral-300"
                    : isActive
                      ? "border border-b-0 border-neutral-200/90 bg-white text-neutral-900 shadow-xs dark:border-neutral-800 dark:bg-neutral-950 dark:text-neutral-100"
                      : "text-neutral-600 hover:bg-neutral-200/60 dark:text-neutral-400 dark:hover:bg-neutral-800/70"
                }`}
              >
                {isWin11 ? (
                  <Win11FolderIcon size={15} />
                ) : (
                  <Folder
                    size={14}
                    className="shrink-0 fill-amber-400/90 text-amber-500 dark:fill-amber-400/80 dark:text-amber-400"
                  />
                )}
                <span className="min-w-0 flex-1 truncate">{tab.title}</span>
                <button
                  type="button"
                  aria-label={`Close ${tab.title}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onCloseTab(tab.id);
                  }}
                  className={`rounded p-0.5 text-neutral-400 transition-opacity hover:bg-neutral-200 hover:text-neutral-700 dark:hover:bg-neutral-700 dark:hover:text-neutral-200 ${
                    isWin11 && isActive ? "opacity-80" : "opacity-0 group-hover:opacity-100"
                  }`}
                >
                  <X size={12} />
                </button>
              </div>
              {isWin11 && !isActive && !nextIsActive && idx < tabs.length - 1 && (
                <div className="mb-2 h-4 w-px bg-neutral-400/30" />
              )}
            </div>
          );
        })}
      </div>

      <button
        type="button"
        onClick={onNewTab}
        title="New tab (Ctrl+T)"
        className="mb-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-neutral-600 transition-colors hover:bg-neutral-200/80 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-100"
      >
        <Plus size={15} />
      </button>
    </div>
  );
}
