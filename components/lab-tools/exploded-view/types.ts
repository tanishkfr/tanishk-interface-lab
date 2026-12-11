export type BuiltinProductId = "chronograph" | "switch" | "lamp";
export type ProductId = BuiltinProductId | "custom";

export type Vec3Tuple = [number, number, number];

export interface PartSpec {
  id: string;
  label: string;
  /** Short technical / material note shown in the isolate card. */
  detail: string;
  /** Material family tag shown in the isolate card. */
  material: string;
  /** Normalized direction vector along which this part separates. */
  dir: Vec3Tuple;
  /** Base explosion travel distance in scene units. */
  distance: number;
  /** Stagger order (0 = core/anchor, higher = outer layers move first/farther). */
  order: number;
  /** Optional local anchor offset where the leader line attaches. */
  anchorOffset?: Vec3Tuple;
  /** Preferred side for 2D callout placement (-1 left, 1 right, 0 auto). */
  preferredSide?: -1 | 0 | 1;
  /** Whether this part should show a callout label in normal exploded view. */
  showLabel?: boolean;
}

export interface ProductMeta {
  id: BuiltinProductId;
  name: string;
  subtitle: string;
  partCountHint: number;
  defaultCamera: {
    azimuth: number;
    elevation: number;
    distance: number;
    targetY: number;
  };
}

export interface ExplodeParams {
  /** Global multiplier on part explode distance (0.3 .. 2.2). */
  distance: number;
  /** Stagger amount across part order (0 .. 1). */
  stagger: number;
  /** Auto-rotate angular velocity in rad/s (0 .. 1.2). */
  spinSpeed: number;
  /** Show HTML part callout labels. */
  showLabels: boolean;
  /** Show SVG leader lines connecting parts to callouts. */
  showLeaders: boolean;
  /** Slowly orbit the product. */
  autoRotate: boolean;
  /** RoomEnvironment IBL intensity (0.2 .. 2.4). */
  envIntensity: number;
}

export interface SpringState {
  value: number;
  velocity: number;
}

export interface LabelInput {
  id: string;
  anchorX: number;
  anchorY: number;
  /** Depth in NDC (-1 near .. +1 far) used for priority sorting. */
  depth: number;
  /** Preferred side (-1 left, 1 right, 0 auto based on anchorX vs center). */
  preferredSide?: -1 | 0 | 1;
  /** Estimated pill width in CSS px. */
  width: number;
  /** Estimated pill height in CSS px. */
  height: number;
  /** Priority (higher wins when crowded, e.g. hovered/isolated). */
  priority?: number;
}

export interface LabelPlacement {
  id: string;
  anchorX: number;
  anchorY: number;
  elbowX: number;
  elbowY: number;
  labelX: number;
  labelY: number;
  side: -1 | 1;
  visible: boolean;
}

export interface PartSnapshot {
  id: string;
  label: string;
  detail: string;
  material: string;
  order: number;
  dir: Vec3Tuple;
  distance: number;
}
