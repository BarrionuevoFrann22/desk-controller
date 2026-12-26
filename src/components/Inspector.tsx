import { type ComponentType, useState } from "react";
import {
  Activity,
  Ban,
  Bell,
  BellOff,
  Check,
  CircleDot,
  Keyboard,
  Mic,
  MicOff,
  Play,
  Power,
  RefreshCw,
  RotateCw,
  SkipForward,
  Sliders,
  Speaker,
  Sun,
  Volume2,
  VolumeX,
  Zap,
} from "lucide-react";
import {
  AppConfig,
  AudioOutputDevice,
  ENCODER_CLICK_ACTIONS,
  ENCODER_ROTATE_ACTIONS,
  getActionShort,
  getAutoShortDeviceName,
  getDeviceDisplayShort,
  LED_PRESETS,
  SelectedControl,
  SWITCH_ACTIONS,
} from "../types";

interface InspectorProps {
  config: AppConfig;
  selected: SelectedControl;
  onSelect: (control: SelectedControl) => void;
  onUpdate: (updater: (prev: AppConfig) => AppConfig, immediate: boolean) => void;
  sw1On: boolean;
  sw2On: boolean;
  volume: number;
  playing: boolean;
  outputDevices: AudioOutputDevice[];
  activeOutputId: string | null;
  onRefreshDevices: () => void;
  onSimulate: (control: string, raw: string, value: number) => void;
}

const TABS: { id: SelectedControl; label: string }[] = [
  { id: "switch1", label: "SW-1" },
  { id: "encoder", label: "ENC" },
  { id: "switch2", label: "SW-2" },
  { id: "led", label: "LED" },
];

type IconComponent = ComponentType<{ className?: string }>;

const ACTION_META: Record<string, { icon: IconComponent; desc: string }> = {
  mic_unmute: { icon: Mic, desc: "Activa el mic en todo Windows" },
  mic_mute: { icon: MicOff, desc: "Silencia el mic en todo Windows" },
  discord_unmute: { icon: Mic, desc: "Solo Discord · Ctrl+Alt+Shift+M" },
  discord_mute: { icon: MicOff, desc: "Solo Discord · Ctrl+Alt+Shift+M" },
  discord_mute_toggle: { icon: MicOff, desc: "Solo Discord · Ctrl+Alt+Shift+M" },
  discord_deafen: { icon: BellOff, desc: "Solo Discord · Ctrl+Alt+Shift+P" },
  discord_undeafen: { icon: Bell, desc: "Solo Discord · Ctrl+Alt+Shift+P" },
  discord_deafen_toggle: { icon: BellOff, desc: "Solo Discord · Ctrl+Alt+Shift+P" },
  audio_output: { icon: Speaker, desc: "Cambia a un dispositivo real de Windows" },
  audio_output_cycle: { icon: RefreshCw, desc: "Rota entre tus salidas favoritas" },
  master_volume: { icon: Volume2, desc: "Volumen maestro de Windows" },
  app_volume: { icon: Sliders, desc: "Volumen de ventana activa" },
  mic_gain: { icon: Mic, desc: "Nivel de entrada del mic" },
  media_play_pause: { icon: Play, desc: "Alterna reproducción" },
  master_mute_toggle: { icon: VolumeX, desc: "Silencia salida general" },
  media_next: { icon: SkipForward, desc: "Salta a pista siguiente" },
  none: { icon: Ban, desc: "Ignora este evento" },
};

const BRIGHTNESS_PRESETS = [25, 50, 80, 100];

export function Inspector({
  config,
  selected,
  onSelect,
  onUpdate,
  sw1On,
  sw2On,
  volume,
  playing,
  outputDevices,
  activeOutputId,
  onRefreshDevices,
  onSimulate,
}: InspectorProps) {
  const [switchPos, setSwitchPos] = useState<"on" | "off">("on");

  const inputClass =
    "w-full rounded-lg bg-black/35 border border-white/12 focus:border-[var(--accent-bright)] focus:ring-2 focus:ring-[#f97316]/25 px-2.5 py-1.5 text-xs font-medium text-white placeholder:text-slate-500 focus:outline-none transition-all";

  function renderActionList(
    actions: readonly { value: string; label: string; short: string }[],
    currentValue: string,
    onPick: (value: string) => void
  ) {
    return (
      <div className="space-y-1">
        {actions.map((item) => {
          const meta = ACTION_META[item.value] ?? {
            icon: Sliders,
            desc: "Acción del sistema",
          };
          const Icon = meta.icon;
          const isActive = currentValue === item.value;

          return (
            <button
              key={item.value}
              type="button"
              onClick={() => onPick(item.value)}
              className={`w-full flex items-center gap-2.5 px-2 py-1.5 rounded-lg border text-left transition-all cursor-pointer ${
                isActive
                  ? "bg-[#f97316]/14 border-[#f97316]/60"
                  : "bg-white/[0.03] border-white/[0.06] hover:bg-white/[0.07] hover:border-white/15"
              }`}
            >
              <div
                className={`w-6 h-6 rounded-md flex items-center justify-center shrink-0 border ${
                  isActive
                    ? "bg-[#f97316] border-[#fb923c] text-white"
                    : "bg-black/35 border-white/10 text-slate-400"
                }`}
              >
                <Icon className="w-3 h-3" />
              </div>

              <div className="flex-1 min-w-0">
                <p
                  className={`text-[11.5px] leading-tight truncate ${
                    isActive
                      ? "font-semibold text-white"
                      : "font-medium text-slate-200"
                  }`}
                >
                  {item.label}
                </p>
                <p className="text-[9.5px] text-slate-400 truncate">
                  {meta.desc}
                </p>
              </div>

              {isActive && (
                <span className="w-4 h-4 rounded-full bg-[#f97316]/25 border border-[#f97316]/70 flex items-center justify-center shrink-0">
                  <Check className="w-2.5 h-2.5 text-[#fb923c]" />
                </span>
              )}
            </button>
          );
        })}
      </div>
    );
  }

  const activeSwitch =
    selected === "switch1"
      ? {
          id: "switch1" as const,
          code: "SW-01",
          subtitle: "Izquierdo · Trama SW1:1 / SW1:0",
          cfg: config.switch1,
          isOn: sw1On,
          onTest: () =>
            onSimulate("switch1", sw1On ? "SW1:0" : "SW1:1", sw1On ? 0 : 1),
        }
      : selected === "switch2"
        ? {
            id: "switch2" as const,
            code: "SW-02",
            subtitle: "Derecho · Trama SW2:1 / SW2:0",
            cfg: config.switch2,
            isOn: sw2On,
            onTest: () =>
              onSimulate("switch2", sw2On ? "SW2:0" : "SW2:1", sw2On ? 0 : 1),
          }
        : null;

  const currentSwitchAction = activeSwitch
    ? switchPos === "on"
      ? activeSwitch.cfg.onAction
      : activeSwitch.cfg.offAction
    : "";

  const currentSwitchDeviceId = activeSwitch
    ? switchPos === "on"
      ? activeSwitch.cfg.onDeviceId
      : activeSwitch.cfg.offDeviceId
    : null;

  const currentSelectedDevice = outputDevices.find(
    (d) => d.id === currentSwitchDeviceId
  );

  const showDiscordHint =
    (activeSwitch &&
      (activeSwitch.cfg.onAction.startsWith("discord_") ||
        activeSwitch.cfg.offAction.startsWith("discord_"))) ||
    (selected === "encoder" &&
      config.encoder.clickAction.startsWith("discord_"));

  return (
    <aside className="w-[288px] shrink-0 my-3 mr-3 rounded-2xl inspector-dark text-slate-100 flex flex-col overflow-hidden">
      {/* Pestañas superiores unificadas */}
      <div className="p-2.5 border-b border-white/10">
        <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-black/35 border border-white/10">
          {TABS.map((tab) => {
            const active = selected === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelect(tab.id)}
                className={`py-1 rounded-lg font-mono-tech text-[10.5px] font-semibold transition-all cursor-pointer ${
                  active
                    ? "bg-[#2e3547] text-white border border-white/20 shadow-xs"
                    : "text-slate-400 hover:text-slate-100 border border-transparent"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Cuerpo plano */}
      <div className="flex-1 overflow-y-auto inspector-scroll divide-y divide-white/10">
        {activeSwitch && (
          <>
            <div className="px-3.5 py-3 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-mono-tech text-[11px] font-bold tracking-widest text-[#fb923c] uppercase">
                    {activeSwitch.code}
                  </span>
                  <span
                    className={`font-mono-tech text-[9px] font-semibold px-1.5 py-0.5 rounded border ${
                      activeSwitch.isOn
                        ? "bg-emerald-500/15 border-emerald-400/40 text-emerald-300"
                        : "bg-red-500/15 border-red-400/40 text-red-300"
                    }`}
                  >
                    {activeSwitch.isOn ? "ON" : "OFF"}
                  </span>
                </div>
                <p className="font-mono-tech text-[9.5px] text-slate-400 mt-0.5 truncate">
                  {activeSwitch.subtitle}
                </p>
              </div>

              <button
                type="button"
                disabled={!config.simulatorEnabled}
                onClick={activeSwitch.onTest}
                title="Simular cambio físico de esta palanca"
                className="shrink-0 flex items-center gap-1 px-2 py-1 rounded-lg bg-white/[0.07] hover:bg-white/[0.14] border border-white/15 text-[10px] font-semibold text-white disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed transition-colors"
              >
                <Zap className="w-3 h-3 text-[#fb923c]" />
                Probar
              </button>
            </div>

            <div className="px-3.5 py-3 space-y-1.5">
              <span className="block text-[9.5px] font-semibold uppercase tracking-wider font-mono-tech text-slate-400">
                Nombre del módulo
              </span>
              <input
                type="text"
                maxLength={24}
                value={activeSwitch.cfg.label}
                onChange={(e) => {
                  const key = activeSwitch.id;
                  const val = e.target.value;
                  onUpdate(
                    (prev) => ({
                      ...prev,
                      [key]: { ...prev[key], label: val },
                    }),
                    false
                  );
                }}
                className={inputClass}
              />
            </div>

            <div className="px-3.5 py-3 space-y-2.5">
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-black/35 border border-white/10">
                <button
                  type="button"
                  onClick={() => setSwitchPos("on")}
                  className={`py-1.5 px-2 rounded-lg text-left transition-all cursor-pointer ${
                    switchPos === "on"
                      ? "bg-[#2e3547] text-white border border-white/18"
                      : "text-slate-400 hover:text-slate-200 border border-transparent"
                  }`}
                >
                  <span className="block text-[10.5px] font-semibold">
                    Arriba (ON)
                  </span>
                  <span
                    className={`block font-mono-tech text-[9px] truncate ${
                      switchPos === "on" ? "text-[#fb923c]" : "text-slate-500"
                    }`}
                  >
                    {activeSwitch.cfg.onAction === "audio_output"
                      ? getDeviceDisplayShort(
                          activeSwitch.cfg.onDeviceId,
                          outputDevices,
                          config.outputAliases
                        )
                      : getActionShort(activeSwitch.cfg.onAction)}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setSwitchPos("off")}
                  className={`py-1.5 px-2 rounded-lg text-left transition-all cursor-pointer ${
                    switchPos === "off"
                      ? "bg-[#2e3547] text-white border border-white/18"
                      : "text-slate-400 hover:text-slate-200 border border-transparent"
                  }`}
                >
                  <span className="block text-[10.5px] font-semibold">
                    Abajo (OFF)
                  </span>
                  <span
                    className={`block font-mono-tech text-[9px] truncate ${
                      switchPos === "off" ? "text-[#fb923c]" : "text-slate-500"
                    }`}
                  >
                    {activeSwitch.cfg.offAction === "audio_output"
                      ? getDeviceDisplayShort(
                          activeSwitch.cfg.offDeviceId,
                          outputDevices,
                          config.outputAliases
                        )
                      : getActionShort(activeSwitch.cfg.offAction)}
                  </span>
                </button>
              </div>

              {showDiscordHint && (
                <div className="rounded-lg bg-[#5865F2]/15 border border-[#5865F2]/40 px-2.5 py-2 flex items-start gap-2">
                  <Keyboard className="w-3.5 h-3.5 text-[#99a4ff] shrink-0 mt-0.5" />
                  <p className="text-[10px] text-slate-300 leading-snug">
                    En Discord → Atajos asigná{" "}
                    <span className="font-mono-tech text-white font-semibold">
                      Ctrl+Alt+Shift+M
                    </span>{" "}
                    (Mic) y{" "}
                    <span className="font-mono-tech text-white font-semibold">
                      P
                    </span>{" "}
                    (Ensordecer).
                  </p>
                </div>
              )}

              {/* Selector real de dispositivo Windows cuando la acción es Cambiar salida */}
              {currentSwitchAction === "audio_output" && (
                <div className="rounded-xl bg-black/35 border border-[#f97316]/35 p-2.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-tech text-[9.5px] font-semibold uppercase tracking-wider text-[#fb923c]">
                      Salida para {switchPos === "on" ? "Arriba (ON)" : "Abajo (OFF)"}
                    </span>
                    <button
                      type="button"
                      onClick={onRefreshDevices}
                      title="Actualizar lista de dispositivos de Windows"
                      className="flex items-center gap-1 text-[9.5px] text-slate-400 hover:text-white cursor-pointer"
                    >
                      <RefreshCw className="w-2.5 h-2.5" />
                      Actualizar
                    </button>
                  </div>

                  <select
                    value={currentSwitchDeviceId ?? ""}
                    onChange={(e) => {
                      const key = activeSwitch.id;
                      const picked = e.target.value || null;
                      onUpdate(
                        (prev) => ({
                          ...prev,
                          [key]: {
                            ...prev[key],
                            ...(switchPos === "on"
                              ? { onDeviceId: picked }
                              : { offDeviceId: picked }),
                          },
                        }),
                        true
                      );
                    }}
                    className="w-full rounded-lg bg-[#181c26] border border-white/15 focus:border-[#f97316] px-2 py-1.5 text-[11px] font-medium text-white focus:outline-none cursor-pointer"
                  >
                    <option value="" className="bg-[#181c26] text-slate-400">
                      — Elegir dispositivo de Windows —
                    </option>
                    {outputDevices.map((dev) => {
                      const isCurrent =
                        dev.id === activeOutputId || dev.isDefault;
                      return (
                        <option
                          key={dev.id}
                          value={dev.id}
                          className="bg-[#181c26] text-white"
                        >
                          {isCurrent ? "● " : ""}
                          {dev.name}
                        </option>
                      );
                    })}
                  </select>

                  {currentSwitchDeviceId && (
                    <div className="space-y-1">
                      <span className="block font-mono-tech text-[9px] uppercase tracking-wider text-slate-400">
                        Nombre corto en OSD (ej: AURIS, TV)
                      </span>
                      <input
                        type="text"
                        maxLength={14}
                        placeholder={
                          currentSelectedDevice
                            ? getAutoShortDeviceName(currentSelectedDevice.name)
                            : "Ej: AURIS o TV"
                        }
                        value={config.outputAliases[currentSwitchDeviceId] ?? ""}
                        onChange={(e) => {
                          const devId = currentSwitchDeviceId;
                          const val = e.target.value;
                          onUpdate(
                            (prev) => {
                              const nextAliases = { ...prev.outputAliases };
                              if (val.trim()) {
                                nextAliases[devId] = val;
                              } else {
                                delete nextAliases[devId];
                              }
                              return { ...prev, outputAliases: nextAliases };
                            },
                            false
                          );
                        }}
                        className="w-full rounded-lg bg-black/40 border border-white/12 focus:border-[#f97316] px-2 py-1 text-[11px] font-mono-tech uppercase text-white placeholder:text-slate-500 focus:outline-none"
                      />
                    </div>
                  )}
                </div>
              )}

              {renderActionList(
                SWITCH_ACTIONS,
                currentSwitchAction,
                (value) => {
                  const key = activeSwitch.id;
                  onUpdate(
                    (prev) => ({
                      ...prev,
                      [key]: {
                        ...prev[key],
                        ...(switchPos === "on"
                          ? { onAction: value }
                          : { offAction: value }),
                      },
                    }),
                    true
                  );
                }
              )}
            </div>
          </>
        )}

        {selected === "encoder" && (
          <>
            <div className="px-3.5 py-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono-tech text-[11px] font-bold tracking-widest text-[#fb923c] uppercase">
                  ENC-01
                </span>
                <span className="font-mono-tech text-[9px] font-semibold px-1.5 py-0.5 rounded bg-white/10 border border-white/15 text-slate-100">
                  {volume}% · ±{config.encoder.step}%
                </span>
              </div>
              <p className="font-mono-tech text-[9.5px] text-slate-400 mt-0.5">
                Centro · Rango 0–100% + Pulsador ({playing ? "PLAY" : "PAUSA"})
              </p>
            </div>

            <div className="px-3.5 py-3 space-y-1.5">
              <span className="block text-[9.5px] font-semibold uppercase tracking-wider font-mono-tech text-slate-400">
                Nombre del módulo
              </span>
              <input
                type="text"
                maxLength={24}
                value={config.encoder.label}
                onChange={(e) =>
                  onUpdate(
                    (prev) => ({
                      ...prev,
                      encoder: { ...prev.encoder, label: e.target.value },
                    }),
                    false
                  )
                }
                className={inputClass}
              />
            </div>

            <div className="px-3.5 py-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-[9.5px] font-semibold uppercase tracking-wider font-mono-tech text-slate-300">
                  <RotateCw className="w-3 h-3 text-[#fb923c]" />
                  Al girar (ENC:+1/-1)
                </span>
                <button
                  type="button"
                  disabled={!config.simulatorEnabled}
                  onClick={() =>
                    volume >= 100
                      ? onSimulate("encoder_rotate", "ENC:-1", -1)
                      : onSimulate("encoder_rotate", "ENC:+1", 1)
                  }
                  className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/[0.07] hover:bg-white/[0.14] border border-white/15 text-[9.5px] font-semibold text-white disabled:opacity-35 cursor-pointer"
                >
                  <Zap className="w-2.5 h-2.5 text-[#fb923c]" />
                  Probar
                </button>
              </div>

              {renderActionList(
                ENCODER_ROTATE_ACTIONS,
                config.encoder.rotateAction,
                (value) =>
                  onUpdate(
                    (prev) => ({
                      ...prev,
                      encoder: { ...prev.encoder, rotateAction: value },
                    }),
                    true
                  )
              )}
            </div>

            <div className="px-3.5 py-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-[9.5px] font-semibold uppercase tracking-wider font-mono-tech text-slate-300">
                  <CircleDot className="w-3 h-3 text-[#fb923c]" />
                  Al presionar (CLICK)
                </span>
                <button
                  type="button"
                  disabled={!config.simulatorEnabled}
                  onClick={() => onSimulate("encoder_click", "ENC:CLICK", 1)}
                  className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/[0.07] hover:bg-white/[0.14] border border-white/15 text-[9.5px] font-semibold text-white disabled:opacity-35 cursor-pointer"
                >
                  <Zap className="w-2.5 h-2.5 text-[#fb923c]" />
                  Probar
                </button>
              </div>

              {showDiscordHint && (
                <div className="rounded-lg bg-[#5865F2]/15 border border-[#5865F2]/40 px-2.5 py-2 flex items-start gap-2">
                  <Keyboard className="w-3.5 h-3.5 text-[#99a4ff] shrink-0 mt-0.5" />
                  <p className="text-[10px] text-slate-300 leading-snug">
                    En Discord → Atajos asigná{" "}
                    <span className="font-mono-tech text-white font-semibold">
                      Ctrl+Alt+Shift+M
                    </span>{" "}
                    (Mic) o{" "}
                    <span className="font-mono-tech text-white font-semibold">
                      P
                    </span>{" "}
                    (Ensordecer).
                  </p>
                </div>
              )}

              {/* Selector de salidas favoritas para rotación (3+ dispositivos) */}
              {config.encoder.clickAction === "audio_output_cycle" && (
                <div className="rounded-xl bg-black/35 border border-[#f97316]/35 p-2.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-mono-tech text-[9.5px] font-semibold uppercase tracking-wider text-[#fb923c]">
                      Salidas en la rotación
                    </span>
                    <button
                      type="button"
                      onClick={onRefreshDevices}
                      className="flex items-center gap-1 text-[9.5px] text-slate-400 hover:text-white cursor-pointer"
                    >
                      <RefreshCw className="w-2.5 h-2.5" />
                      Actualizar
                    </button>
                  </div>
                  <p className="text-[9.5px] text-slate-400 leading-snug">
                    Tildá solo las salidas que usás (si no tildás ninguna, rota por todas).
                  </p>
                  <div className="space-y-1">
                    {outputDevices.map((dev) => {
                      const checked = config.cycleOutputs.includes(dev.id);
                      const shortName =
                        config.outputAliases[dev.id]?.trim() ||
                        getAutoShortDeviceName(dev.name);
                      return (
                        <button
                          key={dev.id}
                          type="button"
                          onClick={() =>
                            onUpdate(
                              (prev) => {
                                const exists = prev.cycleOutputs.includes(
                                  dev.id
                                );
                                const next = exists
                                  ? prev.cycleOutputs.filter(
                                      (id) => id !== dev.id
                                    )
                                  : [...prev.cycleOutputs, dev.id];
                                return { ...prev, cycleOutputs: next };
                              },
                              true
                            )
                          }
                          className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg border text-left transition-colors cursor-pointer ${
                            checked
                              ? "bg-[#f97316]/15 border-[#f97316]/55 text-white"
                              : "bg-white/[0.02] border-white/10 text-slate-400 hover:text-slate-200"
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-[10.5px] font-semibold truncate">
                              {shortName}
                            </p>
                            <p className="text-[9px] text-slate-400 truncate">
                              {dev.name}
                            </p>
                          </div>
                          <span
                            className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                              checked
                                ? "bg-[#f97316] border-[#fb923c] text-white"
                                : "border-white/20 bg-black/30"
                            }`}
                          >
                            {checked && <Check className="w-2.5 h-2.5" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {renderActionList(
                ENCODER_CLICK_ACTIONS,
                config.encoder.clickAction,
                (value) =>
                  onUpdate(
                    (prev) => ({
                      ...prev,
                      encoder: { ...prev.encoder, clickAction: value },
                    }),
                    true
                  )
              )}
            </div>
          </>
        )}

        {selected === "led" && (
          <>
            <div className="px-3.5 py-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono-tech text-[11px] font-bold tracking-widest text-[#fb923c] uppercase">
                  LED RGB
                </span>
                <span className="font-mono-tech text-[9px] font-semibold px-1.5 py-0.5 rounded bg-white/10 border border-white/15 text-slate-300">
                  ÁNODO · PWM
                </span>
              </div>

              <div className="relative h-11 rounded-xl border border-white/12 bg-black/40 overflow-hidden flex items-center justify-between px-3">
                {config.led.mode !== "off" && config.led.brightness > 0 && (
                  <div
                    className="pointer-events-none absolute inset-0 transition-all duration-300"
                    style={{
                      background: `radial-gradient(circle at 16% 50%, ${config.led.colorHex} 0%, transparent 68%)`,
                      opacity: Math.max(
                        0.22,
                        (config.led.brightness / 100) * 0.55
                      ),
                    }}
                  />
                )}
                <div className="relative flex items-center gap-2.5">
                  <span
                    className="w-3.5 h-3.5 rounded-full border border-white/40"
                    style={{
                      backgroundColor:
                        config.led.mode === "off"
                          ? "#343a49"
                          : config.led.colorHex,
                      boxShadow:
                        config.led.mode === "off" || config.led.brightness === 0
                          ? "none"
                          : `0 0 12px ${config.led.colorHex}`,
                    }}
                  />
                  <span className="font-mono-tech text-xs font-semibold text-white uppercase">
                    {config.led.mode === "off"
                      ? "APAGADO"
                      : config.led.colorHex}
                  </span>
                </div>
                <span className="relative font-mono-tech text-[11px] font-semibold text-slate-300">
                  {config.led.mode === "off"
                    ? "0%"
                    : `${config.led.brightness}%`}
                </span>
              </div>
            </div>

            <div className="px-3.5 py-3 space-y-2">
              <span className="block text-[9.5px] font-semibold uppercase tracking-wider font-mono-tech text-slate-400">
                Modo de operación
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: "status", label: "Estado", icon: Activity },
                    { id: "solid", label: "Fijo", icon: Sun },
                    { id: "off", label: "Apagado", icon: Power },
                  ] as const
                ).map((m) => {
                  const Icon = m.icon;
                  const active = config.led.mode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() =>
                        onUpdate(
                          (prev) => ({
                            ...prev,
                            led: { ...prev.led, mode: m.id },
                          }),
                          true
                        )
                      }
                      className={`py-2 px-1.5 rounded-xl border flex flex-col items-center gap-1 text-[10.5px] font-semibold transition-all cursor-pointer ${
                        active
                          ? "bg-[#f97316]/16 border-[#f97316]/65 text-white"
                          : "bg-white/[0.03] border-white/[0.08] text-slate-400 hover:text-slate-200 hover:bg-white/[0.06]"
                      }`}
                    >
                      <Icon
                        className={`w-3.5 h-3.5 ${
                          active ? "text-[#fb923c]" : "text-slate-400"
                        }`}
                      />
                      <span>{m.label}</span>
                    </button>
                  );
                })}
              </div>
              {config.led.mode === "status" && (
                <p className="text-[10px] text-slate-400 leading-relaxed">
                  Muestra el color base en ON y pasa a rojo al silenciar SW-01
                  (OFF).
                </p>
              )}
            </div>

            <div className="px-3.5 py-3 space-y-2">
              <span className="block text-[9.5px] font-semibold uppercase tracking-wider font-mono-tech text-slate-400">
                Color base
              </span>
              <div className="flex items-center justify-between pt-0.5">
                <div className="flex items-center gap-2">
                  {LED_PRESETS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() =>
                        onUpdate(
                          (prev) => ({
                            ...prev,
                            led: { ...prev.led, colorHex: hex },
                          }),
                          true
                        )
                      }
                      className={`w-5 h-5 rounded-full border transition-transform cursor-pointer ${
                        config.led.colorHex.toLowerCase() === hex
                          ? "border-white scale-110 ring-2 ring-[#f97316]"
                          : "border-white/30 hover:scale-105"
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>

                <input
                  type="color"
                  value={config.led.colorHex}
                  onChange={(e) =>
                    onUpdate(
                      (prev) => ({
                        ...prev,
                        led: { ...prev.led, colorHex: e.target.value },
                      }),
                      false
                    )
                  }
                  title="Color personalizado"
                  className="w-6 h-6 rounded-md bg-transparent border border-white/25 cursor-pointer p-0"
                />
              </div>
            </div>

            <div className="px-3.5 py-3 space-y-2.5">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[9.5px] font-semibold uppercase tracking-wider font-mono-tech text-slate-400">
                  Brillo
                </span>
                <div className="flex items-center gap-1">
                  {BRIGHTNESS_PRESETS.map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() =>
                        onUpdate(
                          (prev) => ({
                            ...prev,
                            led: { ...prev.led, brightness: pct },
                          }),
                          true
                        )
                      }
                      className={`font-mono-tech text-[9.5px] font-semibold px-1.5 py-0.5 rounded border transition-colors cursor-pointer ${
                        config.led.brightness === pct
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
                value={config.led.brightness}
                onChange={(e) =>
                  onUpdate(
                    (prev) => ({
                      ...prev,
                      led: {
                        ...prev.led,
                        brightness: Number(e.target.value),
                      },
                    }),
                    false
                  )
                }
                className="native-slider"
                style={{
                  background: `linear-gradient(to right, var(--accent-bright) 0%, var(--accent-bright) ${config.led.brightness}%, #2f3747 ${config.led.brightness}%, #2f3747 100%)`,
                }}
              />
            </div>
          </>
        )}
      </div>
    </aside>
  );
}