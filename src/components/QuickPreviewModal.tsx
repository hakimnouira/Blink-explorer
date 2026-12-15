import { useEffect, useState } from "react";
import { ExternalLink, Music, X } from "lucide-react";
import { formatBytes, formatDate } from "../lib/format";
import { getMediaUrl, readTextPreview } from "../lib/tauri";
import type { FileEntry, TextPreview } from "../types/explorer";
import { FileIcon } from "./FileIcon";

interface QuickPreviewModalProps {
  entry: FileEntry;
  onOpenExternal: (path: string) => void;
  onClose: () => void;
}

const IMAGE_EXTS = new Set(["png", "jpg", "jpeg", "gif", "webp", "bmp", "svg", "ico"]);
const VIDEO_EXTS = new Set(["mp4", "webm", "mkv", "mov", "avi"]);
const AUDIO_EXTS = new Set(["mp3", "wav", "ogg", "flac", "m4a", "aac"]);
const TEXT_EXTS = new Set([
  "txt",
  "md",
  "markdown",
  "log",
  "json",
  "toml",
  "yaml",
  "yml",
  "xml",
  "csv",
  "rs",
  "ts",
  "tsx",
  "js",
  "jsx",
  "py",
  "html",
  "htm",
  "css",
  "sh",
  "ps1",
  "c",
  "cpp",
  "h",
  "go",
  "java",
  "ini",
  "cfg",
  "env",
]);

export function QuickPreviewModal({
  entry,
  onOpenExternal,
  onClose,
}: QuickPreviewModalProps) {
  const ext = entry.extension?.toLowerCase() ?? "";
  const isImage = !entry.isDir && IMAGE_EXTS.has(ext);
  const isVideo = !entry.isDir && VIDEO_EXTS.has(ext);
  const isAudio = !entry.isDir && AUDIO_EXTS.has(ext);
  const isPdf = !entry.isDir && ext === "pdf";
  const isText = !entry.isDir && (TEXT_EXTS.has(ext) || !ext);

  const [textPreview, setTextPreview] = useState<TextPreview | null>(null);
  const [textError, setTextError] = useState<string | null>(null);
  const [loadingText, setLoadingText] = useState(false);

  useEffect(() => {
    if (!isText) {
      setTextPreview(null);
      setTextError(null);
      return;
    }

    let cancelled = false;
    setLoadingText(true);
    setTextError(null);

    readTextPreview(entry.path)
      .then((res) => {
        if (!cancelled) {
          setTextPreview(res);
          setLoadingText(false);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setTextError(err instanceof Error ? err.message : String(err));
          setLoadingText(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [entry.path, isText]);

  const mediaUrl = getMediaUrl(entry.path);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-6 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-2xl dark:border-neutral-800 dark:bg-neutral-900">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-neutral-200 px-4 py-3 dark:border-neutral-800">
          <div className="flex min-w-0 items-center gap-2.5">
            <FileIcon isDir={entry.isDir} extension={entry.extension} size={20} />
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                {entry.name}
              </div>
              <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                {entry.fileType}
                {!entry.isDir && ` • ${formatBytes(entry.size)}`}
                {entry.modifiedMs ? ` • Modified ${formatDate(entry.modifiedMs)}` : ""}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {!entry.isDir && (
              <button
                type="button"
                onClick={() => onOpenExternal(entry.path)}
                className="flex items-center gap-1.5 rounded-lg border border-neutral-200 px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-200 dark:hover:bg-neutral-800"
              >
                <ExternalLink size={13} />
                <span>Open</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              title="Close (Space / Esc)"
              className="rounded-lg p-1.5 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700 dark:hover:bg-neutral-800 dark:hover:text-neutral-200"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex min-h-[260px] flex-1 items-center justify-center overflow-auto bg-neutral-50 p-4 dark:bg-neutral-950">
          {isImage ? (
            <img
              src={mediaUrl}
              alt={entry.name}
              className="max-h-[70vh] max-w-full rounded-lg object-contain shadow-sm"
            />
          ) : isVideo ? (
            <video
              key={entry.path}
              controls
              autoPlay
              src={mediaUrl}
              className="max-h-[70vh] w-full rounded-lg bg-black"
            />
          ) : isAudio ? (
            <div className="flex w-full max-w-md flex-col items-center gap-4 rounded-xl border border-neutral-200 bg-white p-6 shadow-sm dark:border-neutral-800 dark:bg-neutral-900">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-pink-500/15 text-pink-500">
                <Music size={30} />
              </div>
              <div className="text-center text-xs font-medium text-neutral-700 dark:text-neutral-300">
                {entry.name}
              </div>
              <audio key={entry.path} controls autoPlay src={mediaUrl} className="w-full" />
            </div>
          ) : isPdf ? (
            <iframe
              title={entry.name}
              src={mediaUrl}
              className="h-[72vh] w-full rounded-lg border border-neutral-200 bg-white dark:border-neutral-800"
            />
          ) : isText ? (
            loadingText ? (
              <div className="text-xs text-neutral-500">Loading preview...</div>
            ) : textError ? (
              <div className="text-xs text-red-500">{textError}</div>
            ) : textPreview?.isBinary ? (
              <div className="flex flex-col items-center gap-3 text-center">
                <FileIcon isDir={entry.isDir} extension={entry.extension} size={48} />
                <p className="text-xs text-neutral-500">
                  Binary file ({formatBytes(entry.size)}) — no text preview available.
                </p>
              </div>
            ) : (
              <div className="h-[68vh] w-full overflow-auto rounded-xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
                {textPreview?.truncated && (
                  <div className="mb-3 rounded-md bg-amber-50 px-3 py-1.5 text-[11px] text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
                    Showing first 256 KB of {formatBytes(textPreview.totalBytes)}.
                  </div>
                )}
                <pre className="font-mono text-xs leading-relaxed whitespace-pre-wrap break-words text-neutral-800 dark:text-neutral-200">
                  {textPreview?.content ?? ""}
                </pre>
              </div>
            )
          ) : (
            <div className="flex flex-col items-center gap-3 text-center">
              <FileIcon isDir={entry.isDir} extension={entry.extension} size={52} />
              <div className="text-sm font-medium text-neutral-800 dark:text-neutral-200">
                {entry.name}
              </div>
              <div className="text-xs text-neutral-500">
                {entry.fileType}
                {!entry.isDir && ` • ${formatBytes(entry.size)}`}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
