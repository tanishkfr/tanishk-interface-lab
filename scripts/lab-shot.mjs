// Headless capture + smoke check for a Lab page.
//   node scripts/lab-shot.mjs <url> <out.png> [width=1440] [height=900] [waitMs=1500] [fullPage=0]
// Prints console errors, and for every <canvas> whether it has visible content.
// Software WebGL (SwiftShader) is forced so it works without a GPU.
import { chromium } from "playwright";

const [, , url, out, w = "1440", h = "900", wait = "1500", full = "0"] = process.argv;
if (!url || !out) {
  console.error("usage: node scripts/lab-shot.mjs <url> <out.png> [w] [h] [waitMs] [full]");
  process.exit(2);
}
const browser = await chromium.launch({
  args: [
    "--use-gl=angle",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
    "--ignore-gpu-blocklist",
    "--autoplay-policy=no-user-gesture-required",
    "--use-fake-ui-for-media-stream",
    "--use-fake-device-for-media-stream",
  ],
});
const page = await browser.newPage({ viewport: { width: +w, height: +h } });
const errors = [];
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
page.on("pageerror", (e) => errors.push(String(e)));
await page.goto(url, { waitUntil: "networkidle" });
await page.waitForTimeout(+wait);
await page.screenshot({ path: out, fullPage: full === "1" });
const canvases = await page.evaluate(() =>
  [...document.querySelectorAll("canvas")].map((c) => {
    const r = c.getBoundingClientRect();
    let painted = "unknown";
    try {
      const t = document.createElement("canvas");
      t.width = 32;
      t.height = 32;
      const g = t.getContext("2d");
      g.drawImage(c, 0, 0, 32, 32);
      const d = g.getImageData(0, 0, 32, 32).data;
      let n = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 0 && (d[i] | d[i + 1] | d[i + 2]) > 8) n++;
      painted = n > 20 ? "yes" : "BLANK";
    } catch {}
    return `${Math.round(r.width)}x${Math.round(r.height)} painted=${painted}`;
  }),
);
console.log("canvases:", canvases);
console.log("console errors:", errors.length ? errors.slice(0, 6) : "none");
await browser.close();
process.exit(errors.length ? 1 : 0);
