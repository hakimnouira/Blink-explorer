import { Channel, invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type {
  ConflictResolution,
  DirListingEvent,
  DriveInfo,
  FsChangedPayload,
  ItemProperties,
  QuickAccessItem,
  SortDirection,
  SortField,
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
