/** Palettes, labels and limits shared by the Kinetic Type UI and engine. */

export type Behavior = "drop" | "spring" | "wind" | "orbit" | "typeon";
export type ThemeId = "coral" | "paper" | "violet" | "ink";
export type FaceId = "gulax" | "apfel";

export interface Theme {
  id: ThemeId;
  name: string;
  bg: string;
  bg2: string;
  ink: string;
  accent: string;
  signal: string;
  grid: string;
  shade: string;
}

export const THEMES: Record<ThemeId, Theme> = {
  coral: {
    id: "coral",
    name: "Coral",
    bg: "#ff795b",
    bg2: "#ff9277",
    ink: "#231f1c",
    accent: "#ffe4d3",
    signal: "#e5e94b",
    grid: "rgba(35, 31, 28, 0.16)",
    shade: "rgba(35, 31, 28, 0.2)",
  },
  paper: {
    id: "paper",
    name: "Paper",
    bg: "#f1ede1",
    bg2: "#e8e2d3",
    ink: "#201f1a",
    accent: "#ff795b",
    signal: "#5834d7",
    grid: "rgba(32, 31, 26, 0.13)",
    shade: "rgba(32, 31, 26, 0.18)",
  },
  violet: {
    id: "violet",
    name: "Violet",
    bg: "#5834d7",
    bg2: "#6b49e8",
    ink: "#f7f3ff",
    accent: "#ff795b",
    signal: "#e5e94b",
    grid: "rgba(247, 243, 255, 0.2)",
    shade: "rgba(10, 6, 30, 0.28)",
  },
  ink: {
    id: "ink",
    name: "Midnight",
    bg: "#17161c",
    bg2: "#23212c",
    ink: "#f4f0e6",
    accent: "#e5e94b",
    signal: "#ff795b",
    grid: "rgba(244, 240, 230, 0.14)",
    shade: "rgba(0, 0, 0, 0.4)",
  },
};

export const THEME_LIST: readonly Theme[] = [
  THEMES.coral,
  THEMES.paper,
  THEMES.violet,
  THEMES.ink,
];

export const BEHAVIORS: readonly {
  value: Behavior;
  label: string;
  hint: string;
}[] = [
  { value: "drop", label: "Drop", hint: "Gravity, a floor and a bounce." },
  { value: "spring", label: "Spring", hint: "Each letter springs back to the layout." },
  { value: "wind", label: "Wind", hint: "A travelling gust leans the line and lets go." },
  { value: "orbit", label: "Orbit", hint: "The line curls into a turning ring." },
  { value: "typeon", label: "Type-on", hint: "Staggered slide, scale, blur and rotate." },
];

export const behaviorLabel = (behavior: Behavior) =>
  BEHAVIORS.find((entry) => entry.value === behavior)?.label ?? behavior;

export const behaviorHint = (behavior: Behavior) =>
  BEHAVIORS.find((entry) => entry.value === behavior)?.hint ?? "";

export const FACE_OPTIONS: readonly { value: FaceId; label: string }[] = [
  { value: "gulax", label: "Gulax Display" },
  { value: "apfel", label: "Apfel Heavy" },
];

export const LIMITS = {
  size: { min: 64, max: 260, step: 2 },
  tracking: { min: -6, max: 30, step: 1 },
  gravity: { min: 0, max: 200, step: 1 },
  bounce: { min: 0, max: 80, step: 1 },
  stiffness: { min: 4, max: 90, step: 1 },
  damping: { min: 0, max: 100, step: 1 },
  wind: { min: 0, max: 100, step: 1 },
} as const;

export interface SceneConfig {
  text: string;
  behavior: Behavior;
  size: number;
  tracking: number;
  face: FaceId;
  theme: ThemeId;
  /** Percent sliders, mapped to physical units in the engine. */
  gravity: number;
  bounce: number;
  stiffness: number;
  damping: number;
  wind: number;
  /** Only the PNG export honours this; video and GIF stay opaque. */
  transparent: boolean;
}

export const DEFAULT_TEXT = "TYPE\nHAS\nWEIGHT";

export const DEFAULT_CONFIG: SceneConfig = {
  text: DEFAULT_TEXT,
  behavior: "drop",
  size: 150,
  tracking: 0,
  face: "gulax",
  theme: "coral",
  gravity: 100,
  bounce: 30,
  stiffness: 52,
  damping: 40,
  wind: 46,
  transparent: false,
};

/** Slider percent to physical units. */
export const gravityAccel = (percent: number) => percent * 25;
export const bounceFactor = (percent: number) => (percent / 100) * 0.86;
export const springRate = (percent: number) => 3 + percent * 0.85;
export const dampingRate = (percent: number) => (percent / 100) * 9;
export const windStrength = (percent: number) => percent / 100;
