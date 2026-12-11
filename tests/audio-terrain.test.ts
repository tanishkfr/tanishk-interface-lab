import test from "node:test";
import assert from "node:assert/strict";
import {
  BeatDetector,
  Smoother,
  SpectrumPipeline,
  bandLevel,
  blur121,
  logBin,
  logBinEdges,
  syntheticSpectrum,
} from "../components/lab-tools/audio-terrain/spectrum.ts";
import {
  RowBuffer,
  colsForHalf,
  fbm,
  mirrorRow,
  prewarm,
  sampleBins,
  terrainRow,
} from "../components/lab-tools/audio-terrain/rows.ts";
import {
  ARP_PATTERN,
  BPM,
  CHORDS,
  LOOP_STEPS,
  STEP_SECONDS,
  midiToFreq,
  scheduleSteps,
  stepEvents,
} from "../components/lab-tools/audio-terrain/sequence.ts";
import {
  DEFAULT_PARAMS,
  LIMITS,
  MAX_FILE_BYTES,
  THEME_IDS,
  THEMES,
  clampParams,
  fileProblem,
  isSoftwareRenderer,
  micErrorMessage,
  qualityFor,
} from "../components/lab-tools/audio-terrain/themes.ts";

const RATE = 44100;
const FFT = 1024; // bins, as from a 2048-point analyser

/** Byte spectrum with a single peak at `hz`. */
function toneSpectrum(hz: number): Uint8Array {
  const a = new Uint8Array(FFT);
  const i = Math.round(hz / (RATE / 2 / FFT));
  a[i] = 255;
  a[i - 1] = 120;
  a[i + 1] = 120;
  return a;
}

test("logBinEdges are strictly increasing and span fmin..fmax", () => {
  const e = logBinEdges(64, 32, 16000);
  assert.equal(e.length, 65);
  assert.ok(Math.abs(e[0] - 32) < 1e-9);
  assert.ok(Math.abs(e[64] - 16000) < 1e-6);
  for (let i = 1; i < e.length; i++) assert.ok(e[i] > e[i - 1]);
  // Log spacing: constant ratio between neighbours.
  const r = e[1] / e[0];
  for (let i = 2; i < e.length; i++) assert.ok(Math.abs(e[i] / e[i - 1] - r) < 1e-9);
});

test("logBin puts a tone in the bin that contains its frequency", () => {
  const n = 64;
  const edges = logBinEdges(n);
  for (const hz of [80, 440, 2000, 9000]) {
    const out = new Float32Array(n);
    logBin(toneSpectrum(hz), RATE, n, out);
    let peak = 0;
    for (let i = 1; i < n; i++) if (out[i] > out[peak]) peak = i;
    assert.ok(edges[peak] <= hz * 1.12 && edges[peak + 1] >= hz / 1.12, `${hz} Hz landed in bin ${peak}`);
  }
});

test("logBin: silence is zero, values stay in 0..1, bad input is safe", () => {
  const out = new Float32Array(32);
  logBin(new Uint8Array(FFT), RATE, 32, out);
  assert.ok(out.every((v) => v === 0));
  logBin(new Uint8Array(FFT).fill(255), RATE, 32, out);
  assert.ok(out.every((v) => v >= 0 && v <= 1));
  logBin(new Uint8Array(0), RATE, 32, out);
  assert.ok(out.every((v) => v === 0));
  logBin(new Uint8Array(FFT).fill(200), 0, 32, out);
  assert.ok(out.every((v) => v === 0));
});

test("logBin tilt lifts the highs relative to the lows for flat input", () => {
  const out = new Float32Array(48);
  logBin(new Uint8Array(FFT).fill(100), RATE, 48, out, { tilt: 0.55 });
  assert.ok(out[47] > out[2]);
  const flat = new Float32Array(48);
  logBin(new Uint8Array(FFT).fill(100), RATE, 48, flat, { tilt: 0 });
  assert.ok(Math.abs(flat[47] - flat[2]) < 0.02);
});

test("Smoother: fast attack, slow release, converges", () => {
  const s = new Smoother(1);
  s.step([1], 1 / 60, 0.5);
  const up = s.values[0];
  assert.ok(up > 0.15, `attack too slow: ${up}`);
  for (let i = 0; i < 120; i++) s.step([1], 1 / 60, 0.5);
  assert.ok(s.values[0] > 0.99);
  const before = s.values[0];
  s.step([0], 1 / 60, 0.5);
  const drop = before - s.values[0];
  assert.ok(drop < up, "release must be slower than attack");
  // More smoothing releases slower.
  const a = new Smoother(1);
  const b = new Smoother(1);
  a.values[0] = 1;
  b.values[0] = 1;
  for (let i = 0; i < 20; i++) {
    a.step([0], 1 / 60, 0.1);
    b.step([0], 1 / 60, 0.9);
  }
  assert.ok(b.values[0] > a.values[0]);
});

test("blur121 keeps flat data flat and spreads a spike", () => {
  const flat = blur121(new Float32Array(8).fill(0.5));
  assert.ok(flat.every((v) => Math.abs(v - 0.5) < 1e-6));
  const spike = new Float32Array(7);
  spike[3] = 1;
  blur121(spike);
  assert.deepEqual(Array.from(spike).map((v) => +v.toFixed(2)), [0, 0, 0.25, 0.5, 0.25, 0, 0]);
});

test("bandLevel averages the right slice", () => {
  const a = [0, 0, 0, 0, 1, 1, 1, 1];
  assert.equal(bandLevel(a, 0, 0.5), 0);
  assert.equal(bandLevel(a, 0.5, 1), 1);
  assert.equal(bandLevel(a, 0.25, 0.75), 0.5);
});

test("syntheticSpectrum is deterministic, bounded and moves", () => {
  const a = syntheticSpectrum(3.2, 64, new Float32Array(64));
  const b = syntheticSpectrum(3.2, 64, new Float32Array(64));
  assert.deepEqual(Array.from(a), Array.from(b));
  assert.ok(a.every((v) => v >= 0 && v <= 1));
  const c = syntheticSpectrum(3.7, 64, new Float32Array(64));
  assert.notDeepEqual(Array.from(a), Array.from(c));
  // Bass dominates the low end more than the top.
  const lowMean = bandLevel(a, 0, 0.2);
  const highMean = bandLevel(a, 0.85, 1);
  assert.ok(lowMean > highMean);
});

/** Feeds a kick pattern (energy spikes) at the given bpm and returns detection times. */
function runKicks(bpm: number, seconds: number, fps = 60) {
  const d = new BeatDetector();
  const dt = 1 / fps;
  const period = 60 / bpm;
  const hits: number[] = [];
  for (let t = 0; t < seconds; t += dt) {
    const phase = t % period;
    const energy = 0.18 + 0.7 * Math.exp(-phase * 9);
    if (d.update(energy, dt)) hits.push(t);
  }
  return { d, hits };
}

test("BeatDetector fires once per kick and estimates tempo", () => {
  const { d, hits } = runKicks(120, 12);
  assert.ok(hits.length >= 20 && hits.length <= 25, `hits: ${hits.length}`);
  for (let i = 3; i < hits.length; i++) {
    const gap = hits[i] - hits[i - 1];
    assert.ok(Math.abs(gap - 0.5) < 0.06, `gap ${gap}`);
  }
  assert.ok(Math.abs(d.bpm - 120) <= 4, `bpm ${d.bpm}`);
});

test("BeatDetector stays quiet on steady or silent input", () => {
  const d = new BeatDetector();
  let fired = 0;
  for (let i = 0; i < 600; i++) if (d.update(0.4, 1 / 60)) fired++;
  assert.ok(fired <= 1, `steady input fired ${fired}`);
  const q = new BeatDetector();
  for (let i = 0; i < 300; i++) assert.equal(q.update(0, 1 / 60), false);
  assert.equal(q.bpm, 0);
});

test("BeatDetector pulse jumps on a beat and decays", () => {
  const d = new BeatDetector();
  for (let i = 0; i < 60; i++) d.update(0.2, 1 / 60);
  assert.equal(d.update(0.95, 1 / 60), true);
  assert.ok(d.pulse > 0.5);
  const p0 = d.pulse;
  for (let i = 0; i < 30; i++) d.update(0.2, 1 / 60);
  assert.ok(d.pulse < p0 * 0.25);
});

test("SpectrumPipeline runs on the synthetic spectrum and finds its beats", () => {
  const p = new SpectrumPipeline(64);
  let beats = 0;
  let last = 0;
  for (let i = 0; i < 60 * 20; i++) {
    const t = i / 60;
    p.frame(1 / 60, t, null, RATE, 0.4, 1);
    if (p.beat.pulse > last + 0.3) beats++;
    last = p.beat.pulse;
  }
  // 92 BPM for 20 s is about 30 kicks.
  assert.ok(beats >= 18 && beats <= 36, `beats ${beats}`);
  assert.ok(p.view.every((v) => v >= 0 && v <= 1));
});

test("SpectrumPipeline uses live FFT data and reactivity scales it", () => {
  const p = new SpectrumPipeline(48);
  const fft = toneSpectrum(200);
  for (let i = 0; i < 90; i++) p.frame(1 / 60, i / 60, fft, RATE, 0.2, 1);
  const base = Math.max(...p.view);
  const q = new SpectrumPipeline(48);
  for (let i = 0; i < 90; i++) q.frame(1 / 60, i / 60, fft, RATE, 0.2, 2);
  assert.ok(Math.max(...q.view) > base);
  assert.ok(Math.max(...q.view) <= 1);
});

test("RowBuffer is a ring: pushes append at the far end and drop the nearest", () => {
  const b = new RowBuffer(3, 4);
  for (let r = 1; r <= 4; r++) b.push([r, r, r]);
  // Rows 1..4 present, row 1 nearest.
  assert.deepEqual(Array.from(b.rowAt(0)), [1, 1, 1]);
  assert.deepEqual(Array.from(b.rowAt(3)), [4, 4, 4]);
  b.push([5, 5, 5]);
  assert.deepEqual(Array.from(b.rowAt(0)), [2, 2, 2]);
  assert.deepEqual(Array.from(b.rowAt(3)), [5, 5, 5]);
  assert.equal(b.pushed, 5);
  assert.equal(b.at(2, 1), 4);
});

test("RowBuffer head wraps, physical() handles negatives, data never reallocates", () => {
  const b = new RowBuffer(2, 3);
  const ref = b.data;
  for (let i = 0; i < 10; i++) b.push([i, i]);
  assert.equal(b.data, ref);
  assert.ok(b.head >= 0 && b.head < 3);
  assert.equal(b.physical(-1), (b.head + 2) % 3);
  assert.equal(b.physical(3), b.head);
  // Last three rows pushed are 7, 8, 9 in order.
  assert.deepEqual([b.at(0, 0), b.at(1, 0), b.at(2, 0)], [7, 8, 9]);
  b.clear();
  assert.equal(b.head, 0);
  assert.ok(b.data.every((v) => v === 0));
});

test("mirrorRow is exactly symmetric about the centre column", () => {
  const half = 6;
  const bins = Array.from({ length: half + 1 }, (_, i) => i / half);
  const row = mirrorRow(bins, new Float32Array(colsForHalf(half)));
  assert.equal(row.length, 13);
  for (let i = 0; i <= half; i++) assert.equal(row[half - i], row[half + i]);
  assert.equal(row[half], 0);
  assert.equal(row[0], 1);
});

test("sampleBins interpolates and clamps", () => {
  const bins = [0, 1, 0];
  assert.equal(sampleBins(bins, 0), 0);
  assert.equal(sampleBins(bins, 0.5), 1);
  assert.equal(sampleBins(bins, 0.25), 0.5);
  assert.equal(sampleBins(bins, -3), 0);
  assert.equal(sampleBins(bins, 9), 0);
});

test("fbm is deterministic and in range", () => {
  assert.equal(fbm(1.3, 2.7), fbm(1.3, 2.7));
  for (let i = 0; i < 200; i++) {
    const v = fbm(i * 0.37, i * 0.11);
    assert.ok(v >= 0 && v <= 1.0001);
  }
});

test("terrainRow: bass on the flanks, treble in the valley, non-negative", () => {
  const half = 40;
  const n = 64;
  const bass = new Float32Array(n);
  for (let i = 0; i < 12; i++) bass[i] = 1;
  const treble = new Float32Array(n);
  for (let i = n - 12; i < n; i++) treble[i] = 1;
  const opts = { scale: 8, pulse: 0, rowIndex: 10, hills: 0 };
  const rb = terrainRow(bass, half, opts, new Float32Array(colsForHalf(half)));
  const rt = terrainRow(treble, half, opts, new Float32Array(colsForHalf(half)));
  assert.ok(rb[0] > rb[half] * 2, "bass should be tallest at the edge");
  assert.ok(rt[half] > rt[0], "treble should be tallest at the centre");
  assert.ok(Array.from(rb).every((v) => v >= 0));
  // Silence with hills off is flat.
  const flat = terrainRow(new Float32Array(n), half, opts, new Float32Array(colsForHalf(half)));
  assert.ok(flat.every((v) => v === 0));
});

test("terrainRow: spectrum part is symmetric, pulse raises the flanks, hills keep silence alive", () => {
  const half = 30;
  const n = 48;
  const bins = new Float32Array(n).fill(0.5);
  const quiet = terrainRow(bins, half, { scale: 8, pulse: 0, rowIndex: 3, hills: 0 }, new Float32Array(61));
  for (let i = 0; i <= half; i++) assert.ok(Math.abs(quiet[half - i] - quiet[half + i]) < 1e-5);
  const loud = terrainRow(bins, half, { scale: 8, pulse: 1, rowIndex: 3, hills: 0 }, new Float32Array(61));
  assert.ok(loud[0] > quiet[0]);
  assert.equal(loud[half], quiet[half]);
  const hills = terrainRow(new Float32Array(n), half, { scale: 8, pulse: 0, rowIndex: 3, hills: 0.85 }, new Float32Array(61));
  assert.ok(Math.max(...hills) > 0.5, "silence must still have terrain");
});

test("terrainRow is continuous in the row index (no seams as rows scroll)", () => {
  const half = 20;
  const bins = new Float32Array(32).fill(0.3);
  let prev = terrainRow(bins, half, { scale: 8, pulse: 0, rowIndex: 0, hills: 0.85 }, new Float32Array(41)).slice();
  for (let r = 1; r < 200; r++) {
    const cur = terrainRow(bins, half, { scale: 8, pulse: 0, rowIndex: r, hills: 0.85 }, new Float32Array(41));
    for (let c = 0; c < 41; c++) assert.ok(Math.abs(cur[c] - prev[c]) < 1.6, `jump ${Math.abs(cur[c] - prev[c])} at row ${r}`);
    prev = cur.slice();
  }
});

test("prewarm fills every row of the ring", () => {
  const half = 12;
  const b = new RowBuffer(colsForHalf(half), 20);
  prewarm(b, half, new Float32Array(32).fill(0.4), { scale: 8, pulse: 0, hills: 0.85 });
  assert.equal(b.pushed, 20);
  for (let k = 0; k < 20; k++) assert.ok(b.rowAt(k).some((v) => v > 0));
});

test("midiToFreq anchors", () => {
  assert.equal(midiToFreq(69), 440);
  assert.ok(Math.abs(midiToFreq(57) - 220) < 1e-9);
  assert.ok(Math.abs(midiToFreq(60) - 261.6256) < 1e-3);
});

test("sequence loops every LOOP_STEPS and is deterministic", () => {
  for (const n of [0, 5, 17, 40, 63]) {
    assert.deepEqual(stepEvents(n), stepEvents(n + LOOP_STEPS));
    assert.deepEqual(stepEvents(n), stepEvents(n + LOOP_STEPS * 3));
  }
  assert.equal(stepEvents(-1).step, 15);
  assert.equal(LOOP_STEPS, 64);
  assert.ok(Math.abs(STEP_SECONDS - 60 / BPM / 4) < 1e-12);
});

test("sequence: kick on every beat, pads restart on the bar, four chords in order", () => {
  let kicks = 0;
  const chordsSeen: number[] = [];
  for (let n = 0; n < LOOP_STEPS; n++) {
    const e = stepEvents(n);
    if (e.kick > 0) {
      kicks++;
      assert.equal(e.step % 4, 0);
    }
    if (e.padStart) {
      assert.equal(e.step, 0);
      chordsSeen.push(e.chord);
    }
    assert.ok(e.kick >= 0 && e.kick <= 1 && e.hat >= 0 && e.hat <= 1);
  }
  assert.equal(kicks, 16);
  assert.deepEqual(chordsSeen, [0, 1, 2, 3]);
});

test("sequence: arp plays only gated steps, with notes from the chord, in a sane range", () => {
  for (let n = 0; n < LOOP_STEPS; n++) {
    const e = stepEvents(n);
    const gated = ARP_PATTERN[e.step] === 1;
    assert.equal(e.arp !== null, gated);
    if (e.arp !== null) {
      assert.ok(CHORDS[e.chord].arp.includes(e.arp));
      assert.ok(e.arp >= 48 && e.arp <= 90);
      assert.ok(e.arpAccent > 0 && e.arpAccent <= 1);
    }
  }
  for (const c of CHORDS) {
    for (let i = 1; i < c.pad.length; i++) assert.ok(c.pad[i] > c.pad[i - 1]);
    assert.ok(c.root < c.pad[0]);
  }
});

test("scheduleSteps schedules everything before the horizon, in order, and resumes", () => {
  const first = scheduleSteps(0, 10, 10 + STEP_SECONDS * 3.5);
  assert.deepEqual(first.events.map((e) => e.step), [0, 1, 2, 3]);
  assert.ok(Math.abs(first.events[3].time - (10 + STEP_SECONDS * 3)) < 1e-9);
  const second = scheduleSteps(first.nextStep, first.nextTime, first.nextTime + STEP_SECONDS * 2.1);
  assert.deepEqual(second.events.map((e) => e.step), [4, 5, 6]);
  const none = scheduleSteps(second.nextStep, second.nextTime, second.nextTime - 1);
  assert.equal(none.events.length, 0);
  // A stalled tab cannot queue an unbounded backlog.
  const huge = scheduleSteps(0, 0, 10_000);
  assert.ok(huge.events.length <= 64);
});

test("clampParams enforces limits, rejects junk and keeps the theme valid", () => {
  const p = clampParams({ height: 99, speed: -3, fog: Number.NaN, lineWidth: 0, theme: "nope" as never });
  assert.equal(p.height, LIMITS.height.max);
  assert.equal(p.speed, LIMITS.speed.min);
  assert.equal(p.fog, DEFAULT_PARAMS.fog);
  assert.equal(p.lineWidth, LIMITS.lineWidth.min);
  assert.equal(p.theme, DEFAULT_PARAMS.theme);
  assert.equal(clampParams({ theme: "topo" }).theme, "topo");
  assert.deepEqual(clampParams(DEFAULT_PARAMS), DEFAULT_PARAMS);
});

test("every theme is complete and uses valid hex colours", () => {
  assert.deepEqual([...THEME_IDS].sort(), ["aurora", "mono", "synthwave", "topo"]);
  for (const id of THEME_IDS) {
    const t = THEMES[id];
    assert.equal(t.id, id);
    for (const [k, v] of Object.entries(t)) {
      if (/^(sky|ground|line|sun)(Top|Mid|Horizon|Low|High|Hot|Bottom)$|^starColor$|^accent$/.test(k)) {
        assert.match(String(v), /^#[0-9a-f]{6}$/i, `${id}.${k}`);
      }
    }
  }
  assert.equal(THEMES.topo.contour, true);
  assert.equal(THEMES.aurora.aurora, true);
});

test("quality: software GL gets a lighter mesh and reduced render scale", () => {
  const soft = qualityFor(true, 2);
  const hard = qualityFor(false, 3);
  assert.ok(soft.half < hard.half && soft.rows < hard.rows);
  assert.ok(soft.scale < 1 && soft.bloom === false);
  assert.equal(hard.dpr, 2);
  assert.equal(hard.bloom, true);
  assert.equal(qualityFor(false, 0.5).dpr, 1);
  assert.equal(isSoftwareRenderer("ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)))"), true);
  assert.equal(isSoftwareRenderer("llvmpipe (LLVM 15)"), true);
  assert.equal(isSoftwareRenderer("ANGLE (NVIDIA GeForce RTX 4070)"), false);
  assert.equal(isSoftwareRenderer(null), false);
});

test("mic errors map to designed messages", () => {
  assert.match(micErrorMessage("NotAllowedError", true).title, /blocked/i);
  assert.match(micErrorMessage("NotFoundError", true).title, /no microphone/i);
  assert.match(micErrorMessage("NotReadableError", true).title, /busy/i);
  assert.match(micErrorMessage("SomethingElse", true).title, /could not be opened/i);
  assert.match(micErrorMessage("NotAllowedError", false).title, /secure/i);
  for (const n of ["NotAllowedError", "NotFoundError", "NotReadableError", undefined]) {
    const m = micErrorMessage(n, true);
    assert.ok(m.title.length > 0 && m.body.length > 20);
  }
});

test("fileProblem accepts audio and explains refusals", () => {
  assert.equal(fileProblem({ name: "a.mp3", size: 4_000_000, type: "audio/mpeg" }), null);
  assert.equal(fileProblem({ name: "b.flac", size: 4_000_000, type: "" }), null);
  assert.match(fileProblem({ name: "x.mp3", size: 0, type: "audio/mpeg" }) ?? "", /empty/i);
  assert.match(fileProblem({ name: "x.mp3", size: MAX_FILE_BYTES + 1, type: "audio/mpeg" }) ?? "", /MB/);
  assert.match(fileProblem({ name: "photo.png", size: 1000, type: "image/png" }) ?? "", /audio/i);
});
