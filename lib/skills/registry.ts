import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * The Lab's agent skills. Each is a real SKILL.md in public/skills/<slug>/ that an
 * agent (Claude Code, Codex, Cursor and friends) can load. Skills are their own
 * section: they are not tied to a particular experiment or tool.
 */
export type Skill = {
  slug: string;
  name: string;
  tagline: string;
  /** When an agent should reach for it. Mirrors the skill's frontmatter intent. */
  useWhen: string[];
  tags: string[];
};

export const skills: Skill[] = [
  {
    slug: "lab-components",
    name: "Lab Components",
    tagline: "Install and adapt LAB/ components into any React project.",
    useWhen: [
      "A user wants an interaction the Lab ships",
      "Adding a component through the shadcn registry",
    ],
    tags: ["React", "Registry"],
  },
  {
    slug: "motion-craft",
    name: "Motion Craft",
    tagline: "Springs, durations, easing and reduced motion that feel expensive.",
    useWhen: ["Adding or reviewing animation", "Motion feels floaty or generic"],
    tags: ["Motion", "CSS"],
  },
  {
    slug: "interface-polish",
    name: "Interface Polish",
    tagline: "A ten-point pass for the details that make a UI feel crafted.",
    useWhen: ["A screen works but feels unfinished", "Before shipping a UI"],
    tags: ["Design", "Review"],
  },
  {
    slug: "ascii-dither-art",
    name: "ASCII & Dither Art",
    tagline: "Turn images and video into text, dot-matrix, halftone and dither.",
    useWhen: ["Building an ASCII renderer", "Dot-matrix or dither styling"],
    tags: ["Canvas", "Imaging"],
  },
  {
    slug: "exploded-view-3d",
    name: "Exploded Views",
    tagline: "Pull a 3D product apart with scroll, labels and real lighting.",
    useWhen: ["Exploded diagrams and teardowns", "Scroll-driven 3D reveals"],
    tags: ["three.js", "3D"],
  },
  {
    slug: "webgl-glass-fluid",
    name: "WebGL Glass & Fluid",
    tagline: "Refracting glass and stable-fluid simulation from first principles.",
    useWhen: ["Lens or backdrop refraction effects", "Cursor-driven fluid or ink"],
    tags: ["WebGL2", "Shaders"],
  },
  {
    slug: "oklch-color-systems",
    name: "OKLCH Colour Systems",
    tagline: "Even, gamut-safe, accessible ramps exported as CSS and tokens.",
    useWhen: ["Generating palettes or dark mode", "Colours look uneven"],
    tags: ["Colour", "Tokens"],
  },
  {
    slug: "fluid-type-scale",
    name: "Fluid Type Scale",
    tagline: "Modular scales with correct clamp() maths and variable axes.",
    useWhen: ["Setting up typography", "Responsive type without breakpoints"],
    tags: ["Typography", "CSS"],
  },
  {
    slug: "scroll-storytelling",
    name: "Scroll Storytelling",
    tagline: "Pinned scenes, parallax and counters that stay smooth and accessible.",
    useWhen: ["Scrollytelling pages", "Scroll-linked product launches"],
    tags: ["Scroll", "React"],
  },
  {
    slug: "verify-in-browser",
    name: "Verify in the Browser",
    tagline: "Run the UI, look at real screenshots, and read the console before saying done.",
    useWhen: ["After any visual or interactive change", "Before claiming a UI task is finished"],
    tags: ["Testing", "UI"],
  },
  {
    slug: "responsive-check",
    name: "Responsive Check",
    tagline: "Make a layout hold from 320 px phones to wide desktops.",
    useWhen: ["Building responsive layouts", "Something breaks at one width"],
    tags: ["CSS", "Layout"],
  },
  {
    slug: "accessible-forms",
    name: "Accessible Forms",
    tagline: "Labels, errors, validation timing and autofill done properly.",
    useWhen: ["Creating or reviewing any form", "Checkout and sign-up flows"],
    tags: ["Accessibility", "Forms"],
  },
  {
    slug: "ui-copy",
    name: "UI Copy",
    tagline: "Buttons, errors and empty states that sound like a person you trust.",
    useWhen: ["Writing words inside a UI", "Copy feels generic or robotic"],
    tags: ["Writing", "UX"],
  },
  {
    slug: "depth-and-shadows",
    name: "Depth & Shadows",
    tagline: "Layered shadows, hairlines and an elevation scale that reads as real.",
    useWhen: ["Cards and modals look flat or harsh", "Making UI feel premium"],
    tags: ["CSS", "Design"],
  },
  {
    slug: "dark-mode",
    name: "Dark Mode",
    tagline: "Tokens, system preference, a toggle and no flash on load.",
    useWhen: ["Adding or fixing dark mode", "Theming a project"],
    tags: ["CSS", "Theming"],
  },
  {
    slug: "frontend-performance",
    name: "Frontend Performance",
    tagline: "Measure, fix the biggest cost, and measure again.",
    useWhen: ["A page feels slow or janky", "Before shipping heavy media or animation"],
    tags: ["Performance", "Web"],
  },
  {
    slug: "design-from-reference",
    name: "Design from a Reference",
    tagline: "Rebuild the feel of a screenshot or video without copying it.",
    useWhen: ["The user says make it like this", "Matching a quality bar"],
    tags: ["Design", "Process"],
  },
  {
    slug: "commit-and-pr",
    name: "Commits & PRs",
    tagline: "Small, clear commits and pull requests people want to review.",
    useWhen: ["Committing or opening a PR", "A change is too big to review"],
    tags: ["Git", "Workflow"],
  },
  {
    slug: "code-review-checklist",
    name: "Code Review",
    tagline: "A severity-ordered review with evidence and a verdict.",
    useWhen: ["Reviewing a diff", "Giving a second opinion"],
    tags: ["Review", "Quality"],
  },
];

export const skillBySlug = (slug: string) => skills.find((s) => s.slug === slug);

export const skillFilePath = (slug: string) =>
  path.join(process.cwd(), "public", "skills", slug, "SKILL.md");

/** Raw SKILL.md text. Server-side only. */
export function readSkill(slug: string): string {
  return readFileSync(skillFilePath(slug), "utf8");
}

/** Splits a SKILL.md into its frontmatter fields and body. */
export function parseSkill(text: string): {
  name: string;
  description: string;
  body: string;
} {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text);
  if (!m) return { name: "", description: "", body: text };
  const field = (key: string) =>
    new RegExp(`^${key}:\\s*(.+)$`, "m").exec(m[1])?.[1].trim() ?? "";
  return { name: field("name"), description: field("description"), body: m[2] };
}

/** The prompt a person pastes into an agent to install and use a skill. */
export function installPrompt(slug: string, origin: string): string {
  return [
    `Install the "${slug}" agent skill from ${origin}/skills/${slug}/SKILL.md.`,
    `Save it as .claude/skills/${slug}/SKILL.md in this project (or the skills folder your tooling uses),`,
    `read it, and follow it for the task I give you next.`,
  ].join(" ");
}
