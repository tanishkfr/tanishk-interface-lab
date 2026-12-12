/**
 * The default screen content. A dark analytics workspace for wide screens and a
 * matching phone app for tall ones, both drawn at 2x so text stays crisp.
 */

import { LANDSCAPE, PORTRAIT_WIDTH, drawPhoneApp, drawWorkspace } from "./app-ui.ts";

export const SAMPLE_ASPECT = LANDSCAPE.width / LANDSCAPE.height;

export type SampleVariant = "primary" | "secondary";

const RESOLUTION = 2;
const cache = new Map<string, HTMLCanvasElement>();

/** A sample sized to the target screen: wide for laptops, portrait for phones. */
export function createSampleCanvas(variant: SampleVariant, aspect = SAMPLE_ASPECT): HTMLCanvasElement {
  const safeAspect = Math.min(3, Math.max(0.3, Number.isFinite(aspect) ? aspect : SAMPLE_ASPECT));
  const portrait = safeAspect < 1;
  const logicalWidth = portrait ? PORTRAIT_WIDTH : LANDSCAPE.width;
  const logicalHeight = portrait ? Math.round(PORTRAIT_WIDTH / safeAspect) : LANDSCAPE.height;
  const key = `${variant}:${logicalWidth}x${logicalHeight}`;
  const cached = cache.get(key);
  if (cached) return cached;

  const canvas = document.createElement("canvas");
  canvas.width = logicalWidth * RESOLUTION;
  canvas.height = logicalHeight * RESOLUTION;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.scale(RESOLUTION, RESOLUTION);
    if (portrait) drawPhoneApp(ctx, logicalHeight, variant === "secondary");
    else drawWorkspace(ctx);
  }
  cache.set(key, canvas);
  return canvas;
}

export type BlurSource = HTMLImageElement | HTMLCanvasElement | HTMLVideoElement;

function sourceSize(source: BlurSource): { width: number; height: number } {
  if (source instanceof HTMLVideoElement) {
    return { width: source.videoWidth || 1600, height: source.videoHeight || 1000 };
  }
  if (source instanceof HTMLImageElement) {
    return { width: source.naturalWidth || 1600, height: source.naturalHeight || 1000 };
  }
  return { width: source.width || 1600, height: source.height || 1000 };
}

/** A soft, tinted snapshot of the current screen for the Screen blur backdrop. */
export function createBlurCanvas(source: BlurSource): HTMLCanvasElement {
  const width = 720;
  const height = 450;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;

  ctx.fillStyle = "#17140f";
  ctx.fillRect(0, 0, width, height);

  const size = sourceSize(source);
  const scale = Math.max(width / size.width, height / size.height) * 1.16;
  const drawWidth = size.width * scale;
  const drawHeight = size.height * scale;
  try {
    ctx.filter = "blur(15px)";
    ctx.drawImage(
      source,
      (width - drawWidth) / 2,
      (height - drawHeight) / 2,
      drawWidth,
      drawHeight,
    );
    ctx.filter = "none";
  } catch {
    ctx.filter = "none";
  }

  ctx.fillStyle = "rgba(16, 14, 10, 0.24)";
  ctx.fillRect(0, 0, width, height);
  const vignette = ctx.createRadialGradient(
    width / 2,
    height / 2,
    40,
    width / 2,
    height / 2,
    width * 0.62,
  );
  vignette.addColorStop(0, "rgba(16,14,10,0)");
  vignette.addColorStop(1, "rgba(16,14,10,0.62)");
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, width, height);

  return canvas;
}
