use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use tauri::{AppHandle, Manager};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
#[serde(default)]
pub struct KestrelSettings {
    pub freeze_interval_ms: u64,
    pub scan_threads: usize,
    pub fast_scan_aligned: bool,
    pub scan_mem_private: bool,
    pub scan_mem_image: bool,
    pub scan_mem_mapped: bool,
    pub hex_bytes_per_row: usize,
    pub pause_hotkey: String,
    pub ai_base_url: String,
    pub ai_api_key: String,
    pub ai_model: String,
}

impl Default for KestrelSettings {
    fn default() -> Self {
        Self {
            freeze_interval_ms: 25,
            scan_threads: 0,
            fast_scan_aligned: true,
            scan_mem_private: true,
            scan_mem_image: true,
            scan_mem_mapped: false,
            hex_bytes_per_row: 16,
            pause_hotkey: "F9".to_string(),
            ai_base_url: "https://api.openai.com/v1".to_string(),
            ai_api_key: String::new(),
            ai_model: "gpt-4o-mini".to_string(),
        }
    }
}

fn settings_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_config_dir().map_err(|e| e.to_string())?;
    Ok(dir.join("kestrel_settings.json"))
}

pub fn load_settings(app: &AppHandle) -> KestrelSettings {
    let Ok(path) = settings_path(app) else {
        return KestrelSettings::default();
    };
    let Ok(raw) = fs::read_to_string(&path) else {
        return KestrelSettings::default();
    };
    serde_json::from_str(&raw).unwrap_or_default()
}

pub fn save_settings(app: &AppHandle, settings: &KestrelSettings) -> Result<(), String> {
    let path = settings_path(app)?;
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("create config dir: {e}"))?;
    }
    let json = serde_json::to_string_pretty(settings).map_err(|e| e.to_string())?;
    fs::write(&path, json).map_err(|e| format!("write settings: {e}"))
}
