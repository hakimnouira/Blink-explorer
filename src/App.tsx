import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, FolderOpen } from "lucide-react";
import { ConfirmDeleteModal } from "./components/ConfirmDeleteModal";
import { ConflictModal } from "./components/ConflictModal";
import { ContextMenu } from "./components/ContextMenu";
import { DetailsPane } from "./components/DetailsPane";
import { FileGridView } from "./components/FileGridView";
import { FileListView } from "./components/FileListView";
import { NamePromptModal } from "./components/NamePromptModal";
import { PropertiesModal } from "./components/PropertiesModal";
import { QuickPreviewModal } from "./components/QuickPreviewModal";
import { SearchModal } from "./components/SearchModal";
import { SettingsModal } from "./components/SettingsModal";
import { Sidebar } from "./components/Sidebar";
import { StatusBar } from "./components/StatusBar";
import { TabBar } from "./components/TabBar";
import { Toolbar } from "./components/Toolbar";
import { TransferQueuePanel } from "./components/TransferQueuePanel";
import { getFolderTitle } from "./lib/format";
import {
  calculateFolderSizes,
  cancelFolderSizes,
  cancelTransfer,
  createEmptyFile,
  createFolder,
  getDrives,
  getItemProperties,
  getParentPath,
  getQuickAccess,
  getSevenZipStatus,
  getStartupPath,
  listDirectory,
  listenFsChanged,
  listenTransferConflict,
  listenTransferProgress,
  openInTerminal,
  openInWindowsExplorer,
  openWithDefaultApp,
  permanentDeleteItems,
  renameItem,
  resolvePath,
  resolveTransferConflict,
  runSevenZip,
  showNativeContextMenu,
  startTransfer,
  trashItems,
  unwatchDirectory,
  watchDirectory,
} from "./lib/tauri";
import type {
  AppSettings,
  ClipboardState,
  ConflictResolution,
  DriveInfo,
  FileEntry,
  ItemProperties,
  PinnedFavorite,
  QuickAccessItem,
  SearchEntry,
  SevenZipAction,
  SevenZipStatus,
  SortDirection,
  SortField,
  TabState,
  TransferConflictPayload,
  TransferProgressPayload,
  ViewMode,
} from "./types/explorer";

const FAVORITES_STORAGE_KEY = "blink_explorer_favorites_v1";
const SETTINGS_STORAGE_KEY = "blink_explorer_settings_v1";

const DEFAULT_SETTINGS: AppSettings = {
  theme: "system",
  skin: "blink",
  defaultView: "list",
  showHidden: false,
  showFolderSizes: false,
};

function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<AppSettings>) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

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
    selectedPaths: [],
    anchorPath: null,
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
  const [settings, setSettings] = useState<AppSettings>(loadSettings);
  const showHidden = settings.showHidden;
  const showFolderSizes = settings.showFolderSizes;
  const [addressEditing, setAddressEditing] = useState(false);
  const [addressError, setAddressError] = useState<string | null>(null);
  const [canGoUp, setCanGoUp] = useState(false);

  // Phase 2 state
  const [clipboard, setClipboard] = useState<ClipboardState | null>(null);
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    entry: FileEntry | null;
  } | null>(null);
  const [nameModal, setNameModal] = useState<
    | { mode: "newFolder"; parentDir: string }
    | { mode: "newFile"; parentDir: string }
    | { mode: "rename"; entry: FileEntry }
    | null
  >(null);
  const [permDeletePaths, setPermDeletePaths] = useState<string[] | null>(null);
  const [propertiesState, setPropertiesState] = useState<{
    open: boolean;
    loading: boolean;
    data: ItemProperties | null;
    error: string | null;
  }>({ open: false, loading: false, data: null, error: null });
  const [transferJobs, setTransferJobs] = useState<TransferProgressPayload[]>([]);
  const [conflictQueue, setConflictQueue] = useState<TransferConflictPayload[]>([]);

  // Phase 3 & 4 & Windows 11 integration state
  const [searchOpen, setSearchOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [sevenZip, setSevenZip] = useState<SevenZipStatus>({
    installed: false,
    guiExe: null,
    fmExe: null,
  });
  const [previewEntry, setPreviewEntry] = useState<FileEntry | null>(null);
  const [folderSizes, setFolderSizes] = useState<Record<string, number>>({});
  const folderSizeReqRef = useRef(0);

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

  useEffect(() => {
    try {
      localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(favorites));
    } catch {
      // Ignore storage quota errors
    }
  }, [favorites]);

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage quota errors
    }
  }, [settings]);

  // Apply Light / Dark / System theme & skin
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.skin = settings.skin;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");

    const applyTheme = () => {
      const isDark =
        settings.theme === "dark" ||
        (settings.theme === "system" && mq.matches);
      root.classList.toggle("dark", isDark);
      root.style.colorScheme =
        settings.theme === "system" ? "light dark" : settings.theme;
    };

    applyTheme();
    if (settings.theme === "system") {
      mq.addEventListener("change", applyTheme);
      return () => mq.removeEventListener("change", applyTheme);
    }
    return undefined;
  }, [settings.theme, settings.skin]);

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

  // Initial startup load
  useEffect(() => {
    let cancelled = false;
    getSevenZipStatus()
      .then((sz) => {
        if (!cancelled) setSevenZip(sz);
      })
      .catch(() => {});
    (async () => {
      const [qa, drv, startupPath] = await Promise.all([
        getQuickAccess(),
        getDrives(),
        getStartupPath().catch(() => null),
      ]);
      if (cancelled) return;
      setQuickAccess(qa);
      setDrives(drv);

      const initialPath =
        startupPath ??
        qa.find((q) => q.id === "desktop")?.path ??
        qa[0]?.path ??
        drv[0]?.path ??
        "C:\\";
      homePathRef.current = initialPath;

      const firstTab = createTab(initialPath, settings.defaultView);
      setTabs([firstTab]);
      setActiveTabId(firstTab.id);
      loadTabDirectory(
        firstTab.id,
        firstTab.path,
        firstTab.sortField,
        firstTab.sortDirection,
        settings.showHidden,
      );
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadTabDirectory]);

  // Background folder size calculation when enabled
  useEffect(() => {
    if (!activeTab || !showFolderSizes || activeTab.loading) {
      if (!showFolderSizes) {
        cancelFolderSizes().catch(() => {});
        setFolderSizes({});
      }
      return;
    }
    const dirPaths = activeTab.entries.filter((e) => e.isDir).map((e) => e.path);
    if (dirPaths.length === 0) return;

    const reqId = ++folderSizeReqRef.current;
    calculateFolderSizes(dirPaths, reqId, (evt) => {
      if (folderSizeReqRef.current !== reqId) return;
      setFolderSizes((prev) => ({ ...prev, [evt.path]: evt.sizeBytes }));
    }).catch(() => {});

    return () => {
      cancelFolderSizes().catch(() => {});
    };
  }, [activeTab?.id, activeTab?.path, activeTab?.loading, activeTab?.entries, showFolderSizes]);
  // Watch active tab directory
  useEffect(() => {
    if (!activeTab) return;
    watchDirectory(activeTab.id, activeTab.path).catch(() => {});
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

  // Listen to background transfer progress & conflicts
  useEffect(() => {
    let unlistenProgress: (() => void) | null = null;
    let unlistenConflict: (() => void) | null = null;

    listenTransferProgress((payload) => {
      setTransferJobs((prev) => {
        const exists = prev.some((j) => j.jobId === payload.jobId);
        if (!exists) return [...prev, payload];
        return prev.map((j) => (j.jobId === payload.jobId ? payload : j));
      });
      if (payload.status === "done") {
        // Refresh active tab in case watcher missed or for instant feedback
        const current = tabsRef.current.find((t) => t.id === activeTabId);
        if (current) {
          loadTabDirectory(
            current.id,
            current.path,
            current.sortField,
            current.sortDirection,
            showHidden,
          );
        }
      }
    }).then((fn) => {
      unlistenProgress = fn;
    });

    listenTransferConflict((payload) => {
      setConflictQueue((prev) => [...prev, payload]);
    }).then((fn) => {
      unlistenConflict = fn;
    });

    return () => {
      unlistenProgress?.();
      unlistenConflict?.();
    };
  }, [activeTabId, loadTabDirectory, showHidden]);

  const navigateTab = useCallback(
    (tabId: string, targetPath: string, pushHistory = true) => {
      setAddressError(null);
      setAddressEditing(false);
      setContextMenu(null);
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
            selectedPaths: [],
            anchorPath: null,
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
        base?.viewMode ?? settings.defaultView,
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
    [activeTab, loadTabDirectory, settings.defaultView, showHidden],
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
              selectedPaths: [],
              anchorPath: null,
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
              selectedPaths: [],
              anchorPath: null,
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

  const handleSelectEntry = useCallback(
    (entry: FileEntry, e: React.MouseEvent) => {
      if (!activeTab) return;
      const isCtrl = e.ctrlKey || e.metaKey;
      const isShift = e.shiftKey;

      setTabs((prev) =>
        prev.map((t) => {
          if (t.id !== activeTab.id) return t;

          if (isShift && t.anchorPath) {
            const anchorIdx = t.entries.findIndex((x) => x.path === t.anchorPath);
            const targetIdx = t.entries.findIndex((x) => x.path === entry.path);
            if (anchorIdx !== -1 && targetIdx !== -1) {
              const [lo, hi] =
                anchorIdx <= targetIdx
                  ? [anchorIdx, targetIdx]
                  : [targetIdx, anchorIdx];
              const rangePaths = t.entries.slice(lo, hi + 1).map((x) => x.path);
              return { ...t, selectedPaths: rangePaths };
            }
          }

          if (isCtrl) {
            const exists = t.selectedPaths.includes(entry.path);
            const nextSelected = exists
              ? t.selectedPaths.filter((p) => p !== entry.path)
              : [...t.selectedPaths, entry.path];
            return {
              ...t,
              selectedPaths: nextSelected,
              anchorPath: entry.path,
            };
          }

          return {
            ...t,
            selectedPaths: [entry.path],
            anchorPath: entry.path,
          };
        }),
      );
    },
    [activeTab],
  );

  const handleClearSelection = useCallback(() => {
    if (!activeTab) return;
    setTabs((prev) =>
      prev.map((t) =>
        t.id === activeTab.id
          ? { ...t, selectedPaths: [], anchorPath: null }
          : t,
      ),
    );
  }, [activeTab]);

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

  const handleUpdateSettings = useCallback(
    (patch: Partial<AppSettings>) => {
      setSettings((prev) => {
        const next = { ...prev, ...patch };
        if (patch.showHidden !== undefined && activeTab) {
          loadTabDirectory(
            activeTab.id,
            activeTab.path,
            activeTab.sortField,
            activeTab.sortDirection,
            next.showHidden,
          );
        }
        return next;
      });
    },
    [activeTab, loadTabDirectory],
  );

  const handleToggleHidden = useCallback(() => {
    handleUpdateSettings({ showHidden: !showHidden });
  }, [handleUpdateSettings, showHidden]);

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

  // File operation handlers
  const handleCopyCut = useCallback(
    (mode: "copy" | "cut", paths?: string[]) => {
      if (!activeTab) return;
      const targetPaths = paths ?? activeTab.selectedPaths;
      if (targetPaths.length === 0) return;
      setClipboard({ mode, paths: targetPaths });
    },
    [activeTab],
  );

  const handlePasteInto = useCallback(
    async (destDir: string) => {
      if (!clipboard || clipboard.paths.length === 0) return;
      setAddressError(null);
      try {
        const op = clipboard.mode === "cut" ? "move" : "copy";
        await startTransfer(op, clipboard.paths, destDir);
        if (clipboard.mode === "cut") {
          setClipboard(null);
        }
      } catch (err: unknown) {
        setAddressError(err instanceof Error ? err.message : String(err));
      }
    },
    [clipboard],
  );

  const handleDropOnDestination = useCallback(
    async (sourcePaths: string[], destDir: string, copyMode: boolean) => {
      setAddressError(null);
      try {
        await startTransfer(copyMode ? "copy" : "move", sourcePaths, destDir);
      } catch (err: unknown) {
        setAddressError(err instanceof Error ? err.message : String(err));
      }
    },
    [],
  );

  const handleTrashPaths = useCallback(
    async (paths: string[]) => {
      if (paths.length === 0) return;
      setAddressError(null);
      try {
        await trashItems(paths);
        handleRefresh();
      } catch (err: unknown) {
        setAddressError(err instanceof Error ? err.message : String(err));
      }
    },
    [handleRefresh],
  );

  const handleOpenProperties = useCallback(async (path: string) => {
    setPropertiesState({ open: true, loading: true, data: null, error: null });
    try {
      const data = await getItemProperties(path);
      setPropertiesState({ open: true, loading: false, data, error: null });
    } catch (err: unknown) {
      setPropertiesState({
        open: true,
        loading: false,
        data: null,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }, []);

  const handleContextMenu = useCallback(
    (entry: FileEntry | null, e: React.MouseEvent) => {
      if (!activeTab) return;
      if (entry && !activeTab.selectedPaths.includes(entry.path)) {
        setTabs((prev) =>
          prev.map((t) =>
            t.id === activeTab.id
              ? { ...t, selectedPaths: [entry.path], anchorPath: entry.path }
              : t,
          ),
        );
      }
      setContextMenu({ x: e.clientX, y: e.clientY, entry });
    },
    [activeTab],
  );

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!activeTab) return;
      const target = e.target as HTMLElement | null;
      const isInputFocused =
        target?.tagName === "INPUT" || target?.tagName === "TEXTAREA";

      if (e.ctrlKey && e.key === ",") {
        e.preventDefault();
        setSettingsOpen((prev) => !prev);
        return;
      }
      if (e.ctrlKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
        return;
      }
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

      if (
        isInputFocused ||
        searchOpen ||
        settingsOpen ||
        nameModal !== null ||
        permDeletePaths !== null ||
        propertiesState.open ||
        conflictQueue.length > 0
      ) {
        return;
      }

      if (e.key === "Escape" && previewEntry) {
        e.preventDefault();
        setPreviewEntry(null);
        return;
      }

      if (e.code === "Space") {
        if (previewEntry) {
          e.preventDefault();
          setPreviewEntry(null);
          return;
        }
        if (activeTab.selectedPaths.length === 1) {
          const entry = activeTab.entries.find(
            (x) => x.path === activeTab.selectedPaths[0],
          );
          if (entry) {
            e.preventDefault();
            setPreviewEntry(entry);
            return;
          }
        }
      }

      if (e.shiftKey && e.key === "F10") {
        e.preventDefault();
        const targets =
          activeTab.selectedPaths.length > 0
            ? activeTab.selectedPaths
            : [activeTab.path];
        showNativeContextMenu(targets).catch((err: unknown) => {
          setAddressError(err instanceof Error ? err.message : String(err));
        });
        return;
      }

      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "n") {
        e.preventDefault();
        setNameModal({ mode: "newFolder", parentDir: activeTab.path });
        return;
      }

      if (e.ctrlKey && e.key.toLowerCase() === "a") {
        e.preventDefault();
        setTabs((prev) =>
          prev.map((t) =>
            t.id === activeTab.id
              ? {
                  ...t,
                  selectedPaths: t.entries.map((x) => x.path),
                  anchorPath: t.entries[0]?.path ?? null,
                }
              : t,
          ),
        );
        return;
      }

      if (e.ctrlKey && e.key.toLowerCase() === "c") {
        e.preventDefault();
        handleCopyCut("copy");
        return;
      }

      if (e.ctrlKey && e.key.toLowerCase() === "x") {
        e.preventDefault();
        handleCopyCut("cut");
        return;
      }

      if (e.ctrlKey && e.key.toLowerCase() === "v") {
        e.preventDefault();
        void handlePasteInto(activeTab.path);
        return;
      }

      if (e.key === "F2" && activeTab.selectedPaths.length === 1) {
        const entry = activeTab.entries.find(
          (x) => x.path === activeTab.selectedPaths[0],
        );
        if (entry) {
          e.preventDefault();
          setNameModal({ mode: "rename", entry });
        }
        return;
      }

      if (e.key === "Delete" && activeTab.selectedPaths.length > 0) {
        e.preventDefault();
        if (e.shiftKey) {
          setPermDeletePaths(activeTab.selectedPaths);
        } else {
          void handleTrashPaths(activeTab.selectedPaths);
        }
        return;
      }

      if (e.altKey && e.key === "Enter" && activeTab.selectedPaths.length === 1) {
        e.preventDefault();
        void handleOpenProperties(activeTab.selectedPaths[0]);
        return;
      }

      if (e.key === "Backspace") {
        e.preventDefault();
        void handleUp();
        return;
      }

      if (e.key === "Enter" && activeTab.selectedPaths.length === 1) {
        const entry = activeTab.entries.find(
          (item) => item.path === activeTab.selectedPaths[0],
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
        const lastSelected =
          activeTab.selectedPaths[activeTab.selectedPaths.length - 1] ?? null;
        const curIdx = activeTab.entries.findIndex(
          (item) => item.path === lastSelected,
        );
        const delta = e.key === "ArrowDown" ? 1 : -1;
        const nextIdx =
          curIdx === -1
            ? 0
            : Math.max(0, Math.min(activeTab.entries.length - 1, curIdx + delta));
        const nextEntry = activeTab.entries[nextIdx];
        if (previewEntry) {
          setPreviewEntry(nextEntry);
        }
        setTabs((prev) =>
          prev.map((t) =>
            t.id === activeTab.id
              ? {
                  ...t,
                  selectedPaths: [nextEntry.path],
                  anchorPath: nextEntry.path,
                }
              : t,
          ),
        );
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    activeTab,
    conflictQueue.length,
    handleBack,
    handleCloseTab,
    handleCopyCut,
    handleForward,
    handleOpenEntry,
    handleOpenInNewTab,
    handleOpenProperties,
    handlePasteInto,
    handleRefresh,
    handleTrashPaths,
    handleUp,
    nameModal,
    permDeletePaths,
    previewEntry,
    propertiesState.open,
    searchOpen,
    settingsOpen,
  ]);

  const selectedEntries = useMemo(() => {
    if (!activeTab || activeTab.selectedPaths.length === 0) return [];
    const selectedSet = new Set(activeTab.selectedPaths);
    return activeTab.entries.filter((e) => selectedSet.has(e.path));
  }, [activeTab]);

  const cutPathsSet = useMemo(() => {
    if (!clipboard || clipboard.mode !== "cut") return new Set<string>();
    return new Set(clipboard.paths);
  }, [clipboard]);

  if (!activeTab) {
    return (
      <div className="flex h-full items-center justify-center bg-neutral-50 text-sm text-neutral-500 dark:bg-neutral-950 dark:text-neutral-400">
        Loading Blink Explorer...
      </div>
    );
  }

  const activeConflict = conflictQueue[0] ?? null;
  const firstPermDeleteName =
    permDeletePaths && permDeletePaths.length > 0
      ? activeTab.entries.find((e) => e.path === permDeletePaths[0])?.name ??
        permDeletePaths[0]
      : "";

  return (
    <div className="flex h-full flex-col overflow-hidden bg-white text-neutral-900 dark:bg-neutral-950 dark:text-neutral-100">
      <TabBar
        tabs={tabs}
        activeTabId={activeTab.id}
        skin={settings.skin}
        onSelectTab={setActiveTabId}
        onCloseTab={handleCloseTab}
        onNewTab={() => handleOpenInNewTab(activeTab.path)}
      />

      <Toolbar
        path={activeTab.path}
        skin={settings.skin}
        canGoBack={activeTab.historyIndex > 0}
        canGoForward={activeTab.historyIndex < activeTab.history.length - 1}
        canGoUp={canGoUp}
        loading={activeTab.loading}
        isPinned={isCurrentPinned}
        showHidden={showHidden}
        showFolderSizes={showFolderSizes}
        detailsOpen={detailsOpen}
        hasClipboard={Boolean(clipboard && clipboard.paths.length > 0)}
        selectedCount={activeTab.selectedPaths.length}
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
        onNewFolder={() =>
          setNameModal({ mode: "newFolder", parentDir: activeTab.path })
        }
        onNewTextFile={() =>
          setNameModal({ mode: "newFile", parentDir: activeTab.path })
        }
        onCut={() => handleCopyCut("cut")}
        onCopy={() => handleCopyCut("copy")}
        onPaste={() => void handlePasteInto(activeTab.path)}
        onRename={() => {
          if (activeTab.selectedPaths.length === 1) {
            const entry = activeTab.entries.find(
              (x) => x.path === activeTab.selectedPaths[0],
            );
            if (entry) setNameModal({ mode: "rename", entry });
          }
        }}
        onCopyPath={() => {
          const text =
            activeTab.selectedPaths.length > 0
              ? activeTab.selectedPaths.join("\n")
              : activeTab.path;
          void navigator.clipboard.writeText(text);
        }}
        onDelete={() => void handleTrashPaths(activeTab.selectedPaths)}
        onSelectAll={() =>
          setTabs((prev) =>
            prev.map((t) =>
              t.id === activeTab.id
                ? {
                    ...t,
                    selectedPaths: t.entries.map((x) => x.path),
                    anchorPath: t.entries[0]?.path ?? null,
                  }
                : t,
            ),
          )
        }
        onOpenSearch={() => setSearchOpen(true)}
        onOpenTerminal={() => {
          openInTerminal(activeTab.path).catch((err: unknown) => {
            setAddressError(err instanceof Error ? err.message : String(err));
          });
        }}
        onOpenInExplorer={() => {
          openInWindowsExplorer(activeTab.path).catch((err: unknown) => {
            setAddressError(err instanceof Error ? err.message : String(err));
          });
        }}
        onOpenSettings={() => setSettingsOpen(true)}
        onToggleDetails={() => setDetailsOpen((prev) => !prev)}
        onToggleFolderSizes={() =>
          handleUpdateSettings({ showFolderSizes: !showFolderSizes })
        }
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
          skin={settings.skin}
          quickAccess={quickAccess}
          favorites={favorites}
          drives={drives}
          onNavigate={(path) => navigateTab(activeTab.id, path, true)}
          onOpenInNewTab={handleOpenInNewTab}
          onUnpinFavorite={handleUnpinFavorite}
          onDropOnDestination={(sources, destDir, copyMode) =>
            void handleDropOnDestination(sources, destDir, copyMode)
          }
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
            <div
              onContextMenu={(e) => {
                e.preventDefault();
                handleContextMenu(null, e);
              }}
              className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-neutral-400 dark:text-neutral-500"
            >
              <FolderOpen size={40} strokeWidth={1.5} />
              <p className="text-sm font-medium">This folder is empty</p>
            </div>
          ) : activeTab.viewMode === "list" ? (
            <FileListView
              entries={activeTab.entries}
              skin={settings.skin}
              selectedPaths={activeTab.selectedPaths}
              cutPaths={cutPathsSet}
              folderSizes={folderSizes}
              showFolderSizes={showFolderSizes}
              sortField={activeTab.sortField}
              sortDirection={activeTab.sortDirection}
              onSortChange={handleSortChange}
              onSelect={handleSelectEntry}
              onClearSelection={handleClearSelection}
              onOpen={handleOpenEntry}
              onMiddleClickFolder={(entry) => handleOpenInNewTab(entry.path)}
              onContextMenu={handleContextMenu}
              onDropOnFolder={(sources, destDir, copyMode) =>
                void handleDropOnDestination(sources, destDir, copyMode)
              }
            />
          ) : (
            <FileGridView
              entries={activeTab.entries}
              skin={settings.skin}
              selectedPaths={activeTab.selectedPaths}
              cutPaths={cutPathsSet}
              onSelect={handleSelectEntry}
              onClearSelection={handleClearSelection}
              onOpen={handleOpenEntry}
              onMiddleClickFolder={(entry) => handleOpenInNewTab(entry.path)}
              onContextMenu={handleContextMenu}
              onDropOnFolder={(sources, destDir, copyMode) =>
                void handleDropOnDestination(sources, destDir, copyMode)
              }
            />
          )}
        </main>

        {detailsOpen && (
          <DetailsPane
            skin={settings.skin}
            currentPath={activeTab.path}
            folderTitle={activeTab.title}
            totalItems={activeTab.entries.length}
            selectedEntries={selectedEntries}
            onOpen={handleOpenEntry}
            onProperties={(p) => void handleOpenProperties(p)}
            onOpenInExplorer={(p) => {
              openInWindowsExplorer(p).catch((err: unknown) => {
                setAddressError(err instanceof Error ? err.message : String(err));
              });
            }}
            onClose={() => setDetailsOpen(false)}
          />
        )}
      </div>

      <StatusBar
        totalCount={activeTab.entries.length}
        selectedEntries={selectedEntries}
        skippedCount={activeTab.skippedCount}
        loading={activeTab.loading}
        skin={settings.skin}
        viewMode={activeTab.viewMode}
        onChangeViewMode={(mode) =>
          setTabs((prev) =>
            prev.map((t) => (t.id === activeTab.id ? { ...t, viewMode: mode } : t)),
          )
        }
      />

      {contextMenu && (
        <ContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          targetEntry={contextMenu.entry}
          selectedCount={activeTab.selectedPaths.length}
          hasClipboard={Boolean(clipboard && clipboard.paths.length > 0)}
          sevenZipInstalled={sevenZip.installed}
          onClose={() => setContextMenu(null)}
          onOpen={() => {
            if (contextMenu.entry) handleOpenEntry(contextMenu.entry);
          }}
          onOpenInNewTab={() => {
            if (contextMenu.entry?.isDir) handleOpenInNewTab(contextMenu.entry.path);
          }}
          onCopy={() => handleCopyCut("copy")}
          onCut={() => handleCopyCut("cut")}
          onPaste={() => {
            const dest = contextMenu.entry?.isDir
              ? contextMenu.entry.path
              : activeTab.path;
            void handlePasteInto(dest);
          }}
          onRename={() => {
            if (contextMenu.entry) {
              setNameModal({ mode: "rename", entry: contextMenu.entry });
            }
          }}
          onDelete={() => void handleTrashPaths(activeTab.selectedPaths)}
          onNewFolder={() =>
            setNameModal({ mode: "newFolder", parentDir: activeTab.path })
          }
          onNewTextFile={() =>
            setNameModal({ mode: "newFile", parentDir: activeTab.path })
          }
          onCopyPath={() => {
            const text =
              activeTab.selectedPaths.length > 0
                ? activeTab.selectedPaths.join("\n")
                : activeTab.path;
            void navigator.clipboard.writeText(text);
          }}
          onOpenInTerminal={() => {
            const dir = contextMenu.entry?.isDir
              ? contextMenu.entry.path
              : activeTab.path;
            openInTerminal(dir).catch((err: unknown) => {
              setAddressError(err instanceof Error ? err.message : String(err));
            });
          }}
          onOpenInExplorer={() => {
            const target = contextMenu.entry?.path ?? activeTab.path;
            openInWindowsExplorer(target).catch((err: unknown) => {
              setAddressError(err instanceof Error ? err.message : String(err));
            });
          }}
          onProperties={() => {
            const target = contextMenu.entry?.path ?? activeTab.path;
            void handleOpenProperties(target);
          }}
          onRefresh={handleRefresh}
          onSevenZip={(action: SevenZipAction) => {
            const targets =
              activeTab.selectedPaths.length > 0
                ? activeTab.selectedPaths
                : contextMenu.entry
                  ? [contextMenu.entry.path]
                  : [];
            runSevenZip(action, targets).catch((err: unknown) => {
              setAddressError(err instanceof Error ? err.message : String(err));
            });
          }}
          onShowMoreOptions={() => {
            const targets =
              activeTab.selectedPaths.length > 0
                ? activeTab.selectedPaths
                : contextMenu.entry
                  ? [contextMenu.entry.path]
                  : [activeTab.path];
            showNativeContextMenu(targets).catch((err: unknown) => {
              setAddressError(err instanceof Error ? err.message : String(err));
            });
          }}
        />
      )}

      {nameModal && (
        <NamePromptModal
          title={
            nameModal.mode === "newFolder"
              ? "New Folder"
              : nameModal.mode === "newFile"
                ? "New Text Document"
                : "Rename"
          }
          initialValue={
            nameModal.mode === "newFolder"
              ? "New Folder"
              : nameModal.mode === "newFile"
                ? "New Text Document.txt"
                : nameModal.entry.name
          }
          submitLabel={nameModal.mode === "rename" ? "Rename" : "Create"}
          selectStemOnly={nameModal.mode !== "newFolder"}
          onClose={() => setNameModal(null)}
          onSubmit={async (value) => {
            if (nameModal.mode === "newFolder") {
              await createFolder(nameModal.parentDir, value);
            } else if (nameModal.mode === "newFile") {
              await createEmptyFile(nameModal.parentDir, value);
            } else {
              await renameItem(nameModal.entry.path, value);
            }
            handleRefresh();
          }}
        />
      )}

      {permDeletePaths && (
        <ConfirmDeleteModal
          count={permDeletePaths.length}
          firstName={firstPermDeleteName}
          onCancel={() => setPermDeletePaths(null)}
          onConfirm={() => {
            const paths = permDeletePaths;
            setPermDeletePaths(null);
            permanentDeleteItems(paths)
              .then(() => handleRefresh())
              .catch((err: unknown) => {
                setAddressError(err instanceof Error ? err.message : String(err));
              });
          }}
        />
      )}

      {propertiesState.open && (
        <PropertiesModal
          properties={propertiesState.data}
          loading={propertiesState.loading}
          error={propertiesState.error}
          onClose={() =>
            setPropertiesState({
              open: false,
              loading: false,
              data: null,
              error: null,
            })
          }
        />
      )}

      {activeConflict && (
        <ConflictModal
          conflict={activeConflict}
          onResolve={(resolution: ConflictResolution, applyToAll: boolean) => {
            setConflictQueue((prev) => prev.slice(1));
            resolveTransferConflict(
              activeConflict.jobId,
              resolution,
              applyToAll,
            ).catch((err: unknown) => {
              setAddressError(err instanceof Error ? err.message : String(err));
            });
          }}
        />
      )}

      <TransferQueuePanel
        jobs={transferJobs}
        onCancel={(jobId) => {
          cancelTransfer(jobId).catch(() => {});
        }}
        onDismiss={(jobId) => {
          setTransferJobs((prev) => prev.filter((j) => j.jobId !== jobId));
        }}
      />

      {searchOpen && (
        <SearchModal
          currentFolder={activeTab.path}
          currentDriveRoot={
            /^[A-Za-z]:/.test(activeTab.path)
              ? `${activeTab.path.slice(0, 2)}\\`
              : activeTab.path
          }
          onClose={() => setSearchOpen(false)}
          onSelectResult={(entry: SearchEntry) => {
            if (entry.isDir) {
              navigateTab(activeTab.id, entry.path, true);
            } else {
              navigateTab(activeTab.id, entry.parentPath, true);
              openWithDefaultApp(entry.path).catch(() => {});
            }
          }}
        />
      )}

      {previewEntry && (
        <QuickPreviewModal
          entry={previewEntry}
          onOpenExternal={(p) => {
            openWithDefaultApp(p).catch((err: unknown) => {
              setAddressError(err instanceof Error ? err.message : String(err));
            });
          }}
          onClose={() => setPreviewEntry(null)}
        />
      )}

      {settingsOpen && (
        <SettingsModal
          settings={settings}
          onUpdateSettings={handleUpdateSettings}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </div>
  );
}
