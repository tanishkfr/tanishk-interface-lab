/**
 * Every export the bench offers, generated from the same curve object used in
 * the preview. Each tab is self-contained enough to paste on its own.
 */
import { bezierCss, clampBezier, fitCubicBezier, type BezierFit } from "./bezier.ts";
import {
  curveTitle,
  fmtMs,
  fmtSeconds,
  overshootLabel,
  springResponseOf,
  type MotionCurve,
} from "./curve.ts";
import { linearEasingAt } from "./linear.ts";

export function cssEasing(curve: MotionCurve, stops = 64): string {
  return linearEasingAt(curve.normalized, stops);
}

export function fallbackBezier(curve: MotionCurve): BezierFit {
  if (curve.mode === "bezier") {
    return { bezier: clampBezier(curve.settings.bezier), rms: 0 };
  }
  return fitCubicBezier(curve.normalized, 40);
}

function header(curve: MotionCurve): string {
  return `/* Motion Bench · ${curveTitle(curve.mode)} · ${fmtMs(curve.durationMs)} · overshoot ${overshootLabel(curve.overshoot)} */`;
}

function tsHeader(curve: MotionCurve): string {
  return `// Motion Bench · ${curveTitle(curve.mode)} · ${fmtMs(curve.durationMs)} · overshoot ${overshootLabel(curve.overshoot)}`;
}

function reducedMotion(): string {
  return `@media (prefers-reduced-motion: reduce) {
  .mb-panel {
    transition-duration: 1ms;
  }
}`;
}

export function cssCode(curve: MotionCurve, stops = 64): string {
  const fallback = fallbackBezier(curve);
  const ease = cssEasing(curve, stops);
  return `${header(curve)}
:root {
  --mb-duration: ${Math.round(curve.durationMs)}ms;
  /* Fallback for browsers without the sampled easing: ${curve.mode === "bezier" ? "the authored curve" : `fitted, RMS ${fallback.rms.toFixed(3)}`} */
  --mb-ease: ${bezierCss(fallback.bezier)};
}

@supports (transition-timing-function: linear(0, 1)) {
  :root {
    --mb-ease: ${ease};
  }
}

.mb-panel {
  transition:
    transform var(--mb-duration) var(--mb-ease),
    opacity var(--mb-duration) var(--mb-ease);
  will-change: transform, opacity;
}

${reducedMotion()}`;
}

export function keyframesCode(curve: MotionCurve, stops = 64): string {
  const fallback = fallbackBezier(curve);
  const ease = cssEasing(curve, stops);
  return `${header(curve)}
@keyframes mb-enter {
  from {
    opacity: 0;
    transform: translate3d(0, 24px, 0) scale(0.98);
  }
  to {
    opacity: 1;
    transform: translate3d(0, 0, 0) scale(1);
  }
}

.mb-enter {
  animation: mb-enter ${Math.round(curve.durationMs)}ms ${bezierCss(fallback.bezier)} both;
  animation-timing-function: ${ease};
  will-change: transform, opacity;
}

@media (prefers-reduced-motion: reduce) {
  .mb-enter {
    animation: none;
  }
}`;
}

export function motionCode(curve: MotionCurve): string {
  const comment =
    curve.mode === "perceptual"
      ? `${tsHeader(curve)}\n// Built from response ${curve.settings.perceptual.response.toFixed(2)}s and bounce ${curve.settings.perceptual.bounce.toFixed(2)}`
      : tsHeader(curve);
  if (curve.mode === "bezier") {
    const b = curve.settings.bezier;
    return `${comment}
import { motion } from "motion/react";

const transition = {
  type: "tween",
  duration: ${fmtSeconds(curve.durationMs, 3)},
  ease: [${b.x1}, ${b.y1}, ${b.x2}, ${b.y2}] as const,
} as const;

export function Panel({ open }: { open: boolean }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      animate={open ? { opacity: 1, y: 0 } : { opacity: 0, y: 24 }}
      transition={transition}
    />
  );
}`;
  }
  const spring = curve.spring;
  if (!spring) return "";
  const params = curve.settings.mode === "perceptual" ? spring.params : curve.settings.spring;
  return `${comment}
import { motion } from "motion/react";

const transition = {
  type: "spring",
  stiffness: ${Math.round(params.stiffness)},
  damping: ${Math.round(params.damping * 10) / 10},
  mass: ${params.mass},
} as const;

export function Panel({ open }: { open: boolean }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      animate={open ? { opacity: 1, y: 0 } : { opacity: 0, y: 24 }}
      transition={transition}
    />
  );
}`;
}

type EaseCandidate = { name: string; fn: (x: number) => number };

const GSAP_EASES: EaseCandidate[] = [
  { name: "none", fn: (x) => x },
  { name: "power1.out", fn: (x) => 1 - (1 - x) ** 2 },
  { name: "power2.out", fn: (x) => 1 - (1 - x) ** 3 },
  { name: "power3.out", fn: (x) => 1 - (1 - x) ** 4 },
  { name: "power4.out", fn: (x) => 1 - (1 - x) ** 5 },
  { name: "power2.in", fn: (x) => x ** 3 },
  {
    name: "power2.inOut",
    fn: (x) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2),
  },
  { name: "sine.out", fn: (x) => Math.sin((x * Math.PI) / 2) },
  { name: "sine.inOut", fn: (x) => -(Math.cos(Math.PI * x) - 1) / 2 },
  { name: "expo.out", fn: (x) => (x >= 1 ? 1 : 1 - 2 ** (-10 * x)) },
  { name: "circ.out", fn: (x) => Math.sqrt(Math.max(0, 1 - (x - 1) ** 2)) },
  {
    name: "back.out(1.7)",
    fn: (x) => 1 + 2.70158 * (x - 1) ** 3 + 1.70158 * (x - 1) ** 2,
  },
  { name: "back.in(1.7)", fn: (x) => 2.70158 * x ** 3 - 1.70158 * x ** 2 },
  {
    name: "back.inOut(1.7)",
    fn: (x) =>
      x < 0.5
        ? (2 * x) ** 3 * (1.70158 * 2 + 1) - 1.70158 * 2 * (2 * x) ** 2
        : 1 - ((-2 * x + 2) ** 3 * (3.70158 + 1) - 3.70158 * (-2 * x + 2) ** 2),
  },
  {
    name: "elastic.out(1, 0.3)",
    fn: (x) =>
      x <= 0
        ? 0
        : x >= 1
          ? 1
          : 2 ** (-10 * x) * Math.sin((x * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1,
  },
  {
    name: "elastic.out(1, 0.5)",
    fn: (x) =>
      x <= 0
        ? 0
        : x >= 1
          ? 1
          : 2 ** (-10 * x) * Math.sin((x * 10 - 0.75) * ((2 * Math.PI) / 4.5)) + 1,
  },
];

export function matchGsapEase(curve: MotionCurve): { name: string; rms: number } {
  const xs = Array.from({ length: 48 }, (_, i) => (i + 0.5) / 48);
  const target = xs.map(curve.normalized);
  let best: { name: string; rms: number } = { name: "none", rms: Infinity };
  for (const candidate of GSAP_EASES) {
    let sum = 0;
    for (let i = 0; i < xs.length; i++) {
      const d = candidate.fn(xs[i]) - target[i];
      sum += d * d;
    }
    const rms = Math.sqrt(sum / xs.length);
    if (rms < best.rms) best = { name: candidate.name, rms };
  }
  return { name: best.name, rms: Math.round(best.rms * 1000) / 1000 };
}

export function gsapCode(curve: MotionCurve): string {
  const match = matchGsapEase(curve);
  return `${tsHeader(curve)}
import gsap from "gsap";

// Closest stock ease to this curve: ${match.name} (RMS ${match.rms.toFixed(3)})
gsap.to(".mb-panel", {
  y: 0,
  opacity: 1,
  duration: ${fmtSeconds(curve.durationMs, 3)},
  ease: "${match.name}",
});`;
}

export function swiftCode(curve: MotionCurve): string {
  const { response, dampingFraction } = springResponseOf(curve);
  const animation =
    curve.mode === "bezier"
      ? `.timingCurve(${curve.settings.bezier.x1}, ${curve.settings.bezier.y1}, ${curve.settings.bezier.x2}, ${curve.settings.bezier.y2}, duration: ${fmtSeconds(curve.durationMs, 2)})`
      : `.spring(response: ${response.toFixed(2)}, dampingFraction: ${dampingFraction.toFixed(2)})`;
  return `${curve.mode === "bezier" ? "// SwiftUI has no cubic-bezier type; timingCurve is the exact equivalent." : "// Physics stated the way SwiftUI wants it."}
import SwiftUI

struct MotionBenchDemo: View {
    @State private var open = false

    var body: some View {
        Panel(open: open)
            .onTapGesture {
                withAnimation(${animation}) {
                    open.toggle()
                }
            }
    }
}`;
}

export function waapiCode(curve: MotionCurve, stops = 64): string {
  return `${tsHeader(curve)}
const EASE = "${cssEasing(curve, stops)}";
const DURATION = ${Math.round(curve.durationMs)};

const el = document.querySelector<HTMLElement>(".mb-panel");

el?.animate(
  [
    { opacity: 0, transform: "translate3d(0, 24px, 0) scale(0.98)" },
    { opacity: 1, transform: "translate3d(0, 0, 0) scale(1)" },
  ],
  {
    duration: DURATION,
    easing: EASE,
    fill: "both",
  },
);`;
}

export type ExportTab = { id: string; label: string; code: string };

export function exportTabs(curve: MotionCurve, stops = 64): ExportTab[] {
  return [
    { id: "css", label: "CSS", code: cssCode(curve, stops) },
    { id: "keyframes", label: "Keyframes", code: keyframesCode(curve, stops) },
    { id: "motion", label: "Motion", code: motionCode(curve) },
    { id: "gsap", label: "GSAP", code: gsapCode(curve) },
    { id: "swift", label: "SwiftUI", code: swiftCode(curve) },
    { id: "waapi", label: "WAAPI", code: waapiCode(curve, stops) },
  ];
}
