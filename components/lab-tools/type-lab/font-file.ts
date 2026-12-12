/**
 * A small, dependency-free OpenType parser. It only reads what the Type Lab
 * needs: the `fvar` axis table, GSUB/GPOS feature tags, the name table and the
 * OS/2 weight class. Everything is bounds-checked and every failure degrades to
 * an empty result, so a broken or hostile file can never crash the page.
 */

export type FontFormat = "truetype" | "opentype" | "woff" | "woff2" | "unknown";

export type FontAxis = {
  tag: string;
  name: string;
  min: number;
  default: number;
  max: number;
  flags: number;
};

export type ParsedFont = {
  format: FontFormat;
  family: string | null;
  subfamily: string | null;
  fullName: string | null;
  axes: FontAxis[];
  features: string[];
  weightClass: number | null;
  tables: string[];
};

const AXIS_NAMES: Record<string, string> = {
  wght: "Weight",
  wdth: "Width",
  opsz: "Optical size",
  slnt: "Slant",
  ital: "Italic",
  GRAD: "Grade",
  XTRA: "Counter width",
  YOPQ: "Thin stroke",
  YTLC: "Lowercase height",
  YTUC: "Uppercase height",
  YTAS: "Ascender height",
  YTDE: "Descender depth",
  YTFI: "Figure height",
};

type TableRecord = {
  tag: string;
  offset: number;
  length: number;
};

type NameRecord = {
  platform: number;
  encoding: number;
  language: number;
  nameId: number;
  start: number;
  length: number;
};

const EMPTY: ParsedFont = {
  format: "unknown",
  family: null,
  subfamily: null,
  fullName: null,
  axes: [],
  features: [],
  weightClass: null,
  tables: [],
};

function dataView(bytes: Uint8Array, offset: number, length: number) {
  return new DataView(
    bytes.buffer,
    bytes.byteOffset + offset,
    length,
  );
}

function ascii(view: DataView, offset: number, length: number): string {
  let out = "";
  for (let i = 0; i < length; i += 1) {
    if (offset + i >= view.byteLength) break;
    out += String.fromCharCode(view.getUint8(offset + i));
  }
  return out;
}

function utf16be(view: DataView, offset: number, length: number): string {
  let out = "";
  for (let i = 0; i + 1 < length; i += 2) {
    if (offset + i + 1 >= view.byteLength) break;
    out += String.fromCharCode(view.getUint16(offset + i));
  }
  return out;
}

function latin1(view: DataView, offset: number, length: number): string {
  let out = "";
  for (let i = 0; i < length; i += 1) {
    if (offset + i >= view.byteLength) break;
    out += String.fromCharCode(view.getUint8(offset + i));
  }
  return out;
}

function clean(value: string): string {
  return value.replace(/\0/g, "").trim();
}

function readTables(bytes: Uint8Array, view: DataView): Map<string, TableRecord> {
  const tables = new Map<string, TableRecord>();
  if (view.byteLength < 12) return tables;
  const count = view.getUint16(4);
  if (count === 0 || count > 512) return tables;
  for (let i = 0; i < count; i += 1) {
    const record = 12 + i * 16;
    if (record + 16 > view.byteLength) break;
    const tag = ascii(view, record, 4);
    const offset = view.getUint32(record + 8);
    const length = view.getUint32(record + 12);
    if (offset + length > bytes.byteLength) continue;
    if (!tables.has(tag)) tables.set(tag, { tag, offset, length });
  }
  return tables;
}

function tableData(
  bytes: Uint8Array,
  tables: Map<string, TableRecord>,
  tag: string,
): DataView | null {
  const record = tables.get(tag);
  if (!record || record.length === 0) return null;
  return dataView(bytes, record.offset, record.length);
}

function nameRecords(view: DataView): Map<number, NameRecord[]> {
  const byId = new Map<number, NameRecord[]>();
  if (view.byteLength < 6) return byId;
  const count = view.getUint16(2);
  const storage = view.getUint16(4);
  if (count > 2048) return byId;
  for (let i = 0; i < count; i += 1) {
    const record = 6 + i * 12;
    if (record + 12 > view.byteLength) break;
    const entry: NameRecord = {
      platform: view.getUint16(record),
      encoding: view.getUint16(record + 2),
      language: view.getUint16(record + 4),
      nameId: view.getUint16(record + 6),
      length: view.getUint16(record + 8),
      start: storage + view.getUint16(record + 10),
    };
    if (entry.start > view.byteLength) continue;
    const list = byId.get(entry.nameId);
    if (list) list.push(entry);
    else byId.set(entry.nameId, [entry]);
  }
  return byId;
}

function nameScore(record: NameRecord): number {
  if (record.platform === 3 && record.language === 0x409) return 40;
  if (record.platform === 3) return 30;
  if (record.platform === 0) return 20;
  if (record.platform === 1 && record.language === 0) return 10;
  return 0;
}

function readName(view: DataView, record: NameRecord): string {
  if (record.start + record.length > view.byteLength) return "";
  if (record.platform === 3) {
    return clean(utf16be(view, record.start, record.length));
  }
  if (record.platform === 0) {
    return clean(utf16be(view, record.start, record.length));
  }
  return clean(latin1(view, record.start, record.length));
}

function resolveName(
  records: Map<number, NameRecord[]>,
  view: DataView,
  id: number,
): string | null {
  const list = records.get(id);
  if (!list || list.length === 0) return null;
  let best: NameRecord | null = null;
  let bestScore = -1;
  for (const record of list) {
    const score = nameScore(record);
    if (score > bestScore) {
      best = record;
      bestScore = score;
    }
  }
  if (!best) return null;
  const value = readName(view, best);
  return value || null;
}

function fixed(view: DataView, offset: number): number {
  return view.getInt32(offset) / 65536;
}

function parseAxes(fvar: DataView | null, names: Map<number, NameRecord[]>, nameView: DataView | null): FontAxis[] {
  if (!fvar || fvar.byteLength < 16) return [];
  const axesArrayOffset = fvar.getUint16(4);
  const axisCount = fvar.getUint16(8);
  const axisSize = fvar.getUint16(10);
  if (axisCount === 0 || axisCount > 64 || axisSize < 20) return [];
  const axes: FontAxis[] = [];
  for (let i = 0; i < axisCount; i += 1) {
    const record = axesArrayOffset + i * axisSize;
    if (record + 20 > fvar.byteLength) break;
    const tag = ascii(fvar, record, 4).replace(/\0/g, "");
    if (!/^[A-Za-z0-9 ]{1,4}$/.test(tag)) continue;
    const nameId = fvar.getUint16(record + 18);
    const fromName =
      nameView && names.size > 0 ? resolveName(names, nameView, nameId) : null;
    axes.push({
      tag,
      name: fromName || AXIS_NAMES[tag] || tag,
      min: fixed(fvar, record + 4),
      default: fixed(fvar, record + 8),
      max: fixed(fvar, record + 12),
      flags: fvar.getUint16(record + 16),
    });
  }
  return axes;
}

function featureTags(table: DataView | null): string[] {
  if (!table || table.byteLength < 10) return [];
  const featureListOffset = table.getUint16(6);
  if (featureListOffset === 0 || featureListOffset + 2 > table.byteLength) return [];
  const count = table.getUint16(featureListOffset);
  if (count > 2048) return [];
  const tags: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const record = featureListOffset + 2 + i * 6;
    if (record + 6 > table.byteLength) break;
    const tag = ascii(table, record, 4);
    if (/^[a-z0-9]{4}$/.test(tag)) tags.push(tag);
  }
  return tags;
}

function readFeatures(
  bytes: Uint8Array,
  tables: Map<string, TableRecord>,
): string[] {
  const tags = new Set<string>();
  for (const tag of ["GSUB", "GPOS"]) {
    const table = tableData(bytes, tables, tag);
    for (const feature of featureTags(table)) tags.add(feature);
  }
  return [...tags].sort();
}

function readWeightClass(bytes: Uint8Array, tables: Map<string, TableRecord>): number | null {
  const os2 = tableData(bytes, tables, "OS/2");
  if (!os2 || os2.byteLength < 6) return null;
  const weight = os2.getUint16(4);
  return weight >= 1 && weight <= 1000 ? weight : null;
}

/**
 * Parses an sfnt (ttf/otf) buffer. WOFF and WOFF2 are recognised but their
 * tables are compressed, so axes and features are reported as empty.
 */
export function parseFontFile(bytes: Uint8Array): ParsedFont {
  if (bytes.byteLength < 12) return { ...EMPTY, format: "unknown" };
  let view: DataView;
  try {
    view = dataView(bytes, 0, bytes.byteLength);
  } catch {
    return { ...EMPTY, format: "unknown" };
  }

  let signature = "";
  try {
    signature = ascii(view, 0, 4);
  } catch {
    return { ...EMPTY, format: "unknown" };
  }

  if (signature === "wOF2") return { ...EMPTY, format: "woff2" };
  if (signature === "wOFF") return { ...EMPTY, format: "woff" };

  const version = view.getUint32(0);
  const isCff = signature === "OTTO";
  const isTrueType =
    version === 0x00010000 || signature === "true" || signature === "typ1";
  if (!isCff && !isTrueType) return { ...EMPTY, format: "unknown" };

  const format: FontFormat = isCff ? "opentype" : "truetype";
  let tables = new Map<string, TableRecord>();
  try {
    tables = readTables(bytes, view);
  } catch {
    return { ...EMPTY, format };
  }

  const nameView = tableData(bytes, tables, "name");
  const names = nameView ? nameRecords(nameView) : new Map<number, NameRecord[]>();
  const fvar = tableData(bytes, tables, "fvar");

  let axes: FontAxis[] = [];
  try {
    axes = parseAxes(fvar, names, nameView);
  } catch {
    axes = [];
  }

  let features: string[] = [];
  try {
    features = readFeatures(bytes, tables);
  } catch {
    features = [];
  }

  let weightClass: number | null = null;
  try {
    weightClass = readWeightClass(bytes, tables);
  } catch {
    weightClass = null;
  }

  const family =
    (nameView && resolveName(names, nameView, 16)) ||
    (nameView && resolveName(names, nameView, 1)) ||
    null;
  const subfamily =
    (nameView && resolveName(names, nameView, 17)) ||
    (nameView && resolveName(names, nameView, 2)) ||
    null;
  const fullName = (nameView && resolveName(names, nameView, 4)) || null;

  return {
    format,
    family,
    subfamily,
    fullName,
    axes,
    features,
    weightClass,
    tables: [...tables.keys()].sort(),
  };
}

/** Exposed for tests and diagnostics: every GSUB/GPOS feature tag, deduped. */
export function parseOpenTypeFeatures(bytes: Uint8Array): string[] {
  const parsed = parseFontFile(bytes);
  return parsed.features;
}
