"use client";
import type { CSSProperties } from "react";
import { contrastRatio, pickTextOn } from "./color.ts";
import { readableStep, type Ramp, type RampStep } from "./ramp.ts";

export type PreviewMode = "light" | "dark";
export type NamedRamp = Ramp & { name: string };

export type DemoTheme = {
  surface: string;
  card: string;
  ink: string;
  muted: string;
  link: string;
  accent: string;
  onAccent: string;
  badgeBg: string;
  badgeInk: string;
  line: string;
  bars: string[];
};

/**
 * The accent the user chose, nudged along the ramp only when it cannot hold 3:1
 * against the surface it is drawn on (chart lines, buttons, progress bars).
 */
function accentFor(
  ramp: NamedRamp,
  chosen: number,
  surface: string,
  towardDark: boolean,
): RampStep {
  const picked = ramp.steps[Math.min(chosen, ramp.steps.length - 1)];
  if (contrastRatio(picked.hex, surface) >= 3) return picked;
  const ordered = [...ramp.steps].sort((a, b) =>
    towardDark ? b.oklch.l - a.oklch.l : a.oklch.l - b.oklch.l,
  );
  const from = ordered.indexOf(picked);
  for (let i = from + 1; i < ordered.length; i++) {
    if (contrastRatio(ordered[i].hex, surface) >= 3) return ordered[i];
  }
  return picked;
}

/**
 * Picks every role of a small product UI out of one ramp, then checks text roles
 * against the surface they sit on so the preview never lies about legibility.
 */
export function demoTheme(
  ramp: NamedRamp,
  mode: PreviewMode,
  accentIndex: number,
): DemoTheme {
  const sorted = [...ramp.steps].sort((a, b) => a.oklch.l - b.oklch.l);

  if (mode === "light") {
    const card = "#ffffff";
    const accent = accentFor(ramp, accentIndex, card, true);
    const onAccent = pickTextOn(accent.hex);
    const surface = sorted[10].hex;
    const badgeBg = sorted[8].hex;
    return {
      surface,
      card,
      ink: readableStep(ramp, card, 15).step.hex,
      muted: readableStep(ramp, card, 5.6).step.hex,
      link: readableStep(ramp, card, 6.5).step.hex,
      accent: accent.hex,
      onAccent,
      badgeBg,
      badgeInk: pickTextOn(badgeBg),
      line: sorted[8].hex,
      bars: [sorted[4], sorted[6], sorted[8], sorted[9]].map((s) => s.hex),
    };
  }
  const card = sorted[1].hex;
  const accent = accentFor(ramp, accentIndex, card, false);
  const onAccent = pickTextOn(accent.hex);
  const badgeBg = sorted[3].hex;
  return {
    surface: sorted[0].hex,
    card,
    ink: readableStep(ramp, card, 15).step.hex,
    muted: readableStep(ramp, card, 5.6).step.hex,
    link: readableStep(ramp, card, 7).step.hex,
    accent: accent.hex,
    onAccent,
    badgeBg,
    badgeInk: pickTextOn(badgeBg),
    line: sorted[3].hex,
    bars: [sorted[10], sorted[8], sorted[6], sorted[4]].map((s) => s.hex),
  };
}

const SPARK = [34, 30, 33, 22, 26, 14, 18, 7];

function sparkPath(width: number, height: number): { line: string; area: string } {
  const pts = SPARK.map((v, i) => ({
    x: (i / (SPARK.length - 1)) * width,
    y: (v / 40) * height,
  }));
  let line = `M${pts[0].x} ${pts[0].y}`;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const mx = (a.x + b.x) / 2;
    line += ` C${mx} ${a.y} ${mx} ${b.y} ${b.x} ${b.y}`;
  }
  return { line, area: `${line} L${width} ${height} L0 ${height} Z` };
}

const SPARK_W = 220;
const SPARK_H = 56;
const SPARK_PATHS = sparkPath(SPARK_W, SPARK_H);

const MIX = [38, 27, 21, 14];
const LEGEND = ["Search", "Direct", "Social", "Email"];

export function ThemedPreview({
  ramp,
  mode,
  accentIndex,
}: {
  ramp: NamedRamp;
  mode: PreviewMode;
  accentIndex: number;
}) {
  const t = demoTheme(ramp, mode, accentIndex);
  const style = {
    "--pv-surface": t.surface,
    "--pv-card": t.card,
    "--pv-ink": t.ink,
    "--pv-muted": t.muted,
    "--pv-link": t.link,
    "--pv-line": t.line,
    "--pv-accent": t.accent,
    "--pv-on-accent": t.onAccent,
    "--pv-badge": t.badgeBg,
    "--pv-on-badge": t.badgeInk,
  } as CSSProperties;
  const gradId = `pf-spark-${mode}`;

  return (
    <div
      className="pf-pv"
      style={style}
      data-mode={mode}
      role="img"
      aria-label={`${mode === "light" ? "Light" : "Dark"} interface preview themed with the ${ramp.name} ramp`}
    >
      <div className="pf-pv-nav" aria-hidden="true">
        <span className="pf-pv-brand">
          <i />
          Lumen
        </span>
        <span className="pf-pv-links">
          <b>Overview</b>
          <span>Reports</span>
          <span>Team</span>
        </span>
        <span className="pf-pv-avatar" />
      </div>

      <div className="pf-pv-grid" aria-hidden="true">
        <div className="pf-pv-card">
          <span className="pf-pv-label">Revenue · 30 days</span>
          <div className="pf-pv-figure">
            <strong>$48,210</strong>
            <span className="pf-pv-delta">+12.4%</span>
          </div>
          <svg
            className="pf-pv-spark"
            viewBox={`0 0 ${SPARK_W} ${SPARK_H}`}
            preserveAspectRatio="none"
          >
            <defs>
              <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor={t.accent} stopOpacity="0.38" />
                <stop offset="1" stopColor={t.accent} stopOpacity="0" />
              </linearGradient>
            </defs>
            <path d={SPARK_PATHS.area} fill={`url(#${gradId})`} />
            <path
              d={SPARK_PATHS.line}
              fill="none"
              stroke={t.accent}
              strokeWidth="2.2"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        </div>

        <div className="pf-pv-card">
          <span className="pf-pv-badge">In review</span>
          <strong className="pf-pv-title">Ship the new palette</strong>
          <p className="pf-pv-text">
            Check the tokens with the team before Friday.
          </p>
          <span className="pf-pv-progress">
            <i />
          </span>
          <span className="pf-pv-actions">
            <span className="pf-pv-btn">Approve</span>
            <span className="pf-pv-btn pf-pv-btn--ghost">Comment</span>
            <span className="pf-pv-link">Details</span>
          </span>
        </div>
      </div>

      <div className="pf-pv-mix" aria-hidden="true">
        <span className="pf-pv-mixbar">
          {t.bars.map((hex, i) => (
            <i key={`${hex}-${i}`} style={{ background: hex, flexGrow: MIX[i] }} />
          ))}
        </span>
        <span className="pf-pv-legend">
          {t.bars.map((hex, i) => (
            <span key={`${hex}-${LEGEND[i]}`}>
              <i style={{ background: hex }} />
              {LEGEND[i]}
            </span>
          ))}
        </span>
      </div>
    </div>
  );
}
