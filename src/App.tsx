import { useEffect, useState } from "react";
import { X } from "lucide-react";
import CopilotDrawer from "./components/CopilotDrawer";
import InspectorPane from "./components/InspectorPane";
import MenuBar from "./components/MenuBar";
import PointerScannerModal from "./components/PointerScannerModal";
import ProcessPalette from "./components/ProcessPalette";
import ScannerPane from "./components/ScannerPane";
import SettingsModal from "./components/SettingsModal";
import StatusBar from "./components/StatusBar";
import WatchDock from "./components/WatchDock";
import { useKestrelStore } from "./store/useKestrelStore";

export default function App() {
  const startPolling = useKestrelStore((s) => s.startPolling);
  const loadSettings = useKestrelStore((s) => s.loadSettings);
  const setPalette = useKestrelStore((s) => s.setPalette);
  const settings = useKestrelStore((s) => s.settings);
  const masterFreeze = useKestrelStore((s) => s.masterFreeze);
  const setMasterFreeze = useKestrelStore((s) => s.setMasterFreeze);
  const notice = useKestrelStore((s) => s.notice);
  const setNotice = useKestrelStore((s) => s.setNotice);
  const [dockPct, setDockPct] = useState(36);

  useEffect(() => {
    void loadSettings();
    return startPolling();
  }, [loadSettings, startPolling]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPalette(true);
      } else if (e.key === settings.pauseHotkey) {
        e.preventDefault();
        setMasterFreeze(!masterFreeze);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setPalette, settings.pauseHotkey, masterFreeze, setMasterFreeze]);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 4000);
    return () => window.clearTimeout(t);
  }, [notice, setNotice]);

  const onResizeStart = (e: React.MouseEvent) => {
    e.preventDefault();
    const startY = e.clientY;
    const startPct = dockPct;
    const totalH = window.innerHeight - 84;

    const onMove = (ev: MouseEvent) => {
      const dy = startY - ev.clientY;
      const next = startPct + (dy / totalH) * 100;
      setDockPct(Math.max(18, Math.min(68, next)));
    };
    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col select-none bg-[#090B0E] text-[#E6EDF3]">
      <MenuBar />
      <div className="flex-1 min-h-0 flex">
        <div className="flex-1 min-w-0 min-h-0 flex flex-col">
          <main className="flex-1 min-h-0 flex">
            <ScannerPane />
            <InspectorPane />
          </main>
          <WatchDock heightPct={dockPct} onResizeStart={onResizeStart} />
        </div>
        <CopilotDrawer />
      </div>
      <StatusBar />
      <ProcessPalette />
      <PointerScannerModal />
      <SettingsModal />

      {notice && (
        <div className="fixed bottom-8 right-4 z-50 flex items-center gap-2 px-3 py-2 rounded-lg bg-elevated border border-down/50 text-[#E6EDF3] shadow-xl">
          <span className="text-[12px]">{notice}</span>
          <button onClick={() => setNotice(null)} className="text-muted hover:text-[#E6EDF3]">
            <X size={13} />
          </button>
        </div>
      )}
    </div>
  );
}
