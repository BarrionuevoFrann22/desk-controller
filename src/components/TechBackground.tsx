import { useEffect, useRef } from "react";
import { BackgroundConfig, BackgroundPreset } from "../types";

interface TechBackgroundProps {
  config: BackgroundConfig;
  volume: number;
  pulseKey: number;
}

type Pt = [number, number];

const PCB_PATHS: { pts: Pt[]; speed: number; offset: number; accent: boolean }[] = [
  { pts: [[0.38, 0.45], [0.22, 0.45], [0.16, 0.34], [0.06, 0.34], [0.0, 0.25]], speed: 0.16, offset: 0.0, accent: true },
  { pts: [[0.36, 0.36], [0.25, 0.36], [0.19, 0.24], [0.19, 0.08], [0.14, 0.0]], speed: 0.12, offset: 0.35, accent: false },
  { pts: [[0.42, 0.30], [0.42, 0.14], [0.48, 0.06], [0.64, 0.06], [0.70, 0.0]], speed: 0.14, offset: 0.62, accent: false },
  { pts: [[0.38, 0.56], [0.21, 0.56], [0.14, 0.68], [0.04, 0.68], [0.0, 0.74]], speed: 0.15, offset: 0.18, accent: false },
  { pts: [[0.34, 0.65], [0.24, 0.65], [0.18, 0.77], [0.18, 0.92], [0.13, 1.0]], speed: 0.13, offset: 0.77, accent: true },
  { pts: [[0.46, 0.70], [0.46, 0.86], [0.53, 0.94], [0.72, 0.94], [0.78, 1.0]], speed: 0.11, offset: 0.48, accent: false },
  { pts: [[0.58, 0.32], [0.68, 0.32], [0.75, 0.20], [0.92, 0.20], [1.0, 0.12]], speed: 0.17, offset: 0.25, accent: true },
  { pts: [[0.60, 0.66], [0.72, 0.66], [0.79, 0.78], [0.94, 0.78], [1.0, 0.86]], speed: 0.14, offset: 0.85, accent: false },
  { pts: [[0.04, 0.14], [0.11, 0.14], [0.15, 0.20], [0.28, 0.20], [0.33, 0.28]], speed: 0.10, offset: 0.52, accent: false },
  { pts: [[0.03, 0.88], [0.12, 0.88], [0.16, 0.82], [0.30, 0.82], [0.35, 0.74]], speed: 0.12, offset: 0.12, accent: false },
];

function samplePath(pts: Pt[], w: number, h: number, progress: number): Pt {
  const scaled = pts.map(([x, y]): Pt => [x * w, y * h]);
  let total = 0;
  const segLens: number[] = [];
  for (let i = 0; i < scaled.length - 1; i++) {
    const dx = scaled[i + 1][0] - scaled[i][0];
    const dy = scaled[i + 1][1] - scaled[i][1];
    const len = Math.hypot(dx, dy);
    segLens.push(len);
    total += len;
  }
  let target = progress * total;
  for (let i = 0; i < segLens.length; i++) {
    if (target <= segLens[i] || i === segLens.length - 1) {
      const k = segLens[i] > 0 ? target / segLens[i] : 0;
      return [
        scaled[i][0] + (scaled[i + 1][0] - scaled[i][0]) * k,
        scaled[i][1] + (scaled[i + 1][1] - scaled[i][1]) * k,
      ];
    }
    target -= segLens[i];
  }
  return scaled[0];
}

function drawCross(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number
) {
  ctx.beginPath();
  ctx.moveTo(x - size, y);
  ctx.lineTo(x + size, y);
  ctx.moveTo(x, y - size);
  ctx.lineTo(x, y + size);
  ctx.stroke();
}

/** Pre-dibuja las capas estáticas (grillas, pistas, nodos) una sola vez por tamaño/tema */
function buildStaticLayer(
  preset: BackgroundPreset,
  w: number,
  h: number,
  dpr: number,
  intensity: number
): HTMLCanvasElement {
  const off = document.createElement("canvas");
  off.width = Math.max(1, Math.floor(w * dpr));
  off.height = Math.max(1, Math.floor(h * dpr));
  const ctx = off.getContext("2d", { alpha: false });
  if (!ctx) return off;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  if (preset === "studio-light") {
    const baseGrad = ctx.createRadialGradient(
      w * 0.38,
      h * 0.45,
      20,
      w * 0.48,
      h * 0.5,
      Math.max(w, h) * 0.8
    );
    baseGrad.addColorStop(0, "#F1F3F7");
    baseGrad.addColorStop(0.55, "#E6E9EF");
    baseGrad.addColorStop(1, "#D8DEE8");
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, w, h);

    if (intensity > 0.02) {
      const gridStep = 24;
      const majorStep = 120;

      ctx.strokeStyle = `rgba(30, 41, 59, ${(0.055 * intensity).toFixed(3)})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 0.5; x < w; x += gridStep) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
      }
      for (let y = 0.5; y < h; y += gridStep) {
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
      }
      ctx.stroke();

      ctx.strokeStyle = `rgba(15, 23, 42, ${(0.095 * intensity).toFixed(3)})`;
      ctx.beginPath();
      for (let x = 0.5; x < w; x += majorStep) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
      }
      for (let y = 0.5; y < h; y += majorStep) {
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
      }
      ctx.stroke();

      ctx.strokeStyle = `rgba(15, 23, 42, ${(0.24 * intensity).toFixed(3)})`;
      for (let x = majorStep + 0.5; x < w - 20; x += majorStep) {
        for (let y = majorStep + 0.5; y < h - 20; y += majorStep) {
          drawCross(ctx, x, y, 4);
        }
      }

      ctx.strokeStyle = `rgba(51, 65, 85, ${(0.22 * intensity).toFixed(3)})`;
      ctx.beginPath();
      for (let x = 24.5; x < w * 0.72; x += 12) {
        const len = Math.round(x - 0.5) % 60 === 0 ? 7 : 3.5;
        ctx.moveTo(x, 42);
        ctx.lineTo(x, 42 + len);
      }
      for (let y = 60.5; y < h - 46; y += 12) {
        const len = Math.round(y - 0.5) % 60 === 0 ? 7 : 3.5;
        ctx.moveTo(10, y);
        ctx.lineTo(10 + len, y);
      }
      ctx.stroke();
    }
    return off;
  }

  if (preset === "pcb-traces") {
    ctx.fillStyle = "#0B0E14";
    ctx.fillRect(0, 0, w, h);

    if (intensity > 0.01) {
      ctx.fillStyle = `rgba(148, 163, 184, ${(0.07 * intensity).toFixed(3)})`;
      for (let y = 24; y < h; y += 32) {
        for (let x = 24; x < w; x += 32) {
          ctx.fillRect(x, y, 1, 1);
        }
      }

      for (const trace of PCB_PATHS) {
        ctx.beginPath();
        trace.pts.forEach(([nx, ny], idx) => {
          if (idx === 0) ctx.moveTo(nx * w, ny * h);
          else ctx.lineTo(nx * w, ny * h);
        });
        ctx.strokeStyle = trace.accent
          ? `rgba(249, 115, 22, ${(0.14 * intensity).toFixed(3)})`
          : `rgba(100, 116, 139, ${(0.18 * intensity).toFixed(3)})`;
        ctx.lineWidth = 1.25;
        ctx.lineJoin = "round";
        ctx.stroke();

        for (let i = 1; i < trace.pts.length - 1; i++) {
          const px = trace.pts[i][0] * w;
          const py = trace.pts[i][1] * h;
          ctx.fillStyle = "#0B0E14";
          ctx.beginPath();
          ctx.arc(px, py, 2.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = trace.accent
            ? `rgba(249, 115, 22, ${(0.34 * intensity).toFixed(3)})`
            : `rgba(148, 163, 184, ${(0.28 * intensity).toFixed(3)})`;
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }
    }
    return off;
  }

  if (preset === "dot-matrix") {
    ctx.fillStyle = "#0D1015";
    ctx.fillRect(0, 0, w, h);
    return off;
  }

  // ambient-mesh base
  ctx.fillStyle = "#0D1016";
  ctx.fillRect(0, 0, w, h);
  return off;
}

function renderStudioLightDynamic(
  ctx: CanvasRenderingContext2D,
  staticLayer: HTMLCanvasElement,
  w: number,
  h: number,
  t: number,
  intensity: number,
  pulse: number,
  animated: boolean
) {
  ctx.drawImage(staticLayer, 0, 0, w, h);
  if (intensity <= 0.02) return;

  if (animated) {
    const sweepX = ((t * 0.055) % 1.45 - 0.22) * w;
    const sheen = ctx.createLinearGradient(sweepX - 180, 0, sweepX + 180, h * 0.35);
    sheen.addColorStop(0, "rgba(255, 255, 255, 0)");
    sheen.addColorStop(0.5, `rgba(255, 255, 255, ${(0.32 * intensity).toFixed(3)})`);
    sheen.addColorStop(1, "rgba(255, 255, 255, 0)");
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, w, h);

    const markerX = 24 + ((t * 28) % Math.max(120, w * 0.64));
    ctx.fillStyle = `rgba(249, 115, 22, ${(0.7 * intensity).toFixed(3)})`;
    ctx.fillRect(markerX, 42, 10, 2);
  }

  if (pulse > 0.01) {
    const cx = w * 0.38;
    const cy = h * 0.5;
    const radius = 140 + (1 - pulse) * Math.max(w, h) * 0.42;
    ctx.strokeStyle = `rgba(249, 115, 22, ${(pulse * 0.38 * intensity).toFixed(3)})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function renderPcbTracesDynamic(
  ctx: CanvasRenderingContext2D,
  staticLayer: HTMLCanvasElement,
  w: number,
  h: number,
  t: number,
  intensity: number,
  pulse: number,
  animated: boolean
) {
  ctx.drawImage(staticLayer, 0, 0, w, h);
  if (intensity <= 0.01) return;

  // Destello sutil sobre las pistas acento al accionar un control
  if (pulse > 0.01) {
    ctx.strokeStyle = `rgba(249, 115, 22, ${(pulse * 0.24 * intensity).toFixed(3)})`;
    ctx.lineWidth = 1.5;
    ctx.lineJoin = "round";
    for (const trace of PCB_PATHS) {
      if (!trace.accent) continue;
      ctx.beginPath();
      trace.pts.forEach(([nx, ny], idx) => {
        if (idx === 0) ctx.moveTo(nx * w, ny * h);
        else ctx.lineTo(nx * w, ny * h);
      });
      ctx.stroke();
    }
  }

  if (!animated) return;

  for (const trace of PCB_PATHS) {
    const p = (t * trace.speed + trace.offset) % 1;
    const [hx, hy] = samplePath(trace.pts, w, h, p);
    const glowR = trace.accent ? 11 + pulse * 6 : 8;
    const grad = ctx.createRadialGradient(hx, hy, 0, hx, hy, glowR);
    if (trace.accent) {
      grad.addColorStop(0, `rgba(255, 195, 130, ${(0.95 * intensity).toFixed(3)})`);
      grad.addColorStop(0.45, `rgba(249, 115, 22, ${(0.45 * intensity).toFixed(3)})`);
      grad.addColorStop(1, "rgba(249, 115, 22, 0)");
    } else {
      grad.addColorStop(0, `rgba(226, 232, 240, ${(0.8 * intensity).toFixed(3)})`);
      grad.addColorStop(0.45, `rgba(56, 189, 248, ${(0.28 * intensity).toFixed(3)})`);
      grad.addColorStop(1, "rgba(56, 189, 248, 0)");
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(hx, hy, glowR, 0, Math.PI * 2);
    ctx.fill();
  }
}

function renderDotMatrixDynamic(
  ctx: CanvasRenderingContext2D,
  staticLayer: HTMLCanvasElement,
  w: number,
  h: number,
  t: number,
  intensity: number,
  volume: number,
  pulse: number,
  animated: boolean
) {
  ctx.drawImage(staticLayer, 0, 0, w, h);
  if (intensity <= 0.01) return;

  const cx = w * 0.38;
  const cy = h * 0.5;

  const halo = ctx.createRadialGradient(cx, cy, 20, cx, cy, Math.max(w, h) * 0.55);
  halo.addColorStop(0, `rgba(56, 189, 248, ${(0.045 * intensity).toFixed(3)})`);
  halo.addColorStop(0.55, `rgba(249, 115, 22, ${(0.025 * intensity * (0.4 + volume * 0.6)).toFixed(3)})`);
  halo.addColorStop(1, "rgba(13, 16, 21, 0)");
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, w, h);

  const spacing = 24;
  const pulseRadius = (1 - pulse) * Math.max(w, h) * 0.55;

  for (let y = 16; y < h; y += spacing) {
    for (let x = 16; x < w; x += spacing) {
      const dist = Math.hypot(x - cx, y - cy);
      const wave = animated
        ? 0.5 + 0.5 * Math.sin(x * 0.012 - t * 1.15 + Math.cos(y * 0.014 + t * 0.7) * 1.3)
        : 0.45;

      let ringBoost = 0;
      if (pulse > 0.01) {
        const dRing = Math.abs(dist - pulseRadius);
        if (dRing < 75) {
          ringBoost = (1 - dRing / 75) * pulse;
        }
      }

      const alpha = (0.09 + wave * 0.19 + ringBoost * 0.55) * intensity;
      const radius = 1.0 + wave * 0.65 + ringBoost * 1.25;

      if (ringBoost > 0.12) {
        ctx.fillStyle = `rgba(249, 115, 22, ${Math.min(0.85, alpha).toFixed(3)})`;
      } else {
        ctx.fillStyle = `rgba(148, 163, 184, ${Math.min(0.5, alpha).toFixed(3)})`;
      }

      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function renderAmbientMeshDynamic(
  ctx: CanvasRenderingContext2D,
  staticLayer: HTMLCanvasElement,
  w: number,
  h: number,
  t: number,
  intensity: number,
  volume: number,
  pulse: number,
  animated: boolean
) {
  ctx.drawImage(staticLayer, 0, 0, w, h);
  if (intensity <= 0.01) return;

  const phase = animated ? t * 0.28 : 0.6;
  const orbs = [
    {
      x: w * (0.22 + Math.sin(phase) * 0.08),
      y: h * (0.28 + Math.cos(phase * 0.8) * 0.09),
      r: Math.max(w, h) * 0.45,
      color: `rgba(56, 189, 248, ${((0.11 + pulse * 0.05) * intensity).toFixed(3)})`,
    },
    {
      x: w * (0.52 + Math.cos(phase * 0.9) * 0.08),
      y: h * (0.68 + Math.sin(phase * 0.7) * 0.08),
      r: Math.max(w, h) * 0.46,
      color: `rgba(249, 115, 22, ${((0.08 + volume * 0.06 + pulse * 0.07) * intensity).toFixed(3)})`,
    },
    {
      x: w * (0.78 + Math.sin(phase * 0.6) * 0.06),
      y: h * (0.24 + Math.cos(phase * 1.1) * 0.07),
      r: Math.max(w, h) * 0.38,
      color: `rgba(99, 102, 241, ${(0.085 * intensity).toFixed(3)})`,
    },
  ];

  for (const orb of orbs) {
    const grad = ctx.createRadialGradient(orb.x, orb.y, 0, orb.x, orb.y, orb.r);
    grad.addColorStop(0, orb.color);
    grad.addColorStop(1, "rgba(13, 16, 22, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }

  const pad = 22;
  const len = 14;
  ctx.strokeStyle = `rgba(255, 255, 255, ${(0.12 * intensity).toFixed(3)})`;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(pad, 48 + len);
  ctx.lineTo(pad, 48);
  ctx.lineTo(pad + len, 48);
  ctx.moveTo(pad, h - 46 - len);
  ctx.lineTo(pad, h - 46);
  ctx.lineTo(pad + len, h - 46);
  ctx.stroke();
}

export function TechBackground({
  config,
  volume,
  pulseKey,
}: TechBackgroundProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef({
    volume,
    smoothVolume: volume / 100,
    pulse: 0,
    lastPulseKey: pulseKey,
    time: 0,
  });

  useEffect(() => {
    stateRef.current.volume = volume;
  }, [volume]);

  useEffect(() => {
    if (pulseKey !== stateRef.current.lastPulseKey) {
      stateRef.current.lastPulseKey = pulseKey;
      stateRef.current.pulse = 1;
    }
  }, [pulseKey]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return;

    const intensity = Math.max(0, Math.min(1, config.intensity / 100));
    const frameInterval = 1000 / 24;
    let width = 0;
    let height = 0;
    let dpr = 1;
    let staticLayer: HTMLCanvasElement | null = null;
    let rafId: number | null = null;
    let lastDraw = 0;

    function rebuild() {
      if (!canvas || !ctx) return;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      staticLayer = buildStaticLayer(config.preset, width, height, dpr, intensity);
    }

    function drawFrame(dtSec: number) {
      if (!ctx || !staticLayer || width === 0 || height === 0) return;
      const s = stateRef.current;
      if (config.animated) {
        s.time += dtSec;
        s.smoothVolume += (s.volume / 100 - s.smoothVolume) * Math.min(1, dtSec * 5);
        s.pulse = Math.max(0, s.pulse - dtSec * 1.65);
      } else {
        s.smoothVolume = s.volume / 100;
        s.pulse = 0;
      }

      switch (config.preset) {
        case "studio-light":
          renderStudioLightDynamic(
            ctx,
            staticLayer,
            width,
            height,
            s.time,
            intensity,
            s.pulse,
            config.animated
          );
          break;
        case "pcb-traces":
          renderPcbTracesDynamic(
            ctx,
            staticLayer,
            width,
            height,
            s.time,
            intensity,
            s.pulse,
            config.animated
          );
          break;
        case "ambient-mesh":
          renderAmbientMeshDynamic(
            ctx,
            staticLayer,
            width,
            height,
            s.time,
            intensity,
            s.smoothVolume,
            s.pulse,
            config.animated
          );
          break;
        default:
          renderDotMatrixDynamic(
            ctx,
            staticLayer,
            width,
            height,
            s.time,
            intensity,
            s.smoothVolume,
            s.pulse,
            config.animated
          );
          break;
      }
    }

    function loop(now: number) {
      if (document.hidden) {
        rafId = null;
        return;
      }
      if (now - lastDraw >= frameInterval) {
        const dt = lastDraw === 0 ? 0.016 : Math.min(0.1, (now - lastDraw) / 1000);
        lastDraw = now;
        drawFrame(dt);
      }
      rafId = window.requestAnimationFrame(loop);
    }

    function start() {
      if (!config.animated || document.hidden) return;
      if (rafId === null) {
        lastDraw = 0;
        rafId = window.requestAnimationFrame(loop);
      }
    }

    function onResize() {
      rebuild();
      drawFrame(0);
    }

    function onVisibility() {
      if (!document.hidden && config.animated) {
        start();
      }
    }

    rebuild();
    drawFrame(0);
    if (config.animated) {
      start();
    }

    window.addEventListener("resize", onResize);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [config.preset, config.animated, config.intensity]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 w-full h-full block"
    />
  );
}