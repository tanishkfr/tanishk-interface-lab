import { projects } from "@/lib/playground/projects";
import { skills } from "@/lib/skills/registry";
import { docEntries } from "@/lib/registry/doc-entries";
import { SiteNav, type NavItem, type NavSection } from "./site-nav";

const play = (category: "Experiment" | "Tool"): NavItem[] =>
  projects
    .filter((p) => p.category === category)
    .map((p) => ({
      key: p.slug,
      href: `/play/${p.slug}`,
      name: p.name,
      note: p.medium,
      image: `/previews/${p.slug}.jpg`,
    }));

const software: NavItem[] = [
  { key: "vector-kitchen", href: "/play/vector-kitchen", name: "Vector Kitchen", note: "Browser prototype · v0.1", image: "/software/vector-kitchen-flat-lay.webp" },
  { key: "grid-crimes", href: "/software/grid-crimes", name: "Grid Crimes", note: "Figma plugin · v0.1.0", image: "/software/grid-crimes/feature-still-life.webp" },
  { key: "afterclick", href: "/software/afterclick", name: "AFTERCLICK", note: "Browser extension + Studio", image: "/software/afterclick/feature-cover.jpg" },
  { key: "fix-storage", href: "/software/fix-storage", name: "fix-storage", note: "Windows utility · v0.2.0", image: "/software/fix-storage/feature-cover.webp" },
];

/** Server wrapper: counts and preview cards come from the real catalogs. */
export function SiteHeader() {
  const experiments = play("Experiment");
  const tools = play("Tool");
  const components = docEntries();
  const sections: NavSection[] = [
    { href: "/experiments", label: "Experiments", unit: "pieces", count: experiments.length, tint: "#f4cdbb", items: experiments },
    { href: "/tools", label: "Tools", unit: "pieces", count: tools.length, tint: "#cfe0f5", items: tools },
    {
      href: "/components", label: "Components", unit: "items", count: components.length, tint: "#d3e8df",
      items: components.slice(0, 6).map((c) => ({ key: c.slug, href: `/experiments/${c.slug}`, name: c.name, note: c.tagline, tag: c.category, image: `/previews/components/${c.slug}.jpg` })),
    },
    {
      href: "/skills", label: "Skills", unit: "files", count: skills.length, tint: "#e6ebb4",
      items: skills.slice(0, 8).map((s) => ({ key: s.slug, href: `/skills/${s.slug}`, name: s.name, note: s.tagline, tag: s.tags[0] })),
    },
    { href: "/software", label: "Software", unit: "apps", count: software.length, tint: "#ddd3f0", items: software },
  ];
  return <SiteNav sections={sections} />;
}
