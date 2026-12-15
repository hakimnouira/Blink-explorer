use serde::Serialize;
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FolderSizeEvent {
    pub request_id: u64,
    pub path: String,
    pub size_bytes: u64,
    pub item_count: u64,
}

#[derive(Default)]
pub struct FolderSizeManager {
    pub active_request_id: Arc<AtomicU64>,
    pub cache: Arc<Mutex<HashMap<String, (u64, u64)>>>,
}

impl FolderSizeManager {
    pub fn cancel(&self) {
        self.active_request_id.fetch_add(1, Ordering::Relaxed);
    }

    pub fn invalidate_path(&self, path: &str) {
        let norm = path.to_ascii_lowercase();
        if let Ok(mut guard) = self.cache.lock() {
            guard.retain(|k, _| !k.to_ascii_lowercase().starts_with(&norm));
        }
    }
}

pub fn calculate_dir_size(
    path: &Path,
    active_id: &AtomicU64,
    req_id: u64,
) -> Option<(u64, u64)> {
    let mut total_size = 0u64;
    let mut item_count = 0u64;
    let mut stack: Vec<PathBuf> = vec![path.to_path_buf()];
    let mut check_counter = 0u32;

    while let Some(dir) = stack.pop() {
        check_counter += 1;
        if check_counter.is_multiple_of(64) && active_id.load(Ordering::Relaxed) != req_id {
            return None;
        }

        let Ok(rd) = fs::read_dir(&dir) else {
            continue;
        };

        for entry in rd.flatten() {
            check_counter += 1;
            if check_counter.is_multiple_of(256) && active_id.load(Ordering::Relaxed) != req_id {
                return None;
            }
            let p = entry.path();
            let Ok(meta) = fs::symlink_metadata(&p) else {
                continue;
            };
            if meta.file_type().is_symlink() {
                continue;
            }
            if meta.is_dir() {
                stack.push(p);
            } else {
                item_count += 1;
                total_size = total_size.saturating_add(meta.len());
            }
        }
    }

    Some((total_size, item_count))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs::File;
    use std::io::Write;
    use tempfile::tempdir;

    #[test]
    fn test_calculate_dir_size_nested() {
        let dir = tempdir().unwrap();
        let sub = dir.path().join("nested");
        fs::create_dir(&sub).unwrap();
        let mut f1 = File::create(dir.path().join("a.bin")).unwrap();
        f1.write_all(&[1u8; 120]).unwrap();
        let mut f2 = File::create(sub.join("b.bin")).unwrap();
        f2.write_all(&[2u8; 80]).unwrap();

        let active = AtomicU64::new(42);
        let (size, count) = calculate_dir_size(dir.path(), &active, 42).unwrap();
        assert_eq!(size, 200);
        assert_eq!(count, 2);
    }
}
