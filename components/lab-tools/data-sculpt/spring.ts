/** A tiny damped spring, shared by every form. Pure and testable. */

export type Spring = { value: number; velocity: number };

export function springAt(value: number): Spring {
  return { value, velocity: 0 };
}

/**
 * Semi-implicit Euler with substeps so a long frame never explodes.
 * Stiffness 120 / damping 16 gives a soft overshoot at 60fps.
 */
export function stepSpring(
  spring: Spring,
  target: number,
  dt: number,
  stiffness = 120,
  damping = 16,
): void {
  const time = Math.min(Math.max(dt, 0), 0.05);
  const steps = Math.max(1, Math.ceil(time / 0.008));
  const h = time / steps;
  for (let i = 0; i < steps; i++) {
    const acceleration = (target - spring.value) * stiffness - spring.velocity * damping;
    spring.velocity += acceleration * h;
    spring.value += spring.velocity * h;
  }
}

export function settleSpring(spring: Spring, target: number): void {
  spring.value = target;
  spring.velocity = 0;
}
