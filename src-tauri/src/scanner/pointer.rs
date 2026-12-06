use crate::win32::memory::{read_memory, Region};
use crate::win32::process::{ModuleInfo, ProcessHandle};
use rayon::prelude::*;
use serde::{Deserialize, Serialize};
use std::collections::{HashSet, VecDeque};

const CHUNK: u64 = 4 * 1024 * 1024;
const MAX_QUEUE_NODES: usize = 50_000;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PointerChain {
    pub module_name: String,
    pub base_offset: u64,
    pub offsets: Vec<i64>,
}

fn read_ptr(h: &ProcessHandle, addr: u64) -> Option<u64> {
    if h.is_wow64 {
        let mut b = [0u8; 4];
        read_memory(h, addr, &mut b).ok()?;
        Some(u32::from_le_bytes(b) as u64)
    } else {
        let mut b = [0u8; 8];
        read_memory(h, addr, &mut b).ok()?;
        Some(u64::from_le_bytes(b))
    }
}

/// Resolve `"module.exe" + base_offset -> [offset_1, offset_2, ...]` to a live address.
pub fn resolve_pointer_chain(
    h: &ProcessHandle,
    modules: &[ModuleInfo],
    chain: &PointerChain,
) -> Option<u64> {
    let module = modules
        .iter()
        .find(|m| m.name.eq_ignore_ascii_case(&chain.module_name))?;
    let mut addr = module.base_address.checked_add(chain.base_offset)?;
    for &off in &chain.offsets {
        let ptr = read_ptr(h, addr)?;
        if ptr == 0 {
            return None;
        }
        addr = ptr.checked_add_signed(off)?;
    }
    Some(addr)
}

fn find_module(modules: &[ModuleInfo], addr: u64) -> Option<(&str, u64)> {
    for m in modules {
        let end = m.base_address.saturating_add(m.size);
        if addr >= m.base_address && addr < end {
            return Some((&m.name, addr - m.base_address));
        }
    }
    None
}

/// Snapshot all aligned pointer-sized values in readable regions and reverse-search from `target_address`.
pub fn scan_pointers(
    h: &ProcessHandle,
    modules: &[ModuleInfo],
    regions: &[Region],
    target_address: u64,
    max_depth: usize,
    max_offset: u64,
    max_results: usize,
) -> Vec<PointerChain> {
    let ptr_size = if h.is_wow64 { 4usize } else { 8usize };
    let max_depth = max_depth.clamp(1, 5);
    let max_results = max_results.clamp(1, 5000);

    // Build chunks across all readable regions.
    let mut chunks: Vec<(u64, usize)> = Vec::new();
    for r in regions {
        let end = r.base + r.size;
        let mut base = r.base;
        while base < end {
            let len = (end - base).min(CHUNK) as usize;
            chunks.push((base, len));
            base += len as u64;
        }
    }

    // Parallel snapshot of (pointed_value, pointer_address).
    let mut pairs: Vec<(u64, u64)> = chunks
        .par_iter()
        .flat_map_iter(|&(base, len)| {
            let mut buf = vec![0u8; len];
            if read_memory(h, base, &mut buf).is_err() {
                return Vec::new();
            }
            let mut out = Vec::with_capacity(len / 32);
            let mut off = 0usize;
            while off + ptr_size <= buf.len() {
                let val = if ptr_size == 4 {
                    u32::from_le_bytes(buf[off..off + 4].try_into().unwrap()) as u64
                } else {
                    u64::from_le_bytes(buf[off..off + 8].try_into().unwrap())
                };
                if val >= 0x10000 && val <= 0x7FFF_FFFF_FFFF {
                    out.push((val, base + off as u64));
                }
                off += ptr_size;
            }
            out
        })
        .collect();

    pairs.par_sort_unstable_by_key(|&(val, _)| val);

    // Bounded BFS backward from `target_address`.
    let mut results: Vec<PointerChain> = Vec::new();
    let mut seen_chains: HashSet<(String, u64, Vec<i64>)> = HashSet::new();
    let mut visited_addrs: HashSet<u64> = HashSet::new();
    visited_addrs.insert(target_address);

    let mut queue: VecDeque<(u64, Vec<i64>)> = VecDeque::new();
    queue.push_back((target_address, Vec::new()));

    for _depth in 1..=max_depth {
        let level_len = queue.len();
        if level_len == 0 || results.len() >= max_results {
            break;
        }
        for _ in 0..level_len {
            let Some((cur, rev_offs)) = queue.pop_front() else {
                break;
            };
            let lo = cur.saturating_sub(max_offset);
            let idx = pairs.partition_point(|&(val, _)| val < lo);

            for &(val, ptr_addr) in &pairs[idx..] {
                if val > cur {
                    break;
                }
                let off = (cur - val) as i64;
                if let Some((mod_name, base_offset)) = find_module(modules, ptr_addr) {
                    let mut offsets = Vec::with_capacity(rev_offs.len() + 1);
                    offsets.push(off);
                    offsets.extend(rev_offs.iter().rev().copied());
                    let key = (mod_name.to_string(), base_offset, offsets.clone());
                    if seen_chains.insert(key) {
                        results.push(PointerChain {
                            module_name: mod_name.to_string(),
                            base_offset,
                            offsets,
                        });
                        if results.len() >= max_results {
                            break;
                        }
                    }
                } else if queue.len() < MAX_QUEUE_NODES && visited_addrs.insert(ptr_addr) {
                    let mut next_rev = rev_offs.clone();
                    next_rev.push(off);
                    queue.push_back((ptr_addr, next_rev));
                }
            }
            if results.len() >= max_results {
                break;
            }
        }
    }

    results.sort_by(|a, b| {
        let sum_a: i64 = a.offsets.iter().map(|x| x.abs()).sum();
        let sum_b: i64 = b.offsets.iter().map(|x| x.abs()).sum();
        a.offsets
            .len()
            .cmp(&b.offsets.len())
            .then(sum_a.cmp(&sum_b))
            .then(a.base_offset.cmp(&b.base_offset))
    });
    results
}
