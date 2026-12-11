import { makeSettings, type CurveSettings } from "./model.ts";

export type Preset = {
  id: string;
  name: string;
  note: string;
  settings: CurveSettings;
};

/** Curated starting points. Every value is inside the editor's legal range. */
export const PRESETS: Preset[] = [
  {
    id: "smooth",
    name: "Smooth",
    note: "Apple-like ease out: quick start, long settle.",
    settings: makeSettings({
      mode: "bezier",
      durationMs: 600,
      bezier: { x1: 0.22, y1: 1, x2: 0.36, y2: 1 },
    }),
  },
  {
    id: "snappy",
    name: "Snappy",
    note: "Short, decisive, no overshoot.",
    settings: makeSettings({
      mode: "bezier",
      durationMs: 320,
      bezier: { x1: 0.16, y1: 1, x2: 0.3, y2: 1 },
    }),
  },
  {
    id: "bouncy",
    name: "Bouncy",
    note: "Underdamped spring, roughly 14% overshoot.",
    settings: makeSettings({
      mode: "spring",
      spring: { stiffness: 260, damping: 17, mass: 1, velocity: 0 },
    }),
  },
  {
    id: "gentle",
    name: "Gentle",
    note: "Nearly critical spring: soft landing, no wobble.",
    settings: makeSettings({
      mode: "spring",
      spring: { stiffness: 120, damping: 22, mass: 1, velocity: 0 },
    }),
  },
  {
    id: "standard",
    name: "Standard",
    note: "Material standard curve.",
    settings: makeSettings({
      mode: "bezier",
      durationMs: 300,
      bezier: { x1: 0.2, y1: 0, x2: 0, y2: 1 },
    }),
  },
  {
    id: "emphasized",
    name: "Emphasized",
    note: "Material emphasized: slow in, fast out.",
    settings: makeSettings({
      mode: "bezier",
      durationMs: 500,
      bezier: { x1: 0.05, y1: 0.7, x2: 0.1, y2: 1 },
    }),
  },
  {
    id: "overshoot",
    name: "Overshoot",
    note: "Bezier with a visible pass beyond the target.",
    settings: makeSettings({
      mode: "bezier",
      durationMs: 600,
      bezier: { x1: 0.34, y1: 1.56, x2: 0.64, y2: 1 },
    }),
  },
  {
    id: "anticipate",
    name: "Anticipate",
    note: "Winds back before moving forward.",
    settings: makeSettings({
      mode: "bezier",
      durationMs: 500,
      bezier: { x1: 0.36, y1: -0.4, x2: 0.66, y2: 1 },
    }),
  },
  {
    id: "elastic",
    name: "Elastic",
    note: "Low damping: a long, visible release.",
    settings: makeSettings({
      mode: "spring",
      spring: { stiffness: 170, damping: 9, mass: 1, velocity: 0 },
    }),
  },
  {
    id: "perceptual",
    name: "Response 0.6",
    note: "Response and bounce, the way Apple states springs.",
    settings: makeSettings({
      mode: "perceptual",
      perceptual: { response: 0.6, bounce: 0.3 },
    }),
  },
];

export function presetById(id: string): Preset | undefined {
  return PRESETS.find((p) => p.id === id);
}

export function matchingPreset(settings: CurveSettings): Preset | undefined {
  return PRESETS.find(
    (p) => JSON.stringify(p.settings) === JSON.stringify(settings),
  );
}
