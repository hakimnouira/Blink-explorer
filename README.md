# Blink Explorer

A blazing-fast, modern, consumer-friendly **Windows File Explorer** built with **Rust + Tauri v2 + React + TypeScript**.

## Highlights

- **Built for Speed:** Heavy work (directory scanning, natural numeric sorting, fuzzy search indexing, folder-size calculation, thumbnail decoding, and file transfers) stays in Rust with `rayon`, `tokio`, and Tauri streaming channels.
- **Smooth 60 FPS Virtualization:** Handles 50,000+ files effortlessly in both **List** and **Grid** views via `@tanstack/react-virtual`.
- **Instant Fuzzy Search (`Ctrl+K`):** Powered by `nucleo-matcher` across the current folder or entire drive in milliseconds.
- **Spacebar Quick Preview (`Space`):** Preview images, video, audio (with Range streaming), PDFs, and text/code files instantly without launching another app.
- **Everyday File Operations:** Multi-tab browsing (`Ctrl+T`, `Ctrl+W`, middle-click), custom context menu, Copy/Cut/Paste with a non-blocking background transfer queue and conflict resolution (*Replace / Skip / Keep Both*), drag-and-drop, Rename (`F2`), New Folder (`Ctrl+Shift+N`), and Properties (`Alt+Enter`).
- **Optional Background Folder Sizes & Cached Thumbnails:** Toggle folder-size calculation in the toolbar and enjoy fast cached image thumbnails via `blinkthumb://`.
- **Safe by Default:**
  - `Delete` always moves items to the **Windows Recycle Bin** (`Shift+Delete` requires explicit confirmation).
  - Reversible per-user `HKCU` **"Set Blink as Default File Manager"** toggle in Settings (`Ctrl+,`) with a one-click **"Restore Windows Explorer"** button — never replaces `explorer.exe` Desktop or Taskbar.

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl+K` | Instant fuzzy search |
| `Space` | Quick Preview selected item |
| `Ctrl+T` / `Ctrl+W` | New tab / Close tab |
| `Ctrl+L` | Edit address bar |
| `Alt+Left` / `Alt+Right` / `Alt+Up` | Back / Forward / Up one folder |
| `F5` | Refresh current folder |
| `Ctrl+C` / `Ctrl+X` / `Ctrl+V` | Copy / Cut / Paste |
| `Ctrl+A` | Select all |
| `F2` | Rename |
| `Ctrl+Shift+N` | New folder |
| `Delete` | Move to Recycle Bin |
| `Shift+Delete` | Permanent delete (with confirmation) |
| `Alt+Enter` | Properties |
| `Ctrl+,` | Settings |

## Architecture

```text
src-tauri/src/
├── fs/            # Streaming directory listing, natural sort, folder sizes, ops & transfer queue
├── search/        # Background indexer + nucleo-matcher fuzzy ranking
├── thumbnails/    # Async JPEG thumbnail generator + memory/disk LRU cache
├── watcher/       # Live folder auto-refresh via notify
├── windows_shell/ # Windows drives, Known Folders, ShellExecuteW, HKCU default handler
└── commands/      # Thin Tauri IPC command layer
src/
├── components/    # TabBar, Toolbar, Sidebar, FileListView, FileGridView, Modals
└── lib/           # Typed Tauri IPC wrappers & formatters
```

## Skins & Themes

Switch between **Blink Modern** and an authentic **Windows 11** File Explorer skin (with two-tone Fluent folder icons, Windows 11 command bar, Navigation Pane indicator, and bottom-right view switcher) in **Settings (`Ctrl+,`)**, in **Light**, **Dark**, or **System** theme.

## Performance Benchmarks (Windows Release Build)

Measured on this machine via `cargo test --release bench_50k_files_scan_sort_and_search -- --ignored --nocapture`:

| Operation (50,000 files) | Blink Explorer | Baseline | Speedup |
| --- | --- | --- | --- |
| Directory scan + natural sort | **878.27 ms** | 3,250.61 ms (`PowerShell Get-ChildItem \| Sort-Object`) | **3.70x faster** |
| Parallel natural sort (25,000 items) | **112.31 ms** | 671.37 ms (single-threaded sort) | **5.98x faster** |
| Fuzzy search query (`nucleo-matcher`) | **13.84 ms** avg | — | Instant |

## Build from Source (Windows)

### Prerequisites
- [Rust](https://www.rust-lang.org/tools/install) (stable MSVC)
- [Node.js](https://nodejs.org/) v20+
- Microsoft Visual Studio C++ Build Tools & WebView2 Runtime

### Commands
```powershell
npm install
npm run tauri dev    # Run in development mode
npm run tauri build  # Build release .msi and .exe installers
```

## License

MIT — see [LICENSE](LICENSE).
