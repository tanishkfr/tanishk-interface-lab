import { PlaygroundHome } from "@/components/playground/home";
import { experimentCount, homeExperiments } from "@/lib/registry/experiments";
import { skills } from "@/lib/skills/registry";

/**
 * The homepage receives only the curated component collection. The full
 * library lives at /components and must not leak into this index or its
 * search results. See HOME_FEATURED_SLUGS in the registry.
 */
export default function Home() {
  return (
    <PlaygroundHome
      componentCount={experimentCount}
      skills={skills.map((k) => ({ slug: k.slug, name: k.name, tagline: k.tagline }))}
      components={homeExperiments().map((e) => ({
        slug: e.slug,
        name: e.name,
        description: e.tagline,
        category: e.category,
      }))}
    />
  );
}
