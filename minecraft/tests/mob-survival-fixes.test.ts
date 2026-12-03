// Run: npx tsx --test tests/mob-survival-fixes.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import type { Entity, GameCtx, ItemStack } from "../src/game/contracts";
import "../src/game/entities/mob-list";
import { createEntities } from "../src/game/entities";
import { dropsLoot, xpReward } from "../src/game/entities/living";
import { clearEffects, damage, removeEffect } from "../src/game/player/survival";
import type { PlayerState } from "../src/game/player/state";

const mk = (type: string, data: Record<string, unknown> = {}) => ({ type, data }) as unknown as Entity;

test("baby zombies keep their drops and are worth 2.5 times the XP; baby animals drop nothing", () => {
  assert.equal(dropsLoot(mk("zombie", { baby: true })), true);
  assert.equal(dropsLoot(mk("zombified_piglin", { baby: true })), true);
  assert.equal(dropsLoot(mk("cow", { grow: -100 })), false);
  assert.equal(dropsLoot(mk("cow")), true);
  assert.equal(xpReward(mk("zombie", { baby: true }), 5), 12);
  assert.equal(xpReward(mk("zombie"), 5), 5);
  assert.equal(xpReward(mk("piglin", { baby: true }), 5), 5);
});

test("an enderman takes no arrow damage and is not angered by it", () => {
  const ctx = {
    random: () => 0.5,
    rules: { difficulty: "normal" },
    emit: () => {},
    world: { isLoaded: () => false },
    player: { body: { pos: new THREE.Vector3() } },
  } as unknown as GameCtx;
  const ents = createEntities(() => ctx);
  (ctx as { entities: unknown }).entities = ents;
  const e = ents.create("enderman", 0, 0, 0)!;
  const hp = e.health;
  ents.damage(e.id, 6, "arrow", "player");
  assert.equal(e.health, hp);
  assert.notEqual(e.data._target, "player");
  ents.damage(e.id, 6, "trident", "player");
  assert.equal(e.health, hp);
  ents.damage(e.id, 6, "player", "player");
  assert.ok(e.health < hp, "melee still hurts");
});

// Just the fields removeEffect and clearEffects touch.
const player = (effects: PlayerState["effects"], maxHealth: number, health: number, absorption: number) =>
  ({ effects, maxHealth, health, absorption }) as unknown as PlayerState;

test("milk (clearEffects) also strips absorption hearts and the health boost", () => {
  const p = player(
    [{ id: "absorption", amplifier: 1, ticks: 1000 }, { id: "health_boost", amplifier: 1, ticks: 1000 }, { id: "speed", amplifier: 0, ticks: 500 }],
    28, 28, 8,
  );
  clearEffects(p);
  assert.equal(p.effects.length, 0);
  assert.equal(p.absorption, 0);
  assert.equal(p.maxHealth, 20);
  assert.equal(p.health, 20);
});

test("removing health boost alone resets max health", () => {
  const p = player([{ id: "health_boost", amplifier: 0, ticks: 10 }], 24, 24, 0);
  removeEffect(p, "health_boost");
  assert.equal(p.maxHealth, 20);
  assert.equal(p.health, 20);
});

function thornsRig() {
  const slots: (ItemStack | null)[] = Array(41).fill(null);
  slots[38] = { item: "diamond_chestplate", count: 1, ench: { thorns: 3 } };
  const hits: string[] = [];
  const ctx = {
    rules: { difficulty: "normal" },
    random: () => 0,
    emit: () => {},
    inventory: { slots, selected: 0, held: () => null, setSlot: (i: number, s: ItemStack | null) => void (slots[i] = s) },
    entities: { damage: (_id: number, _n: number, source: string) => void hits.push(source) },
  } as unknown as GameCtx;
  const p = {
    ctx: () => ctx, dead: false, gameMode: "survival", health: 20, maxHealth: 20, absorption: 0, exhaustion: 0, food: 20,
    invulnerable: 0, lastHurt: 0, hurtTime: 0, blocking: false, damageFrom: null, yaw: 0,
    body: { pos: new THREE.Vector3(), width: 0.6 },
    hasEffect: () => 0,
  } as unknown as PlayerState;
  const attacker = { id: 3, type: "skeleton", data: {}, body: { pos: new THREE.Vector3(5, 0, 0) } } as unknown as Entity;
  return { p, attacker, hits };
}

test("thorns reflects melee hits but not arrows", () => {
  const arrow = thornsRig();
  damage(arrow.p, 4, "arrow", arrow.attacker);
  assert.deepEqual(arrow.hits, []);
  const melee = thornsRig();
  damage(melee.p, 4, "mob", melee.attacker);
  assert.deepEqual(melee.hits, ["thorns"]);
});
