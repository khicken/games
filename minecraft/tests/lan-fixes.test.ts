// Run: npx tsx --test tests/lan-fixes.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { ChunkData, GameCtx, ItemStack } from "../src/game/contracts";
import { MIN_Y, SECTIONS, SET_NOTIFY, stateOf } from "../src/game/contracts";
import { blockId } from "../src/game/blocks/registry";
import { BEHAVIORS } from "../src/game/mechanics";
import { createWorld } from "../src/game/world";
import { openDim } from "../src/game/net/host-dims";
import { createGuard } from "../src/game/net/host-guard";
import { intake } from "../src/game/net/inv-guard";
import { maxHitDamage } from "../src/game/net/pvp";

const none = () => 0;
const stack = (item: string, ench?: Record<string, number>): ItemStack => ({ item, count: 1, ench });

test("a forged hit cannot exceed what the held item can deal", () => {
  assert.equal(maxHitDamage(null, "zombie", "player", none), 1.5, "fist crit");
  const sword = maxHitDamage(stack("diamond_sword"), "zombie", "player", none);
  assert.ok(sword >= 7 * 1.5 - 0.01 && sword < 12, `diamond sword ${sword}`);
  assert.ok(maxHitDamage(stack("diamond_sword", { sharpness: 5 }), "zombie", "player", none) > sword);
  assert.ok(maxHitDamage(stack("diamond_sword"), "zombie", "player", (id) => (id === "strength" ? 2 : 0)) > sword);
  assert.ok(maxHitDamage(stack("diamond_sword"), "zombie", "player", none) < 200);
});

test("smite and bane only count against their targets", () => {
  const smite = stack("diamond_sword", { smite: 5 });
  assert.ok(maxHitDamage(smite, "zombie", "player", none) > maxHitDamage(smite, "cow", "player", none));
});

test("only a mace may smash, and a trident hit does not crit", () => {
  const mace = stack("mace");
  assert.ok(maxHitDamage(mace, "cow", "mace", none) > 100);
  assert.ok(maxHitDamage(mace, "cow", "player", none) < 20, "a plain swing with a mace");
  assert.ok(maxHitDamage(stack("diamond_sword"), "cow", "mace", none) < 12, "a sword is no mace");
  assert.equal(maxHitDamage(stack("trident"), "cow", "trident", none), 9);
});

test("a full inventory takes what fits and keeps the rest out of the client", () => {
  const full = (s: ItemStack) => ({ ...s });
  const r = intake(full, { item: "dirt", count: 5 });
  assert.equal(r.sent, null);
  assert.equal(r.rest?.count, 5);
  const part = intake((s) => ({ ...s, count: 2 }), { item: "dirt", count: 5 });
  assert.equal(part.sent?.count, 3);
  assert.equal(part.rest?.count, 2);
  const all = intake(() => null, { item: "dirt", count: 5 });
  assert.equal(all.sent?.count, 5);
  assert.equal(all.rest, null);
});

test("gives the client never confirmed stay listed with their enchants", () => {
  const g = createGuard({ slots: [], ender: [], craft: [], carried: [] }, 0);
  const seq = g.gave({ item: "diamond_sword", count: 1, ench: { sharpness: 5 } });
  g.gave({ item: "dirt", count: 3 });
  const lost = g.unconfirmed();
  assert.equal(lost.length, 2);
  assert.deepEqual(lost[0].ench, { sharpness: 5 });
  g.check({ slots: [{ item: "diamond_sword", count: 1, ench: { sharpness: 5 } }], ender: [], craft: [], carried: [] }, seq, false);
  assert.deepEqual(g.unconfirmed().map((s) => s.item), ["dirt"], "a save that saw the first give confirms it");
});

test("overworld time and weather do not wait for the host to be in the overworld", () => {
  const src = readFileSync(new URL("../src/game/game.ts", import.meta.url), "utf8");
  const body = src.slice(src.indexOf("function tick()"), src.indexOf("function tick()") + 1500);
  assert.match(body, /doDaylightCycle\)/);
  assert.doesNotMatch(body, /doDaylightCycle && dim/);
  assert.doesNotMatch(body, /dim === "overworld"\) tickWeather/);
});

const flat = (_seed: number, dim: ChunkData["dim"], cx: number, cz: number): ChunkData => ({
  cx, cz, dim,
  blocks: new Uint16Array(16 * 16 * SECTIONS * 16),
  light: new Uint8Array(16 * 16 * SECTIONS * 16),
  biomes: new Uint8Array(256),
  heightmap: new Int16Array(256).fill(MIN_Y - 1),
});

test("a reopened dimension tracks its furnaces and brewing stands again", () => {
  const ctx = { emit: () => {}, random: () => 0.5 } as unknown as GameCtx;
  const world = createWorld({ seed: 1, dim: "nether", worldId: "t", behaviors: BEHAVIORS, getCtx: () => ctx, generate: flat });
  ctx.world = world;
  for (let i = 0; i < 8; i++) world.update(8, 8, 2);
  for (let i = 0; i < 8; i++) world.update(8, 8, 2);
  world.setBlock(1, 64, 1, stateOf(blockId("furnace"), 0), SET_NOTIFY);
  world.setBlockEntity({ x: 1, y: 64, z: 1, type: "furnace", items: [null, null, null] }, 1, 64, 1);
  world.setBlock(3, 64, 3, stateOf(blockId("brewing_stand"), 0), SET_NOTIFY);
  world.setBlockEntity({ x: 3, y: 64, z: 3, type: "brewing_stand", items: [null, null, null, null, null] }, 3, 64, 3);
  world.setBlock(5, 64, 5, stateOf(blockId("stone"), 0), SET_NOTIFY);
  const tracked: string[] = [];
  openDim({ base: ctx, seed: 1, worldId: "t", ctxFor: () => null, emit: () => {}, track: (d, x, y, z) => tracked.push(`${d}:${x},${y},${z}`) }, "nether", world, []);
  for (let i = 0; i < 8; i++) world.update(8, 8, 2);
  for (let i = 0; i < 8; i++) world.update(8, 8, 2);
  assert.deepEqual(tracked.sort(), ["nether:1,64,1", "nether:3,64,3"]);
});
