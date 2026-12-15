import { X } from "lucide-react";
import { formatBytes, formatDate } from "../lib/format";
import type { ItemProperties } from "../types/explorer";
import { FileIcon } from "./FileIcon";

interface PropertiesModalProps {
  properties: ItemProperties | null;
  loading: boolean;
  error: string | null;
  onClose: () => void;
}

export function PropertiesModal({
  properties,
  loading,
  error,
  onClose,
}: PropertiesModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-xl border border-neutral-200 bg-white p-5 shadow-2xl dark:border-neutral-800 dark:bg-neutral-900">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
            Properties
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700 dark:hover:bg-neutral-800 dark:hover:text-neutral-200"
          >
            <X size={15} />
          </button>
        </div>

        {loading ? (
          <div className="py-8 text-center text-xs text-neutral-500">
            Calculating properties...
          </div>
        ) : error ? (
          <div className="py-4 text-xs text-red-600 dark:text-red-400">{error}</div>
        ) : properties ? (
          <div className="space-y-4 text-xs">
            <div className="flex items-center gap-3 border-b border-neutral-200 pb-3 dark:border-neutral-800">
              <FileIcon
                isDir={properties.isDir}
                extension={
                  properties.name.includes(".")
                    ? properties.name.split(".").pop() ?? null
                    : null
                }
                size={32}
              />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                  {properties.name}
                </div>
                <div className="text-neutral-500 dark:text-neutral-400">
                  {properties.fileType}
                </div>
              </div>
            </div>

            <dl className="grid grid-cols-[100px_1fr] gap-y-2.5">
              <dt className="text-neutral-500 dark:text-neutral-400">Location</dt>
              <dd className="break-all text-neutral-800 dark:text-neutral-200">
                {properties.path}
              </dd>

              <dt className="text-neutral-500 dark:text-neutral-400">Size</dt>
              <dd className="text-neutral-800 dark:text-neutral-200">
                {formatBytes(properties.size)} ({properties.size.toLocaleString()} bytes)
              </dd>

              {properties.isDir && (
                <>
                  <dt className="text-neutral-500 dark:text-neutral-400">Contains</dt>
                  <dd className="text-neutral-800 dark:text-neutral-200">
                    {properties.itemCount ?? 0} files, {properties.folderCount ?? 0} folders
                  </dd>
                </>
              )}

              <dt className="text-neutral-500 dark:text-neutral-400">Created</dt>
              <dd className="text-neutral-800 dark:text-neutral-200">
                {formatDate(properties.createdMs)}
              </dd>

              <dt className="text-neutral-500 dark:text-neutral-400">Modified</dt>
              <dd className="text-neutral-800 dark:text-neutral-200">
                {formatDate(properties.modifiedMs)}
              </dd>

              <dt className="text-neutral-500 dark:text-neutral-400">Accessed</dt>
              <dd className="text-neutral-800 dark:text-neutral-200">
                {formatDate(properties.accessedMs)}
              </dd>

              <dt className="text-neutral-500 dark:text-neutral-400">Attributes</dt>
              <dd className="flex flex-wrap gap-1.5">
                {properties.isReadonly && (
                  <span className="rounded bg-neutral-100 px-1.5 py-0.5 text-[11px] dark:bg-neutral-800">
                    Read-only
                  </span>
                )}
                {properties.isHidden && (
                  <span className="rounded bg-neutral-100 px-1.5 py-0.5 text-[11px] dark:bg-neutral-800">
                    Hidden
                  </span>
                )}
                {properties.isSystem && (
                  <span className="rounded bg-neutral-100 px-1.5 py-0.5 text-[11px] dark:bg-neutral-800">
                    System
                  </span>
                )}
                {properties.isSymlink && (
                  <span className="rounded bg-neutral-100 px-1.5 py-0.5 text-[11px] dark:bg-neutral-800">
                    Symlink
                  </span>
                )}
                {!properties.isReadonly &&
                  !properties.isHidden &&
                  !properties.isSystem &&
                  !properties.isSymlink && (
                    <span className="text-neutral-400">None</span>
                  )}
              </dd>
            </dl>
          </div>
        ) : null}

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
          >
            OK
          </button>
        </div>
      </div>
    </div>
  );
}
