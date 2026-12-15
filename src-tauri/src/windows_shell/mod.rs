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
