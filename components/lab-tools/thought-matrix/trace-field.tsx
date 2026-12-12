"use client";
import { useEffect, useRef } from "react";
import { hash2 } from "./dot-wave";

/**
 * The thought, drawn large: a time-by-intensity dot display that scrolls while the model thinks,
 * settles when it is done, and names the step it is on. The disclosure card is the component;
 * this is the instrument around it.
 */
export function TraceField({
  phase,
  status,
  progress,
  accent,
  ink = "#2b2118",
  seed = 3,
}: {
  phase: "idle" | "think" | "done";
  status: string;
  progress: number;
  accent: string;
  ink?: string;
  seed?: number;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const live = useRef({ phase, accent, ink, progress });
  useEffect(() => {
    live.current = { phase, accent, ink, progress };
  });

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    let raf = 0;
    let last = performance.now();
    let scroll = 0;
    let energy = 0.15;
    let visible = true;
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
    io.observe(canvas);
    const rgb = (hex: string): [number, number, number] => {
      const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
      const n = m ? parseInt(m[1], 16) : 0x2b2118;
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    };
    // Smooth 2D value noise, so the field reads as weather rather than static.
    const vnoise = (x: number, y: number) => {
      const xi = Math.floor(x);
      const yi = Math.floor(y);
      const xf = x - xi;
      const yf = y - yi;
      const u = xf * xf * (3 - 2 * xf);
      const v = yf * yf * (3 - 2 * yf);
      const a = hash2(xi, yi, seed);
      const b = hash2(xi + 1, yi, seed);
      const c = hash2(xi, yi + 1, seed);
      const d = hash2(xi + 1, yi + 1, seed);
      return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
    };
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (!visible) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const s = live.current;
      const dpr = Math.min(3, Math.max(2, window.devicePixelRatio || 1));
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const pitch = 9;
      const cols = Math.floor(w / pitch);
      const rows = Math.floor(h / pitch);
      const ox = (w - cols * pitch) / 2 + pitch / 2;
      const oy = (h - rows * pitch) / 2 + pitch / 2;
      const goal = s.phase === "think" ? 1 : s.phase === "done" ? 0.5 : 0.14;
      energy += (goal - energy) * (1 - Math.exp(-dt * 2.4));
      scroll += dt * (s.phase === "think" ? 9 : 1.2);
      const [ir, ig, ib] = rgb(s.ink);
      const [ar, ag, ab] = rgb(s.accent);
      for (let c = 0; c < cols; c++) {
        const x = c / Math.max(1, cols - 1);
        // The present is on the right; the past scrolls away to the left and fades.
        const age = 1 - x;
        for (let r = 0; r < rows; r++) {
          const y = r / Math.max(1, rows - 1);
          const band = Math.exp(-Math.pow((y - 0.5) / (0.3 + 0.4 * energy), 2));
          const n = vnoise((c + scroll) * 0.21, r * 0.34) * 0.6 + vnoise((c + scroll) * 0.62, r * 0.9 + 9) * 0.4;
          const v = Math.max(0, Math.min(1, (n * 0.9 + 0.1) * band * (0.35 + 0.9 * energy) * (1 - age * 0.55)));
          const hot = Math.pow(v, 1.6) * (0.25 + 0.75 * x);
          const rad = pitch * (0.08 + 0.4 * v);
          const R = ir + (ar - ir) * hot;
          const G = ig + (ag - ig) * hot;
          const B = ib + (ab - ib) * hot;
          ctx.globalAlpha = 0.07 + 0.9 * v;
          ctx.fillStyle = `rgb(${R | 0},${G | 0},${B | 0})`;
          ctx.beginPath();
          ctx.arc(ox + c * pitch, oy + r * pitch, rad, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      // A progress hairline along the bottom.
      ctx.fillStyle = `rgba(${ir},${ig},${ib},0.14)`;
      ctx.fillRect(ox - pitch / 2, h - 2, cols * pitch, 2);
      ctx.fillStyle = `rgb(${ar},${ag},${ab})`;
      ctx.fillRect(ox - pitch / 2, h - 2, cols * pitch * (s.phase === "idle" ? 0 : s.progress), 2);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
    };
  }, [seed]);

  return (
    <div className="tm-trace" data-phase={phase}>
      <div className="tm-trace-head">
        <span>
          <i /> {phase === "think" ? "Reasoning" : phase === "done" ? "Settled" : "Listening"}
        </span>
        <span>{phase === "idle" ? "—" : status.replace("…", "")}</span>
      </div>
      <canvas ref={ref} aria-hidden="true" />
    </div>
  );
}
