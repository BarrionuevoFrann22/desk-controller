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
import { TechBackground } from "./components/TechBackground";
import {
  AppConfig,
  AudioOutputDevice,
  AudioState,
  EventLogEntry,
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
  const [outputDevices, setOutputDevices] = useState<AudioOutputDevice[]>([]);
  const [activeOutputId, setActiveOutputId] = useState<string | null>(null);
  const [logs, setLogs] = useState<EventLogEntry[]>([]);

  const configRef = useRef<AppConfig | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const logIdRef = useRef(1);
  const volumeRef = useRef(65);

  useEffect(() => {
    configRef.current = config;
  }, [config]);

  const refreshOutputDevices = useCallback(async () => {
    try {
      const list = await invoke<AudioOutputDevice[]>("list_output_devices");
      setOutputDevices(list);
      const currentDefault = list.find((d) => d.isDefault);
      if (currentDefault) {
        setActiveOutputId(currentDefault.id);
      }
    } catch {
      // Mantiene la lista previa si Windows no devolvió dispositivos
    }
  }, []);

  const applyAudioState = useCallback(
    (state: AudioState, cfg?: AppConfig | null) => {
      const activeCfg = cfg ?? configRef.current;

      if (state.defaultOutputId) {
        setActiveOutputId(state.defaultOutputId);
      }

      if (activeCfg?.encoder.rotateAction === "mic_gain") {
        volumeRef.current = state.micVolume;
        setVolume(state.micVolume);
      } else if (
        !activeCfg ||
        activeCfg.encoder.rotateAction === "master_volume"
      ) {
        volumeRef.current = state.masterVolume;
        setVolume(state.masterVolume);
      }

      if (
        !activeCfg ||
        activeCfg.switch1.onAction === "mic_unmute" ||
        activeCfg.switch1.offAction === "mic_mute"
      ) {
        setSw1On(!state.micMuted);
      } else if (
        activeCfg.switch1.onAction === "mic_mute" ||
        activeCfg.switch1.offAction === "mic_unmute"
      ) {
        setSw1On(state.micMuted);
      }

      if (
        activeCfg &&
        (activeCfg.switch2.onAction === "mic_unmute" ||
          activeCfg.switch2.offAction === "mic_mute")
      ) {
        setSw2On(!state.micMuted);
      } else if (
        activeCfg &&
        (activeCfg.switch2.onAction === "mic_mute" ||
          activeCfg.switch2.offAction === "mic_unmute")
      ) {
        setSw2On(state.micMuted);
      }

      if (activeCfg && state.defaultOutputId) {
        if (
          activeCfg.switch1.onAction === "audio_output" &&
          activeCfg.switch1.offAction === "audio_output"
        ) {
          if (activeCfg.switch1.onDeviceId === state.defaultOutputId) {
            setSw1On(true);
          } else if (activeCfg.switch1.offDeviceId === state.defaultOutputId) {
            setSw1On(false);
          }
        }
        if (
          activeCfg.switch2.onAction === "audio_output" &&
          activeCfg.switch2.offAction === "audio_output"
        ) {
          if (activeCfg.switch2.onDeviceId === state.defaultOutputId) {
            setSw2On(true);
          } else if (activeCfg.switch2.offDeviceId === state.defaultOutputId) {
            setSw2On(false);
          }
        }
      }
    },
    []
  );

  const syncWithWindowsAudio = useCallback(
    async (cfg?: AppConfig | null) => {
      try {
        const state = await invoke<AudioState>("get_audio_state");
        applyAudioState(state, cfg);
      } catch {
        // Sin dispositivo de audio activo: conservamos el estado actual
      }
    },
    [applyAudioState]
  );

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
        await Promise.all([
          syncWithWindowsAudio(loaded),
          refreshOutputDevices(),
        ]);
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
  }, [syncWithWindowsAudio, refreshOutputDevices]);

  useEffect(() => {
    let active = true;
    let unlistenFn: (() => void) | undefined;
    let prevOutputId: string | null = null;

    listen<AudioState>("audio-state-changed", (event) => {
      if (!active) return;
      applyAudioState(event.payload);
      if (
        event.payload.defaultOutputId &&
        event.payload.defaultOutputId !== prevOutputId
      ) {
        prevOutputId = event.payload.defaultOutputId;
        void refreshOutputDevices();
      }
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
  }, [applyAudioState, refreshOutputDevices]);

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
      const {
        control,
        raw,
        value,
        actionLabel,
        volume: realVol,
        defaultOutputId,
      } = event.payload;

      if (defaultOutputId) {
        setActiveOutputId(defaultOutputId);
      }

      if (control === "switch1") {
        setSw1On(value === 1);
        if (typeof realVol === "number") {
          volumeRef.current = realVol;
          setVolume(realVol);
        }
      } else if (control === "switch2") {
        setSw2On(value === 1);
        if (typeof realVol === "number") {
          volumeRef.current = realVol;
          setVolume(realVol);
        }
      } else if (control === "encoder_rotate") {
        if (typeof realVol === "number") {
          volumeRef.current = realVol;
          setVolume(realVol);
        } else if (cfg && cfg.encoder.rotateAction !== "none") {
          const step = cfg.encoder.step ?? 5;
          const nextVol = Math.max(
            0,
            Math.min(100, volumeRef.current + value * step)
          );
          volumeRef.current = nextVol;
          setVolume(nextVol);
          void invoke("show_osd", {
            title: getActionShort(cfg.encoder.rotateAction),
            subtitle: `${nextVol}%`,
            progress: nextVol,
          });
        }
      } else if (control === "encoder_click") {
        setPlaying((prev) => !prev);
        if (typeof realVol === "number") {
          volumeRef.current = realVol;
          setVolume(realVol);
        }
      }

      const entry: EventLogEntry = {
        id: logIdRef.current++,
        time: formatNow(),
        raw,
        action: actionLabel,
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

        if (next.encoder.rotateAction !== prev.encoder.rotateAction) {
          void syncWithWindowsAudio(next);
        }

        return next;
      });
    },
    [persistConfig, syncWithWindowsAudio]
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
      await syncWithWindowsAudio(defaults);
    } catch (err) {
      setSaveState("error");
      setErrorMsg(String(err));
    }
  }, [syncWithWindowsAudio]);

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
      <div className="h-screen bg-[#0B0E14] flex items-center justify-center text-xs text-slate-400">
        Cargando configuración local...
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col bg-[#0B0E14] text-slate-100 relative overflow-hidden">
      {/* FONDO CANVAS MODERNO / MINIMALISTA */}
      <TechBackground
        config={config.background}
        volume={volume}
        pulseKey={logs[0]?.id ?? 0}
      />

      {/* CABECERA SUPERIOR */}
      <header className="h-9 shrink-0 px-4 border-b border-white/10 bg-[#151922]/92 backdrop-blur-md flex items-center justify-between relative z-10 text-slate-100">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-[#f97316] shadow-[0_0_8px_rgba(249,115,22,0.75)]" />
          <h1 className="text-xs font-bold tracking-tight text-white">
            Desk Controller
          </h1>
          <span className="font-mono-tech text-[9.5px] font-semibold px-1.5 py-0.5 rounded bg-white/10 border border-white/12 text-slate-300">
            DESK-01 · v0.3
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

      {/* ZONA PRINCIPAL */}
      <div className="flex-1 min-h-0 flex relative z-10">
        <div className="flex-1 min-h-0 flex modern-device-stage">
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
        </div>

        <Inspector
          config={config}
          selected={selected}
          onSelect={setSelected}
          onUpdate={handleUpdate}
          sw1On={sw1On}
          sw2On={sw2On}
          volume={volume}
          playing={playing}
          outputDevices={outputDevices}
          activeOutputId={activeOutputId}
          onRefreshDevices={refreshOutputDevices}
          onSimulate={fireSimulated}
        />
      </div>

      {/* CAJÓN PLEGABLE DE EVENTOS (Ctrl+J) */}
      {drawerOpen && (
        <section className="h-32 shrink-0 border-t border-white/10 bg-[#151922]/95 backdrop-blur-md flex flex-col relative z-20 text-slate-100">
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

          <div className="flex-1 overflow-y-auto inspector-scroll px-4 py-1.5 font-mono-tech text-[10.5px] space-y-1 bg-[#10131B]/90">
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

      {/* BARRA INFERIOR */}
      <footer className="h-8 shrink-0 px-3.5 border-t border-white/10 bg-[#141820]/94 backdrop-blur-md flex items-center justify-between gap-3 relative z-20 text-slate-200">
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