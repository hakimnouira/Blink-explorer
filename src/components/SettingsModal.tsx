import { useEffect, useState } from "react";
import { CheckCircle2, LayoutGrid, List, Monitor, Moon, ShieldCheck, Sun, X } from "lucide-react";
import {
  getDefaultFileManagerStatus,
  restoreWindowsExplorer,
  setAsDefaultFileManager,
} from "../lib/tauri";
import type {
  AppSettings,
  DefaultFileManagerStatus,
  SkinId,
  ThemeMode,
  ViewMode,
} from "../types/explorer";

interface SettingsModalProps {
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onClose: () => void;
}

export function SettingsModal({
  settings,
  onUpdateSettings,
  onClose,
}: SettingsModalProps) {
  const [defaultStatus, setDefaultStatus] =
    useState<DefaultFileManagerStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  useEffect(() => {
    getDefaultFileManagerStatus()
      .then(setDefaultStatus)
      .catch(() => {});
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const handleSetDefault = async () => {
    setBusy(true);
    setStatusMessage(null);
    try {
      const updated = await setAsDefaultFileManager();
      setDefaultStatus(updated);
      setStatusMessage({
        type: "ok",
        text: "Blink Explorer is now your per-user default folder handler.",
      });
    } catch (err: unknown) {
      setStatusMessage({
        type: "err",
        text: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setBusy(false);
    }
  };

  const handleRestoreExplorer = async () => {
    setBusy(true);
    setStatusMessage(null);
    try {
      const updated = await restoreWindowsExplorer();
      setDefaultStatus(updated);
      setStatusMessage({
        type: "ok",
        text: "Restored Windows Explorer as the default folder handler.",
      });
    } catch (err: unknown) {
      setStatusMessage({
        type: "err",
        text: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setBusy(false);
    }
  };

  const themeOptions: { value: ThemeMode; label: string; icon: React.ReactNode }[] = [
    { value: "system", label: "System", icon: <Monitor size={14} /> },
    { value: "light", label: "Light", icon: <Sun size={14} /> },
    { value: "dark", label: "Dark", icon: <Moon size={14} /> },
  ];

  const viewOptions: { value: ViewMode; label: string; icon: React.ReactNode }[] = [
    { value: "list", label: "List", icon: <List size={14} /> },
    { value: "grid", label: "Grid", icon: <LayoutGrid size={14} /> },
  ];

  const skinOptions: { value: SkinId; title: string; desc: string }[] = [
    {
      value: "blink",
      title: "Blink Modern",
      desc: "Clean, minimal single-toolbar design",
    },
    {
      value: "win11",
      title: "Windows 11",
      desc: "Authentic Windows 11 look & command bar",
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-2xl dark:border-neutral-800 dark:bg-neutral-900">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-3.5 dark:border-neutral-800">
          <h2 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
            Settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700 dark:hover:bg-neutral-800 dark:hover:text-neutral-200"
          >
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-5 p-5 text-xs">
          {/* Appearance */}
          <section className="space-y-2">
            <div className="text-[11px] font-semibold tracking-wider text-neutral-500 uppercase dark:text-neutral-400">
              Appearance
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {skinOptions.map((opt) => {
                const active = settings.skin === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onUpdateSettings({ skin: opt.value })}
                    className={`flex flex-col items-start rounded-xl border p-3 text-left transition-all ${
                      active
                        ? "border-blue-500 bg-blue-500/10 ring-1 ring-blue-500"
                        : "border-neutral-200 bg-neutral-50/60 hover:bg-neutral-100 dark:border-neutral-800 dark:bg-neutral-950/50 dark:hover:bg-neutral-800/60"
                    }`}
                  >
                    <div className="flex w-full items-center justify-between">
                      <span className="font-semibold text-neutral-900 dark:text-neutral-100">
                        {opt.title}
                      </span>
                      {active && (
                        <CheckCircle2 size={14} className="text-blue-500" />
                      )}
                    </div>
                    <span className="mt-1 text-[11px] text-neutral-500 dark:text-neutral-400">
                      {opt.desc}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="flex items-center justify-between rounded-xl border border-neutral-200 bg-neutral-50/60 p-3 dark:border-neutral-800 dark:bg-neutral-950/50">
              <div>
                <div className="font-medium text-neutral-900 dark:text-neutral-100">
                  Theme
                </div>
                <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                  Match Windows or pick Light / Dark mode
                </div>
              </div>
              <div className="flex rounded-lg border border-neutral-200 bg-neutral-100 p-0.5 dark:border-neutral-700 dark:bg-neutral-800">
                {themeOptions.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onUpdateSettings({ theme: opt.value })}
                    className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                      settings.theme === opt.value
                        ? "bg-white text-neutral-900 shadow-xs dark:bg-neutral-900 dark:text-neutral-100"
                        : "text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-200"
                    }`}
                  >
                    {opt.icon}
                    <span>{opt.label}</span>
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* Browsing */}
          <section className="space-y-2">
            <div className="text-[11px] font-semibold tracking-wider text-neutral-500 uppercase dark:text-neutral-400">
              Browsing
            </div>

            <div className="divide-y divide-neutral-200 rounded-xl border border-neutral-200 bg-neutral-50/60 dark:divide-neutral-800 dark:border-neutral-800 dark:bg-neutral-950/50">
              <div className="flex items-center justify-between p-3">
                <div>
                  <div className="font-medium text-neutral-900 dark:text-neutral-100">
                    Default view
                  </div>
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    Used when opening new tabs
                  </div>
                </div>
                <div className="flex rounded-lg border border-neutral-200 bg-neutral-100 p-0.5 dark:border-neutral-700 dark:bg-neutral-800">
                  {viewOptions.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => onUpdateSettings({ defaultView: opt.value })}
                      className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                        settings.defaultView === opt.value
                          ? "bg-white text-neutral-900 shadow-xs dark:bg-neutral-900 dark:text-neutral-100"
                          : "text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-200"
                      }`}
                    >
                      {opt.icon}
                      <span>{opt.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex cursor-pointer items-center justify-between p-3">
                <div>
                  <div className="font-medium text-neutral-900 dark:text-neutral-100">
                    Show hidden & system files
                  </div>
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    Display dotfiles and hidden Windows attributes
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.showHidden}
                  onChange={(e) =>
                    onUpdateSettings({ showHidden: e.target.checked })
                  }
                  className="h-4 w-4 rounded border-neutral-300 text-blue-600 focus:ring-blue-500"
                />
              </label>

              <label className="flex cursor-pointer items-center justify-between p-3">
                <div>
                  <div className="font-medium text-neutral-900 dark:text-neutral-100">
                    Calculate folder sizes in background
                  </div>
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    Shows folder sizes in List view
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.showFolderSizes}
                  onChange={(e) =>
                    onUpdateSettings({ showFolderSizes: e.target.checked })
                  }
                  className="h-4 w-4 rounded border-neutral-300 text-blue-600 focus:ring-blue-500"
                />
              </label>
            </div>
          </section>

          {/* Windows Integration */}
          <section className="space-y-2">
            <div className="text-[11px] font-semibold tracking-wider text-neutral-500 uppercase dark:text-neutral-400">
              Windows Integration
            </div>

            <div className="rounded-xl border border-neutral-200 bg-neutral-50/60 p-3.5 dark:border-neutral-800 dark:bg-neutral-950/50">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 font-medium text-neutral-900 dark:text-neutral-100">
                    <span>Default File Manager</span>
                    {defaultStatus?.isDefault && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                        <CheckCircle2 size={11} />
                        Active
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] leading-relaxed text-neutral-500 dark:text-neutral-400">
                    Uses safe per-user <code className="font-mono">HKCU</code>{" "}
                    folder handler keys only — never replaces{" "}
                    <code className="font-mono">explorer.exe</code> Desktop or
                    Taskbar.
                  </p>
                </div>
                <ShieldCheck size={18} className="shrink-0 text-blue-500" />
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busy || Boolean(defaultStatus?.isDefault)}
                  onClick={() => void handleSetDefault()}
                  className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  Set Blink as Default File Manager
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleRestoreExplorer()}
                  className="rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-100 disabled:opacity-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200 dark:hover:bg-neutral-800"
                >
                  Restore Windows Explorer
                </button>
              </div>

              {statusMessage && (
                <p
                  className={`mt-2.5 text-[11px] ${
                    statusMessage.type === "ok"
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-red-600 dark:text-red-400"
                  }`}
                >
                  {statusMessage.text}
                </p>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
