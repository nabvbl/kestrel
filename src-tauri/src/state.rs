use crate::scanner::pointer::{resolve_pointer_chain, PointerChain};
use crate::scanner::{Hit, ScanType, ValueType};
use crate::settings::KestrelSettings;
use crate::win32::memory::write_memory;
use crate::win32::process::{list_modules, ProcessHandle};
use serde::{Deserialize, Serialize};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, RwLock};
use std::time::Duration;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WatchEntry {
    pub id: String,
    #[serde(default)]
    pub description: String,
    pub address: u64,
    #[serde(rename = "type")]
    pub ty: ValueType,
    pub frozen: bool,
    /// Value (as text) written every tick while frozen.
    pub freeze_value: String,
    #[serde(default)]
    pub pointer_chain: Option<PointerChain>,
}

pub struct ScanSession {
    pub scan_id: String,
    pub scan_type: Option<ScanType>,
    pub hits: Arc<Vec<Hit>>,
    pub active: bool,
}

impl Default for ScanSession {
    fn default() -> Self {
        Self {
            scan_id: String::new(),
            scan_type: None,
            hits: Arc::new(Vec::new()),
            active: false,
        }
    }
}

#[derive(Default)]
pub struct AppState {
    pub process: RwLock<Option<Arc<ProcessHandle>>>,
    pub scan: Mutex<ScanSession>,
    pub watch: Mutex<Vec<WatchEntry>>,
    pub master_freeze: AtomicBool,
    pub settings: RwLock<KestrelSettings>,
}

impl AppState {
    pub fn handle(&self) -> Result<Arc<ProcessHandle>, String> {
        self.process
            .read()
            .unwrap()
            .clone()
            .ok_or_else(|| "no process attached".to_string())
    }
}

/// Dedicated background task: dynamically sleeps `freeze_interval_ms` and rewrites frozen watch entries.
pub async fn run_freezer(state: Arc<AppState>) {
    loop {
        let interval_ms = state
            .settings
            .read()
            .unwrap()
            .freeze_interval_ms
            .clamp(5, 2000);
        tokio::time::sleep(Duration::from_millis(interval_ms)).await;
        if !state.master_freeze.load(Ordering::Relaxed) {
            continue;
        }
        let Ok(h) = state.handle() else { continue };
        let frozen: Vec<WatchEntry> = state
            .watch
            .lock()
            .unwrap()
            .iter()
            .filter(|w| w.frozen)
            .cloned()
            .collect();
        if frozen.is_empty() {
            continue;
        }
        let needs_modules = frozen.iter().any(|w| w.pointer_chain.is_some());
        let modules = if needs_modules {
            list_modules(h.pid).unwrap_or_default()
        } else {
            Vec::new()
        };
        for w in frozen {
            let target_addr = match &w.pointer_chain {
                Some(chain) => match resolve_pointer_chain(&h, &modules, chain) {
                    Some(a) => a,
                    None => continue,
                },
                None => w.address,
            };
            if let Ok(bytes) = crate::scanner::parse_value(w.ty, &w.freeze_value) {
                let _ = write_memory(&h, target_addr, &bytes);
            }
        }
    }
}
