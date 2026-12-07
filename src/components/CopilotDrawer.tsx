import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Loader2,
  Send,
  Settings,
  Sparkles,
  Trash2,
  Wrench,
  X,
} from "lucide-react";
import { useKestrelStore } from "../store/useKestrelStore";
import {
  fmtAddr,
  type CopilotChatMessage,
  type CopilotResponse,
  type ToolStepEvent,
  type WatchEntry,
} from "../types/kestrel";

interface UiMessage extends CopilotChatMessage {
  id: string;
  ocrText?: string | null;
  tools?: ToolStepEvent[];
  isError?: boolean;
}

export default function CopilotDrawer() {
  const open = useKestrelStore((s) => s.copilotOpen);
  const setOpen = useKestrelStore((s) => s.setCopilotOpen);
  const setSettingsOpen = useKestrelStore((s) => s.setSettingsOpen);
  const attached = useKestrelStore((s) => s.attached);
  const selected = useKestrelStore((s) => s.selected);
  const watch = useKestrelStore((s) => s.watch);
  const settings = useKestrelStore((s) => s.settings);
  const setWatchFromCopilot = useKestrelStore((s) => s.setWatchFromCopilot);
  const setScanFromCopilot = useKestrelStore((s) => s.setScanFromCopilot);

  const [messages, setMessages] = useState<UiMessage[]>([]);
  const [input, setInput] = useState("");
  const [autoCaptureHud, setAutoCaptureHud] = useState(true);
  const [busy, setBusy] = useState(false);
  const [liveSteps, setLiveSteps] = useState<ToolStepEvent[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const unlistenStep = listen<ToolStepEvent>("copilot://tool_step", (ev) => {
      const payload = ev.payload;
      setLiveSteps((prev) => {
        const idx = prev.findIndex(
          (s) => s.step === payload.step && s.tool === payload.tool && s.status === "running",
        );
        if (idx >= 0 && payload.status !== "running") {
          const next = [...prev];
          next[idx] = payload;
          return next;
        }
        return [...prev, payload];
      });
    });

    const unlistenWatch = listen<WatchEntry[]>("copilot://watch_updated", (ev) => {
      setWatchFromCopilot(ev.payload);
    });

    const unlistenScan = listen<{ scanId: string; totalHits: number; elapsedMs: number }>(
      "copilot://scan_updated",
      (ev) => {
        setScanFromCopilot(ev.payload.scanId, ev.payload.totalHits, ev.payload.elapsedMs);
      },
    );

    return () => {
      void unlistenStep.then((fn) => fn());
      void unlistenWatch.then((fn) => fn());
      void unlistenScan.then((fn) => fn());
    };
  }, [setWatchFromCopilot, setScanFromCopilot]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, liveSteps, busy]);

  if (!open) return null;

  const sendPrompt = async (promptText: string, forceHud?: boolean) => {
    const trimmed = promptText.trim();
    if (!trimmed || busy) return;

    const userMsg: UiMessage = {
      id: `${Date.now()}-u`,
      role: "user",
      content: trimmed,
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput("");
    setBusy(true);
    setLiveSteps([]);

    try {
      const payloadMessages: CopilotChatMessage[] = nextHistory
        .filter((m) => !m.isError)
        .map((m) => ({ role: m.role, content: m.content }));

      const res = await invoke<CopilotResponse>("copilot_chat", {
        messages: payloadMessages,
        autoCaptureHud: forceHud ?? autoCaptureHud,
      });

      setMessages((prev) => [
        ...prev,
        {
          id: `${Date.now()}-a`,
          role: "assistant",
          content: res.reply || "(No response text returned.)",
          ocrText: res.ocrText,
          tools: res.toolSteps,
        },
      ]);
    } catch (e) {
      const errText = typeof e === "string" ? e : e instanceof Error ? e.message : JSON.stringify(e);
      setMessages((prev) => [
        ...prev,
        {
          id: `${Date.now()}-err`,
          role: "assistant",
          content: errText,
          isError: true,
        },
      ]);
    } finally {
      setBusy(false);
    }
  };

  const quickChips = [
    {
      label: "Snap HUD & Find Currency",
      onClick: () =>
        void sendPrompt(
          "Capture the target window HUD via OCR, identify the primary currency or score value shown on screen, and scan memory for it.",
          true,
        ),
    },
    {
      label: "Auto-Label Selected Struct",
      onClick: () => {
        const targetAddr = selected?.address ?? watch[0]?.address;
        const addrHint = targetAddr ? fmtAddr(targetAddr) : "the top scan hit";
        void sendPrompt(
          `Inspect the struct around ${addrHint} using inspect_struct, identify adjacent non-zero fields (currencies, stats, health), and label/pin the clearest fields to the Watch Dock.`,
          false,
        );
      },
    },
    {
      label: "Find Value Drop",
      onClick: () =>
        void sendPrompt(
          "Run a Decreased delta scan on the active search to narrow down the value that just dropped, and report the remaining candidates.",
          false,
        ),
    },
  ];

  const needsKey =
    !settings.aiApiKey.trim() && settings.aiBaseUrl.includes("api.openai.com");

  return (
    <aside className="w-[340px] shrink-0 h-full bg-[#11151C] border-l border-[#1E2530] flex flex-col select-text">
      {/* Header */}
      <div className="h-9 shrink-0 px-3 flex items-center justify-between border-b border-[#1E2530] bg-[#161B24]">
        <div className="flex items-center gap-2">
          <Sparkles size={13} className="text-accent" />
          <span className="text-[12px] font-semibold tracking-wide text-[#E6EDF3]">AI Copilot</span>
          <span className="num text-[10px] px-1.5 py-0.5 rounded bg-accent/15 text-accent border border-accent/30">
            {settings.aiModel || "gpt-4o-mini"}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => setAutoCaptureHud((v) => !v)}
            title="Auto-capture target window HUD via Windows OCR on each message"
            className={`h-6 px-1.5 rounded text-[10px] flex items-center gap-1 border transition-colors ${
              autoCaptureHud
                ? "bg-accent/15 border-accent/40 text-accent"
                : "bg-canvas border-[#1E2530] text-muted hover:text-[#E6EDF3]"
            }`}
          >
            <Camera size={11} />
            <span>HUD</span>
          </button>
          <button
            onClick={() => setSettingsOpen(true)}
            title="Configure AI Copilot endpoint & key"
            className="w-6 h-6 rounded grid place-items-center text-muted hover:text-[#E6EDF3] hover:bg-elevated"
          >
            <Settings size={12} />
          </button>
          <button
            onClick={() => {
              setMessages([]);
              setLiveSteps([]);
            }}
            title="Clear conversation"
            className="w-6 h-6 rounded grid place-items-center text-muted hover:text-[#E6EDF3] hover:bg-elevated"
          >
            <Trash2 size={12} />
          </button>
          <button
            onClick={() => setOpen(false)}
            title="Close AI Copilot"
            className="w-6 h-6 rounded grid place-items-center text-muted hover:text-[#E6EDF3] hover:bg-elevated"
          >
            <X size={13} />
          </button>
        </div>
      </div>

      {/* Quick-Action Chips */}
      <div className="p-2.5 border-b border-[#1E2530] bg-[#0D1117]/60 flex flex-wrap gap-1.5">
        {quickChips.map((chip) => (
          <button
            key={chip.label}
            disabled={busy}
            onClick={chip.onClick}
            className="px-2 py-1 rounded-md bg-[#161B24] border border-[#1E2530] hover:border-accent/60 hover:text-accent text-[11px] text-[#C9D1D9] transition-colors disabled:opacity-50"
          >
            {chip.label}
          </button>
        ))}
      </div>

      {/* Config warning if default OpenAI URL has no API key */}
      {needsKey && (
        <div className="mx-2.5 mt-2.5 p-2 rounded-md bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-200 flex items-center justify-between gap-2">
          <span>Set your API key in Settings to start chatting.</span>
          <button
            onClick={() => setSettingsOpen(true)}
            className="shrink-0 px-2 py-0.5 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-100 font-medium"
          >
            Configure
          </button>
        </div>
      )}

      {/* Messages + Live Tool Trace */}
      <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3 text-[12px]">
        {messages.length === 0 && !busy && (
          <div className="rounded-lg bg-[#161B24] border border-[#1E2530] p-3 space-y-1.5 text-[11px] text-muted">
            <div className="font-medium text-[#E6EDF3]">Vision OCR + Memory Agent</div>
            <p className="leading-relaxed">
              {attached
                ? `Attached to ${attached.name} (PID ${attached.pid}). Use a quick chip above or ask to scan, dissect structs, and freeze values.`
                : "Attach a process (Ctrl+K), then ask Copilot to read HUD values via Windows OCR, scan memory, and label structs."}
            </p>
          </div>
        )}

        {messages.map((m) => (
          <div key={m.id} className={`space-y-1.5 ${m.role === "user" ? "text-right" : "text-left"}`}>
            {m.ocrText && (
              <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-accent/10 border border-accent/25 text-[10px] text-accent num max-w-full truncate">
                <Camera size={10} className="shrink-0" />
                <span className="truncate">HUD: {m.ocrText}</span>
              </div>
            )}

            {m.tools && m.tools.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {m.tools.map((t, idx) => (
                  <span
                    key={`${t.step}-${t.tool}-${idx}`}
                    title={t.detail}
                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] num border ${
                      t.status === "error"
                        ? "bg-rose-500/10 border-rose-500/30 text-rose-300"
                        : "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                    }`}
                  >
                    {t.status === "error" ? <AlertCircle size={10} /> : <CheckCircle2 size={10} />}
                    <span>{t.tool}</span>
                  </span>
                ))}
              </div>
            )}

            <div
              className={`inline-block max-w-full text-left px-2.5 py-2 rounded-lg whitespace-pre-wrap break-words leading-relaxed ${
                m.role === "user"
                  ? "bg-accent/15 border border-accent/35 text-[#E6EDF3]"
                  : m.isError
                    ? "bg-rose-500/10 border border-rose-500/35 text-rose-200"
                    : "bg-[#161B24] border border-[#1E2530] text-[#E6EDF3]"
              }`}
            >
              {m.content}
            </div>
          </div>
        ))}

        {busy && (
          <div className="space-y-1.5">
            {liveSteps.map((s, idx) => (
              <div
                key={`${s.step}-${s.tool}-${idx}`}
                className="flex items-center gap-1.5 px-2 py-1 rounded bg-[#161B24] border border-[#1E2530] text-[11px] num"
              >
                {s.status === "running" ? (
                  <Loader2 size={11} className="text-accent animate-spin shrink-0" />
                ) : s.status === "error" ? (
                  <AlertCircle size={11} className="text-rose-400 shrink-0" />
                ) : (
                  <CheckCircle2 size={11} className="text-emerald-400 shrink-0" />
                )}
                <Wrench size={10} className="text-muted shrink-0" />
                <span className="text-[#E6EDF3] font-medium">{s.tool}</span>
                <span className="text-muted truncate">{s.detail}</span>
              </div>
            ))}
            <div className="flex items-center gap-2 text-[11px] text-muted px-1">
              <Loader2 size={12} className="animate-spin text-accent" />
              <span>Thinking &amp; inspecting memory…</span>
            </div>
          </div>
        )}
      </div>

      {/* Input */}
      <div className="p-2.5 border-t border-[#1E2530] bg-[#161B24]/70">
        <div className="flex items-end gap-1.5">
          <textarea
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void sendPrompt(input);
              }
            }}
            placeholder="Ask Copilot to scan, inspect, or freeze..."
            className="flex-1 resize-none rounded-md bg-[#0D1117] border border-[#1E2530] px-2.5 py-1.5 text-[12px] text-[#E6EDF3] placeholder:text-muted focus:outline-none focus:border-accent"
          />
          <button
            disabled={busy || !input.trim()}
            onClick={() => void sendPrompt(input)}
            title="Send (Enter)"
            className="h-8 w-8 shrink-0 rounded-md bg-accent text-[#090B0E] grid place-items-center hover:brightness-110 disabled:opacity-40 transition-all"
          >
            <Send size={13} />
          </button>
        </div>
      </div>
    </aside>
  );
}
