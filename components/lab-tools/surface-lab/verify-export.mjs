/**
 * Export reproduction check.
 *
 * Opens the live tool, copies the CSS the CSS tab actually shows, renders it in
 * a bare page over the same backdrop, and compares the surface crop pixel for
 * pixel. Content is hidden on both sides on purpose: the export is the skin,
 * not the demo card's typography.
 *
 *   node components/lab-tools/surface-lab/verify-export.mjs [baseUrl]
 */
import { chromium } from "playwright";

const base = process.argv[2] ?? "http://localhost:3214";
const url = `${base}/play/surface-lab`;
const PAD = 44;

const browser = await chromium.launch({
  args: [
    "--use-gl=angle",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
    "--ignore-gpu-blocklist",
  ],
});

const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const consoleErrors = [];
page.on("console", (m) => m.type() === "error" && consoleErrors.push(m.text()));
page.on("pageerror", (e) => consoleErrors.push(String(e)));

await page.goto(url, { waitUntil: "networkidle" });
await page.waitForTimeout(1200);

const cssTab = page.getByRole("tab", { name: "CSS", exact: true });
await cssTab.click();

const renderPage = await browser.newPage({ viewport: { width: 1440, height: 900 } });

async function readCss() {
  const text = await page.locator(".lk-code pre code").innerText();
  if (!text.includes(".surface {")) {
    throw new Error("CSS tab did not contain a .surface rule");
  }
  return text;
}

async function snapshot() {
  const info = await page.evaluate(() => {
    const surface = document.querySelector("[data-sl-surface]");
    const backdrop = document.querySelector("[data-sl-backdrop]");
    if (!surface || !backdrop) throw new Error("surface or backdrop missing");
    const sr = surface.getBoundingClientRect();
    const br = backdrop.getBoundingClientRect();
    const cs = getComputedStyle(backdrop);
    return {
      surface: { x: sr.x, y: sr.y, width: sr.width, height: sr.height },
      backdrop: { x: br.x, y: br.y, width: br.width, height: br.height },
      background: {
        image: cs.backgroundImage,
        color: cs.backgroundColor,
        size: cs.backgroundSize,
        position: cs.backgroundPosition,
        repeat: cs.backgroundRepeat,
        radius: cs.borderRadius,
      },
      transform: getComputedStyle(surface).transform,
    };
  });
  if (info.transform !== "none") {
    throw new Error(`stage surface is scaled (${info.transform}); compare at 1:1`);
  }
  const x = info.surface.x - PAD;
  const y = info.surface.y - PAD;
  const width = info.surface.width + PAD * 2;
  const height = info.surface.height + PAD * 2;
  if (x < 0 || y < 0 || x + width > 1440 || y + height > 900) {
    throw new Error(
      `surface crop leaves the viewport (${Math.round(x)},${Math.round(y)} ${Math.round(width)}x${Math.round(height)})`,
    );
  }
  return { info, clip: { x, y, width, height } };
}

async function renderExport(info, css) {
  const b = info.backdrop;
  const s = info.surface;
  const bg = info.background;
  await renderPage.setContent(
    `<!doctype html><html><head><meta charset="utf-8"><style>
html,body{margin:0;height:100%;background:#f8f7f1}
.bg{position:fixed;left:${b.x}px;top:${b.y}px;width:${b.width}px;height:${b.height}px;border-radius:${bg.radius};
background-image:${bg.image};background-color:${bg.color};background-size:${bg.size};
background-position:${bg.position};background-repeat:${bg.repeat}}
</style><style>${css}</style></head><body>
<div class="bg"></div>
<div class="surface" style="position:fixed;left:${s.x}px;top:${s.y}px;right:auto;bottom:auto"></div>
</body></html>`,
    { waitUntil: "load" },
  );
  await renderPage.waitForTimeout(250);
}

async function compare(bufA, bufB) {
  const stats = await renderPage.evaluate(
    async ({ a, b }) => {
      const load = async (base64) => {
        const img = new Image();
        img.src = `data:image/png;base64,${base64}`;
        await img.decode();
        const canvas = document.createElement("canvas");
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0);
        return { data: ctx.getImageData(0, 0, img.width, img.height).data, width: img.width, height: img.height };
      };
      const A = await load(a);
      const B = await load(b);
      if (A.width !== B.width || A.height !== B.height) {
        return { error: `size mismatch ${A.width}x${A.height} vs ${B.width}x${B.height}` };
      }
      let sum = 0;
      let max = 0;
      let over = 0;
      const pixels = A.data.length / 4;
      for (let i = 0; i < A.data.length; i += 4) {
        const d = Math.max(
          Math.abs(A.data[i] - B.data[i]),
          Math.abs(A.data[i + 1] - B.data[i + 1]),
          Math.abs(A.data[i + 2] - B.data[i + 2]),
        );
        sum += d;
        if (d > max) max = d;
        if (d > 24) over += 1;
      }
      return { mae: sum / pixels, overPct: (over / pixels) * 100, max, width: A.width, height: A.height };
    },
    { a: bufA.toString("base64"), b: bufB.toString("base64") },
  );
  return stats;
}

async function checkCase(label, kindButton) {
  if (kindButton) {
    await page.getByRole("radio", { name: kindButton, exact: true }).click();
    await page.waitForTimeout(650);
  }
  await page.locator('[data-sl-surface]').scrollIntoViewIfNeeded();
  await page.waitForTimeout(150);
  await page.evaluate(() => {
    document.querySelectorAll(".sl-content").forEach((el) => {
      el.style.visibility = "hidden";
    });
    document.querySelectorAll(".sl-resize").forEach((el) => {
      el.style.visibility = "hidden";
    });
  });
  await page.waitForTimeout(150);

  const css = await readCss();
  const { info, clip } = await snapshot();
  await renderExport(info, css);

  const liveShot = await page.screenshot({ clip });
  const exportShot = await renderPage.screenshot({ clip });
  const stats = await compare(liveShot, exportShot);

  if (stats.error) {
    console.log(`${label.padEnd(22)} FAIL ${stats.error}`);
    return false;
  }

  const pass = stats.mae < 4 && stats.overPct < 1.5;
  console.log(
    `${label.padEnd(22)} ${pass ? "ok  " : "FAIL"} mae ${stats.mae.toFixed(2).padStart(6)}  over-24 ${stats.overPct.toFixed(2)}%  max ${String(stats.max).padStart(3)}  ${stats.width}x${stats.height}`,
  );
  if (!pass) {
    await page.screenshot({ path: `.shots/repro-${label.replace(/\W+/g, "-")}-live.png`, clip });
    await renderPage.screenshot({ path: `.shots/repro-${label.replace(/\W+/g, "-")}-export.png`, clip });
  }
  if (label === "Floating card") {
    await page.screenshot({ path: ".shots/repro-floating-live.png", clip });
    await renderPage.screenshot({ path: ".shots/repro-floating-export.png", clip });
  }
  return pass;
}

let ok = true;
const presets = ["Floating", "Soft UI", "Neumorph", "Glass", "Crisp", "Pressed"];
for (const name of presets) {
  await page.getByRole("button", { name, exact: true }).click();
  await page.waitForTimeout(750);
  ok = (await checkCase(`${name} card`)) && ok;
}

await page.getByRole("button", { name: "Floating", exact: true }).click();
await page.waitForTimeout(750);
for (const kind of ["Button", "Input", "Avatar"]) {
  ok = (await checkCase(`${kind} surface`, kind)) && ok;
}

console.log("console errors:", consoleErrors.length ? consoleErrors.slice(0, 4) : "none");
await browser.close();
process.exitCode = ok && consoleErrors.length === 0 ? 0 : 1;
