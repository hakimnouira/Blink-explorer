import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, FolderOpen } from "lucide-react";
import { FileGridView } from "./components/FileGridView";
import { FileListView } from "./components/FileListView";
import { Sidebar } from "./components/Sidebar";
import { StatusBar } from "./components/StatusBar";
import { TabBar } from "./components/TabBar";
import { Toolbar } from "./components/Toolbar";
import { getFolderTitle } from "./lib/format";
import {
  getDrives,
  getParentPath,
  getQuickAccess,
  listDirectory,
  listenFsChanged,
  openWithDefaultApp,
  resolvePath,
  unwatchDirectory,
  watchDirectory,
} from "./lib/tauri";
import type {
  DriveInfo,
  FileEntry,
  PinnedFavorite,
  QuickAccessItem,
  SortDirection,
  SortField,
  TabState,
  ViewMode,
} from "./types/explorer";

const FAVORITES_STORAGE_KEY = "blink_explorer_favorites_v1";

function loadFavorites(): PinnedFavorite[] {
  try {
    const raw = localStorage.getItem(FAVORITES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function createTab(
  path: string,
  viewMode: ViewMode = "list",
  sortField: SortField = "name",
  sortDirection: SortDirection = "asc",
): TabState {
  return {
    id: crypto.randomUUID(),
    path,
    title: getFolderTitle(path),
    history: [path],
    historyIndex: 0,
    sortField,
    sortDirection,
    viewMode,
    entries: [],
    selectedPath: null,
    loading: true,
    error: null,
    skippedCount: 0,
  };
}

function normalizePathKey(path: string): string {
  return path.toLowerCase().replace(/[\\/]+$/, "");
}

export default function App() {
  const [tabs, setTabs] = useState<TabState[]>([]);
  const [activeTabId, setActiveTabId] = useState<string>("");
  const [quickAccess, setQuickAccess] = useState<QuickAccessItem[]>([]);
  const [drives, setDrives] = useState<DriveInfo[]>([]);
  const [favorites, setFavorites] = useState<PinnedFavorite[]>(loadFavorites);
  const [showHidden, setShowHidden] = useState(false);
  const [addressEditing, setAddressEditing] = useState(false);
  const [addressError, setAddressError] = useState<string | null>(null);
  const [canGoUp, setCanGoUp] = useState(false);

  const requestCounterRef = useRef(0);
  const activeRequestByTabRef = useRef<Record<string, number>>({});
  const homePathRef = useRef<string>("C:\\");
  const tabsRef = useRef<TabState[]>(tabs);

  useEffect(() => {
    tabsRef.current = tabs;
  }, [tabs]);

  const activeTab = useMemo(
    () => tabs.find((t) => t.id === activeTabId) ?? tabs[0] ?? null,
    [tabs, activeTabId],
  );

  // Persist favorites
  useEffect(() => {
    try {
      localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(favorites));
    } catch {
      // Ignore storage quota errors
    }
  }, [favorites]);

  const loadTabDirectory = useCallback(
    (
      tabId: string,
      path: string,
      sortField: SortField,
      sortDirection: SortDirection,
      hidden: boolean,
    ) => {
      const reqId = ++requestCounterRef.current;
      activeRequestByTabRef.current[tabId] = reqId;
      let pendingEntries: FileEntry[] = [];

      setTabs((prev) =>
        prev.map((t) =>
          t.id === tabId
            ? { ...t, loading: true, error: null, entries: [], skippedCount: 0 }
            : t,
        ),
      );

      listDirectory(path, hidden, sortField, sortDirection, reqId, (evt) => {
        if (activeRequestByTabRef.current[tabId] !== reqId) return;

        if (evt.event === "batch") {
          pendingEntries = pendingEntries.concat(evt.data.entries);
          const snapshot = pendingEntries;
          setTabs((prev) =>
            prev.map((t) => (t.id === tabId ? { ...t, entries: snapshot } : t)),
          );
        } else if (evt.event === "done") {
          const finalEntries = pendingEntries;
          setTabs((prev) =>
            prev.map((t) =>
              t.id === tabId
                ? {
                    ...t,
                    entries: finalEntries,
                    loading: false,
                    skippedCount: evt.data.skippedCount,
                  }
                : t,
            ),
          );
        } else if (evt.event === "error") {
          setTabs((prev) =>
            prev.map((t) =>
              t.id === tabId
                ? { ...t, loading: false, error: evt.data.message, entries: [] }
                : t,
            ),
          );
        }
      }).catch((err: unknown) => {
        if (activeRequestByTabRef.current[tabId] !== reqId) return;
        setTabs((prev) =>
          prev.map((t) =>
            t.id === tabId
              ? {
                  ...t,
                  loading: false,
                  error: err instanceof Error ? err.message : String(err),
                }
              : t,
          ),
        );
      });
    },
    [],
  );

  // Initial startup load: Quick Access, Drives, and first tab
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [qa, drv] = await Promise.all([getQuickAccess(), getDrives()]);
      if (cancelled) return;
      setQuickAccess(qa);
      setDrives(drv);

      const initialPath =
        qa.find((q) => q.id === "desktop")?.path ??
        qa[0]?.path ??
        drv[0]?.path ??
        "C:\\";
      homePathRef.current = initialPath;

      const firstTab = createTab(initialPath);
      setTabs([firstTab]);
      setActiveTabId(firstTab.id);
      loadTabDirectory(
        firstTab.id,
        firstTab.path,
        firstTab.sortField,
        firstTab.sortDirection,
        false,
      );
    })();

    return () => {
      cancelled = true;
    };
  }, [loadTabDirectory]);

  // Watch active tab directory for external changes
  useEffect(() => {
    if (!activeTab) return;
    watchDirectory(activeTab.id, activeTab.path).catch(() => {
      // Non-fatal if a directory cannot be watched (e.g. disconnected drive)
    });
    getParentPath(activeTab.path)
      .then((parent) => setCanGoUp(parent !== null))
      .catch(() => setCanGoUp(false));
  }, [activeTab?.id, activeTab?.path]);

  // Listen to live fs-changed events
  useEffect(() => {
    let unlisten: (() => void) | null = null;
    listenFsChanged((payload) => {
      const changedKey = normalizePathKey(payload.path);
      for (const tab of tabsRef.current) {
        if (normalizePathKey(tab.path) === changedKey) {
          loadTabDirectory(
            tab.id,
            tab.path,
            tab.sortField,
            tab.sortDirection,
            showHidden,
          );
        }
      }
    }).then((fn) => {
      unlisten = fn;
    });

    return () => {
      unlisten?.();
    };
  }, [loadTabDirectory, showHidden]);

  const navigateTab = useCallback(
    (tabId: string, targetPath: string, pushHistory = true) => {
      setAddressError(null);
      setAddressEditing(false);
      const currentTab = tabsRef.current.find((t) => t.id === tabId);
      const targetSortField: SortField = currentTab?.sortField ?? "name";
      const targetSortDir: SortDirection = currentTab?.sortDirection ?? "asc";

      setTabs((prev) =>
        prev.map((t) => {
          if (t.id !== tabId) return t;
          const nextHistory = pushHistory
            ? [...t.history.slice(0, t.historyIndex + 1), targetPath]
            : t.history;
          const nextIndex = pushHistory ? nextHistory.length - 1 : t.historyIndex;
          return {
            ...t,
            path: targetPath,
            title: getFolderTitle(targetPath),
            history: nextHistory,
            historyIndex: nextIndex,
            selectedPath: null,
          };
        }),
      );

      loadTabDirectory(tabId, targetPath, targetSortField, targetSortDir, showHidden);
    },
    [loadTabDirectory, showHidden],
  );

  const handleOpenInNewTab = useCallback(
    (path: string) => {
      const base = activeTab;
      const newTab = createTab(
        path,
        base?.viewMode ?? "list",
        base?.sortField ?? "name",
        base?.sortDirection ?? "asc",
      );
      setTabs((prev) => [...prev, newTab]);
      setActiveTabId(newTab.id);
      loadTabDirectory(
        newTab.id,
        newTab.path,
        newTab.sortField,
        newTab.sortDirection,
        showHidden,
      );
    },
    [activeTab, loadTabDirectory, showHidden],
  );

  const handleCloseTab = useCallback(
    (tabId: string) => {
      unwatchDirectory(tabId).catch(() => {});
      setTabs((prev) => {
        if (prev.length <= 1) {
          const resetPath = homePathRef.current;
          const replacement = createTab(resetPath);
          setActiveTabId(replacement.id);
          loadTabDirectory(
            replacement.id,
            replacement.path,
            replacement.sortField,
            replacement.sortDirection,
            showHidden,
          );
          return [replacement];
        }
        const idx = prev.findIndex((t) => t.id === tabId);
        const nextTabs = prev.filter((t) => t.id !== tabId);
        if (tabId === activeTabId) {
          const nextActive = nextTabs[Math.min(idx, nextTabs.length - 1)];
          setActiveTabId(nextActive.id);
        }
        return nextTabs;
      });
    },
    [activeTabId, loadTabDirectory, showHidden],
  );

  const handleBack = useCallback(() => {
    if (!activeTab || activeTab.historyIndex <= 0) return;
    const prevIdx = activeTab.historyIndex - 1;
    const prevPath = activeTab.history[prevIdx];
    setTabs((prev) =>
      prev.map((t) =>
        t.id === activeTab.id
          ? {
              ...t,
              historyIndex: prevIdx,
              path: prevPath,
              title: getFolderTitle(prevPath),
              selectedPath: null,
            }
          : t,
      ),
    );
    loadTabDirectory(
      activeTab.id,
      prevPath,
      activeTab.sortField,
      activeTab.sortDirection,
      showHidden,
    );
  }, [activeTab, loadTabDirectory, showHidden]);

  const handleForward = useCallback(() => {
    if (!activeTab || activeTab.historyIndex >= activeTab.history.length - 1) return;
    const nextIdx = activeTab.historyIndex + 1;
    const nextPath = activeTab.history[nextIdx];
    setTabs((prev) =>
      prev.map((t) =>
        t.id === activeTab.id
          ? {
              ...t,
              historyIndex: nextIdx,
              path: nextPath,
              title: getFolderTitle(nextPath),
              selectedPath: null,
            }
          : t,
      ),
    );
    loadTabDirectory(
      activeTab.id,
      nextPath,
      activeTab.sortField,
      activeTab.sortDirection,
      showHidden,
    );
  }, [activeTab, loadTabDirectory, showHidden]);

  const handleUp = useCallback(async () => {
    if (!activeTab) return;
    const parent = await getParentPath(activeTab.path);
    if (parent) {
      navigateTab(activeTab.id, parent, true);
    }
  }, [activeTab, navigateTab]);

  const handleRefresh = useCallback(() => {
    if (!activeTab) return;
    loadTabDirectory(
      activeTab.id,
      activeTab.path,
      activeTab.sortField,
      activeTab.sortDirection,
      showHidden,
    );
    getDrives().then(setDrives).catch(() => {});
  }, [activeTab, loadTabDirectory, showHidden]);

  const handleOpenEntry = useCallback(
    (entry: FileEntry) => {
      if (!activeTab) return;
      if (entry.isDir) {
        navigateTab(activeTab.id, entry.path, true);
      } else {
        openWithDefaultApp(entry.path).catch((err: unknown) => {
          setAddressError(err instanceof Error ? err.message : String(err));
        });
      }
    },
    [activeTab, navigateTab],
  );

  const handleSortChange = useCallback(
    (field: SortField) => {
      if (!activeTab) return;
      const nextDir: SortDirection =
        activeTab.sortField === field && activeTab.sortDirection === "asc"
          ? "desc"
          : "asc";
      setTabs((prev) =>
        prev.map((t) =>
          t.id === activeTab.id
            ? { ...t, sortField: field, sortDirection: nextDir }
            : t,
        ),
      );
      loadTabDirectory(activeTab.id, activeTab.path, field, nextDir, showHidden);
    },
    [activeTab, loadTabDirectory, showHidden],
  );

  const handleToggleHidden = useCallback(() => {
    setShowHidden((prev) => {
      const next = !prev;
      if (activeTab) {
        loadTabDirectory(
          activeTab.id,
          activeTab.path,
          activeTab.sortField,
          activeTab.sortDirection,
          next,
        );
      }
      return next;
    });
  }, [activeTab, loadTabDirectory]);

  const handleAddressSubmit = useCallback(
    async (rawInput: string) => {
      if (!activeTab) return;
      try {
        const resolved = await resolvePath(rawInput);
        setAddressError(null);
        setAddressEditing(false);
        navigateTab(activeTab.id, resolved, true);
      } catch (err: unknown) {
        setAddressError(err instanceof Error ? err.message : String(err));
      }
    },
    [activeTab, navigateTab],
  );

  const isCurrentPinned = useMemo(() => {
    if (!activeTab) return false;
    const key = normalizePathKey(activeTab.path);
    return favorites.some((f) => normalizePathKey(f.path) === key);
  }, [activeTab, favorites]);

  const handleTogglePin = useCallback(() => {
    if (!activeTab) return;
    const key = normalizePathKey(activeTab.path);
    setFavorites((prev) => {
      if (prev.some((f) => normalizePathKey(f.path) === key)) {
        return prev.filter((f) => normalizePathKey(f.path) !== key);
      }
      return [...prev, { name: activeTab.title, path: activeTab.path }];
    });
  }, [activeTab]);

  const handleUnpinFavorite = useCallback((path: string) => {
    const key = normalizePathKey(path);
    setFavorites((prev) => prev.filter((f) => normalizePathKey(f.path) !== key));
  }, []);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!activeTab) return;
      const target = e.target as HTMLElement | null;
      const isInputFocused =
        target?.tagName === "INPUT" || target?.tagName === "TEXTAREA";

      if (e.ctrlKey && e.key.toLowerCase() === "t") {
        e.preventDefault();
        handleOpenInNewTab(activeTab.path);
        return;
      }
      if (e.ctrlKey && e.key.toLowerCase() === "w") {
        e.preventDefault();
        handleCloseTab(activeTab.id);
        return;
      }
      if (e.ctrlKey && e.key.toLowerCase() === "l") {
        e.preventDefault();
        setAddressEditing(true);
        return;
      }
      if (e.altKey && e.key === "ArrowLeft") {
        e.preventDefault();
        handleBack();
        return;
      }
      if (e.altKey && e.key === "ArrowRight") {
        e.preventDefault();
        handleForward();
        return;
      }
      if (e.altKey && e.key === "ArrowUp") {
        e.preventDefault();
        void handleUp();
        return;
      }
      if (e.key === "F5") {
        e.preventDefault();
        handleRefresh();
        return;
      }

      if (isInputFocused) return;

      if (e.key === "Backspace") {
        e.preventDefault();
        void handleUp();
        return;
      }

      if (e.key === "Enter" && activeTab.selectedPath) {
        const entry = activeTab.entries.find(
          (item) => item.path === activeTab.selectedPath,
        );
        if (entry) {
          e.preventDefault();
          handleOpenEntry(entry);
        }
        return;
      }

      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        if (activeTab.entries.length === 0) return;
        e.preventDefault();
        const curIdx = activeTab.entries.findIndex(
          (item) => item.path === activeTab.selectedPath,
        );
        const delta = e.key === "ArrowDown" ? 1 : -1;
        const nextIdx =
          curIdx === -1
            ? 0
            : Math.max(0, Math.min(activeTab.entries.length - 1, curIdx + delta));
        const nextEntry = activeTab.entries[nextIdx];
        setTabs((prev) =>
          prev.map((t) =>
            t.id === activeTab.id ? { ...t, selectedPath: nextEntry.path } : t,
          ),
        );
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    activeTab,
    handleBack,
    handleCloseTab,
    handleForward,
    handleOpenEntry,
    handleOpenInNewTab,
    handleRefresh,
    handleUp,
  ]);

  const selectedEntry = useMemo(() => {
    if (!activeTab?.selectedPath) return null;
    return activeTab.entries.find((e) => e.path === activeTab.selectedPath) ?? null;
  }, [activeTab]);

  if (!activeTab) {
    return (
      <div className="flex h-full items-center justify-center bg-neutral-50 text-sm text-neutral-500 dark:bg-neutral-950 dark:text-neutral-400">
        Loading Blink Explorer...
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col overflow-hidden bg-white text-neutral-900 dark:bg-neutral-950 dark:text-neutral-100">
      <TabBar
        tabs={tabs}
        activeTabId={activeTab.id}
        onSelectTab={setActiveTabId}
        onCloseTab={handleCloseTab}
        onNewTab={() => handleOpenInNewTab(activeTab.path)}
      />

      <Toolbar
        path={activeTab.path}
        canGoBack={activeTab.historyIndex > 0}
        canGoForward={activeTab.historyIndex < activeTab.history.length - 1}
        canGoUp={canGoUp}
        loading={activeTab.loading}
        isPinned={isCurrentPinned}
        showHidden={showHidden}
        viewMode={activeTab.viewMode}
        sortField={activeTab.sortField}
        sortDirection={activeTab.sortDirection}
        addressEditing={addressEditing}
        addressError={addressError}
        onSetAddressEditing={setAddressEditing}
        onBack={handleBack}
        onForward={handleForward}
        onUp={() => void handleUp()}
        onRefresh={handleRefresh}
        onNavigate={(path) => navigateTab(activeTab.id, path, true)}
        onAddressSubmit={(raw) => void handleAddressSubmit(raw)}
        onTogglePin={handleTogglePin}
        onToggleHidden={handleToggleHidden}
        onChangeViewMode={(mode) =>
          setTabs((prev) =>
            prev.map((t) => (t.id === activeTab.id ? { ...t, viewMode: mode } : t)),
          )
        }
        onChangeSort={handleSortChange}
      />

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <Sidebar
          currentPath={activeTab.path}
          quickAccess={quickAccess}
          favorites={favorites}
          drives={drives}
          onNavigate={(path) => navigateTab(activeTab.id, path, true)}
          onOpenInNewTab={handleOpenInNewTab}
          onUnpinFavorite={handleUnpinFavorite}
        />

        <main className="min-w-0 flex-1 overflow-hidden">
          {activeTab.error ? (
            <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center">
              <AlertCircle size={36} className="text-red-500" />
              <p className="text-sm font-medium text-neutral-800 dark:text-neutral-200">
                Unable to open folder
              </p>
              <p className="max-w-md text-xs text-neutral-500 dark:text-neutral-400">
                {activeTab.error}
              </p>
            </div>
          ) : !activeTab.loading && activeTab.entries.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-neutral-400 dark:text-neutral-500">
              <FolderOpen size={40} strokeWidth={1.5} />
              <p className="text-sm font-medium">This folder is empty</p>
            </div>
          ) : activeTab.viewMode === "list" ? (
            <FileListView
              entries={activeTab.entries}
              selectedPath={activeTab.selectedPath}
              sortField={activeTab.sortField}
              sortDirection={activeTab.sortDirection}
              onSortChange={handleSortChange}
              onSelect={(entry) =>
                setTabs((prev) =>
                  prev.map((t) =>
                    t.id === activeTab.id ? { ...t, selectedPath: entry.path } : t,
                  ),
                )
              }
              onOpen={handleOpenEntry}
              onMiddleClickFolder={(entry) => handleOpenInNewTab(entry.path)}
            />
          ) : (
            <FileGridView
              entries={activeTab.entries}
              selectedPath={activeTab.selectedPath}
              onSelect={(entry) =>
                setTabs((prev) =>
                  prev.map((t) =>
                    t.id === activeTab.id ? { ...t, selectedPath: entry.path } : t,
                  ),
                )
              }
              onOpen={handleOpenEntry}
              onMiddleClickFolder={(entry) => handleOpenInNewTab(entry.path)}
            />
          )}
        </main>
      </div>

      <StatusBar
        totalCount={activeTab.entries.length}
        selectedEntry={selectedEntry}
        skippedCount={activeTab.skippedCount}
        loading={activeTab.loading}
      />
    </div>
  );
}
