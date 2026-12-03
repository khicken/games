// Run: npx tsx --test tests/java-parity-fixes.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { stateOf } from "../src/game/contracts";
import { blockId } from "../src/game/blocks/registry";
import { breakTicks } from "../src/game/player/stats";
import { matchCrafting } from "../src/game/items/recipes";
import { stack } from "../src/game/items/stack";
import { tooltipLines } from "../src/game/ui/item-icon";

const ground = { onGround: true, eyeInWater: false, aquaAffinity: false, haste: 0, fatigue: 0 };
const ticks = (block: string, held: string | null) => breakTicks(stateOf(blockId(block)), held ? stack(held) : null, ground);

test("a sword breaks bamboo and bamboo saplings instantly", () => {
  assert.equal(ticks("bamboo", "iron_sword"), 1);
  assert.equal(ticks("bamboo_sapling", "wooden_sword"), 1);
  assert.ok(ticks("bamboo", null) > 1);
});

test("stone buttons are mined faster with a pickaxe", () => {
  for (const b of ["stone_button", "polished_blackstone_button"]) {
    assert.ok(ticks(b, "iron_pickaxe") < ticks(b, null));
  }
});

test("calibrated sculk sensor: 3 amethyst shards around a sculk sensor", () => {
  const g = [[null, "amethyst_shard", null], ["amethyst_shard", "sculk_sensor", "amethyst_shard"], [null, null, null]]
    .flat().map((n) => (n ? stack(n) : null));
  assert.equal(matchCrafting(g, 3)?.result.item, "calibrated_sculk_sensor");
});

test("tooltip attack damage excludes Sharpness", () => {
  const s = stack("diamond_sword");
  s.ench = { sharpness: 5 };
  const line = tooltipLines(s).find((l) => l.includes("Attack Damage"))!;
  const plain = tooltipLines(stack("diamond_sword")).find((l) => l.includes("Attack Damage"))!;
  assert.equal(line, plain);
});
