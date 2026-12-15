use notify::{Config, Event, RecommendedWatcher, RecursiveMode, Watcher};
use serde::Serialize;
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::Duration;
use tauri::{AppHandle, Emitter};
use tokio::sync::mpsc;
use tauri::async_runtime::JoinHandle;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FsChangedPayload {
    pub path: String,
}

struct WatchedTab {
    _watcher: RecommendedWatcher,
    debounce_task: JoinHandle<()>,
}

#[derive(Default)]
pub struct WatcherManager {
    tabs: Mutex<HashMap<String, WatchedTab>>,
}

impl WatcherManager {
    pub fn watch(&self, app: &AppHandle, tab_id: String, path: PathBuf) -> Result<(), String> {
        self.unwatch(&tab_id);

        let (tx, mut rx) = mpsc::channel::<()>(64);
        let mut watcher = RecommendedWatcher::new(
            move |res: notify::Result<Event>| {
                if let Ok(event) = res {
                    use notify::EventKind;
                    if matches!(
                        event.kind,
                        EventKind::Create(_) | EventKind::Remove(_) | EventKind::Modify(_)
                    ) {
                        let _ = tx.try_send(());
                    }
                }
            },
            Config::default(),
        )
        .map_err(|e| format!("Failed to initialize watcher: {e}"))?;

        watcher
            .watch(&path, RecursiveMode::NonRecursive)
            .map_err(|e| format!("Failed to watch {}: {e}", path.display()))?;

        let app_handle = app.clone();
        let watched_path = path.to_string_lossy().into_owned();
        let debounce_task = tauri::async_runtime::spawn(async move {
            while rx.recv().await.is_some() {
                // Coalesce rapid bursts of filesystem events.
                tokio::time::sleep(Duration::from_millis(220)).await;
                while rx.try_recv().is_ok() {}
                let _ = app_handle.emit(
                    "fs-changed",
                    FsChangedPayload {
                        path: watched_path.clone(),
                    },
                );
            }
        });

        let mut guard = self
            .tabs
            .lock()
            .map_err(|_| "Watcher state lock poisoned".to_string())?;
        guard.insert(
            tab_id,
            WatchedTab {
                _watcher: watcher,
                debounce_task,
            },
        );

        Ok(())
    }

    pub fn unwatch(&self, tab_id: &str) {
        if let Ok(mut guard) = self.tabs.lock() {
            if let Some(prev) = guard.remove(tab_id) {
                prev.debounce_task.abort();
            }
        }
    }
}
