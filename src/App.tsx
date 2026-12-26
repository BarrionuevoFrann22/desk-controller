import { useCallback, useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  Settings,
  Terminal,
  Trash2,
} from "lucide-react";
import "./App.css";
import { DeviceCanvas } from "./components/DeviceCanvas";
import { Inspector } from "./components/Inspector";
import { SettingsModal } from "./components/SettingsModal";
import {
  AppConfig,
  EventLogEntry,
  getActionLabel,
  getActionShort,
  HardwareEvent,
  SelectedControl,
} from "./types";

type SaveState = "idle" | "saving" | "saved" | "error";

function formatNow(): string {
  return new Date().toLocaleTimeString("es-AR", {
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export default function App() {
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [configPath, setConfigPath] = useState<string>("");
  const [selected, setSelected] = useState<SelectedControl>("switch1");
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [sw1On, setSw1On] = useState(true);
  const [sw2On, setSw2On] = useState(true);
  const [volume, setVolume] = useState(65);
  const [playing, setPlaying] = useState(true);
  const [logs, setLogs] = useState<EventLogEntry[]>([]);

  const configRef = useRef<AppConfig | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const logIdRef = useRef(1);
  const volumeRef = useRef(65);

  useEffect(() => {
    configRef.current = config;
  }, [config]);

  useEffect(() => {
    async function init() {
      try {
        const [loaded, path] = await Promise.all([
          invoke<AppConfig>("get_config"),
          invoke<string>("get_config_path"),
        ]);
        setConfig(loaded);
        setConfigPath(path);
        setSaveState("saved");
      } catch (err) {
        setSaveState("error");
        setErrorMsg(String(err));
      }
    }
    init();

    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
    };
  }, []);

  // Atajos: 1-4 módulos, Ctrl+J eventos, Esc cerrar configuración
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && settingsOpen) {
        setSettingsOpen(false);
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "j") {
        e.preventDefault();
        setDrawerOpen((prev) => !prev);
        return;
      }

      if (settingsOpen) return;

      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;

      if (e.key === "1") setSelected("switch1");
      if (e.key === "2") setSelected("encoder");
      if (e.key === "3") setSelected("switch2");
      if (e.key === "4") setSelected("led");
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [settingsOpen]);

  useEffect(() => {
    let active = true;
    let unlistenFn: (() => void) | undefined;

    listen<HardwareEvent>("hardware-event", (event) => {
      if (!active) return;
      const cfg = configRef.current;
      const { control, raw, value } = event.payload;

      let resolvedAction = raw;
      let osdTitle: string | null = null;
      let osdSubtitle: string | null = null;
      let osdProgress: number | null = null;

      if (control === "switch1") {
        const isOn = value === 1;
        setSw1On(isOn);
        if (cfg) {
          const actionId = isOn ? cfg.switch1.onAction : cfg.switch1.offAction;
          resolvedAction = getActionLabel(actionId);
          if (actionId !== "none") {
            osdTitle = getActionShort(actionId);
          }
        }
      } else if (control === "switch2") {
        const isOn = value === 1;
        setSw2On(isOn);
        if (cfg) {
          const actionId = isOn ? cfg.switch2.onAction : cfg.switch2.offAction;
          resolvedAction = getActionLabel(actionId);
          if (actionId !== "none") {
            osdTitle = getActionShort(actionId);
          }
        }
      } else if (control === "encoder_rotate") {
        const step = cfg?.encoder.step ?? 5;
        const nextVol = Math.max(
          0,
          Math.min(100, volumeRef.current + value * step)
        );
        volumeRef.current = nextVol;
        setVolume(nextVol);
        if (cfg) {
          const dir = value > 0 ? `+${step}%` : `-${step}%`;
          resolvedAction = `${getActionLabel(cfg.encoder.rotateAction)} (${dir})`;
          if (cfg.encoder.rotateAction !== "none") {
            osdTitle = getActionShort(cfg.encoder.rotateAction);
            osdSubtitle = `${nextVol}%`;
            osdProgress = nextVol;
          }
        }
      } else if (control === "encoder_click") {
        setPlaying((prev) => !prev);
        if (cfg) {
          resolvedAction = getActionLabel(cfg.encoder.clickAction);
          if (cfg.encoder.clickAction !== "none") {
            osdTitle = getActionShort(cfg.encoder.clickAction);
          }
        }
      }

      if (osdTitle) {
        void invoke("show_osd", {
          title: osdTitle,
          subtitle: osdSubtitle,
          progress: osdProgress,
        });
      }

      const entry: EventLogEntry = {
        id: logIdRef.current++,
        time: formatNow(),
        raw,
        action: resolvedAction,
      };
      setLogs((prev) => [entry, ...prev].slice(0, 40));
    }).then((unlisten) => {
      if (active) {
        unlistenFn = unlisten;
      } else {
        unlisten();
      }
    });

    return () => {
      active = false;
      if (unlistenFn) unlistenFn();
    };
  }, []);

  const persistConfig = useCallback(async (nextConfig: AppConfig) => {
    setSaveState("saving");
    setErrorMsg(null);
    try {
      await invoke<AppConfig>("save_config", { config: nextConfig });
      setSaveState("saved");
    } catch (err) {
      setSaveState("error");
      setErrorMsg(String(err));
    }
  }, []);

  const handleUpdate = useCallback(
    (updater: (prev: AppConfig) => AppConfig, immediate: boolean) => {
      setConfig((prev) => {
        if (!prev) return prev;
        const next = updater(prev);

        if (saveTimerRef.current !== null) {
          window.clearTimeout(saveTimerRef.current);
          saveTimerRef.current = null;
        }

        if (immediate) {
          void persistConfig(next);
        } else {
          setSaveState("saving");
          saveTimerRef.current = window.setTimeout(() => {
            void persistConfig(next);
          }, 350);
        }

        return next;
      });
    },
    [persistConfig]
  );

  const handleReset = useCallback(async () => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    setSaveState("saving");
    try {
      const defaults = await invoke<AppConfig>("reset_config");
      setConfig(defaults);
      setSaveState("saved");
      setErrorMsg(null);
    } catch (err) {
      setSaveState("error");
      setErrorMsg(String(err));
    }
  }, []);

  const handleOpenConfigDir = useCallback(async () => {
    try {
      await invoke("open_config_dir");
    } catch (err) {
      setSaveState("error");
      setErrorMsg(String(err));
    }
  }, []);

  const handleTestOsd = useCallback(
    async (withProgress: boolean) => {
      const cfg = configRef.current;
      if (!cfg) return;
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      await persistConfig(cfg);
      try {
        await invoke("show_osd", {
          title: withProgress ? "VOL MASTER" : "MIC MUTE",
          subtitle: withProgress ? `${volumeRef.current}%` : null,
          progress: withProgress ? volumeRef.current : null,
        });
      } catch (err) {
        setSaveState("error");
        setErrorMsg(String(err));
      }
    },
    [persistConfig]
  );

  const fireSimulated = useCallback(
    async (control: string, raw: string, value: number) => {
      if (!configRef.current?.simulatorEnabled) return;
      try {
        await invoke("simulate_hardware_event", { control, raw, value });
      } catch (err) {
        setSaveState("error");
        setErrorMsg(String(err));
      }
    },
    []
  );

  if (!config) {
    return (
      <div className="h-screen flex items-center justify-center text-xs text-[var(--text-muted)]">
        Cargando configuración local...
      </div>
    );
  }

  const ledOff = config.led.mode === "off" || config.led.brightness === 0;
  const activeLedColor =
    config.led.mode === "status"
      ? sw1On
        ? config.led.colorHex
        : "#ef4444"
      : config.led.colorHex;
  const ledIntensity = ledOff ? 0 : Math.max(0.32, config.led.brightness / 100);

  return (
    <div className="h-screen flex flex-col canvas-workbench text-[var(--text-primary)] relative overflow-hidden">
      {/* CAPA DE FONDO COMPLETA: ondas, estelas luminosas y halos */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div
          className="absolute -top-24 -left-20 w-[420px] h-[420px] rounded-full blur-3xl opacity-45 ambient-orb"
          style={{
            background:
              "radial-gradient(circle, rgba(249,115,22,0.45) 0%, rgba(249,115,22,0) 70%)",
          }}
        />
        <div
          className="absolute -bottom-24 right-[18%] w-[460px] h-[460px] rounded-full blur-3xl opacity-45 ambient-orb"
          style={{
            animationDelay: "-5s",
            background:
              "radial-gradient(circle, rgba(14,165,233,0.42) 0%, rgba(14,165,233,0) 70%)",
          }}
        />

        {!ledOff && (
          <div
            className="absolute top-1/2 left-[38%] -translate-x-1/2 -translate-y-1/2 w-[580px] h-[280px] rounded-full blur-3xl transition-all duration-500"
            style={{
              background: `radial-gradient(circle, ${activeLedColor} 0%, transparent 72%)`,
              opacity: ledIntensity * 0.24,
            }}
          />
        )}

        <svg
          viewBox="0 0 1200 680"
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full"
        >
          <defs>
            <linearGradient id="trailOrange" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#ea580c" stopOpacity="0.15" />
              <stop offset="50%" stopColor="#f97316" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#fb923c" stopOpacity="0.95" />
            </linearGradient>
            <linearGradient id="trailCyan" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#0284c7" stopOpacity="0.9" />
              <stop offset="50%" stopColor="#38bdf8" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#0284c7" stopOpacity="0.2" />
            </linearGradient>
            <linearGradient id="trailSlate" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#475569" stopOpacity="0.15" />
              <stop offset="50%" stopColor="#ffffff" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#6366f1" stopOpacity="0.88" />
            </linearGradient>
            <filter id="trailGlow" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="3.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          <path
            d="M -40 155 C 220 55, 420 275, 680 175 C 900 90, 1040 215, 1240 130"
            fill="none"
            stroke="rgba(30, 41, 59, 0.2)"
            strokeWidth="1.4"
          />
          <path
            d="M -40 375 C 250 265, 440 475, 740 335 C 940 245, 1080 390, 1240 300"
            fill="none"
            stroke="rgba(30, 41, 59, 0.17)"
            strokeWidth="1.3"
          />
          <path
            d="M -40 535 C 240 605, 490 420, 780 525 C 990 600, 1110 475, 1240 520"
            fill="none"
            stroke="rgba(30, 41, 59, 0.2)"
            strokeWidth="1.4"
          />
          <path
            d="M -40 86 C 300 165, 580 30, 910 115 C 1060 150, 1155 100, 1240 72"
            fill="none"
            stroke="rgba(30, 41, 59, 0.12)"
            strokeWidth="1"
            strokeDasharray="4 6"
          />

          <path
            d="M -40 155 C 220 55, 420 275, 680 175 C 900 90, 1040 215, 1240 130"
            pathLength={100}
            fill="none"
            stroke="url(#trailOrange)"
            strokeWidth="3.2"
            strokeLinecap="round"
            filter="url(#trailGlow)"
            className="wave-trail-orange"
          />
          <path
            d="M -40 375 C 250 265, 440 475, 740 335 C 940 245, 1080 390, 1240 300"
            pathLength={100}
            fill="none"
            stroke="url(#trailCyan)"
            strokeWidth="3"
            strokeLinecap="round"
            filter="url(#trailGlow)"
            className="wave-trail-cyan"
          />
          <path
            d="M -40 535 C 240 605, 490 420, 780 525 C 990 600, 1110 475, 1240 520"
            pathLength={100}
            fill="none"
            stroke="url(#trailSlate)"
            strokeWidth="2.8"
            strokeLinecap="round"
            filter="url(#trailGlow)"
            className="wave-trail-slate"
          />
        </svg>

        <div
          className="absolute inset-0"
          style={{
            backgroundImage:
              "radial-gradient(circle at 1px 1px, rgba(15,23,42,0.13) 1px, transparent 0)",
            backgroundSize: "24px 24px",
          }}
        />
      </div>

      {/* CABECERA SUPERIOR EN GRAFITO OSCURO */}
      <header className="h-9 shrink-0 px-4 border-b border-white/10 bg-[#1c212c]/95 backdrop-blur-md flex items-center justify-between relative z-10 text-slate-100">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-[#f97316] shadow-[0_0_8px_rgba(249,115,22,0.7)]" />
          <h1 className="text-xs font-bold tracking-tight text-white">
            Desk Controller
          </h1>
          <span className="font-mono-tech text-[9.5px] font-semibold px-1.5 py-0.5 rounded bg-white/10 border border-white/12 text-slate-300">
            DESK-01 · v0.2
          </span>
        </div>

        <div className="flex items-center gap-3">
          <span className="font-mono-tech text-[10px] text-slate-400 hidden sm:inline">
            Teclas 1–4 · Rueda sobre la perilla
          </span>
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.14] border border-white/12 text-[10.5px] font-semibold text-slate-200 hover:text-white transition-colors cursor-pointer"
          >
            <Settings className="w-3 h-3 text-[#fb923c]" />
            Configuración
          </button>
        </div>
      </header>

      {/* ZONA PRINCIPAL: Carcasa + Panel flotante derecho */}
      <div className="flex-1 min-h-0 flex relative z-10">
        <DeviceCanvas
          config={config}
          selected={selected}
          onSelect={setSelected}
          sw1On={sw1On}
          sw2On={sw2On}
          volume={volume}
          playing={playing}
          lastEvent={logs[0] ?? null}
          onSimulate={fireSimulated}
        />

        <Inspector
          config={config}
          selected={selected}
          onSelect={setSelected}
          onUpdate={handleUpdate}
          sw1On={sw1On}
          sw2On={sw2On}
          volume={volume}
          playing={playing}
          onSimulate={fireSimulated}
        />
      </div>

      {/* CAJÓN PLEGABLE DE EVENTOS (Ctrl+J) */}
      {drawerOpen && (
        <section className="h-32 shrink-0 border-t border-white/10 bg-[#171b24]/95 backdrop-blur-md flex flex-col relative z-20 text-slate-100">
          <div className="h-7 px-4 border-b border-white/10 flex items-center justify-between">
            <div className="flex items-center gap-2 text-[10.5px] font-semibold text-slate-300">
              <Terminal className="w-3 h-3 text-[#fb923c]" />
              <span>Monitor de protocolo (Rust → UI)</span>
            </div>
            <button
              type="button"
              onClick={() => setLogs([])}
              className="flex items-center gap-1 text-[10.5px] text-slate-400 hover:text-white cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
              Limpiar
            </button>
          </div>

          <div className="flex-1 overflow-y-auto inspector-scroll px-4 py-1.5 font-mono-tech text-[10.5px] space-y-1 bg-[#12151d]/90">
            {logs.length === 0 ? (
              <p className="text-slate-500">
                Sin eventos todavía. Accioná una palanca o girá la perilla para
                ver las tramas emitidas por Rust.
              </p>
            ) : (
              logs.map((entry) => (
                <div
                  key={entry.id}
                  className="flex items-center gap-3 text-slate-300"
                >
                  <span className="text-slate-500">{entry.time}</span>
                  <span className="px-1.5 py-0.5 rounded bg-[#f97316]/15 border border-[#f97316]/45 text-[#fb923c] font-semibold">
                    {entry.raw}
                  </span>
                  <span className="text-slate-200 truncate">
                    → {entry.action}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {/* BARRA INFERIOR EN GRAFITO OSCURO (32px) */}
      <footer className="h-8 shrink-0 px-3.5 border-t border-white/10 bg-[#151922]/95 backdrop-blur-md flex items-center justify-between gap-3 relative z-20 text-slate-200">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setDrawerOpen((prev) => !prev)}
            title="Abrir o cerrar monitor de eventos (Ctrl+J)"
            className="flex items-center gap-1.5 text-[10.5px] font-semibold text-slate-300 hover:text-white transition-colors cursor-pointer"
          >
            <Terminal className="w-3 h-3 text-[#fb923c]" />
            <span>Eventos</span>
            {logs.length > 0 && (
              <span className="font-mono-tech text-[9.5px] px-1.5 rounded bg-white/12 text-white">
                {logs.length}
              </span>
            )}
            {drawerOpen ? (
              <ChevronDown className="w-3 h-3" />
            ) : (
              <ChevronUp className="w-3 h-3" />
            )}
          </button>

          <span
            className="text-[10.5px] text-slate-400 truncate hidden md:inline"
            title={configPath}
          >
            {configPath}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="px-2 py-0.5 rounded-md border border-white/10 bg-white/[0.05] text-[10.5px] flex items-center gap-1">
            {saveState === "saving" && (
              <span className="text-slate-300">Guardando…</span>
            )}
            {saveState === "saved" && (
              <span className="flex items-center gap-1 text-slate-300 font-medium">
                <Check className="w-3 h-3 text-emerald-400" />
                Guardado
              </span>
            )}
            {saveState === "error" && (
              <span
                className="flex items-center gap-1 text-red-400"
                title={errorMsg ?? ""}
              >
                <AlertCircle className="w-3 h-3" />
                Error
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() =>
              handleUpdate(
                (prev) => ({
                  ...prev,
                  simulatorEnabled: !prev.simulatorEnabled,
                }),
                true
              )
            }
            className={`px-2.5 py-0.5 rounded-md text-[10.5px] font-semibold border transition-all flex items-center gap-1.5 cursor-pointer ${
              config.simulatorEnabled
                ? "bg-[#f97316]/18 border-[#f97316]/55 text-[#fb923c]"
                : "bg-white/[0.06] hover:bg-white/[0.12] border-white/15 text-slate-300"
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                config.simulatorEnabled
                  ? "bg-[#f97316] shadow-[0_0_6px_#f97316]"
                  : "bg-slate-500"
              }`}
            />
            {config.simulatorEnabled ? "Simulador activo" : "Simulador pausado"}
          </button>
        </div>
      </footer>

      {/* MODAL DE CONFIGURACIÓN */}
      {settingsOpen && (
        <SettingsModal
          config={config}
          configPath={configPath}
          onClose={() => setSettingsOpen(false)}
          onUpdate={handleUpdate}
          onReset={handleReset}
          onOpenConfigDir={handleOpenConfigDir}
          onTestOsd={handleTestOsd}
        />
      )}
    </div>
  );
}