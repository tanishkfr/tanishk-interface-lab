/**
 * A small, self-contained GIF89a encoder: palette quantisation, LZW and block
 * packaging. Pure enough to run (and be decoded) under node:test.
 *
 * Frames are RGB byte arrays (3 bytes per pixel) at the GIF's pixel size. The
 * encoder builds one adaptive palette for the whole animation, quantises every
 * frame against it and writes a looping GIF89a with a per-frame delay.
 */

/** A packed GIF palette plus the number of bits used for its indices. */
export interface GifPalette {
  /** 3 bytes per entry, padded to 2^bits entries. */
  colors: Uint8Array;
  /** Index bits; the global colour table has 2^bits entries. */
  bits: number;
}

class BitSink {
  private bytes: number[] = [];
  private cur = 0;
  private bits = 0;

  code(value: number, size: number) {
    this.cur |= value << this.bits;
    this.bits += size;
    while (this.bits >= 8) {
      this.bytes.push(this.cur & 0xff);
      this.cur >>>= 8;
      this.bits -= 8;
    }
  }

  finish(): Uint8Array {
    if (this.bits > 0) this.bytes.push(this.cur & 0xff);
    return Uint8Array.from(this.bytes);
  }
}

/** GIF-flavoured LZW (LSB-first codes, clear/EOI, max 12-bit codes). */
export function lzwEncode(indices: Uint8Array, minCodeSize: number): Uint8Array {
  const min = Math.max(2, minCodeSize);
  const clear = 1 << min;
  const eoi = clear + 1;
  const sink = new BitSink();
  let size = min + 1;
  let next = eoi + 1;
  let dict = new Map<number, number>();
  sink.code(clear, size);
  if (indices.length === 0) {
    sink.code(eoi, size);
    return sink.finish();
  }
  let prefix = indices[0];
  for (let i = 1; i < indices.length; i++) {
    const k = indices[i];
    const key = (prefix << 8) | k;
    const hit = dict.get(key);
    if (hit !== undefined) {
      prefix = hit;
      continue;
    }
    sink.code(prefix, size);
    if (next < 4096) {
      dict.set(key, next++);
      // The decoder is one entry behind the encoder, so the size grows one
      // code later than the naive `next === 1 << size` rule.
      if (next > 1 << size && size < 12) size++;
    } else {
      sink.code(clear, size);
      dict = new Map();
      size = min + 1;
      next = eoi + 1;
    }
    prefix = k;
  }
  sink.code(prefix, size);
  sink.code(eoi, size);
  return sink.finish();
}

/** Decoder used to prove the encoder round-trips. Mirrors the GIF code-size rules. */
export function lzwDecode(data: Uint8Array, minCodeSize: number): Uint8Array {
  const min = Math.max(2, minCodeSize);
  const clear = 1 << min;
  const eoi = clear + 1;
  let size = min + 1;
  let next = eoi + 1;
  let dict: number[][] = [];
  const reset = () => {
    dict = [];
    for (let i = 0; i < clear; i++) dict[i] = [i];
    size = min + 1;
    next = eoi + 1;
  };
  reset();
  const out: number[] = [];
  let bit = 0;
  const read = (): number => {
    let v = 0;
    for (let i = 0; i < size; i++) {
      const byte = data[bit >> 3] ?? 0;
      v |= ((byte >> (bit & 7)) & 1) << i;
      bit++;
    }
    return v;
  };
  let prev = -1;
  for (;;) {
    if ((bit >> 3) >= data.length) break;
    const code = read();
    if (code === clear) {
      reset();
      prev = -1;
      continue;
    }
    if (code === eoi) break;
    if (prev === -1) {
      if (code >= next) break;
      for (const v of dict[code]) out.push(v);
      prev = code;
      continue;
    }
    let entry: number[];
    if (code < next) {
      entry = dict[code];
    } else if (code === next) {
      const p = dict[prev];
      entry = [...p, p[0]];
    } else {
      break;
    }
    for (const v of entry) out.push(v);
    const p = dict[prev];
    if (next < 4096) {
      dict[next++] = [...p, entry[0]];
      if (next === 1 << size && size < 12) size++;
    }
    prev = code;
  }
  return Uint8Array.from(out);
}

interface Bucket {
  index: number;
  count: number;
  r: number;
  g: number;
  b: number;
}

/**
 * Adaptive palette: exact colours when the image has 256 or fewer, otherwise a
 * weighted median cut over 5-bit RGB buckets.
 */
export function buildPalette(frames: readonly Uint8Array[], maxColors = 256): GifPalette {
  const counts = new Uint32Array(32768);
  const sums = new Float64Array(32768 * 3);
  for (const frame of frames) {
    for (let i = 0; i + 2 < frame.length; i += 3) {
      const r = frame[i];
      const g = frame[i + 1];
      const b = frame[i + 2];
      const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
      counts[key]++;
      sums[key * 3] += r;
      sums[key * 3 + 1] += g;
      sums[key * 3 + 2] += b;
    }
  }
  const buckets: Bucket[] = [];
  for (let i = 0; i < 32768; i++) {
    const n = counts[i];
    if (n === 0) continue;
    buckets.push({
      index: i,
      count: n,
      r: sums[i * 3] / n,
      g: sums[i * 3 + 1] / n,
      b: sums[i * 3 + 2] / n,
    });
  }
  let picked: RGBLike[];
  if (buckets.length <= maxColors) {
    picked = buckets.map((b) => [b.r, b.g, b.b] as RGBLike);
  } else {
    picked = medianCut(buckets, maxColors);
  }
  if (picked.length === 0) picked = [[0, 0, 0]];
  let bits = 1;
  while (1 << bits < picked.length) bits++;
  bits = Math.max(2, bits);
  const colors = new Uint8Array((1 << bits) * 3);
  picked.forEach((c, i) => {
    colors[i * 3] = Math.round(c[0]);
    colors[i * 3 + 1] = Math.round(c[1]);
    colors[i * 3 + 2] = Math.round(c[2]);
  });
  return { colors, bits };
}

type RGBLike = [number, number, number];

function medianCut(buckets: Bucket[], maxColors: number): RGBLike[] {
  interface Box {
    from: number;
    to: number;
    count: number;
    range: number;
    channel: 0 | 1 | 2;
  }
  const measure = (from: number, to: number): Box => {
    let rmin = 255;
    let rmax = 0;
    let gmin = 255;
    let gmax = 0;
    let bmin = 255;
    let bmax = 0;
    let count = 0;
    for (let i = from; i < to; i++) {
      const b = buckets[i];
      rmin = Math.min(rmin, b.r);
      rmax = Math.max(rmax, b.r);
      gmin = Math.min(gmin, b.g);
      gmax = Math.max(gmax, b.g);
      bmin = Math.min(bmin, b.b);
      bmax = Math.max(bmax, b.b);
      count += b.count;
    }
    const dr = rmax - rmin;
    const dg = gmax - gmin;
    const db = bmax - bmin;
    const channel: 0 | 1 | 2 = dr >= dg && dr >= db ? 0 : dg >= db ? 1 : 2;
    return { from, to, count, range: Math.max(dr, dg, db), channel };
  };
  const boxes: Box[] = [measure(0, buckets.length)];
  while (boxes.length < maxColors) {
    let best = -1;
    let bestScore = 0;
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      const score = b.to - b.from > 1 ? b.range : 0;
      if (score > bestScore) {
        bestScore = score;
        best = i;
      }
    }
    if (best < 0) break;
    const box = boxes[best];
    const ch = box.channel;
    const slice = buckets.slice(box.from, box.to);
    slice.sort((a, b) => (ch === 0 ? a.r - b.r : ch === 1 ? a.g - b.g : a.b - b.b));
    buckets.splice(box.from, slice.length, ...slice);
    const half = box.count / 2;
    let acc = 0;
    let cut = box.from;
    for (let i = box.from; i < box.to - 1; i++) {
      acc += buckets[i].count;
      if (acc >= half) {
        cut = i + 1;
        break;
      }
    }
    if (cut <= box.from) cut = box.from + 1;
    if (cut >= box.to) cut = box.to - 1;
    boxes.splice(best, 1, measure(box.from, cut), measure(cut, box.to));
  }
  return boxes.map((box) => {
    let r = 0;
    let g = 0;
    let b = 0;
    let n = 0;
    for (let i = box.from; i < box.to; i++) {
      const bkt = buckets[i];
      r += bkt.r * bkt.count;
      g += bkt.g * bkt.count;
      b += bkt.b * bkt.count;
      n += bkt.count;
    }
    return n > 0 ? [r / n, g / n, b / n] : [0, 0, 0];
  });
}

/** 32³ nearest-colour lookup so quantising a long animation stays linear. */
export function paletteLookup(palette: GifPalette): Uint8Array {
  const lut = new Uint8Array(32768);
  const colors = palette.colors;
  const n = 1 << palette.bits;
  for (let key = 0; key < 32768; key++) {
    const r = ((key >> 10) & 31) * 8 + 4;
    const g = ((key >> 5) & 31) * 8 + 4;
    const b = (key & 31) * 8 + 4;
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < n; i++) {
      const dr = r - colors[i * 3];
      const dg = g - colors[i * 3 + 1];
      const db = b - colors[i * 3 + 2];
      const d = dr * dr + dg * dg + db * db;
      if (d < bestD) {
        bestD = d;
        best = i;
        if (d === 0) break;
      }
    }
    lut[key] = best;
  }
  return lut;
}

export function quantizeFrame(frame: Uint8Array, lut: Uint8Array): Uint8Array {
  const out = new Uint8Array(frame.length / 3);
  for (let i = 0, p = 0; i + 2 < frame.length; i += 3, p++) {
    out[p] = lut[((frame[i] >> 3) << 10) | ((frame[i + 1] >> 3) << 5) | (frame[i + 2] >> 3)];
  }
  return out;
}

export interface GifOptions {
  width: number;
  height: number;
  frames: readonly Uint8Array[];
  palette: GifPalette;
  /** Frame delay in hundredths of a second (8 = 12.5 fps). */
  delayCs?: number;
  /** 0 loops forever; -1 writes no loop extension. */
  loop?: number;
}

export function encodeGif(opts: GifOptions): Uint8Array {
  const { width, height, frames, palette, delayCs = 8, loop = 0 } = opts;
  const out: number[] = [];
  const u16 = (n: number) => {
    out.push(n & 0xff, (n >> 8) & 0xff);
  };
  const bytes = (arr: Uint8Array) => {
    for (let i = 0; i < arr.length; i++) out.push(arr[i]);
  };

  bytes(Uint8Array.from([0x47, 0x49, 0x46, 0x38, 0x39, 0x61])); // GIF89a
  u16(width);
  u16(height);
  out.push(0xf0 | (palette.bits - 1), 0, 0); // GCT, colour resolution 8, 2^bits entries
  bytes(palette.colors);

  if (loop >= 0) {
    out.push(0x21, 0xff, 0x0b);
    bytes(new TextEncoder().encode("NETSCAPE2.0"));
    out.push(0x03, 0x01);
    u16(loop);
    out.push(0x00);
  }

  const lut = paletteLookup(palette);
  const minCode = Math.max(2, palette.bits);
  for (const frame of frames) {
    // Graphic control: keep the previous frame, delay, no transparency.
    out.push(0x21, 0xf9, 0x04, 0x04);
    u16(delayCs);
    out.push(0x00, 0x00);
    // Image descriptor: full frame, no local table, not interlaced.
    out.push(0x2c);
    u16(0);
    u16(0);
    u16(width);
    u16(height);
    out.push(0x00);
    out.push(minCode);
    const data = lzwEncode(quantizeFrame(frame, lut), minCode);
    for (let i = 0; i < data.length; i += 255) {
      const chunk = data.subarray(i, Math.min(i + 255, data.length));
      out.push(chunk.length);
      bytes(chunk);
    }
    out.push(0x00);
  }
  out.push(0x3b); // trailer
  return Uint8Array.from(out);
}

/** Minimal GIF reader for tests and diagnostics. */
export interface ParsedGif {
  width: number;
  height: number;
  frames: { indices: Uint8Array; minCodeSize: number; delayCs: number }[];
}

export function parseGif(data: Uint8Array): ParsedGif {
  const ascii = (start: number, n: number) =>
    String.fromCharCode(...data.subarray(start, start + n));
  if (ascii(0, 6) !== "GIF89a") throw new Error("Not a GIF89a file");
  const width = data[6] | (data[7] << 8);
  const height = data[8] | (data[9] << 8);
  const packed = data[10];
  let p = 13;
  if (packed & 0x80) p += 3 * (1 << ((packed & 7) + 1));
  let delayCs = 0;
  const frames: ParsedGif["frames"] = [];
  while (p < data.length) {
    const block = data[p++];
    if (block === 0x3b) break;
    if (block === 0x21) {
      const label = data[p++];
      if (label === 0xf9 && data[p] === 0x04) {
        delayCs = data[p + 2] | (data[p + 3] << 8);
      }
      while (p < data.length) {
        const size = data[p++];
        if (size === 0) break;
        p += size;
      }
      continue;
    }
    if (block === 0x2c) {
      p += 8; // left, top, width, height (full-frame by construction)
      const flags = data[p++];
      if (flags & 0x80) p += 3 * (1 << ((flags & 7) + 1));
      const minCodeSize = data[p++];
      const chunks: Uint8Array[] = [];
      let total = 0;
      while (p < data.length) {
        const size = data[p++];
        if (size === 0) break;
        chunks.push(data.subarray(p, p + size));
        total += size;
        p += size;
      }
      const packedData = new Uint8Array(total);
      let o = 0;
      for (const c of chunks) {
        packedData.set(c, o);
        o += c.length;
      }
      frames.push({ indices: lzwDecode(packedData, minCodeSize), minCodeSize, delayCs });
      continue;
    }
    throw new Error(`Unknown GIF block 0x${block.toString(16)} at ${p - 1}`);
  }
  return { width, height, frames };
}
