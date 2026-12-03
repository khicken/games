// Run: npx tsx --test tests/audit-fixes.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import type { BlockState, GameCtx } from "../src/game/contracts";
import { AIR, Face, idOf, metaOf, stateOf } from "../src/game/contracts";
import { blockId } from "../src/game/blocks/registry";
import { strongholds } from "../src/game/worldgen/structure-grid";
import { applyBoneMeal } from "../src/game/mechanics/bonemeal";
import { instrumentOf } from "../src/game/mechanics/redstone/consumers";
import { isPushable } from "../src/game/mechanics/redstone/piston";
import { BEHAVIORS } from "../src/game/mechanics/index";

const S = (name: string, meta = 0) => stateOf(blockId(name), meta);

function setup(rand = 0.5) {
  const blocks = new Map<string, BlockState>();
  const wl = new Set<string>();
  const k = (x: number, y: number, z: number) => `${x},${y},${z}`;
  const world = {
    dim: "overworld",
    getBlock: (x: number, y: number, z: number) => blocks.get(k(x, y, z)) ?? AIR,
    setBlock(x: number, y: number, z: number, s: BlockState) {
      blocks.set(k(x, y, z), s);
      return true;
    },
    isWaterlogged: (x: number, y: number, z: number) => wl.has(k(x, y, z)),
    setWaterlogged(x: number, y: number, z: number, on: boolean) {
      if (on) wl.add(k(x, y, z));
      else wl.delete(k(x, y, z));
      return true;
    },
    getBlockEntity: () => undefined,
    setBlockEntity: () => {},
    scheduleTick: () => {},
    isLoaded: () => true,
  };
  const events: unknown[] = [];
  const player = { gameMode: "survival", food: 10, saturation: 0, target: null as unknown };
  const ctx = {
    world,
    random: () => rand,
    rules: {},
    emit: (e: unknown) => events.push(e),
    player,
    entities: { dropItem: () => {} },
    inventory: { removeHeld: () => {} },
  } as unknown as GameCtx;
  return { ctx, world, wl, events, player };
}

test("128 strongholds in 8 rings of 3, 6, 10, 15, 21, 28, 36 and 9", () => {
  const list = strongholds(12345);
  assert.equal(list.length, 128);
  const rings = [3, 6, 10, 15, 21, 28, 36, 9];
  let i = 0;
  rings.forEach((n, r) => {
    for (let j = 0; j < n; j++, i++) {
      const d = Math.hypot(list[i].cx, list[i].cz);
      assert.ok(Math.abs(d - (128 + 192 * r)) <= 41, `ring ${r} stronghold ${j} at ${d}`);
    }
  });
  assert.equal(new Set(list.map((s) => `${s.cx},${s.cz}`)).size, 128);
  assert.equal(strongholds(12345), list);
});

test("bone meal turns seagrass under water into tall seagrass", () => {
  const { ctx, world } = setup();
  world.setBlock(0, 63, 0, S("sand"));
  world.setBlock(0, 64, 0, S("seagrass"));
  world.setBlock(0, 65, 0, S("water"));
  assert.equal(applyBoneMeal(ctx, 0, 64, 0, world.getBlock(0, 64, 0)), true);
  assert.equal(idOf(world.getBlock(0, 64, 0)), blockId("tall_seagrass"));
  assert.equal(idOf(world.getBlock(0, 65, 0)), blockId("tall_seagrass_upper"));
  world.setBlock(5, 64, 0, S("seagrass"));
  assert.equal(applyBoneMeal(ctx, 5, 64, 0, world.getBlock(5, 64, 0)), false);
});

test("bone meal on a sea pickle spreads in coral and fills the pickle", () => {
  const { ctx, world, wl } = setup(0);
  for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) {
    world.setBlock(x, 63, z, S("tube_coral_block"));
    for (const y of [64, 65]) world.setBlock(x, y, z, S("water"));
  }
  world.setBlock(0, 64, 0, S("sea_pickle", 0));
  assert.equal(applyBoneMeal(ctx, 0, 64, 0, world.getBlock(0, 64, 0)), false, "dry pickle is dead");
  wl.add("0,64,0");
  assert.equal(applyBoneMeal(ctx, 0, 64, 0, world.getBlock(0, 64, 0)), true);
  assert.equal(metaOf(world.getBlock(0, 64, 0)) & 3, 3);
  assert.equal(idOf(world.getBlock(1, 64, 0)), blockId("sea_pickle"));
  const off = setup();
  off.world.setBlock(0, 63, 0, S("sand"));
  off.world.setBlock(0, 64, 0, S("sea_pickle"));
  off.wl.add("0,64,0");
  assert.equal(applyBoneMeal(off.ctx, 0, 64, 0, off.world.getBlock(0, 64, 0)), false);
});

test("bone meal grows a small dripleaf into a big one and a big one taller", () => {
  const { ctx, world } = setup(0.5);
  world.setBlock(0, 63, 0, S("clay"));
  world.setBlock(0, 64, 0, S("small_dripleaf"));
  world.setBlock(0, 65, 0, S("small_dripleaf_upper"));
  assert.equal(applyBoneMeal(ctx, 0, 65, 0, world.getBlock(0, 65, 0)), true);
  let top = 64;
  while (idOf(world.getBlock(0, top, 0)) === blockId("big_dripleaf_stem")) top++;
  assert.equal(idOf(world.getBlock(0, top, 0)), blockId("big_dripleaf"));
  assert.equal(idOf(world.getBlock(0, top + 1, 0)), AIR);
  assert.equal(applyBoneMeal(ctx, 0, 64, 0, world.getBlock(0, 64, 0)), true);
  assert.equal(idOf(world.getBlock(0, top, 0)), blockId("big_dripleaf_stem"));
  assert.equal(idOf(world.getBlock(0, top + 1, 0)), blockId("big_dripleaf"));
  world.setBlock(0, top + 2, 0, S("stone"));
  assert.equal(applyBoneMeal(ctx, 0, top + 1, 0, world.getBlock(0, top + 1, 0)), false);
});

test("bone meal spreads glow lichen to a neighboring wall cell", () => {
  const { ctx, world } = setup();
  for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) world.setBlock(x, 99, z, S("stone"));
  world.setBlock(0, 98, 0, S("glow_lichen"));
  assert.equal(applyBoneMeal(ctx, 0, 98, 0, world.getBlock(0, 98, 0)), true);
  let n = 0;
  for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) if (idOf(world.getBlock(x, 98, z)) === blockId("glow_lichen")) n++;
  assert.equal(n, 2);
  const lone = setup();
  lone.world.setBlock(0, 98, 0, S("glow_lichen"));
  assert.equal(applyBoneMeal(lone.ctx, 0, 98, 0, lone.world.getBlock(0, 98, 0)), false);
});

test("stone slabs, stairs and walls sound like a bass drum under a note block", () => {
  for (const n of ["stone_slab", "cobblestone_stairs", "cobblestone_wall", "stone"]) assert.equal(instrumentOf(S(n)), "basedrum", n);
  assert.equal(instrumentOf(S("oak_slab")), "bass");
});

test("pistons push carpets and refuse campfires, but still crush moss carpet", () => {
  const { ctx } = setup();
  const push = (n: string, destroy: boolean) => isPushable(ctx, 0, 64, 0, S(n), Face.East, destroy, Face.East);
  assert.equal(push("white_carpet", false), true);
  assert.equal(push("campfire", true), false);
  assert.equal(push("moss_carpet", true), true);
  assert.equal(push("moss_carpet", false), false);
});

test("an empty hand snuffs a lit candle, and a lit candle cake only when the candle is clicked", () => {
  const { ctx, world, events, player } = setup();
  const candle = S("candle", 4);
  world.setBlock(0, 64, 0, candle);
  const use = BEHAVIORS.candle.use!;
  assert.equal(use(ctx, 0, 64, 0, candle, { item: "candle", count: 1 }), false);
  assert.equal(use(ctx, 0, 64, 0, candle, null), true);
  assert.equal(metaOf(world.getBlock(0, 64, 0)) & 4, 0);
  assert.equal(use(ctx, 0, 64, 0, world.getBlock(0, 64, 0), null), false);
  assert.ok(events.length > 0);

  const cake = S("candle_cake", 1);
  world.setBlock(2, 64, 0, cake);
  player.food = 20;
  const useCake = BEHAVIORS.candle_cake.use!;
  player.target = { point: { x: 2.1, y: 64.2, z: 0.5 } };
  assert.equal(useCake(ctx, 2, 64, 0, cake, null), false);
  assert.equal(metaOf(world.getBlock(2, 64, 0)) & 1, 1);
  player.target = { point: { x: 2.5, y: 64.9, z: 0.5 } };
  assert.equal(useCake(ctx, 2, 64, 0, cake, null), true);
  assert.equal(metaOf(world.getBlock(2, 64, 0)) & 1, 0);
});
