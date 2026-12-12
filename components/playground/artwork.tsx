import {
  DEFAULT_RECIPE,
  recipeShapes,
  type Recipe,
} from "@/lib/playground/math";

export function VectorArtwork({
  recipe = DEFAULT_RECIPE,
}: {
  recipe?: Recipe;
}) {
  return (
    <svg
      viewBox="0 0 600 600"
      role="img"
      aria-label={`${recipe.kind} pattern with ${recipe.count} shapes, ${recipe.twist} degree divergence`}
    >
      <rect width="600" height="600" fill={recipe.paper} />
      <g fill="none" stroke={recipe.ink} strokeWidth="1.2">
        {recipeShapes(recipe).map((s, i) => (
          <g
            key={i}
            transform={`translate(${s.x.toFixed(2)} ${s.y.toFixed(2)}) rotate(${s.rotation.toFixed(2)})`}
          >
            {recipe.kind === "orbit" ? (
              <circle r={s.size} />
            ) : recipe.kind === "ribbon" ? (
              <rect x={-s.size} y="-5" width={s.size * 2} height="10" rx="5" />
            ) : (
              <path d={s.d} transform={`scale(${s.size / 30})`} />
            )}
          </g>
        ))}
      </g>
    </svg>
  );
}
/**
 * Card art for the catalog. Each experiment and tool has a captured still at
 * public/previews/<slug>.jpg (made by scripts/capture-previews.mjs).
 */
export const PASTEL: Record<string, string> = {
  "exploded-view": "#d6dce8",
  "ascii-maker": "#e6ebb4",
  "thought-matrix": "#f1e2cf",
  "data-sculpt": "#f1d8c8",
  "liquid-glass": "#cfe0f5",
  ink: "#d9d3ef",
  "particle-portrait": "#f5d7cf",
  "audio-terrain": "#dcd4f2",
  "kinetic-type": "#f9c8b6",
  "scroll-theater": "#d3e8df",
  "depth-photo": "#cfe3cc",
  "motion-bench": "#f3e2b6",
  "gradient-studio": "#f6d3dd",
  "type-lab": "#ece6d2",
  "palette-forge": "#cde3f0",
  "mockup-stage": "#e3dccd",
  "surface-lab": "#dfe5dc",
};

/** A pastel ground with the piece's own stage framed in a cream device card. */
export function ProjectArtwork({
  slug,
  name,
  kind,
}: {
  slug: string;
  name: string;
  kind: string;
}) {
  return (
    <div className="project-frame">
      <div className="project-frame-bar">
        <span>
          <i aria-hidden="true" />
          {name}
        </span>
        <span>{kind}</span>
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        className="project-art-image"
        src={`/previews/${slug}.jpg`}
        alt=""
        loading="lazy"
        decoding="async"
      />
    </div>
  );
}
