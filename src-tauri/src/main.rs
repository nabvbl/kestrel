#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod ai;
mod project;
mod scanner;
mod settings;
mod state;
mod win32;

use project::KestrelProfile;
use scanner::engine::{self, Target};
use scanner::pointer::{self, resolve_pointer_chain, PointerChain};
use scanner::struct_peek::{self, PeekRow};
use scanner::{format_value, parse_value, ScanMode, ScanType, ValueType};
use serde::{Deserialize, Serialize};
use settings::KestrelSettings;
use state::{AppState, WatchEntry};
use std::sync::atomic::Ordering;
use std::sync::Arc;
use std::time::Instant;
use tauri::{AppHandle, State};
use win32::memory::{
    enumerate_regions, read_memory, read_memory_chunk as win32_read_chunk, write_memory, HexChunk,
};
use win32::process::{get_process_icon, list_modules, ModuleInfo, ProcessEntry, ProcessInfo};

type Shared<'a> = State<'a, Arc<AppState>>;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct AttachedInfo {
    pid: u32,
    name: String,
    arch: String,
    icon_base64: Option<String>,
    base_address: u64,
    region_count: usize,
    total_committed_bytes: u64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ScanSummary {
    scan_id: String,
    total: usize,
    elapsed_ms: u64,
    truncated: bool,
    regions: usize,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ScanHitDto {
    address: u64,
    #[serde(rename = "type")]
    ty: ValueType,
    previous: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ScanPage {
    scan_id: String,
    total: usize,
    offset: usize,
    hits: Vec<ScanHitDto>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct LiveRead {
    address: u64,
    #[serde(rename = "type")]
    ty: ValueType,
    #[serde(default)]
    pointer_chain: Option<PointerChain>,
}

#[tauri::command]
fn list_processes() -> Result<Vec<ProcessInfo>, String> {
    win32::process::list_processes()
}

#[tauri::command]
async fn list_enriched_processes() -> Result<Vec<ProcessEntry>, String> {
    tauri::async_runtime::spawn_blocking(win32::process::list_enriched_processes)
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
fn attach_process(state: Shared, pid: u32) -> Result<AttachedInfo, String> {
    let h = win32::process::attach_process(pid)?;
    let settings = state.settings.read().unwrap().clone();
    let regions = enumerate_regions(&h, &settings);
    let total_committed_bytes: u64 = regions.iter().map(|r| r.size).sum();
    let base_address = list_modules(h.pid)
        .ok()
        .and_then(|mods| mods.into_iter().next().map(|m| m.base_address))
        .unwrap_or(0);
    let info = AttachedInfo {
        pid: h.pid,
        name: h.name.clone(),
        arch: if h.is_wow64 { "x86" } else { "x64" }.into(),
        icon_base64: get_process_icon(h.pid),
        base_address,
        region_count: regions.len(),
        total_committed_bytes,
    };
    *state.process.write().unwrap() = Some(Arc::new(h));
    *state.scan.lock().unwrap() = Default::default();
    Ok(info)
}

#[tauri::command]
fn detach_process(state: Shared) {
    *state.process.write().unwrap() = None;
    *state.scan.lock().unwrap() = Default::default();
}

#[tauri::command]
async fn first_scan(
    state: Shared<'_>,
    value: String,
    scan_type: ScanType,
) -> Result<ScanSummary, String> {
    let st = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        let h = st.handle()?;
        let target = Target::parse(&value)?;
        let settings = st.settings.read().unwrap().clone();
        let t0 = Instant::now();
        let regions = enumerate_regions(&h, &settings);
        let res = engine::first_scan(
            &h,
            &regions,
            scan_type,
            &target,
            settings.fast_scan_aligned,
            settings.scan_threads,
        );
        let elapsed_ms = t0.elapsed().as_millis() as u64;
        let scan_id = uuid::Uuid::new_v4().to_string();
        let total = res.hits.len();
        let mut s = st.scan.lock().unwrap();
        *s = state::ScanSession {
            scan_id: scan_id.clone(),
            scan_type: Some(scan_type),
            hits: Arc::new(res.hits),
            active: true,
        };
        Ok(ScanSummary {
            scan_id,
            total,
            elapsed_ms,
            truncated: res.truncated,
            regions: res.regions,
        })
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn next_scan(
    state: Shared<'_>,
    value: Option<String>,
    mode: ScanMode,
) -> Result<ScanSummary, String> {
    let st = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        let h = st.handle()?;
        let (hits, scan_type) = {
            let s = st.scan.lock().unwrap();
            if !s.active {
                return Err("no active scan - run First Scan first".to_string());
            }
            (s.hits.clone(), s.scan_type)
        };
        let target = if mode == ScanMode::Exact {
            Some(Target::parse(value.as_deref().unwrap_or(""))?)
        } else {
            None
        };
        let t0 = Instant::now();
        let new_hits = engine::next_scan(&h, &hits, mode, target.as_ref());
        let elapsed_ms = t0.elapsed().as_millis() as u64;
        let total = new_hits.len();
        let scan_id = uuid::Uuid::new_v4().to_string();
        *st.scan.lock().unwrap() = state::ScanSession {
            scan_id: scan_id.clone(),
            scan_type,
            hits: Arc::new(new_hits),
            active: true,
        };
        Ok(ScanSummary {
            scan_id,
            total,
            elapsed_ms,
            truncated: false,
            regions: 0,
        })
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
fn reset_scan(state: Shared) {
    *state.scan.lock().unwrap() = Default::default();
}

#[tauri::command]
fn get_scan_page(state: Shared, offset: usize, limit: usize) -> ScanPage {
    let s = state.scan.lock().unwrap();
    let total = s.hits.len();
    let start = offset.min(total);
    let end = start.saturating_add(limit.min(5000)).min(total);
    let hits = s.hits[start..end]
        .iter()
        .map(|h| ScanHitDto {
            address: h.addr,
            ty: h.ty,
            previous: format_value(h.ty, &h.prev).unwrap_or_default(),
        })
        .collect();
    ScanPage {
        scan_id: s.scan_id.clone(),
        total,
        offset: start,
        hits,
    }
}

#[tauri::command]
fn read_live_values(state: Shared, reads: Vec<LiveRead>) -> Result<Vec<Option<String>>, String> {
    let h = state.handle()?;
    let needs_modules = reads.iter().any(|r| r.pointer_chain.is_some());
    let modules = if needs_modules {
        list_modules(h.pid).unwrap_or_default()
    } else {
        Vec::new()
    };
    Ok(reads
        .iter()
        .map(|r| {
            let addr = match &r.pointer_chain {
                Some(chain) => resolve_pointer_chain(&h, &modules, chain)?,
                None => r.address,
            };
            let mut b = [0u8; 8];
            let n = r.ty.size();
            read_memory(&h, addr, &mut b[..n])
                .ok()
                .and_then(|_| format_value(r.ty, &b))
        })
        .collect())
}

#[tauri::command]
fn list_process_modules(state: Shared) -> Result<Vec<ModuleInfo>, String> {
    let h = state.handle()?;
    list_modules(h.pid)
}

#[tauri::command]
async fn scan_pointers(
    state: Shared<'_>,
    target_address: u64,
    max_depth: Option<usize>,
    max_offset: Option<u64>,
    max_results: Option<usize>,
) -> Result<Vec<PointerChain>, String> {
    let st = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        let h = st.handle()?;
        let modules = list_modules(h.pid)?;
        let settings = st.settings.read().unwrap().clone();
        let regions = enumerate_regions(&h, &settings);
        Ok(pointer::scan_pointers(
            &h,
            &modules,
            &regions,
            target_address,
            max_depth.unwrap_or(3),
            max_offset.unwrap_or(0x800),
            max_results.unwrap_or(500),
        ))
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
fn resolve_pointers(state: Shared, chains: Vec<PointerChain>) -> Result<Vec<Option<u64>>, String> {
    let h = state.handle()?;
    let modules = list_modules(h.pid)?;
    Ok(chains
        .iter()
        .map(|c| resolve_pointer_chain(&h, &modules, c))
        .collect())
}

#[tauri::command]
fn write_value(
    state: Shared,
    address: u64,
    ty: ValueType,
    value: String,
    pointer_chain: Option<PointerChain>,
) -> Result<(), String> {
    let h = state.handle()?;
    let target = match pointer_chain {
        Some(chain) => {
            let modules = list_modules(h.pid)?;
            resolve_pointer_chain(&h, &modules, &chain)
                .ok_or_else(|| "pointer chain did not resolve to a valid address".to_string())?
        }
        None => address,
    };
    write_memory(&h, target, &parse_value(ty, &value)?)
}

#[tauri::command]
fn save_kestrel_profile(path: String, profile: KestrelProfile) -> Result<(), String> {
    project::save_profile(&path, &profile)
}

#[tauri::command]
fn load_kestrel_profile(state: Shared, path: String) -> Result<KestrelProfile, String> {
    project::load_profile(state.inner(), &path)
}

#[tauri::command]
fn set_watchlist(state: Shared, entries: Vec<WatchEntry>) {
    *state.watch.lock().unwrap() = entries;
}

#[tauri::command]
fn set_master_freeze(state: Shared, enabled: bool) {
    state.master_freeze.store(enabled, Ordering::Relaxed);
}

#[tauri::command]
fn peek_struct(
    state: Shared,
    base_address: u64,
    before_bytes: u32,
    after_bytes: u32,
) -> Result<Vec<PeekRow>, String> {
    let h = state.handle()?;
    Ok(struct_peek::peek_struct(
        &h,
        base_address,
        before_bytes,
        after_bytes,
    ))
}

#[tauri::command]
fn read_memory_chunk(state: Shared, address: u64, size: usize) -> Result<HexChunk, String> {
    let h = state.handle()?;
    Ok(win32_read_chunk(&h, address, size))
}

#[tauri::command]
fn get_settings(state: Shared) -> KestrelSettings {
    state.settings.read().unwrap().clone()
}

#[tauri::command]
fn update_settings(
    app: AppHandle,
    state: Shared,
    new_settings: KestrelSettings,
) -> Result<KestrelSettings, String> {
    settings::save_settings(&app, &new_settings)?;
    *state.settings.write().unwrap() = new_settings.clone();
    Ok(new_settings)
}

#[tauri::command]
async fn copilot_chat(
    app: AppHandle,
    state: Shared<'_>,
    messages: Vec<ai::copilot::ChatMessage>,
    auto_capture_hud: bool,
) -> Result<ai::copilot::CopilotResponse, String> {
    ai::copilot::copilot_chat(app, state.inner().clone(), messages, auto_capture_hud).await
}

fn main() {
    if let Err(e) = win32::process::enable_debug_privilege() {
        eprintln!("[kestrel] warning: {e}");
    }
    let app_state = Arc::new(AppState::default());
    let setup_state = app_state.clone();
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(app_state.clone())
        .setup(move |app| {
            let loaded = settings::load_settings(app.handle());
            *setup_state.settings.write().unwrap() = loaded;
            tauri::async_runtime::spawn(state::run_freezer(setup_state.clone()));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            list_processes,
            list_enriched_processes,
            attach_process,
            detach_process,
            first_scan,
            next_scan,
            reset_scan,
            get_scan_page,
            read_live_values,
            list_process_modules,
            scan_pointers,
            resolve_pointers,
            write_value,
            set_watchlist,
            set_master_freeze,
            peek_struct,
            save_kestrel_profile,
            load_kestrel_profile,
            get_settings,
            update_settings,
            read_memory_chunk,
            copilot_chat,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Kestrel");
}
