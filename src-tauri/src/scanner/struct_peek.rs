use crate::win32::memory::read_memory;
use crate::win32::process::ProcessHandle;
use bytemuck::pod_read_unaligned as rd;
use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PeekRow {
    /// Signed offset from the base address (e.g. -64, 0, 4).
    pub offset: i64,
    pub address: u64,
    pub readable: bool,
    /// Space-separated uppercase hex bytes of the 4-byte row.
    pub hex: String,
    pub i32: Option<String>,
    pub i64: Option<String>,
    pub f32: Option<String>,
    pub f64: Option<String>,
}

/// Read `[base - before, base + after)` in aligned 4-byte rows and decode each as i32/i64/f32/f64.
pub fn peek_struct(h: &ProcessHandle, base: u64, before: u32, after: u32) -> Vec<PeekRow> {
    let before = (before as u64 & !3).min(0x4000);
    let after = (after as u64 & !3).min(0x4000);
    let start = base.saturating_sub(before);
    let rows = ((base - start) + after) / 4;
    let total = (rows * 4) as usize;
    // One bulk read (with 4 extra bytes so the last row can decode i64/f64), falling back per row.
    let mut bulk = vec![0u8; total + 4];
    let bulk_ok = read_memory(h, start, &mut bulk).is_ok();

    (0..rows)
        .map(|r| {
            let addr = start + r * 4;
            let mut local = [0u8; 8];
            let (got4, got8) = if bulk_ok {
                let o = (r * 4) as usize;
                let n = (bulk.len() - o).min(8);
                local[..n].copy_from_slice(&bulk[o..o + n]);
                (true, n == 8)
            } else if read_memory(h, addr, &mut local).is_ok() {
                (true, true)
            } else if read_memory(h, addr, &mut local[..4]).is_ok() {
                (true, false)
            } else {
                (false, false)
            };
            let offset = addr as i64 - base as i64;
            if !got4 {
                return PeekRow {
                    offset,
                    address: addr,
                    readable: false,
                    hex: "?? ?? ?? ??".into(),
                    i32: None,
                    i64: None,
                    f32: None,
                    f64: None,
                };
            }
            let hex = local[..4]
                .iter()
                .map(|b| format!("{b:02X}"))
                .collect::<Vec<_>>()
                .join(" ");
            PeekRow {
                offset,
                address: addr,
                readable: true,
                hex,
                i32: Some(rd::<i32>(&local[..4]).to_string()),
                i64: got8.then(|| rd::<i64>(&local[..8]).to_string()),
                f32: Some(format!("{:?}", rd::<f32>(&local[..4]))),
                f64: got8.then(|| format!("{:?}", rd::<f64>(&local[..8]))),
            }
        })
        .collect()
}
