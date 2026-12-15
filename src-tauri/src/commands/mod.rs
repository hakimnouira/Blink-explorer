use crate::fs::ops::{
    self, ConflictResolution, ItemProperties, TransferManager, TransferOperation,
};
use crate::fs::{self, DirListingEvent, SortDirection, SortField};
use crate::watcher::WatcherManager;
use crate::windows_shell::{self, DriveInfo, QuickAccessItem};
use std::path::PathBuf;
use tauri::ipc::Channel;
use tauri::{AppHandle, State};

const BATCH_SIZE: usize = 500;

#[tauri::command]
pub fn get_drives() -> Vec<DriveInfo> {
    windows_shell::get_drives()
}

#[tauri::command]
pub fn get_quick_access() -> Vec<QuickAccessItem> {
    windows_shell::get_quick_access()
}

#[tauri::command]
pub async fn list_directory(
    path: String,
    show_hidden: bool,
    sort_field: SortField,
    sort_direction: SortDirection,
    request_id: u64,
    on_event: Channel<DirListingEvent>,
) -> Result<(), String> {
    let target = PathBuf::from(&path);
    let result = tokio::task::spawn_blocking(move || {
        fs::read_directory_entries(&target, show_hidden, sort_field, sort_direction)
    })
    .await
    .map_err(|e| format!("Directory scan task failed: {e}"))?;

    match result {
        Ok((entries, skipped_count)) => {
            let total_count = entries.len();
            for chunk in entries.chunks(BATCH_SIZE) {
                let _ = on_event.send(DirListingEvent::Batch {
                    request_id,
                    entries: chunk.to_vec(),
                });
            }
            let _ = on_event.send(DirListingEvent::Done {
                request_id,
                total_count,
                skipped_count,
            });
        }
        Err(message) => {
            let _ = on_event.send(DirListingEvent::Error {
                request_id,
                message,
            });
        }
    }

    Ok(())
}

#[tauri::command]
pub fn watch_directory(
    app: AppHandle,
    state: State<'_, WatcherManager>,
    tab_id: String,
    path: String,
) -> Result<(), String> {
    state.watch(&app, tab_id, PathBuf::from(path))
}

#[tauri::command]
pub fn unwatch_directory(state: State<'_, WatcherManager>, tab_id: String) {
    state.unwatch(&tab_id);
}

#[tauri::command]
pub fn open_with_default_app(path: String) -> Result<(), String> {
    windows_shell::open_with_default_app(&path)
}

#[tauri::command]
pub fn open_in_windows_explorer(path: String) -> Result<(), String> {
    windows_shell::open_in_windows_explorer(&path)
}

#[tauri::command]
pub fn resolve_path(input: String) -> Result<String, String> {
    fs::resolve_path(&input)
}

#[tauri::command]
pub fn get_parent_path(path: String) -> Option<String> {
    fs::get_parent_path(&path)
}

#[tauri::command]
pub fn create_folder(parent_dir: String, name: String) -> Result<String, String> {
    ops::create_folder(PathBuf::from(parent_dir).as_path(), &name)
}

#[tauri::command]
pub fn rename_item(path: String, new_name: String) -> Result<String, String> {
    ops::rename_item(PathBuf::from(path).as_path(), &new_name)
}

#[tauri::command]
pub async fn trash_items(paths: Vec<String>) -> Result<usize, String> {
    let path_bufs: Vec<PathBuf> = paths.into_iter().map(PathBuf::from).collect();
    tokio::task::spawn_blocking(move || ops::trash_items(&path_bufs))
        .await
        .map_err(|e| format!("Recycle Bin task failed: {e}"))?
}

#[tauri::command]
pub async fn permanent_delete_items(paths: Vec<String>) -> Result<usize, String> {
    let path_bufs: Vec<PathBuf> = paths.into_iter().map(PathBuf::from).collect();
    tokio::task::spawn_blocking(move || ops::permanent_delete_items(&path_bufs))
        .await
        .map_err(|e| format!("Delete task failed: {e}"))?
}

#[tauri::command]
pub async fn get_item_properties(path: String) -> Result<ItemProperties, String> {
    let target = PathBuf::from(path);
    tokio::task::spawn_blocking(move || ops::get_item_properties(&target))
        .await
        .map_err(|e| format!("Properties task failed: {e}"))?
}

#[tauri::command]
pub fn start_transfer(
    app: AppHandle,
    state: State<'_, TransferManager>,
    operation: TransferOperation,
    sources: Vec<String>,
    dest_dir: String,
) -> Result<String, String> {
    let src_bufs: Vec<PathBuf> = sources.into_iter().map(PathBuf::from).collect();
    state.start_transfer(app, operation, src_bufs, PathBuf::from(dest_dir))
}

#[tauri::command]
pub fn resolve_transfer_conflict(
    state: State<'_, TransferManager>,
    job_id: String,
    resolution: ConflictResolution,
    apply_to_all: bool,
) -> Result<(), String> {
    state.resolve_conflict(&job_id, resolution, apply_to_all)
}

#[tauri::command]
pub fn cancel_transfer(state: State<'_, TransferManager>, job_id: String) {
    state.cancel_transfer(&job_id);
}
