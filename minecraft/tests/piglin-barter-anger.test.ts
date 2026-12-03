// Run: npx tsx --test tests/piglin-barter-anger.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import type { Entity, GameCtx, ItemStack } from "../src/game/contracts";
import "../src/game/entities/mob-list";
import { mobDef } from "../src/game/entities/registry";
import { stopBarter } from "../src/game/entities/hostile/nether";

class FakeCanvas {
  constructor(public width: number, public height: number) {}
  getContext() {
    return new Proxy({}, { get: () => () => ({ width: 1, height: 1, data: new Uint8ClampedArray(4) }), set: () => true });
  }
}
(globalThis as Record<string, unknown>).OffscreenCanvas ??= FakeCanvas;

function piglin(data: Record<string, unknown>): Entity {
  const d = mobDef("piglin")!;
  return {
    id: 1, type: "piglin", yaw: 0, pitch: 0, headYaw: 0, health: d.maxHealth, maxHealth: d.maxHealth, age: 100, dead: false, hurtTicks: 0, effects: [], data,
    body: { pos: new THREE.Vector3(0, 64, 0), vel: new THREE.Vector3(), width: d.width, height: d.height, onGround: true, inWater: false, inLava: false, onClimbable: false, horizontalCollision: false, fallDistance: 0, stepHeight: 0.6 },
  } as unknown as Entity;
}

function ctx(drops: ItemStack[]): GameCtx {
  const world = { dim: "nether", getBlock: () => 0, getSkyLight: () => 0, getBlockLight: () => 0, isLoaded: () => true, raycast: () => null, collide: () => [] };
  return {
    world, player: { body: { pos: new THREE.Vector3(3, 64, 0), width: 0.6, height: 1.8 }, eye() { return this.body.pos.clone().add(new THREE.Vector3(0, 1.6, 0)); }, dead: false, gameMode: "survival", effects: [] },
    inventory: { slots: [], add: () => null }, rules: { difficulty: "normal" }, random: () => 0.5, emit: () => {}, time: { tick: 0, rain: 0, dayTime: 13000 }, behaviors: {},
    entities: { spawn: () => null, dropItem: (s: ItemStack) => (drops.push(s), null), list: () => [], all: () => [], near: () => [], get: () => undefined },
  } as unknown as GameCtx;
}

test("a piglin hit by the player while admiring drops the ingot, takes its weapon back and turns on the player", () => {
  const drops: ItemStack[] = [];
  const e = piglin({ held: "gold_ingot", weapon: "crossbow", barter: 80, _hp: 16, _hurtBy: "player" });
  e.health = 10;
  mobDef("piglin")!.tick(e, ctx(drops));
  assert.equal(e.data.barter, 0);
  assert.equal(e.data.held, "crossbow");
  assert.deepEqual(drops, [{ item: "gold_ingot", count: 1 }]);
  assert.equal(e.data._target, "player");
});

test("stopBarter does nothing when the piglin is not admiring", () => {
  const drops: ItemStack[] = [];
  const e = piglin({ held: "golden_sword", barter: 0 });
  stopBarter(e, ctx(drops));
  assert.equal(drops.length, 0);
  assert.equal(e.data.held, "golden_sword");
});
