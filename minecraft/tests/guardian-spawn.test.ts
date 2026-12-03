// Run: npx tsx --test tests/guardian-spawn.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import "../src/game/entities/mob-list";
import type { BlockState, Entity, GameCtx } from "../src/game/contracts";
import { AIR, stateOf } from "../src/game/contracts";
import { blockId } from "../src/game/blocks/registry";
import { createSpawner, MONUMENT_GUARDIAN_CAP } from "../src/game/entities/spawning";
import { inMonument } from "../src/game/entities/structure-spawns";
import { forStarts, STRUCT, type Start } from "../src/game/worldgen/structure-grid";

const STONE = blockId("stone");
const WATER = blockId("water");

function findMonument(): { seed: number; s: Start } {
  for (let seed = 1; seed < 400; seed++) {
    let found: Start | null = null;
    for (let cx = -80; cx <= 80 && !found; cx += 4)
      for (let cz = -80; cz <= 80 && !found; cz += 4) forStarts(seed, STRUCT.ocean_monument, cx, cz, (s) => { found ??= { ...s }; });
    if (found) return { seed, s: found };
  }
  throw new Error("no monument start found");
}

test("monument spawns respect the local guardian cap", () => {
  const { seed, s } = findMonument();
  let rng = 12345;
  const random = () => ((rng = (rng * 1664525 + 1013904223) >>> 0) / 4294967296);
  const getBlock = (_x: number, y: number, _z: number): BlockState => (y < 30 ? stateOf(STONE) : y < 63 ? stateOf(WATER) : AIR);
  const mobs: Entity[] = [];
  let nextId = 1;
  const ctx = {
    world: { dim: "overworld", seed, getBlock, isLoaded: () => true, topY: () => 62, spawn: { x: 100000, y: 64, z: 100000 }, getBiome: () => ({ name: "deep_ocean" }), getLight: () => 0, getSkyLight: () => 0, getBlockLight: () => 0 },
    random,
    rules: { difficulty: "normal", doMobSpawning: true },
    time: { tick: 0, dayTime: 18000, day: 0, rain: 0, thunder: 0 },
    emit: () => {},
    player: { body: { pos: new THREE.Vector3(s.x + 45, 50, s.z), width: 0.6, height: 1.8 }, gameMode: "survival", dead: false, effects: [] },
    entities: {
      near(x: number, y: number, z: number, r: number, out: Entity[]) {
        out.length = 0;
        for (const e of mobs) {
          const p = e.body.pos;
          if (!e.dead && (p.x - x) ** 2 + (p.y - y) ** 2 + (p.z - z) ** 2 <= r * r) out.push(e);
        }
        return out;
      },
      spawn(type: string, x: number, y: number, z: number) {
        const e = { id: nextId++, type, dead: false, data: {}, body: { pos: new THREE.Vector3(x, y, z) } } as unknown as Entity;
        mobs.push(e);
        return e;
      },
    },
  } as unknown as GameCtx;
  assert.ok(inMonument(ctx, s.x, 50, s.z));
  const sp = createSpawner();
  for (let t = 0; t < 3000; t++) {
    ctx.time.tick = t;
    sp.tick(ctx, mobs);
  }
  const g = mobs.filter((e) => e.type === "guardian");
  assert.ok(g.length > 0, "monument should still spawn guardians");
  for (const e of g) assert.ok(inMonument(ctx, Math.floor(e.body.pos.x), Math.floor(e.body.pos.y), Math.floor(e.body.pos.z)), `outside ${e.body.pos.x - s.x} ${e.body.pos.y} ${e.body.pos.z - s.z}`);
  assert.ok(g.length <= MONUMENT_GUARDIAN_CAP, `too many guardians: ${g.length}`);
});
