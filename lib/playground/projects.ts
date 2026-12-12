/**
 * The Lab's catalog of experiments and tools (Lab v2).
 *
 * Every entry is served at /play/<slug> through `components/playground/project-host.tsx`,
 * which maps a slug to its implementation in `components/lab-tools/<slug>/`.
 * "Software" entries are legacy routes still linked from the Software section;
 * they never appear in the Experiments or Tools listings.
 */
export type ProjectCategory = "Experiment" | "Tool" | "Software";

export type Project = {
  slug: string;
  name: string;
  category: ProjectCategory;
  /** A short phrase that sits on the card above the art. */
  medium: string;
  description: string;
  /** Dominant colour of the piece; used for its card and page ground. */
  color: string;
  /** Text colour that reads on `color`. */
  ink?: string;
  status: "Prototype" | "Released" | "Coming soon";
  version: string;
  /** What you can take away from it. Tools always export something real. */
  exports?: string[];
};

export const projects: Project[] = [
  // ───────────── Experiments ─────────────
  {
    slug: "exploded-view",
    name: "Exploded View",
    category: "Experiment",
    medium: "Products, pulled apart",
    description:
      "Take a product apart on scroll. Drop in a 3D model or pick one of ours, and watch every part float into place.",
    color: "#1c1d22",
    ink: "#f2f2ef",
    status: "Released",
    version: "1.0",
    exports: ["Video", "Embed snippet", "PNG"],
  },
  {
    slug: "ascii-maker",
    name: "ASCII Maker",
    category: "Experiment",
    medium: "Everything is a character",
    description:
      "Turn any image, video or webcam into ASCII, dot-matrix, halftone or dither. Tune it live, then take it home.",
    color: "#e5e94b",
    status: "Released",
    version: "1.0",
    exports: ["PNG", "SVG", "GIF", "Text"],
  },
  {
    slug: "thought-matrix",
    name: "Thought Matrix",
    category: "Experiment",
    medium: "Thinking, made visible",
    description:
      "A dot-matrix wave that listens while an AI thinks, then folds into the steps it took.",
    color: "#ece3d2",
    status: "Released",
    version: "1.0",
    exports: ["React component", "CSS"],
  },
  {
    slug: "data-sculpt",
    name: "Data Sculpt",
    category: "Experiment",
    medium: "Numbers you can hold",
    description:
      "Paste a table and it rises into a 3D sculpture. Pick a form, light it, and take the model.",
    color: "#d9cebc",
    status: "Released",
    version: "1.0",
    exports: ["GLB", "PNG"],
  },
  {
    slug: "liquid-glass",
    name: "Liquid Glass",
    category: "Experiment",
    medium: "A lens you can drag",
    description:
      "A refracting pane of glass over live content. Bend, blur and split the light, then copy the shader.",
    color: "#b9d4f2",
    status: "Released",
    version: "1.0",
    exports: ["GLSL shader", "CSS fallback"],
  },
  {
    slug: "ink",
    name: "Ink",
    category: "Experiment",
    medium: "Fluid, answering back",
    description:
      "A real fluid simulation that follows your cursor. Change viscosity and colour, and keep the frame.",
    color: "#14131c",
    ink: "#f2f2ef",
    status: "Released",
    version: "1.0",
    exports: ["PNG", "Video"],
  },
  {
    slug: "particle-portrait",
    name: "Particle Portrait",
    category: "Experiment",
    medium: "A picture that falls apart on purpose",
    description:
      "Drop a photo and it becomes thousands of particles you can scatter, pull back and morph into another image.",
    color: "#f2d6cc",
    status: "Released",
    version: "1.0",
    exports: ["PNG", "Video"],
  },
  {
    slug: "audio-terrain",
    name: "Audio Terrain",
    category: "Experiment",
    medium: "Sound, with a horizon",
    description:
      "Play music or open the mic and fly over a landscape that is built out of what you hear.",
    color: "#2b1d4a",
    ink: "#f2f2ef",
    status: "Released",
    version: "1.0",
    exports: ["PNG", "Video"],
  },
  {
    slug: "kinetic-type",
    name: "Kinetic Type",
    category: "Experiment",
    medium: "Letters with a physics problem",
    description:
      "Type something and give it gravity, wind or a spring. Record the motion as a clip.",
    color: "#ff795b",
    status: "Released",
    version: "1.0",
    exports: ["Video", "GIF"],
  },
  {
    slug: "scroll-theater",
    name: "Scroll Theater",
    category: "Experiment",
    medium: "Directing with a scrollbar",
    description:
      "Stage a site that tells its story as you scroll. Arrange scenes, set the camera, and copy the working code.",
    color: "#e8e4f7",
    status: "Released",
    version: "1.0",
    exports: ["React code", "HTML"],
  },
  {
    slug: "depth-photo",
    name: "Depth Photo",
    category: "Experiment",
    medium: "A flat picture with somewhere to go",
    description:
      "Paint depth onto a photo and look around inside it. Parallax, fog and focus, in real time.",
    color: "#c9dfc4",
    status: "Released",
    version: "1.0",
    exports: ["Video", "PNG"],
  },

  // ───────────── Tools ─────────────
  {
    slug: "motion-bench",
    name: "Motion Bench",
    category: "Tool",
    medium: "Tune the feel, ship the code",
    description:
      "Design springs and easings against real interface moves, compare them side by side, and export working code.",
    color: "#e8e6f6",
    ink: "#f2f2ef",
    status: "Released",
    version: "1.0",
    exports: ["CSS linear()", "Motion", "GSAP"],
  },
  {
    slug: "gradient-studio",
    name: "Gradient Studio",
    category: "Tool",
    medium: "Backgrounds with depth",
    description:
      "Mesh gradients with grain and drift. Pick the mood, animate it, and export CSS, a canvas or a shader.",
    color: "#f4b9a6",
    status: "Released",
    version: "1.0",
    exports: ["CSS", "Canvas", "GLSL", "PNG"],
  },
  {
    slug: "type-lab",
    name: "Type Lab",
    category: "Tool",
    medium: "Typography that scales",
    description:
      "Play with variable fonts, build a fluid type scale, and export tokens that fit your project.",
    color: "#f7f3e6",
    status: "Released",
    version: "1.0",
    exports: ["CSS", "Tailwind", "Tokens"],
  },
  {
    slug: "palette-forge",
    name: "Palette Forge",
    category: "Tool",
    medium: "Colour you can ship",
    description:
      "Pull a palette out of an image or a single colour, build perceptual OKLCH ramps, and check every contrast pair.",
    color: "#d8e6ff",
    status: "Released",
    version: "1.0",
    exports: ["CSS variables", "Tailwind", "JSON"],
  },
  {
    slug: "mockup-stage",
    name: "Mockup Stage",
    category: "Tool",
    medium: "Screenshots, presented properly",
    description:
      "Drop a screenshot or a screen recording into a device or a 3D scene, light it, and export a still or a video.",
    color: "#e1dccf",
    status: "Released",
    version: "1.0",
    exports: ["PNG", "MP4/WebM"],
  },
  {
    slug: "surface-lab",
    name: "Surface Lab",
    category: "Tool",
    medium: "Shadows, corners, glass",
    description:
      "Layered shadows, true squircles, glass and noise, tuned visually and exported as clean CSS.",
    color: "#dfe5dc",
    status: "Released",
    version: "1.0",
    exports: ["CSS", "SVG"],
  },

  // ───────────── Software (legacy routes) ─────────────
  {
    slug: "vector-kitchen",
    name: "Vector Kitchen",
    category: "Software",
    medium: "Recipes for unexpected graphics",
    description:
      "A few ingredients. Infinite variations. Cook up a visual system and export the real vectors.",
    color: "#252737",
    status: "Prototype",
    version: "0.1",
  },
  {
    slug: "grid-crimes",
    name: "Grid Crimes",
    category: "Software",
    medium: "Rules, temporarily",
    description:
      "Push a working editorial grid out of line. Change its rules and take the real composition home.",
    color: "#f4eee1",
    status: "Prototype",
    version: "0.1",
  },
];

export const projectBySlug = (slug: string) =>
  projects.find((p) => p.slug === slug);

export const experiments = projects.filter((p) => p.category === "Experiment");
export const tools = projects.filter((p) => p.category === "Tool");
