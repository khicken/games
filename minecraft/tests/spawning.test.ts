// Run: npx tsx --test tests/spawning.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import "../src/game/entities/mob-list";
import * as THREE from "three";
import type { Entity, GameCtx } from "../src/game/contracts";
import { CHUNK } from "../src/game/contracts";
import { blockByName } from "../src/game/blocks/registry";
import { mobDef } from "../src/game/entities/registry";
import { createSpawner, spawnCat, despawns, type SpawnCat } from "../src/game/entities/spawning";

const STONE = blockByName("stone")!.id;
const WATER = blockByName("water")!.id;
const SEA_FLOOR = 40;
const WATER_MOBS = ["squid", "cod", "salmon", "tropical_fish", "pufferfish", "dolphin"];

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Opts = { floor?: number; water?: boolean; dayTime?: number; seed?: number };

// Flat world: stone up to `floor`, then water up to y 62 (sea level 63). Sky light fades by 1 per block under the surface.
function makeCtx(biome: string, opts: Opts = {}) {
  const floor = opts.floor ?? SEA_FLOOR;
  const wet = opts.water ?? true;
  const top = wet ? 62 : floor;
  const get = (_x: number, y: number) => (y <= floor ? STONE : wet && y <= 62 ? WATER : 0);
  const spawned: Entity[] = [];
  let id = 1;
  const ctx = {
    random: rng(opts.seed ?? 1),
    rules: { doMobSpawning: true, difficulty: "normal" },
    time: { tick: 0, dayTime: opts.dayTime ?? 18000, day: 0, rain: 0, thunder: 0 },
    player: { dead: false, body: { pos: new THREE.Vector3(0, 63, 0) } },
    world: {
      dim: "overworld",
      seed: 12345,
      spawn: { x: 5000, y: 64, z: 5000 },
      getBlock: get,
      getSkyLight: (_x: number, y: number) => (y > top ? 15 : Math.max(0, 15 - (top - y))),
      getBlockLight: () => 0,
      getBiome: () => ({ name: biome, temperature: 0.5, precipitation: "rain" }),
      topY: () => top,
      isLoaded: (x: number, z: number) => Math.abs(Math.floor(x / CHUNK)) <= 12 && Math.abs(Math.floor(z / CHUNK)) <= 12,
      isWaterlogged: () => false,
    },
    entities: {
      near(x: number, y: number, z: number, r: number, out: Entity[]) {
        out.length = 0;
        for (const e of spawned) {
          const p = e.body.pos;
          if (!e.dead && (p.x - x) ** 2 + (p.y - y) ** 2 + (p.z - z) ** 2 <= r * r) out.push(e);
        }
        return out;
      },
      spawn(type: string, x: number, y: number, z: number, data: Record<string, unknown>) {
        const e = { id: id++, type, dead: false, data: { ...data }, body: { pos: new THREE.Vector3(x, y, z) }, age: 0 } as unknown as Entity;
        spawned.push(e);
        return e;
      },
    },
  } as unknown as GameCtx;
  return { ctx, spawned };
}

function run(biome: string, ticks: number, opts: Opts = {}) {
  const { ctx, spawned } = makeCtx(biome, opts);
  const sp = createSpawner();
  const peak: Record<string, number> = {};
  for (let t = 0; t < ticks; t++) {
    (ctx.time as { tick: number }).tick = t;
    sp.tick(ctx, spawned);
    for (const k in sp.counts) peak[k] = Math.max(peak[k] ?? 0, sp.counts[k as SpawnCat]);
  }
  return { spawned, peak, ctx };
}

test("ocean: water mobs spawn in the water column with water above, squid near the surface", () => {
  const { spawned } = run("ocean", 4000);
  const water = spawned.filter((e) => WATER_MOBS.includes(e.type));
  assert.ok(water.length > 0, "some water mobs spawned");
  for (const e of water) {
    const by = Math.floor(e.body.pos.y);
    assert.ok(by > SEA_FLOOR && by <= 62, `${e.type} at y ${by} is inside the water`);
    if (e.type === "squid") assert.ok(by >= 50 && by <= 63, `squid y ${by} between 50 and 63`);
  }
});

test("ocean tables: cold has no tropical fish, warm has no cod or salmon, frozen has no dolphins", () => {
  const types = (b: string) => new Set(run(b, 6000).spawned.map((e) => e.type));
  const cold = types("cold_ocean");
  assert.ok(!cold.has("tropical_fish") && !cold.has("pufferfish") && !cold.has("dolphin"));
  assert.ok(cold.has("cod") || cold.has("salmon"));
  const warm = types("warm_ocean");
  assert.ok(!warm.has("cod") && !warm.has("salmon"));
  assert.ok(warm.has("tropical_fish"));
  const frozen = types("frozen_ocean");
  assert.ok(!frozen.has("dolphin") && !frozen.has("cod"));
});

test("category caps hold and each category counts only its own mobs", () => {
  const { peak } = run("ocean", 6000);
  const caps: Record<string, number> = { hostile: 70, passive: 10, ambient: 15, water: 5, water_ambient: 20, axolotls: 5, underground_water: 5 };
  for (const k in peak) assert.ok(peak[k] <= caps[k] + 8, `${k} peak ${peak[k]} within cap ${caps[k]} plus one pack`);
  assert.ok(peak.water <= 5 + 4);
});

test("no two spawned mobs share a block", () => {
  const { spawned } = run("warm_ocean", 3000);
  const seen = new Set<string>();
  for (const e of spawned) {
    const p = e.body.pos;
    const k = `${Math.floor(p.x)},${Math.floor(p.y)},${Math.floor(p.z)}`;
    assert.ok(!seen.has(k), `${e.type} stacked at ${k}`);
    seen.add(k);
  }
});

test("water categories refill every tick like vanilla once mobs die", () => {
  const { ctx, spawned } = makeCtx("ocean");
  const sp = createSpawner();
  for (let t = 0; t < 600; t++) {
    (ctx.time as { tick: number }).tick = t;
    sp.tick(ctx, spawned);
  }
  const before = spawned.filter((e) => e.type === "cod").length;
  for (const e of spawned) e.dead = true;
  for (let t = 600; t < 620; t++) {
    (ctx.time as { tick: number }).tick = t;
    sp.tick(ctx, spawned.filter((e) => !e.dead));
  }
  const after = spawned.filter((e) => !e.dead && e.type === "cod").length;
  assert.ok(before > 0 && after >= 10, `cod refilled ${after} within 20 ticks`);
});

test("no hostile spawns in daylight on the surface", () => {
  const { spawned } = run("plains", 2000, { water: false, floor: 64, dayTime: 6000 });
  assert.equal(spawned.filter((e) => spawnCat(mobDef(e.type)!) === "hostile").length, 0);
});

test("only despawnable categories despawn, named and persistent ones stay", () => {
  assert.equal(despawns({ type: "zombie", data: {} } as unknown as Entity, mobDef("zombie")!), true);
  assert.equal(despawns({ type: "zombie", data: { name: "Bob" } } as unknown as Entity, mobDef("zombie")!), false);
  assert.equal(despawns({ type: "cow", data: {} } as unknown as Entity, mobDef("cow")!), false);
});

test("night ocean: zombie nautilus jockeys stay rare, not the whole monster cap", () => {
  const { spawned } = run("ocean", 600, { dayTime: 18000, floor: 30 });
  const n = spawned.filter((e) => e.type === "zombie_nautilus").length;
  const drowned = spawned.filter((e) => e.type === "drowned").length;
  assert.ok(n <= 25, `zombie nautilus count ${n}`);
  assert.ok(n <= drowned * 3 + 3, `zombie nautilus ${n} vs drowned ${drowned}`);
});
