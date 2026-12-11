"use client";
import "./motion-bench.css";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from "react";
import {
  Button,
  CodeTabs,
  ExportBar,
  Group,
  LabFrame,
  Segmented,
  Select,
  Slider,
  Toggle,
  copyText,
  downloadText,
  useRaf,
  useReducedMotion,
  useToast,
} from "@/components/lab-kit";
import {
  BENCHES,
  DEFAULT_SETTINGS,
  LIMITS,
  clamp,
  round,
  type BenchId,
  type Bezier,
  type CurveMode,
  type CurveSettings,
  type Frame,
  type SpringParams,
} from "./model";
import {
  buildCurve,
  curveTitle,
  fmtMs,
  frameCount,
  overshootLabel,
  type MotionCurve,
} from "./curve";
import { matchingPreset, PRESETS, presetById } from "./presets";
import { decodeShare, encodeShare } from "./share";
import { cssCode, exportTabs } from "./codegen";
import { regimeLabel } from "./spring";
import { CurveGraph } from "./graph";
import { Bench, type BenchRenderer } from "./benches";

const ACID = "#e5e94b";
const CORAL = "#ff795b";
const HOLD_MS = 520;
const SPEEDS = [1, 0.5, 0.25, 0.1] as const;

const BENCH_HINTS: Record<BenchId, string> = {
  sheet: "A bottom sheet rises over a dimmed library.",
  press: "A primary action releases from a pressed state.",
  toggle: "A switch settles into its on state.",
  reorder: "Four cards trade places with a FLIP move.",
  modal: "A dialog scales in over the page.",
  toast: "A notification arrives above the dock.",
  counter: "A number and its bars count to target.",
  drag: "Drag and flick; velocity decides the snap.",
};

function sparkPath(curve: MotionCurve): string {
  const n = 22;
  const low = Math.min(0, curve.min);
  const high = Math.max(1, curve.max);
  const span = Math.max(0.2, high - low);
  let d = "";
  for (let i = 0; i <= n; i++) {
    const x = (i / n) * 40;
    const v = curve.normalized(i / n);
    const y = 24 - ((v - low) / span) * 22;
    d += `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
  }
  return d;
}

function NumberField({
  label,
  value,
  min,
  max,
  step,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (n: number) => void;
}) {
  const [text, setText] = useState(value.toFixed(2));
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setText(value.toFixed(2));
  }, [value]);
  return (
    <label className="mb-num">
      <span>{label}</span>
      <input
        type="number"
        inputMode="decimal"
        value={text}
        min={min}
        max={max}
        step={step}
        onFocus={() => {
          focused.current = true;
        }}
        onChange={(e) => {
          const raw = e.target.value;
          setText(raw);
          const n = Number(raw);
          if (raw.trim() !== "" && Number.isFinite(n)) {
            onChange(round(clamp(n, min, max), 3));
          }
        }}
        onBlur={() => {
          focused.current = false;
          const n = Number(text);
          if (text.trim() !== "" && Number.isFinite(n)) {
            const next = round(clamp(n, min, max), 3);
            onChange(next);
            setText(next.toFixed(2));
          } else {
            setText(value.toFixed(2));
          }
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
      />
    </label>
  );
}

function BenchSide({
  side,
  curve,
  bench,
  register,
  solo,
  index,
}: {
  side: "a" | "b";
  curve: MotionCurve;
  bench: BenchId;
  register: (renderer: BenchRenderer) => () => void;
  solo: boolean;
  index: number;
}) {
  const accent = side === "a" ? ACID : CORAL;
  return (
    <div
      className={`mb-side${solo ? " is-solo" : ""}`}
      style={{ ["--mb-accent" as string]: accent } as CSSProperties}
    >
      <div className="mb-side-head">
        <span className="mb-side-tag">
          <i aria-hidden="true" />
          {side.toUpperCase()} · {side === "a" ? "Live" : "Pinned"}
        </span>
        <span className="mb-side-mode">{curveTitle(curve.mode)}</span>
        <span className="mb-side-val">
          {fmtMs(curve.durationMs)} · {overshootLabel(curve.overshoot)}
        </span>
      </div>
      <div className="mb-side-view">
        {solo ? (
          <div className="mb-side-info">
            <span className="mb-info-kicker">
              Test {String(index + 1).padStart(2, "0")} / 08
            </span>
            <strong className="mb-info-name">
              {BENCHES.find((b) => b.id === bench)?.label}
            </strong>
            <p className="mb-info-copy">{BENCH_HINTS[bench]}</p>
            <dl className="mb-info-list">
              <div>
                <dt>Settle</dt>
                <dd>{fmtMs(curve.durationMs)}</dd>
              </div>
              <div>
                <dt>Overshoot</dt>
                <dd>{overshootLabel(curve.overshoot)}</dd>
              </div>
              <div>
                <dt>Peak</dt>
                <dd>{fmtMs(curve.peakMs)}</dd>
              </div>
              <div>
                <dt>Frames</dt>
                <dd>{frameCount(curve.durationMs)}</dd>
              </div>
            </dl>
            <span className="mb-info-foot">
              {curve.mode === "bezier"
                ? "Drag the points above. Every test runs on one clock."
                : "Tune the spring in the panel. Every test runs on one clock."}
            </span>
          </div>
        ) : null}
        <div className="mb-side-slot">
          <Bench id={bench} side={side} curve={curve} register={register} />
        </div>
        <span className="mb-corner mb-corner--tl" aria-hidden="true" />
        <span className="mb-corner mb-corner--tr" aria-hidden="true" />
        <span className="mb-corner mb-corner--bl" aria-hidden="true" />
        <span className="mb-corner mb-corner--br" aria-hidden="true" />
      </div>
    </div>
  );
}

export default function MotionBench() {
  const reduced = useReducedMotion();
  const [toast, sayToast] = useToast(2200);
  const [settings, setSettings] = useState<CurveSettings>(DEFAULT_SETTINGS);
  const [bench, setBench] = useState<BenchId>(BENCHES[0].id);
  const [pinned, setPinned] = useState<CurveSettings>(
    () => presetById("bouncy")?.settings ?? DEFAULT_SETTINGS,
  );
  const [compare, setCompare] = useState(false);
  const [speed, setSpeed] = useState<number>(1);
  const [loop, setLoop] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [onScreen, setOnScreen] = useState(true);
  const [stops, setStops] = useState(64);

  const shellRef = useRef<HTMLDivElement>(null);
  const timeRef = useRef<HTMLSpanElement>(null);
  const frameRef = useRef<HTMLSpanElement>(null);
  const fillRef = useRef<HTMLSpanElement>(null);
  const scrubRef = useRef<HTMLInputElement>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const wall = useRef(0);
  const calm = useRef(false);
  const renderers = useRef(new Set<BenchRenderer>());

  const register = useCallback((renderer: BenchRenderer) => {
    renderers.current.add(renderer);
    return () => {
      renderers.current.delete(renderer);
    };
  }, []);

  const curveA = useMemo(() => buildCurve(settings), [settings]);
  const curveB = useMemo(() => buildCurve(pinned), [pinned]);
  const total = compare ? Math.max(curveA.durationMs, curveB.durationMs) : curveA.durationMs;

  const paint = useCallback(
    (t: number) => {
      const at = Math.min(Math.max(0, t), total);
      const frame: Frame = {
        wall: at,
        a: { t: Math.min(at, curveA.durationMs), p: curveA.valueAt(at) },
        b: { t: Math.min(at, curveB.durationMs), p: curveB.valueAt(at) },
      };
      renderers.current.forEach((fn) => fn(frame));
      if (timeRef.current) timeRef.current.textContent = `${Math.round(at)}ms`;
      if (frameRef.current) {
        frameRef.current.textContent = `${Math.min(
          frameCount(total),
          Math.floor(at / (1000 / 60)),
        )} / ${frameCount(total)}`;
      }
      if (fillRef.current) {
        fillRef.current.style.transform = `scaleX(${(at / total).toFixed(4)})`;
      }
      if (scrubRef.current) scrubRef.current.value = String(Math.round(at));
    },
    [curveA, curveB, total],
  );
  const paintRef = useRef(paint);
  useEffect(() => {
    paintRef.current = paint;
  });

  const restart = useCallback(() => {
    calm.current = false;
    wall.current = 0;
    paint(0);
    setPlaying(true);
  }, [paint]);

  useRaf(
    (dt) => {
      wall.current += dt * 1000 * speed;
      if (wall.current >= total + HOLD_MS) {
        if (loop) {
          wall.current = 0;
          paint(0);
          return;
        }
        wall.current = total;
        paint(total);
        setPlaying(false);
        return;
      }
      paint(wall.current);
    },
    playing && onScreen,
  );

  // First frame: restore the hash, then either play or show the calm end state.
  useEffect(() => {
    const shared = decodeShare(window.location.hash);
    /* eslint-disable react-hooks/set-state-in-effect -- hydration must start from the server-rendered defaults, then adopt the hash */
    if (shared) {
      setSettings(shared.settings);
      setBench(shared.bench);
    }
    calm.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    wall.current = calm.current ? Number.MAX_SAFE_INTEGER : 0;
    paintRef.current(wall.current);
    if (!calm.current) setPlaying(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  // Repaint whenever the curve, timeline or layout changes.
  useEffect(() => {
    const next = calm.current ? total : Math.min(wall.current, total);
    wall.current = next;
    paint(next);
  }, [paint, total]);

  useEffect(() => {
    if (!reduced) return;
    calm.current = true;
    /* eslint-disable-next-line react-hooks/set-state-in-effect -- the OS motion preference pauses playback after hydration */
    setPlaying(false);
    wall.current = Number.MAX_SAFE_INTEGER;
    paintRef.current(wall.current);
  }, [reduced]);

  useEffect(() => {
    const el = shellRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => setOnScreen(entry.isIntersecting),
      { threshold: 0.01 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const patchSpring = (patch: Partial<SpringParams>) =>
    setSettings((s) => ({ ...s, spring: { ...s.spring, ...patch } }));
  const patchPerceptual = (patch: Partial<CurveSettings["perceptual"]>) =>
    setSettings((s) => ({ ...s, perceptual: { ...s.perceptual, ...patch } }));
  const patchBezier = (patch: Partial<Bezier>) =>
    setSettings((s) => ({ ...s, bezier: { ...s.bezier, ...patch } }));

  const changeMode = (mode: CurveMode) => {
    setSettings((s) => ({ ...s, mode }));
    restart();
  };

  const choosePreset = (presetSettings: CurveSettings) => {
    setSettings(presetSettings);
    restart();
  };

  const changeBench = (id: BenchId) => {
    setBench(id);
    restart();
  };

  const toggleCompare = (value: boolean) => {
    setCompare(value);
    restart();
  };

  const pinB = () => {
    setPinned(settings);
    setCompare(true);
    restart();
  };

  const swap = () => {
    const a = settings;
    setSettings(pinned);
    setPinned(a);
    restart();
  };

  const reset = () => {
    setSettings(DEFAULT_SETTINGS);
    setPinned(presetById("bouncy")?.settings ?? DEFAULT_SETTINGS);
    setBench(BENCHES[0].id);
    setCompare(false);
    try {
      window.history.replaceState(
        null,
        "",
        window.location.pathname + window.location.search,
      );
    } catch {}
    restart();
    sayToast("Back to the default curve");
  };

  const share = async () => {
    const hash = encodeShare({ settings, bench });
    let url = `${window.location.origin}${window.location.pathname}${hash}`;
    try {
      window.history.replaceState(null, "", hash);
      url = window.location.href;
    } catch {}
    const ok = await copyText(url);
    sayToast(ok ? "Share link copied" : "Share link is in the address bar");
  };

  const downloadCss = () => {
    downloadText(cssCode(curveA, stops), "motion-bench.css", "text/css");
    sayToast("CSS downloaded");
  };

  const scrub = (value: number) => {
    calm.current = false;
    setPlaying(false);
    wall.current = clamp(value, 0, total);
    paint(wall.current);
  };

  const onTabKey = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let next = -1;
    if (e.key === "ArrowRight") next = (index + 1) % BENCHES.length;
    else if (e.key === "ArrowLeft") next = (index - 1 + BENCHES.length) % BENCHES.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = BENCHES.length - 1;
    if (next < 0) return;
    e.preventDefault();
    changeBench(BENCHES[next].id);
    requestAnimationFrame(() => tabRefs.current[next]?.focus());
  };

  const activePreset = matchingPreset(settings);
  const presetPaths = useMemo(
    () =>
      PRESETS.map((preset) => ({
        preset,
        d: sparkPath(buildCurve(preset.settings)),
      })),
    [],
  );
  const tabs = useMemo(() => exportTabs(curveA, stops), [curveA, stops]);
  const benchLabel = BENCHES.find((b) => b.id === bench)?.label ?? "";
  const duration = total;

  const stage = (
    <div className="mb-shell" ref={shellRef}>
      <div className="mb-rail">
        <span className="mb-brand">
          <span className="mb-mark" aria-hidden="true" />
          Motion Bench
        </span>
        <span className="mb-live" data-playing={playing}>
          <i aria-hidden="true" />
          {playing ? "Live" : "Paused"}
        </span>
        <span className="mb-rail-spacer" />
        <span className="mb-rail-sum">
          {activePreset ? activePreset.name : "Custom"} · {curveTitle(settings.mode)}
        </span>
        <span className="mb-rail-dur">{fmtMs(total)}</span>
        {reduced ? <span className="mb-rail-tag">Reduced motion</span> : null}
      </div>

      <div className="mb-tabs" role="tablist" aria-label="Test bench">
        {BENCHES.map((item, index) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            id={`mb-tab-${item.id}`}
            aria-controls="mb-bench-panel"
            aria-selected={bench === item.id}
            tabIndex={bench === item.id ? 0 : -1}
            className="mb-tab"
            ref={(el) => {
              tabRefs.current[index] = el;
            }}
            onClick={() => changeBench(item.id)}
            onKeyDown={(e) => onTabKey(e, index)}
          >
            {item.label}
          </button>
        ))}
      </div>

      <CurveGraph
        curveA={curveA}
        curveB={curveB}
        compare={compare}
        total={total}
        register={register}
        onBezierChange={(next) => patchBezier(next)}
      />

      <div
        className={`mb-bench${compare ? " is-compare" : ""}`}
        id="mb-bench-panel"
        role="tabpanel"
        aria-labelledby={`mb-tab-${bench}`}
      >
        <BenchSide
          side="a"
          curve={curveA}
          bench={bench}
          register={register}
          solo={!compare}
          index={BENCHES.findIndex((b) => b.id === bench)}
        />
        {compare ? (
          <BenchSide
            side="b"
            curve={curveB}
            bench={bench}
            register={register}
            solo={false}
            index={BENCHES.findIndex((b) => b.id === bench)}
          />
        ) : null}
      </div>

      <div className="mb-transport">
        <button
          type="button"
          className="mb-replay"
          onClick={restart}
          aria-label="Replay the move"
        >
          <svg viewBox="0 0 16 16" aria-hidden="true" width="14" height="14">
            <path d="M5 3.5 12 8l-7 4.5z" fill="currentColor" />
          </svg>
          <span>Replay</span>
        </button>
        <button
          type="button"
          className="mb-chip"
          aria-pressed={loop}
          onClick={() => setLoop((v) => !v)}
        >
          Loop
        </button>
        <div className="mb-speed" role="group" aria-label="Playback speed">
          {SPEEDS.map((value) => (
            <button
              key={value}
              type="button"
              className="mb-speed-btn"
              aria-pressed={speed === value}
              onClick={() => setSpeed(value)}
            >
              {value === 1 ? "1×" : `${value}×`}
            </button>
          ))}
        </div>
        <div className="mb-timeline">
          <span className="mb-timeline-track" aria-hidden="true">
            <span className="mb-timeline-fill" ref={fillRef} />
          </span>
          <input
            ref={scrubRef}
            type="range"
            min={0}
            max={Math.round(duration)}
            step={1}
            defaultValue={0}
            aria-label="Scrub the timeline"
            onPointerDown={() => {
              calm.current = false;
              setPlaying(false);
            }}
            onChange={(e) => scrub(Number(e.target.value))}
          />
        </div>
        <span className="mb-readout" aria-label="Playback position">
          <span ref={timeRef}>0ms</span>
          <span className="mb-readout-sep">/</span>
          <span ref={frameRef}>0 / {frameCount(total)}</span>
        </span>
        <button
          type="button"
          className="mb-chip mb-chip--compare"
          aria-pressed={compare}
          onClick={() => toggleCompare(!compare)}
        >
          A/B
        </button>
      </div>

      <span className="mb-sr" aria-live="polite">
        {`${benchLabel} test bench, ${curveTitle(settings.mode)} curve`}
      </span>
    </div>
  );

  const panel = (
    <>
      <Group title="Curve" hint={curveTitle(settings.mode)}>
        <Segmented
          label="Model"
          value={settings.mode}
          options={[
            { value: "bezier", label: "Bezier" },
            { value: "spring", label: "Spring" },
            { value: "perceptual", label: "Perceptual" },
          ]}
          onChange={changeMode}
        />
        {settings.mode === "bezier" ? (
          <>
            <Slider
              label="Duration"
              value={settings.durationMs}
              min={LIMITS.duration.min}
              max={LIMITS.duration.max}
              step={10}
              unit="ms"
              onChange={(v) => setSettings((s) => ({ ...s, durationMs: v }))}
            />
            <div className="mb-numbers">
              <NumberField
                label="X1"
                value={settings.bezier.x1}
                min={0}
                max={1}
                step={0.01}
                onChange={(v) => patchBezier({ x1: v })}
              />
              <NumberField
                label="Y1"
                value={settings.bezier.y1}
                min={LIMITS.y.min}
                max={LIMITS.y.max}
                step={0.01}
                onChange={(v) => patchBezier({ y1: v })}
              />
              <NumberField
                label="X2"
                value={settings.bezier.x2}
                min={0}
                max={1}
                step={0.01}
                onChange={(v) => patchBezier({ x2: v })}
              />
              <NumberField
                label="Y2"
                value={settings.bezier.y2}
                min={LIMITS.y.min}
                max={LIMITS.y.max}
                step={0.01}
                onChange={(v) => patchBezier({ y2: v })}
              />
            </div>
            <p className="mb-help">
              x stays inside the move. y may pass it, which is how overshoot
              and anticipation appear.
            </p>
          </>
        ) : null}
        {settings.mode === "spring" ? (
          <>
            <Slider
              label="Stiffness"
              value={settings.spring.stiffness}
              min={LIMITS.stiffness.min}
              max={LIMITS.stiffness.max}
              step={1}
              onChange={(v) => patchSpring({ stiffness: v })}
            />
            <Slider
              label="Damping"
              value={settings.spring.damping}
              min={LIMITS.damping.min}
              max={LIMITS.damping.max}
              step={1}
              onChange={(v) => patchSpring({ damping: v })}
            />
            <Slider
              label="Mass"
              value={settings.spring.mass}
              min={LIMITS.mass.min}
              max={LIMITS.mass.max}
              step={0.1}
              format={(v) => v.toFixed(1)}
              onChange={(v) => patchSpring({ mass: round(v, 2) })}
            />
            <Slider
              label="Initial velocity"
              value={settings.spring.velocity}
              min={LIMITS.velocity.min}
              max={LIMITS.velocity.max}
              step={0.1}
              format={(v) => v.toFixed(1)}
              onChange={(v) => patchSpring({ velocity: round(v, 2) })}
            />
            {curveA.spring ? (
              <p className="mb-help">
                ζ {curveA.spring.zeta.toFixed(2)} ·{" "}
                {regimeLabel(curveA.spring.regime)} · settles in{" "}
                {fmtMs(curveA.durationMs)}
              </p>
            ) : null}
          </>
        ) : null}
        {settings.mode === "perceptual" ? (
          <>
            <Slider
              label="Response"
              value={settings.perceptual.response}
              min={LIMITS.response.min}
              max={LIMITS.response.max}
              step={0.01}
              unit="s"
              format={(v) => v.toFixed(2)}
              onChange={(v) => patchPerceptual({ response: v })}
            />
            <Slider
              label="Bounce"
              value={settings.perceptual.bounce}
              min={LIMITS.bounce.min}
              max={LIMITS.bounce.max}
              step={0.01}
              format={(v) => v.toFixed(2)}
              onChange={(v) => patchPerceptual({ bounce: v })}
            />
            <p className="mb-help">
              The Apple pair: a response time and a bounce amount, resolved to
              a damped spring. Bounce 0 is critically damped.
            </p>
          </>
        ) : null}
      </Group>

      <Group title="Presets" hint={`${PRESETS.length} starts`}>
        <div className="mb-presets">
          {presetPaths.map(({ preset, d }) => (
            <button
              key={preset.id}
              type="button"
              className="mb-preset"
              aria-pressed={activePreset?.id === preset.id}
              title={preset.note}
              onClick={() => choosePreset(preset.settings)}
            >
              <svg viewBox="0 0 40 26" aria-hidden="true">
                <path d={d} />
              </svg>
              <span>{preset.name}</span>
            </button>
          ))}
        </div>
      </Group>

      <Group title="Compare" hint={compare ? "A / B" : "one curve"}>
        <Toggle
          label="A/B compare"
          checked={compare}
          onChange={toggleCompare}
        />
        <div className="mb-pair">
          <div className="mb-pair-row">
            <span className="mb-pair-tag" style={{ color: ACID }}>A</span>
            <code>{curveTitle(curveA.mode)} · {fmtMs(curveA.durationMs)}</code>
          </div>
          <div className="mb-pair-row">
            <span className="mb-pair-tag" style={{ color: CORAL }}>B</span>
            <code>{curveTitle(curveB.mode)} · {fmtMs(curveB.durationMs)}</code>
          </div>
        </div>
        <ExportBar>
          <Button variant="ghost" onClick={pinB}>
            Pin current as B
          </Button>
          <Button variant="quiet" onClick={swap}>
            Swap A / B
          </Button>
        </ExportBar>
        <p className="mb-help">
          B keeps its own settings while you edit A, so both benches run the
          same move with different timing.
        </p>
      </Group>

      <Group title="Export" hint={`${stops} stops`}>
        <Select
          label="linear() samples"
          value={String(stops)}
          options={[
            { value: "32", label: "32 stops" },
            { value: "48", label: "48 stops" },
            { value: "64", label: "64 stops" },
            { value: "96", label: "96 stops" },
          ]}
          onChange={(v) => setStops(Number(v))}
        />
        <CodeTabs tabs={tabs} />
        <ExportBar>
          <Button variant="primary" onClick={share}>
            Share link
          </Button>
          <Button variant="ghost" onClick={downloadCss}>
            Download CSS
          </Button>
        </ExportBar>
        <div className="mb-reset-row">
          <Button variant="quiet" onClick={reset}>
            Reset bench
          </Button>
        </div>
        <p className="mb-help">
          The CSS tab uses the exact sampled curve with a cubic-bezier
          fallback. Share links carry the curve in the URL hash only.
        </p>
      </Group>
    </>
  );

  return (
    <LabFrame
      slug="motion-bench"
      stage={stage}
      panel={panel}
      stageTone="dark"
      toast={toast}
    />
  );
}
