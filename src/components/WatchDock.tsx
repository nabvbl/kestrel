import { useState } from "react";
import { Check, Lock, Radar, Snowflake, Trash2, Unlock } from "lucide-react";
import { liveKey, useKestrelStore, watchLiveKey } from "../store/useKestrelStore";
import { fmtAddr, fmtPointerChain, type ValueType } from "../types/kestrel";

const TYPES: { id: ValueType; label: string }[] = [
  { id: "int32", label: "Int32" },
  { id: "int64", label: "Int64" },
  { id: "float", label: "Float" },
  { id: "double", label: "Double" },
];

export default function WatchDock({
  heightPct,
  onResizeStart,
}: {
  heightPct: number;
  onResizeStart: (e: React.MouseEvent) => void;
}) {
  const watch = useKestrelStore((s) => s.watch);
  const live = useKestrelStore((s) => s.live);
  const flash = useKestrelStore((s) => s.flash);
  const setFrozen = useKestrelStore((s) => s.setFrozen);
  const freezeAll = useKestrelStore((s) => s.freezeAll);
  const updateWatch = useKestrelStore((s) => s.updateWatch);
  const removeWatch = useKestrelStore((s) => s.removeWatch);
  const clearWatch = useKestrelStore((s) => s.clearWatch);
  const writeWatchValue = useKestrelStore((s) => s.writeWatchValue);
  const bumpWatch = useKestrelStore((s) => s.bumpWatch);
  const setWatchType = useKestrelStore((s) => s.setWatchType);
  const select = useKestrelStore((s) => s.select);
  const setPointerTargetWatchId = useKestrelStore((s) => s.setPointerTargetWatchId);

  const [editDescId, setEditDescId] = useState<string | null>(null);
  const [editDescVal, setEditDescVal] = useState("");
  const [editValId, setEditValId] = useState<string | null>(null);
  const [editValText, setEditValText] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const commitDesc = (id: string) => {
    if (editDescVal.trim()) updateWatch(id, { description: editDescVal.trim() });
    setEditDescId(null);
  };

  const commitVal = (id: string) => {
    if (editValText.trim()) void writeWatchValue(id, editValText.trim());
    setEditValId(null);
  };

  const copyAddr = (id: string, addr: number) => {
    void navigator.clipboard.writeText(fmtAddr(addr));
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 900);
  };

  return (
    <section
      style={{ height: `${heightPct}%` }}
      className="shrink-0 flex flex-col bg-panel border-t border-hairline relative"
    >
      {/* Draggable top resize handle */}
      <div
        onMouseDown={onResizeStart}
        title="Drag to resize Watch Dock"
        className="h-1.5 -mt-0.5 w-full cursor-row-resize hover:bg-accent/50 transition-colors"
      />

      {/* Dock Header */}
      <div className="h-8 shrink-0 flex items-center justify-between px-3 border-b border-hairline">
        <div className="flex items-center gap-2">
          <span className="section-title font-semibold">Watch Dock</span>
          <span className="num px-1.5 py-0.5 rounded bg-elevated border border-hairline text-[10px] text-muted">
            {watch.length}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => freezeAll(true)}
            disabled={watch.length === 0}
            className="h-6 px-2 rounded bg-elevated border border-hairline text-[11px] text-ice flex items-center gap-1 hover:border-ice/50 disabled:opacity-40"
          >
            <Lock size={11} />
            <span>Freeze All</span>
          </button>
          <button
            onClick={() => freezeAll(false)}
            disabled={watch.length === 0}
            className="h-6 px-2 rounded bg-elevated border border-hairline text-[11px] text-muted flex items-center gap-1 hover:text-[#E6EDF3] disabled:opacity-40"
          >
            <Unlock size={11} />
            <span>Unfreeze All</span>
          </button>
          <button
            onClick={clearWatch}
            disabled={watch.length === 0}
            className="h-6 px-2 rounded bg-elevated border border-hairline text-[11px] text-muted hover:text-down hover:border-down/40 disabled:opacity-40"
          >
            Clear Watchlist
          </button>
        </div>
      </div>

      {/* Column Headers */}
      <div className="h-7 shrink-0 grid grid-cols-[48px_1.2fr_155px_92px_1fr_290px] items-center px-3 border-b border-hairline bg-canvas/60 section-title">
        <span className="text-center">Frz</span>
        <span>Description</span>
        <span>Address</span>
        <span>Type</span>
        <span>Value</span>
        <span className="text-right">Quick Actions</span>
      </div>

      {/* Rows */}
      <div className="flex-1 min-h-0 overflow-y-auto">
        {watch.length === 0 ? (
          <div className="h-full flex items-center justify-center text-muted text-[12px]">
            Double-click any scan result or click + Watch in the Struct Peeker to pin addresses here.
          </div>
        ) : (
          watch.map((w) => {
            const k = watchLiveKey(w);
            const cur = live[k] ?? live[liveKey(w.address, w.type)];
            const fl = flash[k] ?? flash[liveKey(w.address, w.type)];
            const displayVal = cur ?? w.freezeValue;

            return (
              <div
                key={w.id}
                onClick={() => select(w.address, w.type)}
                className={`h-8 grid grid-cols-[48px_1.2fr_155px_92px_1fr_290px] items-center px-3 border-b border-hairline/50 cursor-pointer transition-colors ${
                  w.frozen ? "bg-ice/5 border-l-2 border-l-ice" : "hover:bg-elevated"
                }`}
              >
                {/* Freeze Checkbox */}
                <div className="flex justify-center" onClick={(e) => e.stopPropagation()}>
                  <button
                    onClick={() => setFrozen(w.id, !w.frozen)}
                    title={w.frozen ? "Unfreeze" : "Freeze at current value"}
                    className={`w-5 h-5 rounded border grid place-items-center transition-colors ${
                      w.frozen
                        ? "bg-ice/20 border-ice text-ice"
                        : "bg-canvas border-hairline text-muted/40 hover:border-ice/50 hover:text-ice/70"
                    }`}
                  >
                    <Snowflake size={11} />
                  </button>
                </div>

                {/* Description */}
                <div
                  className="pr-2 truncate"
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    setEditDescId(w.id);
                    setEditDescVal(w.description);
                  }}
                >
                  {editDescId === w.id ? (
                    <input
                      autoFocus
                      value={editDescVal}
                      onChange={(e) => setEditDescVal(e.target.value)}
                      onBlur={() => commitDesc(w.id)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") commitDesc(w.id);
                        if (e.key === "Escape") setEditDescId(null);
                      }}
                      onClick={(e) => e.stopPropagation()}
                      className="w-full h-6 px-1.5 rounded bg-canvas border border-accent text-[#E6EDF3]"
                    />
                  ) : (
                    <span className="truncate" title="Double-click to rename">
                      {w.description}
                    </span>
                  )}
                </div>

                {/* Address */}
                <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                  {w.pointerChain && (
                    <span
                      title={fmtPointerChain(w.pointerChain)}
                      className="px-1 py-0.2 rounded bg-accent/15 border border-accent/40 text-accent text-[9px] font-semibold tracking-wider"
                    >
                      PTR
                    </span>
                  )}
                  <button
                    onClick={() => copyAddr(w.id, w.address)}
                    title={w.pointerChain ? fmtPointerChain(w.pointerChain) : "Click to copy hex address"}
                    className="num text-accent/90 hover:text-accent flex items-center gap-1"
                  >
                    <span>{fmtAddr(w.address)}</span>
                    {copiedId === w.id && <Check size={11} className="text-up" />}
                  </button>
                </div>

                {/* Type dropdown */}
                <div className="pr-2" onClick={(e) => e.stopPropagation()}>
                  <select
                    value={w.type}
                    onChange={(e) => setWatchType(w.id, e.target.value as ValueType)}
                    className="h-6 px-1.5 rounded bg-canvas border border-hairline text-[11px] text-[#E6EDF3]"
                  >
                    {TYPES.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Value */}
                <div
                  className="pr-2 truncate"
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    setEditValId(w.id);
                    setEditValText(displayVal);
                  }}
                >
                  {editValId === w.id ? (
                    <input
                      autoFocus
                      value={editValText}
                      onChange={(e) => setEditValText(e.target.value)}
                      onBlur={() => commitVal(w.id)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") commitVal(w.id);
                        if (e.key === "Escape") setEditValId(null);
                      }}
                      onClick={(e) => e.stopPropagation()}
                      className="num w-full h-6 px-1.5 rounded bg-canvas border border-accent text-[#E6EDF3]"
                    />
                  ) : (
                    <span
                      key={fl ? `${k}:${fl.tick}` : k}
                      title="Double-click to edit value"
                      className={`num px-1 -mx-1 rounded ${
                        w.frozen ? "text-ice font-medium" : ""
                      } ${fl ? (fl.dir > 0 ? "flash-up" : "flash-down") : ""}`}
                    >
                      {displayVal}
                    </span>
                  )}
                </div>

                {/* Quick Actions */}
                <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                  <button
                    onClick={() => setPointerTargetWatchId(w.id)}
                    title="Find static ASLR pointer chains to this address"
                    className="h-6 px-1.5 rounded bg-elevated border border-hairline text-[11px] text-accent flex items-center gap-1 hover:border-accent/60"
                  >
                    <Radar size={10} />
                    <span>Find Pointers</span>
                  </button>
                  <button
                    onClick={() => void bumpWatch(w.id, 100)}
                    className="num h-6 px-1.5 rounded bg-elevated border border-hairline text-[11px] text-muted hover:text-[#E6EDF3] hover:border-accent/50"
                  >
                    +100
                  </button>
                  <button
                    onClick={() => void bumpWatch(w.id, 10000)}
                    className="num h-6 px-1.5 rounded bg-elevated border border-hairline text-[11px] text-muted hover:text-[#E6EDF3] hover:border-accent/50"
                  >
                    +10k
                  </button>
                  <button
                    onClick={() => void writeWatchValue(w.id, "999999")}
                    className="num h-6 px-1.5 rounded bg-elevated border border-hairline text-[11px] text-accent hover:border-accent/60"
                  >
                    999,999
                  </button>
                  <button
                    onClick={() => removeWatch(w.id)}
                    title="Remove from Watch Dock"
                    className="h-6 w-6 rounded grid place-items-center text-muted hover:text-down hover:bg-down/10"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
