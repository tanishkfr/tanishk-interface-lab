/**
 * Audio Terrain: the built-in generative synth. Pure Web Audio, no samples. Builds a small graph
 * (pads, bass, kick, hats, arpeggio, a procedural reverb and a dotted delay) onto `out`, and runs
 * a lookahead scheduler over the sequence data in `sequence.ts`.
 */
import {
  CHORDS,
  STEP_SECONDS,
  STEPS_PER_BAR,
  midiToFreq,
  scheduleSteps,
  stepEvents,
} from "./sequence.ts";

export class GenerativeSynth {
  private timer: number | null = null;
  private nextStep = 0;
  private nextTime = 0;
  private padBus: GainNode;
  private drumBus: GainNode;
  private arpBus: GainNode;
  private noise: AudioBuffer;
  private nodes: AudioNode[] = [];
  private stopped = false;

  constructor(
    private readonly ctx: AudioContext,
    out: AudioNode,
  ) {
    const track = <T extends AudioNode>(n: T): T => {
      this.nodes.push(n);
      return n;
    };

    // Mix bus: gentle glue so the layers never clip.
    const glue = track(ctx.createDynamicsCompressor());
    glue.threshold.value = -16;
    glue.knee.value = 14;
    glue.ratio.value = 3;
    glue.attack.value = 0.008;
    glue.release.value = 0.22;
    glue.connect(out);

    // Procedural reverb: two seconds of decaying stereo noise.
    const verb = track(ctx.createConvolver());
    verb.buffer = this.impulse(2.4);
    const verbSend = track(ctx.createGain());
    verbSend.gain.value = 0.34;
    verb.connect(glue);

    this.padBus = track(ctx.createGain());
    this.padBus.gain.value = 1;
    this.padBus.connect(glue);
    this.padBus.connect(verbSend);
    verbSend.connect(verb);

    this.drumBus = track(ctx.createGain());
    this.drumBus.gain.value = 0.92;
    this.drumBus.connect(glue);

    // Arp: dry plus a dotted-eighth feedback delay that darkens as it repeats.
    this.arpBus = track(ctx.createGain());
    this.arpBus.gain.value = 0.9;
    this.arpBus.connect(glue);
    this.arpBus.connect(verbSend);
    const delay = track(ctx.createDelay(1.5));
    delay.delayTime.value = STEP_SECONDS * 3;
    const fb = track(ctx.createGain());
    fb.gain.value = 0.36;
    const tone = track(ctx.createBiquadFilter());
    tone.type = "lowpass";
    tone.frequency.value = 2400;
    const wet = track(ctx.createGain());
    wet.gain.value = 0.42;
    this.arpBus.connect(delay);
    delay.connect(tone);
    tone.connect(fb);
    fb.connect(delay);
    tone.connect(wet);
    wet.connect(glue);
    wet.connect(verbSend);

    // One second of white noise, shared by every hat.
    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    let seed = 22695477;
    for (let i = 0; i < d.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      d[i] = (seed / 0xffffffff) * 2 - 1;
    }
  }

  start() {
    if (this.timer !== null) return;
    this.nextStep = 0;
    this.nextTime = this.ctx.currentTime + 0.12;
    const tick = () => {
      if (this.stopped) return;
      const ahead = document.hidden ? 1.6 : 0.32;
      const res = scheduleSteps(this.nextStep, this.nextTime, this.ctx.currentTime + ahead);
      for (const e of res.events) this.play(e.step, e.time);
      this.nextStep = res.nextStep;
      this.nextTime = res.nextTime;
    };
    tick();
    this.timer = window.setInterval(tick, 25);
  }

  /** Stops scheduling and disconnects the graph. Notes already queued fade with the context close. */
  stop() {
    this.stopped = true;
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
    for (const n of this.nodes) {
      try {
        n.disconnect();
      } catch {}
    }
    this.nodes.length = 0;
  }

  private impulse(seconds: number): AudioBuffer {
    const rate = this.ctx.sampleRate;
    const len = Math.floor(rate * seconds);
    const buf = this.ctx.createBuffer(2, len, rate);
    let seed = 987654321;
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const n = (seed / 0xffffffff) * 2 - 1;
        const x = i / len;
        // Fast early decay, long soft tail.
        d[i] = n * Math.pow(1 - x, 2.6) * (0.35 + 0.65 * Math.exp(-x * 4));
      }
    }
    return buf;
  }

  private play(step: number, t: number) {
    const e = stepEvents(step);
    const chord = CHORDS[e.chord];
    if (e.padStart) this.pad(chord.pad, t, STEP_SECONDS * STEPS_PER_BAR);
    if (e.bass !== null) this.bass(e.bass, t, e.step === 0 ? 0.36 : 0.22);
    if (e.kick > 0) this.kick(t, e.kick);
    if (e.hat > 0) this.hat(t, e.hat, false);
    if (e.hatOpen) this.hat(t, 0.5, true);
    if (e.arp !== null) this.arp(e.arp, t, e.arpAccent);
  }

  private pad(notes: readonly number[], t: number, len: number) {
    const ctx = this.ctx;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.Q.value = 0.5;
    filter.frequency.setValueAtTime(380, t);
    filter.frequency.linearRampToValueAtTime(1500, t + len * 0.55);
    filter.frequency.linearRampToValueAtTime(700, t + len + 0.9);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(0.07, t + 0.7);
    env.gain.setValueAtTime(0.07, t + len - 0.2);
    env.gain.linearRampToValueAtTime(0.0001, t + len + 1.1);
    filter.connect(env);
    env.connect(this.padBus);
    const end = t + len + 1.2;
    notes.forEach((m, i) => {
      for (const cents of [-8, 8]) {
        const o = ctx.createOscillator();
        o.type = "sawtooth";
        o.frequency.value = midiToFreq(m);
        o.detune.value = cents + (i % 2 ? 2 : -2);
        const g = ctx.createGain();
        g.gain.value = 0.2;
        o.connect(g);
        g.connect(filter);
        o.start(t);
        o.stop(end);
        o.onended = () => {
          o.disconnect();
          g.disconnect();
        };
      }
    });
    // Disconnect the shared filter and envelope once the voices are gone.
    window.setTimeout(
      () => {
        try {
          filter.disconnect();
          env.disconnect();
        } catch {}
      },
      Math.max(0, (end - ctx.currentTime) * 1000) + 300,
    );
  }

  private bass(m: number, t: number, level: number) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = "triangle";
    o.frequency.value = midiToFreq(m);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(level, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
    o.connect(g);
    g.connect(this.drumBus);
    o.start(t);
    o.stop(t + 1);
    o.onended = () => {
      o.disconnect();
      g.disconnect();
    };
  }

  private kick(t: number, strength: number) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = "sine";
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(44, t + 0.11);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.95 * strength, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
    o.connect(g);
    g.connect(this.drumBus);
    o.start(t);
    o.stop(t + 0.45);
    o.onended = () => {
      o.disconnect();
      g.disconnect();
    };
    // Sidechain-style duck on the pads: the kick pushes them aside, then they swell back.
    const p = this.padBus.gain;
    p.setTargetAtTime(0.5, t, 0.004);
    p.setTargetAtTime(1, t + 0.05, 0.16);
  }

  private hat(t: number, strength: number, open: boolean) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = open ? 6200 : 8200;
    const g = ctx.createGain();
    const dur = open ? 0.26 : 0.045;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.1 * strength, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(hp);
    hp.connect(g);
    g.connect(this.drumBus);
    src.start(t, (t * 7.31) % 0.7);
    src.stop(t + dur + 0.02);
    src.onended = () => {
      src.disconnect();
      hp.disconnect();
      g.disconnect();
    };
  }

  private arp(m: number, t: number, accent: number) {
    const ctx = this.ctx;
    const f = midiToFreq(m);
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.Q.value = 2.2;
    lp.frequency.setValueAtTime(3600, t);
    lp.frequency.exponentialRampToValueAtTime(700, t + 0.22);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.1 * (0.45 + 0.55 * accent), t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    lp.connect(g);
    g.connect(this.arpBus);
    const a = ctx.createOscillator();
    a.type = "sawtooth";
    a.frequency.value = f;
    const b = ctx.createOscillator();
    b.type = "square";
    b.frequency.value = f;
    b.detune.value = 6;
    const gb = ctx.createGain();
    gb.gain.value = 0.35;
    a.connect(lp);
    b.connect(gb);
    gb.connect(lp);
    a.start(t);
    b.start(t);
    a.stop(t + 0.34);
    b.stop(t + 0.34);
    a.onended = () => {
      a.disconnect();
      b.disconnect();
      gb.disconnect();
      lp.disconnect();
      g.disconnect();
    };
  }
}
