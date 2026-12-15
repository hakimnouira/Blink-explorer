import { Folder, Plus, X } from "lucide-react";
import type { TabState } from "../types/explorer";

interface TabBarProps {
  tabs: TabState[];
  activeTabId: string;
  onSelectTab: (tabId: string) => void;
  onCloseTab: (tabId: string) => void;
  onNewTab: () => void;
}

export function TabBar({
  tabs,
  activeTabId,
  onSelectTab,
  onCloseTab,
  onNewTab,
}: TabBarProps) {
  return (
    <div className="flex h-10 items-end gap-1 border-b border-neutral-200/80 bg-neutral-100/90 px-2 pt-1.5 select-none dark:border-neutral-800 dark:bg-neutral-900/95">
      <div className="flex min-w-0 flex-1 items-end gap-1 overflow-x-auto">
        {tabs.map((tab) => {
          const isActive = tab.id === activeTabId;
          return (
            <div
              key={tab.id}
              onClick={() => onSelectTab(tab.id)}
              onMouseDown={(e) => {
                if (e.button === 1) {
                  e.preventDefault();
                  onCloseTab(tab.id);
                }
              }}
              title={tab.path}
              className={`group flex h-8 max-w-[220px] min-w-[120px] cursor-pointer items-center gap-2 rounded-t-lg px-3 text-xs font-medium transition-colors ${
                isActive
                  ? "border border-b-0 border-neutral-200/90 bg-white text-neutral-900 shadow-xs dark:border-neutral-800 dark:bg-neutral-950 dark:text-neutral-100"
                  : "text-neutral-600 hover:bg-neutral-200/60 dark:text-neutral-400 dark:hover:bg-neutral-800/70"
              }`}
            >
              <Folder
                size={14}
                className="shrink-0 fill-amber-400/90 text-amber-500 dark:fill-amber-400/80 dark:text-amber-400"
              />
              <span className="min-w-0 flex-1 truncate">{tab.title}</span>
              <button
                type="button"
                aria-label={`Close ${tab.title}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onCloseTab(tab.id);
                }}
                className="rounded p-0.5 text-neutral-400 opacity-0 transition-opacity group-hover:opacity-100 hover:bg-neutral-200 hover:text-neutral-700 dark:hover:bg-neutral-700 dark:hover:text-neutral-200"
              >
                <X size={12} />
              </button>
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
