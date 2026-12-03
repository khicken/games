// Run: npx tsx --test tests/killed-by-player-drops.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import type { GameCtx } from "../src/game/contracts";
import "../src/game/entities/mob-list";
import { mobDef } from "../src/game/entities/registry";
import { rollDrops } from "../src/game/entities/living";

const items = (type: string, byPlayer: boolean, roll = 0) => rollDrops(mobDef(type)!.drops!, { random: () => roll } as unknown as GameCtx, 0, false, byPlayer).map((d) => d.item);

test("blaze rods, wither skulls and zombified piglin ingots only drop when a player made the kill", () => {
  assert.ok(!items("blaze", false, 0.99).includes("blaze_rod"));
  assert.ok(!items("wither_skeleton", false).includes("wither_skeleton_skull"));
  assert.ok(!items("zombified_piglin", false).includes("gold_ingot"));
  assert.ok(items("blaze", true, 0.99).includes("blaze_rod"));
  assert.ok(items("wither_skeleton", true).includes("wither_skeleton_skull"));
  assert.ok(items("zombified_piglin", true).includes("gold_ingot"));
});

test("ordinary drops still fall without a player", () => {
  assert.ok(items("zombified_piglin", false, 0.99).includes("rotten_flesh"));
  assert.ok(items("wither_skeleton", false, 0.99).includes("bone"));
});
