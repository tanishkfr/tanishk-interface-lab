/**
 * Audio Terrain: the audio rig. Owns the AudioContext, the analyser and whichever source is live
 * (synth, microphone, file), and tears all of it down on stop and on unmount.
 */
import { GenerativeSynth } from "./synth.ts";
import { fileProblem, micErrorMessage, type SourceId } from "./themes.ts";

export class RigError extends Error {
  constructor(
    readonly title: string,
    readonly body: string,
  ) {
    super(title);
  }
}

type Ctor = typeof AudioContext;

function contextClass(): Ctor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { AudioContext?: Ctor; webkitAudioContext?: Ctor };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

export class AudioRig {
  source: SourceId | null = null;
  fileName = "";
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private master: GainNode | null = null;
  private fft: Uint8Array<ArrayBuffer> | null = null;
  private synth: GenerativeSynth | null = null;
  private stream: MediaStream | null = null;
  private element: HTMLAudioElement | null = null;
  private url: string | null = null;
  private volume = 0.7;
  private token = 0;
  /** Called when a live source ends on its own (device unplugged, file failed mid-play). */
  onEnded: ((message: string) => void) | null = null;

  get active(): boolean {
    return this.source !== null;
  }

  get sampleRate(): number {
    return this.ctx?.sampleRate ?? 44100;
  }

  /** Latest FFT bytes, or null when nothing is playing. The buffer is reused between calls. */
  read(): Uint8Array | null {
    if (!this.analyser || !this.fft || !this.ctx || this.ctx.state === "closed") return null;
    this.analyser.getByteFrequencyData(this.fft);
    return this.fft;
  }

  setVolume(v: number) {
    this.volume = v;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.03);
  }

  private open(): AudioContext {
    const Ctx = contextClass();
    if (!Ctx) throw new RigError("Web Audio is not available.", "This browser cannot play or analyse sound. Try a current Chrome, Edge, Firefox or Safari.");
    const ctx = new Ctx();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = 0.25;
    analyser.minDecibels = -88;
    analyser.maxDecibels = -20;
    const master = ctx.createGain();
    master.gain.value = this.volume;
    master.connect(ctx.destination);
    this.ctx = ctx;
    this.analyser = analyser;
    this.master = master;
    this.fft = new Uint8Array(analyser.frequencyBinCount);
    return ctx;
  }

  /** Tap point: everything audible goes through `bus`, which feeds the analyser and the volume. */
  private bus(): GainNode {
    const ctx = this.ctx!;
    const bus = ctx.createGain();
    bus.connect(this.analyser!);
    bus.connect(this.master!);
    return bus;
  }

  async startSynth(volume: number): Promise<void> {
    this.stop();
    this.volume = volume;
    const my = ++this.token;
    const ctx = this.open();
    await ctx.resume().catch(() => {});
    if (my !== this.token) return;
    const bus = this.bus();
    const synth = new GenerativeSynth(ctx, bus);
    this.synth = synth;
    this.source = "synth";
    synth.start();
  }

  async startMic(): Promise<void> {
    this.stop();
    const my = ++this.token;
    const secure = typeof window !== "undefined" && window.isSecureContext !== false;
    if (!secure) {
      const m = micErrorMessage(undefined, false);
      throw new RigError(m.title, m.body);
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new RigError("This browser cannot open a microphone.", "Use the built-in synth or drop in an audio file instead.");
    }
    const ctx = this.open();
    ctx.resume().catch(() => {});
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
    } catch (err) {
      this.teardown();
      const m = micErrorMessage((err as DOMException)?.name, true);
      throw new RigError(m.title, m.body);
    }
    if (my !== this.token) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }
    this.stream = stream;
    for (const track of stream.getAudioTracks()) {
      track.addEventListener("ended", () => {
        if (this.stream !== stream) return;
        this.stop();
        this.onEnded?.("The microphone disconnected.");
      });
    }
    // The mic feeds the analyser only. It is never routed to the speakers, so it cannot feed back.
    const src = ctx.createMediaStreamSource(stream);
    src.connect(this.analyser!);
    this.source = "mic";
  }

  async startFile(file: File, volume: number): Promise<void> {
    const problem = fileProblem(file);
    if (problem) throw new RigError("That file cannot be played.", problem);
    this.stop();
    this.volume = volume;
    const my = ++this.token;
    const ctx = this.open();
    ctx.resume().catch(() => {});
    const url = URL.createObjectURL(file);
    const el = new Audio();
    el.preload = "auto";
    el.loop = true;
    this.url = url;
    this.element = el;
    const ready = new Promise<void>((resolve, reject) => {
      const done = (ok: boolean) => {
        window.clearTimeout(timer);
        el.removeEventListener("canplay", onOk);
        el.removeEventListener("error", onBad);
        if (ok) resolve();
        else reject(new Error("decode"));
      };
      const onOk = () => done(true);
      const onBad = () => done(false);
      const timer = window.setTimeout(() => done(false), 15000);
      el.addEventListener("canplay", onOk);
      el.addEventListener("error", onBad);
    });
    el.src = url;
    try {
      await ready;
    } catch {
      this.teardown();
      throw new RigError(
        "The browser could not read that file.",
        "It may be damaged or in a format this browser does not decode. Try an mp3, wav, ogg or m4a.",
      );
    }
    if (my !== this.token) return;
    const src = ctx.createMediaElementSource(el);
    src.connect(this.bus());
    el.addEventListener("error", () => {
      if (this.element !== el) return;
      this.stop();
      this.onEnded?.("The file stopped playing.");
    });
    try {
      await el.play();
    } catch {
      this.teardown();
      throw new RigError("The browser blocked playback.", "Press Play again to start the file.");
    }
    if (my !== this.token) return;
    this.fileName = file.name;
    this.source = "file";
  }

  /** Stops whatever is playing and releases the context, tracks and object URLs. Safe to call twice. */
  stop() {
    this.token++;
    this.teardown();
  }

  private teardown() {
    this.synth?.stop();
    this.synth = null;
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.element) {
      const el = this.element;
      this.element = null;
      el.pause();
      el.removeAttribute("src");
      el.load();
    }
    if (this.url) {
      URL.revokeObjectURL(this.url);
      this.url = null;
    }
    try {
      this.analyser?.disconnect();
      this.master?.disconnect();
    } catch {}
    const ctx = this.ctx;
    this.ctx = null;
    this.analyser = null;
    this.master = null;
    this.fft = null;
    this.source = null;
    this.fileName = "";
    if (ctx && ctx.state !== "closed") ctx.close().catch(() => {});
  }

  dispose() {
    this.onEnded = null;
    this.stop();
  }
}
