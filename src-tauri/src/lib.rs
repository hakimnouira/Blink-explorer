pub mod commands;
pub mod fs;
pub mod search;
pub mod thumbnails;
pub mod watcher;
pub mod windows_shell;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("error while running Blink Explorer");
}
