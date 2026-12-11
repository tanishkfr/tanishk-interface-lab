/**
 * Export serialisers. Everything is a pure string builder so tests can parse the
 * output and the UI can copy or download the exact same text.
 */
import { colorSlug, formatOklch } from "./color.ts";
import type { Ramp } from "./ramp.ts";

export type RampExport = { name: string; ramp: Ramp };

function slugs(entries: RampExport[]): string[] {
  const used = new Map<string, number>();
  return entries.map((entry) => {
    const base = colorSlug(entry.name) || "colour";
    const seen = (used.get(base) ?? 0) + 1;
    used.set(base, seen);
    return seen === 1 ? base : `${base}-${seen}`;
  });
}

/** CSS custom properties: hex first, OKLCH inside @supports (the standard fallback). */
export function cssVariables(entries: RampExport[]): string {
  const names = slugs(entries);
  const hexLines: string[] = [];
  const oklchLines: string[] = [];
  entries.forEach((entry, i) => {
    entry.ramp.steps.forEach((step) => {
      hexLines.push(`  --color-${names[i]}-${step.step}: ${step.hex};`);
      oklchLines.push(
        `    --color-${names[i]}-${step.step}: ${formatOklch(step.oklch)};`,
      );
    });
  });
  return [
    `/* Palette Forge — ${entries.length} ramps × 11 steps.`,
    `   Base colours: ${entries.map((e) => e.ramp.baseHex).join(", ")}.`,
    "   Hex is the fallback; OKLCH takes over where supported. */",
    ":root {",
    ...hexLines,
    "}",
    "",
    "@supports (color: oklch(0% 0 0)) {",
    "  :root {",
    ...oklchLines,
    "  }",
    "}",
    "",
  ].join("\n");
}

/** Tailwind v4 theme block (CSS-first config). */
export function tailwindTheme(entries: RampExport[]): string {
  const names = slugs(entries);
  const lines: string[] = [];
  entries.forEach((entry, i) => {
    entry.ramp.steps.forEach((step) => {
      lines.push(`  --color-${names[i]}-${step.step}: ${formatOklch(step.oklch)};`);
    });
  });
  return [
    `/* Palette Forge — paste into your Tailwind v4 stylesheet. */`,
    "@theme {",
    ...lines,
    "}",
    "",
  ].join("\n");
}

type TokenLeaf = {
  $value: string;
  $extensions: { oklch: string };
};

/** W3C design tokens: colour groups with $type, hex $value and an OKLCH extension. */
export function tokensJson(entries: RampExport[]): string {
  const names = slugs(entries);
  const color: Record<string, unknown> = {};
  entries.forEach((entry, i) => {
    const group: Record<string, TokenLeaf> = {};
    entry.ramp.steps.forEach((step) => {
      group[step.step] = {
        $value: step.hex,
        $extensions: { oklch: formatOklch(step.oklch) },
      };
    });
    color[names[i]] = { $type: "color", ...group };
  });
  const doc = {
    $description: "Palette Forge tonal ramps (11 steps, OKLCH, gamut mapped)",
    color,
  };
  return `${JSON.stringify(doc, null, 2)}\n`;
}

const escapeXml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/**
 * A standalone poster of every swatch: one column per ramp, one row per step.
 * Opens in any browser or design tool that reads SVG.
 */
export function swatchesSvg(entries: RampExport[]): string {
  const margin = 28;
  const labelGutter = 74;
  const columnWidth = 92;
  const columnGap = 8;
  const rowHeight = 44;
  const headerHeight = 76;
  const width = margin * 2 + labelGutter + entries.length * columnWidth +
    Math.max(0, entries.length - 1) * columnGap;
  const height = margin * 2 + headerHeight + 11 * rowHeight + 30;
  const names = slugs(entries);
  const parts: string[] = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="Palette Forge swatches">`,
  );
  parts.push(`<title>Palette Forge swatches</title>`);
  parts.push(`<rect width="${width}" height="${height}" fill="#f8f7f1"/>`);
  parts.push(
    `<text x="${margin}" y="${margin + 18}" font-family="ui-monospace, monospace" font-size="10" letter-spacing="1.6" fill="#23241f" fill-opacity="0.55">PALETTE FORGE</text>`,
  );
  parts.push(
    `<text x="${margin}" y="${margin + 40}" font-family="ui-monospace, monospace" font-size="9" fill="#23241f" fill-opacity="0.4">${entries.length} RAMPS · 11 STEPS · OKLCH ${formatOklch(entries[0]?.ramp.steps[5].oklch ?? { l: 0, c: 0, h: 0 })}</text>`,
  );

  entries.forEach((entry, i) => {
    const x = margin + labelGutter + i * (columnWidth + columnGap);
    parts.push(
      `<text x="${x}" y="${margin + 62}" font-family="ui-sans-serif, system-ui, sans-serif" font-size="12" font-weight="600" fill="#23241f">${escapeXml(entry.name)}</text>`,
    );
    entry.ramp.steps.forEach((step, row) => {
      const y = margin + headerHeight + row * rowHeight;
      parts.push(
        `<rect x="${x}" y="${y}" width="${columnWidth}" height="${rowHeight - 4}" rx="6" fill="${step.hex}"><title>${escapeXml(names[i])} ${step.step} · ${step.hex} · ${formatOklch(step.oklch)}</title></rect>`,
      );
      if (i === 0) {
        parts.push(
          `<text x="${x - 14}" y="${y + rowHeight / 2 + 3}" text-anchor="end" font-family="ui-monospace, monospace" font-size="9" fill="#23241f" fill-opacity="0.5">${step.step}</text>`,
        );
      }
    });
  });

  parts.push(
    `<text x="${margin}" y="${height - 22}" font-family="ui-monospace, monospace" font-size="9" fill="#23241f" fill-opacity="0.35">GENERATED LOCALLY · OKLCH RAMPS · GAMUT MAPPED</text>`,
  );
  parts.push("</svg>");
  return parts.join("\n");
}
