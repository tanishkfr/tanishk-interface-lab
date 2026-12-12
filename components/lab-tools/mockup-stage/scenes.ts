/**
 * Scene and camera presets. Everything here is plain maths so the engine can
 * stay thin and the tests can check the framing without a GPU.
 */

export const SCENE_IDS = ["wall", "hero", "flat", "duo", "orbit"] as const;
export type SceneId = (typeof SCENE_IDS)[number];

export interface SceneSpec {
  id: SceneId;
  label: string;
  hint: string;
  /** Slider defaults applied when the scene is picked. */
  rotation: number;
  tilt: number;
}

export const SCENES: readonly SceneSpec[] = [
  {
    id: "wall",
    label: "Studio wall",
    hint: "A laptop and two phones on a painted wall, lit from one soft key.",
    rotation: 7,
    tilt: 4,
  },
  {
    id: "hero",
    label: "Hero",
    hint: "Angled, floating gently above a soft floor.",
    rotation: 16,
    tilt: 8,
  },
  {
    id: "flat",
    label: "Flat lay",
    hint: "Laid back, seen from above like a product flat lay.",
    rotation: 7,
    tilt: 58,
  },
  {
    id: "duo",
    label: "Duo",
    hint: "Two devices overlap, one leading and one behind.",
    rotation: 14,
    tilt: 7,
  },
  {
    id: "orbit",
    label: "Orbit",
    hint: "A slow drift around the hardware. Drag to take over.",
    rotation: 12,
    tilt: 9,
  },
];

const SCENE_MAP = new Map(SCENES.map((scene) => [scene.id, scene]));

export function sceneById(id: SceneId): SceneSpec {
  return SCENE_MAP.get(id) ?? SCENES[0];
}

export const CAMERA_PRESET_IDS = ["sweep", "half", "push"] as const;
export type CameraPresetId = (typeof CAMERA_PRESET_IDS)[number];

export interface CameraPreset {
  id: CameraPresetId;
  label: string;
  /** Total horizontal travel of the 6 second clip, in radians. */
  sweep: number;
  /** Extra elevation at the middle of the move, in radians. */
  lift: number;
  /** Distance change at the middle of the move. Negative pushes in. */
  dolly: number;
}

export const CAMERA_PRESETS: readonly CameraPreset[] = [
  { id: "sweep", label: "Sweep", sweep: 1.08, lift: 0.05, dolly: 0.01 },
  { id: "half", label: "Half turn", sweep: 1.82, lift: 0.09, dolly: 0.02 },
  { id: "push", label: "Push in", sweep: 0.42, lift: 0.02, dolly: -0.14 },
];

const CAMERA_PRESET_MAP = new Map(CAMERA_PRESETS.map((preset) => [preset.id, preset]));

export function cameraPresetById(id: CameraPresetId): CameraPreset {
  return CAMERA_PRESET_MAP.get(id) ?? CAMERA_PRESETS[0];
}

export const ROTATION_RANGE = { min: -60, max: 60 } as const;
export const TILT_RANGE = { min: -18, max: 66 } as const;

export const clampRotation = (degrees: number): number =>
  Math.min(ROTATION_RANGE.max, Math.max(ROTATION_RANGE.min, degrees));

export const clampTilt = (degrees: number): number =>
  Math.min(TILT_RANGE.max, Math.max(TILT_RANGE.min, degrees));

export const degrees = (radians: number): number => (radians * 180) / Math.PI;
export const radians = (degreesValue: number): number => (degreesValue * Math.PI) / 180;

export const clamp01 = (value: number): number =>
  Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;

export function easeInOut(value: number): number {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface Size3 {
  width: number;
  height: number;
  depth: number;
}

/**
 * Exact distance for an oriented box: every corner is projected into camera
 * space and pushed inside both fields of view. This accounts for the near face
 * of a wide device, which a bounding sphere would either clip or over-shrink.
 */
export function cameraDistanceForBox(
  size: Size3,
  azimuth: number,
  elevation: number,
  fovDegrees: number,
  aspect: number,
  padding = 1.06,
): number {
  const halfWidth = Math.abs(size.width) / 2;
  const halfHeight = Math.abs(size.height) / 2;
  const halfDepth = Math.abs(size.depth) / 2;
  const halfVertical = (Math.min(179, Math.max(10, fovDegrees)) * Math.PI) / 360;
  const halfHorizontal = Math.atan(
    Math.tan(halfVertical) * Math.max(0.2, Number.isFinite(aspect) ? aspect : 1),
  );
  const tanVertical = Math.max(0.02, Math.tan(halfVertical));
  const tanHorizontal = Math.max(0.02, Math.tan(halfHorizontal));
  const sinAz = Math.sin(azimuth);
  const cosAz = Math.cos(azimuth);
  const sinEl = Math.sin(elevation);
  const cosEl = Math.cos(elevation);

  let distance = 0.01;
  for (const x of [-halfWidth, halfWidth]) {
    for (const y of [-halfHeight, halfHeight]) {
      for (const z of [-halfDepth, halfDepth]) {
        const screenX = x * cosAz - z * sinAz;
        const screenY = y * cosEl - (x * sinAz + z * cosAz) * sinEl;
        const towardCamera = x * sinAz * cosEl + y * sinEl + z * cosAz * cosEl;
        distance = Math.max(
          distance,
          Math.abs(screenX) / tanHorizontal + towardCamera,
          Math.abs(screenY) / tanVertical + towardCamera,
        );
      }
    }
  }
  return distance * Math.max(0.7, padding);
}

/** Camera position for an azimuth (0 looks at the front) and an elevation. */
export function cameraPosition(
  azimuth: number,
  elevation: number,
  distance: number,
  target: Vec3 = { x: 0, y: 0, z: 0 },
): Vec3 {
  const cos = Math.cos(elevation);
  return {
    x: target.x + Math.sin(azimuth) * cos * distance,
    y: target.y + Math.sin(elevation) * distance,
    z: target.z + Math.cos(azimuth) * cos * distance,
  };
}

export interface OrbitSample {
  azimuth: number;
  elevation: number;
  distanceScale: number;
}

/**
 * Sample a recording move at 0..1. Both ends are still, so the clip starts and
 * ends cleanly even when it is embedded in a page.
 */
export function orbitAt(
  presetId: CameraPresetId,
  progress: number,
  baseAzimuth: number,
  baseElevation: number,
): OrbitSample {
  const preset = cameraPresetById(presetId);
  const eased = easeInOut(progress);
  const arc = Math.sin(eased * Math.PI);
  return {
    azimuth: baseAzimuth + (eased * 2 - 1) * (preset.sweep / 2),
    elevation: baseElevation + arc * preset.lift,
    distanceScale: 1 + arc * preset.dolly,
  };
}

/** Device lean for the flat-lay scene. A laptop keeps more of its upright stance. */
export function sceneDeviceRotation(scene: SceneId, family: string): number {
  if (scene !== "flat") return 0;
  return family === "laptop" ? -0.72 : -1.46;
}

/** Gentle float used by the hero and orbit scenes. Zero means still. */
export function sceneFloat(scene: SceneId): { amplitude: number; speed: number } {
  if (scene === "wall") return { amplitude: 0.02, speed: 0.7 };
  if (scene === "hero") return { amplitude: 0.045, speed: 1.05 };
  if (scene === "orbit") return { amplitude: 0.028, speed: 0.8 };
  return { amplitude: 0, speed: 0 };
}

export interface Box2 {
  width: number;
  height: number;
}

export interface DuoPlacement {
  primary: { x: number; y: number; z: number; rotationY: number; scale: number };
  secondary: { x: number; y: number; z: number; rotationY: number; scale: number };
}

const clamp = (value: number, min: number, max: number) =>
  value < min ? min : value > max ? max : value;

/** Layout for two overlapping devices, measured from the two subjects. */
export function duoLayout(primary: Box2, secondary: Box2): DuoPlacement {
  const scale = clamp((primary.height * 0.78) / Math.max(0.1, secondary.height), 0.58, 1);
  const secondaryWidth = secondary.width * scale;
  const overlap = Math.min(primary.width, secondaryWidth) * 0.28;
  const dx = (primary.width + secondaryWidth) / 2 - overlap;
  return {
    primary: {
      x: -dx * 0.12,
      y: primary.height / 2,
      z: 0,
      rotationY: 0.18,
      scale: 1,
    },
    secondary: {
      x: dx * 0.88,
      y: (secondary.height * scale) / 2,
      z: -primary.width * 0.14,
      rotationY: -0.34,
      scale,
    },
  };
}

/* ───────────────────────── studio wall ───────────────────────── */

export interface WallPlacement {
  x: number;
  /** Height of the device centre above the floor. */
  y: number;
  z: number;
  rotationX: number;
  rotationY: number;
  scale: number;
  /** How far the device hovers above the floor, in world units. */
  lift: number;
  /** Phase offset so the three devices never bob in step. */
  phase: number;
}

export interface WallLayout {
  laptop: WallPlacement;
  phoneBack: WallPlacement;
  phoneFront: WallPlacement;
}

/**
 * The default composition: a laptop in the middle with a phone turned to show
 * its back on the left and another showing its screen on the right. Measured
 * from the real devices, so it survives any change to the hardware tables.
 */
export function wallLayout(laptop: Box2, phone: Box2, compact = false): WallLayout {
  if (compact) return compactWallLayout(laptop, phone);
  const scale = clamp((laptop.height * 1.16) / Math.max(0.1, phone.height), 0.62, 1);
  const phoneWidth = phone.width * scale;
  const phoneHeight = phone.height * scale;
  return {
    laptop: {
      x: 0,
      y: laptop.height / 2,
      z: -0.55,
      rotationX: 0,
      rotationY: 0.1,
      scale: 1,
      lift: 0,
      phase: 0,
    },
    phoneBack: {
      x: -(laptop.width / 2 + phoneWidth * 0.3),
      y: phoneHeight / 2 + 0.34,
      z: 0.55,
      rotationX: -0.05,
      rotationY: Math.PI + 0.3,
      scale,
      lift: 0.34,
      phase: 2.1,
    },
    phoneFront: {
      x: laptop.width / 2 + phoneWidth * 0.42,
      y: phoneHeight / 2 + 0.16,
      z: 0.7,
      rotationX: -0.05,
      rotationY: -0.24,
      scale,
      lift: 0.16,
      phase: 4.2,
    },
  };
}

/** A tight arrangement for tall stages: the phones tuck in front of the laptop's corners. */
function compactWallLayout(laptop: Box2, phone: Box2): WallLayout {
  const scale = clamp((laptop.height * 1.2) / Math.max(0.1, phone.height), 0.66, 1);
  const phoneHeight = phone.height * scale;
  const offset = laptop.width * 0.58;
  return {
    laptop: {
      x: 0,
      y: laptop.height / 2,
      z: -0.9,
      rotationX: 0,
      rotationY: 0.08,
      scale: 1,
      lift: 0,
      phase: 0,
    },
    phoneBack: {
      x: -offset,
      y: phoneHeight / 2 + 0.3,
      z: 0.6,
      rotationX: -0.05,
      rotationY: Math.PI + 0.24,
      scale,
      lift: 0.3,
      phase: 2.1,
    },
    phoneFront: {
      x: offset,
      y: phoneHeight / 2 + 0.14,
      z: 0.8,
      rotationX: -0.05,
      rotationY: -0.2,
      scale,
      lift: 0.14,
      phase: 4.2,
    },
  };
}

/**
 * Critically damped smoothing that stays stable at any frame time, so the
 * camera glides the same on a slow software renderer and a 120 Hz display.
 */
export function smoothDamp(
  current: number,
  target: number,
  velocity: number,
  smoothTime: number,
  dt: number,
): { value: number; velocity: number } {
  const time = Math.max(0.0001, smoothTime);
  const omega = 2 / time;
  const x = omega * Math.max(0, dt);
  const exp = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const change = current - target;
  const temp = (velocity + omega * change) * dt;
  const nextVelocity = (velocity - omega * temp) * exp;
  return { value: target + (change + temp) * exp, velocity: nextVelocity };
}

/** Ease for a one-off entrance. Fast out of the gate, long soft landing. */
export function easeOutExpo(value: number): number {
  const t = clamp01(value);
  return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t);
}
