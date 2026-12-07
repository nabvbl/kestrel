import { useEffect, useState } from "react";
import { FolderOpen, Info, Save, Search, Sparkles, Snowflake, X } from "lucide-react";
import { useKestrelStore } from "../store/useKestrelStore";

export default function TopCommandBar() {
  const attached = useKestrelStore((s) => s.attached);
  const summary = useKestrelStore((s) => s.summary);
  const scanning = useKestrelStore((s) => s.scanning);
  const masterFreeze = useKestrelStore((s) => s.masterFreeze);
  const setMasterFreeze = useKestrelStore((s) => s.setMasterFreeze);
  const setPalette = useKestrelStore((s) => s.setPalette);
  const saveProfile = useKestrelStore((s) => s.saveProfile);
  const loadProfile = useKestrelStore((s) => s.loadProfile);
  const copilotOpen = useKestrelStore((s) => s.copilotOpen);
  const setCopilotOpen = useKestrelStore((s) => s.setCopilotOpen);
  const [aboutOpen, setAboutOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPalette(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setPalette]);

  return (
    <header className="h-[44px] shrink-0 flex items-center justify-between px-3 bg-panel border-b border-hairline">
      <div className="flex items-center gap-3">
        <button
          onClick={() => setAboutOpen(true)}
          title="About Kestrel"
          className="flex items-center gap-2 rounded-md px-1 py-0.5 hover:bg-elevated transition-colors"
        >
          <img
            src="/brand/kestrel-mark.svg"
            alt="Kestrel"
            width={20}
            height={20}
            draggable={false}
            className="w-5 h-5 shrink-0 select-none"
          />
          <span className="text-[13px] font-semibold tracking-wide">Kestrel</span>
        </button>
        <button
          onClick={() => setPalette(true)}
          className="flex items-center gap-2 h-7 pl-2.5 pr-2 rounded-full bg-elevated border border-hairline hover:border-accent/60 transition-colors"
          title="Attach to process (Ctrl+K)"
        >
          <span
            className={`w-2 h-2 rounded-full ${attached ? "bg-up pulse-dot" : "bg-[#4b5563]"}`}
          />
          {attached ? (
            <>
              <span className="font-medium">{attached.name}</span>
              <span className="num text-muted">PID {attached.pid}</span>
              <span className="px-1.5 rounded bg-accent/15 text-accent text-[10px] font-semibold">
                {attached.arch}
              </span>
            </>
          ) : (
            <>
              <span className="text-muted">No process attached</span>
              <Search size={12} className="text-muted" />
              <kbd className="num text-[10px] px-1 rounded border border-hairline text-muted">Ctrl K</kbd>
            </>
          )}
        </button>
      </div>

      <div className="flex items-center gap-2">
        <button
          onClick={() => void saveProfile()}
          title="Save Watch Dock & pointer chains to a .kestrel profile"
          className="h-7 px-2.5 rounded-md bg-panel border border-hairline text-[11px] text-[#E6EDF3] flex items-center gap-1.5 hover:bg-elevated hover:border-accent/50 transition-colors"
        >
          <Save size={12} className="text-accent" />
          <span>Save .kestrel</span>
        </button>
        <button
          onClick={() => void loadProfile()}
          title="Load a saved .kestrel profile"
          className="h-7 px-2.5 rounded-md bg-panel border border-hairline text-[11px] text-[#E6EDF3] flex items-center gap-1.5 hover:bg-elevated hover:border-accent/50 transition-colors"
        >
          <FolderOpen size={12} className="text-accent" />
          <span>Load .kestrel</span>
        </button>
        <div className="num h-6 px-2.5 rounded-md border border-hairline bg-canvas flex items-center text-muted">
          {scanning ? (
            <span className="text-accent">scanning…</span>
          ) : summary ? (
            <span>
              <span className="text-[#E6EDF3]">{summary.total.toLocaleString()}</span> hits •{" "}
              <span className="text-[#E6EDF3]">{summary.elapsedMs}ms</span>
            </span>
          ) : (
            <span>0 hits • —</span>
          )}
        </div>
        <button
          role="switch"
          aria-checked={masterFreeze}
          onClick={() => setMasterFreeze(!masterFreeze)}
          className="flex items-center gap-2 h-7 px-2 rounded-md hover:bg-elevated"
          title="Master freeze: when off, no frozen value is written"
        >
          <Snowflake size={13} className={masterFreeze ? "text-ice" : "text-muted"} />
          <span className="text-muted">Master Freeze</span>
          <span
            className={`relative w-8 h-4 rounded-full transition-colors ${masterFreeze ? "bg-ice" : "bg-[#2a3342]"}`}
          >
            <span
              className={`absolute top-0.5 w-3 h-3 rounded-full bg-white transition-all ${masterFreeze ? "left-[18px]" : "left-0.5"}`}
            />
          </span>
        </button>
        <button
          onClick={() => setCopilotOpen(!copilotOpen)}
          className={`flex items-center gap-1.5 h-6 px-2.5 rounded-full border text-[11px] transition-colors ${
            copilotOpen
              ? "bg-accent/20 border-accent/60 text-accent"
              : "border-hairline text-muted hover:text-[#E6EDF3] hover:border-accent/50"
          }`}
          title="Toggle AI & Vision OCR Copilot"
        >
          <Sparkles size={11} className="text-accent" />
          <span>AI Copilot</span>
        </button>
        <button
          onClick={() => setAboutOpen(true)}
          title="About Kestrel"
          className="w-7 h-7 rounded-md grid place-items-center text-muted hover:text-[#E6EDF3] hover:bg-elevated transition-colors"
        >
          <Info size={13} />
        </button>
      </div>

      {aboutOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-[2px]"
          onMouseDown={() => setAboutOpen(false)}
        >
          <div
            className="w-[420px] max-w-[92vw] rounded-xl bg-elevated border border-hairline shadow-2xl shadow-black/70 p-5 space-y-4"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <img
                  src="/brand/kestrel-mark.svg"
                  alt="Kestrel"
                  width={36}
                  height={36}
                  draggable={false}
                  className="w-9 h-9 shrink-0"
                />
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[15px] font-semibold tracking-wide">KESTREL</span>
                    <span className="num px-1.5 py-0.5 rounded bg-accent/15 border border-accent/40 text-accent text-[10px]">
                      v0.1.0
                    </span>
                  </div>
                  <p className="text-[11px] text-muted mt-0.5">
                    High-Throughput 64-Bit Memory Analysis &amp; Struct Dissection Suite
                  </p>
                </div>
              </div>
              <button
                onClick={() => setAboutOpen(false)}
                className="w-6 h-6 rounded grid place-items-center text-muted hover:text-[#E6EDF3] hover:bg-panel"
              >
                <X size={14} />
              </button>
            </div>
            <div className="rounded-lg bg-canvas border border-hairline p-3 space-y-1.5 text-[11px] text-muted">
              <div className="flex justify-between">
                <span>Target Architecture</span>
                <span className="num text-[#E6EDF3]">x86_64-pc-windows-msvc</span>
              </div>
              <div className="flex justify-between">
                <span>Process Palette</span>
                <span className="num text-[#E6EDF3]">Ctrl + K</span>
              </div>
              <div className="flex justify-between">
                <span>Workspace Format</span>
                <span className="num text-[#E6EDF3]">.kestrel (JSON)</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
