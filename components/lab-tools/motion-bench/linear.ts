/**
 * CSS `linear()` easing generation and a parser used to prove the strings we
 * emit are well formed. Sampling is uniform in time; the first and last stops
 * are forced to exactly 0 and 1.
 */

export type LinearStop = { value: number; percent: number };

export function formatDecimal(n: number, digits = 4): string {
  if (!Number.isFinite(n)) return "0";
  const fixed = n.toFixed(digits);
  const trimmed = fixed.includes(".") ? fixed.replace(/0+$/, "").replace(/\.$/, "") : fixed;
  return trimmed === "-0" ? "0" : trimmed;
}

export function linearEasingAt(
  progress: (x: number) => number,
  stops = 64,
  digits = 4,
): string {
  const n = Math.max(2, Math.min(512, Math.round(stops)));
  const parts: string[] = [];
  for (let i = 0; i < n; i++) {
    const x = i / (n - 1);
    const raw = i === 0 ? 0 : i === n - 1 ? 1 : progress(x);
    const value = formatDecimal(Number.isFinite(raw) ? raw : 1, digits);
    const percent = formatDecimal(x * 100, 3);
    parts.push(`${value} ${percent}%`);
  }
  return `linear(${parts.join(", ")})`;
}

/**
 * Reads a `linear()` string back into stops. Throws on malformed input so the
 * tests can assert real validity rather than string prefix equality.
 */
export function parseLinearEasing(input: string): LinearStop[] {
  const text = input.trim();
  if (!/^linear\(/i.test(text) || !text.endsWith(")")) {
    throw new Error("Not a linear() easing");
  }
  const body = text.slice(text.indexOf("(") + 1, -1);
  const tokens = body
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (tokens.length < 2) throw new Error("linear() needs at least two stops");

  const numberRe = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i;
  const percentRe = /^[+-]?(?:\d+\.?\d*|\.\d+)%$/i;

  const parsed = tokens.map((token, index) => {
    const bits = token.split(/\s+/);
    if (bits.length > 2) throw new Error(`Bad linear() stop: ${token}`);
    if (!numberRe.test(bits[0])) throw new Error(`Bad linear() value: ${token}`);
    const value = Number(bits[0]);
    if (!Number.isFinite(value)) throw new Error(`Non-finite linear() value: ${token}`);
    let percent: number;
    if (bits[1]) {
      if (!percentRe.test(bits[1])) throw new Error(`Bad linear() percent: ${token}`);
      percent = Number(bits[1].slice(0, -1));
    } else {
      percent = (index / (tokens.length - 1)) * 100;
    }
    if (!Number.isFinite(percent)) throw new Error(`Non-finite linear() percent: ${token}`);
    return { value, percent };
  });

  for (let i = 1; i < parsed.length; i++) {
    if (parsed[i].percent < parsed[i - 1].percent - 1e-9) {
      throw new Error("linear() stops must not go backwards");
    }
  }
  return parsed;
}
