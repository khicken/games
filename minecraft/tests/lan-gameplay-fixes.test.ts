// Run: npx tsx --test tests/lan-gameplay-fixes.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import type { ItemStack } from "../src/game/contracts";
import { createGuard } from "../src/game/net/host-guard";
import { collectOrb, joinMode, vitalsInto } from "../src/game/net/host-rules";
import { mendFromOrb } from "../src/game/items/enchant";
import { matchCrafting } from "../src/game/items/recipes";

const inv0 = { slots: [], ender: [], craft: [], carried: [] };

test("XP from an orb a remote player picked up survives the next inventory sync", () => {
  const g = createGuard(inv0, 100);
  assert.equal(g.xpOk(130, false), false, "without a grant the client total is clamped back");
  const sent: unknown[] = [];
  collectOrb(g, (m) => sent.push(m), 30);
  assert.equal(g.xpOk(130, false), true, "the orb raised the cap");
  assert.deepEqual(sent, [{ t: "xp", n: 30, orb: 1 }]);
});

test("a saved remote player keeps the host's health and food, not the client's last report", () => {
  const pl: Record<string, unknown> = { health: 20, food: 20, saturation: 5, xpLevel: 3 };
  vitalsInto(pl, { health: 6, food: 9, saturation: 0, dead: false });
  assert.deepEqual([pl.health, pl.food, pl.saturation, pl.xpLevel], [6, 9, 0, 3]);
  vitalsInto(pl, { health: 0, food: 0, saturation: 0, dead: true });
  assert.equal(pl.health, 6, "a dead player's record is left to the respawn flow");
});

test("with cheats a player rejoins in the game mode it chose", () => {
  assert.equal(joinMode(true, "creative", "survival"), "creative");
  assert.equal(joinMode(false, "creative", "survival"), "survival", "host setting rules without cheats");
  assert.equal(joinMode(true, "bogus", "survival"), "survival");
  assert.equal(joinMode(true, undefined, "adventure"), "adventure");
});

test("an XP orb repairs mending gear first, 2 durability per XP, and the rest is XP", () => {
  const slots: (ItemStack | null)[] = Array(41).fill(null);
  slots[2] = { item: "diamond_pickaxe", count: 1, damage: 100, ench: { mending: 1 } };
  slots[5] = { item: "diamond_sword", count: 1, damage: 100, ench: { mending: 1 } };
  slots[37] = { item: "iron_chestplate", count: 1, damage: 10 };
  const inv = { slots, selected: 2, setSlot: (i: number, s: ItemStack | null) => void (slots[i] = s) };
  assert.equal(mendFromOrb(inv, 10, Math.random), 0);
  assert.equal(slots[2]!.damage, 80, "the held pickaxe took it all");
  assert.equal(slots[5]!.damage, 100, "a hotbar item that is not held is not mended");
  assert.equal(mendFromOrb(inv, 100, Math.random), 60, "40 XP repaired the last 80 points; the rest is XP");
  assert.equal(slots[2]!.damage, undefined);
  assert.equal(slots[37]!.damage, 10, "armor without mending is untouched");
});

test("copying a written book keeps the original in the grid", () => {
  const book: ItemStack = { item: "written_book", count: 1, data: { generation: 0, title: "x" } };
  const m = matchCrafting([book, { item: "writable_book", count: 1 }, null, null], 2);
  assert.equal(m?.result.item, "written_book");
  assert.equal(m?.result.data?.generation, 1);
  assert.deepEqual(m?.consume, [0, 1, 0, 0]);
});
