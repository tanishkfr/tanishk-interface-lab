/**
 * A small hand-written Verlet solver for the Kinetic Type experiment.
 *
 * Every glyph is a body with a position, a previous position (Verlet keeps
 * velocity implicitly), an angle and a previous angle. Bodies collide with the
 * floor and the side walls through a few circle probes laid across the glyph,
 * which is cheap and reads as a chunky, slightly rounded letter. Glyph-to-glyph
 * contacts use the same probes and are only enabled for the Drop behaviour,
 * where a pile is the point.
 *
 * No physics library, no fixed assumptions about units beyond pixels and
 * seconds. Everything is guarded so a bad frame can never poison the state.
 */

export interface Body {
  id: number;
  /** Centre of the glyph, in stage pixels. */
  x: number;
  y: number;
  /** Previous centre. Velocity is (x - px) per integration step. */
  px: number;
  py: number;
  /** Rotation, radians. */
  angle: number;
  pa: number;
  /** Base glyph box, before `scale`. */
  w: number;
  h: number;
  /** Render and collision scale, animated between behaviours. */
  scale: number;
  mass: number;
  invMass: number;
  /** Acceleration for the next step, pixels per second squared. */
  ax: number;
  ay: number;
  /** Angular acceleration for the next step, radians per second squared. */
  torque: number;
  /** Dragged by a pointer: integration is skipped. */
  held: boolean;
  /** True when a floor or wall contact was solved this step. */
  supported: boolean;
}

export interface StepOptions {
  /** Downward acceleration in px/s². */
  gravity: number;
  /** 0..0.95 vertical restitution. */
  bounce: number;
  /** Horizontal velocity retained at a floor contact (0..1 kept). */
  friction?: number;
  /** Velocity loss per second, e.g. 0.6 keeps 55% after a second. */
  damping?: number;
  /** Angular velocity loss per second. */
  angularDamping?: number;
  /** Floor y in stage pixels. */
  floor: number;
  /** Horizontal walls. */
  left?: number;
  right?: number;
  /** Hard speed cap, px/s. */
  maxSpeed?: number;
  /** Hard spin cap, rad/s. */
  maxAngular?: number;
  /** Solver iterations for contacts. Two is plenty at 60fps. */
  iterations?: number;
  /** Glyph-to-glyph contacts. On for Drop, off for typeset behaviours. */
  contacts?: boolean;
}

export const DEFAULT_STEP: Required<Omit<StepOptions, "floor">> = {
  gravity: 0,
  bounce: 0.36,
  friction: 0.18,
  damping: 0.4,
  angularDamping: 0.9,
  left: 0,
  right: Infinity,
  maxSpeed: 2600,
  maxAngular: 14,
  iterations: 2,
  contacts: false,
};

export const clamp = (value: number, min: number, max: number) =>
  value < min ? min : value > max ? max : value;

export function makeBody(
  id: number,
  x: number,
  y: number,
  w: number,
  h: number,
  angle = 0,
): Body {
  return {
    id,
    x,
    y,
    px: x,
    py: y,
    angle,
    pa: angle,
    w: Math.max(1, w),
    h: Math.max(1, h),
    scale: 1,
    mass: 1,
    invMass: 1,
    ax: 0,
    ay: 0,
    torque: 0,
    held: false,
    supported: false,
  };
}

/** The circle probes used for collision, in local (unrotated) coordinates. */
export function bodyProbes(body: Body): { x: number; y: number; r: number }[] {
  const w = Math.max(2, body.w * body.scale);
  const h = Math.max(2, body.h * body.scale);
  const r = Math.max(3, h * 0.33);
  const span = Math.max(0, w - r * 1.4);
  if (span < r * 0.35) return [{ x: 0, y: 0, r }];
  const n = w > h * 1.6 ? 4 : 3;
  const probes: { x: number; y: number; r: number }[] = [];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    probes.push({ x: (t - 0.5) * span, y: 0, r });
  }
  return probes;
}

export function bodyRadius(body: Body): number {
  return Math.hypot(body.w, body.h) * body.scale * 0.5;
}

export function setVelocity(body: Body, vx: number, vy: number, dt: number) {
  body.px = body.x - vx * dt;
  body.py = body.y - vy * dt;
}

export function bodyVelocity(body: Body, dt: number) {
  return dt > 0
    ? { x: (body.x - body.px) / dt, y: (body.y - body.py) / dt }
    : { x: 0, y: 0 };
}

export function setAngularVelocity(body: Body, omega: number, dt: number) {
  body.pa = body.angle - omega * dt;
}

export function bodyAngularVelocity(body: Body, dt: number) {
  return dt > 0 ? (body.angle - body.pa) / dt : 0;
}

function finite(body: Body, opts: Required<Omit<StepOptions, "floor">> & { floor: number }) {
  if (
    !Number.isFinite(body.x) ||
    !Number.isFinite(body.y) ||
    !Number.isFinite(body.px) ||
    !Number.isFinite(body.py) ||
    !Number.isFinite(body.angle) ||
    !Number.isFinite(body.pa)
  ) {
    const width = Number.isFinite(opts.right) ? opts.right : 800;
    body.x = clamp(Number.isFinite(body.x) ? body.x : width / 2, 0, width);
    body.y = clamp(Number.isFinite(body.y) ? body.y : opts.floor - body.h, -4000, opts.floor - 2);
    body.px = body.x;
    body.py = body.y;
    body.angle = Number.isFinite(body.angle) ? body.angle : 0;
    body.pa = body.angle;
  }
}

/** Worldwide velocity cap shared by integration and impulses. */
function capVelocity(body: Body, maxSpeed: number, dt: number) {
  const vx = body.x - body.px;
  const vy = body.y - body.py;
  const max = maxSpeed * dt;
  const speed = Math.hypot(vx, vy);
  if (speed > max && speed > 0) {
    const k = max / speed;
    body.px = body.x - vx * k;
    body.py = body.y - vy * k;
  }
}

function integrate(
  bodies: Body[],
  dt: number,
  opts: Required<Omit<StepOptions, "floor">> & { floor: number },
) {
  const linearDrag = Math.exp(-Math.max(0, opts.damping) * dt);
  const angularDrag = Math.exp(-Math.max(0, opts.angularDamping) * dt);
  for (const body of bodies) {
    body.supported = false;
    if (body.held) {
      body.ax = 0;
      body.ay = 0;
      body.torque = 0;
      continue;
    }
    let vx = (body.x - body.px) * linearDrag;
    let vy = (body.y - body.py) * linearDrag;
    const maxDisp = opts.maxSpeed * dt;
    const speed = Math.hypot(vx, vy);
    if (speed > maxDisp && speed > 0) {
      const k = maxDisp / speed;
      vx *= k;
      vy *= k;
    }
    let av = (body.angle - body.pa) * angularDrag;
    const maxAngle = opts.maxAngular * dt;
    if (Math.abs(av) > maxAngle) av = Math.sign(av) * maxAngle;
    if (Number.isFinite(av)) {
      body.pa = body.angle;
      body.angle += av + (body.torque * dt * dt) / 2;
      if (!Number.isFinite(body.angle)) body.angle = body.pa;
    }
    const oldX = body.x;
    const oldY = body.y;
    body.x += vx + (body.ax * dt * dt) / 2;
    body.y += vy + ((body.ay + opts.gravity) * dt * dt) / 2;
    body.px = oldX;
    body.py = oldY;
    body.ax = 0;
    body.ay = 0;
    body.torque = 0;
    finite(body, opts);
    capVelocity(body, opts.maxSpeed, dt);
  }
}

interface Contact {
  a: Body;
  b: Body;
  nx: number;
  ny: number;
  depth: number;
}

function contactBetween(a: Body, b: Body): Contact | null {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const reach = bodyRadius(a) + bodyRadius(b);
  if (dx * dx + dy * dy > reach * reach) return null;
  const probesA = bodyProbes(a);
  const probesB = bodyProbes(b);
  const cosA = Math.cos(a.angle);
  const sinA = Math.sin(a.angle);
  const cosB = Math.cos(b.angle);
  const sinB = Math.sin(b.angle);
  let best: Contact | null = null;
  for (const pa of probesA) {
    const ax = a.x + pa.x * cosA;
    const ay = a.y + pa.x * sinA;
    for (const pb of probesB) {
      const bx = b.x + pb.x * cosB;
      const by = b.y + pb.x * sinB;
      const ddx = bx - ax;
      const ddy = by - ay;
      const min = pa.r + pb.r;
      const distSq = ddx * ddx + ddy * ddy;
      if (distSq >= min * min) continue;
      const dist = Math.sqrt(distSq) || 0.0001;
      const depth = min - dist;
      if (!best || depth > best.depth) {
        best = { a, b, nx: ddx / dist, ny: ddy / dist, depth };
      }
    }
  }
  return best;
}

function solveContacts(
  bodies: Body[],
  dt: number,
  opts: Required<Omit<StepOptions, "floor">> & { floor: number },
) {
  for (let i = 0; i < bodies.length; i++) {
    for (let j = i + 1; j < bodies.length; j++) {
      const a = bodies[i];
      const b = bodies[j];
      if (a.held && b.held) continue;
      const contact = contactBetween(a, b);
      if (!contact) continue;
      const { nx, ny, depth } = contact;
      const inv = a.invMass + b.invMass;
      if (inv <= 0) continue;
      const shift = depth / inv;
      const ax = nx * shift * a.invMass;
      const ay = ny * shift * a.invMass;
      const bx = nx * shift * b.invMass;
      const by = ny * shift * b.invMass;
      if (!a.held) {
        a.x -= ax;
        a.y -= ay;
        a.px -= ax;
        a.py -= ay;
      }
      if (!b.held) {
        b.x += bx;
        b.y += by;
        b.px += bx;
        b.py += by;
      }
      const va = a.held ? { x: 0, y: 0 } : bodyVelocity(a, dt);
      const vb = b.held ? { x: 0, y: 0 } : bodyVelocity(b, dt);
      const relative = (vb.x - va.x) * nx + (vb.y - va.y) * ny;
      if (relative >= 0) continue;
      const bounce = opts.bounce;
      const impulse = (-(1 + bounce) * relative) / inv;
      if (!a.held) {
        setVelocity(
          a,
          va.x - nx * impulse * a.invMass,
          va.y - ny * impulse * a.invMass,
          dt,
        );
      }
      if (!b.held) {
        setVelocity(
          b,
          vb.x + nx * impulse * b.invMass,
          vb.y + ny * impulse * b.invMass,
          dt,
        );
      }
    }
  }
}

function solveBounds(
  bodies: Body[],
  dt: number,
  opts: Required<Omit<StepOptions, "floor">> & { floor: number },
) {
  const left = opts.left;
  const right = opts.right;
  for (const body of bodies) {
    if (body.held) continue;
    const probes = bodyProbes(body);
    const cos = Math.cos(body.angle);
    const sin = Math.sin(body.angle);
    let floorPen = 0;
    let contactX = body.x;
    let leftPen = 0;
    let rightPen = 0;
    for (const probe of probes) {
      const x = body.x + probe.x * cos;
      const y = body.y + probe.x * sin;
      const floor = y + probe.r - opts.floor;
      if (floor > floorPen) {
        floorPen = floor;
        contactX = x;
      }
      if (x - probe.r < left) leftPen = Math.max(leftPen, left - (x - probe.r));
      if (x + probe.r > right) rightPen = Math.max(rightPen, x + probe.r - right);
    }
    if (leftPen > 0) {
      body.x += leftPen;
      body.px += leftPen;
      const vx = body.x - body.px;
      if (vx < 0) body.px = body.x + vx * opts.bounce;
    }
    if (rightPen > 0) {
      body.x -= rightPen;
      body.px -= rightPen;
      const vx = body.x - body.px;
      if (vx > 0) body.px = body.x + vx * opts.bounce;
    }
    if (floorPen > 0) {
      body.y -= floorPen;
      body.py -= floorPen;
      const vy = body.y - body.py;
      if (vy > 0) {
        body.py = body.y + vy * opts.bounce;
        const vx = body.x - body.px;
        const kept = 1 - clamp(opts.friction, 0, 0.9);
        body.px = body.x - vx * kept;
        const av = body.angle - body.pa;
        const kick = clamp((contactX - body.x) * vy * 0.00012, -0.008, 0.008);
        body.pa = body.angle - clamp(av * 0.9 + kick, -opts.maxAngular * dt, opts.maxAngular * dt);
      }
      body.supported = true;
    }
    capVelocity(body, opts.maxSpeed, dt);
  }
}

/**
 * Advance every body by `frameDt` seconds. The frame is split into up to four
 * substeps so a dropped speedster cannot tunnel through the floor, then contacts
 * are relaxed a couple of times. Positions, not forces, are corrected, which is
 * what keeps a 60-letter pile calm instead of jittering.
 */
export function stepWorld(bodies: Body[], options: StepOptions, frameDt: number) {
  const opts = { ...DEFAULT_STEP, ...options };
  const dtFrame = clamp(frameDt, 0, 1 / 20);
  if (dtFrame <= 0 || bodies.length === 0) return;
  const substeps = clamp(Math.ceil(dtFrame / (1 / 120)), 1, 4);
  const dt = dtFrame / substeps;
  for (let step = 0; step < substeps; step++) {
    integrate(bodies, dt, opts);
    for (let iteration = 0; iteration < opts.iterations; iteration++) {
      // Contacts first, bounds last: the final state of a frame must never be
      // inside the floor or a wall, whatever the pile did.
      if (opts.contacts) solveContacts(bodies, dt, opts);
      solveBounds(bodies, dt, opts);
    }
  }
}

/** Kinetic + gravitational energy, for the stability test. */
export function worldEnergy(
  bodies: Body[],
  gravity: number,
  floor: number,
  dt: number,
): number {
  let energy = 0;
  for (const body of bodies) {
    const v = bodyVelocity(body, dt);
    energy += 0.5 * body.mass * (v.x * v.x + v.y * v.y);
    energy += body.mass * gravity * Math.max(0, floor - body.y);
  }
  return energy;
}
