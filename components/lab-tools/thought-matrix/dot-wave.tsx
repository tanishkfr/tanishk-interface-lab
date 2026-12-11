"use client";
import { useEffect, useRef } from "react";

export type WaveMode = "idle" | "think" | "done";

/** Deterministic hash in [0,1) so the dot pattern looks designed, not random per frame. */
export function hash2(x: number, y: number, seed = 0): number {
  let h = (x * 374761393 + y * 668265263 + seed * 2147483647) | 0;
  h = (h ^ (h >>> 13)) * 1274126177;
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** The smooth "mountain" envelope used for the idle and finished histograms. */
export function mountain(i: number, n: number, seed: number): number {
  const x = i / Math.max(1, n - 1);
  const a = Math.exp(-Math.pow((x - 0.28) / 0.17, 2));
  const b = Math.exp(-Math.pow((x - 0.66) / 0.22, 2)) * 0.85;
  const wobble = 0.14 * (hash2(i, 3, seed) - 0.5);
  return Math.max(0.12, Math.min(1, a * 0.95 + b + wobble));
}

/**
 * A dot-matrix strip. idle: a static histogram; think: scrolling dithered noise with a
 * moving accent edge; done: a compact finished histogram. Drawn on a canvas at device
 * resolution; the element sizes itself to its container.
 */
export function DotWave({
  mode,
  cell = 4,
  dot = 2.4,
  ink = "#2b2118",
  accent = "#e8622a",
  animate = true,
  seed = 7,
  intensity = 1,
}: {
  mode: WaveMode;
  cell?: number;
  dot?: number;
  ink?: string;
  accent?: string;
  animate?: boolean;
  seed?: number;
  /** 0..1, how dense the thinking noise is. */
  intensity?: number;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const props = useRef({ mode, cell, dot, ink, accent, animate, seed, intensity });
  useEffect(() => {
    props.current = { mode, cell, dot, ink, accent, animate, seed, intensity };
  });

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let raf = 0;
    const t0 = performance.now();
    let blend = 0; // 0 = idle/done histogram, 1 = thinking noise (eased)
    let last = t0;
    let visible = true;
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
    io.observe(canvas);

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (!visible) return;
      const p = props.current;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const cols = Math.max(1, Math.floor(w / p.cell));
      const rows = Math.max(1, Math.floor(h / p.cell));
      const ox = (w - cols * p.cell) / 2 + p.cell / 2;
      const oy = (h - rows * p.cell) / 2 + p.cell / 2;
      const target = p.mode === "think" ? 1 : 0;
      blend += (target - blend) * Math.min(1, dt * 6);
      const time = p.animate ? (now - t0) / 1000 : 0;
      const scroll = Math.floor(time * 14);
      const histCols = p.mode === "done" ? Math.min(cols, 22) : Math.min(cols, 14);
      const r = p.dot / 2;

      for (let c = 0; c < cols; c++) {
        // histogram value for this column (only the left block has any)
        const hv = c < histCols ? mountain(c, histCols, p.seed) : 0;
        // thinking density: a slow envelope across the strip, richer toward the leading edge
        const env =
          (0.55 + 0.45 * (c / Math.max(1, cols - 1))) *
          (0.78 + 0.22 * Math.sin(time * 1.7 + c * 0.21)) *
          p.intensity;
        const edge = c >= cols - 2;
        for (let rr = 0; rr < rows; rr++) {
          const x = ox + c * p.cell;
          const y = oy + rr * p.cell;
          const fromBottom = rows - 1 - rr;
          const histLit = fromBottom < Math.round(hv * rows);
          const n = hash2(c + scroll, rr, p.seed);
          const noiseLit = n < env * (0.7 + 0.5 * ((rr + 1) / rows));
          let alpha: number;
          let color = p.ink;
          if (blend > 0.5) {
            if (edge) {
              color = p.accent;
              alpha = 1;
            } else alpha = noiseLit ? 0.92 : 0.09;
          } else alpha = histLit ? 0.95 : 0.09;
          // cross-fade during the transition
          if (blend > 0.02 && blend < 0.98) {
            const a = histLit ? 0.95 : 0.09;
            const b = noiseLit ? 0.92 : 0.09;
            alpha = a * (1 - blend) + b * blend;
            if (edge && blend > 0.5) {
              color = p.accent;
              alpha = Math.max(alpha, blend);
            }
          }
          ctx.globalAlpha = alpha;
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
    };
  }, []);

  return <canvas ref={ref} className="tm-wave" aria-hidden="true" />;
}
