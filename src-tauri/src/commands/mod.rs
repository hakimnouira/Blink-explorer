use crate::fs::folder_size::{self, FolderSizeEvent, FolderSizeManager};
use crate::fs::ops::{
    self, ConflictResolution, ItemProperties, TextPreview, TransferManager, TransferOperation,
};
use crate::fs::{self, DirListingEvent, SortDirection, SortField};
use crate::search::{self, SearchEvent, SearchIndexState};
use crate::watcher::WatcherManager;
use crate::windows_shell::{
    self, DefaultFileManagerStatus, DriveInfo, QuickAccessItem, SevenZipStatus,
};
use rayon::prelude::*;
use std::path::PathBuf;
use std::sync::atomic::Ordering;
use std::time::Instant;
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
pub fn create_empty_file(parent_dir: String, name: String) -> Result<String, String> {
    ops::create_empty_file(PathBuf::from(parent_dir).as_path(), &name)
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

#[tauri::command]
pub async fn search_files(
    root: String,
    query: String,
    limit: Option<usize>,
    request_id: u64,
    state: State<'_, SearchIndexState>,
    on_event: Channel<SearchEvent>,
) -> Result<(), String> {
    let target_root = PathBuf::from(&root);
    let max_results = limit.unwrap_or(100);
    let entries = tokio::task::spawn_blocking({
        let state_ref = state.inner();
        let entries = state_ref.get_or_index(&target_root);
        move || entries
    })
    .await
    .map_err(|e| format!("Search index task failed: {e}"))?;

    let indexed_count = entries.len();
    let start = Instant::now();
    let results = tokio::task::spawn_blocking(move || search::fuzzy_rank(&entries, &query, max_results))
        .await
        .map_err(|e| format!("Search ranking task failed: {e}"))?;
    let elapsed_ms = u64::try_from(start.elapsed().as_millis()).unwrap_or(0);

    let _ = on_event.send(SearchEvent::Results {
        request_id,
        items: results,
        indexed_count,
    });
    let _ = on_event.send(SearchEvent::Done {
        request_id,
        total_indexed: indexed_count,
        elapsed_ms,
    });

    Ok(())
}

#[tauri::command]
pub async fn calculate_folder_sizes(
    paths: Vec<String>,
    request_id: u64,
    state: State<'_, FolderSizeManager>,
    on_event: Channel<FolderSizeEvent>,
) -> Result<(), String> {
    state.active_request_id.store(request_id, Ordering::Relaxed);
    let active_id = std::sync::Arc::clone(&state.active_request_id);
    let cache = std::sync::Arc::clone(&state.cache);

    tokio::task::spawn_blocking(move || {
        paths.par_iter().for_each(|path_str| {
            if active_id.load(Ordering::Relaxed) != request_id {
                return;
            }
            if let Ok(guard) = cache.lock() {
                if let Some(&(size_bytes, item_count)) = guard.get(path_str) {
                    let _ = on_event.send(FolderSizeEvent {
                        request_id,
                        path: path_str.clone(),
                        size_bytes,
                        item_count,
                    });
                    return;
                }
            }

            if let Some((size_bytes, item_count)) =
                folder_size::calculate_dir_size(PathBuf::from(path_str).as_path(), &active_id, request_id)
            {
                if let Ok(mut guard) = cache.lock() {
                    guard.insert(path_str.clone(), (size_bytes, item_count));
                }
                let _ = on_event.send(FolderSizeEvent {
                    request_id,
                    path: path_str.clone(),
                    size_bytes,
                    item_count,
                });
            }
        });
    })
    .await
    .map_err(|e| format!("Folder size calculation failed: {e}"))?;

    Ok(())
}

#[tauri::command]
pub fn cancel_folder_sizes(state: State<'_, FolderSizeManager>) {
    state.cancel();
}

#[tauri::command]
pub async fn read_text_preview(
    path: String,
    max_bytes: Option<usize>,
) -> Result<TextPreview, String> {
    let target = PathBuf::from(path);
    let cap = max_bytes.unwrap_or(262_144);
    tokio::task::spawn_blocking(move || ops::read_text_preview(&target, cap))
        .await
        .map_err(|e| format!("Preview task failed: {e}"))?
}

#[tauri::command]
pub fn get_startup_path() -> Option<String> {
    let arg = std::env::args().nth(1)?;
    fs::resolve_path(&arg).ok()
}

#[tauri::command]
pub fn get_default_file_manager_status() -> DefaultFileManagerStatus {
    windows_shell::get_default_file_manager_status()
}

#[tauri::command]
pub fn set_as_default_file_manager() -> Result<DefaultFileManagerStatus, String> {
    windows_shell::set_as_default_file_manager()
}

#[tauri::command]
pub fn restore_windows_explorer() -> Result<DefaultFileManagerStatus, String> {
    windows_shell::restore_windows_explorer()
}

#[tauri::command]
pub fn get_seven_zip_status() -> SevenZipStatus {
    windows_shell::get_seven_zip_status()
}

#[tauri::command]
pub fn run_seven_zip(action: String, paths: Vec<String>) -> Result<(), String> {
    windows_shell::run_seven_zip(&action, &paths)
}

#[tauri::command]
pub fn open_in_terminal(dir_path: String) -> Result<(), String> {
    windows_shell::open_in_terminal(&dir_path)
}

#[tauri::command]
pub fn show_native_context_menu(
    window: tauri::WebviewWindow,
    paths: Vec<String>,
) -> Result<(), String> {
    #[cfg(windows)]
    {
        let hwnd_raw = window
            .hwnd()
            .map_err(|e| format!("Failed to get window HWND: {e}"))?
            .0 as isize;
        let win_clone = window.clone();
        win_clone
            .run_on_main_thread(move || {
                let _ = windows_shell::show_native_context_menu(hwnd_raw, &paths);
            })
            .map_err(|e| format!("Failed to schedule context menu on UI thread: {e}"))?;
        Ok(())
    }
    #[cfg(not(windows))]
    {
        let _ = (window, paths);
        Err("Native shell context menu is only supported on Windows".to_string())
    }
}
