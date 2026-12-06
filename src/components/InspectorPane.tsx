import { useEffect, useState } from "react";
import { Binary, Boxes, Eye, Plus, RefreshCw, Search } from "lucide-react";
import { useKestrelStore } from "../store/useKestrelStore";
import { fmtAddr, fmtBytes, fmtOffset, type ValueType } from "../types/kestrel";

type PeekDecode = "i32" | "i64" | "f32" | "f64" | "hex";

export default function InspectorPane() {
  const attached = useKestrelStore((s) => s.attached);
  const inspectorTab = useKestrelStore((s) => s.inspectorTab);
  const setInspectorTab = useKestrelStore((s) => s.setInspectorTab);
  const selected = useKestrelStore((s) => s.selected);
  const peekRows = useKestrelStore((s) => s.peekRows);
  const peekFlash = useKestrelStore((s) => s.peekFlash);
  const addWatch = useKestrelStore((s) => s.addWatch);

  const hexAddress = useKestrelStore((s) => s.hexAddress);
  const hexChunk = useKestrelStore((s) => s.hexChunk);
  const hexPrevBytes = useKestrelStore((s) => s.hexPrevBytes);
  const settings = useKestrelStore((s) => s.settings);
  const jumpToHex = useKestrelStore((s) => s.jumpToHex);

  const modules = useKestrelStore((s) => s.modules);
  const loadModules = useKestrelStore((s) => s.loadModules);
  const setNotice = useKestrelStore((s) => s.setNotice);

  const [primaryType, setPrimaryType] = useState<PeekDecode>("i32");
  const [secondaryType, setSecondaryType] = useState<PeekDecode>("f32");
  const [hexInput, setHexInput] = useState("");
  const [modQuery, setModQuery] = useState("");

  useEffect(() => {
    if (hexAddress != null) {
      setHexInput(fmtAddr(hexAddress));
    }
  }, [hexAddress]);

  const handleJump = () => {
    const raw = hexInput.trim();
    if (!raw) return;
    // Support "module.exe"+0x1234 or module.exe+0x1234
    const modMatch = raw.match(/^"?([^"+]+)"?\s*\+\s*(0x[0-9a-fA-F]+|\d+)$/);
    if (modMatch) {
      const modName = modMatch[1].toLowerCase();
      const off = modMatch[2].startsWith("0x") ? parseInt(modMatch[2], 16) : parseInt(modMatch[2], 10);
      const found = modules.find((m) => m.name.toLowerCase() === modName);
      if (!found) {
        setNotice(`Module "${modMatch[1]}" not found.`);
        return;
      }
      jumpToHex(found.baseAddress + off);
      return;
    }
    const clean = raw.startsWith("0x") || raw.startsWith("0X") ? parseInt(raw, 16) : parseInt(raw, 16);
    if (Number.isNaN(clean)) {
      setNotice(`Invalid address expression: "${raw}"`);
      return;
    }
    jumpToHex(clean);
  };

  const filteredModules = modules.filter((m) =>
    m.name.toLowerCase().includes(modQuery.trim().toLowerCase()),
  );

  const bytesPerRow = settings.hexBytesPerRow === 32 ? 32 : 16;

  const decodeCell = (row: (typeof peekRows)[number], mode: PeekDecode): string => {
    if (!row.readable) return "—";
    if (mode === "i32") return row.i32 ?? "—";
    if (mode === "i64") return row.i64 ?? "—";
    if (mode === "f32") return row.f32 ?? "—";
    if (mode === "f64") return row.f64 ?? "—";
    return row.hex;
  };

  const watchTypeForMode = (mode: PeekDecode): ValueType => {
    if (mode === "i64") return "int64";
    if (mode === "f32") return "float";
    if (mode === "f64") return "double";
    return "int32";
  };

  return (
    <section className="w-[45%] min-w-0 flex flex-col bg-panel">
      {/* Tab Header */}
      <div className="h-[36px] shrink-0 flex items-center justify-between px-2.5 border-b border-hairline bg-canvas/50">
        <div className="flex items-center gap-1">
          <button
            onClick={() => setInspectorTab("peeker")}
            className={`h-6 px-2.5 rounded text-[11px] font-medium flex items-center gap-1.5 ${
              inspectorTab === "peeker"
                ? "bg-elevated text-accent border border-hairline"
                : "text-muted hover:text-[#E6EDF3]"
            }`}
          >
            <Eye size={12} />
            <span>Struct Peeker</span>
          </button>
          <button
            onClick={() => setInspectorTab("hex")}
            className={`h-6 px-2.5 rounded text-[11px] font-medium flex items-center gap-1.5 ${
              inspectorTab === "hex"
                ? "bg-elevated text-accent border border-hairline"
                : "text-muted hover:text-[#E6EDF3]"
            }`}
          >
            <Binary size={12} />
            <span>Hex View</span>
          </button>
          <button
            onClick={() => {
              setInspectorTab("modules");
              void loadModules();
            }}
            className={`h-6 px-2.5 rounded text-[11px] font-medium flex items-center gap-1.5 ${
              inspectorTab === "modules"
                ? "bg-elevated text-accent border border-hairline"
                : "text-muted hover:text-[#E6EDF3]"
            }`}
          >
            <Boxes size={12} />
            <span>Modules ({modules.length})</span>
          </button>
        </div>

        {inspectorTab === "peeker" && selected && (
          <span className="num text-[11px] text-accent">{fmtAddr(selected.address)}</span>
        )}
      </div>

      {/* TAB 1: STRUCT PEEKER */}
      {inspectorTab === "peeker" && (
        <>
          <div className="h-7 shrink-0 flex items-center justify-between px-3 border-b border-hairline bg-canvas/40">
            <div className="flex items-center gap-2 text-[10px] text-muted uppercase tracking-wider">
              <span>Cols:</span>
              <select
                value={primaryType}
                onChange={(e) => setPrimaryType(e.target.value as PeekDecode)}
                className="h-5 px-1 rounded bg-panel border border-hairline text-[#E6EDF3] text-[10px]"
              >
                <option value="i32">Int32</option>
                <option value="i64">Int64</option>
                <option value="f32">Float</option>
                <option value="f64">Double</option>
                <option value="hex">Hex</option>
              </select>
              <select
                value={secondaryType}
                onChange={(e) => setSecondaryType(e.target.value as PeekDecode)}
                className="h-5 px-1 rounded bg-panel border border-hairline text-[#E6EDF3] text-[10px]"
              >
                <option value="f32">Float</option>
                <option value="i32">Int32</option>
                <option value="i64">Int64</option>
                <option value="f64">Double</option>
                <option value="hex">Hex</option>
              </select>
            </div>
            <span className="num text-[10px] text-muted">-0x40 .. +0x100</span>
          </div>

          <div className="h-7 shrink-0 grid grid-cols-[62px_102px_1fr_1fr_68px] items-center px-3 border-b border-hairline bg-canvas/60 section-title">
            <span>Offset</span>
            <span>Hex</span>
            <span>{primaryType.toUpperCase()}</span>
            <span>{secondaryType.toUpperCase()}</span>
            <span className="text-right">Watch</span>
          </div>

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
                <span className="text-[12px]">
                  Select a scan hit or Watch item to inspect adjacent memory (-0x40 to +0x100).
                </span>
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
                        ? `${fmtAddr(row.address)} | i32: ${row.i32 ?? "—"} | i64: ${row.i64 ?? "—"} | f32: ${row.f32 ?? "—"} | f64: ${row.f64 ?? "—"}`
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
                      key={flashTick ? `p:${row.offset}:${flashTick}` : `p:${row.offset}`}
                      className={`num text-[11px] truncate pr-1 rounded px-1 -mx-1 ${
                        flashTick ? "flash-up text-[#E6EDF3]" : row.readable ? "text-[#E6EDF3]" : "text-muted/40"
                      }`}
                    >
                      {decodeCell(row, primaryType)}
                    </span>
                    <span
                      key={flashTick ? `s:${row.offset}:${flashTick}` : `s:${row.offset}`}
                      className={`num text-[11px] truncate pr-1 rounded px-1 -mx-1 ${
                        flashTick ? "flash-up text-[#E6EDF3]" : row.readable ? "text-muted" : "text-muted/40"
                      }`}
                    >
                      {decodeCell(row, secondaryType)}
                    </span>
                    <div className="flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      {row.readable && (
                        <button
                          onClick={() =>
                            addWatch(
                              row.address,
                              watchTypeForMode(primaryType),
                              `Offset ${fmtOffset(row.offset)}`,
                            )
                          }
                          title="Add to Watch Dock"
                          className="h-5 px-1.5 rounded bg-accent/15 border border-accent/40 text-accent text-[10px] font-medium flex items-center gap-0.5 hover:bg-accent/25"
                        >
                          <Plus size={10} />
                          <span>Watch</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </>
      )}

      {/* TAB 2: LIVE HEX VIEW */}
      {inspectorTab === "hex" && (
        <>
          <div className="p-2 border-b border-hairline bg-canvas/40 flex items-center gap-2">
            <input
              value={hexInput}
              onChange={(e) => setHexInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleJump()}
              placeholder='0x7FF6... or "game.exe"+0x1000'
              disabled={!attached}
              className="num flex-1 h-7 px-2.5 rounded bg-canvas border border-hairline text-[#E6EDF3] text-[11px] placeholder:text-muted/60"
            />
            <button
              onClick={handleJump}
              disabled={!attached}
              className="h-7 px-2.5 rounded bg-accent text-[#090B0E] font-semibold text-[11px] disabled:opacity-40"
            >
              Go
            </button>
            <button
              onClick={() => hexAddress != null && jumpToHex(Math.max(0, hexAddress - bytesPerRow * 8))}
              disabled={!attached || hexAddress == null}
              className="num h-7 px-2 rounded bg-elevated border border-hairline text-[11px] text-muted hover:text-[#E6EDF3] disabled:opacity-40"
            >
              ▲
            </button>
            <button
              onClick={() => hexAddress != null && jumpToHex(hexAddress + bytesPerRow * 8)}
              disabled={!attached || hexAddress == null}
              className="num h-7 px-2 rounded bg-elevated border border-hairline text-[11px] text-muted hover:text-[#E6EDF3] disabled:opacity-40"
            >
              ▼
            </button>
          </div>

          <div className="flex-1 min-h-0 overflow-auto p-2 font-mono text-[11px] leading-[20px]">
            {!attached ? (
              <div className="h-full flex items-center justify-center text-muted font-sans">
                Attach to a process to inspect live memory.
              </div>
            ) : !hexChunk ? (
              <div className="p-4 text-center text-muted">Enter an address or click a module to view hex…</div>
            ) : (
              Array.from({ length: Math.ceil(hexChunk.bytes.length / bytesPerRow) }).map((_, r) => {
                const start = r * bytesPerRow;
                const rowAddr = hexChunk.address + start;
                const slice = hexChunk.bytes.slice(start, start + bytesPerRow);
                const mask = hexChunk.readable.slice(start, start + bytesPerRow);
                return (
                  <div key={rowAddr} className="flex items-center gap-3 hover:bg-elevated/60 px-1 rounded">
                    <span className="text-accent/85 shrink-0 w-[124px]">{fmtAddr(rowAddr)}</span>
                    <div className="flex items-center gap-1 flex-wrap">
                      {slice.map((b, i) => {
                        const ok = mask[i];
                        const changed = ok && hexPrevBytes[start + i] !== undefined && hexPrevBytes[start + i] !== b;
                        return (
                          <span
                            key={i}
                            className={`w-[18px] text-center ${
                              !ok
                                ? "text-muted/35"
                                : changed
                                  ? "text-accent font-semibold bg-accent/15 rounded"
                                  : b === 0
                                    ? "text-muted/60"
                                    : "text-[#E6EDF3]"
                            }`}
                          >
                            {ok ? b.toString(16).toUpperCase().padStart(2, "0") : "??"}
                          </span>
                        );
                      })}
                    </div>
                    <span className="text-muted/90 pl-2 border-l border-hairline shrink-0">
                      {slice
                        .map((b, i) =>
                          !mask[i] ? "." : b >= 0x20 && b <= 0x7e ? String.fromCharCode(b) : ".",
                        )
                        .join("")}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </>
      )}

      {/* TAB 3: LOADED MODULES */}
      {inspectorTab === "modules" && (
        <>
          <div className="p-2 border-b border-hairline bg-canvas/40 flex items-center gap-2">
            <div className="relative flex-1">
              <Search size={12} className="absolute left-2.5 top-2 text-muted" />
              <input
                value={modQuery}
                onChange={(e) => setModQuery(e.target.value)}
                placeholder="Filter loaded .exe / .dll modules..."
                className="w-full h-7 pl-7 pr-2.5 rounded bg-canvas border border-hairline text-[11px] text-[#E6EDF3] placeholder:text-muted/60"
              />
            </div>
            <button
              onClick={() => void loadModules()}
              disabled={!attached}
              title="Refresh module list"
              className="h-7 px-2 rounded bg-elevated border border-hairline text-muted hover:text-[#E6EDF3] disabled:opacity-40"
            >
              <RefreshCw size={12} />
            </button>
          </div>

          <div className="h-7 shrink-0 grid grid-cols-[1fr_140px_90px] items-center px-3 border-b border-hairline bg-canvas/60 section-title">
            <span>Module</span>
            <span>Base Address</span>
            <span className="text-right">Size</span>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto">
            {!attached ? (
              <div className="h-full flex items-center justify-center text-muted">
                Attach to a process to enumerate loaded modules.
              </div>
            ) : filteredModules.length === 0 ? (
              <div className="p-4 text-center text-muted">No matching modules</div>
            ) : (
              filteredModules.map((m) => (
                <div
                  key={`${m.name}:${m.baseAddress}`}
                  onClick={() => jumpToHex(m.baseAddress)}
                  title="Click to inspect module base in Hex View"
                  className="h-7 grid grid-cols-[1fr_140px_90px] items-center px-3 border-b border-hairline/40 hover:bg-elevated cursor-pointer"
                >
                  <span className="truncate font-medium text-[#E6EDF3] pr-2">{m.name}</span>
                  <span className="num text-[11px] text-accent">{fmtAddr(m.baseAddress)}</span>
                  <span className="num text-[11px] text-muted text-right">{fmtBytes(m.size)}</span>
                </div>
              ))
            )}
          </div>
        </>
      )}
    </section>
  );
}
