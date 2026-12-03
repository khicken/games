// Run: npx tsx --test tests/samples.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { SAMPLE_FILES } from "../src/game/audio/samples";
import { resolveSound } from "../src/game/audio/synth/registry";

const dir = join(__dirname, "..", "public", "sounds");

test("every sample key is a key the synth registry resolves to", () => {
  for (const key of Object.keys(SAMPLE_FILES)) assert.equal(resolveSound(key)?.key, key, key);
});

test("every sample file exists and has a license row", () => {
  const licenses = readFileSync(join(dir, "LICENSES.md"), "utf8");
  for (const files of Object.values(SAMPLE_FILES)) {
    assert.ok(files.length > 0);
    for (const f of files) {
      assert.ok(existsSync(join(dir, f)), `missing ${f}`);
      assert.ok(licenses.includes(`\`${f}\``), `no license row for ${f}`);
    }
  }
});

test("no unlisted audio files ship", () => {
  const listed = new Set(Object.values(SAMPLE_FILES).flat());
  for (const sub of ["block", "entity"]) {
    for (const f of readdirSync(join(dir, sub))) assert.ok(listed.has(`${sub}/${f}`), `unused ${sub}/${f}`);
  }
});

test("place and hit reuse the break and step samples", () => {
  assert.equal(resolveSound("block.stone.place")?.key, "block.stone.break");
  assert.equal(resolveSound("block.wood.hit")?.key, "block.wood.step");
  assert.equal(resolveSound("random.chestopen")?.key, "block.chest.open");
});
