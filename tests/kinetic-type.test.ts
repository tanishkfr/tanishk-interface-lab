import test from "node:test";
import assert from "node:assert/strict";

import {
  bodyProbes,
  bodyVelocity,
  makeBody,
  setVelocity,
  stepWorld,
  worldEnergy,
  type Body,
} from "../components/lab-tools/kinetic-type/solver.ts";
import {
  MAX_BODIES,
  entrancePose,
  entranceVariant,
  isBlank,
  layoutText,
  ringTargets,
  segmentText,
  type MeasuredGlyph,
} from "../components/lab-tools/kinetic-type/layout.ts";
import {
  orbitAccel,
  pushAccel,
  springAccel,
  windAccel,
} from "../components/lab-tools/kinetic-type/fields.ts";
import {
  buildPalette,
  createQuantizer,
  encodeFramesAsGif,
  encodeGif,
  lzwDecode,
  lzwEncode,
} from "../components/lab-tools/kinetic-type/gif.ts";
import {
  BEHAVIORS,
  DEFAULT_CONFIG,
  THEMES,
  THEME_LIST,
  bounceFactor,
  dampingRate,
  gravityAccel,
  springRate,
  windStrength,
} from "../components/lab-tools/kinetic-type/themes.ts";

const FINITE = (value: number) => Number.isFinite(value);

function probeBottom(body: Body) {
  const sin = Math.sin(body.angle);
  let bottom = -Infinity;
  for (const probe of bodyProbes(body)) {
    bottom = Math.max(bottom, body.y + probe.x * sin + probe.r);
  }
  return bottom;
}

/* ───────── solver ───────── */

test("verlet pile stays finite, inside the stage and bounded for 600 steps", () => {
  const floor = 620;
  const width = 900;
  const bodies: Body[] = [];
  for (let index = 0; index < 24; index++) {
    const body = makeBody(
      index,
      (index / 23) * (width - 120) + 60,
      // Start above the stage and let the whole pile fall in.
      -80 - (index % 6) * 60 - (index % 3) * 11,
      42 + (index % 4) * 16,
      46 + (index % 3) * 12,
      (index % 5) * 0.21 - 0.4,
    );
    body.mass = 1;
    body.invMass = 1;
    bodies.push(body);
  }

  const options = {
    gravity: 2500,
    bounce: 0.38,
    damping: 0.35,
    angularDamping: 1,
    floor,
    left: 0,
    right: width,
    maxSpeed: 3000,
    maxAngular: 15,
    iterations: 2,
    contacts: true,
  };
  const dt = 1 / 60;
  const initialEnergy = worldEnergy(bodies, 2500, floor, dt);
  let peakEnergy = initialEnergy;
  let maxSpeed = 0;

  for (let step = 0; step < 600; step++) {
    stepWorld(bodies, options, dt);
    for (const body of bodies) {
      assert.ok(FINITE(body.x), `x finite at step ${step}`);
      assert.ok(FINITE(body.y), `y finite at step ${step}`);
      assert.ok(FINITE(body.angle), `angle finite at step ${step}`);
      assert.ok(
        verify(body.x, 0, width),
        `x inside the stage at step ${step}: ${body.x}`,
      );
      assert.ok(
        verify(body.y, -2000, floor + 1),
        `y above the floor at step ${step}: ${body.y}`,
      );
      assert.ok(
        probeBottom(body) <= floor + 2,
        `probe does not tunnel at step ${step}: ${probeBottom(body)}`,
      );
      const velocity = bodyVelocity(body, dt);
      maxSpeed = Math.max(maxSpeed, Math.hypot(velocity.x, velocity.y));
      assert.ok(
        Math.hypot(velocity.x, velocity.y) <= options.maxSpeed * 1.02,
        `velocity capped at step ${step}`,
      );
      peakEnergy = Math.max(peakEnergy, worldEnergy(bodies, 2500, floor, dt));
    }
  }

  assert.ok(peakEnergy < initialEnergy * 1.5 + 1000, `energy bounded: ${peakEnergy}`);
  assert.ok(maxSpeed <= options.maxSpeed * 1.02, `top speed ${maxSpeed}`);
  const finalSpeeds = bodies.map((body) => {
    const velocity = bodyVelocity(body, dt);
    return Math.hypot(velocity.x, velocity.y);
  });
  assert.ok(Math.max(...finalSpeeds) < 40, `pile came to rest: ${Math.max(...finalSpeeds)}`);
  assert.ok(worldEnergy(bodies, 2500, floor, dt) < peakEnergy);
  const resting = bodies.filter((body) => body.supported).length;
  assert.ok(resting >= 6, `pile settled on the floor and on itself: ${resting}`);
});

function verify(value: number, min: number, max: number) {
  return value >= min - 1 && value <= max + 1;
}

test("a fast glyph cannot tunnel through the floor", () => {
  const floor = 300;
  const body = makeBody(0, 400, 100, 60, 80, 0.3);
  setVelocity(body, 0, 100_000, 1 / 60);
  const options = {
    gravity: 2500,
    bounce: 0.4,
    damping: 0,
    angularDamping: 0,
    floor,
    left: 0,
    right: 900,
    maxSpeed: 3000,
    maxAngular: 15,
    iterations: 3,
    contacts: false,
  };
  for (let step = 0; step < 10; step++) {
    stepWorld([body], options, 1 / 60);
    assert.ok(FINITE(body.y));
    assert.ok(probeBottom(body) <= floor + 2, `step ${step}: ${probeBottom(body)}`);
  }
});

test("zero gravity leaves a resting body alone", () => {
  const body = makeBody(1, 120, 120, 50, 60, 0);
  setVelocity(body, 0, 0, 1 / 60);
  const options = {
    gravity: 0,
    bounce: 0,
    damping: 0,
    angularDamping: 0,
    floor: 500,
    left: 0,
    right: 800,
    maxSpeed: 3000,
    maxAngular: 15,
    iterations: 2,
    contacts: false,
  };
  stepWorld([body], options, 1 / 60);
  assert.ok(Math.abs(body.x - 120) < 0.001);
  assert.ok(Math.abs(body.y - 120) < 0.001);
});

/* ───────── layout ───────── */

const measure = (text: string, advance: number): MeasuredGlyph => ({
  text,
  advance,
  isSpace: isBlank(text),
});

const lineOf = (word: string, advance = 90): MeasuredGlyph[] =>
  Array.from(word).map((glyph) => measure(glyph, advance));

test("grapheme segmentation keeps clusters and lines", () => {
  const lines = segmentText("A👩🏽‍🚀B\nCD");
  assert.equal(lines.length, 2);
  assert.deepEqual(lines[0], ["A", "👩🏽‍🚀", "B"]);
  assert.deepEqual(lines[1], ["C", "D"]);
  assert.equal(segmentText("").length, 1);
});

test("layout centres the line and advances per glyph", () => {
  const layout = layoutText([lineOf("ABC", 80)], {
    width: 800,
    height: 400,
    size: 120,
    tracking: 0,
    marginX: 40,
    marginY: 40,
  });
  assert.equal(layout.glyphs.length, 3);
  assert.equal(layout.lineCount, 1);
  assert.equal(layout.scale, 1);
  assert.ok(layout.glyphs[0].x < layout.glyphs[1].x);
  assert.ok(layout.glyphs[1].x < layout.glyphs[2].x);
  assert.ok(Math.abs(layout.glyphs[1].x - 400) < 0.001);
  assert.ok(layout.contentWidth <= 720);
  assert.equal(layout.truncated, false);
});

test("layout fits oversized text and applies tracking", () => {
  const wide = layoutText([lineOf("HEAVY", 300)], {
    width: 600,
    height: 400,
    size: 200,
    tracking: 0,
    marginX: 30,
    marginY: 30,
  });
  assert.ok(wide.scale < 1);
  assert.ok(wide.contentWidth <= 600 - 60 + 0.001);
  const looser = layoutText([lineOf("AB", 80)], {
    width: 900,
    height: 400,
    size: 100,
    tracking: 20,
    marginX: 20,
    marginY: 20,
  });
  const tight = layoutText([lineOf("AB", 80)], {
    width: 900,
    height: 400,
    size: 100,
    tracking: 0,
    marginX: 20,
    marginY: 20,
  });
  assert.ok(looser.contentWidth > tight.contentWidth);
  assert.ok(
    looser.glyphs[1].x - looser.glyphs[0].x >
      tight.glyphs[1].x - tight.glyphs[0].x,
  );
});

test("layout drops spaces and truncates past the body cap", () => {
  const layout = layoutText([lineOf("A B", 50)], {
    width: 600,
    height: 300,
    size: 80,
    tracking: 0,
    marginX: 20,
    marginY: 20,
  });
  assert.equal(layout.glyphs.length, 2);

  const caps = layoutText([lineOf("A".repeat(MAX_BODIES + 8), 30)], {
    width: 1600,
    height: 300,
    size: 60,
    tracking: 0,
    marginX: 20,
    marginY: 20,
  });
  assert.equal(caps.glyphs.length, MAX_BODIES);
  assert.equal(caps.truncated, true);
});

test("ring targets sit on a circle and rotate with phase", () => {
  const width = 900;
  const height = 600;
  const points = ringTargets(12, width, height, 0.4);
  assert.equal(points.length, 12);
  const radius = Math.min(width, height) * 0.33;
  for (const point of points) {
    const dx = point.x - width / 2;
    const dy = point.y - height * 0.49;
    assert.ok(Math.abs(Math.hypot(dx, dy) - radius) < 0.001);
  }
  const rotated = ringTargets(12, width, height, 1.4);
  assert.ok(Math.abs(points[0].x - rotated[0].x) > 0.5);
  assert.equal(ringTargets(0, width, height, 0).length, 0);
});

test("type-on variants reach the rest pose and start apart", () => {
  const glyph = { x: 200, y: 140, w: 80, h: 70 };
  const variants = ["slide", "scale", "blur", "rotate"] as const;
  for (const variant of variants) {
    const start = entrancePose(variant, 0, glyph, 120);
    const end = entrancePose(variant, 1, glyph, 120);
    assert.ok(start.x !== end.x || start.y !== end.y || start.scale !== end.scale);
    assert.equal(end.x, glyph.x);
    assert.equal(end.y, glyph.y);
    assert.equal(end.scale, 1);
    assert.equal(end.alpha, 1);
    assert.equal(end.blur, 0);
  }
  assert.deepEqual(
    Array.from({ length: 8 }, (_, index) => entranceVariant(index)),
    ["slide", "scale", "blur", "rotate", "slide", "scale", "blur", "rotate"],
  );
});

/* ───────── fields ───────── */

test("wind is finite and bounded at every strength", () => {
  for (const strength of [0, 0.1, 0.6, 1]) {
    for (let sample = 0; sample < 100; sample++) {
      const result = windAccel(
        (sample * 97) % 1400,
        (sample * 53) % 800,
        sample * 0.07,
        strength,
        sample * 0.31,
      );
      assert.ok(FINITE(result.ax) && FINITE(result.ay));
      assert.ok(Math.abs(result.ax) <= 1200.0001);
      assert.ok(Math.abs(result.ay) <= 600.0001);
    }
  }
  assert.deepEqual(windAccel(10, 10, 1, 0), { ax: 0, ay: 0 });
});

test("spring pulls toward the target and pointer pushes away", () => {
  const pull = springAccel(100, 100, 160, 140, 30);
  assert.ok(pull.ax > 0 && pull.ay > 0);
  const back = springAccel(220, 180, 160, 140, 30);
  assert.ok(back.ax < 0 && back.ay < 0);

  const noPush = pushAccel(0, 0, 500, 500, 100, 500);
  assert.deepEqual(noPush, { ax: 0, ay: 0 });
  const pushed = pushAccel(0, 0, 10, 0, 100, 500);
  assert.ok(pushed.ax < 0);
  assert.ok(Math.abs(pushed.ay) < 0.001);
});

test("orbit acceleration is finite", () => {
  const result = orbitAccel(700, 200, 450, 300, 0.38, 20);
  assert.ok(FINITE(result.ax) && FINITE(result.ay));
});

/* ───────── gif ───────── */

test("LZW round-trips every code width", () => {
  const small = Uint8Array.from([0, 1, 2, 3, 3, 2, 1, 0, 1, 1, 2, 3, 0, 2]);
  assert.deepEqual(Array.from(lzwDecode(lzwEncode(small, 2), 2)), Array.from(small));

  const wide = new Uint8Array(2048);
  for (let index = 0; index < wide.length; index++) {
    wide[index] = (index * 37 + 11) & 0xff;
  }
  assert.deepEqual(Array.from(lzwDecode(lzwEncode(wide, 8), 8)), Array.from(wide));

  const runs = new Uint8Array(4096);
  for (let index = 0; index < runs.length; index++) {
    runs[index] = index < 2048 ? 0 : index % 256;
  }
  assert.deepEqual(Array.from(lzwDecode(lzwEncode(runs, 8), 8)), Array.from(runs));
});

test("GIF89a output has a logical screen, loop block and a trailer", () => {
  const width = 16;
  const height = 9;
  const palette = [255, 121, 91, 35, 31, 28, 229, 233, 75, 248, 247, 241];
  const frames = [0, 1].map((frame) => {
    const indices = new Uint8Array(width * height);
    indices.fill(frame);
    return { indices, delayCs: 8 };
  });
  const gif = encodeGif({ width, height, palette, frames });
  const text = String.fromCharCode(...gif.slice(0, 6));
  assert.equal(text, "GIF89a");
  assert.equal(gif[gif.length - 1], 0x3b);
  assert.equal(gif[6] | (gif[7] << 8), width);
  assert.equal(gif[8] | (gif[9] << 8), height);
  const body = String.fromCharCode(...gif);
  assert.ok(body.includes("NETSCAPE2.0"));
  assert.ok(body.includes("GIF89a"));
});

test("quantizer and palette builder keep two-colour pixels exact", () => {
  const pixels = new Uint8ClampedArray([
    0, 0, 0, 255,
    255, 255, 255, 255,
    0, 0, 0, 255,
    255, 255, 255, 255,
  ]);
  const palette = buildPalette([pixels], 2, 64);
  assert.ok(palette.length >= 6);
  const quantizer = createQuantizer(palette);
  const mapped = quantizer.map(pixels, 2, false);
  assert.equal(mapped.length, 4);
  const dark = mapped[0];
  const light = mapped[1];
  assert.notEqual(dark, light);
  assert.equal(mapped[0], dark);
  assert.equal(mapped[1], light);
  const color = (index: number) => [
    palette[index * 3],
    palette[index * 3 + 1],
    palette[index * 3 + 2],
  ];
  assert.ok(color(dark)[0] < 40);
  assert.ok(color(light)[0] > 210);
});

test("frames encode to a valid animated GIF", () => {
  const width = 12;
  const height = 8;
  const frame = (value: number) => {
    const pixels = new Uint8ClampedArray(width * height * 4);
    for (let index = 0; index < width * height; index++) {
      pixels[index * 4] = value;
      pixels[index * 4 + 1] = 121;
      pixels[index * 4 + 2] = 91;
      pixels[index * 4 + 3] = 255;
    }
    return pixels;
  };
  const gif = encodeFramesAsGif([frame(40), frame(220)], width, height, 8, 16);
  assert.equal(String.fromCharCode(...gif.slice(0, 6)), "GIF89a");
  assert.equal(gif[gif.length - 1], 0x3b);
  assert.ok(gif.length > 40);
});

/* ───────── config ───────── */

test("palettes and control ranges are coherent", () => {
  assert.equal(THEME_LIST.length, 4);
  assert.equal(new Set(THEME_LIST.map((theme) => theme.id)).size, 4);
  for (const theme of THEME_LIST) {
    for (const value of [theme.bg, theme.bg2, theme.ink, theme.accent, theme.signal]) {
      assert.match(value, /^#[0-9a-f]{6}$/i);
    }
  }
  assert.equal(BEHAVIORS.length, 5);
  assert.equal(new Set(BEHAVIORS.map((entry) => entry.value)).size, 5);
  assert.ok(THEMES[DEFAULT_CONFIG.theme]);
  assert.ok(gravityAccel(100) > gravityAccel(40));
  assert.ok(bounceFactor(80) > bounceFactor(20));
  assert.ok(springRate(80) > springRate(20));
  assert.ok(dampingRate(70) > dampingRate(10));
  assert.ok(windStrength(90) > windStrength(10));
});
