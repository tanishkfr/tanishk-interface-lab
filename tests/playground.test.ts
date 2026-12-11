import test from "node:test";
import assert from "node:assert/strict";
import { vectorSvg, DEFAULT_RECIPE } from "../lib/playground/math.ts";
test("vector exports match the selected primitive count and remain deterministic", () => {
  const svg = vectorSvg(DEFAULT_RECIPE);
  assert.equal((svg.match(/<circle /g) || []).length, DEFAULT_RECIPE.count);
  assert.equal(svg, vectorSvg(DEFAULT_RECIPE));
  const petal = vectorSvg({ ...DEFAULT_RECIPE, kind: "petal", count: 18 });
  assert.equal((petal.match(/<path /g) || []).length, 18);
  assert.ok(!svg.includes("NaN"));
  assert.ok(!svg.includes("undefined"));
  assert.ok(svg.includes('xmlns="http://www.w3.org/2000/svg"'));
});
