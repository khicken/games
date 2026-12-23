// Run: npx tsx --test tests/chunk-save.test.ts
// A chunk save the browser refuses (full storage) is kept, retried and reported.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { ChunkData, GameCtx } from "../src/game/contracts";
import { MIN_Y, SECTIONS, stateOf } from "../src/game/contracts";
import { blockId } from "../src/game/blocks/registry";
import { createWorld, type World } from "../src/game/world";

// Just enough IndexedDB for save.ts. `full` makes every write abort as a full disk does.
let full = false;
const stored = new Map<string, { blocks: Uint16Array }>();
const later = (fn: () => void) => setTimeout(fn, 0);
(globalThis as { indexedDB?: unknown }).indexedDB = {
  open() {
    const req: { result?: unknown; onsuccess?: () => void } = {};
    req.result = {
      transaction(store: string, mode: string) {
        const tx: { oncomplete?: () => void; onerror?: () => void; onabort?: () => void; error?: unknown; objectStore?: unknown } = {};
        tx.objectStore = () => ({
          get: (k: string) => ({ result: store === "chunks" ? structuredClone(stored.get(k)) : undefined }),
          put(v: { blocks: Uint16Array }, k: string) {
            if (!full && store === "chunks") stored.set(k, structuredClone(v));
            return {};
          },
        });
        later(() => {
          if (full && mode === "readwrite") {
            tx.error = new DOMException("full", "QuotaExceededError");
            tx.onabort?.();
          } else tx.oncomplete?.();
        });
        return tx;
      },
    };
    later(() => req.onsuccess?.());
    return req;
  },
};

const flat = (_seed: number, dim: ChunkData["dim"], cx: number, cz: number): ChunkData => ({
  cx, cz, dim,
  blocks: new Uint16Array(16 * 16 * SECTIONS * 16),
  light: new Uint8Array(16 * 16 * SECTIONS * 16),
  biomes: new Uint8Array(256),
  heightmap: new Int16Array(256).fill(MIN_Y - 1),
});

const STONE = stateOf(blockId("stone"));
const wait = () => new Promise((r) => setTimeout(r, 10));

async function loaded(world: World, x: number) {
  for (let i = 0; i < 50 && world.getBlock(x, 10, 8) === 0 && !world.chunkAt(x >> 4, 0); i++) {
    world.update(x, 8, 1);
    await wait();
  }
}

async function setup() {
  full = false;
  stored.clear();
  const ctx = { emit: () => {}, random: () => 0.5, entities: { dropItem() {} } } as unknown as GameCtx;
  const world = createWorld({ seed: 1, dim: "overworld", worldId: "t", behaviors: {}, getCtx: () => ctx, generate: flat });
  ctx.world = world;
  await loaded(world, 8);
  world.setBlock(8, 10, 8, STONE);
  return world;
}

const saved = () => stored.get("t/overworld/0,0")?.blocks.includes(STONE) ?? false;

test("a failed save is reported and tried again", async () => {
  const world = await setup();
  full = true;
  await assert.rejects(world.save(), { name: "QuotaExceededError" });
  full = false;
  await world.save();
  assert.ok(saved());
  world.dispose();
});

test("a chunk that failed to save while unloading is not lost", async () => {
  const world = await setup();
  full = true;
  world.update(5000, 5000, 1);
  await wait();
  await assert.rejects(world.save(), "the save says it is still not written");
  // Walking back before the retry shows the edit, not fresh terrain.
  await loaded(world, 8);
  assert.equal(world.getBlock(8, 10, 8), STONE);
  full = false;
  await world.save();
  assert.ok(saved());
  world.dispose();
});

test("a failed chunk that stays unloaded is written by the next save", async () => {
  const world = await setup();
  full = true;
  world.update(5000, 5000, 1);
  await wait();
  full = false;
  await world.save();
  assert.ok(saved());
  world.dispose();
});

test("a failed chunk outlives the world it was in, as after a change of dimension", async () => {
  const first = await setup();
  full = true;
  const leaving = first.save();
  first.dispose();
  await assert.rejects(leaving);
  full = false;
  const ctx = { emit: () => {}, random: () => 0.5, entities: { dropItem() {} } } as unknown as GameCtx;
  const back = createWorld({ seed: 1, dim: "overworld", worldId: "t", behaviors: {}, getCtx: () => ctx, generate: flat });
  ctx.world = back;
  await loaded(back, 8);
  assert.equal(back.getBlock(8, 10, 8), STONE, "walking back shows the edit");
  await back.save();
  assert.ok(saved());
  back.dispose();
});

test("saving from another dimension writes what the one left behind could not", async () => {
  const first = await setup();
  full = true;
  const leaving = first.save();
  first.dispose();
  await assert.rejects(leaving);
  const ctx = { emit: () => {}, random: () => 0.5, entities: { dropItem() {} } } as unknown as GameCtx;
  const nether = createWorld({ seed: 1, dim: "nether", worldId: "t", behaviors: {}, getCtx: () => ctx, generate: flat });
  await assert.rejects(nether.save(), { name: "QuotaExceededError" });
  full = false;
  await nether.save();
  assert.ok(saved());
  nether.dispose();
});
