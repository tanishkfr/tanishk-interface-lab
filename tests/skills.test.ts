import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { skills, parseSkill } from "../lib/skills/registry.ts";
import { makeZip, crc32 } from "../lib/skills/zip.ts";

test("every registered skill has a SKILL.md whose frontmatter name matches its slug", () => {
  assert.ok(skills.length >= 15);
  const seen = new Set<string>();
  for (const s of skills) {
    assert.ok(!seen.has(s.slug), `duplicate ${s.slug}`);
    seen.add(s.slug);
    const file = `public/skills/${s.slug}/SKILL.md`;
    assert.ok(existsSync(file), `${file} missing`);
    const parsed = parseSkill(readFileSync(file, "utf8"));
    assert.equal(parsed.name, s.slug);
    assert.ok(parsed.description.length > 40, `${s.slug} description too short`);
    assert.ok(parsed.body.length > 400, `${s.slug} body too short`);
  }
});

test("crc32 matches the known check value", () => {
  assert.equal(crc32(new TextEncoder().encode("123456789")), 0xcbf43926);
});

test("zip has the signatures and entry count a reader needs", () => {
  const zip = makeZip([
    { name: "a/SKILL.md", data: new TextEncoder().encode("hello") },
    { name: "b/SKILL.md", data: new TextEncoder().encode("world!") },
  ]);
  const dv = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  assert.equal(dv.getUint32(0, true), 0x04034b50);
  const end = zip.length - 22;
  assert.equal(dv.getUint32(end, true), 0x06054b50);
  assert.equal(dv.getUint16(end + 10, true), 2);
});
