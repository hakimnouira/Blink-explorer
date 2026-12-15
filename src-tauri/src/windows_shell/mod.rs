use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DriveInfo {
    pub letter: String,
    pub path: String,
    pub label: String,
    pub file_system: String,
    pub drive_type: String,
    pub total_bytes: u64,
    pub free_bytes: u64,
    pub used_bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct QuickAccessItem {
    pub id: String,
    pub name: String,
    pub path: String,
    pub icon: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DefaultFileManagerStatus {
    pub is_default: bool,
    pub executable_path: String,
    pub registered_command: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SevenZipStatus {
    pub installed: bool,
    pub gui_exe: Option<String>,
    pub fm_exe: Option<String>,
}

pub fn format_handler_command(exe_path: &str) -> String {
    format!("\"{exe_path}\" \"%1\"")
}

pub fn command_matches_exe(registered: &str, exe_path: &str) -> bool {
    let reg_lower = registered.trim().to_ascii_lowercase();
    let exe_lower = exe_path.trim().to_ascii_lowercase();
    !exe_lower.is_empty() && reg_lower.contains(&exe_lower)
}

#[cfg(windows)]
mod win {
    use super::{DriveInfo, QuickAccessItem};
    use std::ffi::OsString;
    use std::os::windows::ffi::{OsStrExt, OsStringExt};
    use std::path::Path;
    use windows::core::{GUID, PCWSTR};
    use windows::Win32::Storage::FileSystem::{
        GetDiskFreeSpaceExW, GetDriveTypeW, GetLogicalDriveStringsW, GetVolumeInformationW,
    };
    use windows::Win32::System::Com::CoTaskMemFree;
    use windows::Win32::UI::Shell::{
        FOLDERID_Desktop, FOLDERID_Documents, FOLDERID_Downloads, FOLDERID_Music,
        FOLDERID_Pictures, FOLDERID_Videos, SHGetKnownFolderPath, ShellExecuteW,
        KNOWN_FOLDER_FLAG,
    };
    use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;

    const DRIVE_REMOVABLE: u32 = 2;
    const DRIVE_FIXED: u32 = 3;
    const DRIVE_REMOTE: u32 = 4;
    const DRIVE_CDROM: u32 = 5;
    const DRIVE_RAMDISK: u32 = 6;

    fn to_wide_null(s: &str) -> Vec<u16> {
        OsString::from(s)
            .encode_wide()
            .chain(std::iter::once(0))
            .collect()
    }

    fn utf16_z_to_string(buf: &[u16]) -> String {
        let len = buf.iter().position(|&c| c == 0).unwrap_or(buf.len());
        OsString::from_wide(&buf[..len])
            .to_string_lossy()
            .into_owned()
    }

    pub fn get_drives() -> Vec<DriveInfo> {
        let mut buf = vec![0u16; 512];
        let len = unsafe { GetLogicalDriveStringsW(Some(&mut buf)) } as usize;
        if len == 0 {
            return Vec::new();
        }

        let slice = &buf[..len.min(buf.len())];
        let mut drives = Vec::new();
        let mut start = 0;

        while start < slice.len() {
            let end = slice[start..]
                .iter()
                .position(|&c| c == 0)
                .map(|p| start + p)
                .unwrap_or(slice.len());
            if end == start {
                break;
            }

            let root = OsString::from_wide(&slice[start..end])
                .to_string_lossy()
                .into_owned();
            start = end + 1;

            let wide_root = to_wide_null(&root);
            let drive_type_code = unsafe { GetDriveTypeW(PCWSTR(wide_root.as_ptr())) };
            let drive_type = match drive_type_code {
                DRIVE_FIXED => "Fixed",
                DRIVE_REMOVABLE => "Removable",
                DRIVE_REMOTE => "Network",
                DRIVE_CDROM => "Optical",
                DRIVE_RAMDISK => "RAM Disk",
                _ => "Unknown",
            }
            .to_string();

            let mut total_bytes: u64 = 0;
            let mut free_bytes: u64 = 0;
            let space_ok = unsafe {
                GetDiskFreeSpaceExW(
                    PCWSTR(wide_root.as_ptr()),
                    None,
                    Some(&mut total_bytes),
                    Some(&mut free_bytes),
                )
            }
            .is_ok();

            if !space_ok {
                continue;
            }

            let mut vol_name = [0u16; 260];
            let mut fs_name = [0u16; 64];
            let vol_ok = unsafe {
                GetVolumeInformationW(
                    PCWSTR(wide_root.as_ptr()),
                    Some(&mut vol_name),
                    None,
                    None,
                    None,
                    Some(&mut fs_name),
                )
            }
            .is_ok();

            let label = if vol_ok {
                let parsed = utf16_z_to_string(&vol_name);
                if parsed.is_empty() {
                    "Local Disk".to_string()
                } else {
                    parsed
                }
            } else {
                "Local Disk".to_string()
            };

            let file_system = if vol_ok {
                utf16_z_to_string(&fs_name)
            } else {
                String::new()
            };

            let letter = root.chars().next().map(|c| c.to_string()).unwrap_or_default();
            let used_bytes = total_bytes.saturating_sub(free_bytes);

            drives.push(DriveInfo {
                letter,
                path: root,
                label,
                file_system,
                drive_type,
                total_bytes,
                free_bytes,
                used_bytes,
            });
        }

        drives
    }

    fn resolve_known_folder(folder_id: &GUID) -> Option<String> {
        let pwstr = unsafe { SHGetKnownFolderPath(folder_id, KNOWN_FOLDER_FLAG(0), None) }.ok()?;
        let path_str = unsafe { pwstr.to_string() }.ok();
        unsafe { CoTaskMemFree(Some(pwstr.as_ptr() as *const _)) };
        path_str.filter(|p| Path::new(p).exists())
    }

    pub fn get_quick_access() -> Vec<QuickAccessItem> {
        let specs: [(&str, &str, &str, &GUID); 6] = [
            ("desktop", "Desktop", "monitor", &FOLDERID_Desktop),
            ("downloads", "Downloads", "download", &FOLDERID_Downloads),
            ("documents", "Documents", "file-text", &FOLDERID_Documents),
            ("pictures", "Pictures", "image", &FOLDERID_Pictures),
            ("music", "Music", "music", &FOLDERID_Music),
            ("videos", "Videos", "video", &FOLDERID_Videos),
        ];

        specs
            .into_iter()
            .filter_map(|(id, name, icon, guid)| {
                resolve_known_folder(guid).map(|path| QuickAccessItem {
                    id: id.to_string(),
                    name: name.to_string(),
                    path,
                    icon: icon.to_string(),
                })
            })
            .collect()
    }

    pub fn open_with_default_app(path: &str) -> Result<(), String> {
        if !Path::new(path).exists() {
            return Err(format!("Path does not exist: {path}"));
        }

        let verb = to_wide_null("open");
        let target = to_wide_null(path);

        let res = unsafe {
            ShellExecuteW(
                None,
                PCWSTR(verb.as_ptr()),
                PCWSTR(target.as_ptr()),
                None,
                None,
                SW_SHOWNORMAL,
            )
        };

        if (res.0 as isize) <= 32 {
            return Err(format!(
                "Failed to open \"{path}\" (ShellExecuteW code {})",
                res.0 as isize
            ));
        }

        Ok(())
    }

    pub fn open_in_windows_explorer(path: &str) -> Result<(), String> {
        use std::os::windows::process::CommandExt;
        use std::process::Command;

        if !Path::new(path).exists() {
            return Err(format!("Path does not exist: {path}"));
        }

        let arg = format!("/select,\"{path}\"");
        Command::new("explorer.exe")
            .raw_arg(arg)
            .spawn()
            .map_err(|e| format!("Failed to launch Windows Explorer: {e}"))?;

        Ok(())
    }

    const SUBKEYS: [&str; 2] = [
        r"Software\Classes\Directory\shell\open",
        r"Software\Classes\Folder\shell\open",
    ];

    fn current_exe_str() -> String {
        std::env::current_exe()
            .map(|p| p.to_string_lossy().into_owned())
            .unwrap_or_default()
    }

    pub fn get_default_file_manager_status() -> super::DefaultFileManagerStatus {
        use winreg::enums::HKEY_CURRENT_USER;
        use winreg::RegKey;

        let exe = current_exe_str();
        let hkcu = RegKey::predef(HKEY_CURRENT_USER);
        let cmd_key = format!(r"{}\command", SUBKEYS[0]);
        let registered: Option<String> = hkcu
            .open_subkey(&cmd_key)
            .ok()
            .and_then(|k| k.get_value::<String, _>("").ok());

        let is_default = registered
            .as_deref()
            .is_some_and(|reg| super::command_matches_exe(reg, &exe));

        super::DefaultFileManagerStatus {
            is_default,
            executable_path: exe,
            registered_command: registered,
        }
    }

    pub fn set_as_default_file_manager() -> Result<super::DefaultFileManagerStatus, String> {
        use winreg::enums::HKEY_CURRENT_USER;
        use winreg::RegKey;

        let exe = current_exe_str();
        if exe.is_empty() {
            return Err("Could not determine current executable path".to_string());
        }
        let command = super::format_handler_command(&exe);
        let hkcu = RegKey::predef(HKEY_CURRENT_USER);

        for base in SUBKEYS {
            let cmd_path = format!(r"{base}\command");
            let (key, _) = hkcu
                .create_subkey(&cmd_path)
                .map_err(|e| format!("Failed to write HKCU\\{cmd_path}: {e}"))?;
            key.set_value("", &command)
                .map_err(|e| format!("Failed to set default command: {e}"))?;
            key.set_value("DelegateExecute", &"")
                .map_err(|e| format!("Failed to set DelegateExecute: {e}"))?;
        }

        Ok(get_default_file_manager_status())
    }


    pub fn restore_windows_explorer() -> Result<super::DefaultFileManagerStatus, String> {
        use std::io::ErrorKind;
        use winreg::enums::HKEY_CURRENT_USER;
        use winreg::RegKey;

        let hkcu = RegKey::predef(HKEY_CURRENT_USER);
        for base in SUBKEYS {
            if let Err(err) = hkcu.delete_subkey_all(base) {
                if err.kind() != ErrorKind::NotFound {
                    return Err(format!("Failed to remove HKCU\\{base}: {err}"));
                }
            }
        }

        Ok(get_default_file_manager_status())
    }

    pub fn get_seven_zip_status() -> super::SevenZipStatus {
        use std::path::PathBuf;
        use winreg::enums::{HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE};
        use winreg::RegKey;

        let mut dirs: Vec<PathBuf> = Vec::new();
        for hive in [HKEY_LOCAL_MACHINE, HKEY_CURRENT_USER] {
            if let Ok(key) = RegKey::predef(hive).open_subkey(r"SOFTWARE\7-Zip") {
                for val_name in ["Path", "Path64"] {
                    if let Ok(p) = key.get_value::<String, _>(val_name) {
                        dirs.push(PathBuf::from(p));
                    }
                }
            }
        }
        dirs.push(PathBuf::from(r"C:\Program Files\7-Zip"));
        dirs.push(PathBuf::from(r"D:\Program Files\7-Zip"));
        dirs.push(PathBuf::from(r"C:\Program Files (x86)\7-Zip"));

        for dir in dirs {
            let gui = dir.join("7zG.exe");
            let fm = dir.join("7zFM.exe");
            if gui.exists() || fm.exists() {
                return super::SevenZipStatus {
                    installed: true,
                    gui_exe: gui.exists().then(|| gui.to_string_lossy().into_owned()),
                    fm_exe: fm.exists().then(|| fm.to_string_lossy().into_owned()),
                };
            }
        }

        super::SevenZipStatus {
            installed: false,
            gui_exe: None,
            fm_exe: None,
        }
    }

    pub fn run_seven_zip(action: &str, paths: &[String]) -> Result<(), String> {
        use std::path::PathBuf;
        use std::process::Command;

        if paths.is_empty() {
            return Err("No items selected".to_string());
        }
        let status = get_seven_zip_status();
        if !status.installed {
            return Err("7-Zip is not installed on this system".to_string());
        }

        let first = Path::new(&paths[0]);
        let parent = first
            .parent()
            .map(|p| p.to_path_buf())
            .unwrap_or_else(|| PathBuf::from("."));
        let stem = first
            .file_stem()
            .or_else(|| first.file_name())
            .map(|s| s.to_string_lossy().into_owned())
            .unwrap_or_else(|| "Archive".to_string());

        if action == "open_archive" {
            let fm = status
                .fm_exe
                .ok_or_else(|| "7zFM.exe not found".to_string())?;
            Command::new(fm)
                .arg(&paths[0])
                .spawn()
                .map_err(|e| format!("Failed to launch 7-Zip File Manager: {e}"))?;
            return Ok(());
        }

        let gui = status
            .gui_exe
            .ok_or_else(|| "7zG.exe not found".to_string())?;
        let mut cmd = Command::new(gui);

        match action {
            "extract_here" => {
                cmd.arg("x")
                    .arg(&paths[0])
                    .arg(format!("-o{}", parent.display()));
            }
            "extract_to_folder" => {
                let target_dir = parent.join(&stem);
                cmd.arg("x")
                    .arg(&paths[0])
                    .arg(format!("-o{}", target_dir.display()));
            }
            "extract_dialog" => {
                cmd.arg("x")
                    .arg("-ad")
                    .arg(&paths[0])
                    .arg(format!("-o{}", parent.display()));
            }
            "add_to_zip" => {
                let archive = parent.join(format!("{stem}.zip"));
                cmd.arg("a").arg("-tzip").arg(archive).args(paths);
            }
            "add_to_7z" => {
                let archive = parent.join(format!("{stem}.7z"));
                cmd.arg("a").arg("-t7z").arg(archive).args(paths);
            }
            "add_dialog" => {
                let archive = parent.join(format!("{stem}.7z"));
                cmd.arg("a").arg("-ad").arg(archive).args(paths);
            }
            other => return Err(format!("Unknown 7-Zip action: {other}")),
        }

        cmd.spawn()
            .map_err(|e| format!("Failed to launch 7-Zip: {e}"))?;
        Ok(())
    }

    pub fn open_in_terminal(dir_path: &str) -> Result<(), String> {
        use std::process::Command;

        if !Path::new(dir_path).is_dir() {
            return Err(format!("Folder does not exist: {dir_path}"));
        }

        if Command::new("wt.exe").arg("-d").arg(dir_path).spawn().is_ok() {
            return Ok(());
        }

        let escaped = dir_path.replace('\'', "''");
        Command::new("powershell.exe")
            .args([
                "-NoExit",
                "-Command",
                &format!("Set-Location -LiteralPath '{escaped}'"),
            ])
            .spawn()
            .map_err(|e| format!("Failed to launch Terminal: {e}"))?;
        Ok(())
    }

    pub fn show_native_context_menu(
        hwnd_raw: isize,
        paths: &[String],
    ) -> Result<(), String> {
        use windows::core::{PCSTR, PCWSTR};
        use windows::Win32::Foundation::{HWND, POINT};
        use windows::Win32::System::Com::{
            CoInitializeEx, CoTaskMemFree, CoUninitialize, COINIT_APARTMENTTHREADED,
        };
        use windows::Win32::UI::Shell::Common::ITEMIDLIST;
        use windows::Win32::UI::Shell::{
            IContextMenu, IShellFolder, SHBindToParent, SHParseDisplayName, CMF_NORMAL,
            CMINVOKECOMMANDINFO,
        };
        use windows::Win32::UI::WindowsAndMessaging::{
            CreatePopupMenu, DestroyMenu, GetCursorPos, SetForegroundWindow, TrackPopupMenuEx,
            SW_SHOWNORMAL, TPM_RETURNCMD, TPM_RIGHTBUTTON,
        };

        if paths.is_empty() {
            return Err("No items provided for context menu".to_string());
        }

        unsafe {
            let _ = CoInitializeEx(None, COINIT_APARTMENTTHREADED);
        }

        struct ComGuard;
        impl Drop for ComGuard {
            fn drop(&mut self) {
                unsafe { CoUninitialize() };
            }
        }
        let _com = ComGuard;

        let mut abs_pidls: Vec<*mut ITEMIDLIST> = Vec::with_capacity(paths.len());
        for p in paths {
            let wide = to_wide_null(p);
            let mut pidl: *mut ITEMIDLIST = std::ptr::null_mut();
            let hr = unsafe {
                SHParseDisplayName(PCWSTR(wide.as_ptr()), None, &mut pidl, 0, None)
            };
            if hr.is_ok() && !pidl.is_null() {
                abs_pidls.push(pidl);
            }
        }

        if abs_pidls.is_empty() {
            return Err("Could not resolve shell items".to_string());
        }

        struct PidlGuard(Vec<*mut ITEMIDLIST>);
        impl Drop for PidlGuard {
            fn drop(&mut self) {
                for pidl in &self.0 {
                    unsafe { CoTaskMemFree(Some(*pidl as *const _)) };
                }
            }
        }
        let _pidl_guard = PidlGuard(abs_pidls.clone());

        let mut parent_folder: Option<IShellFolder> = None;
        let mut child_pidls: Vec<*const ITEMIDLIST> = Vec::with_capacity(abs_pidls.len());

        for &pidl in &abs_pidls {
            let mut child: *mut ITEMIDLIST = std::ptr::null_mut();
            let folder: IShellFolder = unsafe { SHBindToParent(pidl, Some(&mut child)) }
                .map_err(|e| format!("SHBindToParent failed: {e}"))?;
            if parent_folder.is_none() {
                parent_folder = Some(folder);
            }
            if !child.is_null() {
                child_pidls.push(child as *const ITEMIDLIST);
            }
        }

        let folder = parent_folder.ok_or_else(|| "Missing parent shell folder".to_string())?;
        let hwnd = HWND(hwnd_raw as *mut _);

        let context_menu: IContextMenu = unsafe {
            folder
                .GetUIObjectOf(hwnd, &child_pidls, None)
                .map_err(|e| format!("GetUIObjectOf(IContextMenu) failed: {e}"))?
        };

        let hmenu = unsafe { CreatePopupMenu() }
            .map_err(|e| format!("CreatePopupMenu failed: {e}"))?;

        let query_res = unsafe { context_menu.QueryContextMenu(hmenu, 0, 1, 0x7FFF, CMF_NORMAL) };
        if query_res.is_err() {
            unsafe {
                let _ = DestroyMenu(hmenu);
            }
            return Err("QueryContextMenu failed".to_string());
        }

        let mut pt = POINT::default();
        unsafe {
            let _ = GetCursorPos(&mut pt);
            let _ = SetForegroundWindow(hwnd);
        }

        let cmd = unsafe {
            TrackPopupMenuEx(
                hmenu,
                (TPM_RETURNCMD | TPM_RIGHTBUTTON).0,
                pt.x,
                pt.y,
                hwnd,
                None,
            )
        };

        if cmd.0 > 0 {
            let verb_id = (cmd.0 - 1) as usize;
            let info = CMINVOKECOMMANDINFO {
                cbSize: std::mem::size_of::<CMINVOKECOMMANDINFO>() as u32,
                fMask: 0,
                hwnd,
                lpVerb: PCSTR(verb_id as *const u8),
                lpParameters: PCSTR::null(),
                lpDirectory: PCSTR::null(),
                nShow: SW_SHOWNORMAL.0,
                dwHotKey: 0,
                hIcon: Default::default(),
            };
            unsafe {
                let _ = context_menu.InvokeCommand(&info);
            }
        }

        unsafe {
            let _ = DestroyMenu(hmenu);
        }
        Ok(())
    }
}

pub fn get_drives() -> Vec<DriveInfo> {
    #[cfg(windows)]
    {
        win::get_drives()
    }
    #[cfg(not(windows))]
    {
        Vec::new()
    }
}

pub fn get_quick_access() -> Vec<QuickAccessItem> {
    #[cfg(windows)]
    {
        win::get_quick_access()
    }
    #[cfg(not(windows))]
    {
        Vec::new()
    }
}

pub fn open_with_default_app(path: &str) -> Result<(), String> {
    #[cfg(windows)]
    {
        win::open_with_default_app(path)
    }
    #[cfg(not(windows))]
    {
        if !std::path::Path::new(path).exists() {
            return Err(format!("Path does not exist: {path}"));
        }
        Err("Opening files is only supported on Windows".to_string())
    }
}

pub fn open_in_windows_explorer(path: &str) -> Result<(), String> {
    #[cfg(windows)]
    {
        win::open_in_windows_explorer(path)
    }
    #[cfg(not(windows))]
    {
        let _ = path;
        Err("Opening Windows Explorer is only supported on Windows".to_string())
    }
}

pub fn get_default_file_manager_status() -> DefaultFileManagerStatus {
    #[cfg(windows)]
    {
        win::get_default_file_manager_status()
    }
    #[cfg(not(windows))]
    {
        DefaultFileManagerStatus {
            is_default: false,
            executable_path: String::new(),
            registered_command: None,
        }
    }
}

pub fn set_as_default_file_manager() -> Result<DefaultFileManagerStatus, String> {
    #[cfg(windows)]
    {
        win::set_as_default_file_manager()
    }
    #[cfg(not(windows))]
    {
        Err("Default file manager registration is only supported on Windows".to_string())
    }
}

pub fn restore_windows_explorer() -> Result<DefaultFileManagerStatus, String> {
    #[cfg(windows)]
    {
        win::restore_windows_explorer()
    }
    #[cfg(not(windows))]
    {
        Err("Default file manager restoration is only supported on Windows".to_string())
    }
}

pub fn get_seven_zip_status() -> SevenZipStatus {
    #[cfg(windows)]
    {
        win::get_seven_zip_status()
    }
    #[cfg(not(windows))]
    {
        SevenZipStatus {
            installed: false,
            gui_exe: None,
            fm_exe: None,
        }
    }
}

pub fn run_seven_zip(action: &str, paths: &[String]) -> Result<(), String> {
    #[cfg(windows)]
    {
        win::run_seven_zip(action, paths)
    }
    #[cfg(not(windows))]
    {
        let _ = (action, paths);
        Err("7-Zip is only supported on Windows".to_string())
    }
}

pub fn open_in_terminal(dir_path: &str) -> Result<(), String> {
    #[cfg(windows)]
    {
        win::open_in_terminal(dir_path)
    }
    #[cfg(not(windows))]
    {
        let _ = dir_path;
        Err("Terminal launch is only supported on Windows".to_string())
    }
}

pub fn show_native_context_menu(hwnd_raw: isize, paths: &[String]) -> Result<(), String> {
    #[cfg(windows)]
    {
        win::show_native_context_menu(hwnd_raw, paths)
    }
    #[cfg(not(windows))]
    {
        let _ = (hwnd_raw, paths);
        Err("Native shell context menu is only supported on Windows".to_string())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_format_and_match_handler_command() {
        let exe = r"C:\Program Files\Blink Explorer\blink-explorer.exe";
        let cmd = format_handler_command(exe);
        assert_eq!(cmd, "\"C:\\Program Files\\Blink Explorer\\blink-explorer.exe\" \"%1\"");
        assert!(command_matches_exe(&cmd, exe));
        assert!(command_matches_exe(&cmd.to_ascii_lowercase(), exe));
        assert!(!command_matches_exe(r#""C:\Windows\explorer.exe" "%1""#, exe));
    }
}
