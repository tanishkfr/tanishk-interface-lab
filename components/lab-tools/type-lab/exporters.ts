import type { FontAxis, FontFormat } from "./font-file.ts";
import {
  buildScale,
  formatNumber,
  formatRatio,
  type ScaleConfig,
} from "./scale.ts";
import {
  ARTICLE_ROLE_STEP,
  fontStack,
  type SpecimenCase,
} from "./model.ts";

export type ExportFont = {
  name: string;
  family: string;
  sourceUrl: string;
  sources: { url: string; weight?: string; stretch?: string }[];
  format: FontFormat;
  variable: boolean;
  mono: boolean;
  axes: FontAxis[];
  weights: number[];
  weight: number;
  weightClass: number | null;
  isUser: boolean;
};

export type ExportConfig = {
  font: ExportFont;
  axes: Record<string, number>;
  features: string[];
  tracking: number;
  leading: number;
  textCase: SpecimenCase;
  scale: ScaleConfig;
};

const CASE_TO_CSS: Record<SpecimenCase, string> = {
  none: "none",
  upper: "uppercase",
  lower: "lowercase",
  capitalize: "capitalize",
};

const FORMAT_TO_CSS: Record<FontFormat, string> = {
  truetype: "truetype",
  opentype: "opentype",
  woff: "woff",
  woff2: "woff2",
  unknown: "truetype",
};

function axisByTag(font: ExportFont, tag: string): FontAxis | null {
  return font.axes.find((axis) => axis.tag === tag) ?? null;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function nearestWeight(weights: number[], target: number): number {
  if (weights.length === 0) return target;
  return weights.reduce(
    (best, weight) =>
      Math.abs(weight - target) < Math.abs(best - target) ? weight : best,
    weights[0],
  );
}

function roleWeight(font: ExportFont, target: number): number {
  const axis = axisByTag(font, "wght");
  if (font.variable && axis) return Math.round(clamp(target, axis.min, axis.max));
  return nearestWeight(font.weights, target);
}

function displayWeight(font: ExportFont, axes: Record<string, number>): number {
  const axis = axisByTag(font, "wght");
  if (font.variable && axis) {
    return Math.round(clamp(axes[axis.tag] ?? axis.default, axis.min, axis.max));
  }
  return font.weight;
}

function displayVariation(font: ExportFont, axes: Record<string, number>): string {
  if (!font.variable || font.axes.length === 0) return "";
  return font.axes
    .map((axis) => {
      const raw = axes[axis.tag];
      const value = clamp(
        typeof raw === "number" && Number.isFinite(raw) ? raw : axis.default,
        axis.min,
        axis.max,
      );
      return `"${axis.tag}" ${formatNumber(value, 2)}`;
    })
    .join(", ");
}

export function cssFontFamily(font: ExportFont): string {
  return fontStack(font.family, font.mono);
}

export function cssFontSource(font: ExportFont, url = font.sourceUrl): string {
  if (font.isUser) {
    const name = url.replace(/ /g, "%20");
    return `url("/fonts/${name}")`;
  }
  return `url("${url}")`;
}

function stepVar(step: number): string {
  return `--step-${step}`;
}

function tailwindStepVar(step: number): string {
  return `--text-step-${step < 0 ? `n${Math.abs(step)}` : step}`;
}

export function buildCss(config: ExportConfig): string {
  const scale = buildScale(config.scale);
  const family = cssFontFamily(config.font);
  const variation = displayVariation(config.font, config.axes);
  const display = displayWeight(config.font, config.axes);
  const heading = roleWeight(config.font, 680);
  const body = roleWeight(config.font, 400);
  const caption = roleWeight(config.font, 500);
  const features = config.features.length
    ? config.features.map((tag) => `"${tag}" 1`).join(", ")
    : "normal";

  const lines: string[] = [];
  lines.push("/* Type Lab — fluid type scale");
  lines.push(
    `   ${config.font.name}: ${formatNumber(config.scale.baseMin, 2)}px at ${config.scale.viewportMin}px → ${formatNumber(config.scale.baseMax, 2)}px at ${config.scale.viewportMax}px, ratio ${formatRatio(config.scale.ratio)}.`,
  );
  lines.push("   Sizes use rem bounds and a vw + rem middle term. */");
  lines.push("");
  lines.push(":root {");
  lines.push(`  --font-display: ${family};`);
  lines.push(`  --weight-display: ${display};`);
  lines.push(`  --weight-heading: ${heading};`);
  lines.push(`  --weight-body: ${body};`);
  lines.push(`  --weight-caption: ${caption};`);
  for (const step of scale.steps) {
    lines.push(`  ${stepVar(step.step)}: ${step.css};`);
  }
  lines.push(`  --leading-display: ${formatNumber(config.leading, 2)};`);
  lines.push(`  --leading-body: ${formatNumber(config.scale.bodyLeading, 2)};`);
  lines.push(`  --tracking-display: ${formatNumber(config.tracking, 3)}em;`);
  lines.push(`  --display-case: ${CASE_TO_CSS[config.textCase]};`);
  lines.push(`  --font-features: ${features};`);
  if (variation) lines.push(`  --variation-display: ${variation};`);
  lines.push("  --rhythm: calc(var(--step-0) * var(--leading-body));");
  lines.push("  --space-quarter: calc(var(--rhythm) * 0.25);");
  lines.push("  --space-half: calc(var(--rhythm) * 0.5);");
  lines.push("  --space-one: var(--rhythm);");
  lines.push("  --space-two: calc(var(--rhythm) * 2);");
  lines.push("  --space-three: calc(var(--rhythm) * 3);");
  lines.push("}");
  lines.push("");
  lines.push(".type-display,");
  lines.push(".type-heading,");
  lines.push(".type-body,");
  lines.push(".type-caption {");
  lines.push("  font-family: var(--font-display);");
  lines.push("  font-feature-settings: var(--font-features);");
  lines.push("  margin: 0;");
  lines.push("}");
  lines.push("");
  lines.push(".type-display {");
  lines.push("  font-size: var(--step-6);");
  lines.push("  font-weight: var(--weight-display);");
  lines.push("  line-height: var(--leading-display);");
  lines.push("  letter-spacing: var(--tracking-display);");
  lines.push("  text-transform: var(--display-case);");
  if (variation) {
    lines.push("  font-variation-settings: var(--variation-display);");
  }
  lines.push("  text-wrap: balance;");
  lines.push("}");
  lines.push("");
  lines.push(".type-heading {");
  lines.push(`  font-size: var(--step-${ARTICLE_ROLE_STEP.heading});`);
  lines.push("  font-weight: var(--weight-heading);");
  lines.push("  line-height: 1.08;");
  lines.push("  text-wrap: balance;");
  lines.push("}");
  lines.push("");
  lines.push(".type-body {");
  lines.push("  font-size: var(--step-0);");
  lines.push("  font-weight: var(--weight-body);");
  lines.push("  line-height: var(--leading-body);");
  lines.push("  text-wrap: pretty;");
  lines.push("}");
  lines.push("");
  lines.push(".type-caption {");
  lines.push("  font-size: var(--step--1);");
  lines.push("  font-weight: var(--weight-caption);");
  lines.push("  line-height: 1.4;");
  lines.push("}");
  lines.push("");
  return lines.join("\n");
}

export function buildTailwind(config: ExportConfig): string {
  const scale = buildScale(config.scale);
  const family = cssFontFamily(config.font);
  const lines: string[] = [];
  lines.push("/* Type Lab — Tailwind v4 @theme");
  lines.push(
    `   ${config.font.name} · ${formatNumber(config.scale.baseMin, 2)}px @ ${config.scale.viewportMin}px → ${formatNumber(config.scale.baseMax, 2)}px @ ${config.scale.viewportMax}px · ratio ${formatRatio(config.scale.ratio)}`,
  );
  lines.push('   Paste into the stylesheet that already imports Tailwind. */');
  lines.push("");
  lines.push("@theme {");
  lines.push(`  --font-display: ${family};`);
  for (const step of scale.steps) {
    lines.push(`  ${tailwindStepVar(step.step)}: ${step.css};`);
  }
  lines.push(`  --leading-display: ${formatNumber(config.leading, 2)};`);
  lines.push(`  --leading-body: ${formatNumber(config.scale.bodyLeading, 2)};`);
  lines.push(`  --tracking-display: ${formatNumber(config.tracking, 3)}em;`);
  lines.push(
    `  --spacing-rhythm: calc(var(--text-step-0) * ${formatNumber(config.scale.bodyLeading, 2)});`,
  );
  lines.push("}");
  lines.push("");
  lines.push("/* Usage");
  lines.push('   <h2 class="font-display text-step-4 leading-display">'); // keep comment closed below
  lines.push('     A scale that keeps its composure');
  lines.push("   </h2> */");
  lines.push("");
  return lines.join("\n");
}

export function buildTokens(config: ExportConfig): string {
  const scale = buildScale(config.scale);
  const display = displayWeight(config.font, config.axes);
  const tokens: Record<string, unknown> = {
    $description: `Type Lab fluid scale for ${config.font.name}.`,
    font: {
      family: {
        $type: "fontFamily",
        $value: cssFontFamily(config.font)
          .split(",")
          .map((part) => part.trim().replace(/^"|"$/g, "")),
      },
      weight: {
        $type: "fontWeight",
        $value: display,
      },
      features: {
        $type: "string",
        $value: config.features.length
          ? config.features.map((tag) => `"${tag}" 1`).join(", ")
          : "normal",
      },
    },
    type: {
      scale: Object.fromEntries(
        scale.steps.map((step) => [
          `step-${step.step < 0 ? `n${Math.abs(step.step)}` : step.step}`,
          {
            $type: "dimension",
            $value: step.css,
            $extensions: {
              "lab.type-lab": {
                step: step.step,
                minPx: step.minPx,
                maxPx: step.maxPx,
                viewportMin: config.scale.viewportMin,
                viewportMax: config.scale.viewportMax,
              },
            },
          },
        ]),
      ),
      leading: {
        display: { $type: "number", $value: config.leading },
        body: { $type: "number", $value: config.scale.bodyLeading },
      },
      tracking: {
        display: { $type: "dimension", $value: `${formatNumber(config.tracking, 3)}em` },
      },
    },
    rhythm: {
      unit: {
        $type: "dimension",
        $value: `calc(var(--step-0) * ${formatNumber(config.scale.bodyLeading, 2)})`,
      },
    },
    $extensions: {
      "lab.type-lab": {
        font: config.font.name,
        ratio: config.scale.ratio,
        baseMin: config.scale.baseMin,
        baseMax: config.scale.baseMax,
        viewportMin: config.scale.viewportMin,
        viewportMax: config.scale.viewportMax,
      },
    },
  };
  return `${JSON.stringify(tokens, null, 2)}\n`;
}

export function buildFontSnippet(config: ExportConfig): string {
  const font = config.font;
  const family = font.family;
  const variation = displayVariation(font, config.axes);
  const weightAxis = axisByTag(font, "wght");
  const widthAxis = axisByTag(font, "wdth");
  const lines: string[] = [];
  lines.push("/* Type Lab — @font-face and variable settings");
  if (font.isUser) {
    lines.push("   Serve this file from /public/fonts, then adjust the path. */");
  } else {
    lines.push(`   ${family} is bundled with the Lab under the SIL Open Font License. */`);
  }
  lines.push("");
  const sources =
    font.sources.length > 0
      ? font.sources
      : [{ url: font.sourceUrl }];
  for (const source of sources) {
    lines.push("@font-face {");
    lines.push(`  font-family: "${family}";`);
    lines.push(
      `  src: ${cssFontSource(font, source.url)} format("${FORMAT_TO_CSS[font.format]}");`,
    );
    if (source.weight) {
      lines.push(`  font-weight: ${source.weight};`);
    } else if (font.variable && weightAxis) {
      lines.push(
        `  font-weight: ${formatNumber(weightAxis.min)} ${formatNumber(weightAxis.max)};`,
      );
    } else {
      lines.push(`  font-weight: ${font.weight};`);
    }
    const stretch =
      source.stretch ??
      (font.variable && widthAxis
        ? `${formatNumber(widthAxis.min)}% ${formatNumber(widthAxis.max)}%`
        : null);
    if (stretch) lines.push(`  font-stretch: ${stretch};`);
    lines.push("  font-display: swap;");
    lines.push("}");
    lines.push("");
  }
  lines.push(".type-display {");
  lines.push(`  font-family: ${cssFontFamily(font)};`);
  lines.push(`  font-weight: ${displayWeight(font, config.axes)};`);
  if (font.variable && widthAxis) {
    const value = config.axes[widthAxis.tag] ?? widthAxis.default;
    lines.push(`  font-stretch: ${formatNumber(value, 2)}%;`);
  }
  if (variation) {
    lines.push(`  font-variation-settings: ${variation};`);
  }
  lines.push(
    `  font-feature-settings: ${
      config.features.length
        ? config.features.map((tag) => `"${tag}" 1`).join(", ")
        : "normal"
    };`,
  );
  lines.push(`  font-size: var(--step-6);`);
  lines.push(`  line-height: ${formatNumber(config.leading, 2)};`);
  lines.push(`  letter-spacing: ${formatNumber(config.tracking, 3)}em;`);
  lines.push(`  text-transform: ${CASE_TO_CSS[config.textCase]};`);
  lines.push("  text-wrap: balance;");
  lines.push("}");
  lines.push("");
  return lines.join("\n");
}

export function buildExports(config: ExportConfig) {
  return {
    css: buildCss(config),
    tailwind: buildTailwind(config),
    tokens: buildTokens(config),
    font: buildFontSnippet(config),
  };
}
