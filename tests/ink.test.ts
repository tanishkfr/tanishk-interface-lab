import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_PARAMS,
  DYE_RES,
  LIMITS,
  PALETTES,
  PRESETS,
  PRESET_OPTIONS,
  SIM_RES,
  applyPreset,
  bezier,
  clampParams,
  displayConfig,
  dyeColor,
  easeInOut,
  hexToRgb,
  hsvToRgb,
  idlePath,
  inkAbsorption,
  isSoftwareRenderer,
  openingGhosts,
  paletteById,
  paletteSample,
  pickTextureMode,
  rgbToHex,
  simGrid,
  softwareDefaults,
  sweepPath,
} from "../components/lab-tools/ink/presets.ts";

const inRange = (n: number, lo: number, hi: number) => n >= lo && n <= hi;

test("clampParams pins every number to its limit and survives hostile input", () => {
  const wild = clampParams({
    viscosity: 99,
    dyeFade: -4,
    vorticity: Infinity,
    splatRadius: NaN,
    iterations: 9999.7,
    glow: -1,
    simRes: 300 as never,
    dyeRes: 5 as never,
    mode: "nope" as never,
    palette: "nope" as never,
    inkColor: "red",
  });
  assert.equal(wild.viscosity, LIMITS.viscosity.max);
  assert.equal(wild.dyeFade, LIMITS.dyeFade.min);
  assert.equal(wild.vorticity, DEFAULT_PARAMS.vorticity); // non-finite falls back to the base
  assert.equal(wild.splatRadius, DEFAULT_PARAMS.splatRadius);
  assert.equal(wild.iterations, LIMITS.iterations.max);
  assert.equal(wild.glow, LIMITS.glow.min);
  assert.equal(wild.simRes, 256); // 300 snaps to the nearest allowed value
  assert.equal(wild.dyeRes, 256);
  assert.equal(wild.mode, DEFAULT_PARAMS.mode);
  assert.equal(wild.palette, DEFAULT_PARAMS.palette);
  assert.equal(wild.inkColor, DEFAULT_PARAMS.inkColor);
  for (const n of [wild.viscosity, wild.dyeFade, wild.vorticity, wild.splatRadius, wild.iterations, wild.glow]) {
    assert.ok(Number.isFinite(n));
  }
});

test("clampParams is idempotent and keeps valid values", () => {
  const once = clampParams({ viscosity: 1.2, vorticity: 30, iterations: 17, inkColor: "#AABBCC" });
  assert.deepEqual(clampParams(once), once);
  assert.equal(once.viscosity, 1.2);
  assert.equal(once.inkColor, "#aabbcc");
  assert.equal(once.iterations, 17);
});

test("resolution options snap to the offered values", () => {
  assert.equal(clampParams({ simRes: 100 as never }).simRes, 128);
  assert.equal(clampParams({ simRes: 600 as never }).simRes, 512);
  assert.equal(clampParams({ dyeRes: 700 as never }).dyeRes, 512);
  assert.deepEqual([...SIM_RES], [128, 256, 512]);
  assert.deepEqual([...DYE_RES], [256, 512, 1024]);
});

test("every preset is valid, distinct and applies cleanly", () => {
  assert.deepEqual(
    PRESET_OPTIONS.map((o) => o.value),
    ["smoke", "ink", "aurora", "lava"],
  );
  const seen = new Set<string>();
  for (const { value } of PRESET_OPTIONS) {
    const p = applyPreset(DEFAULT_PARAMS, value);
    assert.equal(p.preset, value);
    assert.deepEqual(clampParams(p), p, `${value} survives clamping unchanged`);
    seen.add(JSON.stringify(PRESETS[value]));
  }
  assert.equal(seen.size, 4);
  assert.equal(applyPreset(DEFAULT_PARAMS, "ink").mode, "ink");
});

test("presets leave quality and playback alone", () => {
  const base = clampParams({ simRes: 512, dyeRes: 512, iterations: 31, paused: true, ambient: false });
  const p = applyPreset(base, "lava");
  assert.equal(p.simRes, 512);
  assert.equal(p.dyeRes, 512);
  assert.equal(p.iterations, 31);
  assert.equal(p.paused, true);
  assert.equal(p.ambient, false);
});

test("four curated palettes, each with usable stops", () => {
  assert.equal(PALETTES.length, 4);
  for (const p of PALETTES) {
    assert.ok(p.stops.length >= 4);
    for (const s of p.stops) assert.match(s, /^#[0-9a-f]{6}$/i);
  }
  assert.equal(paletteById("nope" as never).id, PALETTES[0].id);
});

test("paletteSample is cyclic, finite and stays within the unit cube", () => {
  const pal = paletteById("lava");
  const a = paletteSample(pal, 0.3);
  const b = paletteSample(pal, 1.3);
  const c = paletteSample(pal, -0.7);
  for (let i = 0; i < 3; i++) {
    assert.ok(Math.abs(a[i] - b[i]) < 1e-9);
    assert.ok(Math.abs(a[i] - c[i]) < 1e-9);
  }
  for (let t = -3; t < 3; t += 0.137) {
    for (const v of paletteSample(pal, t)) assert.ok(inRange(v, 0, 1));
  }
  // at a stop boundary the sample is exactly the stop
  assert.deepEqual(paletteSample(pal, 0).map((v) => +v.toFixed(6)), hexToRgb(pal.stops[0]).map((v) => +v.toFixed(6)));
});

test("hex and rgb conversion round-trip, and bad hex falls back", () => {
  assert.equal(rgbToHex(hexToRgb("#e5e94b")), "#e5e94b");
  assert.deepEqual(hexToRgb("#fff"), [1, 1, 1]);
  assert.deepEqual(hexToRgb("zzz", [0.1, 0.2, 0.3]), [0.1, 0.2, 0.3]);
  assert.equal(rgbToHex([2, -1, 0.5]), "#ff0080");
});

test("hsv: primaries, grey, and hue wraps", () => {
  assert.deepEqual(hsvToRgb(0, 1, 1), [1, 0, 0]);
  assert.deepEqual(hsvToRgb(1 / 3, 1, 1).map((v) => +v.toFixed(6)), [0, 1, 0]);
  assert.deepEqual(hsvToRgb(0.5, 0, 0.4), [0.4, 0.4, 0.4]);
  assert.deepEqual(hsvToRgb(1.25, 0.7, 0.9), hsvToRgb(0.25, 0.7, 0.9));
  assert.deepEqual(hsvToRgb(-0.75, 0.7, 0.9), hsvToRgb(0.25, 0.7, 0.9));
});

test("ink absorption: dark ink absorbs more than light, and never blows up", () => {
  const dark = inkAbsorption("#1b1a2e");
  const light = inkAbsorption("#e0e0e0");
  assert.ok(dark[0] > light[0] && dark[1] > light[1] && dark[2] > light[2]);
  const black = inkAbsorption("#000000"); // clamped, finite
  for (const v of black) assert.ok(Number.isFinite(v) && v <= -Math.log(0.03) + 1e-9);
  assert.deepEqual(inkAbsorption("#ffffff").map((v) => Math.abs(v)), [0, 0, 0]);
  // transmittance for the ink colour equals the colour itself at unit density
  const c = hexToRgb("#5834d7");
  const a = inkAbsorption("#5834d7");
  for (let i = 0; i < 3; i++) assert.ok(Math.abs(Math.exp(-a[i]) - c[i]) < 1e-9);
});

test("dyeColor follows the colour mode", () => {
  const base = clampParams({});
  const rainbow = dyeColor({ ...base, mode: "rainbow" }, 0);
  assert.deepEqual(rainbow.map((v) => +v.toFixed(6)), [1, 0.15, 0.15]);
  const ink = dyeColor({ ...base, mode: "ink", inkColor: "#102030" }, 0.4);
  assert.deepEqual(ink, dyeColor({ ...base, mode: "ink", inkColor: "#102030" }, 9.9)); // phase-free
  const pal = dyeColor({ ...base, mode: "palette", palette: "aurora" }, 0.1);
  for (const v of pal) assert.ok(inRange(v, 0, 1));
});

test("displayConfig: ink mode is paper with no bloom", () => {
  assert.deepEqual(displayConfig({ mode: "ink", glow: 0.9 }), { mono: true, glow: 0 });
  assert.deepEqual(displayConfig({ mode: "palette", glow: 0.4 }), { mono: false, glow: 0.4 });
});

test("software renderers are detected, real GPUs are not", () => {
  for (const name of [
    "ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)",
    "llvmpipe (LLVM 15.0.7, 256 bits)",
    "Microsoft Basic Render Driver",
    "Mesa Software Rasterizer",
  ]) {
    assert.equal(isSoftwareRenderer(name), true, name);
  }
  for (const name of [
    "ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 Direct3D11 vs_5_0 ps_5_0, D3D11)",
    "Apple M2",
    "Mali-G78",
    "",
    null,
    undefined,
  ]) {
    assert.equal(isSoftwareRenderer(name), false, String(name));
  }
});

test("software defaults lower the cost and stay valid", () => {
  const p = softwareDefaults(DEFAULT_PARAMS);
  assert.equal(p.simRes, 128);
  assert.equal(p.dyeRes, 256);
  assert.ok(p.iterations <= 14);
  assert.deepEqual(clampParams(p), p);
  // never raises a setting that was already lower
  assert.equal(softwareDefaults(clampParams({ iterations: 8 })).iterations, 8);
});

test("simGrid keeps the resolution on the shorter side and tolerates bad aspect", () => {
  assert.deepEqual(simGrid(256, 1), { w: 256, h: 256 });
  assert.deepEqual(simGrid(256, 2), { w: 512, h: 256 });
  assert.deepEqual(simGrid(256, 0.5), { w: 256, h: 512 });
  assert.deepEqual(simGrid(128, NaN), { w: 128, h: 128 });
  assert.deepEqual(simGrid(128, 0), { w: 128, h: 128 });
  const extreme = simGrid(512, 100); // aspect is bounded
  assert.ok(extreme.w <= 512 * 4);
});

test("texture mode prefers half float, falls back to float, else null", () => {
  assert.equal(pickTextureMode(() => true), "half");
  assert.equal(pickTextureMode((m) => m === "float"), "float");
  assert.equal(pickTextureMode(() => false), null);
  assert.equal(
    pickTextureMode((m) => {
      if (m === "half") throw new Error("context error");
      return true;
    }),
    "float",
  );
});

test("opening gesture is deterministic and stays on stage", () => {
  const a = openingGhosts();
  assert.deepEqual(a, openingGhosts());
  assert.ok(a.length >= 3);
  const total = Math.max(...a.map((g) => g.delay + g.duration));
  assert.ok(total < 3, "the opening ends within three seconds");
  for (const g of a) {
    assert.ok(g.duration > 0 && g.delay >= 0);
    for (let t = 0; t <= 1; t += 0.02) {
      const [x, y] = bezier(g.path, easeInOut(t));
      assert.ok(inRange(x, 0, 1) && inRange(y, 0, 1), `ghost point ${x},${y}`);
    }
  }
});

test("bezier hits its end points and easing is monotone", () => {
  const path: [[number, number], [number, number], [number, number], [number, number]] = [
    [0, 0],
    [0.2, 1],
    [0.8, 0],
    [1, 1],
  ];
  assert.deepEqual(bezier(path, 0), [0, 0]);
  assert.deepEqual(bezier(path, 1), [1, 1]);
  let prev = -1;
  for (let t = 0; t <= 1; t += 0.05) {
    const e = easeInOut(t);
    assert.ok(e >= prev);
    prev = e;
  }
  assert.equal(easeInOut(-3), 0);
  assert.equal(easeInOut(7), 1);
});

test("idle wanderer never leaves the stage and keeps moving", () => {
  let last: number[] = [];
  let moved = 0;
  for (let t = 0; t < 600; t += 0.37) {
    const [x, y] = idlePath(t);
    assert.ok(inRange(x, 0.05, 0.95) && inRange(y, 0.05, 0.95), `idle point ${x},${y}`);
    if (last.length && Math.hypot(x - last[0], y - last[1]) > 0.01) moved++;
    last = [x, y];
  }
  assert.ok(moved > 100);
});

test("idle sweeps are seeded, stay on stage and have real length", () => {
  const seeded = () => {
    let s = 12345;
    return () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  };
  const r1 = seeded();
  const r2 = seeded();
  for (let i = 0; i < 200; i++) {
    const a = sweepPath(r1);
    assert.deepEqual(a, sweepPath(r2));
    assert.ok(a.duration >= 1 && a.duration <= 2.6);
    for (let t = 0; t <= 1; t += 0.05) {
      const [x, y] = bezier(a.path, t);
      assert.ok(inRange(x, 0.04, 0.96) && inRange(y, 0.04, 0.96), `sweep point ${x},${y}`);
    }
    const [sx, sy] = a.path[0];
    const [ex, ey] = a.path[3];
    assert.ok(Math.hypot(ex - sx, ey - sy) > 0.15);
  }
});
