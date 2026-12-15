use image::codecs::jpeg::JpegEncoder;
use image::ImageReader;
use lru::LruCache;
use std::fs;
use std::num::NonZeroUsize;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::UNIX_EPOCH;

const MEMORY_CACHE_CAP: usize = 500;
const JPEG_QUALITY: u8 = 82;

pub struct ThumbnailCache {
    mem: Mutex<LruCache<String, Vec<u8>>>,
    disk_dir: PathBuf,
}

impl Default for ThumbnailCache {
    fn default() -> Self {
        Self::new()
    }
}

impl ThumbnailCache {
    pub fn new() -> Self {
        let base = std::env::var_os("LOCALAPPDATA")
            .map(PathBuf::from)
            .unwrap_or_else(std::env::temp_dir);
        let disk_dir = base.join("BlinkExplorer").join("thumb_cache");
        let _ = fs::create_dir_all(&disk_dir);
        Self {
            mem: Mutex::new(LruCache::new(
                NonZeroUsize::new(MEMORY_CACHE_CAP).expect("non-zero cache capacity"),
            )),
            disk_dir,
        }
    }

    #[cfg(test)]
    pub fn with_disk_dir(disk_dir: PathBuf) -> Self {
        let _ = fs::create_dir_all(&disk_dir);
        Self {
            mem: Mutex::new(LruCache::new(
                NonZeroUsize::new(MEMORY_CACHE_CAP).expect("non-zero cache capacity"),
            )),
            disk_dir,
        }
    }

    pub fn is_thumbnailable_extension(ext: &str) -> bool {
        matches!(
            ext.to_ascii_lowercase().as_str(),
            "png" | "jpg" | "jpeg" | "gif" | "webp" | "bmp" | "ico"
        )
    }

    fn cache_key(path: &Path, max_dim: u32) -> Result<String, String> {
        let meta = fs::metadata(path).map_err(|e| format!("Cannot stat {}: {e}", path.display()))?;
        let mtime = meta
            .modified()
            .ok()
            .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
            .map(|d| d.as_secs())
            .unwrap_or(0);
        let len = meta.len();

        // FNV-1a 64-bit hash over path + mtime + len + max_dim
        let mut hash: u64 = 0xcbf29ce484222325;
        let prime: u64 = 0x100000001b3;
        for b in path.to_string_lossy().as_bytes() {
            hash ^= *b as u64;
            hash = hash.wrapping_mul(prime);
        }
        for b in mtime
            .to_le_bytes()
            .into_iter()
            .chain(len.to_le_bytes())
            .chain(max_dim.to_le_bytes())
        {
            hash ^= b as u64;
            hash = hash.wrapping_mul(prime);
        }
        Ok(format!("{hash:016x}"))
    }

    pub fn get_or_generate(&self, path: &Path, max_dim: u32) -> Result<Vec<u8>, String> {
        let ext = path
            .extension()
            .and_then(|e| e.to_str())
            .unwrap_or_default();
        if !Self::is_thumbnailable_extension(ext) {
            return Err("Unsupported thumbnail format".to_string());
        }

        let key = Self::cache_key(path, max_dim)?;

        if let Ok(mut guard) = self.mem.lock() {
            if let Some(bytes) = guard.get(&key) {
                return Ok(bytes.clone());
            }
        }

        let disk_path = self.disk_dir.join(format!("{key}.jpg"));
        if let Ok(bytes) = fs::read(&disk_path) {
            if !bytes.is_empty() {
                if let Ok(mut guard) = self.mem.lock() {
                    guard.put(key, bytes.clone());
                }
                return Ok(bytes);
            }
        }

        let img = ImageReader::open(path)
            .map_err(|e| format!("Failed to open image: {e}"))?
            .with_guessed_format()
            .map_err(|e| format!("Failed to guess image format: {e}"))?
            .decode()
            .map_err(|e| format!("Failed to decode image: {e}"))?;

        let thumb = img.thumbnail(max_dim, max_dim).to_rgb8();
        let mut encoded = Vec::new();
        let mut encoder = JpegEncoder::new_with_quality(&mut encoded, JPEG_QUALITY);
        encoder
            .encode(
                thumb.as_raw(),
                thumb.width(),
                thumb.height(),
                image::ExtendedColorType::Rgb8,
            )
            .map_err(|e| format!("Failed to encode thumbnail: {e}"))?;

        let _ = fs::write(&disk_path, &encoded);
        if let Ok(mut guard) = self.mem.lock() {
            guard.put(key, encoded.clone());
        }

        Ok(encoded)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::{ImageBuffer, Rgba};
    use tempfile::tempdir;

    #[test]
    fn test_thumbnail_generate_and_cache() {
        let dir = tempdir().unwrap();
        let img_path = dir.path().join("sample.png");
        let cache_dir = dir.path().join("cache");

        let img = ImageBuffer::from_pixel(16, 16, Rgba([20u8, 130u8, 240u8, 255u8]));
        img.save(&img_path).unwrap();

        let cache = ThumbnailCache::with_disk_dir(cache_dir);
        let first = cache.get_or_generate(&img_path, 128).unwrap();
        assert!(first.len() > 2);
        // JPEG magic bytes
        assert_eq!(first[0], 0xFF);
        assert_eq!(first[1], 0xD8);

        let second = cache.get_or_generate(&img_path, 128).unwrap();
        assert_eq!(first, second);
    }
}
