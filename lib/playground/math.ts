export type Recipe = {
  count: number;
  twist: number;
  petals: number;
  radius: number;
  seed: number;
  ink: string;
  paper: string;
  kind: "orbit" | "ribbon" | "petal";
};
export const DEFAULT_RECIPE: Recipe = {
  count: 42,
  twist: 137.5,
  petals: 5,
  radius: 160,
  seed: 1,
  ink: "#d9f66f",
  paper: "#252737",
  kind: "orbit",
};
export function recipeShapes(r: Recipe) {
  return Array.from({ length: r.count }, (_, i) => {
    const a = ((i * r.twist + r.seed * 13) * Math.PI) / 180;
    const orbit = Math.sqrt(i / Math.max(1, r.count - 1)) * r.radius;
    return {
      x: 300 + Math.cos(a) * orbit,
      y: 300 + Math.sin(a) * orbit,
      rotation: i * r.twist,
      size: 12 + 26 * (1 - i / r.count),
      d: `M 0 -30 C ${r.petals * 8} -25 ${r.petals * 8} 25 0 30 C ${-r.petals * 8} 25 ${-r.petals * 8} -25 0 -30 Z`,
    };
  });
}
export function vectorSvg(r: Recipe) {
  const shapes = recipeShapes(r)
    .map(
      (s) =>
        `<g transform="translate(${s.x.toFixed(2)} ${s.y.toFixed(2)}) rotate(${s.rotation.toFixed(2)})">${r.kind === "orbit" ? `<circle r="${s.size.toFixed(2)}"/>` : r.kind === "ribbon" ? `<rect x="-${s.size}" y="-5" width="${s.size * 2}" height="10" rx="5"/>` : `<path d="${s.d}" transform="scale(${s.size / 30})"/>`}</g>`,
    )
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1200" viewBox="0 0 600 600"><title>Vector Kitchen recipe ${r.seed}</title><rect width="600" height="600" fill="${r.paper}"/><g fill="none" stroke="${r.ink}" stroke-width="1.2">${shapes}</g></svg>`;
}
