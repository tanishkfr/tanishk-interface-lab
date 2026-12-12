"use client";

import {
  parseFontFile,
  type FontAxis,
  type FontFormat,
  type ParsedFont,
} from "./font-file.ts";
import type { FontCatalogEntry, FontFaceSource } from "./model.ts";

export type LoadedFont = {
  id: string;
  name: string;
  note: string;
  family: string;
  sourceUrl: string;
  format: FontFormat;
  variable: boolean;
  mono: boolean;
  weights: number[];
  axes: FontAxis[];
  features: string[];
  featuresKnown: boolean;
  weightClass: number | null;
  preferredAxes: Record<string, number>;
  sources: FontFaceSource[];
  faces: FontFace[];
  isUser: boolean;
  license: string;
};

const MAX_FONT_BYTES = 12 * 1024 * 1024;
const ALLOWED_EXTENSIONS = [".woff2", ".ttf", ".otf"];

function descriptorsFor(
  face: FontFaceSource,
): FontFaceDescriptors {
  return {
    weight: face.weight ?? "400",
    stretch: face.stretch ?? "normal",
    style: face.style ?? "normal",
    display: "swap",
  };
}

function variableDescriptors(axes: FontAxis[], weightClass: number | null): FontFaceDescriptors {
  const weightAxis = axes.find((axis) => axis.tag === "wght");
  const widthAxis = axes.find((axis) => axis.tag === "wdth");
  return {
    weight: weightAxis
      ? `${weightAxis.min} ${weightAxis.max}`
      : String(weightClass ?? 400),
    stretch: widthAxis ? `${widthAxis.min}% ${widthAxis.max}%` : "normal",
    style: "normal",
    display: "swap",
  };
}

function parsedFeaturesKnown(parsed: ParsedFont | null): boolean {
  if (!parsed) return false;
  return (
    parsed.format === "truetype" ||
    parsed.format === "opentype"
  );
}

function makeLoaded(
  entry: Pick<
    FontCatalogEntry,
    | "id"
    | "name"
    | "note"
    | "family"
    | "sourceUrl"
    | "format"
    | "variable"
    | "mono"
    | "weights"
    | "faces"
    | "initialAxes"
    | "fallbackAxes"
    | "featuresKnown"
    | "license"
  >,
  parsed: ParsedFont | null,
  faces: FontFace[],
): LoadedFont {
  const axes = parsed && parsed.axes.length > 0 ? parsed.axes : entry.fallbackAxes;
  return {
    id: entry.id,
    name: entry.name,
    note: entry.note,
    family: entry.family,
    sourceUrl: entry.sourceUrl,
    format: parsed && parsed.format !== "unknown" ? parsed.format : entry.format,
    variable: entry.variable,
    mono: entry.mono,
    weights: entry.weights,
    axes,
    features: parsed?.features ?? [],
    featuresKnown: entry.featuresKnown && parsedFeaturesKnown(parsed),
    weightClass: parsed?.weightClass ?? entry.weights[0] ?? 400,
    preferredAxes: entry.initialAxes,
    sources: entry.faces,
    faces,
    isUser: false,
    license: entry.license,
  };
}

function unloadFaces(faces: FontFace[]) {
  for (const face of faces) {
    document.fonts.delete(face);
  }
}

async function fetchFace(url: string, signal?: AbortSignal): Promise<ArrayBuffer> {
  const response = await fetch(url, { signal, cache: "force-cache" });
  if (!response.ok) {
    throw new Error(`The font file ${url} could not be loaded (${response.status}).`);
  }
  const buffer = await response.arrayBuffer();
  if (buffer.byteLength === 0) {
    throw new Error(`The font file ${url} is empty.`);
  }
  return buffer;
}

export async function loadBuiltinFont(
  entry: FontCatalogEntry,
  signal?: AbortSignal,
): Promise<LoadedFont> {
  const faces: FontFace[] = [];
  let parsed: ParsedFont | null = null;
  try {
    for (let index = 0; index < entry.faces.length; index += 1) {
      if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
      const spec = entry.faces[index];
      const buffer = await fetchFace(spec.url, signal);
      if (index === 0) {
        try {
          parsed = parseFontFile(new Uint8Array(buffer));
        } catch {
          parsed = null;
        }
      }
      if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
      let face: FontFace;
      try {
        face = new FontFace(entry.family, buffer, descriptorsFor(spec));
        await face.load();
      } catch {
        throw new Error(`${entry.name} could not be loaded as a font.`);
      }
      if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
      document.fonts.add(face);
      faces.push(face);
    }
    return makeLoaded(entry, parsed, faces);
  } catch (error) {
    unloadFaces(faces);
    throw error;
  }
}

export async function loadUserFont(
  file: File,
  id: string,
  family: string,
): Promise<LoadedFont> {
  const lower = file.name.toLowerCase();
  if (!ALLOWED_EXTENSIONS.some((extension) => lower.endsWith(extension))) {
    throw new Error("Use a .woff2, .ttf or .otf file.");
  }
  if (file.size === 0) throw new Error("That file is empty.");
  if (file.size > MAX_FONT_BYTES) {
    throw new Error("That font is larger than 12 MB. Try a subset or a lighter build.");
  }
  const buffer = await file.arrayBuffer();
  const parsed = parseFontFile(new Uint8Array(buffer));
  if (parsed.format === "unknown") {
    throw new Error("That file is not an OpenType or TrueType font.");
  }
  const axes = parsed.axes;
  let face: FontFace;
  try {
    face = new FontFace(
      family,
      buffer,
      axes.length > 0
        ? variableDescriptors(axes, parsed.weightClass)
        : {
            weight: String(parsed.weightClass ?? 400),
            style: "normal",
            display: "swap",
          },
    );
    await face.load();
  } catch {
    throw new Error("The browser could not read that font.");
  }
  document.fonts.add(face);
  const base = file.name.replace(/\.[^.]+$/, "");
  const displayName = (parsed.family || base || "Uploaded font")
    .replace(/["\\]/g, "")
    .trim();
  const weightClass = parsed.weightClass ?? 400;
  const weightAxis = axes.find((axis) => axis.tag === "wght");
  const widthAxis = axes.find((axis) => axis.tag === "wdth");
  return {
    id,
    name: displayName || "Uploaded font",
    note:
      axes.length > 0
        ? `Uploaded variable font with ${axes.length} axes.`
        : parsed.format === "woff2"
          ? "Uploaded WOFF2. Its compressed axis table is not readable in the browser."
          : "Uploaded static font.",
    family,
    sourceUrl: file.name,
    format: parsed.format,
    variable: axes.length > 0,
    mono: /mono/i.test(parsed.family || base),
    weights: axes.length > 0 ? [] : [weightClass],
    axes,
    features: parsed.features,
    featuresKnown: parsedFeaturesKnown(parsed),
    weightClass,
    preferredAxes: {},
    sources: [
      {
        url: file.name,
        weight: weightAxis
          ? `${weightAxis.min} ${weightAxis.max}`
          : String(weightClass),
        stretch: widthAxis
          ? `${widthAxis.min}% ${widthAxis.max}%`
          : undefined,
      },
    ],
    faces: [face],
    isUser: true,
    license: "Check the font's own licence before shipping it.",
  };
}

export function unloadFont(font: LoadedFont) {
  unloadFaces(font.faces);
}
