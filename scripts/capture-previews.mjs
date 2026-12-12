// Captures card art for the home gallery: a still of each piece's stage.
//   node scripts/capture-previews.mjs [baseUrl=http://localhost:3000] [slug ...]
// Output: public/previews/<slug>.jpg (1200 px wide). Software WebGL is forced so it runs anywhere.
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const base = process.argv[2]?.startsWith("http") ? process.argv[2] : "http://localhost:3000";
const only = process.argv.slice(process.argv[2]?.startsWith("http") ? 3 : 2);
const SLUGS = [
  "exploded-view", "ascii-maker", "thought-matrix", "data-sculpt", "liquid-glass", "ink",
  "particle-portrait", "audio-terrain", "kinetic-type", "scroll-theater", "depth-photo",
  "motion-bench", "gradient-studio", "type-lab", "palette-forge", "mockup-stage", "surface-lab",
];
const WAIT = { "particle-portrait": 9000, ink: 5000, "exploded-view": 14000, "depth-photo": 10000, "thought-matrix": 12000 };
// Pieces that populate after a slow first frame: wait for this selector before the still.
const READY = { "exploded-view": ".ev-labels > *" };
mkdirSync("public/previews", { recursive: true });
const browser = await chromium.launch({
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist",
    "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"],
});
for (const slug of only.length ? only : SLUGS) {
  const page = await browser.newPage({ viewport: { width: 1500, height: 1000 }, deviceScaleFactor: 1.2 });
  try {
    await page.goto(`${base}/play/${slug}`, { waitUntil: "networkidle" });
    await page.waitForTimeout(WAIT[slug] ?? 3500);
    if (READY[slug]) {
      await page.locator(READY[slug]).first().waitFor({ timeout: 60000 });
      await page.waitForTimeout(2500);
    }
    await page.addStyleTag({ content: "nextjs-portal,[data-nextjs-toast],[data-next-badge-root]{display:none!important}" });
    const stage = page.locator(".lk-stage").first();
    await stage.screenshot({ path: `public/previews/${slug}.jpg`, type: "jpeg", quality: 85 });
    console.log("ok", slug);
  } catch (e) {
    console.log("FAIL", slug, String(e).split("\n")[0]);
  }
  await page.close();
}
await browser.close();
