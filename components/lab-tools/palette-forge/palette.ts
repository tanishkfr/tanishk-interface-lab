/**
 * Palette extraction and generation. Images are downsampled, every sampled pixel
 * becomes an OKLab point, and k-means (deterministic k-means++ seed, fixed
 * iteration budget) finds 5–8 dominant colours. Clusters that land too close to
 * each other are replaced by the farthest remaining pixel so the palette reads as
 * distinct colours rather than seven shades of the background.
 */
import {
  clamp,
  gamutMapOklch,
  hexToOklch,
  linearToRgb,
  nameColors,
  oklabToOklch,
  oklchToHex,
  rgbToHex,
  rgbToLinear,
  rgbToOklch,
  srgbToLinear,
  type Oklab,
  type Oklch,
  type Rgb,
} from "./color.ts";
import type { RasterImage } from "./sample.ts";

export type { RasterImage } from "./sample.ts";

export type PaletteEntry = {
  hex: string;
  oklch: Oklch;
  name: string;
  /** Normalised source position the swatch was sampled from, 0..1. */
  x: number;
  y: number;
  /** Share of sampled pixels in the cluster, 0..1. */
  share: number;
};

export type Extraction = { colors: PaletteEntry[]; ms: number };

type Sample = { l: number; a: number; b: number; x: number; y: number };

type Cluster = {
  center: Oklab;
  size: number;
  /** Mean source position of the cluster's pixels, normalised 0..1. */
  x: number;
  y: number;
};

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const labDistance = (a: Oklab, b: Oklab) =>
  Math.hypot(a.l - b.l, a.a - b.a, a.b - b.b);

function gatherSamples(image: RasterImage, maxSamples = 14_000): Sample[] {
  const { width, height, data } = image;
  const total = width * height;
  const step = Math.max(1, Math.round(Math.sqrt(total / maxSamples)));
  const samples: Sample[] = [];
  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      const i = (y * width + x) * 4;
      if (data[i + 3] < 125) continue;
      const rgb = { r: data[i], g: data[i + 1], b: data[i + 2] };
      const lin = rgbToLinear(rgb);
      const l = 0.4122214708 * lin.r + 0.5363325363 * lin.g + 0.0514459929 * lin.b;
      const m = 0.2119034982 * lin.r + 0.6806995451 * lin.g + 0.1073969566 * lin.b;
      const s = 0.0883024619 * lin.r + 0.2817188376 * lin.g + 0.6299787005 * lin.b;
      const l_ = Math.cbrt(l);
      const m_ = Math.cbrt(m);
      const s_ = Math.cbrt(s);
      samples.push({
        l: 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_,
        a: 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_,
        b: 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_,
        x: x / width,
        y: y / height,
      });
    }
  }
  return samples;
}

function kmeans(samples: Sample[], k: number, iterations = 24): Cluster[] {
  const n = samples.length;
  const clampedK = Math.min(k, n);
  const rng = mulberry32(0x5eed1234);
  const centers: Oklab[] = [];

  centers.push({ l: samples[0].l, a: samples[0].a, b: samples[0].b });
  const weights = new Float64Array(n);
  while (centers.length < clampedK) {
    let total = 0;
    for (let i = 0; i < n; i++) {
      let best = Infinity;
      for (const center of centers) {
        const d =
          (samples[i].l - center.l) ** 2 +
          (samples[i].a - center.a) ** 2 +
          (samples[i].b - center.b) ** 2;
        if (d < best) best = d;
      }
      weights[i] = best;
      total += best;
    }
    let index = Math.floor(rng() * n);
    if (total > 0) {
      let target = rng() * total;
      for (let i = 0; i < n; i++) {
        target -= weights[i];
        if (target <= 0) {
          index = i;
          break;
        }
      }
    }
    centers.push({
      l: samples[index].l,
      a: samples[index].a,
      b: samples[index].b,
    });
  }

  const assignment = new Int32Array(n).fill(-1);
  const sums = centers.map(() => ({ l: 0, a: 0, b: 0, x: 0, y: 0, n: 0 }));

  for (let iter = 0; iter < iterations; iter++) {
    let changed = false;
    for (let i = 0; i < n; i++) {
      let best = 0;
      let bestDist = Infinity;
      for (let c = 0; c < centers.length; c++) {
        const d =
          (samples[i].l - centers[c].l) ** 2 +
          (samples[i].a - centers[c].a) ** 2 +
          (samples[i].b - centers[c].b) ** 2;
        if (d < bestDist) {
          bestDist = d;
          best = c;
        }
      }
      if (assignment[i] !== best) {
        assignment[i] = best;
        changed = true;
      }
    }
    for (const sum of sums) {
      sum.l = 0;
      sum.a = 0;
      sum.b = 0;
      sum.x = 0;
      sum.y = 0;
      sum.n = 0;
    }
    for (let i = 0; i < n; i++) {
      const sum = sums[assignment[i]];
      sum.l += samples[i].l;
      sum.a += samples[i].a;
      sum.b += samples[i].b;
      sum.x += samples[i].x;
      sum.y += samples[i].y;
      sum.n += 1;
    }
    for (let c = 0; c < centers.length; c++) {
      const sum = sums[c];
      if (sum.n === 0) {
        // Re-seed an empty cluster to the sample farthest from every centre.
        let far = 0;
        let farDist = -1;
        for (let i = 0; i < n; i++) {
          let d = Infinity;
          for (const center of centers) d = Math.min(d, labDistance(samples[i], center));
          if (d > farDist) {
            farDist = d;
            far = i;
          }
        }
        centers[c] = { l: samples[far].l, a: samples[far].a, b: samples[far].b };
      } else {
        centers[c] = {
          l: sum.l / sum.n,
          a: sum.a / sum.n,
          b: sum.b / sum.n,
        };
      }
    }
    if (!changed) break;
  }

  const clusters: Cluster[] = centers.map((center, c) => {
    let size = 0;
    const bins = new Map<number, number>();
    const binKey = (i: number) => {
      const bx = Math.min(15, Math.floor(samples[i].x * 16));
      const by = Math.min(11, Math.floor(samples[i].y * 12));
      return by * 16 + bx;
    };
    for (let i = 0; i < n; i++) {
      if (assignment[i] !== c) continue;
      size += 1;
      const key = binKey(i);
      bins.set(key, (bins.get(key) ?? 0) + 1);
    }
    // Prefer a member pixel whose colour matches the cluster and whose region is
    // dense, so the marker visibly sits on the colour it produced.
    let bestPos: { x: number; y: number } | null = null;
    let bestScore = -Infinity;
    let nearest = { x: samples[0]?.x ?? 0.5, y: samples[0]?.y ?? 0.5 };
    let nearestDist = Infinity;
    for (let i = 0; i < n; i++) {
      if (assignment[i] !== c) continue;
      const d = labDistance(samples[i], center);
      if (d < nearestDist) {
        nearestDist = d;
        nearest = { x: samples[i].x, y: samples[i].y };
      }
      if (d > 0.04) continue;
      const score = (bins.get(binKey(i)) ?? 0) * 10 - d * 100;
      if (score > bestScore) {
        bestScore = score;
        bestPos = { x: samples[i].x, y: samples[i].y };
      }
    }
    const position = bestPos ?? nearest;
    return { center, size, x: position.x, y: position.y };
  });

  return clusters
    .filter((cluster) => cluster.size > 0)
    .sort((a, b) => b.size - a.size);
}

/** Drops near-duplicate clusters and tops the list up with far-apart pixels. */
function diversify(clusters: Cluster[], samples: Sample[], k: number): Cluster[] {
  const minDistance = 0.11;
  const accepted: Cluster[] = [];
  for (const cluster of clusters) {
    if (accepted.length >= k) break;
    if (accepted.every((a) => labDistance(a.center, cluster.center) >= minDistance)) {
      accepted.push(cluster);
    }
  }
  if (accepted.length >= k) return accepted.slice(0, k);

  const nearest = new Float64Array(samples.length).fill(Infinity);
  const refresh = (center: Oklab) => {
    for (let i = 0; i < samples.length; i++) {
      const d = labDistance(samples[i], center);
      if (d < nearest[i]) nearest[i] = d;
    }
  };
  for (const cluster of accepted) refresh(cluster.center);

  while (accepted.length < k) {
    let best = -1;
    let bestDist = -1;
    for (let i = 0; i < samples.length; i++) {
      if (nearest[i] > bestDist) {
        bestDist = nearest[i];
        best = i;
      }
    }
    if (best >= 0 && bestDist > 0.02) {
      const sample = samples[best];
      const center = { l: sample.l, a: sample.a, b: sample.b };
      accepted.push({ center, size: 0, x: sample.x, y: sample.y });
      refresh(center);
      continue;
    }
    // Flat or tiny images have nothing left to find; top up with tonal steps of
    // the colours already accepted so the tool always offers 5–8 ramps.
    const base = accepted[Math.floor(accepted.length / 2)]?.center ??
      accepted[0].center;
    const direction = accepted.length % 2 === 1 ? 1 : -1;
    const amount = 0.09 * Math.ceil((accepted.length + 1) / 2);
    accepted.push({
      center: {
        l: clamp(base.l + direction * amount, 0.08, 0.95),
        a: base.a * 0.85,
        b: base.b * 0.85,
      },
      size: 0,
      x: 0.5,
      y: 0.5,
    });
  }
  return accepted;
}

/** k-means palette extraction. Deterministic: same bytes in, same palette out. */
export function extractPalette(image: RasterImage, count = 7): Extraction {
  const start = performance.now();
  const k = Math.round(clamp(count, 5, 8));
  const samples = gatherSamples(image);
  if (samples.length === 0) {
    return { colors: [], ms: performance.now() - start };
  }
  const clusters = diversify(kmeans(samples, k), samples, k);
  const lchs = clusters.map((cluster) => oklabToOklch(cluster.center));
  const names = nameColors(lchs);
  const acceptedPixels = clusters.reduce((sum, cluster) => sum + cluster.size, 0) || 1;
  const colors: PaletteEntry[] = clusters.map((cluster, i) => {
    const mapped = gamutMapOklch(lchs[i]);
    return {
      hex: oklchToHex(mapped),
      oklch: mapped,
      name: names[i],
      x: clusters[i].x,
      y: clusters[i].y,
      share: cluster.size / acceptedPixels,
    };
  });
  return { colors, ms: performance.now() - start };
}

/** Average of a small patch around a point, averaged in linear light. */
export function sampleImagePoint(
  image: RasterImage,
  u: number,
  v: number,
  radius = 2,
): { hex: string; oklch: Oklch; x: number; y: number } {
  const cx = Math.round(clamp(u, 0, 1) * (image.width - 1));
  const cy = Math.round(clamp(v, 0, 1) * (image.height - 1));
  let r = 0;
  let g = 0;
  let b = 0;
  let n = 0;
  for (let y = cy - radius; y <= cy + radius; y++) {
    if (y < 0 || y >= image.height) continue;
    for (let x = cx - radius; x <= cx + radius; x++) {
      if (x < 0 || x >= image.width) continue;
      const i = (y * image.width + x) * 4;
      r += srgbToLinear(image.data[i] / 255);
      g += srgbToLinear(image.data[i + 1] / 255);
      b += srgbToLinear(image.data[i + 2] / 255);
      n += 1;
    }
  }
  const rgb: Rgb = n
    ? linearToRgb({ r: r / n, g: g / n, b: b / n })
    : { r: 0, g: 0, b: 0 };
  return {
    hex: rgbToHex(rgb),
    oklch: rgbToOklch(rgb),
    x: clamp(u, 0, 1),
    y: clamp(v, 0, 1),
  };
}

export const HARMONY_RULES = [
  { id: "analogous", label: "Analogous" },
  { id: "triad", label: "Triad" },
  { id: "split", label: "Split" },
  { id: "monochrome", label: "Monochrome" },
] as const;

export type HarmonyRule = (typeof HARMONY_RULES)[number]["id"];

const HUE_OFFSETS: Record<HarmonyRule, number[]> = {
  analogous: [-42, -28, -14, 0, 14, 28, 42],
  triad: [0, 120, 240],
  split: [0, 150, 210],
  monochrome: [0],
};

const LIGHTNESS_LIFTS = [0, -0.08, 0.08, -0.16, 0.16, -0.24, 0.24, -0.32, 0.32];

/** Harmonic palette from one seed colour, in OKLCH (hue rotations, not HSL). */
export function harmonyPalette(
  baseHex: string,
  rule: HarmonyRule,
  count = 7,
): PaletteEntry[] {
  const base = hexToOklch(baseHex);
  const total = Math.round(clamp(count, 5, 8));
  const offsets = HUE_OFFSETS[rule];
  const lchs: Oklch[] = Array.from({ length: total }, (_, i) => {
    const hue = base.h + offsets[i % offsets.length];
    const lift = i < offsets.length ? 0 : LIGHTNESS_LIFTS[i] ?? 0;
    const room = lift >= 0 ? 0.97 - base.l : base.l - 0.14;
    const l = clamp(base.l + Math.sign(lift) * Math.min(Math.abs(lift), Math.max(room, 0) * 0.9), 0.1, 0.98);
    const chroma = base.c < 0.006 ? 0 : base.c * (i < offsets.length ? 1 : 0.9);
    return gamutMapOklch({ l, c: chroma, h: hue });
  });
  const names = nameColors(lchs);
  return lchs.map((lch, i) => ({
    hex: oklchToHex(lch),
    oklch: lch,
    name: names[i],
    x: 0.5,
    y: 0.5,
    share: 1 / total,
  }));
}

/** One seed colour, one ramp — the "single colour" input mode. */
export function singleColor(baseHex: string): PaletteEntry[] {
  const oklch = hexToOklch(baseHex);
  const hex = oklchToHex(oklch);
  return [
    {
      hex,
      oklch,
      name: nameColors([oklch])[0],
      x: 0.5,
      y: 0.5,
      share: 1,
    },
  ];
}

/** A pleasant deterministic seed colour for the Generate button. */
export function seedColor(index: number): string {
  const hue = (index * 137.508 + 24) % 360;
  const l = 0.58 + 0.1 * Math.sin(index * 1.7);
  return oklchToHex(gamutMapOklch({ l, c: 0.15, h: hue }));
}

/** Renames a palette, keeping names unique. Used after a marker re-sample. */
export function renamePalette(colors: PaletteEntry[]): PaletteEntry[] {
  const names = nameColors(colors.map((entry) => entry.oklch));
  return colors.map((entry, i) => ({ ...entry, name: names[i] }));
}
