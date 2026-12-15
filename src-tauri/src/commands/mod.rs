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
pub fn resolve_path(input: String) -> Result<String, String> {
    fs::resolve_path(&input)
}

#[tauri::command]
pub fn get_parent_path(path: String) -> Option<String> {
    fs::get_parent_path(&path)
}
