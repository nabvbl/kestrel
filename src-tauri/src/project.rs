use crate::scanner::pointer::resolve_pointer_chain;
use crate::state::{AppState, WatchEntry};
use crate::win32::process::list_modules;
use serde::{Deserialize, Serialize};
use std::fs;
use std::sync::Arc;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct KestrelProfile {
    pub version: u32,
    pub target_process: Option<String>,
    pub saved_at: String,
    pub watch_entries: Vec<WatchEntry>,
}

pub fn save_profile(path: &str, profile: &KestrelProfile) -> Result<(), String> {
    let json =
        serde_json::to_string_pretty(profile).map_err(|e| format!("serialize profile: {e}"))?;
    fs::write(path, json).map_err(|e| format!("write '{path}': {e}"))
}

pub fn load_profile(state: &Arc<AppState>, path: &str) -> Result<KestrelProfile, String> {
    let raw = fs::read_to_string(path).map_err(|e| format!("read '{path}': {e}"))?;
    let mut profile: KestrelProfile =
        serde_json::from_str(&raw).map_err(|e| format!("invalid .kestrel profile: {e}"))?;

    if let Ok(h) = state.handle() {
        let modules = list_modules(h.pid).unwrap_or_default();
        for entry in &mut profile.watch_entries {
            if let Some(chain) = &entry.pointer_chain {
                if let Some(resolved) = resolve_pointer_chain(&h, &modules, chain) {
                    entry.address = resolved;
                }
            }
        }
    }

    *state.watch.lock().unwrap() = profile.watch_entries.clone();
    Ok(profile)
}
