// Run: npx tsx --test tests/weather-ice-snow.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import type { GameCtx } from "../src/game/contracts";
import { idOf, metaOf, stateOf } from "../src/game/contracts";
import { blockId } from "../src/game/blocks/registry";
import { tickIceAndSnow } from "../src/game/mechanics/weather";

const stone = blockId("stone");
const water = blockId("water");
const snow = blockId("snow");
const ice = blockId("ice");

function setup(opts: { temperature?: number; rain?: number; light?: number; dim?: string; accumulation?: number } = {}) {
  const at = new Map<string, number>();
  const key = (x: number, y: number, z: number) => `${x},${y},${z}`;
  const world = {
    dim: opts.dim ?? "overworld",
    getBlock: (x: number, y: number, z: number) => at.get(key(x, y, z)) ?? (y <= 0 ? stone : 0),
    setBlock(x: number, y: number, z: number, s: number) {
      at.set(key(x, y, z), s);
      return true;
    },
    topY(x: number, z: number) {
      for (let y = 100; y >= 0; y--) if ((at.get(key(x, y, z)) ?? (y <= 0 ? stone : 0)) !== 0) return y;
      return -64;
    },
    getBiome: () => ({ temperature: opts.temperature ?? 0, downfall: 0.5, precipitation: "snow" }),
    getBlockLight: () => opts.light ?? 0,
    isWaterlogged: () => false,
  };
  const ctx = { world, time: { rain: opts.rain ?? 0 }, rules: { snowAccumulationHeight: opts.accumulation ?? 1 } } as unknown as GameCtx;
  return { at, world, ctx, get: (x: number, y: number, z: number) => world.getBlock(x, y, z) };
}

test("snowfall in a cold biome puts a snow layer on the ground", () => {
  const t = setup({ rain: 1 });
  tickIceAndSnow(t.ctx, 3, 3);
  assert.equal(idOf(t.get(3, 1, 3)), snow);
  assert.equal(metaOf(t.get(3, 1, 3)), 0);
});

test("no snow while it is not precipitating", () => {
  const t = setup({ rain: 0 });
  tickIceAndSnow(t.ctx, 3, 3);
  assert.equal(t.get(3, 1, 3), 0);
});

test("no snow in a warm biome", () => {
  const t = setup({ rain: 1, temperature: 0.8 });
  tickIceAndSnow(t.ctx, 3, 3);
  assert.equal(t.get(3, 1, 3), 0);
});

test("no snow where block light is 10 or more", () => {
  const t = setup({ rain: 1, light: 10 });
  tickIceAndSnow(t.ctx, 3, 3);
  assert.equal(t.get(3, 1, 3), 0);
});

test("no snow on ice or in the nether", () => {
  const t = setup({ rain: 1 });
  t.at.set("3,0,3", stateOf(ice, 0));
  tickIceAndSnow(t.ctx, 3, 3);
  assert.equal(t.get(3, 1, 3), 0);
  const n = setup({ rain: 1, dim: "nether" });
  tickIceAndSnow(n.ctx, 3, 3);
  assert.equal(n.get(3, 1, 3), 0);
});

test("snow stacks only up to the snowAccumulationHeight rule", () => {
  const one = setup({ rain: 1, accumulation: 1 });
  one.at.set("3,1,3", stateOf(snow, 0));
  tickIceAndSnow(one.ctx, 3, 3);
  assert.equal(metaOf(one.get(3, 1, 3)), 0);

  const three = setup({ rain: 1, accumulation: 3 });
  three.at.set("3,1,3", stateOf(snow, 0));
  for (let i = 0; i < 5; i++) tickIceAndSnow(three.ctx, 3, 3);
  assert.equal(idOf(three.get(3, 1, 3)), snow);
  assert.equal(metaOf(three.get(3, 1, 3)), 2);
});

test("surface water at the edge of a pond freezes, without rain", () => {
  const t = setup({ rain: 0 });
  t.at.set("3,0,3", stateOf(water, 0));
  tickIceAndSnow(t.ctx, 3, 3);
  assert.equal(idOf(t.get(3, 0, 3)), ice);
});

test("water fully ringed by water on its four sides stays liquid", () => {
  const t = setup({ rain: 0 });
  for (const [x, z] of [[3, 3], [2, 3], [4, 3], [3, 2], [3, 4]]) t.at.set(`${x},0,${z}`, stateOf(water, 0));
  tickIceAndSnow(t.ctx, 3, 3);
  assert.equal(idOf(t.get(3, 0, 3)), water);
});

test("water does not freeze in a warm biome or when lit", () => {
  const warm = setup({ temperature: 0.8 });
  warm.at.set("3,0,3", stateOf(water, 0));
  tickIceAndSnow(warm.ctx, 3, 3);
  assert.equal(idOf(warm.get(3, 0, 3)), water);
  const lit = setup({ light: 12 });
  lit.at.set("3,0,3", stateOf(water, 0));
  tickIceAndSnow(lit.ctx, 3, 3);
  assert.equal(idOf(lit.get(3, 0, 3)), water);
});
