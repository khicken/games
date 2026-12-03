// Run: npx tsx --test tests/recipe-fixes.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { matchCrafting } from "../src/game/items/recipes";
import { stack } from "../src/game/items/stack";

const grid = (rows: string[][]) => rows.flat().map((n) => (n ? stack(n) : null));
const craft = (rows: string[][], w: 2 | 3) => {
  const m = matchCrafting(grid(rows), w);
  return m ? `${m.result.item}x${m.result.count}` : null;
};

test("quartz bricks, copper trapdoor and bundle yield vanilla amounts", () => {
  assert.equal(craft([["quartz_block", "quartz_block"], ["quartz_block", "quartz_block"]], 2), "quartz_bricksx4");
  assert.equal(craft([["copper_ingot", "copper_ingot"], ["copper_ingot", "copper_ingot"]], 2), "copper_trapdoorx2");
  assert.equal(craft([["string", "", ""], ["leather", "", ""], ["", "", ""]], 3), "bundlex1");
  assert.equal(craft([["string", "", ""], ["rabbit_hide", "", ""], ["", "", ""]], 3), null);
});

test("spectral arrow, music disc 5 and banner patterns are craftable", () => {
  assert.equal(craft([["", "glowstone_dust", ""], ["glowstone_dust", "arrow", "glowstone_dust"], ["", "glowstone_dust", ""]], 3), "spectral_arrowx2");
  assert.equal(craft(Array(3).fill(Array(3).fill("disc_fragment_5")), 3), "music_disc_5x1");
  assert.equal(craft([["paper", "oxeye_daisy", ""], ["", "", ""], ["", "", ""]], 3), "flower_banner_patternx1");
  assert.equal(craft([["paper", "creeper_head", ""], ["", "", ""], ["", "", ""]], 3), "creeper_banner_patternx1");
  assert.equal(craft([["paper", "wither_skeleton_skull", ""], ["", "", ""], ["", "", ""]], 3), "skull_banner_patternx1");
  assert.equal(craft([["paper", "enchanted_golden_apple", ""], ["", "", ""], ["", "", ""]], 3), "mojang_banner_patternx1");
  assert.equal(craft([["paper", "piglin_head", ""], ["", "", ""], ["", "", ""]], 3), "piglin_banner_patternx1");
});
