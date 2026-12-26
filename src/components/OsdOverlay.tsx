import { useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import "../App.css";

interface OsdPayload {
  title: string;
  subtitle: string | null;
  progress: number | null;
  position: string;
  colorHex: string;
  showBackground: boolean;
  durationMs: number;
}

export function OsdOverlay() {
  const [data, setData] = useState<OsdPayload | null>(null);
  const [visible, setVisible] = useState(false);
  const hideTimerRef = useRef<number | null>(null);

  useEffect(() => {
    let active = true;
    let unlistenFn: (() => void) | undefined;

    listen<OsdPayload>("osd-show", (event) => {
      if (!active) return;
      const payload = event.payload;
      setData(payload);
      setVisible(true);

      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current);
      }

      hideTimerRef.current = window.setTimeout(() => {
        setVisible(false);
      }, payload.durationMs);
    }).then((unlisten) => {
      if (active) {
        unlistenFn = unlisten;
      } else {
        unlisten();
      }
    });

    return () => {
      active = false;
      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current);
      }
      if (unlistenFn) unlistenFn();
    };
  }, []);

  if (!data) {
    return <div className="w-screen h-screen bg-transparent" />;
  }

  const hasProgress = data.progress !== null;
  const horizClass = data.position.endsWith("left")
    ? "justify-start"
    : data.position.endsWith("center")
      ? "justify-center"
      : "justify-end";
  const vertClass = data.position.startsWith("top")
    ? "items-start"
    : "items-end";

  return (
    <div
      className={`w-screen h-screen flex ${horizClass} ${vertClass} p-2 bg-transparent overflow-hidden`}
    >
      <div
        className={`transition-all duration-150 ease-out ${
          visible
            ? "opacity-100 translate-y-0 scale-100"
            : "opacity-0 translate-y-1 scale-95"
        }`}
      >
        {data.showBackground ? (
          <div
            className={`${
              hasProgress ? "w-[196px]" : "w-fit min-w-[112px] max-w-[206px]"
            } rounded-lg px-3 py-2 bg-[#151922]/95 border border-white/15 flex flex-col gap-1.5`}
            style={{
              boxShadow:
                "inset 0 1px 0 rgba(255,255,255,0.12), 0 8px 18px -6px rgba(0,0,0,0.75)",
            }}
          >
            <div className="flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{
                    backgroundColor: data.colorHex,
                    boxShadow: `0 0 8px ${data.colorHex}`,
                  }}
                />
                <span className="font-mono-tech text-[11px] font-bold tracking-wider text-white uppercase truncate">
                  {data.title}
                </span>
              </div>

              {data.subtitle && (
                <span
                  className="font-mono-tech text-[10.5px] font-semibold shrink-0"
                  style={{ color: data.colorHex }}
                >
                  {data.subtitle}
                </span>
              )}
            </div>

            {hasProgress && (
              <div className="w-full h-1 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-100"
                  style={{
                    width: `${data.progress}%`,
                    backgroundColor: data.colorHex,
                  }}
                />
              </div>
            )}
          </div>
        ) : (
          <div className="px-2 py-1 flex flex-col items-center gap-1">
            <div className="flex items-baseline gap-2">
              <span
                className="font-mono-tech text-xs font-extrabold tracking-widest uppercase"
                style={{
                  color: data.colorHex,
                  textShadow:
                    "0 1px 8px rgba(0,0,0,0.95), 0 0 2px rgba(0,0,0,0.95)",
                }}
              >
                {data.title}
              </span>
              {data.subtitle && (
                <span
                  className="font-mono-tech text-[11px] font-bold text-white"
                  style={{
                    textShadow:
                      "0 1px 6px rgba(0,0,0,0.95), 0 0 2px rgba(0,0,0,0.95)",
                  }}
                >
                  {data.subtitle}
                </span>
              )}
            </div>

            {hasProgress && (
              <div className="w-36 h-1 rounded-full bg-black/55 overflow-hidden border border-white/15">
                <div
                  className="h-full rounded-full transition-all duration-100"
                  style={{
                    width: `${data.progress}%`,
                    backgroundColor: data.colorHex,
                  }}
                />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}