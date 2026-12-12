/* Stills of each component's /preview/<slug> page, for the navbar hover.
   Usage: node scripts/capture-component-previews.mjs [baseUrl] [slug…] */
import { chromium } from "playwright";
import { mkdirSync, readFileSync } from "node:fs";
const base = process.argv[2]?.startsWith("http") ? process.argv[2] : "http://localhost:3100";
const only = process.argv.slice(2).filter((a) => !a.startsWith("http"));
const out = "public/previews/components";
mkdirSync(out, { recursive: true });
const html = await (await fetch(base + "/components")).text();
const slugs = [...new Set([...html.matchAll(/\/experiments\/([a-z0-9-]+)/g)].map((m) => m[1]))];
const list = only.length ? only : slugs;
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 960, height: 600 }, deviceScaleFactor: 1 });
for (const slug of list) {
  try {
    await p.goto(`${base}/preview/${slug}`, { waitUntil: "networkidle" });
    await p.addStyleTag({ content: "nextjs-portal,[data-nextjs-toast],[data-next-badge-root]{display:none!important}" });
    await p.waitForTimeout(1400);
    await p.screenshot({ path: `${out}/${slug}.jpg`, type: "jpeg", quality: 72 });
    console.log("ok", slug);
  } catch (e) { console.log("fail", slug, String(e).slice(0, 80)); }
}
await b.close();
