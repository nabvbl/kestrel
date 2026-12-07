use std::ffi::c_void;
use std::mem::size_of;
use windows::Graphics::Imaging::{BitmapAlphaMode, BitmapPixelFormat, SoftwareBitmap};
use windows::Media::Ocr::OcrEngine;
use windows::Storage::Streams::DataWriter;
use windows::Win32::Foundation::{BOOL, HWND, LPARAM, RECT};
use windows::Win32::Graphics::Gdi::{
    BitBlt, CreateCompatibleDC, CreateDIBSection, DeleteDC, DeleteObject, GetDC, ReleaseDC,
    SelectObject, BITMAPINFO, BITMAPINFOHEADER, BI_RGB, DIB_RGB_COLORS, HGDIOBJ, SRCCOPY,
};
use windows::Win32::Storage::Xps::{PrintWindow, PRINT_WINDOW_FLAGS};
use windows::Win32::UI::WindowsAndMessaging::{
    EnumWindows, GetClientRect, GetWindowThreadProcessId, IsIconic, IsWindowVisible,
};

struct WindowSearch {
    target_pid: u32,
    best_hwnd: Option<HWND>,
    best_area: i64,
}

unsafe extern "system" fn find_window_cb(hwnd: HWND, lparam: LPARAM) -> BOOL {
    if !IsWindowVisible(hwnd).as_bool() || IsIconic(hwnd).as_bool() {
        return BOOL(1);
    }
    let mut pid: u32 = 0;
    GetWindowThreadProcessId(hwnd, Some(&mut pid));
    let state = &mut *(lparam.0 as *mut WindowSearch);
    if pid != state.target_pid {
        return BOOL(1);
    }
    let mut rect = RECT::default();
    if GetClientRect(hwnd, &mut rect).is_ok() {
        let w = (rect.right - rect.left) as i64;
        let h = (rect.bottom - rect.top) as i64;
        let area = w * h;
        if w > 0 && h > 0 && area > state.best_area {
            state.best_area = area;
            state.best_hwnd = Some(hwnd);
        }
    }
    BOOL(1)
}

fn find_main_window(pid: u32) -> Option<HWND> {
    let mut search = WindowSearch {
        target_pid: pid,
        best_hwnd: None,
        best_area: 0,
    };
    unsafe {
        let ptr = &mut search as *mut WindowSearch as isize;
        let _ = EnumWindows(Some(find_window_cb), LPARAM(ptr));
    }
    search.best_hwnd
}

/// Capture the client area of the target process's main visible window as top-down BGRA32 pixels.
fn capture_window_bgra(hwnd: HWND) -> Result<(i32, i32, Vec<u8>), String> {
    unsafe {
        let mut rect = RECT::default();
        GetClientRect(hwnd, &mut rect).map_err(|e| format!("GetClientRect failed: {e}"))?;
        let width = rect.right - rect.left;
        let height = rect.bottom - rect.top;
        if width <= 0 || height <= 0 {
            return Err("target window has zero client area".to_string());
        }
        // Cap absurdly large dimensions to avoid OOM.
        let width = width.min(4096);
        let height = height.min(4096);

        let hdc_win = GetDC(hwnd);
        if hdc_win.is_invalid() {
            return Err("GetDC failed for target window".to_string());
        }
        let hdc_mem = CreateCompatibleDC(hdc_win);
        if hdc_mem.is_invalid() {
            let _ = ReleaseDC(hwnd, hdc_win);
            return Err("CreateCompatibleDC failed".to_string());
        }

        let bmi = BITMAPINFO {
            bmiHeader: BITMAPINFOHEADER {
                biSize: size_of::<BITMAPINFOHEADER>() as u32,
                biWidth: width,
                biHeight: -height, // top-down DIB
                biPlanes: 1,
                biBitCount: 32,
                biCompression: BI_RGB.0,
                ..Default::default()
            },
            ..Default::default()
        };

        let mut bits: *mut c_void = std::ptr::null_mut();
        let hbm = match CreateDIBSection(hdc_mem, &bmi, DIB_RGB_COLORS, &mut bits, None, 0) {
            Ok(b) if !b.is_invalid() && !bits.is_null() => b,
            _ => {
                let _ = DeleteDC(hdc_mem);
                let _ = ReleaseDC(hwnd, hdc_win);
                return Err("CreateDIBSection failed".to_string());
            }
        };

        let old_obj: HGDIOBJ = SelectObject(hdc_mem, HGDIOBJ(hbm.0));

        // PW_CLIENTONLY (1) | PW_RENDERFULLCONTENT (2) = 3
        let printed = PrintWindow(hwnd, hdc_mem, PRINT_WINDOW_FLAGS(3)).as_bool();
        if !printed {
            let _ = BitBlt(
                hdc_mem,
                0,
                0,
                width,
                height,
                hdc_win,
                0,
                0,
                SRCCOPY,
            );
        }

        let byte_len = (width as usize) * (height as usize) * 4;
        let mut bgra = vec![0u8; byte_len];
        std::ptr::copy_nonoverlapping(bits as *const u8, bgra.as_mut_ptr(), byte_len);

        // Ensure opaque alpha channel so WinRT SoftwareBitmap OCR reads all pixels cleanly.
        for px in bgra.chunks_exact_mut(4) {
            px[3] = 255;
        }

        let _ = SelectObject(hdc_mem, old_obj);
        let _ = DeleteObject(HGDIOBJ(hbm.0));
        let _ = DeleteDC(hdc_mem);
        let _ = ReleaseDC(hwnd, hdc_win);

        Ok((width, height, bgra))
    }
}

/// Capture the target process's main window and run Windows.Media.Ocr to extract HUD text.
pub fn capture_and_ocr_target(pid: u32) -> Result<String, String> {
    let hwnd = find_main_window(pid)
        .ok_or_else(|| format!("no visible top-level window found for PID {pid}"))?;
    let (width, height, bgra) = capture_window_bgra(hwnd)?;

    let writer = DataWriter::new().map_err(|e| format!("DataWriter::new: {e}"))?;
    writer
        .WriteBytes(&bgra)
        .map_err(|e| format!("WriteBytes: {e}"))?;
    let buffer = writer
        .DetachBuffer()
        .map_err(|e| format!("DetachBuffer: {e}"))?;

    let bitmap = SoftwareBitmap::CreateCopyWithAlphaFromBuffer(
        &buffer,
        BitmapPixelFormat::Bgra8,
        width,
        height,
        BitmapAlphaMode::Premultiplied,
    )
    .map_err(|e| format!("SoftwareBitmap: {e}"))?;

    let engine = OcrEngine::TryCreateFromUserProfileLanguages()
        .map_err(|e| format!("OcrEngine unavailable: {e}"))?;
    let ocr_result = engine
        .RecognizeAsync(&bitmap)
        .map_err(|e| format!("RecognizeAsync: {e}"))?
        .get()
        .map_err(|e| format!("OCR get: {e}"))?;

    let lines = ocr_result
        .Lines()
        .map_err(|e| format!("OCR Lines: {e}"))?;
    let mut out = Vec::new();
    for line in lines {
        if let Ok(text) = line.Text() {
            let s = text.to_string_lossy().trim().to_string();
            if !s.is_empty() {
                out.push(s);
            }
        }
    }

    Ok(out.join(" | "))
}
