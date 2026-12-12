// Verifies Type Lab's exported CSS in a real browser.
//   node components/lab-tools/type-lab/verify-export.mjs http://localhost:3222/play/type-lab
// Reads the CSS tab, injects it into a blank page, and checks every step at both
// viewports. Also checks the live article's vertical rhythm and console errors.
import { chromium } from "playwright";

const [, , url = "http://localhost:3222/play/type-lab"] = process.argv;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on("console", (message) => {
  if (message.type() === "error") errors.push(message.text());
});
page.on("pageerror", (error) => errors.push(String(error)));

const fail = (message) => {
  console.error(`FAIL ${message}`);
  process.exitCode = 1;
};

await page.goto(url, { waitUntil: "networkidle" });
await page.waitForSelector('.tl-stage[data-ready="true"]', { timeout: 20000 });
await page.waitForTimeout(1600);

const live = await page.evaluate(() => {
  const display = document.querySelector(".tl-display");
  const body = document.querySelector(".tl-bodycopy");
  const standfirst = document.querySelector(".tl-standfirst");
  const caption = document.querySelector(".tl-captioncopy");
  if (!display || !body || !standfirst || !caption) return null;
  const bodyStyle = getComputedStyle(body);
  return {
    text: display.value,
    bodyFont: Number.parseFloat(bodyStyle.fontSize),
    bodyLine: Number.parseFloat(bodyStyle.lineHeight),
    bodyMargin: Number.parseFloat(bodyStyle.marginTop),
    standfirstMargin: Number.parseFloat(
      getComputedStyle(standfirst).marginTop,
    ),
    captionMargin: Number.parseFloat(getComputedStyle(caption).marginTop),
    fontFamily: getComputedStyle(display).fontFamily,
    variation: getComputedStyle(display).fontVariationSettings,
  };
});

if (!live) {
  fail("the live specimen or article preview is missing");
} else {
  if (!live.text || !live.text.trim()) fail("the specimen text is empty");
  if (!/Bricolage|Apfel|Instrument|Plex|Lab/i.test(live.fontFamily)) {
    fail(`unexpected specimen family: ${live.fontFamily}`);
  }
  if (!/wght/i.test(live.variation)) {
    fail(`the variable weight axis is not applied: ${live.variation}`);
  }
  const rhythm = live.bodyFont * 1.55;
  if (Math.abs(live.bodyLine - rhythm) > 0.6) {
    fail(`body line-height ${live.bodyLine} is not the rhythm ${rhythm}`);
  }
  if (Math.abs(live.bodyMargin - rhythm) > 0.6) {
    fail(`body margin ${live.bodyMargin} is not one rhythm ${rhythm}`);
  }
  if (Math.abs(live.standfirstMargin - rhythm / 2) > 0.6) {
    fail(
      `standfirst margin ${live.standfirstMargin} is not half a rhythm ${rhythm / 2}`,
    );
  }
  if (Math.abs(live.captionMargin - rhythm / 2) > 0.6) {
    fail(
      `caption margin ${live.captionMargin} is not half a rhythm ${rhythm / 2}`,
    );
  }
}

const css = await page.evaluate(() => {
  const blocks = [...document.querySelectorAll(".lk-code pre code")];
  return blocks.map((block) => block.textContent ?? "").find((text) => text.includes("--step-0"));
});

await page.setViewportSize({ width: 360, height: 900 });
await page.waitForTimeout(300);
const liveSmall = await page.evaluate(() => {
  const body = document.querySelector(".tl-bodycopy");
  const heading = document.querySelector(".tl-article h2");
  if (!body || !heading) return null;
  const bodyStyle = getComputedStyle(body);
  return {
    bodyFont: Number.parseFloat(bodyStyle.fontSize),
    bodyLine: Number.parseFloat(bodyStyle.lineHeight),
    bodyMargin: Number.parseFloat(bodyStyle.marginTop),
    heading: Number.parseFloat(getComputedStyle(heading).fontSize),
  };
});
if (!liveSmall) {
  fail("the article preview disappeared at 360px");
} else {
  if (Math.abs(liveSmall.bodyFont - 16) > 0.01) {
    fail(`body at 360px is ${liveSmall.bodyFont}px, expected 16px`);
  }
  if (Math.abs(liveSmall.bodyLine - 24.8) > 0.05) {
    fail(`body line-height at 360px is ${liveSmall.bodyLine}px, expected 24.8px`);
  }
  if (Math.abs(liveSmall.bodyMargin - 24.8) > 0.05) {
    fail(`body margin at 360px is ${liveSmall.bodyMargin}px, expected 24.8px`);
  }
}

if (!css) {
  fail("could not read the CSS export tab");
  await browser.close();
  process.exit(process.exitCode ?? 0);
}

const steps = [];
const pattern = /--step-(-?\d+): clamp\(\s*([-\d.]+)rem,\s*([-\d.]+)rem(?:\s*([+-])\s*([-\d.]+)vw)?,\s*([-\d.]+)rem\s*\);/g;
let match;
while ((match = pattern.exec(css))) {
  const step = Number(match[1]);
  const min = Number(match[2]);
  const intercept = Number(match[3]);
  const sign = match[4] === "-" ? -1 : 1;
  const slope = match[5] === undefined ? 0 : Number(match[5]);
  const max = Number(match[6]);
  steps.push({ step, min, intercept, sign, slope, max });
}

if (steps.length !== 9) fail(`expected 9 scale steps in the export, found ${steps.length}`);

const blank = await browser.newPage();
const probes = steps
  .map(
    (step) =>
      `<i data-step="${step.step}" style="display:block;font-size:var(--step-${step.step})">Aa</i>`,
  )
  .join("");
await blank.setContent(
  `<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head><body>${probes}<div class="type-display" data-role="display">Aa</div><div class="type-heading" data-role="heading">Aa</div><div class="type-body" data-role="body">Aa</div><div class="type-caption" data-role="caption">Aa</div></body></html>`,
  { waitUntil: "load" },
);

const parsedRules = await blank.evaluate((text) => {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(text);
  return [...sheet.cssRules].map((rule) => rule.cssText.slice(0, 80));
}, css);

if (parsedRules.length < 5) {
  fail(`the exported stylesheet parsed only ${parsedRules.length} rules`);
}

async function measure(width) {
  await blank.setViewportSize({ width, height: 900 });
  await blank.waitForTimeout(80);
  return blank.evaluate(() => ({
    steps: [...document.querySelectorAll("i[data-step]")].map((element) => ({
      step: Number(element.dataset.step),
      px: Number.parseFloat(getComputedStyle(element).fontSize),
    })),
    roles: [...document.querySelectorAll("[data-role]")].map((element) => ({
      role: element.dataset.role,
      px: Number.parseFloat(getComputedStyle(element).fontSize),
      line: Number.parseFloat(getComputedStyle(element).lineHeight),
      variation: getComputedStyle(element).fontVariationSettings,
    })),
  }));
}

const measuredMin = await measure(360);
const measuredMax = await measure(1440);
const atMin = measuredMin.steps;
const atMax = measuredMax.steps;
const roleStep = { display: 6, heading: 3, body: 0, caption: -1 };

for (const step of steps) {
  const small = atMin.find((entry) => entry.step === step.step);
  const large = atMax.find((entry) => entry.step === step.step);
  const minPx = step.min * 16;
  const maxPx = step.max * 16;
  if (!small || Math.abs(small.px - minPx) > 0.02) {
    fail(
      `step ${step.step} at 360px: computed ${small?.px}px, expected ${minPx}px`,
    );
  }
  if (!large || Math.abs(large.px - maxPx) > 0.02) {
    fail(
      `step ${step.step} at 1440px: computed ${large?.px}px, expected ${maxPx}px`,
    );
  }
}

for (const role of Object.keys(roleStep)) {
  const step = steps.find((entry) => entry.step === roleStep[role]);
  const small = measuredMin.roles.find((entry) => entry.role === role);
  const large = measuredMax.roles.find((entry) => entry.role === role);
  if (!step || !small || !large) {
    fail(`missing ${role} role in the exported CSS`);
    continue;
  }
  if (Math.abs(small.px - step.min * 16) > 0.02) {
    fail(
      `${role} at 360px: computed ${small.px}px, expected ${step.min * 16}px`,
    );
  }
  if (Math.abs(large.px - step.max * 16) > 0.02) {
    fail(
      `${role} at 1440px: computed ${large.px}px, expected ${step.max * 16}px`,
    );
  }
  if (role === "display" && !/wght/i.test(large.variation)) {
    fail(`display role has no variable weight: ${large.variation}`);
  }
}

if (errors.length) {
  fail(`console errors: ${errors.slice(0, 4).join(" | ")}`);
}

console.log(
  JSON.stringify(
    {
      live: live
        ? {
            text: live.text,
            fontFamily: live.fontFamily,
            variation: live.variation,
            bodyFont: live.bodyFont,
            bodyLine: live.bodyLine,
            bodyMargin: live.bodyMargin,
          }
        : null,
      steps: steps.map((step) => ({
        step: step.step,
        at360: atMin.find((entry) => entry.step === step.step)?.px,
        expected360: Number((step.min * 16).toFixed(3)),
        at1440: atMax.find((entry) => entry.step === step.step)?.px,
        expected1440: Number((step.max * 16).toFixed(3)),
      })),
      roles: measuredMax.roles.map((role) => ({
        role: role.role,
        at1440: role.px,
        lineHeight: role.line,
      })),
      liveAt360: liveSmall,
      parsedRules: parsedRules.length,
      consoleErrors: errors,
      pass: !process.exitCode,
    },
    null,
    2,
  ),
);

await browser.close();
process.exit(process.exitCode ?? 0);
