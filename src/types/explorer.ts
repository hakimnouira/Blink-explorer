export interface FileEntry {
  name: string;
  path: string;
  isDir: boolean;
  size: number;
  modifiedMs: number | null;
  extension: string | null;
  fileType: string;
  isHidden: boolean;
  isSystem: boolean;
  isSymlink: boolean;
}

export interface DriveInfo {
  letter: string;
  path: string;
  label: string;
  fileSystem: string;
  driveType: string;
  totalBytes: number;
  freeBytes: number;
  usedBytes: number;
}

export interface QuickAccessItem {
  id: string;
  name: string;
  path: string;
  icon: string;
}

export type SortField = "name" | "modified" | "type" | "size";
export type SortDirection = "asc" | "desc";
export type ViewMode = "list" | "grid";

export type DirListingEvent =
  | {
      event: "batch";
      data: {
        requestId: number;
        entries: FileEntry[];
      };
    }
  | {
      event: "done";
      data: {
        requestId: number;
        totalCount: number;
        skippedCount: number;
      };
    }
  | {
      event: "error";
      data: {
        requestId: number;
        message: string;
      };
    };

export interface FsChangedPayload {
  path: string;
}

export interface PinnedFavorite {
  name: string;
  path: string;
}

export interface ItemProperties {
  name: string;
  path: string;
  parentPath: string | null;
  isDir: boolean;
  size: number;
  itemCount: number | null;
  folderCount: number | null;
  createdMs: number | null;
  modifiedMs: number | null;
  accessedMs: number | null;
  fileType: string;
  isHidden: boolean;
  isSystem: boolean;
  isReadonly: boolean;
  isSymlink: boolean;
}

export type TransferOperation = "copy" | "move";
export type ConflictResolution = "replace" | "skip" | "keepBoth" | "cancel";

export interface TransferConflictPayload {
  jobId: string;
  sourcePath: string;
  destPath: string;
  itemName: string;
  isDir: boolean;
}

export interface TransferProgressPayload {
  jobId: string;
  operation: TransferOperation;
  currentItem: string;
  itemsDone: number;
  itemsTotal: number;
  bytesDone: number;
  bytesTotal: number;
  status: "running" | "waiting_conflict" | "done" | "cancelled" | "error";
  error: string | null;
}

export interface ClipboardState {
  mode: "copy" | "cut";
  paths: string[];
}

export interface SearchEntry {
  name: string;
  path: string;
  parentPath: string;
  isDir: boolean;
  size: number;
  modifiedMs: number | null;
  extension: string | null;
  fileType: string;
}

export interface SearchResultItem {
  entry: SearchEntry;
  score: number;
}

export type SearchEvent =
  | {
      event: "results";
      data: {
        requestId: number;
        items: SearchResultItem[];
        indexedCount: number;
      };
    }
  | {
      event: "done";
      data: {
        requestId: number;
        totalIndexed: number;
        elapsedMs: number;
      };
    };

export interface FolderSizeEvent {
  requestId: number;
  path: string;
  sizeBytes: number;
  itemCount: number;
}

export interface TextPreview {
  content: string;
  totalBytes: number;
  truncated: boolean;
  isBinary: boolean;
}

export type ThemeMode = "system" | "light" | "dark";
export type SkinId = "blink" | "win11";

export interface AppSettings {
  theme: ThemeMode;
  skin: SkinId;
  defaultView: ViewMode;
  showHidden: boolean;
  showFolderSizes: boolean;
}

export interface DefaultFileManagerStatus {
  isDefault: boolean;
  executablePath: string;
  registeredCommand: string | null;
}

export interface SevenZipStatus {
  installed: boolean;
  guiExe: string | null;
  fmExe: string | null;
}

export type SevenZipAction =
  | "open_archive"
  | "extract_here"
  | "extract_to_folder"
  | "extract_dialog"
  | "add_to_zip"
  | "add_to_7z"
  | "add_dialog";

export interface TabState {
  id: string;
  path: string;
  title: string;
  history: string[];
  historyIndex: number;
  sortField: SortField;
  sortDirection: SortDirection;
  viewMode: ViewMode;
  entries: FileEntry[];
  selectedPaths: string[];
  anchorPath: string | null;
  loading: boolean;
  error: string | null;
  skippedCount: number;
}
