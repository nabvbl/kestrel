import { useEffect, useState } from "react";
import { Settings, X } from "lucide-react";
import { useKestrelStore } from "../store/useKestrelStore";
import type { KestrelSettings } from "../types/kestrel";

type SettingsTab = "scanner" | "freezer" | "regions" | "copilot";

export default function SettingsModal() {
  const open = useKestrelStore((s) => s.settingsOpen);
  const settings = useKestrelStore((s) => s.settings);
  const setOpen = useKestrelStore((s) => s.setSettingsOpen);
  const saveSettings = useKestrelStore((s) => s.saveSettings);

  const [tab, setTab] = useState<SettingsTab>("scanner");
  const [draft, setDraft] = useState<KestrelSettings>(settings);

  useEffect(() => {
    if (open) {
      setDraft(settings);
    }
  }, [open, settings]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-[2px]"
      onMouseDown={() => setOpen(false)}
    >
      <div
        className="w-[540px] max-w-[94vw] rounded-xl bg-panel border border-hairline shadow-2xl shadow-black/70 overflow-hidden"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="h-11 flex items-center justify-between px-4 border-b border-hairline bg-elevated">
          <div className="flex items-center gap-2">
            <Settings size={14} className="text-accent" />
            <span className="font-semibold text-[13px]">Engine &amp; Workstation Settings</span>
          </div>
          <button
            onClick={() => setOpen(false)}
            className="w-6 h-6 rounded grid place-items-center text-muted hover:text-[#E6EDF3]"
          >
            <X size={14} />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-1 px-4 pt-2.5 border-b border-hairline bg-canvas/40">
          {(
            [
              { id: "scanner", label: "Scanner" },
              { id: "freezer", label: "Freezer & Performance" },
              { id: "regions", label: "Memory Regions" },
              { id: "copilot", label: "AI Copilot" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 text-[11px] font-medium border-b-2 transition-colors ${
                tab === t.id
                  ? "border-accent text-accent"
                  : "border-transparent text-muted hover:text-[#E6EDF3]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="p-4 space-y-4 min-h-[210px]">
          {tab === "scanner" && (
            <>
              <label className="flex items-center justify-between gap-4">
                <div>
                  <div className="font-medium">Fast Scan Alignment (4-byte)</div>
                  <div className="text-[11px] text-muted">
                    Align scans to 4-byte boundaries (4x faster). Disable to scan every byte.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={draft.fastScanAligned}
                  onChange={(e) => setDraft({ ...draft, fastScanAligned: e.target.checked })}
                  className="w-4 h-4 accent-[#06B6D4]"
                />
              </label>

              <label className="flex items-center justify-between gap-4">
                <div>
                  <div className="font-medium">Scan Thread Count</div>
                  <div className="text-[11px] text-muted">0 = auto-detect all logical CPU cores via Rayon.</div>
                </div>
                <input
                  type="number"
                  min={0}
                  max={128}
                  value={draft.scanThreads}
                  onChange={(e) =>
                    setDraft({ ...draft, scanThreads: Math.max(0, Number(e.target.value) || 0) })
                  }
                  className="num w-20 h-7 px-2 rounded bg-canvas border border-hairline text-right"
                />
              </label>
            </>
          )}

          {tab === "freezer" && (
            <>
              <label className="flex items-center justify-between gap-4">
                <div>
                  <div className="font-medium">Freeze Loop Interval (ms)</div>
                  <div className="text-[11px] text-muted">
                    How often locked Watch Dock values are rewritten (5–2000 ms).
                  </div>
                </div>
                <input
                  type="number"
                  min={5}
                  max={2000}
                  value={draft.freezeIntervalMs}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      freezeIntervalMs: Math.min(2000, Math.max(5, Number(e.target.value) || 25)),
                    })
                  }
                  className="num w-20 h-7 px-2 rounded bg-canvas border border-hairline text-right"
                />
              </label>

              <label className="flex items-center justify-between gap-4">
                <div>
                  <div className="font-medium">Hex View Bytes Per Row</div>
                  <div className="text-[11px] text-muted">Number of hex columns in the Live Hex Viewer.</div>
                </div>
                <select
                  value={draft.hexBytesPerRow}
                  onChange={(e) => setDraft({ ...draft, hexBytesPerRow: Number(e.target.value) })}
                  className="num h-7 px-2 rounded bg-canvas border border-hairline"
                >
                  <option value={16}>16 bytes</option>
                  <option value={32}>32 bytes</option>
                </select>
              </label>

              <label className="flex items-center justify-between gap-4">
                <div>
                  <div className="font-medium">Pause All Freezes Hotkey</div>
                  <div className="text-[11px] text-muted">Toggles Master Freeze when pressed inside Kestrel.</div>
                </div>
                <select
                  value={draft.pauseHotkey}
                  onChange={(e) => setDraft({ ...draft, pauseHotkey: e.target.value })}
                  className="num h-7 px-2 rounded bg-canvas border border-hairline"
                >
                  <option value="F9">F9</option>
                  <option value="F10">F10</option>
                  <option value="F11">F11</option>
                  <option value="Pause">Pause</option>
                </select>
              </label>
            </>
          )}

          {tab === "regions" && (
            <div className="space-y-3">
              <label className="flex items-center justify-between gap-4">
                <div>
                  <div className="font-medium num">MEM_PRIVATE</div>
                  <div className="text-[11px] text-muted">Heap, stack, and dynamically allocated game memory.</div>
                </div>
                <input
                  type="checkbox"
                  checked={draft.scanMemPrivate}
                  onChange={(e) => setDraft({ ...draft, scanMemPrivate: e.target.checked })}
                  className="w-4 h-4 accent-[#06B6D4]"
                />
              </label>
              <label className="flex items-center justify-between gap-4">
                <div>
                  <div className="font-medium num">MEM_IMAGE</div>
                  <div className="text-[11px] text-muted">Static .data/.bss sections inside loaded .exe and .dlls.</div>
                </div>
                <input
                  type="checkbox"
                  checked={draft.scanMemImage}
                  onChange={(e) => setDraft({ ...draft, scanMemImage: e.target.checked })}
                  className="w-4 h-4 accent-[#06B6D4]"
                />
              </label>
              <label className="flex items-center justify-between gap-4">
                <div>
                  <div className="font-medium num">MEM_MAPPED</div>
                  <div className="text-[11px] text-muted">Shared memory-mapped sections (slower when enabled).</div>
                </div>
                <input
                  type="checkbox"
                  checked={draft.scanMemMapped}
                  onChange={(e) => setDraft({ ...draft, scanMemMapped: e.target.checked })}
                  className="w-4 h-4 accent-[#06B6D4]"
                />
              </label>
            </div>
          )}

          {tab === "copilot" && (
            <div className="space-y-3.5">
              <label className="block space-y-1">
                <div className="font-medium">OpenAI-Compatible Base URL</div>
                <div className="text-[11px] text-muted">
                  Endpoint root for <code className="num text-[#E6EDF3]">/chat/completions</code> (e.g. OpenAI, Ollama, LM Studio, OpenRouter).
                </div>
                <input
                  type="url"
                  value={draft.aiBaseUrl}
                  onChange={(e) => setDraft({ ...draft, aiBaseUrl: e.target.value })}
                  placeholder="https://api.openai.com/v1"
                  className="num w-full h-8 px-2.5 rounded bg-canvas border border-hairline text-[12px] text-[#E6EDF3] focus:outline-none focus:border-accent"
                />
              </label>

              <label className="block space-y-1">
                <div className="font-medium">API Key</div>
                <div className="text-[11px] text-muted">
                  Stored locally in <code className="num text-[#E6EDF3]">kestrel_settings.json</code>. Leave blank for local unauthenticated endpoints.
                </div>
                <input
                  type="password"
                  value={draft.aiApiKey}
                  onChange={(e) => setDraft({ ...draft, aiApiKey: e.target.value })}
                  placeholder="sk-..."
                  autoComplete="off"
                  className="num w-full h-8 px-2.5 rounded bg-canvas border border-hairline text-[12px] text-[#E6EDF3] focus:outline-none focus:border-accent"
                />
              </label>

              <label className="block space-y-1">
                <div className="font-medium">Model Name</div>
                <input
                  type="text"
                  value={draft.aiModel}
                  onChange={(e) => setDraft({ ...draft, aiModel: e.target.value })}
                  placeholder="gpt-4o-mini"
                  className="num w-full h-8 px-2.5 rounded bg-canvas border border-hairline text-[12px] text-[#E6EDF3] focus:outline-none focus:border-accent"
                />
              </label>
            </div>
          )}
        </div>

        <div className="h-11 flex items-center justify-end gap-2 px-4 border-t border-hairline bg-elevated">
          <button
            onClick={() => setOpen(false)}
            className="h-7 px-3 rounded bg-panel border border-hairline text-muted hover:text-[#E6EDF3]"
          >
            Cancel
          </button>
          <button
            onClick={() => void saveSettings(draft)}
            className="h-7 px-3 rounded bg-accent text-[#090B0E] font-semibold hover:brightness-110"
          >
            Apply &amp; Save
          </button>
        </div>
      </div>
    </div>
  );
}
