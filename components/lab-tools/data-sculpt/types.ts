/** Shared vocabulary for Data Sculpt. No imports: this module is safe in node:test. */

export type SculptForm = "towers" | "terrain" | "ribbon" | "rings" | "orbit";

export const FORMS: readonly {
  id: SculptForm;
  label: string;
  hint: string;
}[] = [
  { id: "towers", label: "Towers", hint: "Extruded bars with a soft bevel, one per value." },
  { id: "terrain", label: "Terrain", hint: "A smooth heightfield running through every series." },
  { id: "ribbon", label: "Ribbon", hint: "Lofted bands that follow each series as one line." },
  { id: "rings", label: "Rings", hint: "Extruded arcs stacked into concentric rings." },
  { id: "orbit", label: "Orbit", hint: "Spheres on a rising spiral, sized by value." },
];

export const FORM_LABEL: Record<SculptForm, string> = {
  towers: "Towers",
  terrain: "Terrain",
  ribbon: "Ribbon",
  rings: "Rings",
  orbit: "Orbit",
};

export type SculptMaterial = "clay" | "resin" | "wire" | "contour";

export const MATERIALS: readonly { id: SculptMaterial; label: string }[] = [
  { id: "clay", label: "Clay" },
  { id: "resin", label: "Resin" },
  { id: "wire", label: "Wire" },
  { id: "contour", label: "Contour" },
];

/** Series colours per material. The first entry is the primary colour. */
export const SERIES_COLORS: Record<SculptMaterial, readonly string[]> = {
  clay: ["#cf7c52", "#e0b079", "#8e9267", "#b85a52", "#c9b393", "#7a8a90"],
  resin: ["#7b5cff", "#ff795b", "#e5e94b", "#42b8c4", "#d98bd4", "#f0e6d2"],
  wire: ["#f2e9d8", "#ff8a70", "#e5e94b", "#9fd8e0", "#c9b7ff", "#a9c48f"],
  contour: ["#efe6d4", "#efe6d4", "#efe6d4", "#efe6d4", "#efe6d4", "#efe6d4"],
};

export const CONTOUR_FILL = "#25221e";
export const CONTOUR_EDGE = "#efe6d4";

export type BackgroundId = "umber" | "charcoal" | "olive" | "dusk";

export const BACKGROUNDS: readonly {
  id: BackgroundId;
  label: string;
  top: string;
  bottom: string;
  pool: string;
  shadow: number;
}[] = [
  { id: "umber", label: "Umber", top: "#453e35", bottom: "#1c1a17", pool: "#6b5c49", shadow: 0.55 },
  { id: "charcoal", label: "Charcoal", top: "#333335", bottom: "#151516", pool: "#4d4b48", shadow: 0.62 },
  { id: "olive", label: "Olive", top: "#3d4134", bottom: "#191b15", pool: "#5d6049", shadow: 0.5 },
  { id: "dusk", label: "Dusk", top: "#40394a", bottom: "#1a1720", pool: "#5d5268", shadow: 0.58 },
];

export function backgroundById(id: BackgroundId) {
  return BACKGROUNDS.find((b) => b.id === id) ?? BACKGROUNDS[0];
}
