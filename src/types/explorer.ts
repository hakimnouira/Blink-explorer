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
  selectedPath: string | null;
  loading: boolean;
  error: string | null;
  skippedCount: number;
}
