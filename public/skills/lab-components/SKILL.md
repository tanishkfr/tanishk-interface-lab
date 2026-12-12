---
name: lab-components
description: Install and adapt components from the LAB/ library into a React project. Use when the user asks for an interaction pattern the Lab ships (undo window, hold to confirm, spring disclosure, scrub number, command menu, shared-moment gallery and so on), or wants to add a Lab component to their app.
---

# Using LAB/ components

LAB/ publishes small, source-included React components through a shadcn-compatible registry. Each one carries its own scoped tokens with fallbacks, so it installs into a project that has never seen the Lab's stylesheet.

## Workflow

1. **Find the component.** Read the registry index at `https://lab.tanishk.me/r/registry.json`. Match by the interaction the user describes, not by name. If two fit, prefer the one whose description names the user's exact moment (confirming, undoing, revealing).
2. **Check the project.** It needs React 18+ and a `components.json` (shadcn). If it has none, run `npx shadcn@latest init` first and accept defaults; do not invent a component folder layout.
3. **Install.** `npx shadcn@latest add https://lab.tanishk.me/r/<slug>.json`. This writes the component and its stylesheet. Read what it wrote before editing anything.
4. **Wire it in.** Import the component where the interaction happens. Pass real data and real handlers; never leave the demo content.
5. **Restyle through tokens, not by editing internals.** Every component exposes CSS custom properties prefixed with its slug. Override those on a wrapper. Edit the source only when behaviour must change.
6. **Verify.** Run the app, exercise the interaction with the keyboard and with a pointer, and confirm `prefers-reduced-motion` produces a calm state, not a broken one.

## Rules

- Never copy a component out of the page preview by hand. Always install from the registry so the stylesheet and dependencies come with it.
- Do not add the Lab's global tokens to the host project. The components do not need them.
- Keep the component's accessibility contract: roles, labels and focus handling are part of it. If you change markup, keep them.
- If the user wants a variation, change props or tokens first, then composition, then source. In that order.

## Report

State which component you installed, where, which tokens you overrode, and what you verified. Say plainly if you did not test reduced motion or keyboard use.
