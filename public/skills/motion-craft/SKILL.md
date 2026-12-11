---
name: motion-craft
description: Design and implement interface motion that feels expensive: springs, durations, easing, staggering, interruption and reduced motion. Use when adding or reviewing animation, transitions, micro-interactions, or when motion feels floaty, abrupt or generic.
---

# Motion craft

Motion explains change. If an animation does not clarify where something came from, where it went or that something happened, remove it.

## Choose the curve by intent

| Intent | Use | Typical duration |
|---|---|---|
| Something arrives (enter) | Ease-out or a spring with slight overshoot | 250–450 ms |
| Something leaves (exit) | Ease-in, shorter than the enter | 150–250 ms |
| Something moves between places | Ease-in-out or a critically damped spring | 300–500 ms |
| Direct manipulation (drag release) | A spring seeded with the gesture's velocity | until settled |
| Small state change (toggle, press) | Ease-out | 120–200 ms |

Good defaults: `cubic-bezier(0.22, 1, 0.36, 1)` for enters, `cubic-bezier(0.4, 0, 1, 1)` for exits. For springs, start at stiffness 170, damping 26, mass 1 (settles in about 500 ms, no overshoot); lower damping for playfulness, never below 12 in product UI.

## Rules that separate polished from default

1. **Animate transform and opacity.** Anything else risks layout and paint cost. Use `will-change` only during the animation.
2. **Never block input.** Animations must be interruptible; a new input redirects from the current value and velocity. Springs do this naturally; CSS transitions do it if you change the target, not restart.
3. **Stagger by 30–60 ms**, cap the total at about 400 ms, and stagger in reading order.
4. **Keep a hierarchy.** One thing leads, the rest follow. If everything moves at once, nothing is seen.
5. **Match distance to duration.** Longer travel gets a longer duration, not a faster curve.
6. **Respect the OS setting.** Under `prefers-reduced-motion: reduce`, replace travel with a short fade (or nothing) and stop autoplay loops. The interface must still make sense.
7. **Use `linear()` easing in CSS for springs.** Sample the spring into 30–60 stops so the browser runs it off the main thread.

## Process

1. Name the intent of the motion in one sentence. If you cannot, drop it.
2. Pick the row above. Implement with the simplest tool: CSS transition, then WAAPI, then a spring library.
3. Test at 4x CPU slowdown and at 0.25x speed. Look for: jumps on interruption, overshoot past other elements, flashes at start/end.
4. Add the reduced-motion branch before calling it done.

## Report

List each animation with its intent, curve and duration, plus how you handled interruption and reduced motion.
