import { create } from "zustand";
import { invoke } from "@tauri-apps/api/core";
import { open, save } from "@tauri-apps/plugin-dialog";
import type {
  AttachedInfo,
  HexChunk,
  InspectorTab,
  KestrelProfile,
  KestrelSettings,
  LiveRead,
  ModuleInfo,
  PeekRow,
  PointerChain,
  ProcessEntry,
  ScanHit,
  ScanMode,
  ScanPage,
  ScanSummary,
  ScanType,
  ValueType,
  WatchEntry,
} from "../types/kestrel";

export const PAGE_SIZE = 200;
export const PEEK_BEFORE = 0x40;
export const PEEK_AFTER = 0x100;

export const DEFAULT_SETTINGS: KestrelSettings = {
  freezeIntervalMs: 25,
  scanThreads: 0,
  fastScanAligned: true,
  scanMemPrivate: true,
  scanMemImage: true,
  scanMemMapped: false,
  hexBytesPerRow: 16,
  pauseHotkey: "F9",
  aiBaseUrl: "https://api.openai.com/v1",
  aiApiKey: "",
  aiModel: "gpt-4o-mini",
};

export interface Flash {
  dir: 1 | -1;
  tick: number;
}

export const liveKey = (address: number, type: ValueType) => `${address}:${type}`;
export const watchLiveKey = (w: WatchEntry) => `w:${w.id}:${w.type}`;

function bump(v: string, ty: ValueType, delta: number): string {
  if (ty === "int32" || ty === "int64") {
    let r = BigInt(v) + BigInt(delta);
    if (ty === "int32") {
      const max = 2147483647n;
      const min = -2147483648n;
      r = r > max ? max : r < min ? min : r;
    }
    return r.toString();
  }
  return String(Number(v) + delta);
}

interface KestrelState {
  // process & modules
  attached: AttachedInfo | null;
  processes: ProcessEntry[];
  loadingProcesses: boolean;
  modules: ModuleInfo[];
  paletteOpen: boolean;
  // scanner
  scanValue: string;
  scanMode: ScanMode;
  scanType: ScanType;
  scanActive: boolean;
  scanning: boolean;
  summary: ScanSummary | null;
  scanId: string;
  total: number;
  pages: Record<number, ScanHit[]>;
  // live & inspector
  live: Record<string, string>;
  flash: Record<string, Flash>;
  visible: LiveRead[];
  selected: { address: number; type: ValueType } | null;
  inspectorTab: InspectorTab;
  peekRows: PeekRow[];
  peekFlash: Record<number, number>;
  hexAddress: number | null;
  hexChunk: HexChunk | null;
  hexPrevBytes: number[];
  // watch & pointers
  watch: WatchEntry[];
  masterFreeze: boolean;
  watchCounter: number;
  pointerTargetWatchId: string | null;
  // settings, copilot & notices
  settings: KestrelSettings;
  settingsOpen: boolean;
  copilotOpen: boolean;
  notice: string | null;

  setPalette: (open: boolean) => void;
  setSettingsOpen: (open: boolean) => void;
  setCopilotOpen: (open: boolean) => void;
  setWatchFromCopilot: (entries: WatchEntry[]) => void;
  setScanFromCopilot: (scanId: string, total: number, elapsedMs: number) => void;
  setPointerTargetWatchId: (id: string | null) => void;
  setInspectorTab: (tab: InspectorTab) => void;
  jumpToHex: (address: number) => void;
  loadProcesses: () => Promise<void>;
  loadModules: () => Promise<void>;
  attach: (pid: number) => Promise<void>;
  loadSettings: () => Promise<void>;
  saveSettings: (s: KestrelSettings) => Promise<void>;
  setScanValue: (v: string) => void;
  setScanMode: (m: ScanMode) => void;
  setScanType: (t: ScanType) => void;
  firstScan: () => Promise<void>;
  nextScan: () => Promise<void>;
  resetScan: () => Promise<void>;
  newWorkspace: () => Promise<void>;
  ensurePage: (page: number) => Promise<void>;
  setVisible: (reads: LiveRead[]) => void;
  select: (address: number, type: ValueType) => void;
  addWatch: (address: number, type: ValueType, description?: string) => void;
  updateWatch: (id: string, patch: Partial<WatchEntry>) => void;
  bindPointerChain: (id: string, chain: PointerChain, resolvedAddress?: number) => void;
  removeWatch: (id: string) => void;
  clearWatch: () => void;
  setFrozen: (id: string, frozen: boolean) => void;
  freezeAll: (frozen: boolean) => void;
  writeWatchValue: (id: string, value: string) => Promise<void>;
  bumpWatch: (id: string, delta: number) => Promise<void>;
  setWatchType: (id: string, type: ValueType) => void;
  setMasterFreeze: (on: boolean) => void;
  saveProfile: () => Promise<void>;
  loadProfile: () => Promise<void>;
  poll: () => Promise<void>;
  startPolling: () => () => void;
  setNotice: (msg: string | null) => void;
}

const errMsg = (e: unknown) => (typeof e === "string" ? e : e instanceof Error ? e.message : JSON.stringify(e));

export const useKestrelStore = create<KestrelState>((set, get) => {
  let tick = 0;
  let polling = false;
  const inflight = new Set<number>();

  const syncWatch = () => {
    const entries = get().watch.map((w) => ({
      ...w,
      pointerChain: w.pointerChain ?? null,
    }));
    invoke("set_watchlist", { entries }).catch((e) => get().setNotice(errMsg(e)));
  };

  const clearScanView = (s: ScanSummary | null, active: boolean) => {
    inflight.clear();
    set({
      summary: s,
      scanActive: active,
      scanId: s?.scanId ?? "",
      total: s?.total ?? 0,
      pages: {},
      live: {},
      flash: {},
    });
  };

  return {
    attached: null,
    processes: [],
    loadingProcesses: false,
    modules: [],
    paletteOpen: false,
    scanValue: "",
    scanMode: "exact",
    scanType: "all",
    scanActive: false,
    scanning: false,
    summary: null,
    scanId: "",
    total: 0,
    pages: {},
    live: {},
    flash: {},
    visible: [],
    selected: null,
    inspectorTab: "peeker",
    peekRows: [],
    peekFlash: {},
    hexAddress: null,
    hexChunk: null,
    hexPrevBytes: [],
    watch: [],
    masterFreeze: true,
    watchCounter: 0,
    pointerTargetWatchId: null,
    settings: DEFAULT_SETTINGS,
    settingsOpen: false,
    copilotOpen: false,
    notice: null,

    setPalette: (open) => set({ paletteOpen: open }),
    setSettingsOpen: (open) => set({ settingsOpen: open }),
    setCopilotOpen: (open) => set({ copilotOpen: open }),
    setWatchFromCopilot: (entries) => set({ watch: entries }),
    setScanFromCopilot: (scanId, total, elapsedMs) =>
      clearScanView({ scanId, total, elapsedMs, truncated: false, regions: 0 }, true),
    setPointerTargetWatchId: (id) => set({ pointerTargetWatchId: id }),
    setInspectorTab: (tab) => set({ inspectorTab: tab }),
    setNotice: (msg) => set({ notice: msg }),
    setScanValue: (v) => set({ scanValue: v }),
    setScanMode: (m) => set({ scanMode: m }),
    setScanType: (t) => set({ scanType: t }),

    jumpToHex: (address) =>
      set({
        hexAddress: address,
        hexChunk: null,
        hexPrevBytes: [],
        inspectorTab: "hex",
      }),

    loadProcesses: async () => {
      set({ loadingProcesses: true });
      try {
        set({ processes: await invoke<ProcessEntry[]>("list_enriched_processes") });
      } catch (e) {
        get().setNotice(errMsg(e));
      } finally {
        set({ loadingProcesses: false });
      }
    },

    loadModules: async () => {
      if (!get().attached) return;
      try {
        set({ modules: await invoke<ModuleInfo[]>("list_process_modules") });
      } catch (e) {
        get().setNotice(errMsg(e));
      }
    },

    attach: async (pid) => {
      try {
        const info = await invoke<AttachedInfo>("attach_process", { pid });
        clearScanView(null, false);
        set({
          attached: info,
          paletteOpen: false,
          selected: null,
          peekRows: [],
          hexAddress: info.baseAddress || null,
          hexChunk: null,
          hexPrevBytes: [],
        });
        void get().loadModules();
        const currentWatch = get().watch;
        if (currentWatch.some((w) => w.pointerChain)) {
          const chains = currentWatch.filter((w) => w.pointerChain).map((w) => w.pointerChain!);
          const resolved = await invoke<(number | null)[]>("resolve_pointers", { chains }).catch(() => []);
          let idx = 0;
          set({
            watch: currentWatch.map((w) => {
              if (!w.pointerChain) return w;
              const addr = resolved[idx++];
              return addr != null ? { ...w, address: addr } : w;
            }),
          });
        }
        syncWatch();
      } catch (e) {
        get().setNotice(errMsg(e));
      }
    },

    loadSettings: async () => {
      try {
        set({ settings: await invoke<KestrelSettings>("get_settings") });
      } catch (e) {
        console.warn("loadSettings:", e);
      }
    },

    saveSettings: async (next) => {
      try {
        const saved = await invoke<KestrelSettings>("update_settings", { newSettings: next });
        set({ settings: saved, settingsOpen: false });
        get().setNotice("Settings saved.");
      } catch (e) {
        get().setNotice(errMsg(e));
      }
    },

    firstScan: async () => {
      const { scanValue, scanType, attached } = get();
      if (!attached) return get().setNotice("Attach to a process first (Ctrl+K).");
      set({ scanning: true });
      try {
        const s = await invoke<ScanSummary>("first_scan", { value: scanValue, scanType });
        clearScanView(s, true);
        if (s.truncated) get().setNotice("Hit cap reached - results truncated. Narrow the value.");
      } catch (e) {
        get().setNotice(errMsg(e));
      } finally {
        set({ scanning: false });
      }
    },

    nextScan: async () => {
      const { scanValue, scanMode } = get();
      set({ scanning: true });
      try {
        const s = await invoke<ScanSummary>("next_scan", { value: scanValue, mode: scanMode });
        clearScanView(s, true);
      } catch (e) {
        get().setNotice(errMsg(e));
      } finally {
        set({ scanning: false });
      }
    },

    resetScan: async () => {
      await invoke("reset_scan");
      clearScanView(null, false);
    },

    newWorkspace: async () => {
      await invoke("reset_scan");
      clearScanView(null, false);
      set({ watch: [], selected: null, peekRows: [] });
      syncWatch();
    },

    ensurePage: async (page) => {
      const { pages, scanId } = get();
      if (!scanId || pages[page] || inflight.has(page)) return;
      inflight.add(page);
      try {
        const res = await invoke<ScanPage>("get_scan_page", { offset: page * PAGE_SIZE, limit: PAGE_SIZE });
        if (res.scanId === get().scanId) set((s) => ({ pages: { ...s.pages, [page]: res.hits } }));
      } finally {
        inflight.delete(page);
      }
    },

    setVisible: (reads) => set({ visible: reads }),

    select: (address, type) =>
      set({
        selected: { address, type },
        peekRows: [],
        peekFlash: {},
        hexAddress: get().hexAddress ?? address,
      }),

    addWatch: (address, type, description) => {
      const n = get().watchCounter + 1;
      const existing = get().watch.find((w) => w.address === address && w.type === type);
      if (existing) return;
      const entry: WatchEntry = {
        id: crypto.randomUUID(),
        description: description ?? `Address #${n}`,
        address,
        type,
        frozen: false,
        freezeValue: get().live[liveKey(address, type)] ?? "0",
        pointerChain: null,
      };
      set((s) => ({ watch: [...s.watch, entry], watchCounter: n }));
      syncWatch();
    },

    updateWatch: (id, patch) => {
      set((s) => ({ watch: s.watch.map((w) => (w.id === id ? { ...w, ...patch } : w)) }));
      syncWatch();
    },

    bindPointerChain: (id, chain, resolvedAddress) => {
      set((s) => ({
        watch: s.watch.map((w) =>
          w.id === id
            ? { ...w, pointerChain: chain, address: resolvedAddress ?? w.address }
            : w,
        ),
        pointerTargetWatchId: null,
      }));
      syncWatch();
    },

    removeWatch: (id) => {
      set((s) => ({ watch: s.watch.filter((w) => w.id !== id) }));
      syncWatch();
    },

    clearWatch: () => {
      set({ watch: [] });
      syncWatch();
    },

    setFrozen: (id, frozen) => {
      const w = get().watch.find((x) => x.id === id);
      if (!w) return;
      const cur = get().live[watchLiveKey(w)] ?? get().live[liveKey(w.address, w.type)];
      if (frozen && cur === undefined) return get().setNotice("No live value yet - cannot freeze.");
      get().updateWatch(id, { frozen, freezeValue: frozen ? cur : w.freezeValue });
    },

    freezeAll: (frozen) => {
      const { live } = get();
      set((s) => ({
        watch: s.watch.map((w) => {
          const cur = live[watchLiveKey(w)] ?? live[liveKey(w.address, w.type)];
          if (frozen && cur === undefined) return w;
          return { ...w, frozen, freezeValue: frozen ? cur : w.freezeValue };
        }),
      }));
      syncWatch();
    },

    writeWatchValue: async (id, value) => {
      const w = get().watch.find((x) => x.id === id);
      if (!w) return;
      try {
        await invoke("write_value", {
          address: w.address,
          ty: w.type,
          value,
          pointerChain: w.pointerChain ?? null,
        });
        if (w.frozen) get().updateWatch(id, { freezeValue: value });
      } catch (e) {
        get().setNotice(errMsg(e));
      }
    },

    bumpWatch: async (id, delta) => {
      const w = get().watch.find((x) => x.id === id);
      const cur = w && (get().live[watchLiveKey(w)] ?? get().live[liveKey(w.address, w.type)]);
      if (!w || cur === undefined) return;
      try {
        await get().writeWatchValue(id, bump(cur, w.type, delta));
      } catch (e) {
        get().setNotice(errMsg(e));
      }
    },

    setWatchType: (id, type) => get().updateWatch(id, { type, frozen: false }),

    setMasterFreeze: (on) => {
      set({ masterFreeze: on });
      invoke("set_master_freeze", { enabled: on }).catch((e) => get().setNotice(errMsg(e)));
    },

    saveProfile: async () => {
      try {
        const { attached, watch } = get();
        const path = await save({
          title: "Save Kestrel Profile",
          defaultPath: attached ? `${attached.name.replace(/\.exe$/i, "")}.kestrel` : "profile.kestrel",
          filters: [{ name: "Kestrel Profile", extensions: ["kestrel"] }],
        });
        if (!path) return;
        const profile: KestrelProfile = {
          version: 1,
          targetProcess: attached?.name ?? null,
          savedAt: new Date().toISOString(),
          watchEntries: watch,
        };
        await invoke("save_kestrel_profile", { path, profile });
        get().setNotice(`Saved profile (${watch.length} entries).`);
      } catch (e) {
        get().setNotice(errMsg(e));
      }
    },

    loadProfile: async () => {
      try {
        const selected = await open({
          title: "Load Kestrel Profile",
          multiple: false,
          filters: [{ name: "Kestrel Profile", extensions: ["kestrel"] }],
        });
        if (!selected || Array.isArray(selected)) return;
        const profile = await invoke<KestrelProfile>("load_kestrel_profile", { path: selected });
        set({
          watch: profile.watchEntries,
          watchCounter: profile.watchEntries.length,
        });
        get().setNotice(`Loaded ${profile.watchEntries.length} watch entries.`);
      } catch (e) {
        get().setNotice(errMsg(e));
      }
    },

    poll: async () => {
      if (polling || !get().attached) return;
      polling = true;
      try {
        const { visible, watch, selected, inspectorTab, hexAddress, settings } = get();
        const reads: { key: string; req: LiveRead }[] = [];
        const seenVisible = new Set<string>();
        for (const r of visible) {
          const k = liveKey(r.address, r.type);
          if (!seenVisible.has(k)) {
            seenVisible.add(k);
            reads.push({ key: k, req: r });
          }
        }
        for (const w of watch) {
          reads.push({
            key: watchLiveKey(w),
            req: { address: w.address, type: w.type, pointerChain: w.pointerChain ?? null },
          });
        }

        if (reads.length) {
          const vals = await invoke<(string | null)[]>("read_live_values", {
            reads: reads.map((x) => x.req),
          });
          const live = { ...get().live };
          const flash = { ...get().flash };
          reads.forEach((item, i) => {
            const v = vals[i];
            if (v === null) return;
            const old = live[item.key];
            if (old !== undefined && old !== v) {
              const dir = Number(v) > Number(old) ? 1 : -1;
              flash[item.key] = { dir, tick: ++tick };
            }
            live[item.key] = v;
          });
          set({ live, flash });
        }

        const ptrWatch = get().watch.filter((w) => w.pointerChain);
        if (ptrWatch.length) {
          const resolved = await invoke<(number | null)[]>("resolve_pointers", {
            chains: ptrWatch.map((w) => w.pointerChain!),
          });
          let idx = 0;
          let changed = false;
          const nextWatch = get().watch.map((w) => {
            if (!w.pointerChain) return w;
            const addr = resolved[idx++];
            if (addr != null && addr !== w.address) {
              changed = true;
              return { ...w, address: addr };
            }
            return w;
          });
          if (changed) set({ watch: nextWatch });
        }

        if (inspectorTab === "peeker" && selected) {
          const rows = await invoke<PeekRow[]>("peek_struct", {
            baseAddress: selected.address,
            beforeBytes: PEEK_BEFORE,
            afterBytes: PEEK_AFTER,
          });
          const prev = get().peekRows;
          const pf = { ...get().peekFlash };
          if (prev.length === rows.length) {
            rows.forEach((r, i) => {
              if (prev[i].hex !== r.hex) pf[r.offset] = ++tick;
            });
          }
          if (get().selected?.address === selected.address) set({ peekRows: rows, peekFlash: pf });
        }

        if (inspectorTab === "hex" && hexAddress != null) {
          const rowBytes = settings.hexBytesPerRow === 32 ? 32 : 16;
          const size = rowBytes * 24;
          const chunk = await invoke<HexChunk>("read_memory_chunk", {
            address: hexAddress,
            size,
          });
          const prevChunk = get().hexChunk;
          const prevBytes =
            prevChunk && prevChunk.address === chunk.address ? prevChunk.bytes : chunk.bytes;
          if (get().hexAddress === hexAddress) {
            set({ hexChunk: chunk, hexPrevBytes: prevBytes });
          }
        }
      } catch (e) {
        const m = errMsg(e);
        if (!m.includes("no process attached")) console.warn(m);
      } finally {
        polling = false;
      }
    },

    startPolling: () => {
      const id = window.setInterval(() => void get().poll(), 200);
      return () => window.clearInterval(id);
    },
  };
});
