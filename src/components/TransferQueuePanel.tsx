import { CheckCircle2, X, XCircle } from "lucide-react";
import { formatBytes } from "../lib/format";
import type { TransferProgressPayload } from "../types/explorer";

interface TransferQueuePanelProps {
  jobs: TransferProgressPayload[];
  onCancel: (jobId: string) => void;
  onDismiss: (jobId: string) => void;
}

export function TransferQueuePanel({
  jobs,
  onCancel,
  onDismiss,
}: TransferQueuePanelProps) {
  if (jobs.length === 0) return null;

  return (
    <div className="fixed right-4 bottom-9 z-40 flex w-80 flex-col gap-2">
      {jobs.map((job) => {
        const isFinished =
          job.status === "done" ||
          job.status === "cancelled" ||
          job.status === "error";
        const pct =
          job.bytesTotal > 0
            ? Math.min(100, Math.round((job.bytesDone / job.bytesTotal) * 100))
            : job.itemsTotal > 0
              ? Math.min(100, Math.round((job.itemsDone / job.itemsTotal) * 100))
              : job.status === "done"
                ? 100
                : 0;

        return (
          <div
            key={job.jobId}
            className="rounded-xl border border-neutral-200 bg-white/95 p-3 shadow-xl backdrop-blur-md dark:border-neutral-700 dark:bg-neutral-900/95"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2 text-xs font-medium text-neutral-900 dark:text-neutral-100">
                {job.status === "done" && (
                  <CheckCircle2 size={14} className="shrink-0 text-emerald-500" />
                )}
                {job.status === "error" && (
                  <XCircle size={14} className="shrink-0 text-red-500" />
                )}
                <span className="truncate">
                  {job.operation === "copy" ? "Copying" : "Moving"}
                  {job.currentItem ? `: ${job.currentItem}` : "..."}
                </span>
              </div>

              {isFinished ? (
                <button
                  type="button"
                  onClick={() => onDismiss(job.jobId)}
                  className="rounded p-0.5 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700 dark:hover:bg-neutral-800 dark:hover:text-neutral-200"
                >
                  <X size={13} />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onCancel(job.jobId)}
                  className="rounded px-1.5 py-0.5 text-[11px] text-neutral-500 hover:bg-neutral-100 hover:text-neutral-800 dark:hover:bg-neutral-800 dark:hover:text-neutral-200"
                >
                  Cancel
                </button>
              )}
            </div>

            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800">
              <div
                className={`h-full rounded-full transition-all ${
                  job.status === "error"
                    ? "bg-red-500"
                    : job.status === "done"
                      ? "bg-emerald-500"
                      : "bg-blue-500"
                }`}
                style={{ width: `${pct}%` }}
              />
            </div>

            <div className="mt-1.5 flex items-center justify-between text-[11px] text-neutral-500 dark:text-neutral-400">
              <span>
                {job.itemsDone}/{job.itemsTotal} items
              </span>
              <span>
                {job.status === "error"
                  ? job.error ?? "Failed"
                  : job.status === "cancelled"
                    ? "Cancelled"
                    : job.status === "waiting_conflict"
                      ? "Waiting for choice..."
                      : job.bytesTotal > 0
                        ? `${formatBytes(job.bytesDone)} / ${formatBytes(job.bytesTotal)}`
                        : `${pct}%`}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
