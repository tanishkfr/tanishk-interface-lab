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
  dot = 3.2,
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

    // Per-column height state, eased so shapes flow into each other instead of snapping.
    let heights: number[] = [];
    const smooth = (a: number, b: number, x: number) => {
      const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
      return t * t * (3 - 2 * t);
    };
    const mix = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t);
    const parse = (hex: string): [number, number, number] => {
      const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
      if (!m) return [43, 33, 24];
      const n = parseInt(m[1], 16);
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (!visible) return;
      const p = props.current;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const dpr = Math.min(3, Math.max(2, window.devicePixelRatio || 1));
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
      blend += (target - blend) * Math.min(1, dt * 5);
      const time = p.animate ? (now - t0) / 1000 : 0;
      const histCols = p.mode === "done" ? Math.min(cols, 22) : Math.min(cols, 14);
      if (heights.length !== cols) heights = new Array(cols).fill(0);

      // Target column heights (0..1) for the histogram and for the flowing thought.
      const hist = Array.from({ length: cols }, (_, c) => (c < histCols ? mountain(c, histCols, p.seed) : 0));
      const flow = Array.from({ length: cols }, (_, c) => {
        const x = c / Math.max(1, cols - 1);
        const a = 0.5 + 0.5 * Math.sin(c * 0.34 - time * 5.2);
        const b = 0.5 + 0.5 * Math.sin(c * 0.13 + time * 2.1 + 1.3);
        const n = hash2(c, Math.floor(time * 10), p.seed) * 0.18;
        const env = 0.35 + 0.65 * Math.pow(x, 0.7);
        return Math.min(1, (0.16 + 0.62 * a * (0.55 + 0.45 * b) + n) * env * (0.55 + 0.45 * p.intensity));
      });
      const goal = mix(hist, flow, blend);
      const k = 1 - Math.exp(-dt * 14);
      for (let c = 0; c < cols; c++) heights[c] += (goal[c] - heights[c]) * k;

      const [ir, ig, ib] = parse(p.ink);
      const [ar, ag, ab] = parse(p.accent);
      const rMax = p.cell * 0.46;
      for (let c = 0; c < cols; c++) {
        const hv = heights[c] * rows;
        const lead = blend > 0.3 ? smooth(cols - 7, cols - 1, c) * blend : 0;
        for (let rr = 0; rr < rows; rr++) {
          const fromBottom = rows - 1 - rr;
          // Soft coverage: dots at the edge of a column shrink instead of switching off.
          const cov = smooth(-0.6, 0.9, hv - fromBottom - 0.5);
          const radius = rMax * (0.2 + 0.8 * cov);
          // Colour glides from ink to accent along the leading edge; faint dots stay ink.
          const m = lead * (0.4 + 0.6 * cov);
          const R = ir + (ar - ir) * m;
          const G = ig + (ag - ig) * m;
          const B = ib + (ab - ib) * m;
          ctx.globalAlpha = 0.1 + 0.88 * cov;
          ctx.fillStyle = `rgb(${R | 0},${G | 0},${B | 0})`;
          ctx.beginPath();
          ctx.arc(ox + c * p.cell, oy + rr * p.cell, radius, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      // A soft glow at the leading edge while thinking.
      if (blend > 0.3) {
        ctx.globalAlpha = 0.35 * blend;
        const g = ctx.createRadialGradient(w - 6, h / 2, 0, w - 6, h / 2, Math.max(24, h));
        g.addColorStop(0, `rgba(${ar},${ag},${ab},0.55)`);
        g.addColorStop(1, `rgba(${ar},${ag},${ab},0)`);
        ctx.fillStyle = g;
        ctx.globalCompositeOperation = "multiply";
        ctx.fillRect(0, 0, w, h);
        ctx.globalCompositeOperation = "source-over";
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
