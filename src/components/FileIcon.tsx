import { useState } from "react";
import {
  File,
  FileArchive,
  FileAudio,
  FileCode2,
  FileImage,
  FileSpreadsheet,
  FileText,
  FileVideo,
  Folder,
  AppWindow,
} from "lucide-react";
import { getThumbnailUrl } from "../lib/tauri";

interface FileIconProps {
  isDir: boolean;
  extension: string | null;
  size?: number;
  className?: string;
}

const IMAGE_EXTS = new Set(["png", "jpg", "jpeg", "gif", "webp", "svg", "bmp", "ico"]);
const VIDEO_EXTS = new Set(["mp4", "mkv", "avi", "mov", "webm", "wmv"]);
const AUDIO_EXTS = new Set(["mp3", "wav", "flac", "aac", "ogg", "m4a"]);
const ARCHIVE_EXTS = new Set(["zip", "7z", "rar", "tar", "gz", "bz2", "xz"]);
const CODE_EXTS = new Set([
  "rs",
  "ts",
  "tsx",
  "js",
  "jsx",
  "py",
  "json",
  "toml",
  "yaml",
  "yml",
  "html",
  "css",
  "xml",
  "c",
  "cpp",
  "h",
  "go",
  "java",
  "sh",
  "ps1",
]);
const SHEET_EXTS = new Set(["csv", "xls", "xlsx"]);
const DOC_EXTS = new Set(["txt", "md", "markdown", "log", "pdf", "doc", "docx", "rtf"]);
const EXEC_EXTS = new Set(["exe", "msi", "bat", "cmd"]);

const THUMB_EXTS = new Set(["png", "jpg", "jpeg", "gif", "webp", "bmp", "ico"]);

interface EntryThumbnailProps {
  path: string;
  isDir: boolean;
  extension: string | null;
  size: number;
  className?: string;
}

export function EntryThumbnail({
  path,
  isDir,
  extension,
  size,
  className = "",
}: EntryThumbnailProps) {
  const [failed, setFailed] = useState(false);
  const ext = extension?.toLowerCase() ?? "";

  if (isDir || failed || !THUMB_EXTS.has(ext)) {
    return <FileIcon isDir={isDir} extension={extension} size={size} className={className} />;
  }

  return (
    <img
      src={getThumbnailUrl(path)}
      alt=""
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      style={{ width: size, height: size }}
      className={`shrink-0 rounded object-cover ${className}`}
    />
  );
}

export function FileIcon({ isDir, extension, size = 18, className = "" }: FileIconProps) {
  if (isDir) {
    return (
      <Folder
        size={size}
        className={`shrink-0 fill-amber-400/90 text-amber-500 dark:fill-amber-400/80 dark:text-amber-400 ${className}`}
      />
    );
  }

  const ext = extension?.toLowerCase() ?? "";

  if (IMAGE_EXTS.has(ext)) {
    return <FileImage size={size} className={`shrink-0 text-emerald-500 ${className}`} />;
  }
  if (VIDEO_EXTS.has(ext)) {
    return <FileVideo size={size} className={`shrink-0 text-purple-500 ${className}`} />;
  }
  if (AUDIO_EXTS.has(ext)) {
    return <FileAudio size={size} className={`shrink-0 text-pink-500 ${className}`} />;
  }
  if (ARCHIVE_EXTS.has(ext)) {
    return <FileArchive size={size} className={`shrink-0 text-orange-500 ${className}`} />;
  }
  if (CODE_EXTS.has(ext)) {
    return <FileCode2 size={size} className={`shrink-0 text-sky-500 ${className}`} />;
  }
  if (SHEET_EXTS.has(ext)) {
    return <FileSpreadsheet size={size} className={`shrink-0 text-green-600 dark:text-green-400 ${className}`} />;
  }
  if (DOC_EXTS.has(ext)) {
    return <FileText size={size} className={`shrink-0 text-blue-500 ${className}`} />;
  }
  if (EXEC_EXTS.has(ext)) {
    return <AppWindow size={size} className={`shrink-0 text-indigo-500 ${className}`} />;
  }

  return <File size={size} className={`shrink-0 text-neutral-400 dark:text-neutral-500 ${className}`} />;
}
