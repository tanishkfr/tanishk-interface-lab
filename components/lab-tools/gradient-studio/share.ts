/**
 * Gradient Studio: the share link. State lives in the URL hash as a compact,
 * human-readable query string; nothing is sent anywhere.
 */

import { normalizeHex } from "./color.ts";
import {
  DEFAULT_PARAMS,
  MAX_POINTS,
  clampParams,
  isAspectId,
  isPresetId,
  type GradientParams,
} from "./presets.ts";

const VERSION = "1";

const units = (n: number, scale: number) => String(Math.round(n * scale));
const thousandths = (n: number) => units(n, 1000);

/**
 * `#ver=1&id=peach-fuzz&n=7&a=free&…&p=x,y,rrggbb;…`
 * Colours lose their `#`, positions are thousandths, ratios use `16x9`.
 */
export function encodeHash(params: GradientParams): string {
  const points = params.points
    .slice(0, MAX_POINTS)
    .map((point) => `${thousandths(point.x)},${thousandths(point.y)},${(normalizeHex(point.color) ?? "#000000").slice(1)}`)
    .join(";");

  return [
    `ver=${VERSION}`,
    `id=${params.presetId}`,
    `n=${params.count}`,
    `a=${params.aspect}`,
    `w=${units(params.warp, 1000)}`,
    `d=${units(params.drift, 1000)}`,
    `s=${units(params.softness, 1000)}`,
    `g=${units(params.grain, 1000)}`,
    `z=${units(params.grainSize, 100)}`,
    `v=${units(params.vignette, 1000)}`,
    `b=${units(params.bloom, 1000)}`,
    `t=${params.animate ? 1 : 0}`,
    `p=${points}`,
  ].join("&");
}

function readNumber(parts: Map<string, string>, key: string, scale: number): number | undefined {
  const raw = parts.get(key);
  if (raw === undefined || raw === "") return undefined;
  const value = Number(raw);
  return Number.isFinite(value) ? value / scale : undefined;
}

/** Decodes a hash (with or without the leading `#`). Returns null when it is not ours. */
export function decodeHash(input: string): GradientParams | null {
  const raw = input.trim().replace(/^#/, "");
  if (!raw) return null;

  const parts = new Map<string, string>();
  for (const chunk of raw.split("&")) {
    const equals = chunk.indexOf("=");
    if (equals <= 0) continue;
    parts.set(chunk.slice(0, equals), chunk.slice(equals + 1));
  }

  if (parts.get("ver") !== VERSION) return null;

  const packed = parts.get("p");
  if (!packed) return null;
  const chunks = packed.split(";");
  if (chunks.length !== MAX_POINTS) return null;

  const points = [];
  for (let i = 0; i < chunks.length; i++) {
    const fields = chunks[i].split(",");
    if (fields.length !== 3) return null;
    const x = Number(fields[0]) / 1000;
    const y = Number(fields[1]) / 1000;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    points.push({
      x,
      y,
      color: normalizeHex(fields[2]) ?? DEFAULT_PARAMS.points[i].color,
    });
  }

  const aspect = parts.get("a");
  const savedId = parts.get("id");

  return clampParams(
    {
      presetId: isPresetId(savedId) ? savedId : "custom",
      count: readNumber(parts, "n", 1),
      points,
      warp: readNumber(parts, "w", 1000),
      drift: readNumber(parts, "d", 1000),
      softness: readNumber(parts, "s", 1000),
      grain: readNumber(parts, "g", 1000),
      grainSize: readNumber(parts, "z", 100),
      vignette: readNumber(parts, "v", 1000),
      bloom: readNumber(parts, "b", 1000),
      animate: parts.get("t") !== "0",
      aspect: isAspectId(aspect) ? aspect : undefined,
    },
    DEFAULT_PARAMS,
  );
}

/** Round positions so an encode → decode → encode cycle is stable. */
export function roundPositions(params: GradientParams): GradientParams {
  return {
    ...params,
    points: params.points.map((point) => ({
      ...point,
      x: Math.round(point.x * 1000) / 1000,
      y: Math.round(point.y * 1000) / 1000,
    })),
  };
}
