// Run: npx tsx --test tests/ice-melt.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import type { GameCtx } from "../src/game/contracts";
import { idOf, stateOf } from "../src/game/contracts";
import { blockId } from "../src/game/blocks/registry";
import { BEHAVIORS } from "../src/game/mechanics";

function melt(light: number, dim = "overworld") {
  const at = new Map<string, number>();
  const world = {
    dim,
    getBlock: (x: number, y: number, z: number) => at.get(`${x},${y},${z}`) ?? 0,
    setBlock(x: number, y: number, z: number, s: number) {
      at.set(`${x},${y},${z}`, s);
      return true;
    },
    getBlockLight: () => light,
  };
  const ice = stateOf(blockId("ice"), 0);
  at.set("0,5,0", ice);
  BEHAVIORS.ice.randomTick!({ world } as unknown as GameCtx, 0, 5, 0, ice);
  return world.getBlock(0, 5, 0);
}

test("lit ice over open air melts into water that then falls", () => {
  assert.equal(idOf(melt(12)), blockId("water"));
});

test("ice lit below 11 stays frozen", () => {
  assert.equal(idOf(melt(10)), blockId("ice"));
});

test("ice in the nether just vanishes", () => {
  assert.equal(melt(12, "nether"), 0);
});
