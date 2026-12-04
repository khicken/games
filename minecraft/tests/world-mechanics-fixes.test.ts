// Run: npx tsx --test tests/world-mechanics-fixes.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import type { GameCtx } from "../src/game/contracts";
import { Face, idOf, metaOf, stateOf } from "../src/game/contracts";
import { blockId } from "../src/game/blocks/registry";
import { BEHAVIORS } from "../src/game/mechanics";
import { isPushable } from "../src/game/mechanics/redstone/piston";

function fakeWorld(blocks: Record<string, number>, light: { sky?: number; block?: number } = {}) {
  const at = new Map<string, number>(Object.entries(blocks));
  const world = {
    dim: "overworld",
    getBlock: (x: number, y: number, z: number) => at.get(`${x},${y},${z}`) ?? 0,
    setBlock(x: number, y: number, z: number, s: number) {
      at.set(`${x},${y},${z}`, s);
      return true;
    },
    getSkyLight: () => light.sky ?? 15,
    getBlockLight: () => light.block ?? 0,
    getBlockEntity: () => undefined,
    isWaterlogged: () => false,
  };
  return { at, world };
}

test("wheat grows under an open night sky: sky light is not darkened for crops", () => {
  const { world } = fakeWorld({ "0,1,0": stateOf(blockId("wheat"), 0), "0,0,0": stateOf(blockId("farmland"), 7) });
  const seq = [0, 0, 0, 0, 0];
  const ctx = { world, time: { dayTime: 18000, rain: 0, thunder: 0 }, random: () => seq.shift() ?? 0 } as unknown as GameCtx;
  BEHAVIORS.wheat.randomTick!(ctx, 0, 1, 0, world.getBlock(0, 1, 0));
  assert.equal(metaOf(world.getBlock(0, 1, 0)), 1);
});

test("wheat in a dark spot still does not grow", () => {
  const { world } = fakeWorld({ "0,1,0": stateOf(blockId("wheat"), 0), "0,0,0": stateOf(blockId("farmland"), 7) }, { sky: 8, block: 0 });
  const ctx = { world, time: { dayTime: 6000, rain: 0, thunder: 0 }, random: () => 0 } as unknown as GameCtx;
  BEHAVIORS.wheat.randomTick!(ctx, 0, 1, 0, world.getBlock(0, 1, 0));
  assert.equal(metaOf(world.getBlock(0, 1, 0)), 0);
});

// Vanilla oxidation chance is ((higher + 1) / (same + higher + 1))^2, with 0.75 for unaffected copper.
function oxidize(centre: string, neighbour: string, count: number) {
  const blocks: Record<string, number> = { "0,0,0": stateOf(blockId(centre), 0) };
  const spots = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]];
  for (let i = 0; i < count; i++) blocks[spots[i].join(",")] = stateOf(blockId(neighbour), 0);
  const { world } = fakeWorld(blocks);
  const seq = [0.01, 0.5];
  const ctx = { world, random: () => seq.shift() ?? 0.5 } as unknown as GameCtx;
  BEHAVIORS[centre].randomTick!(ctx, 0, 0, 0, world.getBlock(0, 0, 0));
  return world.getBlock(0, 0, 0);
}

test("copper in a big same-stage group oxidizes slowly", () => {
  const out = oxidize("exposed_copper", "exposed_copper", 3);
  assert.equal(idOf(out), blockId("exposed_copper"));
});

test("copper beside more oxidized copper oxidizes quickly", () => {
  const out = oxidize("exposed_copper", "weathered_copper", 3);
  assert.equal(idOf(out), blockId("weathered_copper"));
});

test("copper beside less oxidized copper waits", () => {
  const out = oxidize("weathered_copper", "exposed_copper", 1);
  assert.equal(idOf(out), blockId("weathered_copper"));
});

const pushable = (name: string) => {
  const { world } = fakeWorld({});
  const ctx = { world } as unknown as GameCtx;
  return (allowDestroy: boolean) => isPushable(ctx, 0, 10, 0, stateOf(blockId(name), 0), Face.East, allowDestroy, Face.East);
};

test("pistons break repeaters, comparators, lily pads and amethyst clusters instead of moving them", () => {
  for (const name of ["repeater", "comparator", "powered_comparator", "lily_pad", "amethyst_cluster", "large_amethyst_bud"]) {
    assert.equal(pushable(name)(false), false, `${name} must not be carried`);
    assert.equal(pushable(name)(true), true, `${name} must be destroyed by the extending head`);
  }
});

test("pistons cannot move anvils", () => {
  for (const name of ["anvil", "chipped_anvil", "damaged_anvil"]) assert.equal(pushable(name)(true), false, name);
});
