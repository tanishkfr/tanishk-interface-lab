/**
 * Every measurement the stage builds from. Keeping these tables pure means the
 * panel, the camera framing and the tests all agree on the same hardware.
 */

export const DEVICE_IDS = ["phone", "tablet", "laptop", "browser", "card"] as const;
export type DeviceId = (typeof DEVICE_IDS)[number];

export type DeviceFamily = "phone" | "tablet" | "laptop" | "browser" | "card";
export type NotchKind = "island" | "camera" | "notch" | "none";

export interface DeviceBody {
  width: number;
  height: number;
  depth: number;
  radius: number;
}

export interface DeviceSpec {
  id: DeviceId;
  label: string;
  family: DeviceFamily;
  /** Real-world copy for the HUD. */
  screenLabel: string;
  body: DeviceBody;
  /** The lit picture area, in world units. Aspect must match screen width / height. */
  screen: { width: number; height: number };
  notch: NotchKind;
  buttons: boolean;
  /** Approximate extents used to frame the camera and size the contact shadow. */
  framing: { width: number; height: number; radius: number };
}

export const DEVICES: readonly DeviceSpec[] = [
  {
    id: "phone",
    label: "Phone",
    family: "phone",
    screenLabel: "6.7 in · 19.5:9",
    body: { width: 1.5, height: 3.08, depth: 0.19, radius: 0.22 },
    screen: { width: 1.36, height: 2.947 },
    notch: "island",
    buttons: true,
    framing: { width: 1.5, height: 3.08, radius: 1.78 },
  },
  {
    id: "tablet",
    label: "Tablet",
    family: "tablet",
    screenLabel: "11 in · 3:4",
    body: { width: 2.32, height: 3.02, depth: 0.13, radius: 0.17 },
    screen: { width: 2.12, height: 2.827 },
    notch: "camera",
    buttons: true,
    framing: { width: 2.32, height: 3.02, radius: 1.98 },
  },
  {
    id: "laptop",
    label: "Laptop",
    family: "laptop",
    screenLabel: "14 in · 16:10",
    body: { width: 3.6, height: 2.45, depth: 0.12, radius: 0.07 },
    screen: { width: 3.28, height: 2.05 },
    notch: "notch",
    buttons: false,
    framing: { width: 3.6, height: 2.55, radius: 2.24 },
  },
  {
    id: "browser",
    label: "Browser",
    family: "browser",
    screenLabel: "Window · 5:3",
    body: { width: 4.3, height: 2.95, depth: 0.09, radius: 0.12 },
    screen: { width: 4.06, height: 2.44 },
    notch: "none",
    buttons: false,
    framing: { width: 4.3, height: 2.95, radius: 2.66 },
  },
  {
    id: "card",
    label: "Floating card",
    family: "card",
    screenLabel: "Card · 16:10",
    body: { width: 3.2, height: 2.2, depth: 0.08, radius: 0.18 },
    screen: { width: 2.9, height: 1.8125 },
    notch: "none",
    buttons: false,
    framing: { width: 3.2, height: 2.2, radius: 1.99 },
  },
];

const DEVICE_MAP = new Map(DEVICES.map((device) => [device.id, device]));

export function deviceById(id: DeviceId): DeviceSpec {
  return DEVICE_MAP.get(id) ?? DEVICES[0];
}

export function deviceScreenAspect(device: DeviceSpec): number {
  return device.screen.width / device.screen.height;
}

/** The second device in the Duo scene. Chosen to read clearly behind each hero. */
export const DUO_SECONDARY: Record<DeviceId, DeviceId> = {
  phone: "tablet",
  tablet: "phone",
  laptop: "phone",
  browser: "phone",
  card: "phone",
};

/** A natural camera tilt per device, so the laptop deck stays visible. */
export const DEVICE_TILT: Record<DeviceId, number> = {
  phone: 8,
  tablet: 10,
  laptop: 30,
  browser: 9,
  card: 14,
};

export const MATERIAL_IDS = ["titanium", "black", "silver", "white"] as const;
export type MaterialId = (typeof MATERIAL_IDS)[number];

export interface MaterialSpec {
  id: MaterialId;
  label: string;
  color: string;
  metalness: number;
  roughness: number;
  clearcoat: number;
  clearcoatRoughness: number;
  /** Whether browser chrome and keyboard decks should use their dark variant. */
  dark: boolean;
}

export const MATERIALS: readonly MaterialSpec[] = [
  {
    id: "titanium",
    label: "Titanium",
    color: "#b5afa3",
    metalness: 0.7,
    roughness: 0.32,
    clearcoat: 0.3,
    clearcoatRoughness: 0.3,
    dark: true,
  },
  {
    id: "black",
    label: "Black",
    color: "#191a1d",
    metalness: 0.68,
    roughness: 0.34,
    clearcoat: 0.4,
    clearcoatRoughness: 0.2,
    dark: true,
  },
  {
    id: "silver",
    label: "Silver",
    color: "#d7d8d4",
    metalness: 0.94,
    roughness: 0.24,
    clearcoat: 0.15,
    clearcoatRoughness: 0.3,
    dark: false,
  },
  {
    id: "white",
    label: "White",
    color: "#f1efe8",
    metalness: 0.16,
    roughness: 0.42,
    clearcoat: 0.62,
    clearcoatRoughness: 0.24,
    dark: false,
  },
];

const MATERIAL_MAP = new Map(MATERIALS.map((material) => [material.id, material]));

export function materialById(id: MaterialId): MaterialSpec {
  return MATERIAL_MAP.get(id) ?? MATERIALS[0];
}
