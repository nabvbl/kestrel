// TypeScript mirrors of the Rust IPC structs.
// All Rust structs serialize with camelCase; enums serialize lowercase.

export type ValueType = "int32" | "int64" | "float" | "double";
export type ScanType = "all" | ValueType;
export type ScanMode = "exact" | "increased" | "decreased" | "changed" | "unchanged";
export type InspectorTab = "peeker" | "hex" | "modules";

export interface ProcessInfo {
  pid: number;
  name: string;
}

export interface ProcessEntry {
  pid: number;
  name: string;
  windowTitle: string | null;
  hasWindow: boolean;
  iconBase64: string | null;
  arch: "x64" | "x86";
}

export interface AttachedInfo {
  pid: number;
  name: string;
  arch: "x64" | "x86";
  iconBase64: string | null;
  baseAddress: number;
  regionCount: number;
  totalCommittedBytes: number;
}

export interface ModuleInfo {
  name: string;
  baseAddress: number;
  size: number;
}

export interface HexChunk {
  address: number;
  bytes: number[];
  readable: boolean[];
}

export interface KestrelSettings {
  freezeIntervalMs: number;
  scanThreads: number;
  fastScanAligned: boolean;
  scanMemPrivate: boolean;
  scanMemImage: boolean;
  scanMemMapped: boolean;
  hexBytesPerRow: number;
  pauseHotkey: string;
  aiBaseUrl: string;
  aiApiKey: string;
  aiModel: string;
}

export interface CopilotChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface ToolStepEvent {
  step: number;
  tool: string;
  status: "running" | "done" | "error";
  detail: string;
}

export interface CopilotResponse {
  reply: string;
  ocrText: string | null;
  toolSteps: ToolStepEvent[];
}

export interface ScanSummary {
  scanId: string;
  total: number;
  elapsedMs: number;
  truncated: boolean;
  regions: number;
}

export interface ScanHit {
  address: number;
  type: ValueType;
  previous: string;
}

export interface ScanPage {
  scanId: string;
  total: number;
  offset: number;
  hits: ScanHit[];
}

export interface PointerChain {
  moduleName: string;
  baseOffset: number;
  offsets: number[];
}

export interface LiveRead {
  address: number;
  type: ValueType;
  pointerChain?: PointerChain | null;
}

export interface PeekRow {
  offset: number;
  address: number;
  readable: boolean;
  hex: string;
  i32: string | null;
  i64: string | null;
  f32: string | null;
  f64: string | null;
}

export interface WatchEntry {
  id: string;
  description: string;
  address: number;
  type: ValueType;
  frozen: boolean;
  freezeValue: string;
  pointerChain?: PointerChain | null;
}

export interface KestrelProfile {
  version: number;
  targetProcess: string | null;
  savedAt: string;
  watchEntries: WatchEntry[];
}

export const VALUE_TYPE_LABEL: Record<ValueType, string> = {
  int32: "Int32",
  int64: "Int64",
  float: "Float",
  double: "Double",
};

export const fmtAddr = (a: number): string => "0x" + a.toString(16).toUpperCase();
export const fmtOffset = (o: number): string =>
  (o < 0 ? "-" : "+") + "0x" + Math.abs(o).toString(16).toUpperCase().padStart(2, "0");

export const fmtBytes = (bytes: number): string => {
  if (bytes >= 1024 * 1024 * 1024) return (bytes / (1024 * 1024 * 1024)).toFixed(2) + " GB";
  if (bytes >= 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(1) + " MB";
  if (bytes >= 1024) return (bytes / 1024).toFixed(0) + " KB";
  return `${bytes} B`;
};

export const fmtPointerChain = (c: PointerChain): string => {
  const base = `"${c.moduleName}"+0x${c.baseOffset.toString(16).toUpperCase()}`;
  if (!c.offsets.length) return base;
  const offs = c.offsets
    .map((o) => (o < 0 ? "-0x" : "+0x") + Math.abs(o).toString(16).toUpperCase())
    .join(" -> ");
  return `${base} -> ${offs}`;
};
