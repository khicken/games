// Run: npx tsx --test tests/menu-hud-fixes.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import type { BlockEntityData, GameCtx, ItemStack } from "../src/game/contracts";
import type { MenuDeps } from "../src/game/items/menus";
import { anvilMenu, furnaceMenu } from "../src/game/items/menus-station";
import { stack } from "../src/game/items/stack";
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
  be.items[2] = stack("iron_ingot", 3);
  menu.quickMove(2, {} as never);
  assert.equal(d.inv[8]?.item, "iron_ingot", "output goes to the hotbar end first");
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
