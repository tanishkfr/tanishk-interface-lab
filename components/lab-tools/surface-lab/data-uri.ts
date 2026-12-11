/** Builds compact, quote-safe SVG data URIs for CSS url() values. */

export function svgDataUri(svg: string): string {
  const compact = svg.replace(/\s+/g, " ").trim();
  return `data:image/svg+xml,${encodeURIComponent(compact)}`;
}
