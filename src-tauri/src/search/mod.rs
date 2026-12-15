use crate::fs::{friendly_file_type, natural_cmp};
use nucleo_matcher::pattern::{CaseMatching, Normalization, Pattern};
use nucleo_matcher::{Config, Matcher, Utf32Str};
use serde::Serialize;
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::UNIX_EPOCH;

const MAX_INDEX_ENTRIES: usize = 150_000;
const MAX_CACHED_ROOTS: usize = 4;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SearchEntry {
    pub name: String,
    pub path: String,
    pub parent_path: String,
    pub is_dir: bool,
    pub size: u64,
    pub modified_ms: Option<i64>,
    pub extension: Option<String>,
    pub file_type: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SearchResultItem {
    pub entry: SearchEntry,
    pub score: u32,
}

#[derive(Debug, Clone, Serialize)]
#[serde(tag = "event", content = "data", rename_all = "camelCase")]
pub enum SearchEvent {
    Results {
        #[serde(rename = "requestId")]
        request_id: u64,
        items: Vec<SearchResultItem>,
        #[serde(rename = "indexedCount")]
        indexed_count: usize,
    },
    Done {
        #[serde(rename = "requestId")]
        request_id: u64,
        #[serde(rename = "totalIndexed")]
        total_indexed: usize,
        #[serde(rename = "elapsedMs")]
        elapsed_ms: u64,
    },
}

struct CachedRoot {
    key: String,
    entries: Vec<SearchEntry>,
    last_used: u64,
}

#[derive(Default)]
pub struct SearchIndexState {
    roots: Mutex<HashMap<String, CachedRoot>>,
    tick: Mutex<u64>,
}

impl SearchIndexState {
    fn normalize_root(root: &str) -> String {
        root.trim().to_ascii_lowercase().replace('/', "\\")
    }

    pub fn get_or_index(&self, root: &Path) -> Vec<SearchEntry> {
        let key = Self::normalize_root(&root.to_string_lossy());
        if let Ok(mut guard) = self.roots.lock() {
            if let Some(cached) = guard.get_mut(&key) {
                if let Ok(mut tick) = self.tick.lock() {
                    *tick += 1;
                    cached.last_used = *tick;
                }
                return cached.entries.clone();
            }
        }

        let entries = index_directory_sync(root, MAX_INDEX_ENTRIES);

        if let Ok(mut guard) = self.roots.lock() {
            if guard.len() >= MAX_CACHED_ROOTS {
                if let Some(oldest_key) = guard
                    .values()
                    .min_by_key(|c| c.last_used)
                    .map(|c| c.key.clone())
                {
                    guard.remove(&oldest_key);
                }
            }
            let tick_val = self
                .tick
                .lock()
                .map(|mut t| {
                    *t += 1;
                    *t
                })
                .unwrap_or(0);
            guard.insert(
                key.clone(),
                CachedRoot {
                    key,
                    entries: entries.clone(),
                    last_used: tick_val,
                },
            );
        }

        entries
    }

    pub fn invalidate_root(&self, path: &str) {
        let norm = Self::normalize_root(path);
        if let Ok(mut guard) = self.roots.lock() {
            guard.retain(|k, _| !norm.starts_with(k) && !k.starts_with(&norm));
        }
    }
}

fn should_skip_dir(name: &str) -> bool {
    matches!(
        name.to_ascii_lowercase().as_str(),
        ".git" | "node_modules" | "$recycle.bin" | "system volume information"
    )
}

pub fn index_directory_sync(root: &Path, max_entries: usize) -> Vec<SearchEntry> {
    let mut entries = Vec::new();
    let mut stack: Vec<PathBuf> = vec![root.to_path_buf()];

    while let Some(dir) = stack.pop() {
        if entries.len() >= max_entries {
            break;
        }
        let Ok(rd) = fs::read_dir(&dir) else {
            continue;
        };

        for item in rd.flatten() {
            if entries.len() >= max_entries {
                break;
            }
            let path = item.path();
            let name = item.file_name().to_string_lossy().into_owned();
            let Ok(meta) = fs::symlink_metadata(&path) else {
                continue;
            };
            let is_symlink = meta.file_type().is_symlink();
            let is_dir = meta.is_dir() && !is_symlink;

            if is_dir && should_skip_dir(&name) {
                continue;
            }

            let parent_path = path
                .parent()
                .map(|p| p.to_string_lossy().into_owned())
                .unwrap_or_default();
            let size = if is_dir { 0 } else { meta.len() };
            let modified_ms = meta
                .modified()
                .ok()
                .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                .and_then(|d| i64::try_from(d.as_millis()).ok());
            let extension = if is_dir {
                None
            } else {
                path.extension()
                    .map(|e| e.to_string_lossy().into_owned())
                    .filter(|e| !e.is_empty())
            };
            let file_type = friendly_file_type(is_dir, extension.as_deref());

            if is_dir {
                stack.push(path.clone());
            }

            entries.push(SearchEntry {
                name,
                path: path.to_string_lossy().into_owned(),
                parent_path,
                is_dir,
                size,
                modified_ms,
                extension,
                file_type,
            });
        }
    }

    entries
}

pub fn fuzzy_rank(entries: &[SearchEntry], query: &str, limit: usize) -> Vec<SearchResultItem> {
    let trimmed = query.trim();
    if trimmed.is_empty() || limit == 0 {
        return Vec::new();
    }

    let mut matcher = Matcher::new(Config::DEFAULT.match_paths());
    let pattern = Pattern::parse(trimmed, CaseMatching::Ignore, Normalization::Smart);
    let query_lower = trimmed.to_ascii_lowercase();
    let mut buf = Vec::new();
    let mut ranked: Vec<SearchResultItem> = Vec::new();

    for entry in entries {
        buf.clear();
        let name_score = pattern.score(Utf32Str::new(&entry.name, &mut buf), &mut matcher);
        buf.clear();
        let path_score = pattern.score(Utf32Str::new(&entry.path, &mut buf), &mut matcher);

        let combined = match (name_score, path_score) {
            (Some(ns), Some(ps)) => ns.saturating_mul(2).saturating_add(ps),
            (Some(ns), None) => ns.saturating_mul(2),
            (None, Some(ps)) => ps,
            (None, None) => continue,
        };

        let prefix_bonus = if entry.name.to_ascii_lowercase().starts_with(&query_lower) {
            250
        } else {
            0
        };

        ranked.push(SearchResultItem {
            entry: entry.clone(),
            score: combined.saturating_add(prefix_bonus),
        });
    }

    ranked.sort_by(|a, b| {
        b.score
            .cmp(&a.score)
            .then_with(|| b.entry.is_dir.cmp(&a.entry.is_dir))
            .then_with(|| natural_cmp(&a.entry.name, &b.entry.name))
    });
    ranked.truncate(limit);
    ranked
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs::File;
    use tempfile::tempdir;

    #[test]
    fn test_index_directory_sync() {
        let dir = tempdir().unwrap();
        fs::create_dir(dir.path().join("docs")).unwrap();
        fs::create_dir(dir.path().join("node_modules")).unwrap();
        File::create(dir.path().join("docs").join("budget_2026.xlsx")).unwrap();
        File::create(dir.path().join("node_modules").join("ignored.js")).unwrap();

        let entries = index_directory_sync(dir.path(), 1000);
        assert!(entries.iter().any(|e| e.name == "budget_2026.xlsx"));
        assert!(!entries.iter().any(|e| e.name == "ignored.js"));
    }

    #[test]
    fn test_fuzzy_rank_relevance() {
        let dir = tempdir().unwrap();
        File::create(dir.path().join("quarterly_report.pdf")).unwrap();
        File::create(dir.path().join("random_notes.txt")).unwrap();
        File::create(dir.path().join("rep_summary.docx")).unwrap();

        let entries = index_directory_sync(dir.path(), 1000);
        let results = fuzzy_rank(&entries, "report", 10);
        assert!(!results.is_empty());
        assert_eq!(results[0].entry.name, "quarterly_report.pdf");
    }
}
