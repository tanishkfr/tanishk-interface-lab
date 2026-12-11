/**
 * Analytic damped harmonic oscillator with initial velocity, used for the
 * spring and perceptual curve modes. The closed form keeps the curve exact at
 * any time, which the frame scrubber and export sampling rely on.
 */
import { LIMITS, clamp, round, type SpringParams } from "./model.ts";

export type SpringRegime = "under" | "critical" | "over";

export type SpringModel = {
  params: SpringParams;
  /** Natural frequency, radians per second. */
  omega: number;
  /** Damping ratio. 1 is critical. */
  zeta: number;
  regime: SpringRegime;
  /** Time until the value stays within 0.1% of its target, in ms. */
  durationMs: number;
  /** Peak value above 1, as a fraction (0.134 = 13.4%). */
  overshoot: number;
  /** Largest value reached. */
  max: number;
  /** Smallest value reached. */
  min: number;
  peakMs: number;
  valueAt: (ms: number) => number;
  velocityAt: (ms: number) => number;
};

const SETTLE_EPSILON = 0.001;
const SCAN_STEP = 0.002;
const SCAN_LIMIT = 10;

export function solveSpring(input: SpringParams): SpringModel {
  const params: SpringParams = {
    stiffness: clamp(input.stiffness, LIMITS.stiffness.min, LIMITS.stiffness.max),
    damping: clamp(input.damping, LIMITS.damping.min, LIMITS.damping.max),
    mass: clamp(input.mass, LIMITS.mass.min, LIMITS.mass.max),
    velocity: clamp(input.velocity, LIMITS.velocity.min, LIMITS.velocity.max),
  };
  const omega = Math.sqrt(params.stiffness / params.mass);
  const zeta = params.damping / (2 * Math.sqrt(params.stiffness * params.mass));
  const regime: SpringRegime =
    Math.abs(zeta - 1) < 0.0005 ? "critical" : zeta < 1 ? "under" : "over";

  // displacement from the target: starts at -1, initial derivative is the release velocity
  const d0 = -1;
  const v0 = params.velocity;
  let value: (t: number) => number;
  let velocity: (t: number) => number;

  if (regime === "under") {
    const wd = omega * Math.sqrt(Math.max(1e-9, 1 - zeta * zeta));
    const a = d0;
    const b = (v0 + zeta * omega * d0) / wd;
    value = (t) => {
      const env = Math.exp(-zeta * omega * t);
      return 1 + env * (a * Math.cos(wd * t) + b * Math.sin(wd * t));
    };
    velocity = (t) => {
      const env = Math.exp(-zeta * omega * t);
      const cos = Math.cos(wd * t);
      const sin = Math.sin(wd * t);
      return env * ((-zeta * omega * a + wd * b) * cos + (-zeta * omega * b - wd * a) * sin);
    };
  } else if (regime === "critical") {
    const b = v0 + omega * d0;
    value = (t) => 1 + (d0 + b * t) * Math.exp(-omega * t);
    velocity = (t) => Math.exp(-omega * t) * (b - omega * (d0 + b * t));
  } else {
    const root = omega * Math.sqrt(zeta * zeta - 1);
    const r1 = -zeta * omega + root;
    const r2 = -zeta * omega - root;
    const c1 = (v0 - r2 * d0) / (r1 - r2);
    const c2 = d0 - c1;
    value = (t) => 1 + c1 * Math.exp(r1 * t) + c2 * Math.exp(r2 * t);
    velocity = (t) => r1 * c1 * Math.exp(r1 * t) + r2 * c2 * Math.exp(r2 * t);
  }

  // Sample once for settle time, overshoot and peak. 2 ms is finer than a frame.
  let max = 0;
  let min = 0;
  let peakMs = 0;
  let lastMoving = 0;
  for (let t = 0; t <= SCAN_LIMIT + 1e-9; t += SCAN_STEP) {
    const v = value(t);
    if (v > max) {
      max = v;
      peakMs = t * 1000;
    }
    if (v < min) min = v;
    if (Math.abs(v - 1) > SETTLE_EPSILON) lastMoving = t;
  }
  const durationMs = Math.max(
    100,
    Math.ceil((lastMoving + SCAN_STEP) * 1000),
  );

  const valueAt = (ms: number) => value(Math.max(0, ms) / 1000);
  const velocityAt = (ms: number) => velocity(Math.max(0, ms) / 1000);

  return {
    params,
    omega,
    zeta,
    regime,
    durationMs,
    overshoot: Math.max(0, max - 1),
    max,
    min,
    peakMs,
    valueAt,
    velocityAt,
  };
}

/**
 * Apple's perceptual parameters: a response time in seconds plus a bounce
 * amount from 0 (critically damped) to 1 (very springy). Mass is 1.
 */
export function springFromPerceptual(
  response: number,
  bounce: number,
): SpringParams {
  const r = clamp(response, LIMITS.response.min, LIMITS.response.max);
  const b = clamp(bounce, LIMITS.bounce.min, LIMITS.bounce.max);
  const omega = (2 * Math.PI) / r;
  const dampingFraction = clamp(1 - b, 0.05, 1);
  return {
    stiffness: round(omega * omega, 1),
    damping: round(2 * dampingFraction * omega, 1),
    mass: 1,
    velocity: 0,
  };
}

export function springToPerceptual(params: SpringParams) {
  const omega = Math.sqrt(
    clamp(params.stiffness, LIMITS.stiffness.min, LIMITS.stiffness.max) /
      clamp(params.mass, LIMITS.mass.min, LIMITS.mass.max),
  );
  const zeta =
    clamp(params.damping, LIMITS.damping.min, LIMITS.damping.max) /
    (2 * Math.sqrt(params.stiffness * params.mass));
  return {
    response: round((2 * Math.PI) / omega, 3),
    dampingFraction: round(clamp(zeta, 0, 1.5), 3),
  };
}

export function regimeLabel(regime: SpringRegime): string {
  return regime === "under" ? "Underdamped" : regime === "over" ? "Overdamped" : "Critical";
}
