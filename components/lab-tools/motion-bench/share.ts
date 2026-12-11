/**
 * Share links travel in the URL hash so nothing is sent to a server. The
 * format is a short query string with a version marker; decoding clamps every
 * number and ignores anything unknown.
 */
import {
  BENCHES,
  DEFAULT_SETTINGS,
  isBenchId,
  isCurveMode,
  normalizeSettings,
  type BenchId,
  type CurveSettings,
} from "./model.ts";

export type ShareState = { settings: CurveSettings; bench: BenchId };

export const DEFAULT_BENCH: BenchId = BENCHES[0].id;

export function encodeShare(state: ShareState): string {
  const s = normalizeSettings(state.settings);
  const q = new URLSearchParams();
  q.set("mb", "1");
  q.set("m", s.mode);
  q.set("b", isBenchId(state.bench) ? state.bench : DEFAULT_BENCH);
  q.set("d", String(s.durationMs));
  q.set("x1", String(s.bezier.x1));
  q.set("y1", String(s.bezier.y1));
  q.set("x2", String(s.bezier.x2));
  q.set("y2", String(s.bezier.y2));
  q.set("k", String(s.spring.stiffness));
  q.set("c", String(s.spring.damping));
  q.set("mass", String(s.spring.mass));
  q.set("iv", String(s.spring.velocity));
  q.set("r", String(s.perceptual.response));
  q.set("bo", String(s.perceptual.bounce));
  return `#${q.toString()}`;
}

export function decodeShare(hash: string): ShareState | null {
  const raw = hash.trim().replace(/^#/, "");
  if (!raw) return null;
  let q: URLSearchParams;
  try {
    q = new URLSearchParams(raw);
  } catch {
    return null;
  }
  if (q.get("mb") !== "1") return null;
  const mode = q.get("m");
  if (!isCurveMode(mode)) return null;

  const num = (key: string, fallback: number): number | null => {
    const value = q.get(key);
    if (value === null) return fallback;
    if (!value.trim()) return null;
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  };

  const d = num("d", DEFAULT_SETTINGS.durationMs);
  const x1 = num("x1", DEFAULT_SETTINGS.bezier.x1);
  const y1 = num("y1", DEFAULT_SETTINGS.bezier.y1);
  const x2 = num("x2", DEFAULT_SETTINGS.bezier.x2);
  const y2 = num("y2", DEFAULT_SETTINGS.bezier.y2);
  const k = num("k", DEFAULT_SETTINGS.spring.stiffness);
  const c = num("c", DEFAULT_SETTINGS.spring.damping);
  const mass = num("mass", DEFAULT_SETTINGS.spring.mass);
  const iv = num("iv", DEFAULT_SETTINGS.spring.velocity);
  const r = num("r", DEFAULT_SETTINGS.perceptual.response);
  const bo = num("bo", DEFAULT_SETTINGS.perceptual.bounce);

  if (
    [d, x1, y1, x2, y2, k, c, mass, iv, r, bo].some((n) => n === null)
  ) {
    return null;
  }

  const benchRaw = q.get("b");
  return {
    settings: normalizeSettings({
      mode,
      durationMs: d as number,
      bezier: {
        x1: x1 as number,
        y1: y1 as number,
        x2: x2 as number,
        y2: y2 as number,
      },
      spring: {
        stiffness: k as number,
        damping: c as number,
        mass: mass as number,
        velocity: iv as number,
      },
      perceptual: { response: r as number, bounce: bo as number },
    }),
    bench: isBenchId(benchRaw) ? benchRaw : DEFAULT_BENCH,
  };
}
