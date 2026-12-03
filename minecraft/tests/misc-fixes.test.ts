// Run: npx tsx --test tests/misc-fixes.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import type { BlockEntityData, GameCtx, ItemStack } from "../src/game/contracts";
import { Face, stateOf } from "../src/game/contracts";
import { blockId } from "../src/game/blocks/registry";
import { brewResult } from "../src/game/items/brewing";
import { arraySlot, clickMenu, type Menu, type MenuEnv } from "../src/game/items/menu";
import { createInventory } from "../src/game/items";
import { insertOne, canInsertOne } from "../src/game/mechanics/redstone/inventory";
import { damageExhaustion } from "../src/game/player/survival";
import { supportGravityBlocks } from "../src/game/worldgen/overworld";

const potion = (p: string): ItemStack => ({ item: "potion", count: 1, data: { potion: p } });

test("fermented spider eye corrupts water breathing and fire resistance", () => {
  assert.equal(brewResult(potion("water_breathing"), "fermented_spider_eye")?.data?.potion, "harming");
  assert.equal(brewResult(potion("long_water_breathing"), "fermented_spider_eye")?.data?.potion, "harming");
  assert.equal(brewResult(potion("fire_resistance"), "fermented_spider_eye")?.data?.potion, "slowness");
  assert.equal(brewResult(potion("long_fire_resistance"), "fermented_spider_eye")?.data?.potion, "long_slowness");
});

test("a hopper puts at most one bottle in a brewing stand bottle slot", () => {
  const be = { x: 0, y: 0, z: 0, type: "brewing_stand", items: new Array(5).fill(null) } as BlockEntityData;
  const bottle: ItemStack = { item: "glass_bottle", count: 64 };
  for (let i = 0; i < 6; i++) insertOne(be, Face.North, bottle);
  assert.deepEqual(be.items!.slice(0, 3).map((s) => s?.count), [1, 1, 1]);
  assert.equal(canInsertOne(be, Face.North, bottle), false);
});

test("a take-only slot merges onto a matching cursor stack up to the stack limit", () => {
  const arr: (ItemStack | null)[] = [{ item: "iron_ingot", count: 10 }];
  const slot = arraySlot(arr, 0, "smelt_output", { mayPlace: () => false });
  const menu = { slots: [slot], changed() {} } as unknown as Menu;
  const env: MenuEnv = { cursor: { item: "iron_ingot", count: 60 }, creative: false, drop() {}, hotbar: [] };
  clickMenu(menu, 0, "left", env);
  assert.equal(env.cursor?.count, 64);
  assert.equal(arr[0]?.count, 6);
  env.cursor = { item: "iron_ingot", count: 1 };
  arr[0] = { item: "iron_ingot", count: 3 };
  clickMenu(menu, 0, "left", env);
  assert.equal(env.cursor?.count, 4);
  assert.equal(arr[0], null);
});

test("saving with the crafting table open keeps its grid items", () => {
  const ctx = { player: { gameMode: "survival" }, world: {}, rules: {} } as unknown as GameCtx;
  const inv = createInventory(() => ctx);
  inv.setSlot(0, { item: "oak_planks", count: 5 });
  inv.open("crafting_table");
  inv.clickSlot(37, "left");
  inv.clickSlot(1, "left");
  const data = inv.save();
  const fresh = createInventory(() => ctx);
  fresh.load(data);
  const total = fresh.slots.reduce((n, s) => n + (s?.item === "oak_planks" ? s.count : 0), 0);
  assert.equal(total, 5);
});

test("only some damage types add exhaustion", () => {
  for (const s of ["mob", "player", "arrow", "explosion", "cactus"] as const) assert.equal(damageExhaustion(s), 0.1, s);
  for (const s of ["fall", "fire", "drown", "starve", "void", "magic", "wither", "freeze", "suffocate", "generic"] as const) assert.equal(damageExhaustion(s), 0, s);
});

test("generated sand and gravel over air or fluid become supported blocks", () => {
  const blocks = new Uint16Array(256 * 8);
  const at = (y: number) => (y << 8) | 5;
  const set = (y: number, name: string) => void (blocks[at(y)] = stateOf(blockId(name)));
  set(0, "stone");
  set(1, "sand");
  set(3, "gravel");
  set(4, "gravel");
  set(5, "water");
  set(6, "red_sand");
  supportGravityBlocks(blocks);
  assert.equal(blocks[at(1)] & 0xfff, blockId("sand"), "sand on stone stays");
  assert.equal(blocks[at(3)] & 0xfff, blockId("stone"), "gravel over air");
  assert.equal(blocks[at(4)] & 0xfff, blockId("gravel"), "gravel on the new support stays");
  assert.equal(blocks[at(6)] & 0xfff, blockId("red_sandstone"), "red sand over water");
});
