use crate::fs::{friendly_file_type, metadata_attributes};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs::{self, File};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant, UNIX_EPOCH};
use tauri::{AppHandle, Emitter};
use tokio::sync::oneshot;

const COPY_BUF_SIZE: usize = 256 * 1024;
const PROGRESS_THROTTLE: Duration = Duration::from_millis(100);
const MAX_PROP_ITEMS: u64 = 50_000;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ItemProperties {
    pub name: String,
    pub path: String,
    pub parent_path: Option<String>,
    pub is_dir: bool,
    pub size: u64,
    pub item_count: Option<u64>,
    pub folder_count: Option<u64>,
    pub created_ms: Option<i64>,
    pub modified_ms: Option<i64>,
    pub accessed_ms: Option<i64>,
    pub file_type: String,
    pub is_hidden: bool,
    pub is_system: bool,
    pub is_readonly: bool,
    pub is_symlink: bool,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum TransferOperation {
    Copy,
    Move,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum ConflictResolution {
    Replace,
    Skip,
    KeepBoth,
    Cancel,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TransferConflictPayload {
    pub job_id: String,
    pub source_path: String,
    pub dest_path: String,
    pub item_name: String,
    pub is_dir: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TransferProgressPayload {
    pub job_id: String,
    pub operation: TransferOperation,
    pub current_item: String,
    pub items_done: usize,
    pub items_total: usize,
    pub bytes_done: u64,
    pub bytes_total: u64,
    pub status: String,
    pub error: Option<String>,
}

pub fn validate_entry_name(name: &str) -> Result<String, String> {
    let trimmed = name.trim();
    if trimmed.is_empty() {
        return Err("Name cannot be empty".to_string());
    }
    if trimmed == "." || trimmed == ".." {
        return Err("Invalid name".to_string());
    }
    if trimmed.ends_with('.') || trimmed.ends_with(' ') {
        return Err("Name cannot end with a space or period".to_string());
    }
    const INVALID: [char; 9] = ['<', '>', ':', '"', '/', '\\', '|', '?', '*'];
    if trimmed.chars().any(|c| INVALID.contains(&c) || c.is_control()) {
        return Err(
            "Name cannot contain \\ / : * ? \" < > | or control characters".to_string(),
        );
    }
    Ok(trimmed.to_string())
}

pub fn create_folder(parent_dir: &Path, name: &str) -> Result<String, String> {
    let valid = validate_entry_name(name)?;
    if !parent_dir.is_dir() {
        return Err(format!("Parent folder not found: {}", parent_dir.display()));
    }
    let target = parent_dir.join(&valid);
    if target.exists() {
        return Err(format!("A file or folder named \"{valid}\" already exists"));
    }
    fs::create_dir(&target).map_err(|e| format!("Could not create folder: {e}"))?;
    Ok(target.to_string_lossy().into_owned())
}

pub fn create_empty_file(parent_dir: &Path, name: &str) -> Result<String, String> {
    let valid = validate_entry_name(name)?;
    if !parent_dir.is_dir() {
        return Err(format!("Parent folder not found: {}", parent_dir.display()));
    }
    let target = parent_dir.join(&valid);
    if target.exists() {
        return Err(format!("A file or folder named \"{valid}\" already exists"));
    }
    File::create(&target).map_err(|e| format!("Could not create file: {e}"))?;
    Ok(target.to_string_lossy().into_owned())
}

pub fn rename_item(path: &Path, new_name: &str) -> Result<String, String> {
    let valid = validate_entry_name(new_name)?;
    if !path.exists() {
        return Err(format!("Item not found: {}", path.display()));
    }
    let parent = path
        .parent()
        .ok_or_else(|| "Cannot rename root item".to_string())?;
    let dest = parent.join(&valid);

    let same_case_insensitive = path
        .file_name()
        .and_then(|n| n.to_str())
        .is_some_and(|n| n.eq_ignore_ascii_case(&valid));

    if dest.exists() && !same_case_insensitive {
        return Err(format!("An item named \"{valid}\" already exists"));
    }

    fs::rename(path, &dest).map_err(|e| format!("Could not rename item: {e}"))?;
    Ok(dest.to_string_lossy().into_owned())
}

pub fn trash_items(paths: &[PathBuf]) -> Result<usize, String> {
    if paths.is_empty() {
        return Ok(0);
    }
    trash::delete_all(paths).map_err(|e| format!("Failed to move items to Recycle Bin: {e}"))?;
    Ok(paths.len())
}

pub fn permanent_delete_items(paths: &[PathBuf]) -> Result<usize, String> {
    let mut deleted = 0usize;
    for path in paths {
        let meta = fs::symlink_metadata(path)
            .map_err(|e| format!("Cannot access {}: {e}", path.display()))?;
        if meta.file_type().is_symlink() || !meta.is_dir() {
            fs::remove_file(path)
                .map_err(|e| format!("Failed to delete {}: {e}", path.display()))?;
        } else {
            fs::remove_dir_all(path)
                .map_err(|e| format!("Failed to delete folder {}: {e}", path.display()))?;
        }
        deleted += 1;
    }
    Ok(deleted)
}

fn system_time_to_ms(res: std::io::Result<std::time::SystemTime>) -> Option<i64> {
    res.ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .and_then(|d| i64::try_from(d.as_millis()).ok())
}

pub fn get_item_properties(path: &Path) -> Result<ItemProperties, String> {
    let sym_meta = fs::symlink_metadata(path)
        .map_err(|e| format!("Cannot read properties of {}: {e}", path.display()))?;
    let is_symlink = sym_meta.file_type().is_symlink();
    let target_meta = if is_symlink {
        fs::metadata(path).ok()
    } else {
        None
    };
    let meta = target_meta.as_ref().unwrap_or(&sym_meta);

    let name = path
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_else(|| path.to_string_lossy().into_owned());
    let parent_path = path
        .parent()
        .map(|p| p.to_string_lossy().into_owned())
        .filter(|s| !s.is_empty());

    let is_dir = meta.is_dir();
    let extension = if is_dir {
        None
    } else {
        path.extension()
            .map(|e| e.to_string_lossy().into_owned())
            .filter(|e| !e.is_empty())
    };
    let file_type = friendly_file_type(is_dir, extension.as_deref());
    let (is_hidden, is_system) = metadata_attributes(&sym_meta, &name);
    let is_readonly = meta.permissions().readonly();

    let (size, item_count, folder_count) = if is_dir {
        let mut total_size = 0u64;
        let mut files = 0u64;
        let mut folders = 0u64;
        let mut visited = 0u64;
        let mut stack = vec![path.to_path_buf()];

        while let Some(dir) = stack.pop() {
            if visited >= MAX_PROP_ITEMS {
                break;
            }
            let Ok(rd) = fs::read_dir(&dir) else {
                continue;
            };
            for entry in rd.flatten() {
                if visited >= MAX_PROP_ITEMS {
                    break;
                }
                visited += 1;
                let p = entry.path();
                let Ok(m) = fs::symlink_metadata(&p) else {
                    continue;
                };
                if m.is_dir() && !m.file_type().is_symlink() {
                    folders += 1;
                    stack.push(p);
                } else {
                    files += 1;
                    total_size = total_size.saturating_add(m.len());
                }
            }
        }
        (total_size, Some(files), Some(folders))
    } else {
        (meta.len(), None, None)
    };

    Ok(ItemProperties {
        name,
        path: path.to_string_lossy().into_owned(),
        parent_path,
        is_dir,
        size,
        item_count,
        folder_count,
        created_ms: system_time_to_ms(meta.created()),
        modified_ms: system_time_to_ms(meta.modified()),
        accessed_ms: system_time_to_ms(meta.accessed()),
        file_type,
        is_hidden,
        is_system,
        is_readonly,
        is_symlink,
    })
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TextPreview {
    pub content: String,
    pub total_bytes: u64,
    pub truncated: bool,
    pub is_binary: bool,
}

pub fn read_text_preview(path: &Path, max_bytes: usize) -> Result<TextPreview, String> {
    let meta = fs::metadata(path).map_err(|e| format!("Cannot access {}: {e}", path.display()))?;
    if meta.is_dir() {
        return Err("Cannot preview a folder as text".to_string());
    }
    let total_bytes = meta.len();
    let mut file = File::open(path).map_err(|e| format!("Cannot open {}: {e}", path.display()))?;
    let to_read = usize::try_from(total_bytes)
        .unwrap_or(max_bytes)
        .min(max_bytes);
    let mut buf = vec![0u8; to_read];
    let n = file
        .read(&mut buf)
        .map_err(|e| format!("Cannot read {}: {e}", path.display()))?;
    buf.truncate(n);

    let check_len = n.min(4096);
    let is_binary = buf[..check_len].contains(&0);
    if is_binary {
        return Ok(TextPreview {
            content: String::new(),
            total_bytes,
            truncated: total_bytes > n as u64,
            is_binary: true,
        });
    }

    Ok(TextPreview {
        content: String::from_utf8_lossy(&buf).into_owned(),
        total_bytes,
        truncated: total_bytes > n as u64,
        is_binary: false,
    })
}

pub fn generate_unique_path(dest: &Path) -> PathBuf {
    if !dest.exists() {
        return dest.to_path_buf();
    }
    let parent = dest.parent().unwrap_or_else(|| Path::new(""));
    let is_dir = dest.is_dir();
    let stem = if is_dir {
        dest.file_name()
            .map(|n| n.to_string_lossy().into_owned())
            .unwrap_or_else(|| "Item".to_string())
    } else {
        dest.file_stem()
            .map(|n| n.to_string_lossy().into_owned())
            .unwrap_or_else(|| "File".to_string())
    };
    let ext = if is_dir {
        None
    } else {
        dest.extension().map(|e| e.to_string_lossy().into_owned())
    };

    for idx in 1..10_000 {
        let candidate_name = match &ext {
            Some(e) if !e.is_empty() => format!("{stem} ({idx}).{e}"),
            _ => format!("{stem} ({idx})"),
        };
        let candidate = parent.join(candidate_name);
        if !candidate.exists() {
            return candidate;
        }
    }

    dest.to_path_buf()
}

type ConflictWaiter = oneshot::Sender<(ConflictResolution, bool)>;

#[derive(Default)]
pub struct TransferManager {
    next_id: AtomicU64,
    pending_conflicts: Arc<Mutex<HashMap<String, ConflictWaiter>>>,
    cancel_flags: Arc<Mutex<HashMap<String, Arc<AtomicBool>>>>,
}

impl TransferManager {
    pub fn start_transfer(
        &self,
        app: AppHandle,
        operation: TransferOperation,
        sources: Vec<PathBuf>,
        dest_dir: PathBuf,
    ) -> Result<String, String> {
        if sources.is_empty() {
            return Err("No items selected".to_string());
        }
        if !dest_dir.is_dir() {
            return Err(format!("Destination folder does not exist: {}", dest_dir.display()));
        }

        let job_num = self.next_id.fetch_add(1, Ordering::Relaxed) + 1;
        let job_id = format!("job-{job_num}");
        let cancel_flag = Arc::new(AtomicBool::new(false));

        if let Ok(mut flags) = self.cancel_flags.lock() {
            flags.insert(job_id.clone(), Arc::clone(&cancel_flag));
        }

        let pending_conflicts = Arc::clone(&self.pending_conflicts);
        let pending_conflicts_cleanup = Arc::clone(&self.pending_conflicts);
        let cancel_flags = Arc::clone(&self.cancel_flags);
        let job_id_clone = job_id.clone();

        tauri::async_runtime::spawn(async move {
            run_transfer_job(
                app,
                job_id_clone.clone(),
                operation,
                sources,
                dest_dir,
                cancel_flag,
                pending_conflicts,
            )
            .await;

            if let Ok(mut flags) = cancel_flags.lock() {
                flags.remove(&job_id_clone);
            }
            if let Ok(mut conflicts) = pending_conflicts_cleanup.lock() {
                conflicts.remove(&job_id_clone);
            }
        });

        Ok(job_id)
    }

    pub fn resolve_conflict(
        &self,
        job_id: &str,
        resolution: ConflictResolution,
        apply_to_all: bool,
    ) -> Result<(), String> {
        let sender = {
            let mut guard = self
                .pending_conflicts
                .lock()
                .map_err(|_| "Conflict lock poisoned".to_string())?;
            guard.remove(job_id)
        };
        if let Some(tx) = sender {
            let _ = tx.send((resolution, apply_to_all));
            Ok(())
        } else {
            Err("No pending conflict for this transfer".to_string())
        }
    }

    pub fn cancel_transfer(&self, job_id: &str) {
        if let Ok(flags) = self.cancel_flags.lock() {
            if let Some(flag) = flags.get(job_id) {
                flag.store(true, Ordering::Relaxed);
            }
        }
        if let Ok(mut conflicts) = self.pending_conflicts.lock() {
            if let Some(tx) = conflicts.remove(job_id) {
                let _ = tx.send((ConflictResolution::Cancel, false));
            }
        }
    }
}

fn measure_sources(sources: &[PathBuf]) -> (usize, u64) {
    let mut items = 0usize;
    let mut bytes = 0u64;
    let mut stack = sources.to_vec();

    while let Some(path) = stack.pop() {
        let Ok(meta) = fs::symlink_metadata(&path) else {
            continue;
        };
        if meta.is_dir() && !meta.file_type().is_symlink() {
            items += 1;
            if let Ok(rd) = fs::read_dir(&path) {
                for entry in rd.flatten() {
                    stack.push(entry.path());
                }
            }
        } else {
            items += 1;
            bytes = bytes.saturating_add(meta.len());
        }
    }

    (items.max(sources.len()), bytes)
}

fn is_same_or_descendant(source: &Path, dest_dir: &Path) -> bool {
    let Ok(src_canon) = fs::canonicalize(source) else {
        return false;
    };
    let Ok(dest_canon) = fs::canonicalize(dest_dir) else {
        return false;
    };
    dest_canon == src_canon || dest_canon.starts_with(&src_canon)
}

fn copy_file_chunked<F>(
    src: &Path,
    dest: &Path,
    cancel_flag: &AtomicBool,
    mut on_chunk: F,
) -> Result<(), String>
where
    F: FnMut(u64),
{
    let mut reader =
        File::open(src).map_err(|e| format!("Cannot read {}: {e}", src.display()))?;
    let mut writer =
        File::create(dest).map_err(|e| format!("Cannot write {}: {e}", dest.display()))?;

    let mut buf = vec![0u8; COPY_BUF_SIZE];
    loop {
        if cancel_flag.load(Ordering::Relaxed) {
            let _ = fs::remove_file(dest);
            return Err("CANCELLED".to_string());
        }
        let n = reader
            .read(&mut buf)
            .map_err(|e| format!("Read error on {}: {e}", src.display()))?;
        if n == 0 {
            break;
        }
        writer
            .write_all(&buf[..n])
            .map_err(|e| format!("Write error on {}: {e}", dest.display()))?;
        on_chunk(n as u64);
    }

    writer
        .flush()
        .map_err(|e| format!("Flush error on {}: {e}", dest.display()))?;
    Ok(())
}

fn copy_tree_blocking<F>(
    src: &Path,
    dest: &Path,
    cancel_flag: &AtomicBool,
    on_progress: &mut F,
) -> Result<(), String>
where
    F: FnMut(&str, usize, u64),
{
    if cancel_flag.load(Ordering::Relaxed) {
        return Err("CANCELLED".to_string());
    }

    let meta = fs::symlink_metadata(src)
        .map_err(|e| format!("Cannot access {}: {e}", src.display()))?;

    if meta.is_dir() && !meta.file_type().is_symlink() {
        fs::create_dir_all(dest)
            .map_err(|e| format!("Cannot create folder {}: {e}", dest.display()))?;
        let name = src
            .file_name()
            .map(|n| n.to_string_lossy().into_owned())
            .unwrap_or_default();
        on_progress(&name, 1, 0);

        let rd = fs::read_dir(src)
            .map_err(|e| format!("Cannot read folder {}: {e}", src.display()))?;
        for entry in rd {
            let entry = entry.map_err(|e| format!("Directory entry error: {e}"))?;
            let child_src = entry.path();
            let child_dest = dest.join(entry.file_name());
            copy_tree_blocking(&child_src, &child_dest, cancel_flag, on_progress)?;
        }
        Ok(())
    } else {
        let name = src
            .file_name()
            .map(|n| n.to_string_lossy().into_owned())
            .unwrap_or_default();
        copy_file_chunked(src, dest, cancel_flag, |chunk| {
            on_progress(&name, 0, chunk);
        })?;
        on_progress(&name, 1, 0);
        Ok(())
    }
}

fn emit_progress(app: &AppHandle, payload: TransferProgressPayload) {
    let _ = app.emit("transfer-progress", payload);
}

async fn run_transfer_job(
    app: AppHandle,
    job_id: String,
    operation: TransferOperation,
    sources: Vec<PathBuf>,
    dest_dir: PathBuf,
    cancel_flag: Arc<AtomicBool>,
    pending_conflicts: Arc<Mutex<HashMap<String, ConflictWaiter>>>,
) {
    let sources_for_measure = sources.clone();
    let (items_total, bytes_total) =
        tokio::task::spawn_blocking(move || measure_sources(&sources_for_measure))
            .await
            .unwrap_or((sources.len(), 0));

    let mut items_done = 0usize;
    let mut bytes_done = 0u64;
    let mut apply_all_resolution: Option<ConflictResolution> = None;

    emit_progress(
        &app,
        TransferProgressPayload {
            job_id: job_id.clone(),
            operation,
            current_item: String::new(),
            items_done,
            items_total,
            bytes_done,
            bytes_total,
            status: "running".to_string(),
            error: None,
        },
    );

    for src in sources {
        if cancel_flag.load(Ordering::Relaxed) {
            emit_progress(
                &app,
                TransferProgressPayload {
                    job_id,
                    operation,
                    current_item: String::new(),
                    items_done,
                    items_total,
                    bytes_done,
                    bytes_total,
                    status: "cancelled".to_string(),
                    error: None,
                },
            );
            return;
        }

        let Some(file_name) = src.file_name() else {
            continue;
        };
        let item_name = file_name.to_string_lossy().into_owned();
        let initial_dest = dest_dir.join(file_name);

        if src.is_dir() && is_same_or_descendant(&src, &dest_dir) {
            emit_progress(
                &app,
                TransferProgressPayload {
                    job_id,
                    operation,
                    current_item: item_name.clone(),
                    items_done,
                    items_total,
                    bytes_done,
                    bytes_total,
                    status: "error".to_string(),
                    error: Some(format!(
                        "Cannot copy or move \"{item_name}\" into itself or a subfolder"
                    )),
                },
            );
            return;
        }

        let mut final_dest = initial_dest.clone();

        if initial_dest.exists() {
            // If moving to the exact same path, skip without deleting!
            if operation == TransferOperation::Move
                && fs::canonicalize(&src).ok() == fs::canonicalize(&initial_dest).ok()
            {
                items_done += 1;
                continue;
            }

            let resolution = if let Some(cached) = apply_all_resolution {
                cached
            } else {
                let (tx, rx) = oneshot::channel();
                if let Ok(mut guard) = pending_conflicts.lock() {
                    guard.insert(job_id.clone(), tx);
                }

                emit_progress(
                    &app,
                    TransferProgressPayload {
                        job_id: job_id.clone(),
                        operation,
                        current_item: item_name.clone(),
                        items_done,
                        items_total,
                        bytes_done,
                        bytes_total,
                        status: "waiting_conflict".to_string(),
                        error: None,
                    },
                );

                let _ = app.emit(
                    "transfer-conflict",
                    TransferConflictPayload {
                        job_id: job_id.clone(),
                        source_path: src.to_string_lossy().into_owned(),
                        dest_path: initial_dest.to_string_lossy().into_owned(),
                        item_name: item_name.clone(),
                        is_dir: src.is_dir(),
                    },
                );

                let (res, apply_all) = rx.await.unwrap_or((ConflictResolution::Cancel, false));
                if apply_all && res != ConflictResolution::Cancel {
                    apply_all_resolution = Some(res);
                }
                res
            };

            match resolution {
                ConflictResolution::Cancel => {
                    emit_progress(
                        &app,
                        TransferProgressPayload {
                            job_id,
                            operation,
                            current_item: item_name,
                            items_done,
                            items_total,
                            bytes_done,
                            bytes_total,
                            status: "cancelled".to_string(),
                            error: None,
                        },
                    );
                    return;
                }
                ConflictResolution::Skip => {
                    items_done += 1;
                    continue;
                }
                ConflictResolution::KeepBoth => {
                    final_dest = generate_unique_path(&initial_dest);
                }
                ConflictResolution::Replace => {
                    if initial_dest.is_dir() && !src.is_dir() {
                        let _ = fs::remove_dir_all(&initial_dest);
                    } else if !initial_dest.is_dir() {
                        let _ = fs::remove_file(&initial_dest);
                    }
                }
            }
        }

        let app_clone = app.clone();
        let job_id_clone = job_id.clone();
        let cancel_clone = Arc::clone(&cancel_flag);
        let src_clone = src.clone();
        let dest_clone = final_dest.clone();

        let step_result = tokio::task::spawn_blocking(move || -> Result<(usize, u64), String> {
            let mut local_items = 0usize;
            let mut local_bytes = 0u64;
            let mut last_emit = Instant::now();

            if operation == TransferOperation::Move
                && fs::rename(&src_clone, &dest_clone).is_ok()
            {
                let (moved_items, moved_bytes) = measure_sources(&[dest_clone]);
                return Ok((moved_items, moved_bytes));
            }

            copy_tree_blocking(&src_clone, &dest_clone, &cancel_clone, &mut |name, d_items, d_bytes| {
                local_items += d_items;
                local_bytes += d_bytes;
                if last_emit.elapsed() >= PROGRESS_THROTTLE {
                    last_emit = Instant::now();
                    emit_progress(
                        &app_clone,
                        TransferProgressPayload {
                            job_id: job_id_clone.clone(),
                            operation,
                            current_item: name.to_string(),
                            items_done: items_done + local_items,
                            items_total,
                            bytes_done: bytes_done + local_bytes,
                            bytes_total,
                            status: "running".to_string(),
                            error: None,
                        },
                    );
                }
            })?;

            if operation == TransferOperation::Move {
                if src_clone.is_dir() {
                    fs::remove_dir_all(&src_clone)
                        .map_err(|e| format!("Moved copy succeeded but failed to remove source folder: {e}"))?;
                } else {
                    fs::remove_file(&src_clone)
                        .map_err(|e| format!("Moved copy succeeded but failed to remove source file: {e}"))?;
                }
            }

            Ok((local_items, local_bytes))
        })
        .await;

        match step_result {
            Ok(Ok((d_items, d_bytes))) => {
                items_done += d_items;
                bytes_done += d_bytes;
                emit_progress(
                    &app,
                    TransferProgressPayload {
                        job_id: job_id.clone(),
                        operation,
                        current_item: item_name,
                        items_done,
                        items_total,
                        bytes_done,
                        bytes_total,
                        status: "running".to_string(),
                        error: None,
                    },
                );
            }
            Ok(Err(msg)) if msg == "CANCELLED" => {
                emit_progress(
                    &app,
                    TransferProgressPayload {
                        job_id,
                        operation,
                        current_item: item_name,
                        items_done,
                        items_total,
                        bytes_done,
                        bytes_total,
                        status: "cancelled".to_string(),
                        error: None,
                    },
                );
                return;
            }
            Ok(Err(err)) => {
                emit_progress(
                    &app,
                    TransferProgressPayload {
                        job_id,
                        operation,
                        current_item: item_name,
                        items_done,
                        items_total,
                        bytes_done,
                        bytes_total,
                        status: "error".to_string(),
                        error: Some(err),
                    },
                );
                return;
            }
            Err(join_err) => {
                emit_progress(
                    &app,
                    TransferProgressPayload {
                        job_id,
                        operation,
                        current_item: item_name,
                        items_done,
                        items_total,
                        bytes_done,
                        bytes_total,
                        status: "error".to_string(),
                        error: Some(format!("Transfer task failed: {join_err}")),
                    },
                );
                return;
            }
        }
    }

    emit_progress(
        &app,
        TransferProgressPayload {
            job_id,
            operation,
            current_item: String::new(),
            items_done: items_total,
            items_total,
            bytes_done: bytes_total,
            bytes_total,
            status: "done".to_string(),
            error: None,
        },
    );
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;
    use tempfile::tempdir;

    #[test]
    fn test_validate_entry_name() {
        assert_eq!(validate_entry_name("  Reports ").unwrap(), "Reports");
        assert!(validate_entry_name("").is_err());
        assert!(validate_entry_name(".").is_err());
        assert!(validate_entry_name("..").is_err());
        assert!(validate_entry_name("bad/name").is_err());
        assert!(validate_entry_name("bad:name").is_err());
        assert!(validate_entry_name("trailing.").is_err());
    }

    #[test]
    fn test_create_and_rename_folder() {
        let dir = tempdir().unwrap();
        let created = create_folder(dir.path(), "Projects").unwrap();
        assert!(Path::new(&created).is_dir());

        assert!(create_folder(dir.path(), "Projects").is_err());

        let renamed = rename_item(Path::new(&created), "Archive").unwrap();
        assert!(Path::new(&renamed).is_dir());
        assert!(!Path::new(&created).exists());
    }

    #[test]
    fn test_generate_unique_path() {
        let dir = tempdir().unwrap();
        let file_a = dir.path().join("report.txt");
        File::create(&file_a).unwrap();

        let uniq = generate_unique_path(&file_a);
        assert_eq!(uniq.file_name().unwrap().to_str().unwrap(), "report (1).txt");

        File::create(&uniq).unwrap();
        let uniq2 = generate_unique_path(&file_a);
        assert_eq!(uniq2.file_name().unwrap().to_str().unwrap(), "report (2).txt");
    }

    #[test]
    fn test_copy_and_move_tree() {
        let dir = tempdir().unwrap();
        let src_dir = dir.path().join("src_folder");
        fs::create_dir(&src_dir).unwrap();
        let mut f = File::create(src_dir.join("hello.txt")).unwrap();
        f.write_all(b"blink explorer").unwrap();

        let dest_copy = dir.path().join("copied");
        let cancel = AtomicBool::new(false);
        copy_tree_blocking(&src_dir, &dest_copy, &cancel, &mut |_, _, _| {}).unwrap();
        assert_eq!(
            fs::read_to_string(dest_copy.join("hello.txt")).unwrap(),
            "blink explorer"
        );
    }

    #[test]
    fn test_permanent_delete_file_and_dir() {
        let dir = tempdir().unwrap();
        let f = dir.path().join("temp.txt");
        File::create(&f).unwrap();
        let sub = dir.path().join("sub");
        fs::create_dir(&sub).unwrap();
        File::create(sub.join("inner.txt")).unwrap();

        let count = permanent_delete_items(&[f.clone(), sub.clone()]).unwrap();
        assert_eq!(count, 2);
        assert!(!f.exists());
        assert!(!sub.exists());
    }

    #[test]
    fn test_get_item_properties() {
        let dir = tempdir().unwrap();
        let sub = dir.path().join("docs");
        fs::create_dir(&sub).unwrap();
        let mut f = File::create(sub.join("a.txt")).unwrap();
        f.write_all(b"12345").unwrap();

        let props = get_item_properties(&sub).unwrap();
        assert!(props.is_dir);
        assert_eq!(props.size, 5);
        assert_eq!(props.item_count, Some(1));
        assert_eq!(props.folder_count, Some(0));
    }
}
