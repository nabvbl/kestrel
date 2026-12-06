import { useEffect, useMemo, useRef, useState } from "react";
import { AppWindow, Cpu, Loader2 } from "lucide-react";
import { useKestrelStore } from "../store/useKestrelStore";

type Tab = "apps" | "all";

export default function ProcessPalette() {
  const open = useKestrelStore((s) => s.paletteOpen);
  const processes = useKestrelStore((s) => s.processes);
  const loading = useKestrelStore((s) => s.loadingProcesses);
  const setPalette = useKestrelStore((s) => s.setPalette);
  const loadProcesses = useKestrelStore((s) => s.loadProcesses);
  const attach = useKestrelStore((s) => s.attach);

  const [tab, setTab] = useState<Tab>("apps");
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      setQuery("");
      setIndex(0);
      setTab("apps");
      void loadProcesses();
    }
  }, [open, loadProcesses]);

  const appCount = useMemo(() => processes.filter((p) => p.hasWindow).length, [processes]);

  const filtered = useMemo(() => {
    const base = tab === "apps" ? processes.filter((p) => p.hasWindow) : processes;
    const q = query.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.windowTitle?.toLowerCase().includes(q) ?? false) ||
        String(p.pid).includes(q) ||
        p.pid.toString(16).toLowerCase().includes(q),
    );
  }, [processes, tab, query]);

  useEffect(() => {
    setIndex(0);
  }, [query, tab]);

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-i="${index}"]`)?.scrollIntoView({ block: "nearest" });
  }, [index]);

  if (!open) return null;

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") setPalette(false);
    else if (e.key === "ArrowDown") {
      e.preventDefault();
      setIndex((i) => Math.min(i + 1, Math.max(0, filtered.length - 1)));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter" && filtered[index]) {
      void attach(filtered[index].pid);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] bg-black/65 backdrop-blur-[2px]"
      onMouseDown={() => setPalette(false)}
    >
      <div
        className="w-[640px] max-w-[94vw] rounded-xl bg-elevated border border-hairline shadow-2xl shadow-black/70 overflow-hidden"
        onMouseDown={(e) => e.stopPropagation()}
      >
        {/* Tabs + Search */}
        <div className="flex items-center justify-between px-3 pt-2.5 pb-2 border-b border-hairline bg-panel">
          <div className="flex items-center gap-1 bg-canvas p-0.5 rounded-md border border-hairline">
            <button
              onClick={() => setTab("apps")}
              className={`h-6 px-2.5 rounded text-[11px] font-medium flex items-center gap-1.5 ${
                tab === "apps"
                  ? "bg-accent/20 text-accent border border-accent/40"
                  : "text-muted hover:text-[#E6EDF3] border border-transparent"
              }`}
            >
              <AppWindow size={11} />
              <span>Applications ({appCount})</span>
            </button>
            <button
              onClick={() => setTab("all")}
              className={`h-6 px-2.5 rounded text-[11px] font-medium flex items-center gap-1.5 ${
                tab === "all"
                  ? "bg-accent/20 text-accent border border-accent/40"
                  : "text-muted hover:text-[#E6EDF3] border border-transparent"
              }`}
            >
              <Cpu size={11} />
              <span>All Processes ({processes.length})</span>
            </button>
          </div>
          {loading && <Loader2 size={13} className="animate-spin text-accent" />}
        </div>

        <input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder="Search by window title, process name, decimal PID, or hex PID..."
          className="w-full h-10 px-4 bg-canvas/50 border-b border-hairline text-[12px] placeholder:text-muted outline-none"
        />

        {/* Process List */}
        <div ref={listRef} className="max-h-[380px] overflow-y-auto py-1">
          {filtered.length === 0 && (
            <div className="px-4 py-8 text-center text-muted">
              {loading ? "Enumerating processes and icons..." : "No matching processes"}
            </div>
          )}
          {filtered.map((p, i) => (
            <div
              key={p.pid}
              data-i={i}
              onMouseMove={() => setIndex(i)}
              onClick={() => void attach(p.pid)}
              className={`flex items-center gap-3 h-10 px-4 cursor-pointer border-b border-hairline/30 ${
                i === index ? "bg-accent/15" : "hover:bg-panel/60"
              }`}
            >
              {p.iconBase64 ? (
                <img
                  src={`data:image/png;base64,${p.iconBase64}`}
                  alt=""
                  className="w-5 h-5 shrink-0"
                />
              ) : (
                <div className="w-5 h-5 rounded bg-canvas border border-hairline grid place-items-center shrink-0">
                  <Cpu size={11} className="text-muted" />
                </div>
              )}

              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-medium truncate text-[#E6EDF3]">
                    {p.windowTitle ?? p.name}
                  </span>
                  {p.windowTitle && (
                    <span className="text-[11px] text-muted truncate">({p.name})</span>
                  )}
                </div>
              </div>

              <span className="px-1.5 py-0.5 rounded bg-canvas border border-hairline text-[10px] font-semibold text-accent">
                {p.arch}
              </span>
              <span className="num text-[11px] text-muted w-[124px] text-right">
                {p.pid} <span className="text-muted/60">/ 0x{p.pid.toString(16).toUpperCase()}</span>
              </span>
            </div>
          ))}
        </div>

        <div className="flex items-center gap-3 h-8 px-4 border-t border-hairline bg-panel text-[11px] text-muted">
          <span>↑↓ navigate</span>
          <span>↵ attach</span>
          <span>esc close</span>
          <span className="ml-auto num">{filtered.length} shown</span>
        </div>
      </div>
    </div>
  );
}
