"use client";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { DotWave, hash2, type WaveMode } from "./dot-wave";
import type { Scenario } from "./scenarios";
import "./thought-matrix.css";

export type ThoughtMatrixProps = {
  scenario: Scenario;
  /** 1 = a three second think. 2 = twice as fast. */
  speed?: number;
  /** Matrix pitch in CSS px. */
  cell?: number;
  accent?: string;
  ink?: string;
  /** Skip every animation (also applied automatically for prefers-reduced-motion). */
  reduced?: boolean;
  /** Start already finished and collapsed. */
  startDone?: boolean;
  /** Fires as the phase or current status line changes, so a host can mirror the thought. */
  onPhase?: (phase: "idle" | "think" | "done", status: string, progress: number) => void;
};

type Phase = "idle" | "think" | "done";

const waveFor = (phase: Phase): WaveMode => phase;

/** Vertical dot spine: one block of horizontal dot bars per step, the hovered one in the accent. */
function Spine({
  rects,
  hover,
  cell,
  ink,
  accent,
  weights,
}: {
  rects: { top: number; height: number }[];
  hover: number | null;
  cell: number;
  ink: string;
  accent: string;
  weights: number[];
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const total = rects.length ? rects[rects.length - 1].top + rects[rects.length - 1].height : 0;
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !total) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = 52;
    canvas.width = w * dpr;
    canvas.height = total * dpr;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, total);
    const maxDots = Math.floor(w / cell);
    rects.forEach((r, i) => {
      const rows = Math.max(1, Math.floor((r.height - 8) / cell));
      const startY = r.top + (r.height - rows * cell) / 2;
      for (let row = 0; row < rows; row++) {
        const t = row / Math.max(1, rows - 1);
        const shape = Math.sin(t * Math.PI) * 0.55 + 0.45;
        const jitter = 0.78 + 0.22 * hash2(row, i, 11);
        const len = Math.max(2, Math.round(maxDots * weights[i] * shape * jitter));
        const on = hover === i;
        for (let d = 0; d < maxDots; d++) {
          const lit = d < len;
          ctx.globalAlpha = lit ? (on ? 1 : 0.88) : 0.07;
          ctx.fillStyle = lit && on ? accent : ink;
          ctx.beginPath();
          ctx.arc(d * cell + cell / 2 + 2, startY + row * cell + cell / 2, cell * 0.3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    });
    ctx.globalAlpha = 1;
  }, [rects, hover, cell, ink, accent, weights, total]);
  return <canvas ref={ref} className="tm-spine" style={{ height: total }} aria-hidden="true" />;
}

export function ThoughtMatrix({
  scenario,
  speed = 1,
  cell = 4,
  accent = "#e8622a",
  ink = "#2b2118",
  reduced = false,
  startDone = false,
  onPhase,
}: ThoughtMatrixProps) {
  const [phase, setPhase] = useState<Phase>(startDone ? "done" : "idle");
  const [open, setOpen] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [statusIdx, setStatusIdx] = useState(0);
  const [words, setWords] = useState(startDone ? 9999 : 0);
  const [hover, setHover] = useState<number | null>(null);
  const [cardW, setCardW] = useState(0);
  const [stepsH, setStepsH] = useState(0);
  const [rects, setRects] = useState<{ top: number; height: number }[]>([]);
  const card = useRef<HTMLElement>(null);
  const steps = useRef<HTMLOListElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const finalSeconds = Math.max(1, Math.round(3.2 / speed));
  useEffect(() => {
    onPhase?.(
      phase,
      phase === "idle" ? scenario.status[0] : scenario.status[statusIdx],
      phase === "done" ? 1 : (statusIdx + 1) / scenario.status.length,
    );
  }, [phase, statusIdx, scenario, onPhase]);
  const answerWords = useMemo(() => scenario.answer.split(" "), [scenario.answer]);

  // timeline: idle -> think -> done
  useEffect(() => {
    if (startDone) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    if (reduced) {
      timers.push(
        setTimeout(() => {
          setPhase("done");
          setWords(9999);
          setElapsed(finalSeconds);
        }, 0),
      );
      return () => timers.forEach(clearTimeout);
    }
    let tick: ReturnType<typeof setInterval> | undefined;
    const thinkMs = (3200 / speed) | 0;
    timers.push(
      setTimeout(() => {
        setPhase("think");
        const t0 = performance.now();
        tick = setInterval(
          () => setElapsed(Math.min(finalSeconds, Math.floor((performance.now() - t0) / 1000))),
          200,
        );
        scenario.status.forEach((_, i) =>
          timers.push(setTimeout(() => setStatusIdx(i), (thinkMs / scenario.status.length) * i)),
        );
        timers.push(
          setTimeout(() => {
            if (tick) clearInterval(tick);
            setElapsed(finalSeconds);
            setPhase("done");
          }, thinkMs),
        );
      }, 700 / speed),
    );
    return () => {
      timers.forEach(clearTimeout);
      if (tick) clearInterval(tick);
    };
  }, [scenario, speed, reduced, startDone, finalSeconds]);

  // stream the answer once finished
  useEffect(() => {
    if (phase !== "done" || startDone) return;
    if (reduced) return;
    const id = setInterval(() => setWords((w) => (w >= answerWords.length ? w : w + 1)), 55 / speed);
    return () => clearInterval(id);
  }, [phase, answerWords.length, speed, reduced, startDone]);

  // measure the card (wave width) and the step list (height + spine geometry)
  useLayoutEffect(() => {
    const c = card.current;
    if (!c) return;
    const ro = new ResizeObserver(([e]) => setCardW(e.contentRect.width));
    ro.observe(c);
    return () => ro.disconnect();
  }, []);
  useLayoutEffect(() => {
    const list = steps.current;
    if (!list) return;
    const measure = () => {
      setStepsH(grid.current?.offsetHeight ?? list.scrollHeight);
      setRects(
        Array.from(list.children).map((el) => ({
          top: (el as HTMLElement).offsetTop,
          height: (el as HTMLElement).offsetHeight,
        })),
      );
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(list);
    if (grid.current) ro.observe(grid.current);
    return () => ro.disconnect();
  }, [scenario]);

  const waveW =
    open ? 0 : phase === "think" ? Math.max(120, cardW - 168) : phase === "idle" ? 112 : 104;
  const label =
    phase === "done" ? `Thought for ${elapsed || finalSeconds}s` : `Thinking ${elapsed}s`;
  const weights = useMemo(() => scenario.steps.map((s) => s.weight), [scenario.steps]);

  return (
    <article
      ref={card}
      className="tm-card"
      data-phase={phase}
      data-open={open}
      data-reduced={reduced}
      style={{ ["--tm-accent" as string]: accent, ["--tm-ink" as string]: ink }}
    >
      <h3 className="tm-q">{scenario.question}</h3>
      <button
        type="button"
        className="tm-pill"
        aria-expanded={open}
        aria-controls="tm-steps"
        disabled={phase !== "done"}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="tm-wave-wrap" style={{ width: waveW }}>
          <DotWave
            mode={waveFor(phase)}
            cell={cell}
            dot={cell * 0.74}
            ink={ink}
            accent={accent}
            animate={!reduced}
            intensity={1}
          />
        </span>
        <span className="tm-pill-label">{label}</span>
        <svg className="tm-chev" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
          <path d="M4 2.5 7.5 6 4 9.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      <p className="tm-status" aria-live="polite" data-show={phase !== "done"}>
        {phase === "idle" ? scenario.status[0] : scenario.status[statusIdx]}
      </p>

      <div
        id="tm-steps"
        className="tm-steps-wrap"
        style={{ height: open ? stepsH : 0 }}
        aria-hidden={!open}
      >
        <div ref={grid} className="tm-steps-grid">
          <Spine rects={rects} hover={hover} cell={cell} ink={ink} accent={accent} weights={weights} />
          <ol ref={steps} className="tm-steps">
            {scenario.steps.map((s, i) => (
              <li
                key={s.title}
                style={{ ["--i" as string]: i }}
                data-on={hover === i}
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
              >
                <strong>{s.title}</strong>
                <span>{s.detail}</span>
              </li>
            ))}
          </ol>
        </div>
      </div>

      <p className="tm-answer" data-show={phase === "done"}>
        {answerWords.map((w, i) => (
          <span key={i} className="tm-word" data-in={i < words}>
            {w}{" "}
          </span>
        ))}
      </p>
    </article>
  );
}
