/**
 * A minimal GIF89a writer for Kinetic Type.
 *
 * It is deliberately small: one global colour table, full frames, a Netscape
 * loop block and an LZW stream written by hand. The only inputs it needs are
 * indexed pixels, so the quantizer lives here too (median cut + ordered
 * dithering). No dependency, no worker, no canvas knowledge.
 */

export interface GifFrame {
  indices: Uint8Array;
  /** Delay in hundredths of a second; 8 is 12.5fps. */
  delayCs: number;
}

export interface GifOptions {
  width: number;
  height: number;
  /** Flat RGB triples, e.g. [255, 121, 91, ...]. */
  palette: number[];
  frames: GifFrame[];
  /** 0 loops forever. */
  loop?: number;
}

const ascii = (writer: ByteWriter, text: string) => {
  for (let i = 0; i < text.length; i++) writer.push(text.charCodeAt(i));
};

class ByteWriter {
  private data = new Uint8Array(1 << 16);
  private length = 0;

  push(byte: number) {
    if (this.length === this.data.length) {
      const next = new Uint8Array(this.data.length * 2);
      next.set(this.data);
      this.data = next;
    }
    this.data[this.length++] = byte & 0xff;
  }

  u16(value: number) {
    this.push(value & 0xff);
    this.push((value >> 8) & 0xff);
  }

  text(value: string) {
    ascii(this, value);
  }

  bytes(values: Uint8Array) {
    for (let i = 0; i < values.length; i++) this.push(values[i]);
  }

  finish(): Uint8Array {
    return this.data.slice(0, this.length);
  }
}

export const GIF_HEADER = "GIF89a";
export const GIF_TRAILER = 0x3b;

const powerOfTwo = (value: number) => {
  let size = 2;
  while (size < value) size <<= 1;
  return Math.min(256, size);
};

export function paletteEntries(palette: number[]): number {
  return Math.max(1, Math.floor(palette.length / 3));
}

export function encodeGif({ width, height, palette, frames, loop = 0 }: GifOptions): Uint8Array {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const entries = paletteEntries(palette);
  const tableSize = powerOfTwo(entries);
  const tableBits = Math.log2(tableSize);
  const minCodeSize = Math.max(2, tableBits);
  const writer = new ByteWriter();

  writer.text(GIF_HEADER);
  writer.u16(w);
  writer.u16(h);
  // Global colour table present, 8-bit source colour, table size exponent.
  writer.push(0x80 | 0x70 | (tableBits - 1));
  writer.push(0);
  writer.push(0);
  for (let i = 0; i < tableSize; i++) {
    const base = i * 3;
    writer.push(palette[base] ?? 0);
    writer.push(palette[base + 1] ?? 0);
    writer.push(palette[base + 2] ?? 0);
  }

  if (frames.length > 1) {
    writer.push(0x21);
    writer.push(0xff);
    writer.push(0x0b);
    writer.text("NETSCAPE2.0");
    writer.push(0x03);
    writer.push(0x01);
    writer.u16(loop);
    writer.push(0x00);
  }

  for (const frame of frames) {
    writer.push(0x21);
    writer.push(0xf9);
    writer.push(0x04);
    // Disposal 1 (leave in place), no transparency, no user input.
    writer.push(0x04);
    writer.u16(Math.max(1, Math.round(frame.delayCs)));
    writer.push(0);
    writer.push(0x00);

    writer.push(0x2c);
    writer.u16(0);
    writer.u16(0);
    writer.u16(w);
    writer.u16(h);
    writer.push(0x00);

    writer.push(minCodeSize);
    const compressed = lzwEncode(frame.indices, minCodeSize);
    for (let offset = 0; offset < compressed.length; offset += 255) {
      const end = Math.min(compressed.length, offset + 255);
      writer.push(end - offset);
      for (let i = offset; i < end; i++) writer.push(compressed[i]);
    }
    writer.push(0x00);
  }

  writer.push(GIF_TRAILER);
  return writer.finish();
}

/**
 * LZW as specified for GIF: variable code width from minCodeSize+1 up to 12
 * bits, clear and end codes, LSB-first packing. Returns the raw code bytes
 * (before the 255-byte sub-block framing).
 */
export function lzwEncode(indices: Uint8Array, minCodeSize: number): Uint8Array {
  const min = Math.max(2, Math.min(8, Math.round(minCodeSize)));
  const clear = 1 << min;
  const end = clear + 1;
  const output: number[] = [];
  let bitBuffer = 0;
  let bitCount = 0;
  let codeSize = min + 1;
  let next = end + 1;
  let dictionary = new Map<number, number>();

  const emit = (code: number) => {
    bitBuffer |= code << bitCount;
    bitCount += codeSize;
    while (bitCount >= 8) {
      output.push(bitBuffer & 0xff);
      bitBuffer >>>= 8;
      bitCount -= 8;
    }
    // GIF increments the code width after packing the code that filled the
    // current table, so the decoder (which is one entry behind) stays in step.
    if (next >= 1 << codeSize && codeSize < 12) codeSize += 1;
  };

  const reset = () => {
    dictionary = new Map<number, number>();
    codeSize = min + 1;
    next = end + 1;
  };

  emit(clear);
  if (indices.length === 0) {
    emit(end);
  } else {
    let prefix = indices[0];
    for (let i = 1; i < indices.length; i++) {
      const symbol = indices[i];
      const key = (prefix << 8) | symbol;
      const found = dictionary.get(key);
      if (found !== undefined) {
        prefix = found;
        continue;
      }
      emit(prefix);
      if (next < 4096) {
        dictionary.set(key, next);
        next += 1;
      } else {
        emit(clear);
        reset();
      }
      prefix = symbol;
    }
    emit(prefix);
    emit(end);
  }
  if (bitCount > 0) output.push(bitBuffer & 0xff);
  return Uint8Array.from(output);
}

/** Decoder used by tests to prove the stream round-trips. */
export function lzwDecode(data: Uint8Array, minCodeSize: number): Uint8Array {
  const min = Math.max(2, Math.min(8, Math.round(minCodeSize)));
  const clear = 1 << min;
  const end = clear + 1;
  const output: number[] = [];
  let dictionary: number[][] = [];
  let codeSize = min + 1;
  let next = end + 1;
  let bitPos = 0;

  const reset = () => {
    dictionary = new Array(clear + 2);
    for (let i = 0; i < clear; i++) dictionary[i] = [i];
    dictionary[clear] = [];
    dictionary[end] = [];
    codeSize = min + 1;
    next = end + 1;
  };
  const readCode = () => {
    if (bitPos + codeSize > data.length * 8) return -1;
    let code = 0;
    for (let bit = 0; bit < codeSize; bit++) {
      const byte = data[bitPos >> 3];
      code |= ((byte >> (bitPos & 7)) & 1) << bit;
      bitPos += 1;
    }
    return code;
  };

  reset();
  let previous: number[] | null = null;
  for (;;) {
    const code = readCode();
    if (code < 0 || code === end) break;
    if (code === clear) {
      reset();
      previous = null;
      continue;
    }
    let entry: number[] | undefined;
    if (code < next && dictionary[code]) {
      entry = dictionary[code];
    } else if (code === next && previous) {
      entry = [...previous, previous[0]];
    }
    if (!entry) break;
    for (const value of entry) output.push(value);
    if (previous && next < 4096) {
      dictionary[next] = [...previous, entry[0]];
      next += 1;
      if (next >= 1 << codeSize && codeSize < 12) codeSize += 1;
    }
    previous = entry;
  }
  return Uint8Array.from(output);
}

/* ───────── colour ───────── */

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/**
 * Median cut over a sample of pixels. Returns flat RGB triples. Sampling is
 * capped so a three-second capture is quantised in well under a second.
 */
export function buildPalette(
  frames: Uint8ClampedArray[],
  maxColors = 96,
  sampleBudget = 16000,
): number[] {
  if (frames.length === 0) return [0, 0, 0, 255, 255, 255];
  const totalPixels = frames.reduce((sum, frame) => sum + Math.floor(frame.length / 4), 0);
  const stride = Math.max(1, Math.ceil(totalPixels / Math.max(64, sampleBudget)));
  const samples: [number, number, number][] = [];
  for (const frame of frames) {
    for (let pixel = 0, offset = 0; pixel < frame.length / 4; pixel++, offset += 4) {
      if (pixel % stride !== 0) continue;
      if (frame[offset + 3] < 8) continue;
      samples.push([frame[offset], frame[offset + 1], frame[offset + 2]]);
    }
  }
  if (samples.length === 0) return [0, 0, 0, 255, 255, 255];

  interface Box {
    colors: [number, number, number][];
  }
  const boxes: Box[] = [{ colors: samples }];
  const target = Math.max(2, Math.min(256, Math.round(maxColors)));
  const rangeOf = (box: Box) => {
    let rMin = 255;
    let rMax = 0;
    let gMin = 255;
    let gMax = 0;
    let bMin = 255;
    let bMax = 0;
    for (const [r, g, b] of box.colors) {
      if (r < rMin) rMin = r;
      if (r > rMax) rMax = r;
      if (g < gMin) gMin = g;
      if (g > gMax) gMax = g;
      if (b < bMin) bMin = b;
      if (b > bMax) bMax = b;
    }
    const ranges = [rMax - rMin, gMax - gMin, bMax - bMin];
    const channel = ranges[0] >= ranges[1] && ranges[0] >= ranges[2] ? 0 : ranges[1] >= ranges[2] ? 1 : 2;
    return { range: ranges[channel], channel };
  };

  while (boxes.length < target) {
    let pick = -1;
    let pickRange = 0;
    let pickChannel = 0;
    for (let i = 0; i < boxes.length; i++) {
      if (boxes[i].colors.length < 2) continue;
      const { range, channel } = rangeOf(boxes[i]);
      if (range > pickRange) {
        pick = i;
        pickRange = range;
        pickChannel = channel;
      }
    }
    if (pick < 0 || pickRange === 0) break;
    const box = boxes[pick];
    const channel = pickChannel as 0 | 1 | 2;
    box.colors.sort((a, b) => a[channel] - b[channel]);
    const half = Math.floor(box.colors.length / 2);
    boxes.splice(pick, 1, {
      colors: box.colors.slice(0, half),
    }, {
      colors: box.colors.slice(half),
    });
  }

  const palette: number[] = [];
  for (const box of boxes) {
    let r = 0;
    let g = 0;
    let b = 0;
    for (const color of box.colors) {
      r += color[0];
      g += color[1];
      b += color[2];
    }
    const n = Math.max(1, box.colors.length);
    palette.push(Math.round(r / n), Math.round(g / n), Math.round(b / n));
  }
  return palette;
}

export interface Quantizer {
  palette: number[];
  map(pixels: Uint8ClampedArray, width: number, dither?: boolean): Uint8Array;
}

/**
 * Shared nearest-colour lookup. One instance maps every frame of a capture, so
 * the 32k-entry cache is built once rather than per frame.
 */
export function createQuantizer(palette: number[]): Quantizer {
  const entries = paletteEntries(palette);
  const lut = new Int16Array(32768).fill(-1);
  const nearest = (r: number, g: number, b: number): number => {
    let best = 0;
    let bestDistance = Infinity;
    for (let i = 0; i < entries; i++) {
      const dr = r - palette[i * 3];
      const dg = g - palette[i * 3 + 1];
      const db = b - palette[i * 3 + 2];
      const distance = dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11;
      if (distance < bestDistance) {
        bestDistance = distance;
        best = i;
      }
    }
    return best;
  };
  const lookup = (r: number, g: number, b: number) => {
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    const cached = lut[key];
    if (cached >= 0) return cached;
    const index = nearest(r, g, b);
    lut[key] = index;
    return index;
  };

  return {
    palette,
    map(pixels, width, dither = true) {
      const out = new Uint8Array(Math.floor(pixels.length / 4));
      const spread = entries > 128 ? 12 : 20;
      for (let pixel = 0, offset = 0; pixel < out.length; pixel++, offset += 4) {
        let r = pixels[offset];
        let g = pixels[offset + 1];
        let b = pixels[offset + 2];
        if (dither) {
          const x = pixel % Math.max(1, width);
          const y = Math.floor(pixel / Math.max(1, width));
          const amount = (BAYER[(y & 3) * 4 + (x & 3)] / 15 - 0.5) * spread;
          r = Math.max(0, Math.min(255, r + amount));
          g = Math.max(0, Math.min(255, g + amount));
          b = Math.max(0, Math.min(255, b + amount));
        }
        out[pixel] = lookup(r, g, b);
      }
      return out;
    },
  };
}

export function encodeFramesAsGif(
  frames: Uint8ClampedArray[],
  width: number,
  height: number,
  delayCs = 8,
  maxColors = 96,
): Uint8Array {
  const palette = buildPalette(frames, maxColors);
  const quantizer = createQuantizer(palette);
  return encodeGif({
    width,
    height,
    palette,
    frames: frames.map((pixels) => ({
      indices: quantizer.map(pixels, width, true),
      delayCs,
    })),
  });
}
