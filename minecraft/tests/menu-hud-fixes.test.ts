// Run: npx tsx --test tests/menu-hud-fixes.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import type { BlockEntityData, GameCtx, ItemStack } from "../src/game/contracts";
import type { MenuDeps } from "../src/game/items/menus";
import { anvilMenu, furnaceMenu } from "../src/game/items/menus-station";
import { stack } from "../src/game/items/stack";
import { pickIntoHotbar, takeHeldForDrop } from "../src/game/player/interact";
import { respawnState } from "../src/game/player/survival";
import type { PlayerState } from "../src/game/player/state";

const body = () => ({ vel: { set() {} }, fallDistance: 0 });
const dead = (keep: boolean) => {
  const rules = { keepInventory: keep };
  return { xpTotal: 120, dead: true, effects: [], body: body(), ctx: () => ({ rules }) as unknown as GameCtx } as unknown as PlayerState;
};

test("death screen score survives until respawn, then resets unless keepInventory", () => {
  const p = dead(false);
  assert.equal(p.xpTotal, 120, "still readable while the death screen is up");
  respawnState(p);
  assert.equal(p.xpTotal, 0);
  const k = dead(true);
  respawnState(k);
  assert.equal(k.xpTotal, 120);
});

const menuDeps = (): MenuDeps => ({ inv: Array<ItemStack | null>(41).fill(null), ender: [], craft2: [], ctx: () => null, creative: () => false, give: () => {}, enchantSeed: { value: 1 } });

// Vanilla moves input slots to the main inventory first (forward); only result slots fill the hotbar first.
test("shift-clicking a furnace input or fuel slot fills the main inventory before the hotbar", () => {
  const d = menuDeps();
  const be = { x: 0, y: 0, z: 0, type: "furnace", items: [stack("iron_ore", 5), stack("coal", 5), null] } as unknown as BlockEntityData;
  const menu = furnaceMenu(d, "furnace", { be, dirty() {} });
  menu.quickMove(0, {} as never);
  menu.quickMove(1, {} as never);
  assert.equal(d.inv[9]?.item, "iron_ore");
  assert.equal(d.inv[10]?.item, "coal");
  assert.equal(d.inv[8], null);
  be.items![2] = stack("iron_ingot", 3);
  menu.quickMove(2, {} as never);
  assert.equal((d.inv as (ItemStack | null)[])[8]?.item, "iron_ingot", "output goes to the hotbar end first");
});

test("shift-clicking an anvil input slot fills the main inventory first", () => {
  const d = menuDeps();
  const menu = anvilMenu(d, undefined);
  menu.slots[0].set(stack("iron_sword"));
  menu.quickMove(0, {} as never);
  assert.equal(d.inv[9]?.item, "iron_sword");
});

test("day count loads from the save, falling back to ticks for old saves", async () => {
  const { dayFromMeta } = await import("../src/game/world/save");
  assert.equal(dayFromMeta({ tick: 24000 * 2 + 5, day: 9 }), 9);
  assert.equal(dayFromMeta({ tick: 24000 * 2 + 5 }), 2);
  assert.equal(dayFromMeta({ tick: 10, day: Number.NaN }), 0);
});

const pickInv = () => {
  const slots = Array<ItemStack | null>(41).fill(null);
  return { slots, selected: 0, setSlot: (i: number, s: ItemStack | null) => void (slots[i] = s) };
};

test("middle click pulls a matching item from the main inventory in creative too", () => {
  const inv = pickInv();
  inv.slots[0] = stack("dirt");
  inv.slots[20] = stack("stone", 7);
  pickIntoHotbar(inv, "stone", undefined, true);
  assert.equal(inv.selected, 1, "an empty hotbar slot is used and selected");
  assert.equal(inv.slots[1]?.count, 7, "the existing stack moved, nothing was created");
  assert.equal(inv.slots[20], null);
  assert.equal(inv.slots[0]?.item, "dirt");
});

test("Q and ctrl+Q empty the selected slot, creative included", () => {
  const inv = pickInv();
  inv.slots[0] = stack("stone", 5);
  assert.equal(takeHeldForDrop(inv, false)?.count, 1);
  assert.equal(inv.slots[0]?.count, 4);
  assert.equal(takeHeldForDrop(inv, true)?.count, 4);
  assert.equal(inv.slots[0], null);
  assert.equal(takeHeldForDrop(inv, true), null);
});

test("middle click creates the item only when nothing matches", () => {
  const inv = pickInv();
  pickIntoHotbar(inv, "stone", undefined, true);
  assert.equal(inv.slots[0]?.item, "stone");
  const survival = pickInv();
  pickIntoHotbar(survival, "stone", undefined, false);
  assert.equal(survival.slots[0], null);
});
