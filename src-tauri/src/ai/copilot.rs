use crate::ai::ocr::capture_and_ocr_target;
use crate::scanner::engine::{self, Target};
use crate::scanner::struct_peek;
use crate::scanner::{format_value, parse_value, ScanMode, ScanType, ValueType};
use crate::state::{AppState, ScanSession, WatchEntry};
use crate::win32::memory::{enumerate_regions, write_memory};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::sync::Arc;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter};

const MAX_STEPS: usize = 5;

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ChatMessage {
    pub role: String,
    pub content: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ToolStepEvent {
    pub step: usize,
    pub tool: String,
    pub status: String,
    pub detail: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CopilotResponse {
    pub reply: String,
    pub ocr_text: Option<String>,
    pub tool_steps: Vec<ToolStepEvent>,
}

fn system_prompt(process_ctx: &str) -> String {
    format!(
        "You are Kestrel AI Copilot, an expert Windows 64-bit reverse-engineering and memory-analysis assistant.\n\
         {process_ctx}\n\
         You have 4 live tools wired directly to Kestrel's Rust memory engine:\n\
         1. `scan_exact_value(value, data_type)` — runs First Scan (or Next Scan if a scan is already active) for an exact numeric value.\n\
         2. `scan_delta(mode)` — refines the active scan using `Increased`, `Decreased`, `Changed`, or `Unchanged`.\n\
         3. `inspect_struct(address)` — reads -0x40..+0x100 bytes around `address` and returns non-zero i32/i64/f32/f64 neighbor candidates so you can identify adjacent struct fields.\n\
         4. `watch_and_freeze(address, label, data_type, new_value, freeze)` — pins an address to the Watch Dock with a descriptive label, optionally writes `new_value`, and optionally freezes it.\n\n\
         Guidelines:\n\
         - When `[Target HUD OCR]` is provided, use the extracted on-screen numbers/labels to pick the best initial scan target.\n\
         - Prefer `int32` or `all` for integer counters (cash, gems, ammo, score) and `float` or `double` for fractional stats (health, coordinates).\n\
         - Always report exact hex addresses (`0x...`) and observed values from tool results. Be concise and actionable."
    )
}

fn tools_schema() -> Value {
    json!([
        {
            "type": "function",
            "function": {
                "name": "scan_exact_value",
                "description": "Run an exact-value memory scan (First Scan if no scan is active, otherwise Next Scan). Returns total hit count and up to 10 sample hits.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "value": {
                            "type": "number",
                            "description": "Numeric value to search for."
                        },
                        "data_type": {
                            "type": "string",
                            "enum": ["all", "int32", "int64", "float", "double"],
                            "description": "Value type to scan."
                        }
                    },
                    "required": ["value", "data_type"]
                }
            }
        },
        {
            "type": "function",
            "function": {
                "name": "scan_delta",
                "description": "Refine the current active scan by comparing against previous values.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "mode": {
                            "type": "string",
                            "enum": ["Increased", "Decreased", "Changed", "Unchanged"],
                            "description": "Delta comparison mode."
                        }
                    },
                    "required": ["mode"]
                }
            }
        },
        {
            "type": "function",
            "function": {
                "name": "inspect_struct",
                "description": "Read -0x40..+0x100 bytes around a memory address and return non-zero i32/i64/f32/f64 neighbor candidates.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "address": {
                            "type": "integer",
                            "description": "Base virtual memory address (64-bit unsigned integer)."
                        }
                    },
                    "required": ["address"]
                }
            }
        },
        {
            "type": "function",
            "function": {
                "name": "watch_and_freeze",
                "description": "Pin an address to Kestrel's Watch Dock, optionally write a new value, and optionally freeze it.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "address": {
                            "type": "integer",
                            "description": "Target virtual memory address."
                        },
                        "label": {
                            "type": "string",
                            "description": "Human-readable label (e.g. 'Player Cash', 'Health')."
                        },
                        "data_type": {
                            "type": "string",
                            "enum": ["int32", "int64", "float", "double"],
                            "description": "Value type of the watched address."
                        },
                        "new_value": {
                            "type": ["number", "null"],
                            "description": "Optional new value to write immediately (and use as freeze value)."
                        },
                        "freeze": {
                            "type": "boolean",
                            "description": "Whether to freeze this value in the Watch Dock."
                        }
                    },
                    "required": ["address", "label", "data_type", "freeze"]
                }
            }
        }
    ])
}

fn parse_scan_type(s: &str) -> Result<ScanType, String> {
    match s.trim().to_ascii_lowercase().as_str() {
        "all" => Ok(ScanType::All),
        "int32" | "i32" => Ok(ScanType::Int32),
        "int64" | "i64" => Ok(ScanType::Int64),
        "float" | "f32" => Ok(ScanType::Float),
        "double" | "f64" => Ok(ScanType::Double),
        other => Err(format!("unsupported data_type: {other}")),
    }
}

fn parse_value_type(s: &str) -> Result<ValueType, String> {
    match s.trim().to_ascii_lowercase().as_str() {
        "int32" | "i32" => Ok(ValueType::Int32),
        "int64" | "i64" => Ok(ValueType::Int64),
        "float" | "f32" => Ok(ValueType::Float),
        "double" | "f64" => Ok(ValueType::Double),
        other => Err(format!("unsupported data_type: {other}")),
    }
}

fn parse_scan_mode(s: &str) -> Result<ScanMode, String> {
    match s.trim().to_ascii_lowercase().as_str() {
        "increased" => Ok(ScanMode::Increased),
        "decreased" => Ok(ScanMode::Decreased),
        "changed" => Ok(ScanMode::Changed),
        "unchanged" => Ok(ScanMode::Unchanged),
        other => Err(format!("unsupported scan_delta mode: {other}")),
    }
}

fn parse_u64_arg(v: Option<&Value>) -> Result<u64, String> {
    let val = v.ok_or_else(|| "missing address argument".to_string())?;
    if let Some(n) = val.as_u64() {
        return Ok(n);
    }
    if let Some(s) = val.as_str() {
        let trimmed = s.trim();
        if let Some(hex) = trimmed.strip_prefix("0x").or_else(|| trimmed.strip_prefix("0X")) {
            return u64::from_str_radix(hex, 16).map_err(|e| format!("invalid hex address: {e}"));
        }
        return trimmed
            .parse::<u64>()
            .map_err(|e| format!("invalid address: {e}"));
    }
    Err("address must be an integer or hex string".to_string())
}

fn format_number_for_scan(value: f64, prefer_int: bool) -> String {
    if prefer_int && value.is_finite() && value.fract() == 0.0 {
        if value >= i64::MIN as f64 && value <= i64::MAX as f64 {
            return (value as i64).to_string();
        }
    }
    value.to_string()
}

async fn execute_tool(
    app: &AppHandle,
    state: &Arc<AppState>,
    name: &str,
    args: &Value,
) -> Result<(String, Value), String> {
    match name {
        "scan_exact_value" => {
            let value = args
                .get("value")
                .and_then(|v| v.as_f64())
                .ok_or_else(|| "missing numeric 'value'".to_string())?;
            let dt_str = args
                .get("data_type")
                .and_then(|v| v.as_str())
                .unwrap_or("all");
            let scan_type = parse_scan_type(dt_str)?;
            let prefer_int = matches!(scan_type, ScanType::All | ScanType::Int32 | ScanType::Int64);
            let value_str = format_number_for_scan(value, prefer_int);

            let st = state.clone();
            let res = tauri::async_runtime::spawn_blocking(move || -> Result<Value, String> {
                let h = st.handle()?;
                let target = Target::parse(&value_str)?;
                let existing = {
                    let s = st.scan.lock().unwrap();
                    if s.active {
                        Some(s.hits.clone())
                    } else {
                        None
                    }
                };
                let t0 = Instant::now();
                let (hits, is_next) = if let Some(prev_hits) = existing {
                    (engine::next_scan(&h, &prev_hits, ScanMode::Exact, Some(&target)), true)
                } else {
                    let settings = st.settings.read().unwrap().clone();
                    let regions = enumerate_regions(&h, &settings);
                    let r = engine::first_scan(
                        &h,
                        &regions,
                        scan_type,
                        &target,
                        settings.fast_scan_aligned,
                        settings.scan_threads,
                    );
                    (r.hits, false)
                };
                let elapsed_ms = t0.elapsed().as_millis() as u64;
                let total = hits.len();
                let top_hits: Vec<Value> = hits
                    .iter()
                    .take(10)
                    .map(|hit| {
                        json!({
                            "address": hit.addr,
                            "addressHex": format!("0x{:X}", hit.addr),
                            "type": hit.ty,
                            "value": format_value(hit.ty, &hit.prev).unwrap_or_default()
                        })
                    })
                    .collect();

                let scan_id = uuid::Uuid::new_v4().to_string();
                *st.scan.lock().unwrap() = ScanSession {
                    scan_id: scan_id.clone(),
                    scan_type: Some(scan_type),
                    hits: Arc::new(hits),
                    active: true,
                };

                Ok(json!({
                    "scanKind": if is_next { "next_scan" } else { "first_scan" },
                    "scanId": scan_id,
                    "totalHits": total,
                    "elapsedMs": elapsed_ms,
                    "topHits": top_hits
                }))
            })
            .await
            .map_err(|e| e.to_string())??;

            let _ = app.emit("copilot://scan_updated", &res);
            let total = res.get("totalHits").and_then(|v| v.as_u64()).unwrap_or(0);
            Ok((format!("{total} hits"), res))
        }

        "scan_delta" => {
            let mode_str = args
                .get("mode")
                .and_then(|v| v.as_str())
                .ok_or_else(|| "missing 'mode'".to_string())?
                .to_string();
            let mode = parse_scan_mode(&mode_str)?;
            let st = state.clone();
            let mode_str_clone = mode_str.clone();
            let res = tauri::async_runtime::spawn_blocking(move || -> Result<Value, String> {
                let h = st.handle()?;
                let (prev_hits, scan_type) = {
                    let s = st.scan.lock().unwrap();
                    if !s.active {
                        return Err("no active scan — run scan_exact_value first".to_string());
                    }
                    (s.hits.clone(), s.scan_type)
                };
                let t0 = Instant::now();
                let new_hits = engine::next_scan(&h, &prev_hits, mode, None);
                let elapsed_ms = t0.elapsed().as_millis() as u64;
                let total = new_hits.len();
                let top_hits: Vec<Value> = new_hits
                    .iter()
                    .take(10)
                    .map(|hit| {
                        json!({
                            "address": hit.addr,
                            "addressHex": format!("0x{:X}", hit.addr),
                            "type": hit.ty,
                            "value": format_value(hit.ty, &hit.prev).unwrap_or_default()
                        })
                    })
                    .collect();

                let scan_id = uuid::Uuid::new_v4().to_string();
                *st.scan.lock().unwrap() = ScanSession {
                    scan_id: scan_id.clone(),
                    scan_type,
                    hits: Arc::new(new_hits),
                    active: true,
                };

                Ok(json!({
                    "scanKind": "next_scan_delta",
                    "mode": mode_str_clone,
                    "scanId": scan_id,
                    "totalHits": total,
                    "elapsedMs": elapsed_ms,
                    "topHits": top_hits
                }))
            })
            .await
            .map_err(|e| e.to_string())??;

            let _ = app.emit("copilot://scan_updated", &res);
            let total = res.get("totalHits").and_then(|v| v.as_u64()).unwrap_or(0);
            Ok((format!("{mode_str}: {total} hits"), res))
        }

        "inspect_struct" => {
            let addr = parse_u64_arg(args.get("address"))?;
            let st = state.clone();
            let res = tauri::async_runtime::spawn_blocking(move || -> Result<Value, String> {
                let h = st.handle()?;
                let rows = struct_peek::peek_struct(&h, addr, 0x40, 0x100);
                let candidates: Vec<Value> = rows
                    .into_iter()
                    .filter(|r| r.readable)
                    .filter_map(|r| {
                        let i32_v = r.i32.as_deref().and_then(|s| s.parse::<i32>().ok());
                        let i64_v = r.i64.as_deref().and_then(|s| s.parse::<i64>().ok());
                        let f32_v = r.f32.as_deref().and_then(|s| s.parse::<f32>().ok());
                        let f64_v = r.f64.as_deref().and_then(|s| s.parse::<f64>().ok());
                        let non_zero = i32_v.is_some_and(|v| v != 0)
                            || i64_v.is_some_and(|v| v != 0)
                            || f32_v.is_some_and(|v| v.is_finite() && v != 0.0 && v.abs() < 1e9 && v.abs() > 1e-4)
                            || f64_v.is_some_and(|v| v.is_finite() && v != 0.0 && v.abs() < 1e9 && v.abs() > 1e-4);
                        if !non_zero {
                            return None;
                        }
                        let off_str = if r.offset < 0 {
                            format!("-0x{:02X}", (-r.offset) as u64)
                        } else {
                            format!("+0x{:02X}", r.offset as u64)
                        };
                        Some(json!({
                            "offset": off_str,
                            "address": r.address,
                            "addressHex": format!("0x{:X}", r.address),
                            "hex": r.hex,
                            "i32": i32_v,
                            "i64": i64_v,
                            "f32": f32_v.filter(|v| v.is_finite() && v.abs() < 1e9 && v.abs() > 1e-4),
                            "f64": f64_v.filter(|v| v.is_finite() && v.abs() < 1e9 && v.abs() > 1e-4),
                        }))
                    })
                    .collect();

                Ok(json!({
                    "baseAddress": addr,
                    "baseAddressHex": format!("0x{:X}", addr),
                    "candidateCount": candidates.len(),
                    "candidates": candidates
                }))
            })
            .await
            .map_err(|e| e.to_string())??;

            let count = res.get("candidateCount").and_then(|v| v.as_u64()).unwrap_or(0);
            Ok((format!("0x{addr:X} ({count} non-zero fields)"), res))
        }

        "watch_and_freeze" => {
            let addr = parse_u64_arg(args.get("address"))?;
            let label = args
                .get("label")
                .and_then(|v| v.as_str())
                .unwrap_or("Copilot Watch")
                .to_string();
            let dt_str = args
                .get("data_type")
                .and_then(|v| v.as_str())
                .ok_or_else(|| "missing 'data_type'".to_string())?;
            let ty = parse_value_type(dt_str)?;
            let new_value = args.get("new_value").and_then(|v| v.as_f64());
            let freeze = args.get("freeze").and_then(|v| v.as_bool()).unwrap_or(false);

            let prefer_int = matches!(ty, ValueType::Int32 | ValueType::Int64);
            let value_str = new_value.map(|v| format_number_for_scan(v, prefer_int));

            let st = state.clone();
            let label_clone = label.clone();
            let (updated_watch, written_val) =
                tauri::async_runtime::spawn_blocking(move || -> Result<(Vec<WatchEntry>, String), String> {
                    let h = st.handle()?;
                    if let Some(ref val_s) = value_str {
                        let bytes = parse_value(ty, val_s)?;
                        write_memory(&h, addr, &bytes)?;
                    }
                    let current_val = match value_str {
                        Some(v) => v,
                        None => {
                            let mut buf = [0u8; 8];
                            let n = ty.size();
                            crate::win32::memory::read_memory(&h, addr, &mut buf[..n])?;
                            format_value(ty, &buf[..n]).unwrap_or_else(|| "0".to_string())
                        }
                    };

                    let mut watch = st.watch.lock().unwrap();
                    if let Some(existing) = watch.iter_mut().find(|w| w.address == addr && w.ty == ty) {
                        existing.description = label_clone;
                        existing.frozen = freeze;
                        existing.freeze_value = current_val.clone();
                    } else {
                        watch.push(WatchEntry {
                            id: uuid::Uuid::new_v4().to_string(),
                            description: label_clone,
                            address: addr,
                            ty,
                            frozen: freeze,
                            freeze_value: current_val.clone(),
                            pointer_chain: None,
                        });
                    }
                    Ok((watch.clone(), current_val))
                })
                .await
                .map_err(|e| e.to_string())??;

            let _ = app.emit("copilot://watch_updated", &updated_watch);
            let res = json!({
                "status": "ok",
                "address": addr,
                "addressHex": format!("0x{:X}", addr),
                "label": label,
                "type": ty,
                "value": written_val,
                "frozen": freeze
            });
            Ok((format!("{label} @ 0x{addr:X} = {written_val}"), res))
        }

        other => Err(format!("unknown tool: {other}")),
    }
}

pub async fn copilot_chat(
    app: AppHandle,
    state: Arc<AppState>,
    mut messages: Vec<ChatMessage>,
    auto_capture_hud: bool,
) -> Result<CopilotResponse, String> {
    let settings = state.settings.read().unwrap().clone();
    let base_url = settings.ai_base_url.trim().trim_end_matches('/').to_string();
    if base_url.is_empty() {
        return Err("AI Base URL is not configured in Settings -> AI Copilot".to_string());
    }
    let model = if settings.ai_model.trim().is_empty() {
        "gpt-4o-mini".to_string()
    } else {
        settings.ai_model.trim().to_string()
    };

    let attached_info = {
        let guard = state.process.read().unwrap();
        guard.as_ref().map(|h| (h.pid, h.name.clone(), h.is_wow64))
    };

    let mut ocr_text: Option<String> = None;
    if auto_capture_hud {
        if let Some((pid, _, _)) = &attached_info {
            let pid = *pid;
            let ocr_res = tauri::async_runtime::spawn_blocking(move || capture_and_ocr_target(pid))
                .await
                .map_err(|e| e.to_string())?;
            match ocr_res {
                Ok(text) if !text.trim().is_empty() => {
                    ocr_text = Some(text.clone());
                    if let Some(last_user) = messages.iter_mut().rev().find(|m| m.role == "user") {
                        last_user.content = format!("[Target HUD OCR]: {text}\n\n{}", last_user.content);
                    }
                }
                Ok(_) => {
                    ocr_text = Some("(no HUD text detected)".to_string());
                }
                Err(e) => {
                    ocr_text = Some(format!("(HUD OCR skipped: {e})"));
                }
            }
        }
    }

    let process_ctx = match &attached_info {
        Some((pid, name, is_wow64)) => format!(
            "Attached process: {name} (PID {pid}, {}).",
            if *is_wow64 { "x86" } else { "x64" }
        ),
        None => "No target process is currently attached. Ask the user to attach one via Ctrl+K if memory tools are needed.".to_string(),
    };

    let mut openai_messages: Vec<Value> = Vec::with_capacity(messages.len() + 1);
    openai_messages.push(json!({
        "role": "system",
        "content": system_prompt(&process_ctx)
    }));
    for m in &messages {
        openai_messages.push(json!({
            "role": m.role,
            "content": m.content
        }));
    }

    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(60))
        .build()
        .map_err(|e| format!("HTTP client error: {e}"))?;
    let endpoint = format!("{base_url}/chat/completions");
    let tools = tools_schema();
    let mut tool_steps: Vec<ToolStepEvent> = Vec::new();

    for step in 1..=MAX_STEPS {
        let mut req = client.post(&endpoint).json(&json!({
            "model": model,
            "messages": openai_messages,
            "tools": tools,
            "tool_choice": "auto"
        }));
        if !settings.ai_api_key.trim().is_empty() {
            req = req.bearer_auth(settings.ai_api_key.trim());
        }

        let resp = req
            .send()
            .await
            .map_err(|e| format!("LLM request failed: {e}"))?;
        let status = resp.status();
        let body: Value = resp
            .json()
            .await
            .map_err(|e| format!("Invalid JSON response from LLM ({status}): {e}"))?;

        if !status.is_success() {
            let err_detail = body
                .pointer("/error/message")
                .and_then(|v| v.as_str())
                .map(|s| s.to_string())
                .unwrap_or_else(|| body.to_string());
            return Err(format!("LLM API error ({status}): {err_detail}"));
        }

        let msg = body
            .pointer("/choices/0/message")
            .cloned()
            .ok_or_else(|| format!("Unexpected LLM response shape: {body}"))?;

        let tool_calls = msg
            .get("tool_calls")
            .and_then(|v| v.as_array())
            .cloned()
            .unwrap_or_default();

        if tool_calls.is_empty() {
            let reply = msg
                .get("content")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim()
                .to_string();
            return Ok(CopilotResponse {
                reply,
                ocr_text,
                tool_steps,
            });
        }

        openai_messages.push(msg);

        for tc in tool_calls {
            let call_id = tc
                .get("id")
                .and_then(|v| v.as_str())
                .unwrap_or("call_0")
                .to_string();
            let fn_name = tc
                .pointer("/function/name")
                .and_then(|v| v.as_str())
                .unwrap_or("unknown")
                .to_string();
            let args_raw = tc
                .pointer("/function/arguments")
                .and_then(|v| v.as_str())
                .unwrap_or("{}");
            let args: Value = serde_json::from_str(args_raw).unwrap_or_else(|_| json!({}));

            let running_ev = ToolStepEvent {
                step,
                tool: fn_name.clone(),
                status: "running".to_string(),
                detail: args_raw.chars().take(80).collect(),
            };
            let _ = app.emit("copilot://tool_step", &running_ev);

            let (done_ev, tool_content) = match execute_tool(&app, &state, &fn_name, &args).await {
                Ok((summary, payload)) => (
                    ToolStepEvent {
                        step,
                        tool: fn_name.clone(),
                        status: "done".to_string(),
                        detail: summary,
                    },
                    payload.to_string(),
                ),
                Err(e) => (
                    ToolStepEvent {
                        step,
                        tool: fn_name.clone(),
                        status: "error".to_string(),
                        detail: e.clone(),
                    },
                    json!({ "error": e }).to_string(),
                ),
            };

            let _ = app.emit("copilot://tool_step", &done_ev);
            tool_steps.push(done_ev);

            openai_messages.push(json!({
                "role": "tool",
                "tool_call_id": call_id,
                "content": tool_content
            }));
        }
    }

    // One final completion without tools so the user gets a summary after max_steps.
    let mut final_req = client.post(&endpoint).json(&json!({
        "model": model,
        "messages": openai_messages
    }));
    if !settings.ai_api_key.trim().is_empty() {
        final_req = final_req.bearer_auth(settings.ai_api_key.trim());
    }
    let final_resp = final_req
        .send()
        .await
        .map_err(|e| format!("LLM final summary request failed: {e}"))?;
    let final_body: Value = final_resp
        .json()
        .await
        .map_err(|e| format!("Invalid JSON response from LLM: {e}"))?;
    let reply = final_body
        .pointer("/choices/0/message/content")
        .and_then(|v| v.as_str())
        .unwrap_or("Reached maximum tool steps.")
        .trim()
        .to_string();

    Ok(CopilotResponse {
        reply,
        ocr_text,
        tool_steps,
    })
}
