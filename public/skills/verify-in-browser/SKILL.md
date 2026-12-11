---
name: verify-in-browser
description: Check UI work by actually running it in a browser and looking at screenshots, console errors and interaction states, instead of trusting the code. Use after any visual or interactive change, before claiming a UI task is done.
---

# Verify in the browser

Code that compiles is not UI that works. Do this loop before you say "done".

1. **Run it.** Start the dev server and note the URL and port.
2. **Capture three widths:** 390, 768 and 1440 px. Full page where the page scrolls.
3. **Look.** Open every screenshot. Write down what is wrong: overlap, clipping, cramped spacing, text too small, broken alignment, missing states.
4. **Read the console.** Any error or warning is a defect until explained.
5. **Use it.** Click and type through the main path with the keyboard and the pointer. Open and close every overlay. Hover, focus, active and disabled states count.
6. **Stress it.** Long text, empty data, a slow response, a very narrow window, 200% zoom.
7. **Fix and repeat** until a fresh set of screenshots shows nothing you would send back.

## Rules

- Never describe a screenshot you did not open.
- Say "not verified" for anything you did not exercise (for example touch, screen readers, Safari).
- Save screenshots with names that say what they show (`checkout-390-error.png`).

## Report

List the widths and states you checked, what you fixed after looking, and what remains unverified.
