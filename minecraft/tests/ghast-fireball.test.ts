// Run: npx tsx --test tests/ghast-fireball.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import type { Body, Entity, GameCtx } from "../src/game/contracts";
import "../src/game/entities/mob-list";
import { createEntities } from "../src/game/entities";
import { blockId } from "../src/game/blocks/registry";
import { tickFireball } from "../src/game/entities/projectiles";

const STONE = blockId("stone");

const body = (x: number, y: number, z: number, width: number, height: number): Body => ({
  pos: new THREE.Vector3(x, y, z), vel: new THREE.Vector3(), width, height,
  onGround: true, inWater: false, inLava: false, onClimbable: false, horizontalCollision: false, fallDistance: 0, stepHeight: 0.6,
});
const entity = (id: number, type: string, b: Body, data: Record<string, unknown> = {}): Entity =>
  ({ id, type, age: 1, data, body: b, dead: false, effects: [], yaw: 0, pitch: 0, headYaw: 0, health: 10, maxHealth: 10, hurtTicks: 0 }) as unknown as Entity;

test("a ghast hit by a fireball the player sent back takes 1000 damage, not 6", () => {
  const ghast = entity(1, "ghast", body(0.5, 64, 0.5, 4, 4));
  const damaged: { n: number }[] = [];
  const ctx = {
    world: { dim: "overworld", getBlock: (_x: number, y: number) => (y < 40 ? STONE : 0), isLoaded: () => true, raycast: () => null, getSkyLight: () => 15, getBlockLight: () => 0, collide: () => [], setBlock() {}, getBiome: () => ({ precipitation: "none" }) },
    player: { body: body(50, 64, 50, 0.6, 1.8), dead: false, gameMode: "survival", effects: [], damage() {}, teleport() {} },
    inventory: { slots: [], add: () => null },
    rules: { difficulty: "normal", mobGriefing: false },
    random: () => 0.5,
    emit: () => {},
    time: { tick: 0, rain: 0 },
    behaviors: {},
    entities: {
      near: (_x: number, _y: number, _z: number, _r: number, out: Entity[]) => (out.push(ghast), out),
      get: (id: number) => (id === ghast.id ? ghast : undefined),
      all: () => [ghast],
      spawn: () => null,
      damage: (_id: number, n: number) => damaged.push({ n }),
      knockback() {},
      dropXp() {},
      explode() {},
    },
  } as unknown as GameCtx;
  const f = entity(2, "fireball", body(0.5, 65.5, -1, 1, 1), { owner: "player", deflected: true, power: 1 });
  f.body.vel.set(0, 0, 1.5);
  try {
    tickFireball(f, ctx);
  } catch {
    /* the explosion needs more of the world than this stub has */
  }
  assert.equal(damaged[0]?.n, 1000);
});

test("only large fireballs can be punched back; a blaze's small fireball cannot", () => {
  const ctx = {
    random: () => 0.5,
    rules: { difficulty: "normal" },
    emit: () => {},
    world: { isLoaded: () => false },
    player: { body: { pos: new THREE.Vector3() }, lookDir: () => new THREE.Vector3(0, 0, 1) },
  } as unknown as GameCtx;
  const ents = createEntities(() => ctx);
  (ctx as { entities: unknown }).entities = ents;
  const small = ents.create("small_fireball", 0, 0, 0, { owner: undefined })!;
  const large = ents.create("fireball", 0, 0, 0, { owner: undefined })!;
  ents.damage(small.id, 1, "player", "player");
  ents.damage(large.id, 1, "player", "player");
  assert.equal(small.data.deflected, undefined);
  assert.equal(large.data.deflected, true);
});
