import { useKestrelStore } from "../store/useKestrelStore";
import { fmtAddr, fmtBytes } from "../types/kestrel";

export default function StatusBar() {
  const attached = useKestrelStore((s) => s.attached);
  const masterFreeze = useKestrelStore((s) => s.masterFreeze);
  const settings = useKestrelStore((s) => s.settings);

  return (
    <footer className="h-[24px] shrink-0 flex items-center justify-between px-3 bg-canvas border-t border-hairline text-[11px] text-muted select-none">
      <div className="flex items-center gap-3 truncate">
        <span>
          Target:{" "}
          {attached ? (
            <span className="text-[#E6EDF3]">
              {attached.name}{" "}
              <span className="num text-muted">
                (PID {attached.pid} • {attached.arch})
              </span>
            </span>
          ) : (
            <span className="text-muted/70">None</span>
          )}
        </span>

        {attached && (
          <>
            <span className="text-hairline">|</span>
            <span className="num">
              Base: <span className="text-[#E6EDF3]">{fmtAddr(attached.baseAddress)}</span>
            </span>
            <span className="text-hairline">|</span>
            <span className="num">
              Regions:{" "}
              <span className="text-[#E6EDF3]">
                {attached.regionCount} ({fmtBytes(attached.totalCommittedBytes)})
              </span>
            </span>
          </>
        )}
      </div>

      <div className="flex items-center gap-3 shrink-0">
        <span className="num">
          Freeze Loop:{" "}
          <span className={masterFreeze ? "text-ice" : "text-muted"}>
            {settings.freezeIntervalMs}ms {masterFreeze ? "Active" : "Paused"}
          </span>
        </span>
        <span className="text-hairline">|</span>
        <span>
          Privileges: <span className="text-up">SeDebugPrivilege</span>
        </span>
      </div>
    </footer>
  );
}
