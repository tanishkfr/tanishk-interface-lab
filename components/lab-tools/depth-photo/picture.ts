/** Browser-side picture handling: decoding a dropped file and encoding what the embed needs. */
import {
  DEPTH_MAX,
  MAX_FILE_BYTES,
  MAX_IMAGE,
  MAX_PIXELS,
  fitSize,
} from "./params.ts";

export class PictureError extends Error {}

export interface Decoded {
  canvas: HTMLCanvasElement;
  w: number;
  h: number;
  srcW: number;
  srcH: number;
  /** RGBA at the depth grid's size. */
  grid: Uint8ClampedArray;
  gw: number;
  gh: number;
}

const ACCEPTED = /^image\/(png|jpe?g|webp|gif|bmp|avif)$/i;

function decodeImage(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new PictureError("The browser could not read that file as a picture."));
    };
    img.src = url;
  });
}

/** Reads a File into a canvas no larger than 1600 px on its long side, plus a small RGBA grid. */
export async function decodePicture(file: File | Blob): Promise<Decoded> {
  if (!ACCEPTED.test(file.type)) {
    throw new PictureError("That file is not a picture. Use a JPG, PNG, WebP or AVIF.");
  }
  if (file.size > MAX_FILE_BYTES) {
    throw new PictureError("That picture is over 40 MB. Try a smaller export of it.");
  }
  const img = await decodeImage(file);
  const srcW = img.naturalWidth;
  const srcH = img.naturalHeight;
  if (!srcW || !srcH) throw new PictureError("That picture has no size.");
  if (srcW * srcH > MAX_PIXELS) {
    throw new PictureError("That picture is too large to open safely. Try one under 100 megapixels.");
  }
  const { w, h } = fitSize(srcW, srcH, MAX_IMAGE);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new PictureError("This browser could not prepare the picture.");
  ctx.fillStyle = "#14121c";
  ctx.fillRect(0, 0, w, h);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, w, h);
  const { w: gw, h: gh } = fitSize(w, h, DEPTH_MAX);
  const grid = gridPixels(canvas, gw, gh);
  return { canvas, w, h, srcW, srcH, grid, gw, gh };
}

export function gridPixels(source: HTMLCanvasElement, gw: number, gh: number): Uint8ClampedArray {
  const c = document.createElement("canvas");
  c.width = gw;
  c.height = gh;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, 0, 0, gw, gh);
  return ctx.getImageData(0, 0, gw, gh).data;
}

/** The picture as a JPEG data URL, at most `max` px on the long side, for the embed. */
export function encodePictureJpeg(source: HTMLCanvasElement, max = 1280, quality = 0.86): string {
  const { w, h } = fitSize(source.width, source.height, max);
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, 0, 0, w, h);
  return c.toDataURL("image/jpeg", quality);
}

/** The two depth maps as one PNG data URL: red is raw depth, green the march depth. */
export function encodeDepthPng(raw: Uint8Array, march: Uint8Array, w: number, h: number): string {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(w, h);
  for (let i = 0, j = 0; i < raw.length; i++, j += 4) {
    img.data[j] = raw[i];
    img.data[j + 1] = march[i];
    img.data[j + 2] = raw[i];
    img.data[j + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return c.toDataURL("image/png");
}

/** The background plate (RGBA bytes) as a JPEG data URL for the embed. */
export function encodePlateJpeg(plate: Uint8Array, w: number, h: number, quality = 0.8): string {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(w, h);
  img.data.set(plate);
  ctx.putImageData(img, 0, 0);
  return c.toDataURL("image/jpeg", quality);
}

export function clipboardImage(e: ClipboardEvent): File | null {
  const items = e.clipboardData?.items;
  if (!items) return null;
  for (const it of Array.from(items)) {
    if (it.kind === "file" && it.type.startsWith("image/")) return it.getAsFile();
  }
  return null;
}
