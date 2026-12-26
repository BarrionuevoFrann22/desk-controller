import { useEffect, useState } from "react";
import {
  Bell,
  Cpu,
  FolderOpen,
  Info,
  Monitor,
  Palette,
  RotateCcw,
  Sliders,
  X,
  Zap,
} from "lucide-react";
import {
  AppConfig,
  BACKGROUND_PRESETS,
  ENCODER_STEPS,
  OSD_COLOR_PRESETS,
  OSD_POSITIONS,
} from "../types";

interface SettingsModalProps {
  config: AppConfig;
  configPath: string;
  onClose: () => void;
  onUpdate: (updater: (prev: AppConfig) => AppConfig, immediate: boolean) => void;
  onReset: () => void;
  onOpenConfigDir: () => void;
  onTestOsd: (withProgress: boolean) => void;
}

type SettingsTab = "osd" | "background" | "hardware" | "system" | "about";

const NAV_ITEMS: { id: SettingsTab; label: string; icon: typeof Bell }[] = [
  { id: "osd", label: "Notificación OSD", icon: Bell },
  { id: "background", label: "Estilo y fondo", icon: Palette },
  { id: "hardware", label: "Hardware", icon: Cpu },
  { id: "system", label: "Sistema", icon: Monitor },
  { id: "about", label: "Acerca de", icon: Info },
];

const DURATION_PRESETS = [
  { ms: 1000, label: "1.0s" },
  { ms: 1600, label: "1.6s" },
  { ms: 2500, label: "2.5s" },
  { ms: 3500, label: "3.5s" },
];

const INTENSITY_PRESETS = [35, 70, 100];

export function SettingsModal({
  config,
  configPath,
  onClose,
  onUpdate,
  onReset,
  onOpenConfigDir,
  onTestOsd,
}: SettingsModalProps) {
  const [tab, setTab] = useState<SettingsTab>("background");
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    if (!confirmReset) return;
    const timer = window.setTimeout(() => setConfirmReset(false), 3000);
    return () => window.clearTimeout(timer);
  }, [confirmReset]);

  const durationPct = Math.round(((config.osd.durationMs - 600) / 3400) * 100);
  const bgIntensity = config.background.intensity;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[3px] flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[650px] h-[470px] rounded-2xl inspector-dark text-slate-100 flex flex-col overflow-hidden"
      >
        <div className="h-11 shrink-0 px-4 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sliders className="w-3.5 h-3.5 text-[#fb923c]" />
            <span className="text-xs font-bold tracking-tight text-white">
              Configuración
            </span>
            <span className="font-mono-tech text-[9.5px] px-1.5 py-0.5 rounded bg-white/10 text-slate-300">
              v0.3
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            title="Cerrar (Esc)"
            className="w-6 h-6 rounded-lg bg-white/[0.05] hover:bg-white/15 border border-white/10 flex items-center justify-center text-slate-300 hover:text-white cursor-pointer transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex-1 min-h-0 flex">
          <nav className="w-[172px] shrink-0 p-2.5 border-r border-white/10 bg-black/20 space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-[11.5px] font-medium border transition-all cursor-pointer ${
                    active
                      ? "bg-[#f97316]/16 border-[#f97316]/55 text-white"
                      : "bg-transparent border-transparent text-slate-400 hover:text-slate-100 hover:bg-white/[0.05]"
                  }`}
                >
                  <Icon
                    className={`w-3.5 h-3.5 shrink-0 ${
                      active ? "text-[#fb923c]" : "text-slate-400"
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="flex-1 overflow-y-auto inspector-scroll p-4 space-y-4">
            {/* 1. NOTIFICACIÓN OSD */}
            {tab === "osd" && (
              <>
                <div className="flex items-center justify-between gap-3 pb-3 border-b border-white/10">
                  <div>
                    <p className="text-xs font-semibold text-white">
                      Mostrar aviso flotante en pantalla
                    </p>
                    <p className="text-[10.5px] text-slate-400 mt-0.5">
                      Aparece brevemente al accionar palancas o girar la perilla.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      onUpdate(
                        (prev) => ({
                          ...prev,
                          osd: { ...prev.osd, enabled: !prev.osd.enabled },
                        }),
                        true
                      )
                    }
                    className={`w-10 h-5.5 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
                      config.osd.enabled ? "bg-[#f97316]" : "bg-white/15"
                    }`}
                  >
                    <span
                      className={`block w-4.5 h-4.5 rounded-full bg-white shadow transition-transform ${
                        config.osd.enabled ? "translate-x-4.5" : "translate-x-0"
                      }`}
                    />
                  </button>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-mono-tech text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Posición en el monitor
                    </span>
                    <span className="font-mono-tech text-[10px] text-[#fb923c]">
                      {
                        OSD_POSITIONS.find((p) => p.id === config.osd.position)
                          ?.label
                      }
                    </span>
                  </div>

                  <div className="rounded-xl bg-black/35 border border-white/12 p-3">
                    <div className="grid grid-cols-3 gap-2">
                      {OSD_POSITIONS.map((pos) => {
                        const active = config.osd.position === pos.id;
                        return (
                          <button
                            key={pos.id}
                            type="button"
                            disabled={!config.osd.enabled}
                            onClick={() =>
                              onUpdate(
                                (prev) => ({
                                  ...prev,
                                  osd: { ...prev.osd, position: pos.id },
                                }),
                                true
                              )
                            }
                            className={`h-10 rounded-lg border text-[10.5px] font-medium flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-40 ${
                              active
                                ? "bg-[#f97316]/20 border-[#f97316] text-white"
                                : "bg-white/[0.03] border-white/10 text-slate-400 hover:bg-white/[0.08] hover:text-slate-200"
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                active ? "bg-[#fb923c]" : "bg-slate-600"
                              }`}
                            />
                            {pos.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <span className="block font-mono-tech text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Estilo
                    </span>
                    <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-black/35 border border-white/10">
                      <button
                        type="button"
                        disabled={!config.osd.enabled}
                        onClick={() =>
                          onUpdate(
                            (prev) => ({
                              ...prev,
                              osd: { ...prev.osd, showBackground: true },
                            }),
                            true
                          )
                        }
                        className={`py-1.5 rounded-lg text-[10.5px] font-semibold transition-all cursor-pointer disabled:opacity-40 ${
                          config.osd.showBackground
                            ? "bg-[#2e3547] text-white border border-white/20"
                            : "text-slate-400 hover:text-slate-200 border border-transparent"
                        }`}
                      >
                        Con fondo
                      </button>
                      <button
                        type="button"
                        disabled={!config.osd.enabled}
                        onClick={() =>
                          onUpdate(
                            (prev) => ({
                              ...prev,
                              osd: { ...prev.osd, showBackground: false },
                            }),
                            true
                          )
                        }
                        className={`py-1.5 rounded-lg text-[10.5px] font-semibold transition-all cursor-pointer disabled:opacity-40 ${
                          !config.osd.showBackground
                            ? "bg-[#2e3547] text-white border border-white/20"
                            : "text-slate-400 hover:text-slate-200 border border-transparent"
                        }`}
                      >
                        Solo texto
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <span className="block font-mono-tech text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Color de acento
                    </span>
                    <div className="h-[38px] px-2.5 rounded-xl bg-black/35 border border-white/10 flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        {OSD_COLOR_PRESETS.map((hex) => (
                          <button
                            key={hex}
                            type="button"
                            disabled={!config.osd.enabled}
                            onClick={() =>
                              onUpdate(
                                (prev) => ({
                                  ...prev,
                                  osd: { ...prev.osd, colorHex: hex },
                                }),
                                true
                              )
                            }
                            className={`w-4.5 h-4.5 rounded-full border transition-transform cursor-pointer disabled:opacity-40 ${
                              config.osd.colorHex.toLowerCase() === hex
                                ? "border-white scale-110 ring-2 ring-[#f97316]"
                                : "border-white/30 hover:scale-105"
                            }`}
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>

                      <input
                        type="color"
                        disabled={!config.osd.enabled}
                        value={config.osd.colorHex}
                        onChange={(e) =>
                          onUpdate(
                            (prev) => ({
                              ...prev,
                              osd: { ...prev.osd, colorHex: e.target.value },
                            }),
                            false
                          )
                        }
                        title="Color personalizado"
                        className="w-5 h-5 rounded bg-transparent border border-white/25 cursor-pointer p-0 disabled:opacity-40"
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-mono-tech text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Duración visible
                    </span>
                    <div className="flex items-center gap-1">
                      {DURATION_PRESETS.map((preset) => (
                        <button
                          key={preset.ms}
                          type="button"
                          disabled={!config.osd.enabled}
                          onClick={() =>
                            onUpdate(
                              (prev) => ({
                                ...prev,
                                osd: { ...prev.osd, durationMs: preset.ms },
                              }),
                              true
                            )
                          }
                          className={`font-mono-tech text-[9.5px] font-semibold px-1.5 py-0.5 rounded border transition-colors cursor-pointer disabled:opacity-40 ${
                            config.osd.durationMs === preset.ms
                              ? "border-[#f97316]/65 bg-[#f97316]/18 text-[#fb923c]"
                              : "border-white/10 bg-white/[0.04] text-slate-400 hover:text-white"
                          }`}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <input
                    type="range"
                    min={600}
                    max={4000}
                    step={100}
                    disabled={!config.osd.enabled}
                    value={config.osd.durationMs}
                    onChange={(e) =>
                      onUpdate(
                        (prev) => ({
                          ...prev,
                          osd: {
                            ...prev.osd,
                            durationMs: Number(e.target.value),
                          },
                        }),
                        false
                      )
                    }
                    className="native-slider disabled:opacity-40"
                    style={{
                      background: `linear-gradient(to right, var(--accent-bright) 0%, var(--accent-bright) ${durationPct}%, #2f3747 ${durationPct}%, #2f3747 100%)`,
                    }}
                  />
                </div>

                <div className="pt-2 border-t border-white/10 flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!config.osd.enabled}
                    onClick={() => onTestOsd(false)}
                    className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg bg-[#f97316]/18 hover:bg-[#f97316]/28 border border-[#f97316]/55 text-[11px] font-semibold text-[#fb923c] transition-colors cursor-pointer disabled:opacity-35"
                  >
                    <Zap className="w-3.5 h-3.5" />
                    Probar aviso (MIC MUTE)
                  </button>
                  <button
                    type="button"
                    disabled={!config.osd.enabled}
                    onClick={() => onTestOsd(true)}
                    className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 text-[11px] font-semibold text-slate-200 transition-colors cursor-pointer disabled:opacity-35"
                  >
                    <Zap className="w-3.5 h-3.5 text-[#fb923c]" />
                    Probar barra (VOL)
                  </button>
                </div>
              </>
            )}

            {/* 2. ESTILO Y FONDO (4 PRESETS MODERNOS) */}
            {tab === "background" && (
              <>
                <div className="space-y-2 pb-3 border-b border-white/10">
                  <span className="block font-mono-tech text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Elegí un estilo minimalista
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    {BACKGROUND_PRESETS.map((item) => {
                      const active = config.background.preset === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() =>
                            onUpdate(
                              (prev) => ({
                                ...prev,
                                background: {
                                  ...prev.background,
                                  preset: item.id,
                                },
                              }),
                              true
                            )
                          }
                          className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer space-y-1.5 ${
                            active
                              ? "bg-[#f97316]/16 border-[#f97316]/65 text-white"
                              : "bg-white/[0.03] border-white/10 text-slate-300 hover:bg-white/[0.07]"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className="w-5 h-5 rounded-md border border-white/25 shrink-0"
                                style={{ background: item.swatch }}
                              />
                              <span className="text-[11.5px] font-semibold truncate">
                                {item.label}
                              </span>
                            </div>
                            <span className="font-mono-tech text-[8.5px] px-1.5 py-0.5 rounded bg-white/10 text-slate-300 shrink-0">
                              {item.tag}
                            </span>
                          </div>
                          <p className="text-[10px] text-slate-400 leading-snug">
                            {item.desc}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 pb-3 border-b border-white/10">
                  <div>
                    <p className="text-xs font-semibold text-white">
                      Movimiento sutil y reacción a controles
                    </p>
                    <p className="text-[10.5px] text-slate-400 mt-0.5">
                      Anima el fondo a 30 FPS y genera un pulso discreto al usar palancas o perilla. Desactivado usa 0% CPU.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      onUpdate(
                        (prev) => ({
                          ...prev,
                          background: {
                            ...prev.background,
                            animated: !prev.background.animated,
                          },
                        }),
                        true
                      )
                    }
                    className={`w-10 h-5.5 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
                      config.background.animated
                        ? "bg-[#f97316]"
                        : "bg-white/15"
                    }`}
                  >
                    <span
                      className={`block w-4.5 h-4.5 rounded-full bg-white shadow transition-transform ${
                        config.background.animated
                          ? "translate-x-4.5"
                          : "translate-x-0"
                      }`}
                    />
                  </button>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-mono-tech text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Presencia del fondo
                    </span>
                    <div className="flex items-center gap-1">
                      {INTENSITY_PRESETS.map((pct) => (
                        <button
                          key={pct}
                          type="button"
                          onClick={() =>
                            onUpdate(
                              (prev) => ({
                                ...prev,
                                background: {
                                  ...prev.background,
                                  intensity: pct,
                                },
                              }),
                              true
                            )
                          }
                          className={`font-mono-tech text-[9.5px] font-semibold px-1.5 py-0.5 rounded border transition-colors cursor-pointer ${
                            bgIntensity === pct
                              ? "border-[#f97316]/65 bg-[#f97316]/18 text-[#fb923c]"
                              : "border-white/10 bg-white/[0.04] text-slate-400 hover:text-white"
                          }`}
                        >
                          {pct}%
                        </button>
                      ))}
                    </div>
                  </div>

                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={bgIntensity}
                    onChange={(e) =>
                      onUpdate(
                        (prev) => ({
                          ...prev,
                          background: {
                            ...prev.background,
                            intensity: Number(e.target.value),
                          },
                        }),
                        false
                      )
                    }
                    className="native-slider"
                    style={{
                      background: `linear-gradient(to right, var(--accent-bright) 0%, var(--accent-bright) ${bgIntensity}%, #2f3747 ${bgIntensity}%, #2f3747 100%)`,
                    }}
                  />
                </div>
              </>
            )}

            {/* 3. HARDWARE */}
            {tab === "hardware" && (
              <>
                <div className="space-y-2 pb-4 border-b border-white/10">
                  <span className="block font-mono-tech text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Paso de la perilla por giro
                  </span>
                  <p className="text-[11px] text-slate-400">
                    Cuánto sube o baja el nivel en cada paso del encoder rotativo.
                  </p>
                  <div className="grid grid-cols-3 gap-2 pt-1">
                    {ENCODER_STEPS.map((step) => {
                      const active = config.encoder.step === step;
                      return (
                        <button
                          key={step}
                          type="button"
                          onClick={() =>
                            onUpdate(
                              (prev) => ({
                                ...prev,
                                encoder: { ...prev.encoder, step },
                              }),
                              true
                            )
                          }
                          className={`py-2.5 rounded-xl border font-mono-tech text-xs font-semibold transition-all cursor-pointer ${
                            active
                              ? "bg-[#f97316]/18 border-[#f97316]/65 text-[#fb923c]"
                              : "bg-white/[0.03] border-white/10 text-slate-300 hover:bg-white/[0.07]"
                          }`}
                        >
                          ± {step}%
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono-tech text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Conexión Serial ESP32
                    </span>
                    <span className="font-mono-tech text-[9.5px] px-2 py-0.5 rounded bg-white/10 text-slate-300">
                      Próximamente · v1.0
                    </span>
                  </div>

                  <div className="rounded-xl bg-black/30 border border-white/10 divide-y divide-white/10 text-[11px]">
                    <div className="px-3 py-2.5 flex items-center justify-between">
                      <span className="text-slate-400">Puerto COM</span>
                      <span className="font-mono-tech text-slate-200">
                        {config.serialPort ?? "Automático (USB)"}
                      </span>
                    </div>
                    <div className="px-3 py-2.5 flex items-center justify-between">
                      <span className="text-slate-400">Velocidad</span>
                      <span className="font-mono-tech text-slate-200">
                        115200 baud
                      </span>
                    </div>
                    <div className="px-3 py-2.5 flex items-center justify-between">
                      <span className="text-slate-400">Protocolo</span>
                      <span className="font-mono-tech text-slate-200">
                        SW1 / SW2 / ENC · UTF-8
                      </span>
                    </div>
                  </div>
                </div>
              </>
            )}

            {/* 4. SISTEMA */}
            {tab === "system" && (
              <>
                <div className="flex items-center justify-between gap-3 pb-4 border-b border-white/10">
                  <div>
                    <p className="text-xs font-semibold text-white">
                      Minimizar a la bandeja al cerrar (X)
                    </p>
                    <p className="text-[10.5px] text-slate-400 mt-0.5">
                      Mantiene el controlador vivo en segundo plano al lado del reloj. Si lo desactivás, la X cierra la app por completo.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      onUpdate(
                        (prev) => ({
                          ...prev,
                          closeToTray: !prev.closeToTray,
                        }),
                        true
                      )
                    }
                    className={`w-10 h-5.5 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
                      config.closeToTray ? "bg-[#f97316]" : "bg-white/15"
                    }`}
                  >
                    <span
                      className={`block w-4.5 h-4.5 rounded-full bg-white shadow transition-transform ${
                        config.closeToTray ? "translate-x-4.5" : "translate-x-0"
                      }`}
                    />
                  </button>
                </div>

                <div className="flex items-center justify-between gap-3 opacity-65">
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-xs font-semibold text-white">
                        Iniciar automáticamente con Windows
                      </p>
                      <span className="font-mono-tech text-[9px] px-1.5 py-0.5 rounded bg-white/10 text-slate-300">
                        v0.4
                      </span>
                    </div>
                    <p className="text-[10.5px] text-slate-400 mt-0.5">
                      Arrancará oculto en la bandeja cuando enciendas la PC.
                    </p>
                  </div>

                  <div className="w-10 h-5.5 rounded-full p-0.5 bg-white/10 shrink-0">
                    <span className="block w-4.5 h-4.5 rounded-full bg-slate-400" />
                  </div>
                </div>
              </>
            )}

            {/* 5. ACERCA DE */}
            {tab === "about" && (
              <>
                <div className="rounded-xl bg-black/30 border border-white/10 p-3.5 space-y-1">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-bold text-white">
                      Desk Controller
                    </p>
                    <span className="font-mono-tech text-[10px] font-semibold px-2 py-0.5 rounded bg-[#f97316]/18 border border-[#f97316]/45 text-[#fb923c]">
                      v0.3.0
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Interfaz de escritorio nativa en Rust + Tauri v2 para controlador físico ESP32.
                  </p>
                </div>

                <div className="space-y-2 pb-4 border-b border-white/10">
                  <span className="block font-mono-tech text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Archivo de configuración local
                  </span>
                  <div className="rounded-lg bg-black/35 border border-white/10 px-3 py-2 font-mono-tech text-[10px] text-slate-300 break-all">
                    {configPath}
                  </div>
                  <button
                    type="button"
                    onClick={onOpenConfigDir}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 text-[11px] font-semibold text-slate-200 cursor-pointer transition-colors"
                  >
                    <FolderOpen className="w-3.5 h-3.5 text-[#fb923c]" />
                    Abrir carpeta en Windows
                  </button>
                </div>

                <div className="space-y-2">
                  <span className="block font-mono-tech text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Zona de restablecimiento
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      if (confirmReset) {
                        setConfirmReset(false);
                        onReset();
                      } else {
                        setConfirmReset(true);
                      }
                    }}
                    className={`w-full flex items-center justify-center gap-1.5 py-2 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                      confirmReset
                        ? "bg-red-600 border-red-500 text-white"
                        : "bg-white/[0.04] hover:bg-red-500/15 border-white/12 hover:border-red-400/45 text-slate-300 hover:text-red-200"
                    }`}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    {confirmReset
                      ? "Clic de nuevo para confirmar restablecimiento"
                      : "Restablecer valores de fábrica"}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}