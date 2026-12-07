import { useEffect, useRef, useState } from "react";
import {
  Binary,
  Boxes,
  Cpu,
  Eye,
  FolderOpen,
  Info,
  Radar,
  Save,
  Settings,
  Snowflake,
  Sparkles,
  X,
} from "lucide-react";
import { useKestrelStore } from "../store/useKestrelStore";

type MenuKey = "file" | "edit" | "view" | "tools" | "settings" | null;

export default function MenuBar() {
  const attached = useKestrelStore((s) => s.attached);
  const summary = useKestrelStore((s) => s.summary);
  const scanning = useKestrelStore((s) => s.scanning);
  const inspectorTab = useKestrelStore((s) => s.inspectorTab);
  const masterFreeze = useKestrelStore((s) => s.masterFreeze);
  const watch = useKestrelStore((s) => s.watch);
  const settings = useKestrelStore((s) => s.settings);

  const setPalette = useKestrelStore((s) => s.setPalette);
  const setInspectorTab = useKestrelStore((s) => s.setInspectorTab);
  const setMasterFreeze = useKestrelStore((s) => s.setMasterFreeze);
  const setSettingsOpen = useKestrelStore((s) => s.setSettingsOpen);
  const copilotOpen = useKestrelStore((s) => s.copilotOpen);
  const setCopilotOpen = useKestrelStore((s) => s.setCopilotOpen);
  const setPointerTargetWatchId = useKestrelStore((s) => s.setPointerTargetWatchId);
  const saveProfile = useKestrelStore((s) => s.saveProfile);
  const loadProfile = useKestrelStore((s) => s.loadProfile);
  const newWorkspace = useKestrelStore((s) => s.newWorkspace);
  const resetScan = useKestrelStore((s) => s.resetScan);
  const freezeAll = useKestrelStore((s) => s.freezeAll);
  const clearWatch = useKestrelStore((s) => s.clearWatch);
  const setNotice = useKestrelStore((s) => s.setNotice);

  const [openMenu, setOpenMenu] = useState<MenuKey>(null);
  const [aboutOpen, setAboutOpen] = useState(false);
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    window.addEventListener("mousedown", onDown);
    return () => window.removeEventListener("mousedown", onDown);
  }, []);

  const openPointerTool = () => {
    setOpenMenu(null);
    if (watch.length === 0) {
      setNotice("Pin an address to the Watch Dock first to run the Pointer Scanner.");
      return;
    }
    setPointerTargetWatchId(watch[0].id);
  };

  const menuBtn = (key: Exclude<MenuKey, null>, label: string) => (
    <button
      onClick={() => setOpenMenu(openMenu === key ? null : key)}
      onMouseEnter={() => openMenu && setOpenMenu(key)}
      className={`h-[22px] px-2 rounded text-[11px] transition-colors ${
        openMenu === key ? "bg-elevated text-[#E6EDF3]" : "text-muted hover:text-[#E6EDF3] hover:bg-elevated/60"
      }`}
    >
      {label}
    </button>
  );

  return (
    <header ref={barRef} className="shrink-0 bg-panel border-b border-hairline select-none">
      {/* Row 1: Native-style Desktop Menu Bar */}
      <div className="h-[26px] flex items-center justify-between px-2 border-b border-hairline/70 bg-canvas/80">
        <div className="flex items-center gap-1 relative">
          <button
            onClick={() => setAboutOpen(true)}
            className="flex items-center gap-1.5 pr-2 mr-1 border-r border-hairline"
            title="About Kestrel"
          >
            <img
              src="/brand/kestrel-mark.svg"
              alt="Kestrel"
              width={14}
              height={14}
              draggable={false}
              className="w-3.5 h-3.5"
            />
            <span className="text-[11px] font-semibold tracking-wider text-[#E6EDF3]">KESTREL</span>
          </button>

          <div className="relative">
            {menuBtn("file", "File")}
            {openMenu === "file" && (
              <div className="absolute left-0 top-full mt-0.5 w-48 py-1 rounded-md bg-elevated border border-hairline shadow-xl z-50">
                <button
                  onClick={() => { setOpenMenu(null); void newWorkspace(); }}
                  className="w-full text-left px-3 py-1.5 text-[11px] hover:bg-accent/15 flex justify-between"
                >
                  <span>New Workspace</span>
                </button>
                <button
                  onClick={() => { setOpenMenu(null); void loadProfile(); }}
                  className="w-full text-left px-3 py-1.5 text-[11px] hover:bg-accent/15 flex justify-between"
                >
                  <span>Open .kestrel...</span>
                </button>
                <button
                  onClick={() => { setOpenMenu(null); void saveProfile(); }}
                  className="w-full text-left px-3 py-1.5 text-[11px] hover:bg-accent/15 flex justify-between"
                >
                  <span>Save .kestrel...</span>
                </button>
                <div className="my-1 border-t border-hairline" />
                <button
                  onClick={() => { setOpenMenu(null); setPalette(true); }}
                  className="w-full text-left px-3 py-1.5 text-[11px] hover:bg-accent/15 flex justify-between"
                >
                  <span>Attach Process...</span>
                  <span className="num text-muted">Ctrl+K</span>
                </button>
              </div>
            )}
          </div>

          <div className="relative">
            {menuBtn("edit", "Edit")}
            {openMenu === "edit" && (
              <div className="absolute left-0 top-full mt-0.5 w-44 py-1 rounded-md bg-elevated border border-hairline shadow-xl z-50">
                <button
                  onClick={() => { setOpenMenu(null); void resetScan(); }}
                  className="w-full text-left px-3 py-1.5 text-[11px] hover:bg-accent/15"
                >
                  Reset Scan
                </button>
                <button
                  onClick={() => { setOpenMenu(null); freezeAll(true); }}
                  className="w-full text-left px-3 py-1.5 text-[11px] hover:bg-accent/15"
                >
                  Freeze All Watch Entries
                </button>
                <button
                  onClick={() => { setOpenMenu(null); freezeAll(false); }}
                  className="w-full text-left px-3 py-1.5 text-[11px] hover:bg-accent/15"
                >
                  Unfreeze All
                </button>
                <div className="my-1 border-t border-hairline" />
                <button
                  onClick={() => { setOpenMenu(null); clearWatch(); }}
                  className="w-full text-left px-3 py-1.5 text-[11px] text-down hover:bg-down/10"
                >
                  Clear Watchlist
                </button>
              </div>
            )}
          </div>

          <div className="relative">
            {menuBtn("view", "View")}
            {openMenu === "view" && (
              <div className="absolute left-0 top-full mt-0.5 w-44 py-1 rounded-md bg-elevated border border-hairline shadow-xl z-50">
                <button
                  onClick={() => { setOpenMenu(null); setInspectorTab("peeker"); }}
                  className="w-full text-left px-3 py-1.5 text-[11px] hover:bg-accent/15"
                >
                  Struct Peeker
                </button>
                <button
                  onClick={() => { setOpenMenu(null); setInspectorTab("hex"); }}
                  className="w-full text-left px-3 py-1.5 text-[11px] hover:bg-accent/15"
                >
                  Live Hex Dump
                </button>
                <button
                  onClick={() => { setOpenMenu(null); setInspectorTab("modules"); }}
                  className="w-full text-left px-3 py-1.5 text-[11px] hover:bg-accent/15"
                >
                  Loaded Modules
                </button>
              </div>
            )}
          </div>

          <div className="relative">
            {menuBtn("tools", "Tools")}
            {openMenu === "tools" && (
              <div className="absolute left-0 top-full mt-0.5 w-44 py-1 rounded-md bg-elevated border border-hairline shadow-xl z-50">
                <button
                  onClick={openPointerTool}
                  className="w-full text-left px-3 py-1.5 text-[11px] hover:bg-accent/15"
                >
                  ASLR Pointer Scanner
                </button>
              </div>
            )}
          </div>

          <div className="relative">
            {menuBtn("settings", "Settings")}
            {openMenu === "settings" && (
              <div className="absolute left-0 top-full mt-0.5 w-44 py-1 rounded-md bg-elevated border border-hairline shadow-xl z-50">
                <button
                  onClick={() => { setOpenMenu(null); setSettingsOpen(true); }}
                  className="w-full text-left px-3 py-1.5 text-[11px] hover:bg-accent/15"
                >
                  Preferences...
                </button>
              </div>
            )}
          </div>
        </div>

        <button
          onClick={() => setAboutOpen(true)}
          title="About Kestrel"
          className="h-[20px] px-1.5 rounded text-[11px] text-muted hover:text-[#E6EDF3] hover:bg-elevated flex items-center gap-1"
        >
          <Info size={11} />
          <span>About</span>
        </button>
      </div>

      {/* Row 2: Compact Icon Toolbar */}
      <div className="h-[34px] flex items-center justify-between px-2.5 gap-2">
        <div className="flex items-center gap-1.5">
          {/* Attach Process Button with real .exe icon */}
          <button
            onClick={() => setPalette(true)}
            title="Attach to process (Ctrl+K)"
            className="flex items-center gap-2 h-[26px] pl-1.5 pr-2.5 rounded bg-elevated border border-hairline hover:border-accent/60 transition-colors"
          >
            {attached?.iconBase64 ? (
              <img
                src={`data:image/png;base64,${attached.iconBase64}`}
                alt=""
                className="w-4 h-4 shrink-0"
              />
            ) : (
              <Cpu size={13} className="text-accent shrink-0" />
            )}
            <span className={`w-1.5 h-1.5 rounded-full ${attached ? "bg-up pulse-dot" : "bg-[#4b5563]"}`} />
            {attached ? (
              <>
                <span className="font-medium text-[11px]">{attached.name}</span>
                <span className="num text-[11px] text-muted">PID {attached.pid}</span>
                <span className="px-1 rounded bg-accent/15 text-accent text-[10px] font-semibold">
                  {attached.arch}
                </span>
              </>
            ) : (
              <>
                <span className="text-[11px] text-muted">Attach Process</span>
                <kbd className="num text-[10px] px-1 rounded border border-hairline text-muted">Ctrl+K</kbd>
              </>
            )}
          </button>

          <div className="h-4 w-px bg-hairline mx-0.5" />

          <button
            onClick={() => void loadProfile()}
            title="Open .kestrel profile"
            className="h-[26px] px-2 rounded bg-canvas/70 border border-hairline hover:border-accent/50 flex items-center gap-1.5 text-[11px]"
          >
            <FolderOpen size={12} className="text-accent" />
            <span>Open</span>
          </button>
          <button
            onClick={() => void saveProfile()}
            title="Save .kestrel profile"
            className="h-[26px] px-2 rounded bg-canvas/70 border border-hairline hover:border-accent/50 flex items-center gap-1.5 text-[11px]"
          >
            <Save size={12} className="text-accent" />
            <span>Save</span>
          </button>

          <div className="h-4 w-px bg-hairline mx-0.5" />

          {/* Right Inspector Quick View Toggles */}
          <div className="flex items-center bg-canvas p-0.5 rounded border border-hairline">
            <button
              onClick={() => setInspectorTab("peeker")}
              className={`h-[20px] px-2 rounded text-[11px] flex items-center gap-1 ${
                inspectorTab === "peeker" ? "bg-accent/20 text-accent" : "text-muted hover:text-[#E6EDF3]"
              }`}
            >
              <Eye size={11} />
              <span>Struct</span>
            </button>
            <button
              onClick={() => setInspectorTab("hex")}
              className={`h-[20px] px-2 rounded text-[11px] flex items-center gap-1 ${
                inspectorTab === "hex" ? "bg-accent/20 text-accent" : "text-muted hover:text-[#E6EDF3]"
              }`}
            >
              <Binary size={11} />
              <span>Hex View</span>
            </button>
            <button
              onClick={() => setInspectorTab("modules")}
              className={`h-[20px] px-2 rounded text-[11px] flex items-center gap-1 ${
                inspectorTab === "modules" ? "bg-accent/20 text-accent" : "text-muted hover:text-[#E6EDF3]"
              }`}
            >
              <Boxes size={11} />
              <span>Modules</span>
            </button>
          </div>

          <button
            onClick={openPointerTool}
            title="ASLR Pointer Scanner"
            className="h-[26px] px-2 rounded bg-canvas/70 border border-hairline hover:border-accent/50 flex items-center gap-1.5 text-[11px] text-muted hover:text-[#E6EDF3]"
          >
            <Radar size={12} className="text-accent" />
            <span>Pointers</span>
          </button>
        </div>

        {/* Right Telemetry + Freeze + Settings */}
        <div className="flex items-center gap-2">
          <div className="num h-[24px] px-2 rounded border border-hairline bg-canvas flex items-center text-[11px] text-muted">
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
            title={`Toggle Master Freeze (${settings.pauseHotkey})`}
            className="flex items-center gap-1.5 h-[26px] px-2 rounded bg-canvas/70 border border-hairline hover:border-ice/50"
          >
            <Snowflake size={12} className={masterFreeze ? "text-ice" : "text-muted"} />
            <span className="text-[11px] text-muted">Freeze</span>
            <span
              className={`relative w-7 h-3.5 rounded-full transition-colors ${masterFreeze ? "bg-ice" : "bg-[#2a3342]"}`}
            >
              <span
                className={`absolute top-0.5 w-2.5 h-2.5 rounded-full bg-white transition-all ${
                  masterFreeze ? "left-[16px]" : "left-0.5"
                }`}
              />
            </span>
          </button>

          <button
            onClick={() => setCopilotOpen(!copilotOpen)}
            title="Toggle AI & Vision OCR Copilot"
            className={`flex items-center gap-1.5 h-[26px] px-2.5 rounded border text-[11px] transition-colors ${
              copilotOpen
                ? "bg-accent/20 border-accent/60 text-accent"
                : "bg-canvas/70 border-hairline text-muted hover:text-[#E6EDF3] hover:border-accent/50"
            }`}
          >
            <Sparkles size={12} className="text-accent" />
            <span>AI Copilot</span>
          </button>

          <button
            onClick={() => setSettingsOpen(true)}
            title="Engine & Scanner Settings"
            className="w-[26px] h-[26px] rounded bg-canvas/70 border border-hairline grid place-items-center text-muted hover:text-[#E6EDF3] hover:border-accent/50"
          >
            <Settings size={13} />
          </button>
        </div>
      </div>

      {/* About Modal */}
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
                <span>Process Picker</span>
                <span className="num text-[#E6EDF3]">Ctrl + K</span>
              </div>
              <div className="flex justify-between">
                <span>Pause Freezes Hotkey</span>
                <span className="num text-[#E6EDF3]">{settings.pauseHotkey}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
