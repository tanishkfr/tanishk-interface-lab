/**
 * Audio Terrain: the built-in generative piece as data. A four-bar loop in A minor, 96 BPM:
 * pad chords, a kick on every beat, offbeat hats and a sixteenth-note arpeggio that walks the chord.
 * Everything here is pure so the loop can be tested without an AudioContext.
 */

export const BPM = 96;
export const STEPS_PER_BAR = 16;
export const BARS = 4;
export const LOOP_STEPS = STEPS_PER_BAR * BARS;
/** Seconds per sixteenth note. */
export const STEP_SECONDS = 60 / BPM / 4;

export function midiToFreq(m: number): number {
  return 440 * Math.pow(2, (m - 69) / 12);
}

export interface Chord {
  name: string;
  /** Root as MIDI for the bass note. */
  root: number;
  /** Voicing for the pad, ascending MIDI notes. */
  pad: readonly number[];
  /** Notes the arpeggio walks, ascending MIDI notes. */
  arp: readonly number[];
}

/** Am9 - Fmaj7 - Cadd9 - Gsus2: warm, open, never resolves hard. */
export const CHORDS: readonly Chord[] = [
  { name: "Am9", root: 45, pad: [57, 60, 64, 67, 71], arp: [64, 67, 71, 74, 76, 74, 71, 67] },
  { name: "Fmaj7", root: 41, pad: [53, 57, 60, 64, 67], arp: [60, 64, 67, 69, 72, 69, 67, 64] },
  { name: "Cadd9", root: 48, pad: [55, 60, 64, 67, 71], arp: [64, 67, 71, 74, 72, 71, 67, 64] },
  { name: "Gsus2", root: 43, pad: [55, 57, 62, 66, 69], arp: [62, 67, 69, 74, 69, 67, 62, 59] },
];

/** Sixteenth-step gate for the arpeggio: 1 plays, 0 rests. One bar. */
export const ARP_PATTERN: readonly number[] = [1, 0, 1, 1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 0, 1];
/** Per-step accent for the arpeggio, 0..1. */
export const ARP_ACCENT: readonly number[] = [1, 0, 0.55, 0.7, 0, 0.6, 0.8, 0, 0.9, 0, 0.55, 0.7, 0, 0.6, 0, 0.8];

export interface StepEvents {
  step: number;
  bar: number;
  /** Index into CHORDS. */
  chord: number;
  /** True on the first step of a bar: the pad restarts here. */
  padStart: boolean;
  /** Kick strength 0..1, 0 for none. */
  kick: number;
  /** Hat strength 0..1, 0 for none. */
  hat: number;
  /** Open hat on the last offbeat of the bar. */
  hatOpen: boolean;
  /** Arpeggio note as MIDI, or null for a rest. */
  arp: number | null;
  arpAccent: number;
  /** Bass note MIDI on the downbeat and the "and" of 3, else null. */
  bass: number | null;
}

/** Everything that happens at absolute sixteenth step `n`. Loops every LOOP_STEPS. */
export function stepEvents(n: number): StepEvents {
  const i = ((n % LOOP_STEPS) + LOOP_STEPS) % LOOP_STEPS;
  const bar = Math.floor(i / STEPS_PER_BAR);
  const s = i % STEPS_PER_BAR;
  const chord = CHORDS[bar % CHORDS.length];
  const beat = s % 4 === 0;
  const kick = beat ? (s === 0 ? 1 : 0.82) : 0;
  const hat = s % 4 === 2 ? 0.7 : s % 2 === 1 ? 0.22 : 0;
  const hatOpen = s === 14 && bar % 2 === 1;
  const gate = ARP_PATTERN[s] === 1;
  // The arp walks the chord's eight notes, one per gated step, across the bar.
  let walk = 0;
  for (let k = 0; k < s; k++) if (ARP_PATTERN[k] === 1) walk++;
  const arp = gate ? chord.arp[walk % chord.arp.length] : null;
  const bass = s === 0 ? chord.root : s === 10 ? chord.root + 12 : null;
  return {
    step: s,
    bar,
    chord: bar % CHORDS.length,
    padStart: s === 0,
    kick,
    hat,
    hatOpen,
    arp,
    arpAccent: gate ? ARP_ACCENT[s] : 0,
    bass,
  };
}

/**
 * Scheduling helper for a lookahead scheduler. Given the next unscheduled step and its time,
 * returns the steps that fall before `horizon` (an audio-clock time) and the new cursor.
 */
export function scheduleSteps(
  nextStep: number,
  nextTime: number,
  horizon: number,
  stepSeconds = STEP_SECONDS,
): { events: { step: number; time: number }[]; nextStep: number; nextTime: number } {
  const events: { step: number; time: number }[] = [];
  let s = nextStep;
  let t = nextTime;
  // The cap stops a stalled tab from queueing minutes of music at once.
  let guard = 64;
  while (t < horizon && guard-- > 0) {
    events.push({ step: s, time: t });
    s++;
    t += stepSeconds;
  }
  return { events, nextStep: s, nextTime: t };
}
