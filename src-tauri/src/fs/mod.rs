pub mod folder_size;
pub mod ops;
#[cfg(test)]
mod perf_tests;

use rayon::prelude::*;
use serde::{Deserialize, Serialize};
use std::cmp::Ordering;
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;

#[cfg(windows)]
use std::os::windows::fs::MetadataExt;

const FILE_ATTRIBUTE_HIDDEN: u32 = 0x2;
const FILE_ATTRIBUTE_SYSTEM: u32 = 0x4;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FileEntry {
    pub name: String,
    pub path: String,
    pub is_dir: bool,
    pub size: u64,
    pub modified_ms: Option<i64>,
    pub extension: Option<String>,
    pub file_type: String,
    pub is_hidden: bool,
    pub is_system: bool,
    pub is_symlink: bool,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum SortField {
    Name,
    Modified,
    Type,
    Size,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum SortDirection {
    Asc,
    Desc,
}

#[derive(Debug, Clone, Serialize)]
#[serde(tag = "event", content = "data", rename_all = "camelCase")]
pub enum DirListingEvent {
    Batch {
        #[serde(rename = "requestId")]
        request_id: u64,
        entries: Vec<FileEntry>,
    },
    Done {
        #[serde(rename = "requestId")]
        request_id: u64,
        #[serde(rename = "totalCount")]
        total_count: usize,
        #[serde(rename = "skippedCount")]
        skipped_count: usize,
    },
    Error {
        #[serde(rename = "requestId")]
        request_id: u64,
        message: String,
    },
}

/// Natural case-insensitive alphanumeric comparison (`Item 2` < `Item 10`).
pub fn natural_cmp(a: &str, b: &str) -> Ordering {
    let mut ai = a.char_indices().peekable();
    let mut bi = b.char_indices().peekable();

    while let (Some(&(apos, ach)), Some(&(bpos, bch))) = (ai.peek(), bi.peek()) {
        if ach.is_ascii_digit() && bch.is_ascii_digit() {
            let a_start = apos;
            let mut a_end = apos;
            while let Some(&(p, c)) = ai.peek() {
                if c.is_ascii_digit() {
                    a_end = p + c.len_utf8();
                    ai.next();
                } else {
                    break;
                }
            }

            let b_start = bpos;
            let mut b_end = bpos;
            while let Some(&(p, c)) = bi.peek() {
                if c.is_ascii_digit() {
                    b_end = p + c.len_utf8();
                    bi.next();
                } else {
                    break;
                }
            }

            let a_str = &a[a_start..a_end];
            let b_str = &b[b_start..b_end];
            let a_trimmed = a_str.trim_start_matches('0');
            let b_trimmed = b_str.trim_start_matches('0');

            let ord = a_trimmed
                .len()
                .cmp(&b_trimmed.len())
                .then_with(|| a_trimmed.cmp(b_trimmed))
                .then_with(|| a_str.len().cmp(&b_str.len()));

            if ord != Ordering::Equal {
                return ord;
            }
        } else {
            let ac = ach.to_ascii_lowercase();
            let bc = bch.to_ascii_lowercase();
            let ord = ac.cmp(&bc);
            if ord != Ordering::Equal {
                return ord;
            }
            ai.next();
            bi.next();
        }
    }

    ai.peek().is_some().cmp(&bi.peek().is_some())
}

pub fn sort_entries(entries: &mut [FileEntry], field: SortField, direction: SortDirection) {
    entries.par_sort_by(|a, b| {
        // Directories always precede files.
        match b.is_dir.cmp(&a.is_dir) {
            Ordering::Equal => {}
            ord => return ord,
        }

        let primary = match field {
            SortField::Name => natural_cmp(&a.name, &b.name),
            SortField::Modified => a
                .modified_ms
                .unwrap_or(0)
                .cmp(&b.modified_ms.unwrap_or(0)),
            SortField::Type => natural_cmp(&a.file_type, &b.file_type),
            SortField::Size => a.size.cmp(&b.size),
        };

        let ordered = match direction {
            SortDirection::Asc => primary,
            SortDirection::Desc => primary.reverse(),
        };

        ordered.then_with(|| natural_cmp(&a.name, &b.name))
    });
}

pub fn friendly_file_type(is_dir: bool, ext: Option<&str>) -> String {
    if is_dir {
        return "Folder".to_string();
    }
    let Some(ext) = ext else {
        return "File".to_string();
    };
    match ext.to_ascii_lowercase().as_str() {
        "png" => "PNG Image".to_string(),
        "jpg" | "jpeg" => "JPEG Image".to_string(),
        "gif" => "GIF Image".to_string(),
        "webp" => "WebP Image".to_string(),
        "svg" => "SVG Image".to_string(),
        "bmp" => "Bitmap Image".to_string(),
        "ico" => "Icon File".to_string(),
        "pdf" => "PDF Document".to_string(),
        "txt" | "log" => "Text File".to_string(),
        "md" | "markdown" => "Markdown Document".to_string(),
        "doc" | "docx" => "Word Document".to_string(),
        "xls" | "xlsx" => "Excel Spreadsheet".to_string(),
        "ppt" | "pptx" => "PowerPoint Presentation".to_string(),
        "csv" => "CSV File".to_string(),
        "json" => "JSON File".to_string(),
        "xml" => "XML File".to_string(),
        "yaml" | "yml" => "YAML File".to_string(),
        "toml" => "TOML File".to_string(),
        "zip" => "ZIP Archive".to_string(),
        "7z" => "7z Archive".to_string(),
        "rar" => "RAR Archive".to_string(),
        "tar" | "gz" => "Compressed Archive".to_string(),
        "mp3" | "wav" | "flac" | "aac" | "ogg" | "m4a" => "Audio File".to_string(),
        "mp4" | "mkv" | "avi" | "mov" | "webm" => "Video File".to_string(),
        "exe" => "Application".to_string(),
        "msi" => "Windows Installer".to_string(),
        "lnk" => "Shortcut".to_string(),
        "rs" => "Rust Source".to_string(),
        "ts" | "tsx" => "TypeScript File".to_string(),
        "js" | "jsx" => "JavaScript File".to_string(),
        "py" => "Python Script".to_string(),
        "html" | "htm" => "HTML Document".to_string(),
        "css" => "Stylesheet".to_string(),
        other => format!("{} File", other.to_ascii_uppercase()),
    }
}

fn metadata_attributes(meta: &std::fs::Metadata, name: &str) -> (bool, bool) {
    #[cfg(windows)]
    {
        let attrs = meta.file_attributes();
        let is_hidden = (attrs & FILE_ATTRIBUTE_HIDDEN) != 0 || name.starts_with('.');
        let is_system = (attrs & FILE_ATTRIBUTE_SYSTEM) != 0;
        (is_hidden, is_system)
    }
    #[cfg(not(windows))]
    {
        let _ = meta;
        (name.starts_with('.'), false)
    }
}

pub fn read_directory_entries(
    path: &Path,
    show_hidden: bool,
    sort_field: SortField,
    sort_direction: SortDirection,
) -> Result<(Vec<FileEntry>, usize), String> {
    let read_dir = std::fs::read_dir(path).map_err(|err| match err.kind() {
        std::io::ErrorKind::NotFound => format!("Folder not found: {}", path.display()),
        std::io::ErrorKind::PermissionDenied => format!("Access denied: {}", path.display()),
        _ => format!("Cannot open {}: {}", path.display(), err),
    })?;

    let mut raw_entries = Vec::new();
    let skipped_count = std::sync::atomic::AtomicUsize::new(0);
    for item in read_dir {
        match item {
            Ok(dir_entry) => raw_entries.push(dir_entry),
            Err(_) => {
                skipped_count.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
            }
        }
    }

    let mut entries: Vec<FileEntry> = raw_entries
        .into_par_iter()
        .filter_map(|dir_entry| {
            let entry_path = dir_entry.path();
            let name = dir_entry.file_name().to_string_lossy().into_owned();

            // Use symlink_metadata first so broken symlinks never cause crashes.
            let Ok(sym_meta) = std::fs::symlink_metadata(&entry_path) else {
                skipped_count.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
                return None;
            };

            let is_symlink = sym_meta.file_type().is_symlink();
            let target_meta = if is_symlink {
                std::fs::metadata(&entry_path).ok()
            } else {
                None
            };
            let effective_meta = target_meta.as_ref().unwrap_or(&sym_meta);

            let (is_hidden, is_system) = metadata_attributes(&sym_meta, &name);
            if !show_hidden && (is_hidden || is_system) {
                return None;
            }

            let is_dir = effective_meta.is_dir();
            let size = if is_dir { 0 } else { effective_meta.len() };
            let modified_ms = effective_meta
                .modified()
                .ok()
                .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                .and_then(|d| i64::try_from(d.as_millis()).ok());

            let extension = if is_dir {
                None
            } else {
                entry_path
                    .extension()
                    .map(|e| e.to_string_lossy().into_owned())
                    .filter(|e| !e.is_empty())
            };

            let file_type = friendly_file_type(is_dir, extension.as_deref());

            Some(FileEntry {
                name,
                path: entry_path.to_string_lossy().into_owned(),
                is_dir,
                size,
                modified_ms,
                extension,
                file_type,
                is_hidden,
                is_system,
                is_symlink,
            })
        })
        .collect();

    sort_entries(&mut entries, sort_field, sort_direction);
    Ok((entries, skipped_count.into_inner()))
}

fn expand_env_vars(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    let mut rest = input;

    while let Some(start) = rest.find('%') {
        out.push_str(&rest[..start]);
        let after_start = &rest[start + 1..];
        if let Some(end) = after_start.find('%') {
            let var_name = &after_start[..end];
            if let Ok(val) = std::env::var(var_name) {
                out.push_str(&val);
            } else {
                out.push('%');
                out.push_str(var_name);
                out.push('%');
            }
            rest = &after_start[end + 1..];
        } else {
            out.push('%');
            rest = after_start;
            break;
        }
    }

    out.push_str(rest);
    out
}

pub fn resolve_path(input: &str) -> Result<String, String> {
    let trimmed = input.trim().trim_matches('"').trim();
    if trimmed.is_empty() {
        return Err("Path cannot be empty".to_string());
    }

    let expanded = expand_env_vars(trimmed).replace('/', "\\");

    // Normalize bare drive letters like `C:` -> `C:\`
    let normalized = if expanded.len() == 2 && expanded.as_bytes()[1] == b':' {
        format!("{expanded}\\")
    } else {
        expanded
    };

    let candidate = PathBuf::from(&normalized);
    if !candidate.exists() {
        return Err(format!("Path does not exist: {normalized}"));
    }
    if !candidate.is_dir() {
        return Err(format!("Path is not a folder: {normalized}"));
    }

    let clean = std::fs::canonicalize(&candidate)
        .map(|p| {
            let s = p.to_string_lossy().into_owned();
            s.strip_prefix(r"\\?\").unwrap_or(&s).to_string()
        })
        .unwrap_or(normalized);

    Ok(clean)
}

pub fn get_parent_path(path: &str) -> Option<String> {
    let p = Path::new(path);
    let parent = p.parent()?;
    let parent_str = parent.to_string_lossy().into_owned();
    if parent_str.is_empty() || parent_str.eq_ignore_ascii_case(path) {
        None
    } else {
        Some(parent_str)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs::{self, File};
    use std::io::Write;
    use tempfile::tempdir;

    #[test]
    fn test_natural_cmp_numbers_and_case() {
        let mut names = vec!["item 10", "Item 2", "item 1", "alpha", "Beta"];
        names.sort_by(|a, b| natural_cmp(a, b));
        assert_eq!(names, vec!["alpha", "Beta", "item 1", "Item 2", "item 10"]);
    }

    #[test]
    fn test_sort_entries_folders_first_and_all_fields() {
        let mut entries = vec![
            FileEntry {
                name: "b.txt".into(),
                path: "b.txt".into(),
                is_dir: false,
                size: 200,
                modified_ms: Some(1000),
                extension: Some("txt".into()),
                file_type: "Text File".into(),
                is_hidden: false,
                is_system: false,
                is_symlink: false,
            },
            FileEntry {
                name: "a.png".into(),
                path: "a.png".into(),
                is_dir: false,
                size: 500,
                modified_ms: Some(2000),
                extension: Some("png".into()),
                file_type: "PNG Image".into(),
                is_hidden: false,
                is_system: false,
                is_symlink: false,
            },
            FileEntry {
                name: "ZFolder".into(),
                path: "ZFolder".into(),
                is_dir: true,
                size: 0,
                modified_ms: Some(500),
                extension: None,
                file_type: "Folder".into(),
                is_hidden: false,
                is_system: false,
                is_symlink: false,
            },
        ];

        sort_entries(&mut entries, SortField::Size, SortDirection::Desc);
        assert_eq!(entries[0].name, "ZFolder");
        assert_eq!(entries[1].name, "a.png");
        assert_eq!(entries[2].name, "b.txt");

        sort_entries(&mut entries, SortField::Name, SortDirection::Asc);
        assert_eq!(entries[0].name, "ZFolder");
        assert_eq!(entries[1].name, "a.png");
        assert_eq!(entries[2].name, "b.txt");
    }

    #[test]
    fn test_read_directory_resilience_and_hidden_filter() {
        let dir = tempdir().expect("create tempdir");
        fs::create_dir(dir.path().join("Docs")).expect("create Docs");
        let mut f = File::create(dir.path().join("notes.txt")).expect("create notes");
        writeln!(f, "hello").expect("write notes");
        File::create(dir.path().join(".hidden_file")).expect("create hidden");

        let (visible, skipped) =
            read_directory_entries(dir.path(), false, SortField::Name, SortDirection::Asc)
                .expect("read visible");
        assert_eq!(skipped, 0);
        assert_eq!(visible.len(), 2);
        assert_eq!(visible[0].name, "Docs");
        assert!(visible[0].is_dir);
        assert_eq!(visible[1].name, "notes.txt");

        let (with_hidden, _) =
            read_directory_entries(dir.path(), true, SortField::Name, SortDirection::Asc)
                .expect("read with hidden");
        assert_eq!(with_hidden.len(), 3);

        let missing = read_directory_entries(
            &dir.path().join("does_not_exist"),
            false,
            SortField::Name,
            SortDirection::Asc,
        );
        assert!(missing.is_err());
    }

    #[test]
    fn test_resolve_and_parent_path() {
        let dir = tempdir().expect("create tempdir");
        let sub = dir.path().join("child");
        fs::create_dir(&sub).expect("create child");

        let resolved = resolve_path(&sub.to_string_lossy()).expect("resolve");
        assert!(Path::new(&resolved).is_dir());

        let parent = get_parent_path(&resolved).expect("has parent");
        assert!(Path::new(&parent).is_dir());

        #[cfg(windows)]
        {
            assert_eq!(get_parent_path(r"C:\"), None);
        }
    }
}
