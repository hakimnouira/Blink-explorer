import { Channel, convertFileSrc, invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type {
  ConflictResolution,
  DefaultFileManagerStatus,
  DirListingEvent,
  DriveInfo,
  FolderSizeEvent,
  FsChangedPayload,
  ItemProperties,
  QuickAccessItem,
  SearchEvent,
  SevenZipAction,
  SevenZipStatus,
  SortDirection,
  SortField,
  TextPreview,
  TransferConflictPayload,
  TransferOperation,
  TransferProgressPayload,
} from "../types/explorer";

export async function getDrives(): Promise<DriveInfo[]> {
  return invoke<DriveInfo[]>("get_drives");
}

export async function getQuickAccess(): Promise<QuickAccessItem[]> {
  return invoke<QuickAccessItem[]>("get_quick_access");
}

export async function listDirectory(
  path: string,
  showHidden: boolean,
  sortField: SortField,
  sortDirection: SortDirection,
  requestId: number,
  onEvent: (event: DirListingEvent) => void,
): Promise<void> {
  const channel = new Channel<DirListingEvent>();
  channel.onmessage = onEvent;
  await invoke("list_directory", {
    path,
    showHidden,
    sortField,
    sortDirection,
    requestId,
    onEvent: channel,
  });
}

export async function watchDirectory(tabId: string, path: string): Promise<void> {
  await invoke("watch_directory", { tabId, path });
}

export async function unwatchDirectory(tabId: string): Promise<void> {
  await invoke("unwatch_directory", { tabId });
}

export async function openWithDefaultApp(path: string): Promise<void> {
  await invoke("open_with_default_app", { path });
}

export async function openInWindowsExplorer(path: string): Promise<void> {
  await invoke("open_in_windows_explorer", { path });
}

export async function resolvePath(input: string): Promise<string> {
  return invoke<string>("resolve_path", { input });
}

export async function getParentPath(path: string): Promise<string | null> {
  return invoke<string | null>("get_parent_path", { path });
}

export async function createFolder(parentDir: string, name: string): Promise<string> {
  return invoke<string>("create_folder", { parentDir, name });
}

export async function createEmptyFile(parentDir: string, name: string): Promise<string> {
  return invoke<string>("create_empty_file", { parentDir, name });
}

export async function renameItem(path: string, newName: string): Promise<string> {
  return invoke<string>("rename_item", { path, newName });
}

export async function trashItems(paths: string[]): Promise<number> {
  return invoke<number>("trash_items", { paths });
}

export async function permanentDeleteItems(paths: string[]): Promise<number> {
  return invoke<number>("permanent_delete_items", { paths });
}

export async function getItemProperties(path: string): Promise<ItemProperties> {
  return invoke<ItemProperties>("get_item_properties", { path });
}

export async function startTransfer(
  operation: TransferOperation,
  sources: string[],
  destDir: string,
): Promise<string> {
  return invoke<string>("start_transfer", { operation, sources, destDir });
}

export async function resolveTransferConflict(
  jobId: string,
  resolution: ConflictResolution,
  applyToAll: boolean,
): Promise<void> {
  await invoke("resolve_transfer_conflict", { jobId, resolution, applyToAll });
}

export async function cancelTransfer(jobId: string): Promise<void> {
  await invoke("cancel_transfer", { jobId });
}

export async function listenFsChanged(
  handler: (payload: FsChangedPayload) => void,
): Promise<UnlistenFn> {
  return listen<FsChangedPayload>("fs-changed", (event) => {
    handler(event.payload);
  });
}

export async function listenTransferProgress(
  handler: (payload: TransferProgressPayload) => void,
): Promise<UnlistenFn> {
  return listen<TransferProgressPayload>("transfer-progress", (event) => {
    handler(event.payload);
  });
}

export async function listenTransferConflict(
  handler: (payload: TransferConflictPayload) => void,
): Promise<UnlistenFn> {
  return listen<TransferConflictPayload>("transfer-conflict", (event) => {
    handler(event.payload);
  });
}

export async function searchFiles(
  root: string,
  query: string,
  limit: number,
  requestId: number,
  onEvent: (event: SearchEvent) => void,
): Promise<void> {
  const channel = new Channel<SearchEvent>();
  channel.onmessage = onEvent;
  await invoke("search_files", {
    root,
    query,
    limit,
    requestId,
    onEvent: channel,
  });
}

export async function calculateFolderSizes(
  paths: string[],
  requestId: number,
  onEvent: (event: FolderSizeEvent) => void,
): Promise<void> {
  const channel = new Channel<FolderSizeEvent>();
  channel.onmessage = onEvent;
  await invoke("calculate_folder_sizes", {
    paths,
    requestId,
    onEvent: channel,
  });
}

export async function cancelFolderSizes(): Promise<void> {
  await invoke("cancel_folder_sizes");
}

export async function readTextPreview(
  path: string,
  maxBytes?: number,
): Promise<TextPreview> {
  return invoke<TextPreview>("read_text_preview", { path, maxBytes });
}

export function getThumbnailUrl(path: string): string {
  return convertFileSrc(path, "blinkthumb");
}

export function getMediaUrl(path: string): string {
  return convertFileSrc(path, "blinkmedia");
}

export async function getStartupPath(): Promise<string | null> {
  return invoke<string | null>("get_startup_path");
}

export async function getDefaultFileManagerStatus(): Promise<DefaultFileManagerStatus> {
  return invoke<DefaultFileManagerStatus>("get_default_file_manager_status");
}

export async function setAsDefaultFileManager(): Promise<DefaultFileManagerStatus> {
  return invoke<DefaultFileManagerStatus>("set_as_default_file_manager");
}

export async function restoreWindowsExplorer(): Promise<DefaultFileManagerStatus> {
  return invoke<DefaultFileManagerStatus>("restore_windows_explorer");
}

export async function getSevenZipStatus(): Promise<SevenZipStatus> {
  return invoke<SevenZipStatus>("get_seven_zip_status");
}

export async function runSevenZip(
  action: SevenZipAction,
  paths: string[],
): Promise<void> {
  await invoke("run_seven_zip", { action, paths });
}

export async function openInTerminal(dirPath: string): Promise<void> {
  await invoke("open_in_terminal", { dirPath });
}

export async function showNativeContextMenu(paths: string[]): Promise<void> {
  await invoke("show_native_context_menu", { paths });
}
