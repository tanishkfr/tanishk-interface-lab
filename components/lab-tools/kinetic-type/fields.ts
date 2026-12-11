/**
 * Force fields for Kinetic Type: the wind gust field, the spring pull towards a
 * target, and the pointer's repulsion. Pure maths, no canvas, no clocks beyond
 * the time value the engine passes in.
 */

export interface Accel {
  ax: number;
  ay: number;
}

const clamp = (value: number, min: number, max: number) =>
  value < min ? min : value > max ? max : value;

/**
 * A curl-ish gust field. Two crossing sine bands read as a wind that travels
 * across the stage instead of a plain shake; `strength` is 0..1.
 */
export function windAccel(
  x: number,
  y: number,
  time: number,
  strength: number,
  phase = 0,
): Accel {
  const s = clamp(strength, 0, 1);
  if (s <= 0) return { ax: 0, ay: 0 };
  const ax =
    (Math.sin(y * 0.0115 + time * 1.25 + phase) * 0.72 +
      Math.sin(y * 0.031 - time * 2.05 + phase * 0.6) * 0.34 +
      Math.sin(time * 0.37 + phase) * 0.18) *
    760 *
    s;
  const ay =
    (Math.cos(x * 0.0095 - time * 1.05 + phase) * 0.42 +
      Math.sin(x * 0.026 + time * 0.63 + phase * 1.7) * 0.22) *
    300 *
    s;
  return {
    ax: clamp(ax, -1200, 1200),
    ay: clamp(ay, -600, 600),
  };
}

/** Spring acceleration pulling a body to a target; `stiffness` is 1/s². */
export function springAccel(
  x: number,
  y: number,
  targetX: number,
  targetY: number,
  stiffness: number,
): Accel {
  const k = Math.max(0, stiffness);
  return {
    ax: (targetX - x) * k,
    ay: (targetY - y) * k,
  };
}

/**
 * Pointer push: a smooth falloff inside `radius`, strongest at the centre.
 * Returns zero outside the radius so the common case is one distance check.
 */
export function pushAccel(
  x: number,
  y: number,
  pointerX: number,
  pointerY: number,
  radius: number,
  strength: number,
): Accel {
  if (radius <= 0 || strength <= 0) return { ax: 0, ay: 0 };
  const dx = x - pointerX;
  const dy = y - pointerY;
  const distSq = dx * dx + dy * dy;
  if (distSq > radius * radius) return { ax: 0, ay: 0 };
  const dist = Math.sqrt(distSq);
  if (dist < 0.0001) return { ax: strength * 0.35, ay: -strength * 0.35 };
  const falloff = 1 - dist / radius;
  const power = falloff * falloff * strength;
  return { ax: (dx / dist) * power, ay: (dy / dist) * power };
}

/**
 * The circle is a moving target, so the letter needs a gentle centrifugal
 * component to keep up with the ring rather than lagging inside it.
 */
export function orbitAccel(
  x: number,
  y: number,
  centerX: number,
  centerY: number,
  angularSpeed: number,
  stiffness: number,
): Accel {
  const dx = x - centerX;
  const dy = y - centerY;
  const k = Math.max(0, stiffness);
  const tangent = angularSpeed * angularSpeed;
  return {
    ax: -dx * k + dy * angularSpeed + dx * tangent * 0.02,
    ay: -dy * k - dx * angularSpeed + dy * tangent * 0.02,
  };
}

/** Smooth, monotonic 0..1 used to fade forces in after a behaviour switch. */
export function smoothstep(from: number, to: number, value: number): number {
  if (from === to) return value < from ? 0 : 1;
  const t = clamp((value - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
}
