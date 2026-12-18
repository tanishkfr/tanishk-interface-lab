# Work log

## 2026-12-12 — Lab V2: Experiments, Tools and Skills rebuild

**Plan (approved by the owner).** Replace the old Experiments/Tools with at least 10 experiments and 5+ tools of "blown-away" quality (exploded product view, ASCII maker, Zen-style dot-matrix "Thought for 3s" disclosure), add a separate AI Skills section, leave Software untouched, delete old routes.

**Key decisions.**
- One shared kit (`components/lab-kit`: frame, controls, hooks, export helpers) so every piece has the same chrome and exports.
- Each piece is a self-contained folder `components/lab-tools/<slug>/` with its own `tests/<slug>.test.ts`, loaded lazily by `components/playground/project-host.tsx` at `/play/<slug>`.
- Skills live as plain `public/skills/<slug>/SKILL.md`, indexed by `lib/skills/registry.ts`, with a zip bundle route and a copy-prompt button.
- Building was delegated: DeepSeek V4.1 Flash for well-specified pieces, Sonnet and Gemini 4 Neon for visual ones; every result was screenshotted and judged before integration.
- Old playground pieces, their CSS hooks, tests and the Data Matter code were removed; Software (Vector Kitchen, Grid Crimes, AFTERCLICK, fix-storage) is unchanged.

**Built.** 11 experiments (Exploded View, ASCII Maker, Thought Matrix, Data Sculpt, Liquid Glass, Ink, Particle Portrait, Audio Terrain, Kinetic Type, Scroll Theater, Depth Photo), 6 tools (Motion Bench, Gradient Studio, Type Lab, Palette Forge, Mockup Stage, Surface Lab), 19 skills, a new home gallery with generated previews and a skills band, and the "What's new" ledger entry for the batch.

**Review verdict.** Per-piece: rendered at desktop and mobile, no console errors, tests green. Independent Gemini 4 Neon review: CHANGES REQUIRED, then fixed. Fixed: webcam stream leak in ASCII Maker, skills zip layout vs install text, unreadable pills on gallery cards, `recordCanvas` track cleanup, Segmented arrow-key support, duplicate h1 in Scroll Theater, placeholder origin and clamp() maths in two SKILL.md files, README/DESIGN leftovers, `Skill` kind in AGENTS.md. Not done: pruning dead CSS selectors for removed experiments and the obsolete v1 QA scripts under `scripts/`.

**Next step.** Owner to look at the pieces on a real GPU (Particle Portrait, Ink, Audio Terrain, Depth Photo were only run on software WebGL), then authorize push/deploy.

**Workspace record.** `.aiw/lab-v2` in this project (mission init, contracts: typecheck, lint, test); no separate record under `C:\AI Workspace\missions`.

## 2026-12-12 — Lab V2 polish pass
- Feedback round: pastel-framed previews for every piece, Skills in footer, new skills reader UI, calmer Liquid Glass / Scroll Theater demo sites, hi-fi Thought Matrix, Exploded View, Palette Forge, Depth Photo (real photo), Mockup Stage studio scene, tamer ASCII Maker / Motion Bench / Audio Terrain defaults.
- Kit fix: `.lk-stage` now fills its grid column (aspect-ratio + min-height was widening it under the panel).
- Verified: lint 0 errors, tsc clean, `pnpm test` 468 pass, `pnpm build` ok.
- Not pushed/deployed (needs `AUTHORIZE`). Record: C:\AI Workspace\missions\

## 2026-12-18 — Components page redesign
**Plan (approved by the owner).** Redesign `/components` after the Design Bookmark "Motion" reference, in the Lab's light theme: tall cards in a 3-column grid, each one real live element at natural size on a flat ground, looping by itself. Cut 8 weak components, add 8 genuinely useful ones, keep the total at 32. Header matches the sibling pages; collapsible sidebar, open by default.

**Key decisions.**
- Autoplay lives in `CatalogCard`: it lights a card while on screen (`data-inview` / `data-lit`); previews are CSS keyframe loops that pause off screen and stay still for reduced motion.
- Cut: undo-window, permission-scope, failure-recovery, evidence-source, focus-frame, contextual-dock, morphing-metadata, elastic-sheet. Added: magnetic-dock, keycap-button, status-pill, scramble-text, spotlight-cards, velocity-marquee, fan-stack, radial-menu.
- Registry orders renumbered 1-32; six of the new slugs join the home featured list (kept at 20); the What's new ledger announces "8 new components".
- Owner asked for no parallel subagents (usage limits); the last previews were rebuilt one by one.

**Built.** New `/components` layout, install row on each card (copy command, docs link), collapsible docs sidebar, navbar active-bar fix, 32 autoplaying previews, 8 new component packages (lab source, demo, preview, registry entry).

**Verification.** tsc clean, eslint 0 errors, `pnpm test` 464 pass; the only failure is the ZIP test (`tar: Cannot connect to C:`), a Windows path issue in the test, unrelated to this work. Every card captured on desktop and the top of the page on mobile.

**Review verdict.** No independent reviewer was run (kept usage low at the owner's request).

**Next step.** Owner reviews the page; push needs `AUTHORIZE push`.

**Workspace record.** `.aiw/components-wave` in this project (git-excluded).
