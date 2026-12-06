use super::{Hit, ScanMode, ScanType, ValueType};
use crate::win32::memory::{read_memory, Region};
use crate::win32::process::ProcessHandle;
use bytemuck::pod_read_unaligned as rd;
use rayon::prelude::*;
use std::sync::atomic::{AtomicUsize, Ordering};

const CHUNK: u64 = 4 * 1024 * 1024;
const OVERLAP: usize = 8;
const GROUP_SPAN: u64 = 64 * 1024;
/// Safety cap so a "0" All-Types scan can't exhaust RAM.
pub const MAX_HITS: usize = 50_000_000;

/// Parsed target of an Exact scan.
#[derive(Debug, Clone)]
pub struct Target {
    int: Option<i64>,
    float: Option<f64>,
}

impl Target {
    pub fn parse(s: &str) -> Result<Self, String> {
        let s: String = s
            .trim()
            .chars()
            .filter(|c| *c != ',' && *c != '_')
            .collect();
        let int = s.parse::<i64>().ok();
        let float = s.parse::<f64>().ok().filter(|f| f.is_finite());
        if int.is_none() && float.is_none() {
            return Err(format!("'{s}' is not a number"));
        }
        Ok(Target { int, float })
    }

    #[inline]
    fn matches(&self, ty: ValueType, b: &[u8]) -> bool {
        match ty {
            ValueType::Int32 => self.int.map_or(false, |t| rd::<i32>(&b[..4]) as i64 == t),
            ValueType::Int64 => self.int.map_or(false, |t| rd::<i64>(&b[..8]) == t),
            ValueType::Float => self.float.map_or(false, |t| {
                let x = rd::<f32>(&b[..4]);
                if !x.is_finite() {
                    return false;
                }
                if t == 0.0 {
                    return x == 0.0;
                }
                ((x as f64) - t).abs() <= t.abs() * 1.2e-7
            }),
            ValueType::Double => self.float.map_or(false, |t| {
                let x = rd::<f64>(&b[..8]);
                x.is_finite() && (x == t || (t != 0.0 && (x - t).abs() <= t.abs() * 1e-12))
            }),
        }
    }
}

#[inline]
fn delta_matches(mode: ScanMode, ty: ValueType, old: &[u8; 8], new: &[u8]) -> bool {
    let n = ty.size();
    match mode {
        ScanMode::Changed => old[..n] != new[..n],
        ScanMode::Unchanged => old[..n] == new[..n],
        ScanMode::Increased | ScanMode::Decreased => {
            let up = mode == ScanMode::Increased;
            match ty {
                ValueType::Int32 => {
                    let (a, b) = (rd::<i32>(&old[..4]), rd::<i32>(&new[..4]));
                    if up {
                        b > a
                    } else {
                        b < a
                    }
                }
                ValueType::Int64 => {
                    let (a, b) = (rd::<i64>(&old[..8]), rd::<i64>(&new[..8]));
                    if up {
                        b > a
                    } else {
                        b < a
                    }
                }
                ValueType::Float => {
                    let (a, b) = (rd::<f32>(&old[..4]), rd::<f32>(&new[..4]));
                    b.is_finite() && if up { b > a } else { b < a }
                }
                ValueType::Double => {
                    let (a, b) = (rd::<f64>(&old[..8]), rd::<f64>(&new[..8]));
                    b.is_finite() && if up { b > a } else { b < a }
                }
            }
        }
        ScanMode::Exact => false,
    }
}

pub struct FirstScanResult {
    pub hits: Vec<Hit>,
    pub truncated: bool,
    pub regions: usize,
}

/// Parallel first scan: one memory read per 4 MiB chunk, every requested type checked in the same pass.
pub fn first_scan(
    h: &ProcessHandle,
    regions: &[Region],
    st: ScanType,
    target: &Target,
    aligned: bool,
    threads: usize,
) -> FirstScanResult {
    let types = st.types();
    let step = if aligned { 4usize } else { 1usize };
    let mut chunks: Vec<(u64, usize, usize)> = Vec::new(); // (base, scan_len, read_len)
    for r in regions {
        let end = r.base + r.size;
        let mut base = r.base;
        while base < end {
            let scan_len = (end - base).min(CHUNK);
            let read_len = (end - base).min(CHUNK + OVERLAP as u64);
            chunks.push((base, scan_len as usize, read_len as usize));
            base += scan_len;
        }
    }
    let total = AtomicUsize::new(0);
    let run_scan = || {
        chunks
            .par_iter()
            .map(|&(base, scan_len, read_len)| {
                let mut out = Vec::new();
                if total.load(Ordering::Relaxed) >= MAX_HITS {
                    return out;
                }
                let mut buf = vec![0u8; read_len];
                if read_memory(h, base, &mut buf).is_err() {
                    return out;
                }
                let mut off = 0usize;
                while off < scan_len {
                    let rest = &buf[off..];
                    for &ty in types {
                        if rest.len() >= ty.size() && target.matches(ty, rest) {
                            let mut prev = [0u8; 8];
                            prev[..ty.size()].copy_from_slice(&rest[..ty.size()]);
                            out.push(Hit {
                                addr: base + off as u64,
                                ty,
                                prev,
                            });
                        }
                    }
                    off += step;
                }
                total.fetch_add(out.len(), Ordering::Relaxed);
                out
            })
            .collect()
    };

    let parts: Vec<Vec<Hit>> = if threads > 0 {
        if let Ok(pool) = rayon::ThreadPoolBuilder::new().num_threads(threads).build() {
            pool.install(run_scan)
        } else {
            run_scan()
        }
    } else {
        run_scan()
    };

    let hits: Vec<Hit> = parts.into_iter().flatten().take(MAX_HITS).collect();
    FirstScanResult {
        truncated: total.load(Ordering::Relaxed) >= MAX_HITS,
        hits,
        regions: regions.len(),
    }
}

/// Re-read surviving hits (batched by address proximity) and filter by mode. Updates `prev`.
pub fn next_scan(
    h: &ProcessHandle,
    hits: &[Hit],
    mode: ScanMode,
    target: Option<&Target>,
) -> Vec<Hit> {
    // Build address-proximity groups (hits are address-sorted).
    let mut groups: Vec<(usize, usize)> = Vec::new();
    let mut i = 0;
    while i < hits.len() {
        let start = hits[i].addr;
        let mut j = i + 1;
        while j < hits.len() && hits[j].addr + 8 - start <= GROUP_SPAN {
            j += 1;
        }
        groups.push((i, j));
        i = j;
    }
    let parts: Vec<Vec<Hit>> = groups
        .par_iter()
        .map(|&(a, b)| {
            let slice = &hits[a..b];
            let start = slice[0].addr;
            let end = slice[slice.len() - 1].addr + 8;
            let mut buf = vec![0u8; (end - start) as usize];
            let bulk_ok = read_memory(h, start, &mut buf).is_ok();
            let mut out = Vec::with_capacity(slice.len());
            for hit in slice {
                let n = hit.ty.size();
                let mut cur = [0u8; 8];
                if bulk_ok {
                    let o = (hit.addr - start) as usize;
                    cur[..n].copy_from_slice(&buf[o..o + n]);
                } else if read_memory(h, hit.addr, &mut cur[..n]).is_err() {
                    continue;
                }
                let keep = match mode {
                    ScanMode::Exact => target.map_or(false, |t| t.matches(hit.ty, &cur)),
                    _ => delta_matches(mode, hit.ty, &hit.prev, &cur),
                };
                if keep {
                    out.push(Hit {
                        addr: hit.addr,
                        ty: hit.ty,
                        prev: cur,
                    });
                }
            }
            out
        })
        .collect();
    parts.into_iter().flatten().collect()
}
