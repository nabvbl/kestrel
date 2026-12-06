use base64::Engine as _;
use image::codecs::png::PngEncoder;
use image::{ColorType, ImageEncoder};
use serde::Serialize;
use std::collections::HashMap;
use std::ffi::c_void;
use std::mem::size_of;
use std::sync::{Mutex, OnceLock};
use windows::core::PWSTR;
use windows::Win32::Foundation::{
    CloseHandle, GetLastError, BOOL, ERROR_NOT_ALL_ASSIGNED, HANDLE, HWND, LPARAM, LUID,
};
use windows::Win32::Graphics::Gdi::{
    CreateCompatibleDC, CreateDIBSection, DeleteDC, DeleteObject, SelectObject, BITMAPINFO,
    BITMAPINFOHEADER, BI_RGB, DIB_RGB_COLORS, HGDIOBJ,
};
use windows::Win32::Security::{
    AdjustTokenPrivileges, LookupPrivilegeValueW, LUID_AND_ATTRIBUTES, SE_DEBUG_NAME,
    SE_PRIVILEGE_ENABLED, TOKEN_ADJUST_PRIVILEGES, TOKEN_PRIVILEGES, TOKEN_QUERY,
};
use windows::Win32::System::Diagnostics::ToolHelp::{
    CreateToolhelp32Snapshot, Module32FirstW, Module32NextW, Process32FirstW, Process32NextW,
    MODULEENTRY32W, PROCESSENTRY32W, TH32CS_SNAPMODULE, TH32CS_SNAPMODULE32, TH32CS_SNAPPROCESS,
};
use windows::Win32::System::Threading::{
    GetCurrentProcess, IsWow64Process, OpenProcess, OpenProcessToken, QueryFullProcessImageNameW,
    PROCESS_NAME_FORMAT, PROCESS_QUERY_INFORMATION, PROCESS_QUERY_LIMITED_INFORMATION,
    PROCESS_VM_OPERATION, PROCESS_VM_READ, PROCESS_VM_WRITE,
};
use windows::Win32::UI::Shell::ExtractIconExW;
use windows::Win32::UI::WindowsAndMessaging::{
    DestroyIcon, DrawIconEx, EnumWindows, GetWindowTextLengthW, GetWindowTextW,
    GetWindowThreadProcessId, IsWindowVisible, DI_NORMAL, HICON,
};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProcessInfo {
    pub pid: u32,
    pub name: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProcessEntry {
    pub pid: u32,
    pub name: String,
    pub window_title: Option<String>,
    pub has_window: bool,
    pub icon_base64: Option<String>,
    pub arch: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ModuleInfo {
    pub name: String,
    pub base_address: u64,
    pub size: u64,
}

static ICON_CACHE: OnceLock<Mutex<HashMap<String, Option<String>>>> = OnceLock::new();

fn icon_cache() -> &'static Mutex<HashMap<String, Option<String>>> {
    ICON_CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

/// RAII wrapper around a process HANDLE. Closed on Drop.
pub struct ProcessHandle {
    handle: HANDLE,
    pub pid: u32,
    pub name: String,
    pub is_wow64: bool,
}

// A process HANDLE is a kernel object reference usable from any thread.
unsafe impl Send for ProcessHandle {}
unsafe impl Sync for ProcessHandle {}

impl ProcessHandle {
    pub fn raw(&self) -> HANDLE {
        self.handle
    }
}

impl Drop for ProcessHandle {
    fn drop(&mut self) {
        unsafe {
            let _ = CloseHandle(self.handle);
        }
    }
}

pub fn list_processes() -> Result<Vec<ProcessInfo>, String> {
    unsafe {
        let snap = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0).map_err(|e| e.to_string())?;
        let mut out = Vec::new();
        let mut entry = PROCESSENTRY32W {
            dwSize: size_of::<PROCESSENTRY32W>() as u32,
            ..Default::default()
        };
        if Process32FirstW(snap, &mut entry).is_ok() {
            loop {
                let len = entry
                    .szExeFile
                    .iter()
                    .position(|&c| c == 0)
                    .unwrap_or(entry.szExeFile.len());
                out.push(ProcessInfo {
                    pid: entry.th32ProcessID,
                    name: String::from_utf16_lossy(&entry.szExeFile[..len]),
                });
                if Process32NextW(snap, &mut entry).is_err() {
                    break;
                }
            }
        }
        let _ = CloseHandle(snap);
        out.sort_by(|a, b| {
            a.name
                .to_lowercase()
                .cmp(&b.name.to_lowercase())
                .then(a.pid.cmp(&b.pid))
        });
        Ok(out)
    }
}

unsafe extern "system" fn enum_windows_cb(hwnd: HWND, lparam: LPARAM) -> BOOL {
    if !IsWindowVisible(hwnd).as_bool() {
        return BOOL(1);
    }
    let len = GetWindowTextLengthW(hwnd);
    if len <= 0 {
        return BOOL(1);
    }
    let mut buf = vec![0u16; (len as usize) + 1];
    let copied = GetWindowTextW(hwnd, &mut buf);
    if copied <= 0 {
        return BOOL(1);
    }
    let title = String::from_utf16_lossy(&buf[..copied as usize]);
    if title.is_empty() || title == "Program Manager" {
        return BOOL(1);
    }
    let mut pid: u32 = 0;
    GetWindowThreadProcessId(hwnd, Some(&mut pid));
    if pid != 0 {
        let map = &mut *(lparam.0 as *mut HashMap<u32, String>);
        map.entry(pid).or_insert(title);
    }
    BOOL(1)
}

fn collect_window_titles() -> HashMap<u32, String> {
    let mut map: HashMap<u32, String> = HashMap::new();
    unsafe {
        let ptr = &mut map as *mut HashMap<u32, String> as isize;
        let _ = EnumWindows(Some(enum_windows_cb), LPARAM(ptr));
    }
    map
}

fn query_exe_path_and_arch(pid: u32) -> (Option<String>, String) {
    unsafe {
        let Ok(h) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) else {
            return (None, "x64".to_string());
        };
        let mut wow = BOOL(0);
        let _ = IsWow64Process(h, &mut wow);
        let arch = if wow.as_bool() { "x86" } else { "x64" }.to_string();

        let mut buf = [0u16; 1024];
        let mut size = buf.len() as u32;
        let path = if QueryFullProcessImageNameW(
            h,
            PROCESS_NAME_FORMAT(0),
            PWSTR(buf.as_mut_ptr()),
            &mut size,
        )
        .is_ok()
        {
            Some(String::from_utf16_lossy(&buf[..size as usize]))
        } else {
            None
        };
        let _ = CloseHandle(h);
        (path, arch)
    }
}

fn hicon_to_png_base64(hicon: HICON) -> Option<String> {
    const SIZE: i32 = 24;
    unsafe {
        let hdc = CreateCompatibleDC(None);
        if hdc.is_invalid() {
            return None;
        }
        let bmi = BITMAPINFO {
            bmiHeader: BITMAPINFOHEADER {
                biSize: size_of::<BITMAPINFOHEADER>() as u32,
                biWidth: SIZE,
                biHeight: -SIZE, // top-down
                biPlanes: 1,
                biBitCount: 32,
                biCompression: BI_RGB.0,
                ..Default::default()
            },
            ..Default::default()
        };
        let mut bits: *mut c_void = std::ptr::null_mut();
        let Ok(hbmp) = CreateDIBSection(hdc, &bmi, DIB_RGB_COLORS, &mut bits, None, 0) else {
            let _ = DeleteDC(hdc);
            return None;
        };
        if bits.is_null() {
            let _ = DeleteObject(HGDIOBJ(hbmp.0));
            let _ = DeleteDC(hdc);
            return None;
        }
        let pixel_bytes = (SIZE * SIZE * 4) as usize;
        std::ptr::write_bytes(bits as *mut u8, 0, pixel_bytes);
        let old = SelectObject(hdc, HGDIOBJ(hbmp.0));
        let ok = DrawIconEx(hdc, 0, 0, hicon, SIZE, SIZE, 0, None, DI_NORMAL).is_ok();
        let mut bgra = vec![0u8; pixel_bytes];
        if ok {
            std::ptr::copy_nonoverlapping(bits as *const u8, bgra.as_mut_ptr(), pixel_bytes);
        }
        SelectObject(hdc, old);
        let _ = DeleteObject(HGDIOBJ(hbmp.0));
        let _ = DeleteDC(hdc);
        if !ok {
            return None;
        }

        // Convert BGRA -> RGBA. If legacy icon has all alpha=0 on non-black pixels, promote alpha=255.
        let any_alpha = bgra.chunks_exact(4).any(|p| p[3] != 0);
        let mut rgba = vec![0u8; pixel_bytes];
        let mut has_visible = false;
        for (src, dst) in bgra.chunks_exact(4).zip(rgba.chunks_exact_mut(4)) {
            dst[0] = src[2];
            dst[1] = src[1];
            dst[2] = src[0];
            dst[3] = if any_alpha {
                src[3]
            } else if src[0] != 0 || src[1] != 0 || src[2] != 0 {
                255
            } else {
                0
            };
            if dst[3] > 0 {
                has_visible = true;
            }
        }
        if !has_visible {
            return None;
        }

        let mut png = Vec::new();
        PngEncoder::new(&mut png)
            .write_image(&rgba, SIZE as u32, SIZE as u32, ColorType::Rgba8.into())
            .ok()?;
        Some(base64::engine::general_purpose::STANDARD.encode(png))
    }
}

fn extract_exe_icon_cached(exe_path: &str) -> Option<String> {
    let key = exe_path.to_lowercase();
    if let Some(cached) = icon_cache().lock().unwrap().get(&key).cloned() {
        return cached;
    }

    let wide: Vec<u16> = exe_path.encode_utf16().chain(std::iter::once(0)).collect();
    let mut large = HICON::default();
    let mut small = HICON::default();
    let count = unsafe {
        ExtractIconExW(
            windows::core::PCWSTR(wide.as_ptr()),
            0,
            Some(&mut large),
            Some(&mut small),
            1,
        )
    };

    let result = if count > 0 {
        let target = if !large.is_invalid() { large } else { small };
        let encoded = if !target.is_invalid() {
            hicon_to_png_base64(target)
        } else {
            None
        };
        unsafe {
            if !large.is_invalid() {
                let _ = DestroyIcon(large);
            }
            if !small.is_invalid() {
                let _ = DestroyIcon(small);
            }
        }
        encoded
    } else {
        None
    };

    icon_cache().lock().unwrap().insert(key, result.clone());
    result
}

pub fn list_enriched_processes() -> Result<Vec<ProcessEntry>, String> {
    let procs = list_processes()?;
    let windows = collect_window_titles();

    let mut out: Vec<ProcessEntry> = procs
        .into_iter()
        .map(|p| {
            let window_title = windows.get(&p.pid).cloned();
            let has_window = window_title.is_some();
            let (exe_path, arch) = query_exe_path_and_arch(p.pid);
            let icon_base64 = exe_path.as_deref().and_then(extract_exe_icon_cached);
            ProcessEntry {
                pid: p.pid,
                name: p.name,
                window_title,
                has_window,
                icon_base64,
                arch,
            }
        })
        .collect();

    // Windowed apps first, then alphabetical
    out.sort_by(|a, b| {
        b.has_window
            .cmp(&a.has_window)
            .then(a.name.to_lowercase().cmp(&b.name.to_lowercase()))
            .then(a.pid.cmp(&b.pid))
    });
    Ok(out)
}

pub fn get_process_icon(pid: u32) -> Option<String> {
    let (exe_path, _) = query_exe_path_and_arch(pid);
    exe_path.as_deref().and_then(extract_exe_icon_cached)
}

pub fn attach_process(pid: u32) -> Result<ProcessHandle, String> {
    let name = list_processes()?
        .into_iter()
        .find(|p| p.pid == pid)
        .map(|p| p.name)
        .ok_or_else(|| format!("process {pid} not found"))?;
    unsafe {
        let handle = OpenProcess(
            PROCESS_VM_READ | PROCESS_VM_WRITE | PROCESS_VM_OPERATION | PROCESS_QUERY_INFORMATION,
            false,
            pid,
        )
        .map_err(|e| format!("OpenProcess({pid}) failed: {e}"))?;
        let mut wow = BOOL(0);
        let _ = IsWow64Process(handle, &mut wow);
        Ok(ProcessHandle {
            handle,
            pid,
            name,
            is_wow64: wow.as_bool(),
        })
    }
}

/// Enable `SeDebugPrivilege` on the current process token so `OpenProcess` can attach to elevated targets.
pub fn enable_debug_privilege() -> Result<(), String> {
    unsafe {
        let mut token = HANDLE::default();
        OpenProcessToken(
            GetCurrentProcess(),
            TOKEN_ADJUST_PRIVILEGES | TOKEN_QUERY,
            &mut token,
        )
        .map_err(|e| format!("OpenProcessToken failed: {e}"))?;

        let result = (|| {
            let mut luid = LUID::default();
            LookupPrivilegeValueW(None, SE_DEBUG_NAME, &mut luid)
                .map_err(|e| format!("LookupPrivilegeValueW(SeDebugPrivilege) failed: {e}"))?;

            let tp = TOKEN_PRIVILEGES {
                PrivilegeCount: 1,
                Privileges: [LUID_AND_ATTRIBUTES {
                    Luid: luid,
                    Attributes: SE_PRIVILEGE_ENABLED,
                }],
            };
            AdjustTokenPrivileges(token, false, Some(&tp), 0, None, None)
                .map_err(|e| format!("AdjustTokenPrivileges failed: {e}"))?;

            if GetLastError() == ERROR_NOT_ALL_ASSIGNED {
                return Err(
                    "SeDebugPrivilege not assigned (run Kestrel as Administrator)".to_string(),
                );
            }
            Ok(())
        })();

        let _ = CloseHandle(token);
        result
    }
}

pub fn list_modules(pid: u32) -> Result<Vec<ModuleInfo>, String> {
    unsafe {
        let snap = CreateToolhelp32Snapshot(TH32CS_SNAPMODULE | TH32CS_SNAPMODULE32, pid)
            .map_err(|e| format!("CreateToolhelp32Snapshot(SNAPMODULE, {pid}) failed: {e}"))?;
        let mut out = Vec::new();
        let mut entry = MODULEENTRY32W {
            dwSize: size_of::<MODULEENTRY32W>() as u32,
            ..Default::default()
        };
        if Module32FirstW(snap, &mut entry).is_ok() {
            loop {
                let len = entry
                    .szModule
                    .iter()
                    .position(|&c| c == 0)
                    .unwrap_or(entry.szModule.len());
                out.push(ModuleInfo {
                    name: String::from_utf16_lossy(&entry.szModule[..len]),
                    base_address: entry.modBaseAddr as u64,
                    size: entry.modBaseSize as u64,
                });
                if Module32NextW(snap, &mut entry).is_err() {
                    break;
                }
            }
        }
        let _ = CloseHandle(snap);
        Ok(out)
    }
}
