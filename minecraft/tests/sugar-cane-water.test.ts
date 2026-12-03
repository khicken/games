// Run: npx tsx --test tests/sugar-cane-water.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import type { GameCtx } from "../src/game/contracts";
import { stateOf } from "../src/game/contracts";
import { blockId } from "../src/game/blocks/registry";
import { canSurviveAt } from "../src/game/mechanics/support";

function world(blocks: Record<string, number>, waterlogged: string[] = []) {
  const at = new Map<string, number>(Object.entries(blocks));
  const w = {
    getBlock: (x: number, y: number, z: number) => at.get(`${x},${y},${z}`) ?? 0,
    isWaterlogged: (x: number, y: number, z: number) => waterlogged.includes(`${x},${y},${z}`),
  };
  return { world: w } as unknown as GameCtx;
}
const cane = stateOf(blockId("sugar_cane"), 0);
const sand = stateOf(blockId("sand"), 0);

test("sugar cane survives beside flowing or source water", () => {
  const ctx = world({ "0,0,0": sand, "1,0,0": stateOf(blockId("water"), 3) });
  assert.equal(canSurviveAt(ctx, 0, 1, 0, cane), true);
});

test("sugar cane survives beside a waterlogged block", () => {
  const ctx = world({ "0,0,0": sand, "1,0,0": stateOf(blockId("oak_stairs"), 0) }, ["1,0,0"]);
  assert.equal(canSurviveAt(ctx, 0, 1, 0, cane), true);
});

test("sugar cane survives beside a water plant", () => {
  const ctx = world({ "0,0,0": sand, "0,0,1": stateOf(blockId("seagrass"), 0) });
  assert.equal(canSurviveAt(ctx, 0, 1, 0, cane), true);
});

test("sugar cane next to dry stone does not survive", () => {
  const ctx = world({ "0,0,0": sand, "1,0,0": stateOf(blockId("stone"), 0) });
  assert.equal(canSurviveAt(ctx, 0, 1, 0, cane), false);
});
