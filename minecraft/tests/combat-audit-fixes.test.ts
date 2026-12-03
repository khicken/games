// Run: npx tsx --test tests/combat-audit-fixes.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import type { GameCtx } from "../src/game/contracts";
import "../src/game/entities/mob-list";
import { createEntities } from "../src/game/entities";
import { effects } from "../src/game/entities/living";
import { blastProtection } from "../src/game/entities/explosion";

function setup() {
  const ctx = {
    random: () => 0.5,
    rules: { difficulty: "normal" },
    emit: () => {},
    world: { isLoaded: () => false },
    player: { body: { pos: new THREE.Vector3() } },
  } as unknown as GameCtx;
  const ents = createEntities(() => ctx);
  (ctx as { entities: unknown }).entities = ents;
  return { ctx, ents };
}

test("arrow-applied instant health hurts undead and instant damage heals them; living mobs are unchanged", () => {
  const { ctx, ents } = setup();
  const z = ents.create("zombie", 0, 0, 0)!;
  z.health = 10;
  z.effects.push({ id: "instant_damage", amplifier: 0, ticks: 1 });
  effects(z, ctx);
  assert.equal(z.health, 14, "harming heals a zombie");
  const s = ents.create("skeleton", 5, 0, 0)!;
  s.effects.push({ id: "instant_health", amplifier: 0, ticks: 1 });
  const hp = s.health;
  effects(s, ctx);
  assert.ok(s.health < hp, "healing hurts a skeleton");
  const c = ents.create("cow", 10, 0, 0)!;
  c.health = 5;
  c.effects.push({ id: "instant_health", amplifier: 0, ticks: 1 });
  effects(c, ctx);
  assert.equal(c.health, 9);
});

test("armor does not reduce suffocation, freeze or cramming damage on mobs", () => {
  const { ents } = setup();
  for (const src of ["suffocate", "freeze", "cramming"] as const) {
    const z = ents.create("zombie", 0, 0, 0)!;
    z.data.armor = 20;
    const hp = z.health;
    ents.damage(z.id, 4, src);
    assert.equal(hp - z.health, 4, src);
  }
  const z = ents.create("zombie", 0, 0, 0)!;
  z.data.armor = 20;
  const hp = z.health;
  ents.damage(z.id, 4, "mob");
  assert.ok(hp - z.health < 4, "ordinary hits are still reduced");
});

test("blast protection knockback reduction sums over armor pieces, 0.15 per level, capped at 1", () => {
  const slots: unknown[] = Array(41).fill(null);
  const inv = { slots } as unknown as GameCtx["inventory"];
  slots[36] = { ench: { blast_protection: 2 } };
  assert.ok(Math.abs(blastProtection(inv) - 0.3) < 1e-9);
  slots[37] = { ench: { blast_protection: 2 } };
  assert.ok(Math.abs(blastProtection(inv) - 0.6) < 1e-9);
  slots[38] = { ench: { blast_protection: 4 } };
  slots[39] = { ench: { blast_protection: 4 } };
  assert.equal(blastProtection(inv), 1);
});
