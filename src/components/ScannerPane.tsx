import { useEffect, useRef } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { RotateCcw, Search, StepForward } from "lucide-react";
import {
  PAGE_SIZE,
  liveKey,
  useKestrelStore,
} from "../store/useKestrelStore";
import {
  VALUE_TYPE_LABEL,
  fmtAddr,
  type LiveRead,
  type ScanMode,
  type ScanType,
} from "../types/kestrel";

const SCAN_MODES: { id: ScanMode; label: string }[] = [
  { id: "exact", label: "Exact" },
  { id: "increased", label: "Increased" },
  { id: "decreased", label: "Decreased" },
  { id: "changed", label: "Changed" },
  { id: "unchanged", label: "Unchanged" },
];

const SCAN_TYPES: { id: ScanType; label: string }[] = [
  { id: "all", label: "All Types" },
  { id: "int32", label: "Int32" },
  { id: "int64", label: "Int64" },
  { id: "float", label: "Float" },
  { id: "double", label: "Double" },
];

export default function ScannerPane() {
  const attached = useKestrelStore((s) => s.attached);
  const scanValue = useKestrelStore((s) => s.scanValue);
  const scanMode = useKestrelStore((s) => s.scanMode);
  const scanType = useKestrelStore((s) => s.scanType);
  const scanActive = useKestrelStore((s) => s.scanActive);
  const scanning = useKestrelStore((s) => s.scanning);
  const total = useKestrelStore((s) => s.total);
  const pages = useKestrelStore((s) => s.pages);
  const live = useKestrelStore((s) => s.live);
  const flash = useKestrelStore((s) => s.flash);
  const selected = useKestrelStore((s) => s.selected);

  const setScanValue = useKestrelStore((s) => s.setScanValue);
  const setScanMode = useKestrelStore((s) => s.setScanMode);
  const setScanType = useKestrelStore((s) => s.setScanType);
  const firstScan = useKestrelStore((s) => s.firstScan);
  const nextScan = useKestrelStore((s) => s.nextScan);
  const resetScan = useKestrelStore((s) => s.resetScan);
  const ensurePage = useKestrelStore((s) => s.ensurePage);
  const setVisible = useKestrelStore((s) => s.setVisible);
  const select = useKestrelStore((s) => s.select);
  const addWatch = useKestrelStore((s) => s.addWatch);

  const parentRef = useRef<HTMLDivElement>(null);

  const virtualizer = useVirtualizer({
    count: total,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 28,
    overscan: 10,
  });

  const items = virtualizer.getVirtualItems();

  useEffect(() => {
    if (total === 0) {
      setVisible([]);
      return;
    }
    const neededPages = new Set<number>();
    const reads: LiveRead[] = [];
    for (const item of items) {
      const p = Math.floor(item.index / PAGE_SIZE);
      neededPages.add(p);
      const hit = pages[p]?.[item.index % PAGE_SIZE];
      if (hit) reads.push({ address: hit.address, type: hit.type });
    }
    neededPages.forEach((p) => void ensurePage(p));
    setVisible(reads);
  }, [items, pages, total, ensurePage, setVisible]);

  const needsValue = !scanActive || scanMode === "exact";

  const onInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && !scanning && attached) {
      if (scanActive) void nextScan();
      else void firstScan();
    }
  };

  return (
    <section className="w-[55%] min-w-0 flex flex-col bg-panel border-r border-hairline">
      {/* Control Toolbar */}
      <div className="p-2.5 border-b border-hairline space-y-2">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <input
              type="text"
              value={scanValue}
              onChange={(e) => setScanValue(e.target.value)}
              onKeyDown={onInputKeyDown}
              disabled={!needsValue || !attached}
              placeholder={
                !attached
                  ? "Attach a process (Ctrl+K)..."
                  : needsValue
                    ? "Enter numeric value (e.g. 1000, 100.0)..."
                    : `Mode: ${scanMode} (no value needed)`
              }
              className="num w-full h-7 px-2.5 rounded-md bg-canvas border border-hairline text-[#E6EDF3] placeholder:text-muted/60 disabled:opacity-45"
            />
          </div>
          <button
            onClick={() => void firstScan()}
            disabled={!attached || scanning || !scanValue.trim()}
            className="h-7 px-2.5 rounded-md bg-accent text-[#090B0E] font-semibold flex items-center gap-1.5 hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Search size={12} />
            <span>First Scan</span>
          </button>
          <button
            onClick={() => void nextScan()}
            disabled={!attached || !scanActive || scanning || (scanMode === "exact" && !scanValue.trim())}
            className="h-7 px-2.5 rounded-md bg-elevated border border-hairline text-[#E6EDF3] font-medium flex items-center gap-1.5 hover:border-accent/60 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <StepForward size={12} className="text-accent" />
            <span>Next Scan</span>
          </button>
          <button
            onClick={() => void resetScan()}
            disabled={!scanActive || scanning}
            title="Reset scan"
            className="h-7 px-2 rounded-md bg-elevated border border-hairline text-muted hover:text-[#E6EDF3] hover:border-hairline/80 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <RotateCcw size={12} />
          </button>
        </div>

        {/* Mode & Type Pills */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1 bg-canvas p-0.5 rounded-md border border-hairline">
            {SCAN_MODES.map((m) => {
              const disabled = !scanActive && m.id !== "exact";
              const active = scanMode === m.id;
              return (
                <button
                  key={m.id}
                  disabled={disabled}
                  onClick={() => setScanMode(m.id)}
                  className={`h-5 px-2 rounded text-[11px] font-medium transition-colors ${
                    active
                      ? "bg-accent/20 text-accent border border-accent/40"
                      : "text-muted hover:text-[#E6EDF3] border border-transparent"
                  } disabled:opacity-35 disabled:cursor-not-allowed`}
                >
                  {m.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1 bg-canvas p-0.5 rounded-md border border-hairline">
            {SCAN_TYPES.map((t) => {
              const active = scanType === t.id;
              return (
                <button
                  key={t.id}
                  disabled={scanActive}
                  onClick={() => setScanType(t.id)}
                  className={`h-5 px-2 rounded text-[11px] font-medium transition-colors ${
                    active
                      ? "bg-accent/20 text-accent border border-accent/40"
                      : "text-muted hover:text-[#E6EDF3] border border-transparent"
                  } disabled:opacity-50 disabled:cursor-not-allowed`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Table Header */}
      <div className="h-7 shrink-0 grid grid-cols-[160px_76px_1fr_1fr] items-center px-3 border-b border-hairline bg-canvas/60 section-title">
        <span>Address</span>
        <span>Type</span>
        <span>Value</span>
        <span>Previous</span>
      </div>

      {/* Virtualized Results */}
      <div ref={parentRef} className="flex-1 min-h-0 overflow-y-auto relative">
        {total === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-muted gap-2.5 px-6 text-center">
            <img
              src="/brand/kestrel-mark.svg"
              alt=""
              width={28}
              height={28}
              draggable={false}
              className="w-7 h-7 opacity-40 select-none"
            />
            <div className="text-[12px]">
              {attached
                ? scanActive
                  ? "0 matching addresses found. Reset to start a new scan."
                  : "Enter a value and run First Scan to search writable memory."
                : "Press Ctrl+K or click the Process Pill to attach to a target process."}
            </div>
          </div>
        ) : (
          <div style={{ height: `${virtualizer.getTotalSize()}px`, position: "relative", width: "100%" }}>
            {items.map((row) => {
              const hit = pages[Math.floor(row.index / PAGE_SIZE)]?.[row.index % PAGE_SIZE];
              const k = hit ? liveKey(hit.address, hit.type) : "";
              const val = hit ? live[k] : undefined;
              const fl = hit ? flash[k] : undefined;
              const isSelected =
                hit && selected?.address === hit.address && selected?.type === hit.type;

              return (
                <div
                  key={row.key}
                  style={{
                    position: "absolute",
                    top: 0,
                    left: 0,
                    width: "100%",
                    height: `${row.size}px`,
                    transform: `translateY(${row.start}px)`,
                  }}
                  onClick={() => hit && select(hit.address, hit.type)}
                  onDoubleClick={() => hit && addWatch(hit.address, hit.type)}
                  className={`grid grid-cols-[160px_76px_1fr_1fr] items-center px-3 border-b border-hairline/50 cursor-pointer transition-colors ${
                    isSelected ? "bg-accent/12 border-l-2 border-l-accent" : "hover:bg-elevated"
                  }`}
                >
                  {hit ? (
                    <>
                      <span className="num text-accent/90 truncate">{fmtAddr(hit.address)}</span>
                      <span>
                        <span className="px-1.5 py-0.5 rounded bg-elevated border border-hairline text-[10px] text-muted">
                          {VALUE_TYPE_LABEL[hit.type]}
                        </span>
                      </span>
                      <span
                        key={fl ? `${k}:${fl.tick}` : k}
                        className={`num truncate pr-2 rounded px-1 -mx-1 ${
                          fl ? (fl.dir > 0 ? "flash-up" : "flash-down") : ""
                        }`}
                      >
                        {val ?? hit.previous}
                      </span>
                      <span className="num text-muted truncate">{hit.previous}</span>
                    </>
                  ) : (
                    <span className="col-span-4 num text-muted/50">loading…</span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
