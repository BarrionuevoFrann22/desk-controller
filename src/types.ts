export type SelectedControl = "switch1" | "switch2" | "encoder" | "led";

export type OsdPosition =
  | "top-left"
  | "top-center"
  | "top-right"
  | "bottom-left"
  | "bottom-center"
  | "bottom-right";

export interface OsdConfig {
  enabled: boolean;
  position: OsdPosition;
  colorHex: string;
  showBackground: boolean;
  durationMs: number;
}

export type BackgroundPreset =
  | "studio-light"
  | "dot-matrix"
  | "pcb-traces"
  | "ambient-mesh";

export interface BackgroundConfig {
  preset: BackgroundPreset;
  animated: boolean;
  intensity: number;
}

export interface SwitchConfig {
  label: string;
  onAction: string;
  offAction: string;
  onDeviceId: string | null;
  offDeviceId: string | null;
}

export interface EncoderConfig {
  label: string;
  rotateAction: string;
  clickAction: string;
  step: number;
}

export interface LedConfig {
  mode: "status" | "solid" | "off" | string;
  colorHex: string;
  brightness: number;
}

export interface AppConfig {
  version: number;
  switch1: SwitchConfig;
  switch2: SwitchConfig;
  encoder: EncoderConfig;
  led: LedConfig;
  osd: OsdConfig;
  background: BackgroundConfig;
  outputAliases: Record<string, string>;
  cycleOutputs: string[];
  closeToTray: boolean;
  serialPort: string | null;
  simulatorEnabled: boolean;
}

export interface AudioState {
  masterVolume: number;
  masterMuted: boolean;
  micVolume: number;
  micMuted: boolean;
  defaultOutputId: string | null;
}

export interface AudioOutputDevice {
  id: string;
  name: string;
  isDefault: boolean;
}

export interface HardwareEvent {
  control: string;
  raw: string;
  value: number;
  actionLabel: string;
  volume: number | null;
  micMuted: boolean | null;
  masterMuted: boolean | null;
  defaultOutputId: string | null;
}

export interface EventLogEntry {
  id: number;
  time: string;
  raw: string;
  action: string;
}

export const BACKGROUND_PRESETS: {
  id: BackgroundPreset;
  label: string;
  tag: string;
  desc: string;
  swatch: string;
}[] = [
  {
    id: "studio-light",
    label: "Aluminio Técnico",
    tag: "Claro",
    desc: "Grilla milimetrada, marcas + y barrido de luz limpio.",
    swatch: "linear-gradient(135deg, #F3F5F8 0%, #E1E5EC 60%, #CFD6E0 100%)",
  },
  {
    id: "dot-matrix",
    label: "Matriz Dinámica",
    tag: "Oscuro",
    desc: "Puntos de precisión con onda suave y pulso al interactuar.",
    swatch: "linear-gradient(135deg, #10141C 0%, #171D29 65%, #2B2118 100%)",
  },
  {
    id: "pcb-traces",
    label: "Circuito ESP32",
    tag: "Oscuro",
    desc: "Trazas minimalistas a 45° con pulsos de señal discretos.",
    swatch: "linear-gradient(135deg, #0B0E14 0%, #151C28 65%, #2A1D14 100%)",
  },
  {
    id: "ambient-mesh",
    label: "Aurora Minimal",
    tag: "Oscuro",
    desc: "Halos suaves en grafito y acero con respiración lenta.",
    swatch: "linear-gradient(135deg, #0E1117 0%, #1B2433 60%, #261C15 100%)",
  },
];

export const SWITCH_ACTIONS = [
  { value: "mic_unmute", label: "Micrófono Windows: Activar", short: "MIC ON" },
  { value: "mic_mute", label: "Micrófono Windows: Silenciar", short: "MIC MUTE" },
  { value: "discord_unmute", label: "Discord: Activar micrófono", short: "DC MIC ON" },
  { value: "discord_mute", label: "Discord: Silenciar micrófono", short: "DC MUTE" },
  { value: "discord_deafen", label: "Discord: Ensordecer", short: "DC DEAFEN" },
  { value: "discord_undeafen", label: "Discord: Quitar ensordecer", short: "DC UNDEAF" },
  { value: "audio_output", label: "Cambiar salida de audio", short: "SALIDA" },
  { value: "none", label: "Sin acción", short: "—" },
] as const;

export const ENCODER_ROTATE_ACTIONS = [
  { value: "master_volume", label: "Volumen general", short: "VOL MASTER" },
  { value: "app_volume", label: "Volumen app activa", short: "VOL APP" },
  { value: "mic_gain", label: "Ganancia de micrófono", short: "GANANCIA" },
  { value: "none", label: "Sin acción", short: "—" },
] as const;

export const ENCODER_CLICK_ACTIONS = [
  { value: "media_play_pause", label: "Reproducir / Pausar", short: "PLAY/PAUSE" },
  { value: "master_mute_toggle", label: "Silenciar volumen general", short: "MUTE" },
  { value: "audio_output_cycle", label: "Siguiente salida de audio", short: "SIG. SALIDA" },
  { value: "discord_mute_toggle", label: "Discord: Alternar micrófono", short: "DC MIC" },
  { value: "discord_deafen_toggle", label: "Discord: Alternar ensordecer", short: "DC DEAFEN" },
  { value: "media_next", label: "Siguiente pista", short: "SIGUIENTE" },
  { value: "none", label: "Sin acción", short: "—" },
] as const;

export const LED_PRESETS = [
  "#e5a00d",
  "#ededef",
  "#22c55e",
  "#38bdf8",
  "#ef4444",
  "#a78bfa",
];

export const OSD_COLOR_PRESETS = [
  "#f97316",
  "#ededef",
  "#22c55e",
  "#38bdf8",
  "#ef4444",
  "#a78bfa",
];

export const OSD_POSITIONS: { id: OsdPosition; label: string }[] = [
  { id: "top-left", label: "Arriba izq." },
  { id: "top-center", label: "Arriba centro" },
  { id: "top-right", label: "Arriba der." },
  { id: "bottom-left", label: "Abajo izq." },
  { id: "bottom-center", label: "Abajo centro" },
  { id: "bottom-right", label: "Abajo der." },
];

export const ENCODER_STEPS = [2, 5, 10] as const;

const ALL_ACTIONS = [
  ...SWITCH_ACTIONS,
  ...ENCODER_ROTATE_ACTIONS,
  ...ENCODER_CLICK_ACTIONS,
];

export function getActionLabel(actionId: string): string {
  return ALL_ACTIONS.find((item) => item.value === actionId)?.label ?? actionId;
}

export function getActionShort(actionId: string): string {
  return ALL_ACTIONS.find((item) => item.value === actionId)?.short ?? actionId;
}

export function getAutoShortDeviceName(name: string): string {
  const trimmed = name.trim();
  const open = trimmed.indexOf("(");
  const close = trimmed.lastIndexOf(")");
  if (open !== -1 && close > open + 1) {
    const prefix = trimmed.slice(0, open).trim();
    const inside = trimmed.slice(open + 1, close).trim();
    const generic = new Set([
      "altavoces",
      "speakers",
      "auriculares",
      "headphones",
      "headset",
      "headset earphone",
    ]);
    const candidate =
      generic.has(prefix.toLowerCase()) && inside
        ? inside
        : prefix || trimmed;
    return candidate.slice(0, 14).toUpperCase();
  }
  return trimmed.slice(0, 14).toUpperCase();
}

export function getDeviceDisplayShort(
  deviceId: string | null | undefined,
  devices: AudioOutputDevice[],
  aliases: Record<string, string>
): string {
  if (!deviceId) return "SIN ASIGNAR";
  const alias = aliases[deviceId]?.trim();
  if (alias) return alias.toUpperCase();
  const found = devices.find((d) => d.id === deviceId);
  if (found) return getAutoShortDeviceName(found.name);
  return "DESCONECTADO";
}