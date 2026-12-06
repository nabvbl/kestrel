import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Link2, Loader2, Radar, X } from "lucide-react";
import { useKestrelStore } from "../store/useKestrelStore";
import { fmtAddr, fmtPointerChain, type PointerChain } from "../types/kestrel";

const OFFSET_OPTIONS = [
  { label: "0x400", value: 0x400 },
  { label: "0x800", value: 0x800 },
  { label: "0x1000", value: 0x1000 },
];

export default function PointerScannerModal() {
  const targetWatchId = useKestrelStore((s) => s.pointerTargetWatchId);
  const watch = useKestrelStore((s) => s.watch);
  const setTargetWatchId = useKestrelStore((s) => s.setPointerTargetWatchId);
  const bindPointerChain = useKestrelStore((s) => s.bindPointerChain);
  const setNotice = useKestrelStore((s) => s.setNotice);

  const entry = watch.find((w) => w.id === targetWatchId) ?? null;

  const [maxDepth, setMaxDepth] = useState(3);
  const [maxOffset, setMaxOffset] = useState(0x800);
  const [scanning, setScanning] = useState(false);
  const [chains, setChains] = useState<PointerChain[]>([]);
  const [resolvedAddrs, setResolvedAddrs] = useState<(number | null)[]>([]);
  const [liveValues, setLiveValues] = useState<(string | null)[]>([]);

  useEffect(() => {
    if (!entry) {
      setChains([]);
      setResolvedAddrs([]);
      setLiveValues([]);
    }
  }, [entry?.id]);

  if (!entry) return null;

  const runScan = async () => {
    setScanning(true);
    try {
      const found = await invoke<PointerChain[]>("scan_pointers", {
        targetAddress: entry.address,
        maxDepth,
        maxOffset,
        maxResults: 500,
      });
      setChains(found);
      if (found.length > 0) {
        const [addrs, vals] = await Promise.all([
          invoke<(number | null)[]>("resolve_pointers", { chains: found }),
          invoke<(string | null)[]>("read_live_values", {
            reads: found.map((c) => ({ address: entry.address, type: entry.type, pointerChain: c })),
          }),
        ]);
        setResolvedAddrs(addrs);
        setLiveValues(vals);
      } else {
        setResolvedAddrs([]);
        setLiveValues([]);
      }
    } catch (e) {
      setNotice(typeof e === "string" ? e : String(e));
    } finally {
      setScanning(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-[2px]"
      onMouseDown={() => setTargetWatchId(null)}
    >
      <div
        className="w-[740px] max-w-[94vw] max-h-[82vh] flex flex-col rounded-xl bg-panel border border-hairline shadow-2xl shadow-black/70 overflow-hidden"
        onMouseDown={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="h-11 shrink-0 flex items-center justify-between px-4 border-b border-hairline bg-elevated">
          <div className="flex items-center gap-2">
            <Radar size={14} className="text-accent" />
            <span className="font-semibold text-[13px]">ASLR Pointer Scanner</span>
            <span className="text-muted">•</span>
            <span className="text-muted truncate max-w-[200px]">{entry.description}</span>
            <span className="num text-accent">{fmtAddr(entry.address)}</span>
          </div>
          <button
            onClick={() => setTargetWatchId(null)}
            className="w-6 h-6 rounded grid place-items-center text-muted hover:text-[#E6EDF3] hover:bg-panel"
          >
            <X size={14} />
          </button>
        </div>

        {/* Controls */}
        <div className="p-3 border-b border-hairline flex flex-wrap items-center gap-3 bg-canvas/50">
          <div className="flex items-center gap-1.5">
            <span className="section-title">Max Depth</span>
            <div className="flex items-center gap-1 bg-panel p-0.5 rounded-md border border-hairline">
              {[1, 2, 3, 4, 5].map((d) => (
                <button
                  key={d}
                  onClick={() => setMaxDepth(d)}
                  className={`num h-6 w-7 rounded text-[11px] font-medium ${
                    maxDepth === d
                      ? "bg-accent/20 text-accent border border-accent/40"
                      : "text-muted hover:text-[#E6EDF3] border border-transparent"
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="section-title">Max Offset</span>
            <div className="flex items-center gap-1 bg-panel p-0.5 rounded-md border border-hairline">
              {OFFSET_OPTIONS.map((o) => (
                <button
                  key={o.value}
                  onClick={() => setMaxOffset(o.value)}
                  className={`num h-6 px-2 rounded text-[11px] font-medium ${
                    maxOffset === o.value
                      ? "bg-accent/20 text-accent border border-accent/40"
                      : "text-muted hover:text-[#E6EDF3] border border-transparent"
                  }`}
                >
                  {o.label}
                </button>
              ))}
            </div>
          </div>

          <button
            onClick={() => void runScan()}
            disabled={scanning}
            className="ml-auto h-7 px-3 rounded-md bg-accent text-[#090B0E] font-semibold flex items-center gap-1.5 hover:brightness-110 disabled:opacity-50"
          >
            {scanning ? <Loader2 size={12} className="animate-spin" /> : <Radar size={12} />}
            <span>{scanning ? "Scanning…" : "Scan Pointers"}</span>
          </button>
        </div>

        {/* Column Headers */}
        <div className="h-7 shrink-0 grid grid-cols-[1fr_130px_90px_140px] items-center px-4 border-b border-hairline bg-canvas/70 section-title">
          <span>Pointer Chain</span>
          <span>Resolved</span>
          <span>Live Value</span>
          <span className="text-right">Action</span>
        </div>

        {/* Results */}
        <div className="flex-1 min-h-[260px] overflow-y-auto">
          {chains.length === 0 ? (
            <div className="h-[260px] flex items-center justify-center text-muted text-[12px] px-6 text-center">
              {scanning
                ? "Snapshotting process pointers and searching static module roots…"
                : 'Click "Scan Pointers" to discover static module chains pointing to this address.'}
            </div>
          ) : (
            chains.map((chain, i) => {
              const resolved = resolvedAddrs[i];
              const val = liveValues[i];
              return (
                <div
                  key={`${chain.moduleName}:${chain.baseOffset}:${chain.offsets.join(",")}`}
                  className="h-8 grid grid-cols-[1fr_130px_90px_140px] items-center px-4 border-b border-hairline/50 hover:bg-elevated"
                >
                  <span className="num text-[11px] truncate pr-3 text-[#E6EDF3]">
                    {fmtPointerChain(chain)}
                  </span>
                  <span className="num text-[11px] text-muted truncate">
                    {resolved != null ? fmtAddr(resolved) : "—"}
                  </span>
                  <span className="num text-[11px] text-up truncate">{val ?? "—"}</span>
                  <div className="flex justify-end">
                    <button
                      onClick={() => bindPointerChain(entry.id, chain, resolved ?? undefined)}
                      className="h-6 px-2 rounded bg-accent/15 border border-accent/40 text-accent text-[11px] font-medium flex items-center gap-1 hover:bg-accent/25"
                    >
                      <Link2 size={11} />
                      <span>Bind to Watch Entry</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="h-8 shrink-0 flex items-center justify-between px-4 border-t border-hairline bg-elevated text-[11px] text-muted">
          <span>Sorted by shortest depth and smallest total offset</span>
          <span className="num">{chains.length} chains</span>
        </div>
      </div>
    </div>
  );
}
