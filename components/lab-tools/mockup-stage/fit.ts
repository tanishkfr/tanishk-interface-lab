/**
 * Pure maths for placing an image or video inside a device screen.
 * "fit" shows the whole frame and mattes the leftovers; "fill" crops to cover.
 * Coordinates are in the screen's local units, with the origin at the top-left.
 */

export type FitMode = "fit" | "fill";

export interface ScreenRect {
  width: number;
  height: number;
  x: number;
  y: number;
}

export interface TextureCrop {
  repeatX: number;
  repeatY: number;
  offsetX: number;
  offsetY: number;
}

export const IDENTITY_CROP: TextureCrop = {
  repeatX: 1,
  repeatY: 1,
  offsetX: 0,
  offsetY: 0,
};

export const MAX_EXPORT_PIXELS = 4096;

function finite(value: number, fallback = 1): number {
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

export function aspectOf(width: number, height: number): number {
  return finite(width) / finite(height);
}

/** Where the picture sits inside the screen. Both modes are centred. */
export function screenContentRect(
  contentAspect: number,
  screenWidth: number,
  screenHeight: number,
  mode: FitMode,
): ScreenRect {
  const image = finite(contentAspect);
  const width = finite(screenWidth);
  const height = finite(screenHeight);
  if (mode === "fill") return { width, height, x: 0, y: 0 };

  const target = width / height;
  let drawWidth = width;
  let drawHeight = height;
  if (image >= target) drawHeight = width / image;
  else drawWidth = height * image;

  return {
    width: drawWidth,
    height: drawHeight,
    x: (width - drawWidth) / 2,
    y: (height - drawHeight) / 2,
  };
}

/**
 * UV transform used only by "fill". The plane stays at full screen size and the
 * texture is sampled from a centred sub-rectangle, which is how a crop is drawn.
 */
export function textureCrop(
  contentAspect: number,
  screenAspect: number,
  mode: FitMode,
): TextureCrop {
  if (mode !== "fill") return { ...IDENTITY_CROP };
  const image = finite(contentAspect);
  const screen = finite(screenAspect);
  if (image >= screen) {
    const repeatX = screen / image;
    return { repeatX, repeatY: 1, offsetX: (1 - repeatX) / 2, offsetY: 0 };
  }
  const repeatY = image / screen;
  return { repeatX: 1, repeatY, offsetX: 0, offsetY: (1 - repeatY) / 2 };
}

/** Pixel size for a PNG export, capped so a 4K-stage 2x stays inside texture limits. */
export function captureSize(
  width: number,
  height: number,
  ratio: number,
  max = MAX_EXPORT_PIXELS,
): { width: number; height: number } {
  const baseWidth = Math.max(1, finite(width, 1));
  const baseHeight = Math.max(1, finite(height, 1));
  const scale = Math.max(0.1, finite(ratio, 1));
  let pixelWidth = Math.max(1, Math.round(baseWidth * scale));
  let pixelHeight = Math.max(1, Math.round(baseHeight * scale));
  const largest = Math.max(pixelWidth, pixelHeight);
  if (largest > max) {
    const shrink = max / largest;
    pixelWidth = Math.max(1, Math.floor(pixelWidth * shrink));
    pixelHeight = Math.max(1, Math.floor(pixelHeight * shrink));
  }
  return { width: pixelWidth, height: pixelHeight };
}
