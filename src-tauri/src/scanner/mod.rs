pub mod engine;
pub mod pointer;
pub mod struct_peek;

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ValueType {
    Int32,
    Int64,
    Float,
    Double,
}

impl ValueType {
    pub fn size(self) -> usize {
        match self {
            ValueType::Int32 | ValueType::Float => 4,
            ValueType::Int64 | ValueType::Double => 8,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ScanType {
    All,
    Int32,
    Int64,
    Float,
    Double,
}

impl ScanType {
    pub fn types(self) -> &'static [ValueType] {
        match self {
            ScanType::All => &[
                ValueType::Int32,
                ValueType::Int64,
                ValueType::Float,
                ValueType::Double,
            ],
            ScanType::Int32 => &[ValueType::Int32],
            ScanType::Int64 => &[ValueType::Int64],
            ScanType::Float => &[ValueType::Float],
            ScanType::Double => &[ValueType::Double],
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ScanMode {
    Exact,
    Increased,
    Decreased,
    Changed,
    Unchanged,
}

/// Compact scan hit: 24 bytes. `prev` holds the raw bytes seen at the last scan.
#[derive(Debug, Clone, Copy)]
pub struct Hit {
    pub addr: u64,
    pub ty: ValueType,
    pub prev: [u8; 8],
}

/// Format raw little-endian bytes as a display string for the given type.
pub fn format_value(ty: ValueType, b: &[u8]) -> Option<String> {
    use bytemuck::pod_read_unaligned as rd;
    if b.len() < ty.size() {
        return None;
    }
    Some(match ty {
        ValueType::Int32 => rd::<i32>(&b[..4]).to_string(),
        ValueType::Int64 => rd::<i64>(&b[..8]).to_string(),
        ValueType::Float => format!("{:?}", rd::<f32>(&b[..4])),
        ValueType::Double => format!("{:?}", rd::<f64>(&b[..8])),
    })
}

/// Parse a user string into little-endian bytes for the given type.
pub fn parse_value(ty: ValueType, s: &str) -> Result<Vec<u8>, String> {
    let s: String = s
        .trim()
        .chars()
        .filter(|c| *c != ',' && *c != '_')
        .collect();
    let err = || format!("invalid {ty:?} value: '{s}'");
    Ok(match ty {
        ValueType::Int32 => {
            let v = s
                .parse::<i32>()
                .or_else(|_| s.parse::<u32>().map(|u| u as i32))
                .map_err(|_| err())?;
            v.to_le_bytes().to_vec()
        }
        ValueType::Int64 => {
            let v = s
                .parse::<i64>()
                .or_else(|_| s.parse::<u64>().map(|u| u as i64))
                .map_err(|_| err())?;
            v.to_le_bytes().to_vec()
        }
        ValueType::Float => s.parse::<f32>().map_err(|_| err())?.to_le_bytes().to_vec(),
        ValueType::Double => s.parse::<f64>().map_err(|_| err())?.to_le_bytes().to_vec(),
    })
}
