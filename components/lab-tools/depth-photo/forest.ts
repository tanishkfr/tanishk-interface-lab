/**
 * The default picture: a public-domain photograph of a snowy forest road, with a depth map built
 * for it (see forest-road-depth.py). Both files are served from /public, so nothing is fetched
 * from a third party.
 */
import { MAX_IMAGE, fitSize } from "./params.ts";

export const FOREST = {
  id: "forest" as const,
  name: "Forest road in snow",
  imageUrl: "/lab/depth-photo/forest-road.jpg",
  depthUrl: "/lab/depth-photo/forest-road-depth.png",
  credit: "Photo: Forest road Slavné 2017, Wikimedia Commons, public domain.",
  /** Haze that matches falling snow. */
  fog: "#dde3ea",
  /** The layer that starts sharp: the spruce at the bend. */
  focus: 0.4,
};

export interface ForestPicture {
  canvas: HTMLCanvasElement;
  w: number;
  h: number;
  depth: Uint8Array;
  dw: number;
  dh: number;
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("The sample photograph could not be loaded."));
    img.src = url;
  });
}

/** Takes the red channel of a decoded grey PNG as one depth byte per pixel. */
export function depthBytesFromRgba(rgba: ArrayLike<number>, w: number, h: number): Uint8Array {
  const out = new Uint8Array(w * h);
  for (let i = 0; i < out.length; i++) out[i] = rgba[i * 4];
  return out;
}

export async function loadForestRoad(): Promise<ForestPicture> {
  const [photo, map] = await Promise.all([loadImage(FOREST.imageUrl), loadImage(FOREST.depthUrl)]);
  const { w, h } = fitSize(photo.naturalWidth, photo.naturalHeight, MAX_IMAGE);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser could not prepare the picture.");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(photo, 0, 0, w, h);

  const dw = map.naturalWidth;
  const dh = map.naturalHeight;
  const dc = document.createElement("canvas");
  dc.width = dw;
  dc.height = dh;
  const dctx = dc.getContext("2d", { willReadFrequently: true });
  if (!dctx) throw new Error("This browser could not prepare the depth map.");
  dctx.drawImage(map, 0, 0);
  const depth = depthBytesFromRgba(dctx.getImageData(0, 0, dw, dh).data, dw, dh);
  return { canvas, w, h, depth, dw, dh };
}
