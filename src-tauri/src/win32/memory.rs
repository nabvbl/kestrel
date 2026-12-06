use super::process::ProcessHandle;
use crate::settings::KestrelSettings;
use serde::Serialize;
use std::ffi::c_void;
use std::mem::size_of;
use windows::Win32::System::Diagnostics::Debug::{ReadProcessMemory, WriteProcessMemory};
use windows::Win32::System::Memory::{
    VirtualQueryEx, MEMORY_BASIC_INFORMATION, MEM_COMMIT, MEM_IMAGE, MEM_MAPPED, MEM_PRIVATE,
    PAGE_EXECUTE_READWRITE, PAGE_GUARD, PAGE_NOACCESS, PAGE_READWRITE,
};

const MAX_USER_ADDR: u64 = 0x7FFF_FFFF_FFFF;

#[derive(Debug, Clone, Copy)]
pub struct Region {
    pub base: u64,
    pub size: u64,
}

/// Committed, writable, non-guard regions of the target process filtered by `KestrelSettings`.
pub fn enumerate_regions(h: &ProcessHandle, settings: &KestrelSettings) -> Vec<Region> {
    let mut regions: Vec<Region> = Vec::new();
    let mut addr: u64 = 0;
    loop {
        if addr > MAX_USER_ADDR {
            break;
        }
        let mut mbi = MEMORY_BASIC_INFORMATION::default();
        let got = unsafe {
            VirtualQueryEx(
                h.raw(),
                Some(addr as *const c_void),
                &mut mbi,
                size_of::<MEMORY_BASIC_INFORMATION>(),
            )
        };
        if got == 0 {
            break;
        }
        let base = mbi.BaseAddress as u64;
        let size = mbi.RegionSize as u64;
        let p = mbi.Protect.0;
        let writable = p & (PAGE_READWRITE.0 | PAGE_EXECUTE_READWRITE.0) != 0;
        let blocked = p & (PAGE_GUARD.0 | PAGE_NOACCESS.0) != 0;
        let type_ok = (mbi.Type == MEM_PRIVATE && settings.scan_mem_private)
            || (mbi.Type == MEM_IMAGE && settings.scan_mem_image)
            || (mbi.Type == MEM_MAPPED && settings.scan_mem_mapped);
        if mbi.State == MEM_COMMIT && writable && !blocked && type_ok && size > 0 {
            regions.push(Region { base, size });
        }
        match base.checked_add(size) {
            Some(next) if next > addr => addr = next,
            _ => break,
        }
    }
    regions
}

pub fn read_memory(h: &ProcessHandle, addr: u64, buf: &mut [u8]) -> Result<(), String> {
    if buf.is_empty() {
        return Ok(());
    }
    let mut read: usize = 0;
    unsafe {
        ReadProcessMemory(
            h.raw(),
            addr as *const c_void,
            buf.as_mut_ptr() as *mut c_void,
            buf.len(),
            Some(&mut read),
        )
        .map_err(|e| format!("ReadProcessMemory @0x{addr:X}: {e}"))?;
    }
    if read != buf.len() {
        return Err(format!("short read @0x{addr:X}: {read}/{}", buf.len()));
    }
    Ok(())
}

pub fn write_memory(h: &ProcessHandle, addr: u64, data: &[u8]) -> Result<(), String> {
    let mut written: usize = 0;
    unsafe {
        WriteProcessMemory(
            h.raw(),
            addr as *const c_void,
            data.as_ptr() as *const c_void,
            data.len(),
            Some(&mut written),
        )
        .map_err(|e| format!("WriteProcessMemory @0x{addr:X}: {e}"))?;
    }
    if written != data.len() {
        return Err(format!("short write @0x{addr:X}: {written}/{}", data.len()));
    }
    Ok(())
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HexChunk {
    pub address: u64,
    pub bytes: Vec<u8>,
    pub readable: Vec<bool>,
}

/// Safely read up to 4096 bytes for the Live Hex Viewer, masking unmapped bytes.
pub fn read_memory_chunk(h: &ProcessHandle, addr: u64, size: usize) -> HexChunk {
    let len = size.clamp(1, 4096);
    let mut bytes = vec![0u8; len];
    if read_memory(h, addr, &mut bytes).is_ok() {
        return HexChunk {
            address: addr,
            bytes,
            readable: vec![true; len],
        };
    }
    let mut readable = vec![false; len];
    let mut off = 0usize;
    while off < len {
        let step = (len - off).min(16);
        let mut slice = [0u8; 16];
        if read_memory(h, addr + off as u64, &mut slice[..step]).is_ok() {
            bytes[off..off + step].copy_from_slice(&slice[..step]);
            readable[off..off + step].fill(true);
        } else {
            for i in 0..step {
                let mut b = [0u8; 1];
                if read_memory(h, addr + (off + i) as u64, &mut b).is_ok() {
                    bytes[off + i] = b[0];
                    readable[off + i] = true;
                }
            }
        }
        off += step;
    }
    HexChunk {
        address: addr,
        bytes,
        readable,
    }
}
