export type SelectedControl = "switch1" | "switch2" | "encoder" | "led";

export interface SwitchConfig {
  label: string;
  onAction: string;
  offAction: string;
}

export interface EncoderConfig {
  label: string;
  rotateAction: string;
  clickAction: string;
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
  serialPort: string | null;
  simulatorEnabled: boolean;
}

export interface HardwareEvent {
  control: string;
  raw: string;
  value: number;
}

export interface EventLogEntry {
  id: number;
  time: string;
  raw: string;
  action: string;
}

export const SWITCH_ACTIONS = [
  { value: "mic_unmute", label: "Activar micrófono", short: "MIC ON" },
  { value: "mic_mute", label: "Silenciar micrófono", short: "MIC MUTE" },
  { value: "audio_headphones", label: "Salida: Auriculares", short: "AURIS" },
  { value: "audio_speakers", label: "Salida: Parlantes", short: "PARLANTES" },
  { value: "discord_deafen", label: "Discord: Ensordecer", short: "DEAFEN" },
  { value: "discord_undeafen", label: "Discord: Quitar ensordecer", short: "UNDEAFEN" },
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