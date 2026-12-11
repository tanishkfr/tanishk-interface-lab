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
export function ProjectArtwork({ slug }: { slug: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      className="project-art-image"
      src={`/previews/${slug}.jpg`}
      alt=""
      loading="lazy"
      decoding="async"
    />
  );
}
