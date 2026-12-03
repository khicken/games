// Run: npx tsx --test tests/lan-health-rules.test.ts
// Host health for a LAN client: damage game rules, totems and void, natural regeneration.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { GameCtx } from "../src/game/contracts";
import { hostDamage, newHealth, tickHealth, type HealthOwner } from "../src/game/net/host-health";

function owner(held: string | null = null) {
  const sent: { t: string }[] = [];
  const hp = newHealth();
  const o = {
    hp, yaw: 0, pos: { x: 0, y: 0, z: 0 }, gameMode: "survival",
    inv: { slots: [], selected: 0, held: () => (held ? { item: held, count: 1 } : null) },
    send: (m: { t: string }) => sent.push(m),
  } as unknown as HealthOwner;
  return { o, hp, sent };
}
const ctx = (rules: Record<string, unknown>) => ({ rules: { difficulty: "normal", ...rules }, random: Math.random }) as unknown as GameCtx;

test("fall damage game rule protects a client", () => {
  const { o, hp } = owner();
  hostDamage(o, ctx({ fallDamage: false }), 5, "fall");
  assert.equal(hp.health, hp.maxHealth);
  hostDamage(o, ctx({ fallDamage: true }), 5, "fall");
  assert.ok(hp.health < hp.maxHealth);
});

test("a totem does not save a client from the void", () => {
  const a = owner("totem_of_undying");
  hostDamage(a.o, ctx({}), 1000, "void");
  assert.ok(a.hp.dead);
  assert.ok(!a.sent.some((m) => m.t === "totem"));
  const b = owner("totem_of_undying");
  hostDamage(b.o, ctx({}), 1000, "mob");
  assert.ok(!b.hp.dead);
  assert.ok(b.sent.some((m) => m.t === "totem"));
});

test("falling does not tire a client, mob hits do", () => {
  const a = owner();
  hostDamage(a.o, ctx({}), 2, "fall");
  assert.equal(a.hp.exhaustion, 0);
  const b = owner();
  hostDamage(b.o, ctx({}), 2, "mob");
  assert.ok(b.hp.exhaustion > 0);
});

test("naturalRegeneration false stops a client healing from food", () => {
  for (const regen of [false, true]) {
    const { o, hp } = owner();
    hp.health = 10;
    hp.food = 20;
    hp.saturation = 5;
    const rules = { difficulty: "normal", naturalRegeneration: regen } as Parameters<typeof tickHealth>[2];
    for (let t = 1; t <= 100; t++) tickHealth(o, {} as GameCtx, rules, t);
    assert.equal(hp.health > 10, regen);
  }
});
