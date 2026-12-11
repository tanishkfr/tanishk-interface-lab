/** Normalisation, readouts and the JSON export for Data Sculpt. Pure. */

import type { Dataset } from "./parse.ts";
import type { SculptForm, SculptMaterial } from "./types.ts";

export type Normalised = {
  /** Raw values by series, exactly as typed. */
  raw: number[][];
  /** Clamped to 0..1 against the dataset maximum. */
  values: number[][];
  min: number;
  max: number;
  /** How many numbers fell below zero and were lifted to the floor. */
  clamped: number;
  sum: number;
  total: number;
};

export function normaliseDataset(dataset: Dataset): Normalised {
  const raw = dataset.series.map((serie) => serie.values.slice());
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  let sum = 0;
  let total = 0;
  let clamped = 0;

  for (const values of raw) {
    for (const value of values) {
      if (!Number.isFinite(value)) continue;
      min = Math.min(min, value);
      max = Math.max(max, value);
      sum += value;
      total++;
      if (value < 0) clamped++;
    }
  }
  if (!Number.isFinite(min)) min = 0;
  if (!Number.isFinite(max)) max = 0;
  const ceiling = Math.max(max, 0);
  const scale = ceiling > 0 ? ceiling : 1;

  const values = raw.map((seriesValues) =>
    seriesValues.map((value) => {
      if (!Number.isFinite(value)) return 0;
      return Math.min(1, Math.max(0, value) / scale);
    }),
  );

  return { raw, values, min, max, clamped, sum, total };
}

const VALUE_FORMAT = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

export function formatValue(value: number): string {
  if (!Number.isFinite(value)) return "—";
  return VALUE_FORMAT.format(value);
}

export function formatCompact(value: number): string {
  if (!Number.isFinite(value)) return "—";
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `${trim(value / 1_000_000)}m`;
  if (abs >= 10_000) return `${trim(value / 1000)}k`;
  return formatValue(value);
}

function trim(value: number): string {
  return value.toFixed(value >= 100 ? 0 : 1).replace(/\.0$/, "");
}

export function formatRange(normalised: Normalised): string {
  const low = formatCompact(normalised.min);
  const high = formatCompact(normalised.max);
  return low === high ? high : `${low}–${high}`;
}

export function datasetSummary(dataset: Dataset, normalised: Normalised): string {
  const rows = dataset.labels.length;
  const series = dataset.series.length;
  return `${rows} ${rows === 1 ? "row" : "rows"} · ${series} series · ${formatRange(normalised)}`;
}

export type JsonView = {
  form: SculptForm;
  material: SculptMaterial;
  relief: number;
};

/** The exact table plus the view that produced it, ready to paste elsewhere. */
export function datasetJson(dataset: Dataset, view: JsonView): string {
  return `${JSON.stringify(
    {
      generator: "Lab · Data Sculpt",
      version: 1,
      form: view.form,
      material: view.material,
      relief: Number(view.relief.toFixed(3)),
      labelHeader: dataset.labelHeader,
      labels: dataset.labels,
      series: dataset.series.map((serie) => ({
        name: serie.name,
        values: serie.values,
      })),
    },
    null,
    2,
  )}\n`;
}

/** sRGB hex to linear RGB, for three.js vertex colours without importing three. */
export function hexToLinearRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "").trim();
  const value =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean.padEnd(6, "0").slice(0, 6);
  const r = parseInt(value.slice(0, 2), 16) / 255;
  const g = parseInt(value.slice(2, 4), 16) / 255;
  const b = parseInt(value.slice(4, 6), 16) / 255;
  const linear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return [linear(r), linear(g), linear(b)];
}
