// Run: npx tsx --test tests/station-fixes.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import type { ItemStack } from "../src/game/contracts";
import { anvilResult } from "../src/game/items/anvil";
import { brewResult } from "../src/game/items/brewing";
import { enchantingMenu } from "../src/game/items/menus-station";
import type { MenuDeps } from "../src/game/items/menus";
import { stack } from "../src/game/items/stack";

function deps(): MenuDeps {
  return {
    inv: Array<ItemStack | null>(41).fill(null),
    ender: [],
    craft2: [],
    ctx: () => null,
    creative: () => false,
    give: () => {},
    enchantSeed: { value: 1 },
  };
}

const HOTBAR0 = 2 + 27;

test("shift-clicking lapis into a full lapis slot moves nothing", () => {
  const d = deps();
  const menu = enchantingMenu(d, undefined);
  menu.slots[1].set(stack("lapis_lazuli", 64));
  d.inv[0] = stack("lapis_lazuli", 5);
  menu.quickMove(HOTBAR0, {} as never);
  assert.equal(menu.slots[0].get(), null);
  assert.equal(d.inv[0]?.count, 5);
});

test("shift-clicking an item while the enchant slot is full leaves it in place", () => {
  const d = deps();
  const menu = enchantingMenu(d, undefined);
  menu.slots[0].set(stack("iron_sword"));
  d.inv[0] = stack("diamond_pickaxe");
  d.inv[1] = stack("stick");
  menu.quickMove(HOTBAR0, {} as never);
  assert.equal(d.inv[0]?.item, "diamond_pickaxe");
  assert.equal(menu.slots[0].get()?.item, "iron_sword");
});

test("an enchanted book cannot be merged onto a plain book in an anvil", () => {
  const book = stack("enchanted_book", 1, { data: { stored: { sharpness: 1 } } });
  assert.equal(anvilResult(stack("book"), book, null, false), null);
  assert.ok(anvilResult(stack("enchanted_book", 1, { data: { stored: { sharpness: 1 } } }), book, null, false));
});

test("fermented spider eye turns water breathing and slow falling into harming and slowness", () => {
  const potion = (p: string) => stack("potion", 1, { data: { potion: p } });
  const type = (p: string) => brewResult(potion(p), "fermented_spider_eye")?.data?.potion;
  assert.equal(type("water_breathing"), "harming");
  assert.equal(type("long_water_breathing"), "harming");
  assert.equal(type("slow_falling"), "slowness");
  assert.equal(type("long_slow_falling"), "long_slowness");
});
