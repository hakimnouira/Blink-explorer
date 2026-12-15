pub mod commands;
pub mod fs;
pub mod search;
pub mod thumbnails;
pub mod watcher;
pub mod windows_shell;

use watcher::WatcherManager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(WatcherManager::default())
        .invoke_handler(tauri::generate_handler![
            commands::get_drives,
            commands::get_quick_access,
            commands::list_directory,
            commands::watch_directory,
            commands::unwatch_directory,
            commands::open_with_default_app,
            commands::resolve_path,
            commands::get_parent_path,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Blink Explorer");
}
