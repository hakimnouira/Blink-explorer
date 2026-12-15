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
import type { SkinId } from "../types/explorer";

export function Win11FolderIcon({ size = 18, className = "" }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={`shrink-0 ${className}`}
      aria-hidden="true"
    >
      <path
        d="M2.5 5.5C2.5 4.39543 3.39543 3.5 4.5 3.5H8.8C9.46 3.5 10.08 3.82 10.46 4.36L11.5 5.8H19.5C20.6046 5.8 21.5 6.69543 21.5 7.8V18.5C21.5 19.6046 20.6046 20.5 19.5 20.5H4.5C3.39543 20.5 2.5 19.6046 2.5 18.5V5.5Z"
        fill="#E6A500"
      />
      <path
        d="M2.5 8.2C2.5 7.37157 3.17157 6.7 4 6.7H20C20.8284 6.7 21.5 7.37157 21.5 8.2V18.5C21.5 19.6046 20.6046 20.5 19.5 20.5H4.5C3.39543 20.5 2.5 19.6046 2.5 18.5V8.2Z"
        fill="url(#win11FolderGrad)"
      />
      <path
        d="M4 6.7H20C20.8284 6.7 21.5 7.37157 21.5 8.2V8.7C21.5 7.87157 20.8284 7.2 20 7.2H4C3.17157 7.2 2.5 7.87157 2.5 8.7V8.2C2.5 7.37157 3.17157 6.7 4 6.7Z"
        fill="#FFE680"
        fillOpacity="0.65"
      />
      <defs>
        <linearGradient id="win11FolderGrad" x1="12" y1="6.7" x2="12" y2="20.5" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFD452" />
          <stop offset="1" stopColor="#F5B014" />
        </linearGradient>
      </defs>
    </svg>
  );
}

interface FileIconProps {
  isDir: boolean;
  extension: string | null;
  size?: number;
  className?: string;
  skin?: SkinId;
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
  skin?: SkinId;
}

export function EntryThumbnail({
  path,
  isDir,
  extension,
  size,
  className = "",
  skin = "blink",
}: EntryThumbnailProps) {
  const [failed, setFailed] = useState(false);
  const ext = extension?.toLowerCase() ?? "";

  if (isDir || failed || !THUMB_EXTS.has(ext)) {
    return (
      <FileIcon
        isDir={isDir}
        extension={extension}
        size={size}
        className={className}
        skin={skin}
      />
    );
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

export function FileIcon({
  isDir,
  extension,
  size = 18,
  className = "",
  skin = "blink",
}: FileIconProps) {
  if (isDir) {
    if (skin === "win11") {
      return <Win11FolderIcon size={size} className={className} />;
    }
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
