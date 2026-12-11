import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import {
  MAX_ROWS,
  SAMPLE_TABLES,
  SAMPLE_TABLE,
  detectDelimiter,
  parseNumeric,
  parseTable,
  splitRows,
  type Dataset,
} from "../components/lab-tools/data-sculpt/parse.ts";
import {
  datasetJson,
  datasetSummary,
  formatValue,
  hexToLinearRgb,
  normaliseDataset,
} from "../components/lab-tools/data-sculpt/data.ts";
import {
  arcBarGeometry,
  createRibbonPlan,
  createTerrainMesh,
  orbitUnits,
  ribbonData,
  ribbonHeight,
  ribbonLayout,
  ringUnits,
  terrainData,
  terrainField,
  terrainHeights,
  towerUnits,
  writeRibbonPlan,
  writeTerrainMesh,
} from "../components/lab-tools/data-sculpt/forms.ts";
import {
  buildBeveledBar,
  buildSphere,
  geometryIsSane,
  roundedRectProfile,
  type GeometryData,
} from "../components/lab-tools/data-sculpt/geometry.ts";
import { springAt, stepSpring } from "../components/lab-tools/data-sculpt/spring.ts";
import {
  buildExportGroup,
  exportGlb,
} from "../components/lab-tools/data-sculpt/export-glb.ts";
import { FORMS } from "../components/lab-tools/data-sculpt/types.ts";

/* ───────── helpers ───────── */

function sample(): Dataset {
  const result = parseTable(SAMPLE_TABLE);
  assert.equal(result.ok, true, "the built-in sample must parse");
  if (!result.ok) throw new Error("unreachable");
  return result.dataset;
}

function valuesOf(dataset: Dataset): number[][] {
  return normaliseDataset(dataset).values;
}

function assertSane(data: GeometryData) {
  assert.equal(geometryIsSane(data), true);
}

/* ───────── parser ───────── */

test("sample tables all parse", () => {
  for (const entry of SAMPLE_TABLES) {
    const result = parseTable(entry.table);
    assert.equal(result.ok, true, entry.id);
    if (!result.ok) continue;
    assert.ok(result.dataset.labels.length >= 2);
    assert.ok(result.dataset.series.length >= 1);
    for (const serie of result.dataset.series) {
      assert.equal(serie.values.length, result.dataset.labels.length);
    }
  }
});

test("comma tables with a header parse into named multi-series", () => {
  const result = parseTable(SAMPLE_TABLE);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.dataset.delimiter, ",");
  assert.equal(result.dataset.header, true);
  assert.equal(result.dataset.labelHeader, "Month");
  assert.deepEqual(
    result.dataset.series.map((serie) => serie.name),
    ["Clay", "Resin", "Ink"],
  );
  assert.deepEqual(result.dataset.series[0].values.slice(0, 3), [48, 56, 52]);
  assert.equal(result.dataset.labels[0], "Jan");
});

test("tab and semicolon delimiters are detected", () => {
  assert.equal(detectDelimiter("A\tB\n1\t2\n3\t4"), "\t");
  assert.equal(detectDelimiter("A;B\n1;2\n3;4"), ";");
  assert.equal(detectDelimiter("A,B\n1,2\n3,4"), ",");
  assert.equal(detectDelimiter("no columns at all"), null);
});

test("semicolon tables accept decimal commas", () => {
  const result = parseTable("Month;Value\nJan;12,5\nFeb;13,75\nMar;9,25");
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.dataset.delimiter, ";");
  assert.deepEqual(result.dataset.series[0].values, [12.5, 13.75, 9.25]);
});

test("quoted labels keep delimiters, escaped quotes and newlines", () => {
  const table = [
    "Region,Value",
    '"Region, north",1234',
    '"North ""quoted""",42',
    '"Two\nlines",7',
  ].join("\n");
  const result = parseTable(table);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.dataset.labels[0], "Region, north");
  assert.equal(result.dataset.series[0].values[0], 1234);
  assert.equal(result.dataset.labels[1], 'North "quoted"');
  assert.equal(result.dataset.labels[2], "Two\nlines");
});

test("line numbers survive quoted newlines", () => {
  const table = ['Label,Value', '"A', 'B",5', "C,oops"].join("\n");
  const result = parseTable(table);
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.equal(result.error.line, 4);
});

test("tables without a header still parse", () => {
  const result = parseTable("Jan,5\nFeb,6\nMar,7");
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.dataset.header, false);
  assert.equal(result.dataset.series[0].name, "Value");
  assert.deepEqual(result.dataset.series[0].values, [5, 6, 7]);
});

test("single-series headers name the series", () => {
  const result = parseTable("City,Rainfall\nLisbon,18\nPorto,43");
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.dataset.series.length, 1);
  assert.equal(result.dataset.series[0].name, "Rainfall");
  assert.equal(result.dataset.labelHeader, "City");
});

test("invalid cells report a line and a column name", () => {
  const result = parseTable("Label,Value\nJan,5\nFeb,nope");
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.equal(result.error.line, 3);
  assert.match(result.error.message, /nope/);
  assert.match(result.error.message, /Value/);
});

test("empty, single-column and unclosed inputs fail clearly", () => {
  const empty = parseTable("   \n  ");
  assert.equal(empty.ok, false);

  const oneColumn = parseTable("Jan\nFeb\nMar");
  assert.equal(oneColumn.ok, false);
  if (!oneColumn.ok) assert.match(oneColumn.error.message, /column/i);

  const unclosed = parseTable('Label,Value\n"A,5');
  assert.equal(unclosed.ok, false);
  if (!unclosed.ok) {
    assert.equal(unclosed.error.line, 2);
    assert.match(unclosed.error.message, /never closed/i);
  }
});

test("limits reject huge tables without throwing", () => {
  const header = ["Label", ...Array.from({ length: 7 }, (_, i) => `S${i + 1}`)].join(",");
  const rows = Array.from({ length: 3 }, (_, r) =>
    [`Row ${r + 1}`, ...Array.from({ length: 7 }, () => 1)].join(","),
  );
  const tooManySeries = parseTable([header, ...rows].join("\n"));
  assert.equal(tooManySeries.ok, false);
  if (!tooManySeries.ok) assert.match(tooManySeries.error.message, /series/i);

  const manyRows = ["Label,Value", ...Array.from({ length: MAX_ROWS + 1 }, (_, i) => `R${i},${i}`)];
  const tooManyRows = parseTable(manyRows.join("\n"));
  assert.equal(tooManyRows.ok, false);
  if (!tooManyRows.ok) assert.match(tooManyRows.error.message, /rows/i);
});

test("blank cells count as zero and are reported", () => {
  const result = parseTable("Label,A,B\nJan,5,\nFeb,,7");
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.dataset.blankCells, 2);
  assert.deepEqual(result.dataset.series[0].values, [5, 0]);
  assert.deepEqual(result.dataset.series[1].values, [0, 7]);
});

test("CRLF, BOM and ragged rows are tolerated", () => {
  const text = `\uFEFFLabel,Value\r\nJan,5\r\nFeb,6,\r\nMar,7`;
  const result = parseTable(text);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.dataset.series[0].values, [5, 6, 7]);
  assert.equal(detectDelimiter(text), ",");
});

test("numeric parsing handles separators, percent, currency and minus signs", () => {
  assert.equal(parseNumeric("1,234.5", ","), 1234.5);
  assert.equal(parseNumeric("1.234,5", ";"), 1234.5);
  assert.equal(parseNumeric("12,5", ";"), 12.5);
  assert.equal(parseNumeric("42%", ","), 42);
  assert.equal(parseNumeric("$1,200", ","), 1200);
  assert.equal(parseNumeric("\u22124", ","), -4);
  assert.equal(parseNumeric("1e3", ","), 1000);
  assert.equal(parseNumeric("n/a", ","), null);
  assert.equal(parseNumeric(" ", ","), null);
});

test("splitRows keeps source line numbers", () => {
  const split = splitRows("A,B\n1,2\n3,4", ",");
  assert.equal(split.ok, true);
  if (!split.ok) return;
  assert.deepEqual(
    split.rows.map((row) => row.line),
    [1, 2, 3],
  );
});

/* ───────── normalisation ───────── */

test("normalisation clamps negatives and reports the range", () => {
  const parsed = parseTable("Label,Value\nA,-2\nB,4\nC,0");
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const normalised = normaliseDataset(parsed.dataset);
  assert.equal(normalised.min, -2);
  assert.equal(normalised.max, 4);
  assert.equal(normalised.clamped, 1);
  assert.deepEqual(normalised.values[0], [0, 1, 0]);
  assert.match(datasetSummary(parsed.dataset, normalised), /3 rows · 1 series/);
});

test("an all-zero dataset stays safe", () => {
  const parsed = parseTable("Label,Value\nA,0\nB,0");
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const normalised = normaliseDataset(parsed.dataset);
  assert.equal(normalised.max, 0);
  assert.deepEqual(normalised.values[0], [0, 0]);
});

test("JSON export is valid and carries the view", () => {
  const dataset = sample();
  const json = JSON.parse(
    datasetJson(dataset, { form: "ribbon", material: "resin", relief: 1.2 }),
  ) as {
    form: string;
    series: { name: string; values: number[] }[];
    labels: string[];
  };
  assert.equal(json.form, "ribbon");
  assert.equal(json.series.length, 3);
  assert.equal(json.series[0].name, "Clay");
  assert.equal(json.series[0].values[0], 48);
  assert.equal(json.labels.length, 12);
  assert.equal(formatValue(1234.567), "1,234.57");
});

test("hex colours become linear RGB", () => {
  const [r, g, b] = hexToLinearRgb("#ffffff");
  assert.ok(Math.abs(r - 1) < 1e-6);
  assert.ok(Math.abs(g - 1) < 1e-6);
  assert.ok(Math.abs(b - 1) < 1e-6);
  const dark = hexToLinearRgb("#000000");
  assert.deepEqual(dark, [0, 0, 0]);
});

/* ───────── geometry ───────── */

test("beveled bars and spheres are sane at extremes", () => {
  for (const [w, d, h] of [
    [0.05, 0.05, 0.02],
    [0.3, 0.2, 1.8],
    [0.001, 0.001, 0.001],
  ]) {
    assertSane(buildBeveledBar(w, d, h, 0.03));
  }
  assertSane(buildSphere(8, 6));
  const profile = roundedRectProfile(0.2, 0.1, 0.04, 2);
  assert.equal(profile.length, 12);
});

test("tower layout matches the table and scales with value", () => {
  const dataset = sample();
  const values = valuesOf(dataset);
  const layout = towerUnits(dataset, values, 1);
  assert.equal(layout.units.length, 36);
  assert.ok(layout.top > 1);
  assert.ok(layout.width > 2);
  const flat = layout.units.filter((unit) => unit.seriesIndex === 0);
  const low = flat[0];
  const high = flat[6];
  assert.ok(high.height > low.height);
  assert.ok(Math.abs(high.x) <= layout.width / 2 + 0.01);
  assertSane(buildBeveledBar(low.halfW, low.halfD, low.height, 0.03));
});

test("terrain raises a ridge and updates in place", () => {
  const field = terrainField(3, 1, 1);
  const values = [[0, 1, 0]];
  const heights = terrainHeights(field, values);
  assert.equal(heights.length, field.nx * field.nz);
  const mid = Math.floor(field.nx / 2);
  const left = heights[mid];
  const centre = heights[Math.floor(field.nz / 2) * field.nx + mid];
  assert.ok(centre > left);
  assert.ok(Number.isFinite(centre));
  assert.ok(centre > 0.5);

  const shell = createTerrainMesh(field, ["#cf7c52"]);
  writeTerrainMesh(field, heights, shell);
  const data = terrainData(shell);
  assertSane(data);
  const topNormal = shell.normals[(Math.floor(field.nz / 2) * field.nx + mid) * 3 + 1];
  assert.ok(topNormal > 0.5);
  const before = shell.positions[(Math.floor(field.nz / 2) * field.nx + mid) * 3 + 1];
  const raised = terrainHeights(field, [[1, 1, 1]]);
  writeTerrainMesh(field, raised, shell);
  const after = shell.positions[(Math.floor(field.nz / 2) * field.nx + mid) * 3 + 1];
  assert.ok(after > before);
});

test("ribbon plans stay finite and follow higher values", () => {
  const layout = ribbonLayout(6, 2);
  assert.equal(layout.samples, 31);
  const low = [0, 0, 0, 0, 0, 0];
  const high = [1, 1, 1, 1, 1, 1];
  const plan = createRibbonPlan(layout, 0, low, 1);
  const lowY = ribbonHeight(layout, low, 15, 1);
  const highY = ribbonHeight(layout, high, 15, 1);
  assert.ok(highY > lowY);
  assertSane(ribbonData(plan));
  writeRibbonPlan(plan, high, 1);
  assertSane(ribbonData(plan));
  let maxY = -Infinity;
  for (let i = 1; i < plan.positions.length; i += 3) maxY = Math.max(maxY, plan.positions[i]);
  assert.ok(maxY > 1.2);
});

test("ring and orbit layouts produce the expected units", () => {
  const dataset = sample();
  const values = valuesOf(dataset);
  const rings = ringUnits(dataset, values, 1);
  assert.equal(rings.units.length, 36);
  assert.ok(rings.maxRadius > 1.2);
  const unit = rings.units[0];
  assert.ok(unit.outerRadius > unit.innerRadius);
  assert.ok(unit.angleEnd > unit.angleStart);
  assertSane(
    arcBarGeometry(unit.innerRadius, unit.outerRadius, unit.height, unit.angleStart, unit.angleEnd),
  );

  const orbit = orbitUnits(dataset, values, 1);
  assert.equal(orbit.units.length, 36);
  assert.ok(orbit.top > 0.9);
  assert.ok(orbit.units[orbit.units.length - 1].y > orbit.units[0].y);
  assert.ok(orbit.units[0].radius >= 0.05);
  assertSane(buildSphere(12, 8));
});

test("springs settle without exploding", () => {
  const spring = springAt(0);
  for (let i = 0; i < 240; i++) stepSpring(spring, 1, 1 / 60);
  assert.ok(Math.abs(spring.value - 1) < 0.01);
  assert.ok(Number.isFinite(spring.value));
  const jump = springAt(1);
  stepSpring(jump, 0, 0.05);
  assert.ok(Number.isFinite(jump.value));
});

/* ───────── GLB round trip ───────── */

// GLTFExporter reads the binary blob with FileReader, which Node does not ship.
type ReaderLike = {
  result: ArrayBuffer | string | null;
  onloadend: (() => void) | null;
  readAsArrayBuffer(blob: Blob): void;
  readAsDataURL(blob: Blob): void;
};
class NodeFileReader implements ReaderLike {
  result: ArrayBuffer | string | null = null;
  onloadend: (() => void) | null = null;

  readAsArrayBuffer(blob: Blob): void {
    void blob.arrayBuffer().then((buffer) => {
      this.result = buffer;
      this.onloadend?.();
    });
  }

  readAsDataURL(blob: Blob): void {
    void blob.arrayBuffer().then((buffer) => {
      this.result = `data:${blob.type};base64,${Buffer.from(buffer).toString("base64")}`;
      this.onloadend?.();
    });
  }
}
const globals = globalThis as unknown as Record<string, unknown>;
if (typeof globals.FileReader === "undefined") globals.FileReader = NodeFileReader;

function loadGlb(buffer: ArrayBuffer): Promise<THREE.Group> {
  return new Promise((resolve, reject) => {
    new GLTFLoader().parse(
      buffer,
      "",
      (gltf) => resolve(gltf.scene),
      (error) => reject(error instanceof Error ? error : new Error(String(error))),
    );
  });
}

for (const form of FORMS) {
  test(`GLB export round-trips for ${form.id}`, async () => {
    const dataset = sample();
    const values = valuesOf(dataset);
    const group = buildExportGroup(form.id, dataset, values, {
      material: "clay",
      relief: 1,
    });
    try {
      const buffer = await exportGlb(group);
      const bytes = new Uint8Array(buffer);
      const magic = new TextDecoder().decode(bytes.subarray(0, 4));
      assert.equal(magic, "glTF", "binary glTF magic bytes");
      const view = new DataView(buffer);
      assert.equal(view.getUint32(4, true), 2, "glTF version");
      assert.equal(view.getUint32(8, true), buffer.byteLength, "declared length");

      const loaded = await loadGlb(buffer);
      let meshes = 0;
      loaded.traverse((object) => {
        if ((object as THREE.Mesh).isMesh) meshes++;
      });
      assert.ok(meshes >= 1, `${form.id} exports at least one mesh`);
      assert.ok(loaded.children.length >= 1);
    } finally {
      group.traverse((object) => {
        const mesh = object as THREE.Mesh;
        mesh.geometry?.dispose();
        const material = mesh.material;
        if (Array.isArray(material)) material.forEach((item) => item.dispose());
        else material?.dispose();
      });
    }
  });
}
