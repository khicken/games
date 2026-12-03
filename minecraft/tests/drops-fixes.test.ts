// Run: npx tsx --test tests/drops-fixes.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { blockId } from "../src/game/blocks/registry";
import { computeDrops } from "../src/game/items/drops";
import { stack } from "../src/game/items/stack";
import { stateOf } from "../src/game/contracts";

const silkPick = stack("diamond_pickaxe", 1, { ench: { silk_touch: 1 } });
const names = (block: string, tool: ReturnType<typeof stack> | null) =>
  computeDrops(stateOf(blockId(block)), tool, () => 0).map((s) => `${s.item}x${s.count}`).join(",");

test("chiseled bookshelf always drops itself", () => {
  assert.equal(names("chiseled_bookshelf", null), "chiseled_bookshelfx1");
  assert.equal(names("chiseled_bookshelf", stack("iron_axe")), "chiseled_bookshelfx1");
});

test("silk touch does not give shears-only plants", () => {
  for (const b of ["vine", "seagrass", "short_grass", "fern", "dead_bush"]) {
    assert.ok(!names(b, silkPick).includes(`${b}x1`), `${b} dropped itself with silk touch: ${names(b, silkPick)}`);
    assert.equal(names(b, stack("shears")), `${b}x1`);
  }
  assert.equal(names("glow_lichen", silkPick), "glow_lichenx1");
});

test("silk touch on a coral wall fan drops the fan item", () => {
  assert.equal(names("tube_coral_wall_fan", silkPick), "tube_coral_fanx1");
  assert.equal(names("dead_brain_coral_wall_fan", silkPick), "dead_brain_coral_fanx1");
  assert.equal(names("tube_coral_wall_fan", null), "");
});
