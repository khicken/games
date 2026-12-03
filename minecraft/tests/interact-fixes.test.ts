// Run: npx tsx --test tests/interact-fixes.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import type { GameCtx } from "../src/game/contracts";
import { Face, metaOf, stateOf } from "../src/game/contracts";
import { blockDef, blockId } from "../src/game/blocks/registry";
import { blockUseFor, itemOnBlock } from "../src/game/mechanics/interact";
import { stack } from "../src/game/items/stack";

function setup(blocks: Record<string, number>, face: Face) {
  const at = new Map<string, number>(Object.entries(blocks));
  const damaged: number[] = [];
  const ctx = {
    world: {
      getBlock: (x: number, y: number, z: number) => at.get(`${x},${y},${z}`) ?? 0,
      setBlock: (x: number, y: number, z: number, s: number) => void at.set(`${x},${y},${z}`, s),
      isWaterlogged: () => false,
    },
    player: { target: { face }, gameMode: "survival" },
    inventory: { damageHeld: (n: number) => damaged.push(n), removeHeld: (n: number) => damaged.push(n) },
    emit: () => {},
    random: () => 0.5,
  } as unknown as GameCtx;
  return { ctx, at, damaged };
}

test("flint and steel lights a candle and a candle cake instead of placing fire", () => {
  const candle = stateOf(blockId("white_candle"));
  const a = setup({ "0,0,0": candle }, Face.Up);
  assert.equal(itemOnBlock(a.ctx, 0, 0, 0, candle, stack("flint_and_steel")), true);
  assert.equal(metaOf(a.at.get("0,0,0")!) & 4, 4);
  assert.equal(a.at.get("0,1,0"), undefined);
  assert.equal(a.damaged.length, 1);

  const cake = stateOf(blockId("candle_cake"));
  const b = setup({ "0,0,0": cake }, Face.Up);
  assert.equal(itemOnBlock(b.ctx, 0, 0, 0, cake, stack("fire_charge")), true);
  assert.equal(metaOf(b.at.get("0,0,0")!) & 1, 1);
});

test("an already lit candle is not relit", () => {
  const lit = stateOf(blockId("candle"), 4);
  const a = setup({ "0,0,0": lit }, Face.Up);
  assert.equal(itemOnBlock(a.ctx, 0, 0, 0, lit, stack("flint_and_steel")), false);
});

test("snow only stacks from a top-face click", () => {
  const snow = stateOf(blockId("snow"), 0);
  const use = blockUseFor("snow", blockDef(snow).shape, blockDef(snow).tags ?? [])!;
  const side = setup({ "0,0,0": snow }, Face.North);
  assert.equal(use(side.ctx, 0, 0, 0, snow, stack("snow")), false);
  assert.equal(metaOf(side.at.get("0,0,0")!), 0);
  const top = setup({ "0,0,0": snow }, Face.Up);
  assert.equal(use(top.ctx, 0, 0, 0, snow, stack("snow")), true);
  assert.equal(metaOf(top.at.get("0,0,0")!), 1);
});
