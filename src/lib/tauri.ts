import { Channel, invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type {
  DirListingEvent,
  DriveInfo,
  FsChangedPayload,
  QuickAccessItem,
  SortDirection,
  SortField,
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

export async function resolvePath(input: string): Promise<string> {
  return invoke<string>("resolve_path", { input });
}

export async function getParentPath(path: string): Promise<string | null> {
  return invoke<string | null>("get_parent_path", { path });
}

export async function listenFsChanged(
  handler: (payload: FsChangedPayload) => void,
): Promise<UnlistenFn> {
  return listen<FsChangedPayload>("fs-changed", (event) => {
    handler(event.payload);
  });
}
