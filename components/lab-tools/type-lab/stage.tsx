"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from "react";
import { useRaf } from "@/components/lab-kit";
import type { LoadedFont } from "./font-loader";
import {
  ARTICLE_COPY,
  ARTICLE_ROLE_STEP,
  BUILTIN_FONTS,
  featureSettings,
  fontStack,
  formatAxisValue,
  MAX_SPECIMEN_LENGTH,
  type SpecimenCase,
} from "./model";
import {
  formatNumber,
  formatPx,
  formatRatio,
  resolveStep,
  type FluidScale,
} from "./scale";

const CASE_CSS: Record<SpecimenCase, string> = {
  none: "none",
  upper: "uppercase",
  lower: "lowercase",
  capitalize: "capitalize",
};

function useInView(ref: RefObject<HTMLElement | null>): boolean {
  const [inView, setInView] = useState(true);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new IntersectionObserver(
      ([entry]) => setInView(entry.isIntersecting),
      { threshold: 0.04 },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return inView;
}

function PlayIcon({ paused }: { paused: boolean }) {
  return (
    <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
      {paused ? (
        <path
          d="M5.2 3.6h1.9v8.8H5.2zM8.9 3.6h1.9v8.8H8.9z"
          fill="currentColor"
        />
      ) : (
        <path d="M5.4 3.4 12 8l-6.6 4.6V3.4Z" fill="currentColor" />
      )}
    </svg>
  );
}

type TypeStageProps = {
  font: LoadedFont | null;
  axes: Record<string, number>;
  weight: number;
  text: string;
  tracking: number;
  leading: number;
  textCase: SpecimenCase;
  features: string[];
  grid: boolean;
  scale: FluidScale;
  sweep: boolean;
  reducedMotion: boolean;
  loading: boolean;
  error: string | null;
  viewport: number;
  onText: (value: string) => void;
  onToggleSweep: () => void;
};

export function TypeStage({
  font,
  axes,
  weight,
  text,
  tracking,
  leading,
  textCase,
  features,
  grid,
  scale,
  sweep,
  reducedMotion,
  loading,
  error,
  viewport,
  onText,
  onToggleSweep,
}: TypeStageProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const inView = useInView(rootRef);
  const meterValueRefs = useRef<Record<string, HTMLSpanElement | null>>({});
  const meterBarRefs = useRef<Record<string, HTMLSpanElement | null>>({});
  const lastReadout = useRef(0);
  const fontRef = useRef(font);
  const axesRef = useRef(axes);
  const weightRef = useRef(weight);

  useEffect(() => {
    fontRef.current = font;
    axesRef.current = axes;
    weightRef.current = weight;
  }, [font, axes, weight]);

  const weightAxis = font?.axes.find((axis) => axis.tag === "wght") ?? null;
  const opticalAxis = font?.axes.find((axis) => axis.tag === "opsz") ?? null;
  const variable = Boolean(font?.variable && font.axes.length > 0);

  const clampAxisValue = (axis: { min: number; max: number; default: number } | null, value: number) => {
    if (!axis) return value;
    return Math.min(axis.max, Math.max(axis.min, value));
  };

  const roleWeight = (target: number): number => {
    if (weightAxis) return Math.round(clampAxisValue(weightAxis, target));
    const weights = font?.weights.length ? font.weights : [weight];
    return weights.reduce(
      (best, candidate) =>
        Math.abs(candidate - target) < Math.abs(best - target) ? candidate : best,
      weights[0],
    );
  };

  const displayWeight = weightAxis
    ? Math.round(clampAxisValue(weightAxis, axes.wght ?? weightAxis.default))
    : weight;

  const roleSettings = (
    roleWeightTarget: number,
    opticalTarget: number,
  ): CSSProperties => {
    if (!font) return {};
    if (!variable) {
      return { fontWeight: roleWeight(roleWeightTarget) };
    }
    const variation = font.axes
      .map((axis) => {
        let value = axes[axis.tag] ?? axis.default;
        if (axis.tag === "wght") value = roleWeight(roleWeightTarget);
        if (axis.tag === "opsz" && opticalAxis) {
          value = clampAxisValue(opticalAxis, opticalTarget);
        }
        return `"${axis.tag}" ${formatNumber(value, 2)}`;
      })
      .join(", ");
    return {
      fontWeight: roleWeight(roleWeightTarget),
      fontVariationSettings: variation,
    };
  };

  const baseVariation = useMemo(() => {
    if (!variable || !font) return "normal";
    return font.axes
      .map(
        (axis) =>
          `"${axis.tag}" ${formatNumber(
            axes[axis.tag] ?? axis.default,
            2,
          )}`,
      )
      .join(", ");
  }, [axes, font, variable]);

  const family = font
    ? fontStack(font.family, font.mono)
    : "var(--lab-font-sans)";
  const featureCss = useMemo(
    () => featureSettings(features),
    [features],
  );

  const applyLive = (
    values: Record<string, number>,
    withText: boolean,
  ) => {
    const root = rootRef.current;
    const current = fontRef.current;
    if (!root) return;
    if (current?.variable && current.axes.length > 0) {
      const variation = current.axes
        .map(
          (axis) =>
            `"${axis.tag}" ${formatNumber(
              Math.min(
                axis.max,
                Math.max(
                  axis.min,
                  values[axis.tag] ?? axis.default,
                ),
              ),
              2,
            )}`,
        )
        .join(", ");
      root.style.setProperty("--tl-variation", variation);
      const weightAxisNow = current.axes.find((axis) => axis.tag === "wght");
      if (weightAxisNow) {
        const liveWeight = Math.min(
          weightAxisNow.max,
          Math.max(
            weightAxisNow.min,
            values.wght ?? axesRef.current.wght ?? weightAxisNow.default,
          ),
        );
        root.style.setProperty("--tl-weight", String(liveWeight));
      }
      for (const axis of current.axes) {
        const raw = values[axis.tag] ?? axesRef.current[axis.tag] ?? axis.default;
        const value = Math.min(axis.max, Math.max(axis.min, raw));
        const bar = meterBarRefs.current[axis.tag];
        if (bar) {
          const t = (value - axis.min) / (axis.max - axis.min || 1);
          bar.style.transform = `scaleX(${Math.min(1, Math.max(0, t))})`;
        }
        if (withText) {
          const label = meterValueRefs.current[axis.tag];
          if (label) label.textContent = formatAxisValue(axis, value);
        }
      }
    } else {
      root.style.setProperty("--tl-weight", String(weightRef.current));
    }
  };

  useEffect(() => {
    if (!sweep || reducedMotion) {
      applyLive(axesRef.current, true);
    }
    // applyLive is intentionally re-run only for the values that own the base
    // state; the sweep itself writes through refs.
  }, [axes, weight, font, sweep, reducedMotion]);

  useRaf(
    (_dt, time) => {
      const current = fontRef.current;
      if (!current) return;
      const next: Record<string, number> = {};
      for (const axis of current.axes) {
        const base = axesRef.current[axis.tag] ?? axis.default;
        const range = axis.max - axis.min;
        const amplitude = range * 0.22;
        const speed =
          axis.tag === "wght" ? 0.55 : axis.tag === "opsz" ? 0.38 : 0.31;
        const phase =
          axis.tag === "wght" ? 0 : axis.tag === "opsz" ? 1.9 : 3.4;
        next[axis.tag] = Math.min(
          axis.max,
          Math.max(
            axis.min,
            base + amplitude * Math.sin(time * speed + phase),
          ),
        );
      }
      const withText = time - lastReadout.current > 0.09;
      if (withText) lastReadout.current = time;
      applyLive(next, withText);
    },
    sweep && !reducedMotion && variable && inView,
  );

  const displayMeta = loading && !font
    ? "Reading axes and features"
    : error
      ? "Using the site fallback face"
      : font
        ? font.axes.length > 0
          ? font.axes
              .map(
                (axis) =>
                  `${axis.tag} ${formatNumber(axis.min)}–${formatNumber(axis.max)}`,
              )
              .join(" · ")
          : `${font.weights.length || 1} static weights`
        : "Ready";

  const meterAxes = font
    ? font.axes
    : loading
      ? BUILTIN_FONTS[0].fallbackAxes
      : [];

  const headingPx = resolveStep(scale, ARTICLE_ROLE_STEP.heading, viewport);
  const bodyPx = resolveStep(scale, ARTICLE_ROLE_STEP.body, viewport);
  const rhythmPx = bodyPx * scale.config.bodyLeading;

  const stageStyle: Record<string, string | number> = {
    fontFamily: family,
    "--tl-variation": baseVariation,
    "--tl-weight": displayWeight,
    "--tl-tracking": `${tracking}em`,
    "--tl-leading": String(leading),
    "--tl-features": featureCss,
    "--tl-case": CASE_CSS[textCase],
    "--tl-chars": Math.max(
      4,
      Math.min(MAX_SPECIMEN_LENGTH, text.trim().length || 8),
    ),
    "--leading-body": String(scale.config.bodyLeading),
    "--tl-rhythm": `calc(var(--step-0) * ${formatNumber(
      scale.config.bodyLeading,
      2,
    )})`,
  };
  for (const step of scale.steps) {
    stageStyle[`--step-${step.step}`] = step.css;
  }

  const description = [
    font ? `${font.name} specimen` : "Type specimen",
    font?.axes.length
      ? `${font.axes.length} variable axes`
      : "static weights",
    `article preview at ${viewport} pixels`,
  ].join(", ");

  return (
    <div
      ref={rootRef}
      className="tl-stage"
      style={stageStyle as CSSProperties}
      role="region"
      aria-label={description}
      data-ready={font ? "true" : "false"}
    >
      <div className="tl-gridlines" aria-hidden="true" />

      <header className="tl-head">
        <div className="tl-identity">
          <div className="tl-name-row">
            <span className="tl-font-name">
              {font?.name ?? BUILTIN_FONTS[0].name}
            </span>
            <span
              className="tl-chip"
              data-tone={error ? "alert" : variable ? "acid" : "plain"}
            >
              {loading && !font
                ? "Loading"
                : error
                  ? "Fallback"
                  : variable
                    ? "Variable"
                    : "Static"}
            </span>
          </div>
          <p className="tl-font-meta">{displayMeta}</p>
        </div>

        {meterAxes.length > 0 ? (
          <div className="tl-meters" aria-hidden="true">
            {meterAxes.map((axis) => {
              const value =
                axes[axis.tag] ?? axis.default;
              const t = (value - axis.min) / (axis.max - axis.min || 1);
              return (
                <div className="tl-meter" key={axis.tag} title={axis.name}>
                  <div className="tl-meter-top">
                    <span className="tl-meter-tag">
                      {axis.tag.toUpperCase()}
                    </span>
                    <span
                      className="tl-meter-value"
                      ref={(node) => {
                        meterValueRefs.current[axis.tag] = node;
                      }}
                    >
                      {formatAxisValue(axis, value)}
                    </span>
                  </div>
                  <span className="tl-meter-track">
                    <span
                      className="tl-meter-fill"
                      style={{
                        transform: `scaleX(${Math.min(1, Math.max(0, t))})`,
                      }}
                      ref={(node) => {
                        meterBarRefs.current[axis.tag] = node;
                      }}
                    />
                  </span>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="tl-static-weight">
            <span>Weight</span>
            <strong>{weight}</strong>
          </div>
        )}
      </header>

      <div className="tl-main">
        <section className="tl-specimen" aria-label="Editable specimen">
          <div className="tl-specimen-pad">
            <div className="tl-line-group">
              <div className="tl-line-label">
                <span>Display</span>
                <span>Edit this line</span>
              </div>
              <input
                className="tl-line tl-display"
                value={text}
                onChange={(event) => onText(event.target.value)}
                maxLength={MAX_SPECIMEN_LENGTH}
                spellCheck={false}
                autoComplete="off"
                aria-label="Display specimen text"
                placeholder="Type something"
              />
            </div>

            <div className="tl-line-group tl-line-group--text">
              <div className="tl-line-label">
                <span>Text</span>
                <span>Same string</span>
              </div>
              <input
                className="tl-line tl-text"
                value={text}
                onChange={(event) => onText(event.target.value)}
                maxLength={MAX_SPECIMEN_LENGTH}
                spellCheck={false}
                autoComplete="off"
                aria-label="Text specimen text"
                placeholder="Type something"
              />
            </div>

            <div className="tl-line-group tl-line-group--caption">
              <div className="tl-line-label">
                <span>Caption</span>
                <span>Live axes</span>
              </div>
              <input
                className="tl-line tl-caption"
                value={text}
                onChange={(event) => onText(event.target.value)}
                maxLength={MAX_SPECIMEN_LENGTH}
                spellCheck={false}
                autoComplete="off"
                aria-label="Caption specimen text"
                placeholder="Type something"
              />
            </div>

            <div className="tl-figures" aria-hidden="true">
              <span>Hamburgefonstiv</span>
              <span>0123456789</span>
            </div>
          </div>
        </section>

        <section
          className="tl-article"
          aria-label="Article preview"
          data-grid={grid ? "true" : "false"}
        >
          <div className="tl-article-main">
            <div className="tl-kicker">
              <span>Article preview</span>
              <span>
                {viewport}px · heading {formatPx(headingPx)}px
              </span>
            </div>
            <h2 style={roleSettings(680, 48)}>{ARTICLE_COPY.heading}</h2>
            <p className="tl-standfirst" style={roleSettings(450, 28)}>
              {ARTICLE_COPY.standfirst}
            </p>
            <p className="tl-bodycopy" style={roleSettings(400, 16)}>
              {ARTICLE_COPY.body}
            </p>
            <p className="tl-captioncopy" style={roleSettings(500, 12)}>
              {ARTICLE_COPY.caption}
            </p>
          </div>
        </section>
      </div>

      <section className="tl-ruler-block" aria-label="Fluid scale">
        <div className="tl-ruler-head">
          <span>Fluid scale</span>
          <span>
            {scale.config.viewportMin}–{scale.config.viewportMax}px ·{" "}
            {formatRatio(scale.config.ratio)} ratio
          </span>
        </div>
        <ul className="tl-ruler">
          {scale.steps.map((step) => {
            const role =
              step.step === ARTICLE_ROLE_STEP.heading
                ? "Heading"
                : step.step === ARTICLE_ROLE_STEP.body
                  ? "Body"
                  : step.step === ARTICLE_ROLE_STEP.caption
                    ? "Caption"
                    : null;
            const max = scale.steps[scale.steps.length - 1].maxPx || 1;
            return (
              <li
                key={step.step}
                className="tl-ruler-step"
                data-role={role ? "true" : undefined}
                title={role ? `${role} size` : undefined}
              >
                <span className="tl-ruler-name">
                  {step.step > 0 ? `+${step.step}` : step.step}
                  {role ? <i aria-hidden="true" /> : null}
                </span>
                <span className="tl-ruler-range">
                  {formatPx(step.minPx)}
                  <span aria-hidden="true"> → </span>
                  {formatPx(step.maxPx)}
                </span>
                <span className="tl-ruler-track" aria-hidden="true">
                  <span
                    className="tl-ruler-fill"
                    style={{ width: `${(step.maxPx / max) * 100}%` }}
                  />
                </span>
              </li>
            );
          })}
        </ul>
      </section>

      <footer className="tl-foot">
        <div className="tl-foot-left">
          <button
            type="button"
            className="tl-sweep"
            aria-pressed={sweep}
            onClick={onToggleSweep}
            disabled={!variable || reducedMotion}
            title={
              reducedMotion
                ? "Motion is reduced in your system settings."
                : !variable
                  ? "This font has no continuous axes."
                  : sweep
                    ? "Stop the axis sweep"
                    : "Sweep the axes gently"
            }
          >
            <span className="tl-sweep-icon" aria-hidden="true">
              <PlayIcon paused={sweep} />
            </span>
            <span>
              {reducedMotion
                ? "Motion reduced"
                : !variable
                  ? "No axes"
                  : sweep
                    ? "Pause axes"
                    : "Play axes"}
            </span>
          </button>
          <span className="tl-foot-note">
            {loading && !font
              ? "Loading the font file"
              : error
                ? "Fallback face in use"
                : "Click any line to edit it"}
          </span>
        </div>
        <span className="tl-foot-meta">
          {viewport}px viewport · body {formatPx(bodyPx)}px · rhythm{" "}
          {formatPx(rhythmPx)}px
        </span>
      </footer>
    </div>
  );
}
