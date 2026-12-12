import { readdirSync } from "node:fs";
import { join } from "node:path";
import { projects } from "@/lib/playground/projects";
import { skills } from "@/lib/skills/registry";
import { docEntries } from "@/lib/registry/doc-entries";
import { SiteNav, type NavSection } from "./site-nav";

const pick = (category: "Experiment" | "Tool") =>
  projects
    .filter((p) => p.category === category)
    .map((p) => ({ slug: p.slug, name: p.name, medium: p.medium }));

/** Software apps are the route folders under app/software. */
const softwareCount = () =>
  readdirSync(join(process.cwd(), "app", "software"), { withFileTypes: true }).filter((d) => d.isDirectory()).length;

/** Server wrapper: counts and preview cards come from the real catalogs. */
export function SiteHeader() {
  const experiments = pick("Experiment");
  const tools = pick("Tool");
  const sections: NavSection[] = [
    { href: "/experiments", label: "Experiments", unit: "pieces", count: experiments.length, tint: "#f4cdbb", items: experiments },
    { href: "/tools", label: "Tools", unit: "pieces", count: tools.length, tint: "#cfe0f5", items: tools },
    { href: "/components", label: "Components", unit: "items", count: docEntries().length, tint: "#d3e8df" },
    { href: "/skills", label: "Skills", unit: "files", count: skills.length, tint: "#e6ebb4" },
    { href: "/software", label: "Software", unit: "apps", count: softwareCount(), tint: "#ddd3f0" },
  ];
  return <SiteNav sections={sections} />;
}
