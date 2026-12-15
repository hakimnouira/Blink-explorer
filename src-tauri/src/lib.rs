pub mod commands;
pub mod fs;
pub mod search;
pub mod thumbnails;
pub mod watcher;
pub mod windows_shell;

use fs::folder_size::FolderSizeManager;
use fs::ops::TransferManager;
use percent_encoding::percent_decode_str;
use search::SearchIndexState;
use std::fs::File;
use std::io::{Read, Seek, SeekFrom};
use std::path::PathBuf;
use tauri::http::{header, Response, StatusCode};
use tauri::Manager;
use thumbnails::ThumbnailCache;
use watcher::WatcherManager;

const MAX_MEDIA_CHUNK: u64 = 4 * 1024 * 1024;

fn decode_protocol_path(uri_path: &str) -> PathBuf {
    let decoded = percent_decode_str(uri_path).decode_utf8_lossy();
    let trimmed = decoded.trim_start_matches('/');
    PathBuf::from(trimmed)
}

fn mime_for_path(path: &std::path::Path) -> &'static str {
    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .map(|s| s.to_ascii_lowercase())
        .unwrap_or_default();
    match ext.as_str() {
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "gif" => "image/gif",
        "webp" => "image/webp",
        "bmp" => "image/bmp",
        "ico" => "image/x-icon",
        "svg" => "image/svg+xml",
        "pdf" => "application/pdf",
        "mp4" => "video/mp4",
        "webm" => "video/webm",
        "mkv" => "video/x-matroska",
        "mov" => "video/quicktime",
        "avi" => "video/x-msvideo",
        "mp3" => "audio/mpeg",
        "wav" => "audio/wav",
        "ogg" => "audio/ogg",
        "flac" => "audio/flac",
        "m4a" | "aac" => "audio/aac",
        _ => "application/octet-stream",
    }
}

fn parse_range_header(header_val: &str, total_len: u64) -> Option<(u64, u64)> {
    let rest = header_val.strip_prefix("bytes=")?;
    let (start_str, end_str) = rest.split_once('-')?;
    if start_str.is_empty() {
        let suffix_len: u64 = end_str.parse().ok()?;
        let start = total_len.saturating_sub(suffix_len);
        let end = total_len.saturating_sub(1);
        return Some((start, end));
    }
    let start: u64 = start_str.parse().ok()?;
    if start >= total_len {
        return None;
    }
    let end = if end_str.is_empty() {
        (start + MAX_MEDIA_CHUNK - 1).min(total_len - 1)
    } else {
        end_str.parse::<u64>().ok()?.min(total_len - 1)
    };
    if end < start {
        return None;
    }
    Some((start, end))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(WatcherManager::default())
        .manage(TransferManager::default())
        .manage(SearchIndexState::default())
        .manage(FolderSizeManager::default())
        .manage(ThumbnailCache::new())
        .register_asynchronous_uri_scheme_protocol("blinkthumb", |ctx, request, responder| {
            let path = decode_protocol_path(request.uri().path());
            let app_handle = ctx.app_handle().clone();
            tauri::async_runtime::spawn_blocking(move || {
                let cache = app_handle.state::<ThumbnailCache>();
                match cache.get_or_generate(&path, 256) {
                    Ok(bytes) => {
                        let resp = Response::builder()
                            .status(StatusCode::OK)
                            .header(header::CONTENT_TYPE, "image/jpeg")
                            .header(header::CACHE_CONTROL, "public, max-age=3600")
                            .body(bytes)
                            .unwrap_or_else(|_| Response::new(Vec::new()));
                        responder.respond(resp);
                    }
                    Err(_) => {
                        let resp = Response::builder()
                            .status(StatusCode::NOT_FOUND)
                            .body(Vec::new())
                            .unwrap_or_else(|_| Response::new(Vec::new()));
                        responder.respond(resp);
                    }
                }
            });
        })
        .register_asynchronous_uri_scheme_protocol("blinkmedia", |_ctx, request, responder| {
            let path = decode_protocol_path(request.uri().path());
            let range_hdr = request
                .headers()
                .get(header::RANGE)
                .and_then(|v| v.to_str().ok())
                .map(|s| s.to_string());

            tauri::async_runtime::spawn_blocking(move || {
                let Ok(mut file) = File::open(&path) else {
                    let resp = Response::builder()
                        .status(StatusCode::NOT_FOUND)
                        .body(Vec::new())
                        .unwrap_or_else(|_| Response::new(Vec::new()));
                    responder.respond(resp);
                    return;
                };
                let Ok(meta) = file.metadata() else {
                    let resp = Response::builder()
                        .status(StatusCode::NOT_FOUND)
                        .body(Vec::new())
                        .unwrap_or_else(|_| Response::new(Vec::new()));
                    responder.respond(resp);
                    return;
                };

                let total_len = meta.len();
                let mime = mime_for_path(&path);

                if let Some(range_str) = range_hdr {
                    if let Some((start, end)) = parse_range_header(&range_str, total_len) {
                        let len = (end - start + 1).min(MAX_MEDIA_CHUNK);
                        let mut buf = vec![0u8; len as usize];
                        if file.seek(SeekFrom::Start(start)).is_ok()
                            && file.read_exact(&mut buf).is_ok()
                        {
                            let resp = Response::builder()
                                .status(StatusCode::PARTIAL_CONTENT)
                                .header(header::CONTENT_TYPE, mime)
                                .header(header::ACCEPT_RANGES, "bytes")
                                .header(
                                    header::CONTENT_RANGE,
                                    format!("bytes {start}-{}/{total_len}", start + len - 1),
                                )
                                .header(header::CONTENT_LENGTH, len.to_string())
                                .body(buf)
                                .unwrap_or_else(|_| Response::new(Vec::new()));
                            responder.respond(resp);
                            return;
                        }
                    }
                }

                // Non-range request: read up to MAX_MEDIA_CHUNK or full small file
                let read_len = total_len.min(MAX_MEDIA_CHUNK * 4) as usize;
                let mut buf = vec![0u8; read_len];
                let n = file.read(&mut buf).unwrap_or(0);
                buf.truncate(n);

                let resp = Response::builder()
                    .status(StatusCode::OK)
                    .header(header::CONTENT_TYPE, mime)
                    .header(header::ACCEPT_RANGES, "bytes")
                    .header(header::CONTENT_LENGTH, buf.len().to_string())
                    .body(buf)
                    .unwrap_or_else(|_| Response::new(Vec::new()));
                responder.respond(resp);
            });
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_drives,
            commands::get_quick_access,
            commands::list_directory,
            commands::watch_directory,
            commands::unwatch_directory,
            commands::open_with_default_app,
            commands::open_in_windows_explorer,
            commands::resolve_path,
            commands::get_parent_path,
            commands::create_folder,
            commands::create_empty_file,
            commands::rename_item,
            commands::trash_items,
            commands::permanent_delete_items,
            commands::get_item_properties,
            commands::start_transfer,
            commands::resolve_transfer_conflict,
            commands::cancel_transfer,
            commands::search_files,
            commands::calculate_folder_sizes,
            commands::cancel_folder_sizes,
            commands::read_text_preview,
            commands::get_startup_path,
            commands::get_default_file_manager_status,
            commands::set_as_default_file_manager,
            commands::restore_windows_explorer,
            commands::get_seven_zip_status,
            commands::run_seven_zip,
            commands::open_in_terminal,
            commands::show_native_context_menu,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Blink Explorer");
}
