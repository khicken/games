// Run: npx tsx --test tests/attack-cooldown.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import type { GameCtx, ItemStack } from "../src/game/contracts";
import type { InputApi } from "../src/game/player/input";
import { createInteraction } from "../src/game/player/interact";
import type { PlayerState } from "../src/game/player/state";
import { attackReady, attackStrength } from "../src/game/player/stats";

test("attackStrength follows vanilla delay 20 / speed", () => {
  assert.equal(attackStrength(0, 4, 0), 0);
  assert.equal(attackStrength(5, 4, 0), 1);
  assert.ok(Math.abs(attackStrength(6, 1.6, 0) - 6 / 12.5) < 1e-9);
  assert.equal(attackStrength(12, 1.6, 0.5), 1);
  assert.ok(attackStrength(11, 1.6, 0.5) < 1);
});

test("crosshair full cue needs a living target, full charge and a slow weapon", () => {
  assert.equal(attackReady(13, 1.6, true), true);
  assert.equal(attackReady(11, 1.6, true), false);
  assert.equal(attackReady(40, 1.6, false), false);
  // Vanilla needs a cooldown delay above 5 ticks: speed 4 has exactly 5.
  assert.equal(attackReady(40, 4, true), false);
});

test("a different held item restarts the attack charge; the same item does not", () => {
  const slots: (ItemStack | null)[] = Array(41).fill(null);
  slots[0] = { item: "iron_sword", count: 1 };
  slots[1] = { item: "diamond_sword", count: 1 };
  slots[2] = { item: "iron_sword", count: 1 };
  const inv = { slots, selected: 0, held: () => slots[inv.selected] };
  const ctx = { inventory: inv, renderer: { setBreak() {}, setOutline() {} } } as unknown as GameCtx;
  const p = { dead: true, attackTicker: 0 } as unknown as PlayerState;
  const input = { enabled: false, consumeClicks() {} } as unknown as InputApi;
  const it = createInteraction(p, input);
  for (let i = 0; i < 30; i++) it.tick(ctx);
  assert.equal(p.attackTicker, 30);
  inv.selected = 2; // another stack of the same item
  it.tick(ctx);
  assert.equal(p.attackTicker, 31);
  inv.selected = 1;
  it.tick(ctx);
  assert.equal(p.attackTicker, 1);
  it.tick(ctx);
  assert.equal(p.attackTicker, 2);
});
