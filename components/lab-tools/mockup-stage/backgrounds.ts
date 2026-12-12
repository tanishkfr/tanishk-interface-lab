/** Backdrop presets for the stage. Colour maths only; the engine draws them. */

export const BACKGROUND_IDS = [
  "studio",
  "linen",
  "graphite",
  "dusk",
  "blur",
  "transparent",
] as const;

export type BackgroundId = (typeof BACKGROUND_IDS)[number];
export type BackgroundKind = "solid" | "gradient" | "blur" | "transparent";

export interface BackgroundSpec {
  id: BackgroundId;
  label: string;
  kind: BackgroundKind;
  /** Solid fill, or the top stop of a gradient. */
  top: string;
  /** Bottom stop for gradients; equals `top` for solids. */
  bottom: string;
}

export const BACKGROUNDS: readonly BackgroundSpec[] = [
  { id: "studio", label: "Studio", kind: "gradient", top: "#f2eee3", bottom: "#d7d1c3" },
  { id: "linen", label: "Linen", kind: "solid", top: "#f3efe5", bottom: "#f3efe5" },
  { id: "graphite", label: "Graphite", kind: "gradient", top: "#43464b", bottom: "#101114" },
  { id: "dusk", label: "Dusk", kind: "gradient", top: "#c7bdaa", bottom: "#77705f" },
  { id: "blur", label: "Screen blur", kind: "blur", top: "#171511", bottom: "#171511" },
  { id: "transparent", label: "None", kind: "transparent", top: "#000000", bottom: "#000000" },
];

const BACKGROUND_MAP = new Map(BACKGROUNDS.map((background) => [background.id, background]));

export function backgroundById(id: BackgroundId): BackgroundSpec {
  return BACKGROUND_MAP.get(id) ?? BACKGROUNDS[0];
}

export function isTransparent(id: BackgroundId): boolean {
  return backgroundById(id).kind === "transparent";
}

/** Stage CSS behind the canvas, used before WebGL boots and for the None checker. */
export function stageCss(id: BackgroundId): { backgroundColor: string; backgroundImage: string } {
  const background = backgroundById(id);
  switch (background.kind) {
    case "gradient":
      return {
        backgroundColor: background.bottom,
        backgroundImage: `linear-gradient(180deg, ${background.top} 0%, ${background.bottom} 100%)`,
      };
    case "blur":
      return {
        backgroundColor: "#15130f",
        backgroundImage:
          "radial-gradient(80% 70% at 50% 30%, rgba(229,233,75,0.14), transparent 70%)",
      };
    case "transparent":
      return {
        backgroundColor: "#f2efe6",
        backgroundImage:
          "linear-gradient(45deg, rgba(26,26,23,0.055) 25%, transparent 25%, transparent 75%, rgba(26,26,23,0.055) 75%), linear-gradient(45deg, rgba(26,26,23,0.055) 25%, transparent 25%, transparent 75%, rgba(26,26,23,0.055) 75%)",
      };
    default:
      return { backgroundColor: background.top, backgroundImage: "none" };
  }
}
