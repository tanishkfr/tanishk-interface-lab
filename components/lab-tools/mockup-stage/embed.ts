/** Filenames and the copy-paste embed note for exported clips. */

export type ExportKind = "png" | "webm" | "mp4";

function slug(value: string): string {
  const cleaned = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned || "mockup";
}

export function exportFilename(
  deviceId: string,
  kind: ExportKind,
  ratio: 1 | 2 = 1,
  transparent = false,
): string {
  const base = `mockup-stage-${slug(deviceId)}`;
  if (kind === "png") {
    return `${base}${ratio === 2 ? "-2x" : ""}${transparent ? "-transparent" : ""}.png`;
  }
  return `${base}-orbit.${kind}`;
}

export interface EmbedOptions {
  src: string;
  deviceLabel: string;
  width: number;
  height: number;
}

export function embedCode({ src, deviceLabel, width, height }: EmbedOptions): {
  html: string;
  react: string;
} {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const label = `${deviceLabel} mockup, orbiting`;
  return {
    html: `<video src="${src}" width="${w}" height="${h}"\n       autoplay muted loop playsinline\n       aria-label="${label}"></video>`,
    react: `<video\n  src="${src}"\n  width={${w}}\n  height={${h}}\n  autoPlay\n  muted\n  loop\n  playsInline\n  aria-label="${label}"\n/>`,
  };
}
