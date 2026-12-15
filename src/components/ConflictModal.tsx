import { useState } from "react";
import { AlertCircle } from "lucide-react";
import type { ConflictResolution, TransferConflictPayload } from "../types/explorer";

interface ConflictModalProps {
  conflict: TransferConflictPayload;
  onResolve: (resolution: ConflictResolution, applyToAll: boolean) => void;
}

export function ConflictModal({ conflict, onResolve }: ConflictModalProps) {
  const [applyToAll, setApplyToAll] = useState(false);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]">
      <div className="w-full max-w-md rounded-xl border border-neutral-200 bg-white p-5 shadow-2xl dark:border-neutral-800 dark:bg-neutral-900">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400">
            <AlertCircle size={18} />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
              {conflict.isDir ? "Folder" : "File"} already exists
            </h2>
            <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">
              The destination already contains{" "}
              <strong className="text-neutral-900 dark:text-neutral-100">
                {conflict.itemName}
              </strong>
              .
            </p>
            <p className="mt-1.5 truncate text-[11px] text-neutral-400" title={conflict.destPath}>
              Destination: {conflict.destPath}
            </p>
          </div>
        </div>

        <label className="mt-4 flex cursor-pointer items-center gap-2 text-xs text-neutral-600 select-none dark:text-neutral-400">
          <input
            type="checkbox"
            checked={applyToAll}
            onChange={(e) => setApplyToAll(e.target.checked)}
            className="rounded border-neutral-300 text-blue-600 focus:ring-blue-500"
          />
          Apply this choice to all remaining conflicts
        </label>

        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={() => onResolve("cancel", false)}
            className="rounded-lg border border-neutral-200 px-3 py-1.5 text-xs font-medium text-neutral-600 hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onResolve("skip", applyToAll)}
            className="rounded-lg border border-neutral-200 px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-200 dark:hover:bg-neutral-800"
          >
            Skip
          </button>
          <button
            type="button"
            onClick={() => onResolve("keepBoth", applyToAll)}
            className="rounded-lg border border-neutral-200 px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-200 dark:hover:bg-neutral-800"
          >
            Keep Both
          </button>
          <button
            type="button"
            onClick={() => onResolve("replace", applyToAll)}
            className="rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
          >
            Replace
          </button>
        </div>
      </div>
    </div>
  );
}
