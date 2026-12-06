import { Eye, Plus } from "lucide-react";
import { useKestrelStore } from "../store/useKestrelStore";
import { fmtAddr, fmtOffset } from "../types/kestrel";

export default function StructPeekerPane() {
  const selected = useKestrelStore((s) => s.selected);
  const peekRows = useKestrelStore((s) => s.peekRows);
  const peekFlash = useKestrelStore((s) => s.peekFlash);
  const addWatch = useKestrelStore((s) => s.addWatch);

  return (
    <section className="w-[45%] min-w-0 flex flex-col bg-panel">
      {/* Header */}
      <div className="h-[40px] shrink-0 flex items-center justify-between px-3 border-b border-hairline">
        <div className="flex items-center gap-2">
          <Eye size={13} className="text-accent" />
          <span className="section-title font-semibold">Struct Peeker</span>
        </div>
        {selected ? (
          <span className="num text-[11px] text-accent">Base {fmtAddr(selected.address)}</span>
        ) : (
          <span className="text-[11px] text-muted">No address selected</span>
        )}
      </div>

      {/* Column Headers */}
      <div className="h-7 shrink-0 grid grid-cols-[62px_102px_1fr_1fr_68px] items-center px-3 border-b border-hairline bg-canvas/60 section-title">
        <span>Offset</span>
        <span>Hex</span>
        <span>Int32</span>
        <span>Float</span>
        <span className="text-right">Watch</span>
      </div>

      {/* Rows */}
      <div className="flex-1 min-h-0 overflow-y-auto">
        {!selected ? (
          <div className="h-full flex flex-col items-center justify-center text-muted gap-2 px-6 text-center">
            <img
              src="/brand/kestrel-mark.svg"
              alt=""
              width={24}
              height={24}
              draggable={false}
              className="w-6 h-6 opacity-35 select-none"
            />
            <span className="text-[12px]">Select a scan hit or Watch item to inspect adjacent memory (-0x40 to +0x100).</span>
          </div>
        ) : peekRows.length === 0 ? (
          <div className="p-4 text-center text-muted num">Reading memory…</div>
        ) : (
          peekRows.map((row) => {
            const isBase = row.offset === 0;
            const flashTick = peekFlash[row.offset];
            return (
              <div
                key={row.offset}
                title={
                  row.readable
                    ? `${fmtAddr(row.address)} | i64: ${row.i64 ?? "—"} | f64: ${row.f64 ?? "—"}`
                    : `${fmtAddr(row.address)} (unreadable)`
                }
                className={`group h-[26px] grid grid-cols-[62px_102px_1fr_1fr_68px] items-center px-3 border-b border-hairline/40 ${
                  isBase ? "bg-accent/12 border-l-2 border-l-accent" : "hover:bg-elevated"
                }`}
              >
                <span className={`num text-[11px] ${isBase ? "text-accent font-semibold" : "text-muted"}`}>
                  {fmtOffset(row.offset)}
                </span>
                <span className="num text-[11px] text-muted/90 truncate">{row.hex}</span>
                <span
                  key={flashTick ? `i32:${row.offset}:${flashTick}` : `i32:${row.offset}`}
                  className={`num text-[11px] truncate pr-1 rounded px-1 -mx-1 ${
                    flashTick ? "flash-up text-[#E6EDF3]" : row.readable ? "text-[#E6EDF3]" : "text-muted/40"
                  }`}
                >
                  {row.i32 ?? "—"}
                </span>
                <span
                  key={flashTick ? `f32:${row.offset}:${flashTick}` : `f32:${row.offset}`}
                  className={`num text-[11px] truncate pr-1 rounded px-1 -mx-1 ${
                    flashTick ? "flash-up text-[#E6EDF3]" : row.readable ? "text-muted" : "text-muted/40"
                  }`}
                >
                  {row.f32 ?? "—"}
                </span>
                <div className="flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  {row.readable && (
                    <>
                      <button
                        onClick={() => addWatch(row.address, "int32", `Offset ${fmtOffset(row.offset)}`)}
                        title="Add Int32 to Watch Dock"
                        className="h-5 px-1.5 rounded bg-accent/15 border border-accent/40 text-accent text-[10px] font-medium flex items-center gap-0.5 hover:bg-accent/25"
                      >
                        <Plus size={10} />
                        <span>Watch</span>
                      </button>
                      <button
                        onClick={() => addWatch(row.address, "float", `Offset ${fmtOffset(row.offset)} (f32)`)}
                        title="Add Float to Watch Dock"
                        className="h-5 px-1 rounded bg-elevated border border-hairline text-muted text-[10px] hover:text-[#E6EDF3] hover:border-accent/40"
                      >
                        f32
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
