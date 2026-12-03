// Run: npx tsx --test tests/placement-fixes.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import type { GameCtx } from "../src/game/contracts";
import { stateOf } from "../src/game/contracts";
import { blockId } from "../src/game/blocks/registry";
import { CONCRETE_POWDER_BEHAVIOR } from "../src/game/mechanics/gravity";
import { canSurviveAt } from "../src/game/mechanics/support";

function world(blocks: Record<string, string>) {
  const at = new Map<string, number>(Object.entries(blocks).map(([k, v]) => [k, stateOf(blockId(v))]));
  const w = {
    at,
    getBlock: (x: number, y: number, z: number) => at.get(`${x},${y},${z}`) ?? 0,
    setBlock: (x: number, y: number, z: number, s: number) => void at.set(`${x},${y},${z}`, s),
  };
  return { w, ctx: { world: w, random: () => 0.5, emit: () => {} } as unknown as GameCtx };
}

test("concrete powder does not harden from water below it", () => {
  const { ctx } = world({ "0,-1,0": "water" });
  const powder = stateOf(blockId("white_concrete_powder"));
  assert.equal(CONCRETE_POWDER_BEHAVIOR.place!(ctx, 0, 0, 0, {} as never, powder), powder);
});

test("concrete powder hardens from water beside or above it, or when placed in water", () => {
  const powder = stateOf(blockId("white_concrete_powder"));
  const concrete = stateOf(blockId("white_concrete"));
  for (const [pos, label] of [["1,0,0", "side"], ["0,1,0", "above"], ["0,0,0", "in water"]] as const) {
    const { ctx } = world({ [pos]: "water" });
    assert.equal(CONCRETE_POWDER_BEHAVIOR.place!(ctx, 0, 0, 0, {} as never, powder), concrete, label);
  }
});

test("cactus breaks with water above it", () => {
  const cactus = stateOf(blockId("cactus"));
  const dry = world({ "0,-1,0": "sand" });
  assert.equal(canSurviveAt(dry.ctx, 0, 0, 0, cactus), true);
  const wet = world({ "0,-1,0": "sand", "0,1,0": "water" });
  assert.equal(canSurviveAt(wet.ctx, 0, 0, 0, cactus), false);
});
