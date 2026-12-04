// Run: npx tsx --test tests/iron-golem-villagers.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import type { Entity, GameCtx } from "../src/game/contracts";
import { stateOf } from "../src/game/contracts";
import { blockId } from "../src/game/blocks/registry";
import { golemTick } from "../src/game/systems/villagers/brain";

const STONE = stateOf(blockId("stone"));
let nextId = 1;
const villager = (x: number, data: Record<string, unknown> = {}): Entity =>
  ({
    id: nextId++, type: "villager", age: 100, dead: false, effects: [], data, yaw: 0, pitch: 0, headYaw: 0, health: 20, maxHealth: 20, hurtTicks: 0,
    body: { pos: new THREE.Vector3(x, 64, 0), vel: new THREE.Vector3(), width: 0.6, height: 1.95, onGround: true, inWater: false, inLava: false, onClimbable: false, horizontalCollision: false, fallDistance: 0, stepHeight: 0.6 },
  }) as unknown as Entity;

function scene(all: Entity[], spawned: string[]): GameCtx {
  return {
    random: () => 0.5,
    time: { tick: 5000 },
    world: { dim: "overworld", getBlock: (_x: number, y: number) => (y < 64 ? STONE : 0), isLoaded: () => true, getSkyLight: () => 15, getBlockLight: () => 0 },
    entities: {
      near: (_x: number, _y: number, _z: number, _r: number, out: Entity[]) => (out.push(...all), out),
      spawn: (t: string) => (spawned.push(t), null),
    },
  } as unknown as GameCtx;
}

const slept = { _lastSlept: 4000 };

test("five villagers within 10 blocks that slept in the last day spawn an iron golem, without any panic", () => {
  const vs = [0, 1, 2, 3, 4].map((x) => villager(x, { ...slept }));
  const spawned: string[] = [];
  golemTick(vs[0], scene(vs, spawned));
  assert.deepEqual(spawned, ["iron_golem"]);
  assert.ok(vs.every((v) => v.data._golemCd === 600));
});

test("three panicking villagers that slept spawn a golem, but three calm ones or five that never slept do not", () => {
  const spawned: string[] = [];
  const calm = [0, 1, 2].map((x) => villager(x, { ...slept }));
  golemTick(calm[0], scene(calm, spawned));
  const bedless = [0, 1, 2, 3, 4].map((x) => villager(x, { _panic: 40 }));
  golemTick(bedless[0], scene(bedless, spawned));
  assert.deepEqual(spawned, []);
  const panicking = [0, 1, 2].map((x) => villager(x, { ...slept, _panic: 40 }));
  golemTick(panicking[0], scene(panicking, spawned));
  assert.deepEqual(spawned, ["iron_golem"]);
});

test("villagers that last slept over a day ago do not count, and an existing golem stops the spawn", () => {
  const old = [0, 1, 2, 3, 4].map((x) => villager(x, { _lastSlept: 5000 - 24000 }));
  const spawned: string[] = [];
  golemTick(old[0], scene(old, spawned));
  assert.deepEqual(spawned, []);
  const fresh = [0, 1, 2, 3, 4].map((x) => villager(x, { ...slept }));
  const iron = { ...villager(6), type: "iron_golem" } as Entity;
  golemTick(fresh[0], scene([...fresh, iron], spawned));
  assert.deepEqual(spawned, []);
});
