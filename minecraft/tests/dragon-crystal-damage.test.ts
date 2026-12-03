// Run: npx tsx --test tests/dragon-crystal-damage.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import type { Entity, GameCtx } from "../src/game/contracts";
import "../src/game/entities/mob-list";
import { mobDef } from "../src/game/entities/registry";

class FakeCanvas {
  constructor(public width: number, public height: number) {}
  getContext() {
    return new Proxy({}, { get: () => () => ({ width: 1, height: 1, data: new Uint8ClampedArray(4) }), set: () => true });
  }
}
(globalThis as Record<string, unknown>).OffscreenCanvas ??= FakeCanvas;

function mk(type: string, data: Record<string, unknown> = {}): Entity {
  const d = mobDef(type)!;
  return {
    id: type === "ender_dragon" ? 1 : 2, type, yaw: 0, pitch: 0, headYaw: 0, health: d.maxHealth, maxHealth: d.maxHealth, age: 100, dead: false, hurtTicks: 0, effects: [], data,
    body: { pos: new THREE.Vector3(0, 80, 0), vel: new THREE.Vector3(), width: d.width, height: d.height, onGround: false, inWater: false, inLava: false, onClimbable: false, horizontalCollision: false, fallDistance: 0, stepHeight: 0.6 },
  } as unknown as Entity;
}

function ctx(all: Entity[], damaged: { id: number; n: number }[] = []): GameCtx {
  return {
    world: { dim: "end", getBlock: () => 0, topY: () => 64, isLoaded: () => true, raycast: () => null, collide: () => [], getSkyLight: () => 15, getBlockLight: () => 0 },
    player: { body: { pos: new THREE.Vector3(30, 64, 30), width: 0.6, height: 1.8 }, eye() { return this.body.pos.clone().add(new THREE.Vector3(0, 1.6, 0)); }, dead: false, gameMode: "survival", effects: [], damage() {} },
    inventory: { slots: [], add: () => null }, rules: { difficulty: "normal", mobGriefing: false }, random: () => 0.5, emit: () => {}, time: { tick: 0, rain: 0, dayTime: 0 }, behaviors: {},
    entities: { spawn: () => null, dropItem: () => null, dropXp() {}, list: () => all, all: () => all, near: (_x: number, _y: number, _z: number, _r: number, out: Entity[]) => (out.push(...all), out), get: (id: number) => all.find((e) => e.id === id), damage: (id: number, n: number) => damaged.push({ id, n }), knockback() {}, explode() {} },
  } as unknown as GameCtx;
}

test("a destroyed end crystal records 10 head damage on its linked dragon", () => {
  const dragon = mk("ender_dragon", { _crystal: 2 });
  const crystal = mk("end_crystal");
  const damaged: { id: number; n: number }[] = [];
  try {
    mobDef("end_crystal")!.onDeath!(crystal, ctx([dragon, crystal], damaged), "player" as never);
  } catch {
    /* the explosion needs more of the world than this stub has */
  }
  assert.deepEqual(damaged[0], { id: 1, n: 10 });
  assert.equal(dragon.data._headDmg, 10);
});

test("the dragon keeps full crystal damage, but refunds most of a body hit", () => {
  const full = mk("ender_dragon", { _hp: 200, _headDmg: 10 });
  full.health = 190;
  try {
    mobDef("ender_dragon")!.tick(full, ctx([full]));
  } catch {
    /* only the damage step matters */
  }
  assert.equal(full.health, 190);
  assert.equal(full.data._headDmg, 0);

  const body = mk("ender_dragon", { _hp: 200 });
  body.health = 190;
  try {
    mobDef("ender_dragon")!.tick(body, ctx([body]));
  } catch {
    /* only the damage step matters */
  }
  assert.equal(body.health, 196.5);

  const mixed = mk("ender_dragon", { _hp: 200, _headDmg: 10 });
  mixed.health = 150;
  try {
    mobDef("ender_dragon")!.tick(mixed, ctx([mixed]));
  } catch {
    /* only the damage step matters */
  }
  assert.equal(mixed.health, 179);
});
