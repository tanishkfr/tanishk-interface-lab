import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { inflateSync } from "node:zlib";
import { chromium } from "playwright";

import {
  DEVICES,
  DEVICE_IDS,
  DUO_SECONDARY,
  MATERIALS,
  deviceById,
  deviceScreenAspect,
} from "../components/lab-tools/mockup-stage/devices.ts";
import {
  captureSize,
  screenContentRect,
  textureCrop,
} from "../components/lab-tools/mockup-stage/fit.ts";
import {
  CAMERA_PRESETS,
  SCENES,
  TILT_RANGE,
  ROTATION_RANGE,
  cameraDistanceForBox,
  cameraPosition,
  clampRotation,
  clampTilt,
  duoLayout,
  orbitAt,
  sceneById,
  sceneDeviceRotation,
  sceneFloat,
  smoothDamp,
  easeOutExpo,
  wallLayout,
} from "../components/lab-tools/mockup-stage/scenes.ts";
import {
  barrelGeometry,
  roundedFrame,
  roundedPlane,
  roundedSlab,
  topRoundedPlane,
} from "../components/lab-tools/mockup-stage/geometry.ts";
import { cycloramaGeometry } from "../components/lab-tools/mockup-stage/studio.ts";
import {
  BACKGROUNDS,
  backgroundById,
  isTransparent,
  stageCss,
} from "../components/lab-tools/mockup-stage/backgrounds.ts";
import { embedCode, exportFilename } from "../components/lab-tools/mockup-stage/embed.ts";

/* ───────────────────────── devices ───────────────────────── */

test("device table covers all five devices with coherent measurements", () => {
  assert.deepEqual(
    DEVICES.map((device) => device.id),
    [...DEVICE_IDS],
  );
  assert.equal(new Set(DEVICES.map((device) => device.label)).size, DEVICES.length);

  for (const device of DEVICES) {
    assert.ok(device.body.width > 0 && device.body.height > 0 && device.body.depth > 0);
    assert.ok(device.body.radius > 0 && device.body.radius < device.body.width / 2);
    assert.ok(device.screen.width > 0 && device.screen.height > 0);
    assert.ok(device.screen.width <= device.body.width);
    assert.ok(device.screen.height <= device.body.height);
    assert.ok(Math.abs(deviceScreenAspect(device) - device.screen.width / device.screen.height) < 1e-9);
    assert.ok(device.framing.radius > device.framing.height / 2);
    assert.ok(deviceById(device.id) === device);
  }

  assert.equal(MATERIALS.length, 4);
  assert.deepEqual(
    MATERIALS.map((material) => material.id),
    ["titanium", "black", "silver", "white"],
  );
  for (const material of MATERIALS) {
    assert.match(material.color, /^#[0-9a-f]{6}$/i);
    assert.ok(material.metalness >= 0 && material.metalness <= 1);
    assert.ok(material.roughness >= 0 && material.roughness <= 1);
  }
});

test("duo pairing always names a different, valid device", () => {
  for (const device of DEVICES) {
    const secondary = deviceById(DUO_SECONDARY[device.id]);
    assert.ok(secondary);
    assert.notEqual(secondary.id, device.id);
  }
});

/* ───────────────────────── texture fit ───────────────────────── */

const ASPECTS = [1.6, 2.1667, 0.4615, 0.75, 3.2, 0.32, 1];
const SCREENS = [
  { width: 1.36, height: 2.947 },
  { width: 2.12, height: 2.827 },
  { width: 4.06, height: 2.44 },
  { width: 3.28, height: 2.05 },
];

test("fit always contains the whole frame and centres it", () => {
  for (const screen of SCREENS) {
    for (const aspect of ASPECTS) {
      const rect = screenContentRect(aspect, screen.width, screen.height, "fit");
      assert.ok(rect.width <= screen.width + 1e-9);
      assert.ok(rect.height <= screen.height + 1e-9);
      assert.ok(rect.x >= -1e-9 && rect.y >= -1e-9);
      assert.ok(rect.x + rect.width <= screen.width + 1e-9);
      assert.ok(rect.y + rect.height <= screen.height + 1e-9);
      assert.ok(Math.abs(rect.width / rect.height - aspect) < 1e-9);
      assert.ok(Math.abs(rect.x * 2 + rect.width - screen.width) < 1e-9);
      assert.ok(Math.abs(rect.y * 2 + rect.height - screen.height) < 1e-9);
      assert.ok(
        Math.abs(rect.width - screen.width) < 1e-9 ||
          Math.abs(rect.height - screen.height) < 1e-9,
      );
    }
  }
});

test("fill crops the long axis symmetrically and never leaves the texture", () => {
  for (const screen of SCREENS) {
    const screenAspect = screen.width / screen.height;
    for (const aspect of ASPECTS) {
      const rect = screenContentRect(aspect, screen.width, screen.height, "fill");
      assert.equal(rect.width, screen.width);
      assert.equal(rect.height, screen.height);

      const crop = textureCrop(aspect, screenAspect, "fill");
      assert.ok(crop.repeatX > 0 && crop.repeatX <= 1 + 1e-9);
      assert.ok(crop.repeatY > 0 && crop.repeatY <= 1 + 1e-9);
      assert.ok(crop.offsetX >= -1e-9 && crop.offsetX + crop.repeatX <= 1 + 1e-9);
      assert.ok(crop.offsetY >= -1e-9 && crop.offsetY + crop.repeatY <= 1 + 1e-9);
      assert.ok(Math.abs(crop.offsetX * 2 + crop.repeatX - 1) < 1e-9);
      assert.ok(Math.abs(crop.offsetY * 2 + crop.repeatY - 1) < 1e-9);
      assert.ok(Math.abs(crop.repeatX - 1) < 1e-9 || Math.abs(crop.repeatY - 1) < 1e-9);
      if (aspect > screenAspect) assert.ok(crop.repeatX < 1);
      if (aspect < screenAspect) assert.ok(crop.repeatY < 1);
    }
  }
});

test("fit uses an untouched texture and matching screens are identity", () => {
  for (const aspect of ASPECTS) {
    const crop = textureCrop(aspect, 1 / aspect, "fit");
    assert.deepEqual(crop, { repeatX: 1, repeatY: 1, offsetX: 0, offsetY: 0 });
    const fill = textureCrop(aspect, aspect, "fill");
    assert.deepEqual(fill, { repeatX: 1, repeatY: 1, offsetX: 0, offsetY: 0 });
  }
});

test("capture sizes scale, stay integral and cap at 4096", () => {
  assert.deepEqual(captureSize(1440, 900, 1), { width: 1440, height: 900 });
  assert.deepEqual(captureSize(1440, 900, 2), { width: 2880, height: 1800 });
  const capped = captureSize(3000, 2000, 2);
  assert.equal(Math.max(capped.width, capped.height), 4096);
  assert.ok(Math.abs(capped.width / capped.height - 1.5) < 0.002);
  const tiny = captureSize(0, 0, 2);
  assert.ok(tiny.width >= 1 && tiny.height >= 1);
});

/* ───────────────────────── camera & scenes ───────────────────────── */

test("scene presets stay inside the slider ranges", () => {
  assert.equal(SCENES.length, 5);
  assert.equal(SCENES[0].id, "wall", "the studio wall is the first scene");
  assert.equal(new Set(SCENES.map((scene) => scene.id)).size, 5);
  for (const scene of SCENES) {
    assert.ok(scene.rotation >= ROTATION_RANGE.min && scene.rotation <= ROTATION_RANGE.max);
    assert.ok(scene.tilt >= TILT_RANGE.min && scene.tilt <= TILT_RANGE.max);
    assert.ok(scene.hint.length > 10);
    assert.equal(sceneById(scene.id), scene);
  }
  assert.equal(clampRotation(999), ROTATION_RANGE.max);
  assert.equal(clampRotation(-999), ROTATION_RANGE.min);
  assert.equal(clampTilt(999), TILT_RANGE.max);
  assert.equal(clampTilt(-999), TILT_RANGE.min);
});

test("flat lay leans every device, while the hero stays upright and floats", () => {
  assert.equal(sceneDeviceRotation("hero", "phone"), 0);
  assert.equal(sceneDeviceRotation("duo", "laptop"), 0);
  assert.ok(sceneDeviceRotation("flat", "phone") < -1);
  assert.ok(sceneDeviceRotation("flat", "laptop") < -0.5);
  assert.ok(sceneDeviceRotation("flat", "laptop") > sceneDeviceRotation("flat", "phone"));
  assert.ok(sceneFloat("hero").amplitude > 0);
  assert.ok(sceneFloat("orbit").amplitude > 0);
  assert.equal(sceneFloat("flat").amplitude, 0);
  assert.equal(sceneFloat("duo").amplitude, 0);
});

test("box framing keeps wide devices inside the frame and accounts for perspective", () => {
  const browser = { width: 4.3, height: 2.95, depth: 0.1 };
  const headOn = cameraDistanceForBox(browser, 0, 0.14, 30, 1.6);
  const angled = cameraDistanceForBox(browser, 0.5, 0.14, 30, 1.6);
  assert.ok(angled > headOn, "a near face needs more distance");
  const portrait = cameraDistanceForBox(browser, 0.3, 0.14, 30, 0.7);
  const landscape = cameraDistanceForBox(browser, 0.3, 0.14, 30, 1.6);
  assert.ok(portrait > landscape);
  assert.ok(headOn > 1);
  const phone = { width: 1.5, height: 3.1, depth: 0.2 };
  assert.ok(cameraDistanceForBox(phone, 0.3, 0.14, 30, 1.6) > 3);
});

test("camera poses sit on a sphere around the target", () => {
  const pose = cameraPosition(0, 0, 10, { x: 0, y: 0, z: 0 });
  assert.ok(Math.abs(pose.x) < 1e-9);
  assert.ok(Math.abs(pose.y) < 1e-9);
  assert.ok(Math.abs(pose.z - 10) < 1e-9);

  const high = cameraPosition(0, 0.5, 10, { x: 0, y: 1, z: 0 });
  assert.ok(high.y > 1);
  assert.ok(Math.abs(Math.hypot(high.x, high.y - 1, high.z) - 10) < 1e-9);
});

test("orbit presets sweep a front-facing arc and settle at the ends", () => {
  for (const preset of CAMERA_PRESETS) {
    assert.ok(preset.sweep > 0.2 && preset.sweep < 2);
    assert.ok(Math.abs(preset.dolly) < 0.4);
    const start = orbitAt(preset.id, 0, 0.3, 0.2);
    const middle = orbitAt(preset.id, 0.5, 0.3, 0.2);
    const end = orbitAt(preset.id, 1, 0.3, 0.2);
    assert.ok(Math.abs(start.azimuth - (0.3 - preset.sweep / 2)) < 1e-9);
    assert.ok(Math.abs(end.azimuth - (0.3 + preset.sweep / 2)) < 1e-9);
    assert.ok(Math.abs(start.elevation - 0.2) < 1e-9);
    assert.ok(Math.abs(end.elevation - 0.2) < 1e-9);
    assert.ok(middle.elevation > start.elevation);
    assert.ok(Math.abs(start.distanceScale - 1) < 1e-9);
    if (preset.dolly < 0) assert.ok(middle.distanceScale < 1);
    const beyond = orbitAt(preset.id, 4, 0.3, 0.2);
    assert.ok(Math.abs(beyond.azimuth - end.azimuth) < 1e-9);
  }
});

test("duo layout overlaps two boxes with the second behind", () => {
  const pairs = [
    [{ width: 1.5, height: 3.08 }, { width: 2.32, height: 3.02 }],
    [{ width: 3.6, height: 2.55 }, { width: 1.5, height: 3.08 }],
    [{ width: 4.3, height: 2.95 }, { width: 1.5, height: 3.08 }],
  ] as const;
  for (const [primary, secondary] of pairs) {
    const layout = duoLayout(primary, secondary);
    assert.ok(layout.secondary.x > layout.primary.x);
    assert.ok(layout.secondary.z < 0);
    assert.ok(layout.secondary.scale >= 0.58 && layout.secondary.scale <= 1);
    const secondaryHalf = (secondary.width * layout.secondary.scale) / 2;
    const primaryRight = layout.primary.x + primary.width / 2;
    const secondaryLeft = layout.secondary.x - secondaryHalf;
    assert.ok(secondaryLeft < primaryRight, "devices should overlap");
    assert.ok(layout.secondary.x + secondaryHalf > layout.primary.x + primary.width / 2);
    const primaryBottom = layout.primary.y - primary.height / 2;
    const secondaryBottom = layout.secondary.y - (secondary.height * layout.secondary.scale) / 2;
    assert.ok(Math.abs(primaryBottom) < 1e-9);
    assert.ok(Math.abs(secondaryBottom) < 1e-9);
  }
});

test("studio wall composes a laptop between two phones that stand on the floor", () => {
  for (const compact of [false, true]) {
    const layout = wallLayout({ width: 3.6, height: 2.5 }, { width: 1.5, height: 3.08 }, compact);
    assert.ok(layout.phoneBack.x < layout.laptop.x && layout.laptop.x < layout.phoneFront.x);
    assert.ok(layout.phoneBack.z > layout.laptop.z && layout.phoneFront.z > layout.laptop.z);
    assert.ok(Math.abs(Math.cos(layout.phoneBack.rotationY) + 1) < 0.1, "the left phone shows its back");
    assert.ok(Math.cos(layout.phoneFront.rotationY) > 0.9, "the right phone shows its screen");
    for (const placement of [layout.phoneBack, layout.phoneFront]) {
      assert.ok(placement.scale > 0.6 && placement.scale <= 1);
      assert.ok(placement.lift > 0, "phones hover above the floor");
    }
    assert.equal(layout.laptop.lift, 0, "the laptop rests on the floor");
    assert.equal(new Set([layout.laptop.phase, layout.phoneBack.phase, layout.phoneFront.phase]).size, 3);
  }
  const wide = wallLayout({ width: 3.6, height: 2.5 }, { width: 1.5, height: 3.08 }, false);
  const tight = wallLayout({ width: 3.6, height: 2.5 }, { width: 1.5, height: 3.08 }, true);
  assert.ok(tight.phoneFront.x - tight.phoneBack.x > 0);
  assert.ok(wide.phoneFront.x > 0 && tight.phoneFront.x > 0);
});

test("smooth damping converges without overshoot at any frame time", () => {
  for (const dt of [0.004, 0.016, 0.05, 0.5, 2]) {
    let value = 0;
    let velocity = 0;
    for (let i = 0; i < Math.ceil(6 / dt); i++) {
      const step = smoothDamp(value, 10, velocity, 0.3, dt);
      value = step.value;
      velocity = step.velocity;
      assert.ok(Number.isFinite(value) && value <= 10.0001, `overshoot at dt ${dt}`);
    }
    assert.ok(Math.abs(value - 10) < 0.01, `did not settle at dt ${dt}`);
  }
  assert.equal(smoothDamp(3, 3, 0, 0.3, 0.016).value, 3);
  assert.ok(easeOutExpo(0) < 0.01 && easeOutExpo(1) === 1);
  assert.ok(easeOutExpo(0.2) > easeOutExpo(0.1));
});

/* ───────────────────────── geometry ───────────────────────── */

function checkGeometry(geometry: ReturnType<typeof roundedSlab>, label: string) {
  const position = geometry.getAttribute("position");
  const normal = geometry.getAttribute("normal");
  const index = geometry.getIndex();
  assert.ok(position.count > 8, label);
  assert.equal(normal.count, position.count, label);
  assert.ok(index && index.count % 3 === 0 && index.count > 0, label);
  for (let i = 0; i < index!.count; i++) assert.ok(index!.getX(i) < position.count, label);
  for (let i = 0; i < normal.count; i++) {
    const length = Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i));
    assert.ok(Math.abs(length - 1) < 1e-4, `${label}: normal ${i} has length ${length}`);
  }
}

test("rounded slabs hit their dimensions and have smooth unit normals", () => {
  const slab = roundedSlab(1.5, 3.08, 0.19, 0.235, 0.02, { cornerSegments: 24, edgeSegments: 8 });
  checkGeometry(slab, "slab");
  slab.computeBoundingBox();
  const box = slab.boundingBox!;
  assert.ok(Math.abs(box.max.x - 0.75) < 1e-4 && Math.abs(box.min.x + 0.75) < 1e-4);
  assert.ok(Math.abs(box.max.y - 1.54) < 1e-4 && Math.abs(box.min.y + 1.54) < 1e-4);
  assert.ok(Math.abs(box.max.z - 0.095) < 1e-4 && Math.abs(box.min.z + 0.095) < 1e-4);

  // The edge is a quarter circle: neighbouring edge normals turn by a small, even angle.
  const normal = slab.getAttribute("normal");
  const ring = 4 * (24 + 1);
  let worst = 0;
  for (let level = 0; level < 15; level++) {
    const a = level * ring;
    const b = (level + 1) * ring;
    const dot =
      normal.getX(a) * normal.getX(b) + normal.getY(a) * normal.getY(b) + normal.getZ(a) * normal.getZ(b);
    worst = Math.max(worst, Math.acos(Math.min(1, dot)));
  }
  assert.ok(worst < 0.25, `edge steps by ${worst} rad, which would show as a facet`);

  const front = roundedSlab(2, 1, 0.02, 0.3, 0.004, { backCap: false });
  checkGeometry(front, "front-only slab");
  front.computeBoundingBox();
  assert.ok(front.boundingBox!.min.z > -0.0101, "no rear cap geometry behind the glass");
  assert.ok(roundedSlab(1, 1, 0.1, 5, 5).getAttribute("position").count > 8, "oversized radii clamp");
});

test("flat shapes carry normalised UVs and their window is cut out", () => {
  const plane = roundedPlane(2, 1, 0.2);
  const uv = plane.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) {
    assert.ok(uv.getX(i) >= -1e-6 && uv.getX(i) <= 1 + 1e-6);
    assert.ok(uv.getY(i) >= -1e-6 && uv.getY(i) <= 1 + 1e-6);
  }
  const frame = roundedFrame(2, 1.2, 0.2, 1.6, 0.8, 0.1);
  const solid = roundedPlane(2, 1.2, 0.2);
  assert.ok(frame.getIndex() ? frame.getIndex()!.count > 0 : frame.getAttribute("position").count > 0);
  assert.ok(frame.getAttribute("position").count !== solid.getAttribute("position").count);
  const bar = topRoundedPlane(4, 0.36, 0.12);
  bar.computeBoundingBox();
  assert.ok(Math.abs(bar.boundingBox!.max.x - 2) < 1e-6);
  const barrel = barrelGeometry(0.1, 0.03, 0.01);
  barrel.computeBoundingBox();
  assert.ok(Math.abs(barrel.boundingBox!.max.z - 0.03) < 1e-4, "barrels rise along z");
});

test("the cyclorama curves a floor into a wall with matching normals", () => {
  const geometry = cycloramaGeometry(40, -4.2, 3.4);
  const position = geometry.getAttribute("position");
  const normal = geometry.getAttribute("normal");
  const uv = geometry.getAttribute("uv");
  assert.equal(uv.count, position.count);
  let floorSeen = false;
  let wallSeen = false;
  for (let i = 0; i < position.count; i++) {
    const length = Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i));
    assert.ok(Math.abs(length - 1) < 1e-6);
    if (position.getY(i) === 0 && normal.getY(i) === 1) floorSeen = true;
    if (Math.abs(position.getZ(i) + 4.2) < 1e-5 && normal.getZ(i) === 1) wallSeen = true;
    assert.ok(uv.getY(i) >= 0 && uv.getY(i) <= 1);
  }
  assert.ok(floorSeen && wallSeen);
});

/* ───────────────────────── backgrounds & export ───────────────────────── */

test("background presets describe real backdrops", () => {
  assert.equal(BACKGROUNDS.length, 8);
  assert.equal(BACKGROUNDS[0].id, "violet", "the default backdrop leads the list");
  assert.equal(new Set(BACKGROUNDS.map((item) => item.id)).size, BACKGROUNDS.length);
  assert.equal(BACKGROUNDS.filter((item) => item.kind === "transparent").length, 1);
  assert.equal(isTransparent("transparent"), true);
  assert.equal(isTransparent("studio"), false);
  const css = stageCss("transparent");
  assert.equal(css.backgroundColor.length > 0, true);
  assert.match(css.backgroundImage, /gradient/);
  assert.match(stageCss("graphite").backgroundImage, /linear-gradient/);
  assert.equal(backgroundById("nope" as never).id, "violet");
  for (const background of BACKGROUNDS) {
    assert.match(background.glow, /^#[0-9a-f]{6}$/i);
    assert.match(background.wall, /^#[0-9a-f]{6}$/i);
  }
});

test("filenames and embeds describe the exported file", () => {
  assert.equal(exportFilename("phone", "png", 2), "mockup-stage-phone-2x.png");
  assert.equal(
    exportFilename("phone", "png", 2, true),
    "mockup-stage-phone-2x-transparent.png",
  );
  assert.equal(exportFilename("browser", "webm"), "mockup-stage-browser-orbit.webm");
  assert.equal(exportFilename("card", "mp4"), "mockup-stage-card-orbit.mp4");

  const embed = embedCode({
    src: "mockup-stage-phone-orbit.webm",
    deviceLabel: "Phone",
    width: 1440,
    height: 900,
  });
  assert.match(embed.html, /<video /);
  assert.match(embed.html, /autoplay muted loop playsinline/);
  assert.match(embed.html, /width="1440" height="900"/);
  assert.match(embed.html, /aria-label="Phone mockup, orbiting"/);
  assert.match(embed.react, /autoPlay/);
  assert.match(embed.react, /playsInline/);
  assert.match(embed.react, /width=\{1440\}/);
});

/* ───────────────────────── browser checks (opt-in) ───────────────────────── */

const E2E_ENABLED = process.env.MOCKUP_STAGE_E2E === "1";
const E2E_URL = process.env.MOCKUP_STAGE_URL ?? "http://localhost:3226/play/mockup-stage";
const E2E_SKIP = E2E_ENABLED
  ? false
  : "Run with MOCKUP_STAGE_E2E=1 while `pnpm dev -p 3226` is up to check the live stage.";

const CHROMIUM_ARGS = [
  "--use-gl=angle",
  "--use-angle=swiftshader",
  "--enable-unsafe-swiftshader",
  "--ignore-gpu-blocklist",
  "--autoplay-policy=no-user-gesture-required",
];

function decodeRgbaPng(buffer: Buffer): {
  width: number;
  height: number;
  alpha: (x: number, y: number) => number;
} {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  assert.ok(buffer.subarray(0, 8).equals(signature), "not a PNG");
  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  const idat: Buffer[] = [];
  while (offset + 12 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString("ascii", offset + 4, offset + 8);
    const data = buffer.subarray(offset + 8, offset + 8 + length);
    if (type === "IHDR") {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
    } else if (type === "IDAT") {
      idat.push(data);
    } else if (type === "IEND") {
      break;
    }
    offset += length + 12;
  }
  assert.equal(bitDepth, 8, "expected an 8-bit PNG");
  assert.equal(colorType, 6, "transparent export must carry an alpha channel");
  const raw = inflateSync(Buffer.concat(idat));
  const bytesPerPixel = 4;
  const stride = width * bytesPerPixel;
  const pixels = Buffer.alloc(height * stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const start = y * (stride + 1) + 1;
    for (let x = 0; x < stride; x++) {
      const value = raw[start + x];
      const left = x >= bytesPerPixel ? pixels[y * stride + x - bytesPerPixel] : 0;
      const up = y > 0 ? pixels[(y - 1) * stride + x] : 0;
      const upLeft =
        y > 0 && x >= bytesPerPixel
          ? pixels[(y - 1) * stride + x - bytesPerPixel]
          : 0;
      let result: number;
      if (filter === 0) result = value;
      else if (filter === 1) result = value + left;
      else if (filter === 2) result = value + up;
      else if (filter === 3) result = value + Math.floor((left + up) / 2);
      else if (filter === 4) {
        const p = left + up - upLeft;
        const pa = Math.abs(p - left);
        const pb = Math.abs(p - up);
        const pc = Math.abs(p - upLeft);
        const predictor = pa <= pb && pa <= pc ? left : pb <= pc ? up : upLeft;
        result = value + predictor;
      } else {
        throw new Error(`Unsupported PNG filter ${filter}`);
      }
      pixels[y * stride + x] = result & 0xff;
    }
  }
  return {
    width,
    height,
    alpha: (x, y) => pixels[y * stride + x * bytesPerPixel + 3],
  };
}

async function openStage() {
  const browser = await chromium.launch({ args: CHROMIUM_ARGS });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(String(error)));
  await page.addInitScript(() => {
    const created: string[] = [];
    const revoked: string[] = [];
    const api = URL as unknown as {
      createObjectURL: (value: Blob | MediaSource) => string;
      revokeObjectURL: (url: string) => void;
    };
    const create = api.createObjectURL.bind(URL);
    const revoke = api.revokeObjectURL.bind(URL);
    api.createObjectURL = (value: Blob | MediaSource) => {
      const url = create(value);
      created.push(url);
      return url;
    };
    api.revokeObjectURL = (url: string) => {
      revoked.push(url);
      revoke(url);
    };
    (window as unknown as { __mockupUrls: { created: string[]; revoked: string[] } }).__mockupUrls =
      { created, revoked };
  });
  await page.goto(E2E_URL, { waitUntil: "networkidle", timeout: 120_000 });
  await page.waitForFunction(
    () => document.querySelector("canvas.ms-canvas")?.getAttribute("data-ready") === "true",
    undefined,
    { timeout: 90_000 },
  );
  return { browser, page, errors };
}

test("transparent PNG export really has alpha", { skip: E2E_SKIP, timeout: 150_000 }, async () => {
  const { browser, page, errors } = await openStage();
  try {
    const button = page.getByRole("button", { name: "Transparent PNG", exact: true });
    await button.waitFor({ state: "visible" });
    const [download] = await Promise.all([
      page.waitForEvent("download", { timeout: 60_000 }),
      button.click(),
    ]);
    assert.match(download.suggestedFilename(), /-transparent\.png$/);
    const path = await download.path();
    assert.ok(path, "download path missing");
    const png = decodeRgbaPng(await readFile(path));
    assert.ok(png.width >= 1000);
    assert.equal(png.alpha(0, 0), 0, "top-left must be transparent");
    assert.equal(png.alpha(png.width - 1, 0), 0, "top-right must be transparent");
    assert.equal(png.alpha(0, png.height - 1), 0, "bottom-left must be transparent");
    assert.equal(
      png.alpha(png.width - 1, png.height - 1),
      0,
      "bottom-right must be transparent",
    );
    assert.ok(
      png.alpha(Math.floor(png.width / 2), Math.floor(png.height / 2)) > 200,
      "the device should be solid at the centre",
    );
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});

test("orbit recording produces a non-empty video", { skip: E2E_SKIP, timeout: 150_000 }, async () => {
  const { browser, page, errors } = await openStage();
  try {
    const button = page.getByRole("button", { name: /Record 6 s orbit/ });
    await button.waitFor({ state: "visible" });
    const [download] = await Promise.all([
      page.waitForEvent("download", { timeout: 90_000 }),
      button.click(),
    ]);
    assert.match(download.suggestedFilename(), /-orbit\.(webm|mp4)$/);
    const path = await download.path();
    assert.ok(path, "download path missing");
    const buffer = await readFile(path);
    assert.ok(buffer.length > 2_000, `video was only ${buffer.length} bytes`);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});

async function uploadImage(
  page: Awaited<ReturnType<typeof openStage>>["page"],
  name: string,
): Promise<void> {
  await page.evaluate(async (filename) => {
    const canvas = document.createElement("canvas");
    canvas.width = 800;
    canvas.height = 500;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      const gradient = ctx.createLinearGradient(0, 0, 800, 500);
      gradient.addColorStop(0, "#5834d7");
      gradient.addColorStop(1, "#e5e94b");
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 800, 500);
      ctx.fillStyle = "#ffffff";
      ctx.font = "700 64px sans-serif";
      ctx.fillText("UPLOAD", 260, 270);
    }
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((value) => (value ? resolve(value) : reject(new Error("blob"))), "image/png"),
    );
    const file = new File([blob], filename, { type: "image/png" });
    const input = document.querySelector<HTMLInputElement>('input[type="file"]');
    if (!input) throw new Error("file input missing");
    const transfer = new DataTransfer();
    transfer.items.add(file);
    input.files = transfer.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }, name);
}

async function urlReport(page: Awaited<ReturnType<typeof openStage>>["page"]) {
  return page.evaluate(() => {
    const state = (
      window as unknown as { __mockupUrls?: { created: string[]; revoked: string[] } }
    ).__mockupUrls;
    if (!state) return { created: 0, revoked: 0, remaining: 0, last: null as string | null };
    return {
      created: state.created.length,
      revoked: state.revoked.length,
      remaining: state.created.filter((url) => !state.revoked.includes(url)).length,
      last: state.created[state.created.length - 1] ?? null,
    };
  });
}

test("uploads play, swap and release their object URLs", { skip: E2E_SKIP, timeout: 200_000 }, async () => {
  const { browser, page, errors } = await openStage();
  try {
    await uploadImage(page, "upload-check.png");
    await page.locator(".ms-source-name").filter({ hasText: "upload-check.png" }).waitFor();
    await page.waitForTimeout(400);
    let report = await urlReport(page);
    assert.equal(report.remaining, 0, "the image object URL should be revoked once decoded");

    const [clip] = await Promise.all([
      page.waitForEvent("download", { timeout: 90_000 }),
      page.getByRole("button", { name: /Record 6 s orbit/ }).click(),
    ]);
    const clipPath = await clip.path();
    assert.ok(clipPath, "recorded clip path missing");
    const clipBuffer = await readFile(clipPath);

    await page
      .locator('input[type="file"]')
      .setInputFiles({ name: "orbit.webm", mimeType: "video/webm", buffer: clipBuffer });
    await page.locator(".ms-source-name").filter({ hasText: "orbit.webm" }).waitFor({ timeout: 45_000 });
    await page.waitForTimeout(1_200);
    report = await urlReport(page);
    assert.ok(report.created >= 2);
    assert.ok(report.last, "the video should have an object URL");
    const firstVideoUrl = report.last;
    assert.ok(report.remaining >= 1, "the playing video keeps its source alive");

    await page.getByRole("button", { name: "Use sample", exact: true }).click();
    await page.locator(".ms-source-name").filter({ hasText: "Procedural sample" }).waitFor();
    await page.waitForTimeout(400);
    report = await urlReport(page);
    assert.ok(report.revoked > 0);
    const afterSwap = await page.evaluate(
      (url) =>
        (
          window as unknown as { __mockupUrls: { revoked: string[] } }
        ).__mockupUrls.revoked.includes(url),
      firstVideoUrl,
    );
    assert.equal(afterSwap, true, "swapping the video must revoke its object URL");

    await page
      .locator('input[type="file"]')
      .setInputFiles({ name: "orbit.webm", mimeType: "video/webm", buffer: clipBuffer });
    await page.locator(".ms-source-name").filter({ hasText: "orbit.webm" }).waitFor({ timeout: 45_000 });
    report = await urlReport(page);
    assert.ok(report.last);
    const secondVideoUrl = report.last;
    assert.deepEqual(errors, []);
    await page.getByRole("link", { name: /All tools/ }).click();
    await page.waitForURL("**/tools");
    await page.waitForTimeout(800);
    report = await urlReport(page);
    assert.ok(report.created >= 3);
    const afterUnmount = await page.evaluate(
      (url) =>
        (
          window as unknown as { __mockupUrls: { revoked: string[] } }
        ).__mockupUrls.revoked.includes(url),
      secondVideoUrl,
    );
    assert.equal(afterUnmount, true, "unmounting must revoke the live video URL");
  } finally {
    await browser.close();
  }
});
