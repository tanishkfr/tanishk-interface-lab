/**
 * Table parsing for Data Sculpt. Deliberately dependency-free so node:test can
 * exercise it directly. Handles comma, semicolon and tab tables, quoted fields,
 * a single header row, one label column and up to six numeric series.
 */

export type Delimiter = "," | ";" | "\t";

export type DatasetSeries = {
  name: string;
  values: number[];
};

export type Dataset = {
  labelHeader: string;
  labels: string[];
  series: DatasetSeries[];
  delimiter: Delimiter;
  header: boolean;
  blankCells: number;
};

export type ParseError = {
  message: string;
  /** 1-based source line when the problem is tied to one. */
  line: number | null;
};

export type ParseResult =
  | { ok: true; dataset: Dataset }
  | { ok: false; error: ParseError };

export const MAX_ROWS = 64;
export const MAX_SERIES = 6;
export const MAX_VALUES = 240;
export const MAX_TABLE_CHARS = 400_000;

type RawRow = { fields: string[]; line: number };

const DELIMITERS: readonly Delimiter[] = ["\t", ";", ","];

function normaliseText(text: string): string {
  return text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
}

/** Counts delimiter characters that are not inside a quoted span. */
export function countOutsideQuotes(line: string, delimiter: Delimiter): number {
  let count = 0;
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (quoted && line[i + 1] === '"') {
        i++;
        continue;
      }
      quoted = !quoted;
      continue;
    }
    if (!quoted && ch === delimiter) count++;
  }
  return count;
}

/**
 * Chooses the delimiter that gives every sampled line the same number of
 * columns. Ties prefer tab, then semicolon, then comma, which keeps European
 * decimal-comma tables (`Month;Value` … `Jan;12,5`) on the semicolon.
 */
export function detectDelimiter(text: string): Delimiter | null {
  const lines = normaliseText(text)
    .split("\n")
    .filter((line) => line.trim().length > 0)
    .slice(0, 14);
  if (lines.length === 0) return null;

  let best: Delimiter | null = null;
  let bestScore = -1;
  for (const delimiter of DELIMITERS) {
    const counts = lines.map((line) => countOutsideQuotes(line, delimiter));
    const first = counts[0] ?? 0;
    if (first < 1 || counts.some((n) => n === 0)) continue;
    const consistent = counts.every((n) => n === first);
    if (!consistent) continue;
    const score = 1000 + first * 10 + lines.length;
    if (score > bestScore) {
      bestScore = score;
      best = delimiter;
    }
  }
  if (best) return best;

  // Ragged but delimiter-separated: fall back to the most frequent one.
  let fallback: Delimiter | null = null;
  let fallbackCount = 0;
  for (const delimiter of DELIMITERS) {
    const total = lines.reduce((sum, line) => sum + countOutsideQuotes(line, delimiter), 0);
    if (total > fallbackCount) {
      fallbackCount = total;
      fallback = delimiter;
    }
  }
  return fallback;
}

export function splitRows(
  text: string,
  delimiter: Delimiter,
): { ok: true; rows: RawRow[] } | { ok: false; error: ParseError } {
  const source = normaliseText(text);
  const rows: RawRow[] = [];
  let fields: string[] = [];
  let field = "";
  let quoted = false;
  let quoteLine = 1;
  let line = 1;
  let rowLine = 1;

  const endRow = () => {
    fields.push(field);
    field = "";
    const trimmed = trimTrailingEmpty(fields);
    if (trimmed.some((cell) => cell.trim() !== "")) {
      rows.push({ fields: trimmed, line: rowLine });
    }
    fields = [];
    rowLine = line + 1;
  };

  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (quoted) {
      if (ch === '"') {
        if (source[i + 1] === '"') {
          field += '"';
          i++;
          continue;
        }
        quoted = false;
        continue;
      }
      if (ch === "\n") line++;
      field += ch;
      continue;
    }
    if (ch === '"' && field.length === 0) {
      quoted = true;
      quoteLine = line;
      continue;
    }
    if (ch === delimiter) {
      fields.push(field);
      field = "";
      continue;
    }
    if (ch === "\n") {
      endRow();
      line++;
      rowLine = line;
      continue;
    }
    field += ch;
  }

  if (quoted) {
    return {
      ok: false,
      error: { message: `A quoted field opened on line ${quoteLine} is never closed.`, line: quoteLine },
    };
  }
  endRow();

  return { ok: true, rows };
}

function trimTrailingEmpty(fields: string[]): string[] {
  const out = fields.slice();
  while (out.length > 0 && (out[out.length - 1] ?? "").trim() === "") out.pop();
  return out;
}

/**
 * Reads a display number. Accepts thousands separators, a leading currency
 * mark, a percent sign, exponent notation, and decimal commas in tables that
 * use another delimiter.
 */
export function parseNumeric(raw: string, delimiter: Delimiter): number | null {
  let text = raw.replace(/\u2212/g, "-").replace(/\u00A0/g, " ").replace(/\s+/g, "").trim();
  if (text === "") return null;
  if (text.endsWith("%")) text = text.slice(0, -1);
  text = text.replace(/^[$€£¥]/, "").replace(/[$€£¥]$/, "");
  if (delimiter !== "," && /^-?\d+,\d+$/.test(text)) text = text.replace(",", ".");
  if (delimiter !== "," && /^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(text)) {
    text = text.replace(/\./g, "").replace(",", ".");
  }
  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(text)) text = text.replace(/,/g, "");
  if (text === "" || text === "-" || text === "+") return null;
  const value = Number(text);
  return Number.isFinite(value) ? value : null;
}

function looksLikeHeader(row: RawRow, delimiter: Delimiter): boolean {
  const valueCells = row.fields.slice(1);
  if (valueCells.length === 0) return false;
  const hasText = valueCells.some(
    (cell) => cell.trim() !== "" && parseNumeric(cell, delimiter) === null,
  );
  return hasText;
}

function cleanHeader(cell: string, fallback: string): string {
  const text = cell.replace(/\s+/g, " ").trim();
  return (text === "" ? fallback : text).slice(0, 40);
}

function dedupe(names: string[]): string[] {
  const seen = new Map<string, number>();
  return names.map((name) => {
    const count = (seen.get(name) ?? 0) + 1;
    seen.set(name, count);
    return count === 1 ? name : `${name} ${count}`;
  });
}

/**
 * Parses a pasted table. The first row becomes a header when its value cells
 * are words; otherwise every row is data and series get generic names.
 */
export function parseTable(text: string): ParseResult {
  if (text.trim() === "") {
    return {
      ok: false,
      error: { message: "Paste a table with a label column and at least one column of numbers.", line: null },
    };
  }
  if (text.length > MAX_TABLE_CHARS) {
    return {
      ok: false,
      error: { message: "That table is too large. Keep it under 400,000 characters.", line: null },
    };
  }

  const delimiter = detectDelimiter(text);
  if (!delimiter) {
    return {
      ok: false,
      error: {
        message: "No columns found. Separate labels and values with a comma, semicolon or tab.",
        line: 1,
      },
    };
  }

  const split = splitRows(text, delimiter);
  if (!split.ok) return split;
  const rows = split.rows;
  if (rows.length === 0) {
    return {
      ok: false,
      error: { message: "The table is empty.", line: null },
    };
  }

  const header = looksLikeHeader(rows[0], delimiter);
  const firstData = header ? 1 : 0;
  if (rows.length - firstData < 2) {
    return {
      ok: false,
      error: { message: "Add at least two rows of numbers.", line: rows[firstData]?.line ?? 2 },
    };
  }

  const headerRow = header ? rows[0] : null;
  const columns = Math.max(
    headerRow?.fields.length ?? 0,
    ...rows.slice(firstData).map((row) => row.fields.length),
  );
  if (columns < 2) {
    return {
      ok: false,
      error: { message: "Add a second column of numbers next to the labels.", line: rows[0].line },
    };
  }
  const seriesCount = columns - 1;
  if (seriesCount > MAX_SERIES) {
    return {
      ok: false,
      error: {
        message: `That table has ${seriesCount} series. This sculpture holds up to ${MAX_SERIES}.`,
        line: headerRow?.line ?? null,
      },
    };
  }

  const dataRows = rows.slice(firstData);
  if (dataRows.length > MAX_ROWS) {
    return {
      ok: false,
      error: {
        message: `That table has ${dataRows.length} rows. This sculpture holds up to ${MAX_ROWS}.`,
        line: dataRows[MAX_ROWS]?.line ?? null,
      },
    };
  }
  if (dataRows.length * seriesCount > MAX_VALUES) {
    return {
      ok: false,
      error: {
        message: `That is ${dataRows.length * seriesCount} values. The sculpture holds up to ${MAX_VALUES}; use fewer rows or series.`,
        line: null,
      },
    };
  }

  const labelHeader = headerRow
    ? cleanHeader(headerRow.fields[0] ?? "", "Row")
    : "Row";
  const seriesNames = dedupe(
    Array.from({ length: seriesCount }, (_, i) => {
      if (!headerRow) return seriesCount === 1 ? "Value" : `Series ${i + 1}`;
      return cleanHeader(headerRow.fields[i + 1] ?? "", seriesCount === 1 ? "Value" : `Series ${i + 1}`);
    }),
  );

  const labels: string[] = [];
  const series: DatasetSeries[] = seriesNames.map((name) => ({ name, values: [] }));
  let blankCells = 0;

  for (const row of dataRows) {
    const label = (row.fields[0] ?? "").trim();
    labels.push(label === "" ? `Row ${labels.length + 1}` : label.slice(0, 80));
    for (let s = 0; s < seriesCount; s++) {
      const cell = row.fields[s + 1] ?? "";
      if (cell.trim() === "") {
        blankCells++;
        series[s].values.push(0);
        continue;
      }
      const value = parseNumeric(cell, delimiter);
      if (value === null) {
        return {
          ok: false,
          error: {
            message: `“${cell.trim().slice(0, 24)}” in ${series[s].name} is not a number.`,
            line: row.line,
          },
        };
      }
      series[s].values.push(value);
    }
  }

  return {
    ok: true,
    dataset: {
      labelHeader,
      labels,
      series,
      delimiter,
      header,
      blankCells,
    },
  };
}

export const SAMPLE_TABLES: readonly { id: string; label: string; table: string }[] = [
  {
    id: "studio",
    label: "Studio",
    table: [
      "Month,Clay,Resin,Ink",
      "Jan,48,22,12",
      "Feb,56,28,15",
      "Mar,52,34,19",
      "Apr,68,41,22",
      "May,74,38,26",
      "Jun,88,52,31",
      "Jul,96,61,35",
      "Aug,84,58,38",
      "Sep,71,49,33",
      "Oct,62,44,27",
      "Nov,55,36,21",
      "Dec,60,42,18",
    ].join("\n"),
  },
  {
    id: "rain",
    label: "Rainfall",
    table: [
      "City,Rainfall (mm)",
      "Lisbon,18",
      "Porto,43",
      "Madrid,9",
      "Paris,26",
      "Berlin,31",
      "Oslo,38",
      "Dublin,47",
      "Rome,22",
      "Vienna,29",
      "Prague,25",
      "Zagreb,34",
      "Athens,7",
    ].join("\n"),
  },
  {
    id: "signal",
    label: "Signal",
    table: [
      "Day,Signal",
      "01,14",
      "02,18",
      "03,12",
      "04,26",
      "05,44",
      "06,38",
      "07,52",
      "08,71",
      "09,66",
      "10,58",
      "11,49",
      "12,63",
      "13,78",
      "14,82",
      "15,69",
      "16,54",
      "17,47",
      "18,58",
      "19,72",
      "20,61",
    ].join("\n"),
  },
];

export const SAMPLE_TABLE = SAMPLE_TABLES[0].table;
