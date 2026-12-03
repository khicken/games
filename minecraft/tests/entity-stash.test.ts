// Run: npx tsx --test tests/entity-stash.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import type { EntitySave, GameCtx } from "../src/game/contracts";
import { createEntities } from "../src/game/entities";

function setup() {
  const loaded = new Set<string>();
  const player = { body: { pos: new THREE.Vector3(0, 64, 0) }, vehicle: null as number | null, gameMode: "creative", dead: false };
  const world = {
    isLoaded: (x: number, z: number) => loaded.has(`${x >> 4},${z >> 4}`),
    getBlock: () => 0,
    getLight: () => 15,
    biomeAt: () => "plains",
    height: () => 64,
  };
  const ctx = { random: () => 0.5, rules: { difficulty: "peaceful", doMobSpawning: false }, emit: () => {}, world, player, inventory: { held: () => null, slots: [] }, time: { dayTime: 0 } } as unknown as GameCtx;
  const ents = createEntities(() => ctx);
  const tick = (n: number) => {
    for (let i = 0; i < n; i++) ents.tick(ctx);
  };
  return { ents, loaded, player, tick };
}

test("entities in an unloaded chunk are kept as records and come back when it loads", () => {
  const { ents, loaded, tick } = setup();
  const cow = ents.create("cow", 1000.5, 64, 1000.5, { persistent: true })!;
  cow.data.name = "Bessie";
  ents.create("sheep", 1001.5, 64, 1001.5);
  assert.equal([...ents.all()].length, 2);
  tick(20);
  assert.equal([...ents.all()].length, 0, "unloaded chunk entities leave the live list");
  assert.equal(ents.stashed!(), 2);
  const saved = ents.save().filter((s: EntitySave) => s.type !== "__spawned");
  assert.equal(saved.length, 2, "stashed entities are still saved");
  loaded.add("62,62"); // out of simulation distance, so the revived mobs do not tick against this stub world
  tick(20);
  assert.equal(ents.stashed!(), 0);
  const back = [...ents.all()].map((e) => e.type).sort();
  assert.deepEqual(back, ["cow", "sheep"]);
  assert.equal([...ents.all()].find((e) => e.type === "cow")!.data.name, "Bessie");
});

test("a ridden or leashed entity is not stashed", () => {
  const { ents, player, tick } = setup();
  const horse = ents.create("horse", 100.5, 64, 100.5)!;
  player.vehicle = horse.id;
  const holder = ents.create("cow", 200.5, 64, 200.5)!;
  const wolf = ents.create("wolf", 201.5, 64, 200.5)!;
  wolf.data.leash = { entity: holder.id };
  tick(20);
  assert.ok(ents.get(horse.id), "player's horse stays live");
  assert.ok(ents.get(wolf.id), "leashed wolf stays live");
  assert.ok(ents.get(holder.id), "the leash holder stays live");
});
