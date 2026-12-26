import { Minus, Plus } from "lucide-react";
import {
  AppConfig,
  EventLogEntry,
  getActionShort,
  SelectedControl,
} from "../types";

interface DeviceCanvasProps {
  config: AppConfig;
  selected: SelectedControl;
  onSelect: (control: SelectedControl) => void;
  sw1On: boolean;
  sw2On: boolean;
  volume: number;
  playing: boolean;
  lastEvent: EventLogEntry | null;
  onSimulate: (control: string, raw: string, value: number) => void;
}

const DIAL_TICKS = Array.from({ length: 11 }, (_, i) => 135 + i * 27);
const KNURL_TICKS = Array.from({ length: 24 }, (_, i) => i * 15);
const METER_BARS = Array.from({ length: 12 }, (_, i) => (i + 1) * (100 / 12));

function ToggleSwitchGraphic({ id, isOn }: { id: string; isOn: boolean }) {
  return (
    <svg
      viewBox="0 0 84 112"
      className="w-[96px] h-[128px] overflow-visible drop-shadow-[0_10px_16px_rgba(0,0,0,0.52)]"
    >
      <defs>
        <linearGradient id={`washer-${id}`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#f8fafc" />
          <stop offset="50%" stopColor="#cbd5e1" />
          <stop offset="100%" stopColor="#828d9e" />
        </linearGradient>
        <linearGradient id={`nut-${id}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="55%" stopColor="#cbd5e1" />
          <stop offset="100%" stopColor="#7a8599" />
        </linearGradient>
        <linearGradient id={`lever-${id}`} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#94a3b8" />
          <stop offset="32%" stopColor="#ffffff" />
          <stop offset="68%" stopColor="#dbe2ec" />
          <stop offset="100%" stopColor="#64748b" />
        </linearGradient>
        <radialGradient id={`tip-${id}`} cx="38%" cy="32%" r="65%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="55%" stopColor="#e2e8f0" />
          <stop offset="100%" stopColor="#7b8799" />
        </radialGradient>
      </defs>

      <text
        x="42"
        y="9"
        textAnchor="middle"
        fill={isOn ? "#4ade80" : "#64748b"}
        fontSize="8.5"
        fontWeight="700"
        fontFamily="Cascadia Mono, Consolas, monospace"
      >
        ON
      </text>
      <text
        x="42"
        y="110"
        textAnchor="middle"
        fill={!isOn ? "#f87171" : "#64748b"}
        fontSize="8.5"
        fontWeight="700"
        fontFamily="Cascadia Mono, Consolas, monospace"
      >
        OFF
      </text>

      <circle
        cx="42"
        cy="56"
        r="24"
        fill={`url(#washer-${id})`}
        stroke="rgba(0,0,0,0.55)"
        strokeWidth="1.2"
      />

      <polygon
        points="42,36 59.3,46 59.3,66 42,76 24.7,66 24.7,46"
        fill={`url(#nut-${id})`}
        stroke="rgba(15,23,42,0.55)"
        strokeWidth="1.1"
        strokeLinejoin="round"
      />

      <circle
        cx="42"
        cy="56"
        r="12"
        fill="#1e222c"
        stroke="rgba(255,255,255,0.45)"
        strokeWidth="1"
      />
      <circle cx="42" cy="56" r="8.5" fill="#0b0d12" />

      {isOn ? (
        <ellipse cx="44" cy="36" rx="8" ry="18" fill="rgba(0,0,0,0.35)" />
      ) : (
        <ellipse cx="44" cy="78" rx="8" ry="18" fill="rgba(0,0,0,0.42)" />
      )}

      {isOn ? (
        <g>
          <path
            d="M36.5,56 L34,25 C34,19.5 50,19.5 50,25 L47.5,56 Z"
            fill={`url(#lever-${id})`}
            stroke="rgba(15,23,42,0.55)"
            strokeWidth="0.9"
          />
          <circle
            cx="42"
            cy="24"
            r="7.8"
            fill={`url(#tip-${id})`}
            stroke="rgba(15,23,42,0.45)"
            strokeWidth="0.9"
          />
        </g>
      ) : (
        <g>
          <path
            d="M36.5,56 L34,87 C34,92.5 50,92.5 50,87 L47.5,56 Z"
            fill={`url(#lever-${id})`}
            stroke="rgba(15,23,42,0.55)"
            strokeWidth="0.9"
          />
          <circle
            cx="42"
            cy="88"
            r="7.8"
            fill={`url(#tip-${id})`}
            stroke="rgba(15,23,42,0.45)"
            strokeWidth="0.9"
          />
        </g>
      )}
    </svg>
  );
}

export function DeviceCanvas({
  config,
  selected,
  onSelect,
  sw1On,
  sw2On,
  volume,
  playing,
  lastEvent,
  onSimulate,
}: DeviceCanvasProps) {
  const ledOff = config.led.mode === "off" || config.led.brightness === 0;
  const activeLedColor =
    config.led.mode === "status"
      ? sw1On
        ? config.led.colorHex
        : "#ef4444"
      : config.led.colorHex;
  const ledIntensity = ledOff ? 0 : Math.max(0.32, config.led.brightness / 100);

  // Tope físico exacto de 0% (-135°) a 100% (+135°)
  const knobAngle = -135 + (volume / 100) * 270;

  const radius = 45;
  const circumference = 2 * Math.PI * radius;
  const arcLength = circumference * 0.75;
  const activeArc = arcLength * (volume / 100);

  return (
    <div className="flex-1 min-w-0 flex flex-col items-center justify-center px-4 py-3 gap-3.5 relative">
      {/* CARCASA FÍSICA PROTAGONISTA MÁS GRANDE EN GRAFITO ANODIZADO */}
      <div className="relative w-full max-w-[760px] rounded-2xl chassis-dark p-6 text-slate-100">
        {[
          "top-3 left-3",
          "top-3 right-3",
          "bottom-3 left-3",
          "bottom-3 right-3",
        ].map((pos) => (
          <span
            key={pos}
            className={`pointer-events-none absolute ${pos} w-2.5 h-2.5 rounded-full bg-[#3a4152] border border-black/60 shadow-[inset_0_1px_1.5px_rgba(0,0,0,0.7),0_1px_0_rgba(255,255,255,0.15)]`}
          />
        ))}

        {/* Serigrafía superior + LED RGB incrustado */}
        <div className="flex items-center justify-between px-1 pb-4 mb-5 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <span className="font-mono-tech text-xs font-bold tracking-[0.22em] text-white uppercase">
              DESK-01
            </span>
            <span className="text-white/25">/</span>
            <span className="font-mono-tech text-[10.5px] font-medium text-slate-400">
              ESP32 SERIAL CONTROLLER
            </span>
          </div>

          <button
            type="button"
            onClick={() => onSelect("led")}
            className={`flex items-center gap-2.5 px-3 py-1 rounded-lg border transition-all cursor-pointer ${
              selected === "led"
                ? "bg-white/12 border-[var(--accent-bright)] shadow-[0_0_0_2px_rgba(249,115,22,0.25)]"
                : "bg-black/35 border-white/15 hover:bg-white/10 hover:border-white/25"
            }`}
          >
            <span className="font-mono-tech text-[10px] font-semibold text-slate-300">
              4 · LED
            </span>
            <span className="relative w-5 h-5 rounded-full machined-well-dark flex items-center justify-center">
              {!ledOff && (
                <span
                  className="absolute inset-0 rounded-full blur-[5px]"
                  style={{
                    backgroundColor: activeLedColor,
                    opacity: ledIntensity * 0.9,
                  }}
                />
              )}
              <span
                className="relative w-2.5 h-2.5 rounded-full border border-white/35 transition-colors"
                style={{
                  backgroundColor: ledOff ? "#333947" : activeLedColor,
                  opacity: ledOff ? 0.65 : Math.max(0.6, ledIntensity),
                }}
              />
            </span>
          </button>
        </div>

        {/* 3 MÓDULOS: SW-01 (Izq) · ENC-01 (Centro) · SW-02 (Der) */}
        <div className="grid grid-cols-3 gap-4">
          {/* 1. PALANCA IZQUIERDA (SW-01) */}
          <div
            onClick={() => onSelect("switch1")}
            className={`rounded-xl px-4 py-5 flex flex-col items-center justify-between gap-3 transition-all cursor-pointer ${
              selected === "switch1"
                ? "module-plate-dark-selected"
                : "module-plate-dark"
            }`}
          >
            <div className="w-full flex items-center justify-between">
              <span className="font-mono-tech text-[10.5px] font-semibold text-slate-400">
                1 · SW-01
              </span>
              <span
                className={`font-mono-tech text-[9.5px] font-semibold px-1.5 py-0.5 rounded border ${
                  sw1On
                    ? "bg-emerald-500/15 border-emerald-400/40 text-emerald-300"
                    : "bg-red-500/15 border-red-400/40 text-red-300"
                }`}
              >
                {sw1On ? "ON" : "OFF"}
              </span>
            </div>

            <button
              type="button"
              disabled={!config.simulatorEnabled}
              title={
                config.simulatorEnabled
                  ? "Clic para accionar la palanca izquierda"
                  : "Activá el Simulador para probar"
              }
              onClick={(e) => {
                e.stopPropagation();
                onSelect("switch1");
                onSimulate(
                  "switch1",
                  sw1On ? "SW1:0" : "SW1:1",
                  sw1On ? 0 : 1
                );
              }}
              className="my-2 flex items-center justify-center rounded-xl p-1 transition-transform active:scale-95 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
            >
              <ToggleSwitchGraphic id="sw1" isOn={sw1On} />
            </button>

            <div className="w-full text-center space-y-0.5">
              <p className="text-sm font-semibold text-white truncate">
                {config.switch1.label}
              </p>
              <p className="font-mono-tech text-[10.5px] text-slate-400 truncate">
                {getActionShort(
                  sw1On ? config.switch1.onAction : config.switch1.offAction
                )}
              </p>
            </div>
          </div>

          {/* 2. PERILLA CENTRAL (ENC-01) */}
          <div
            onClick={() => onSelect("encoder")}
            onWheel={(e) => {
              if (!config.simulatorEnabled) return;
              const dir = e.deltaY < 0 ? 1 : -1;
              if ((dir < 0 && volume <= 0) || (dir > 0 && volume >= 100)) {
                return;
              }
              onSimulate(
                "encoder_rotate",
                dir > 0 ? "ENC:+1" : "ENC:-1",
                dir
              );
            }}
            className={`rounded-xl px-4 py-5 flex flex-col items-center justify-between gap-3 transition-all cursor-pointer ${
              selected === "encoder"
                ? "module-plate-dark-selected"
                : "module-plate-dark"
            }`}
          >
            <div className="w-full flex items-center justify-between">
              <span className="font-mono-tech text-[10.5px] font-semibold text-slate-400">
                2 · ENC-01
              </span>
              <span className="font-mono-tech text-[9.5px] font-semibold px-1.5 py-0.5 rounded bg-white/10 border border-white/15 text-slate-200">
                {playing ? "PLAY" : "PAUSA"}
              </span>
            </div>

            <div className="flex flex-col items-center gap-3 my-0.5">
              <div className="relative w-[146px] h-[146px] rounded-full dial-bezel-dark flex items-center justify-center">
                <svg
                  viewBox="0 0 120 120"
                  className="absolute inset-0 w-full h-full pointer-events-none"
                >
                  {DIAL_TICKS.map((deg, idx) => (
                    <line
                      key={deg}
                      x1="110"
                      y1="60"
                      x2="115"
                      y2="60"
                      stroke={
                        idx === 0 || idx === DIAL_TICKS.length - 1
                          ? "rgba(255,255,255,0.75)"
                          : "rgba(255,255,255,0.35)"
                      }
                      strokeWidth={
                        idx === 0 || idx === DIAL_TICKS.length - 1
                          ? "1.6"
                          : "1.1"
                      }
                      strokeLinecap="round"
                      transform={`rotate(${deg} 60 60)`}
                    />
                  ))}

                  <circle
                    cx="60"
                    cy="60"
                    r={radius}
                    fill="none"
                    stroke="rgba(255,255,255,0.14)"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    strokeDasharray={`${arcLength} ${circumference}`}
                    transform="rotate(135 60 60)"
                  />

                  <circle
                    cx="60"
                    cy="60"
                    r={radius}
                    fill="none"
                    stroke="var(--accent-bright)"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    strokeDasharray={`${activeArc} ${circumference}`}
                    transform="rotate(135 60 60)"
                    style={{
                      transition: "stroke-dasharray 120ms ease",
                      filter: "drop-shadow(0 0 5px rgba(249,115,22,0.55))",
                    }}
                  />
                </svg>

                <div className="relative w-[100px] h-[100px] rounded-full machined-well-dark flex items-center justify-center">
                  <button
                    type="button"
                    disabled={!config.simulatorEnabled}
                    title="Rueda del mouse para girar (0–100%) · Clic al centro para presionar"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelect("encoder");
                      onSimulate("encoder_click", "ENC:CLICK", 1);
                    }}
                    className="relative w-[86px] h-[86px] rounded-full knob-anodized flex flex-col items-center justify-center transition-transform active:scale-95 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <svg
                      viewBox="0 0 68 68"
                      className="absolute inset-0 w-full h-full pointer-events-none transition-transform duration-100"
                      style={{ transform: `rotate(${knobAngle}deg)` }}
                    >
                      {KNURL_TICKS.map((deg) => (
                        <line
                          key={deg}
                          x1="34"
                          y1="2"
                          x2="34"
                          y2="5.5"
                          stroke="rgba(255,255,255,0.32)"
                          strokeWidth="1"
                          transform={`rotate(${deg} 34 34)`}
                        />
                      ))}
                      <rect
                        x="32.5"
                        y="6"
                        width="3"
                        height="9"
                        rx="1.5"
                        fill="#fb923c"
                      />
                    </svg>

                    <span className="relative font-mono-tech text-sm font-semibold text-white leading-none mt-1">
                      {volume}%
                    </span>
                    <span className="relative font-mono-tech text-[7.5px] tracking-widest text-white/60 mt-0.5">
                      CLICK
                    </span>
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!config.simulatorEnabled || volume <= 0}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelect("encoder");
                    onSimulate("encoder_rotate", "ENC:-1", -1);
                  }}
                  className="w-8 h-6 rounded dark-mini-btn border border-white/15 flex items-center justify-center text-slate-200 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                >
                  <Minus className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  disabled={!config.simulatorEnabled || volume >= 100}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelect("encoder");
                    onSimulate("encoder_rotate", "ENC:+1", 1);
                  }}
                  className="w-8 h-6 rounded dark-mini-btn border border-white/15 flex items-center justify-center text-slate-200 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </div>
            </div>

            <div className="w-full text-center space-y-0.5">
              <p className="text-sm font-semibold text-white truncate">
                {config.encoder.label}
              </p>
              <p className="font-mono-tech text-[10.5px] text-slate-400 truncate">
                {getActionShort(config.encoder.rotateAction)} ·{" "}
                <span className="text-[#fb923c] font-medium">
                  {getActionShort(config.encoder.clickAction)}
                </span>
              </p>
            </div>
          </div>

          {/* 3. PALANCA DERECHA (SW-02) */}
          <div
            onClick={() => onSelect("switch2")}
            className={`rounded-xl px-4 py-5 flex flex-col items-center justify-between gap-3 transition-all cursor-pointer ${
              selected === "switch2"
                ? "module-plate-dark-selected"
                : "module-plate-dark"
            }`}
          >
            <div className="w-full flex items-center justify-between">
              <span className="font-mono-tech text-[10.5px] font-semibold text-slate-400">
                3 · SW-02
              </span>
              <span
                className={`font-mono-tech text-[9.5px] font-semibold px-1.5 py-0.5 rounded border ${
                  sw2On
                    ? "bg-sky-500/15 border-sky-400/40 text-sky-300"
                    : "bg-white/10 border-white/15 text-slate-400"
                }`}
              >
                {sw2On ? "ON" : "OFF"}
              </span>
            </div>

            <button
              type="button"
              disabled={!config.simulatorEnabled}
              title={
                config.simulatorEnabled
                  ? "Clic para accionar la palanca derecha"
                  : "Activá el Simulador para probar"
              }
              onClick={(e) => {
                e.stopPropagation();
                onSelect("switch2");
                onSimulate(
                  "switch2",
                  sw2On ? "SW2:0" : "SW2:1",
                  sw2On ? 0 : 1
                );
              }}
              className="my-2 flex items-center justify-center rounded-xl p-1 transition-transform active:scale-95 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
            >
              <ToggleSwitchGraphic id="sw2" isOn={sw2On} />
            </button>

            <div className="w-full text-center space-y-0.5">
              <p className="text-sm font-semibold text-white truncate">
                {config.switch2.label}
              </p>
              <p className="font-mono-tech text-[10.5px] text-slate-400 truncate">
                {getActionShort(
                  sw2On ? config.switch2.onAction : config.switch2.offAction
                )}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* CÁPSULA COMPACTA DE TELEMETRÍA FLOTANTE */}
      <div className="w-full max-w-[760px] h-11 rounded-xl inspector-dark text-slate-100 grid grid-cols-12 items-center overflow-hidden">
        <div className="col-span-4 h-full px-3.5 border-r border-white/10 flex items-center gap-2 min-w-0">
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              config.simulatorEnabled
                ? "bg-[#f97316] shadow-[0_0_6px_#f97316]"
                : "bg-slate-500"
            }`}
          />
          <span className="text-[11px] font-semibold text-slate-100 truncate">
            {config.simulatorEnabled ? "Bus Simulado" : "En espera"}
          </span>
          <span className="font-mono-tech text-[10px] text-slate-400 ml-auto shrink-0">
            115200
          </span>
        </div>

        <div className="col-span-4 h-full px-3.5 border-r border-white/10 flex items-center gap-2.5">
          <div className="flex-1 grid grid-cols-12 gap-0.5 h-2">
            {METER_BARS.map((threshold, idx) => {
              const active = volume > 0 && volume >= threshold - 4;
              return (
                <span
                  key={idx}
                  className="h-full rounded-[2px] transition-colors duration-150"
                  style={{
                    backgroundColor: active ? "var(--accent-bright)" : "#2f3747",
                  }}
                />
              );
            })}
          </div>
          <span className="font-mono-tech text-[10px] font-bold text-white shrink-0 w-8 text-right">
            {volume}%
          </span>
        </div>

        <div className="col-span-4 h-full px-3.5 flex items-center gap-2 min-w-0">
          {lastEvent ? (
            <>
              <span className="font-mono-tech text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#f97316]/15 border border-[#f97316]/45 text-[#fb923c] shrink-0">
                {lastEvent.raw}
              </span>
              <span className="text-[11px] font-medium text-slate-200 truncate">
                {lastEvent.action}
              </span>
            </>
          ) : (
            <span className="font-mono-tech text-[10px] text-slate-400 truncate">
              Última trama: sin actividad
            </span>
          )}
        </div>
      </div>
    </div>
  );
}