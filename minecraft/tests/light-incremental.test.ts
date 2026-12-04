// Run: npx tsx --test tests/light-incremental.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { blockId } from "../src/game/blocks/registry";
import { HEIGHT, MIN_Y } from "../src/game/contracts";
import { createLight } from "../src/game/world/light";
import { createStore, wrapChunk, type Chunk } from "../src/game/world/store";

const IDS = ["stone", "glowstone", "torch", "oak_leaves", "water", "glass", "air"].map((n) => (n === "air" ? 0 : blockId(n)));
const N = 3;
const tick = new Uint8Array(4096);

function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}

function makeChunk(cx: number, blocks: Uint16Array): Chunk {
  return wrapChunk({
    cx, cz: 0, dim: "overworld", blocks: blocks.slice(), light: new Uint8Array(blocks.length),
    biomes: new Uint8Array(256), heightmap: new Int16Array(256),
  });
}

function relit(blocks: Uint16Array[]) {
  const store = createStore();
  const light = createLight(store, true);
  const chunks = blocks.map((b, cx) => makeChunk(cx, b));
  for (const c of chunks) store.add(c);
  for (const c of chunks) light.lightChunk(c, tick);
  return chunks.map((c) => c.light);
}

function same(want: Uint8Array[], chunks: Chunk[]) {
  for (let k = 0; k < want.length; k++) {
    let bad = 0, first = -1;
    for (let i = 0; i < want[k].length; i++) if (want[k][i] !== chunks[k].light[i] && bad++ === 0) first = i;
    const at = first < 0 ? "" : ` first at chunk ${k} x ${first & 15} y ${(first >> 8) + MIN_Y} z ${(first >> 4) & 15}: have ${chunks[k].light[first]} want ${want[k][first]}`;
    assert.equal(bad, 0, `${bad} light cells differ in chunk ${k}${at}`);
  }
}

for (const seed of [1, 2, 3, 4, 5, 6]) {
  test(`incremental light matches a full relight after edits across chunk borders (seed ${seed})`, () => {
    const r = rng(seed);
    const blocks = Array.from({ length: N }, () => new Uint16Array(16 * 16 * HEIGHT));
    const yTop = 40;
    for (const b of blocks) {
      for (let y = 0; y < yTop; y++) for (let c = 0; c < 256; c++) if (r() < 0.45) b[(y << 8) | c] = blockId("stone");
    }
    const store = createStore();
    const light = createLight(store, true);
    const chunks = blocks.map((b, cx) => makeChunk(cx, b));
    for (const c of chunks) store.add(c);
    for (const c of chunks) light.lightChunk(c, tick);

    for (let i = 0; i < 60; i++) {
      const x = Math.floor(r() * 16 * N);
      const z = r() < 0.5 ? (r() < 0.5 ? 0 : 15) : Math.floor(r() * 16);
      const ry = Math.floor(r() * yTop);
      const id = IDS[Math.floor(r() * IDS.length)];
      chunks[x >> 4].blocks[(ry << 8) | ((z & 15) << 4) | (x & 15)] = id;
      light.update(x, ry + MIN_Y, z);
    }
    same(relit(chunks.map((c) => c.blocks)), chunks);
  });
}

for (const seed of [11, 12, 13, 14]) {
  for (const order of [[0, 1, 2], [2, 1, 0], [1, 0, 2], [0, 2, 1]]) {
    test(`chunks lit one by one in order ${order.join("")} end up like a full relight (seed ${seed})`, () => {
      const r = rng(seed);
      const blocks = Array.from({ length: N }, () => new Uint16Array(16 * 16 * HEIGHT));
      for (const b of blocks) {
        for (let y = 0; y < 50; y++) for (let c = 0; c < 256; c++) {
          const v = r();
          if (v < 0.4) b[(y << 8) | c] = blockId("stone");
          else if (v < 0.42) b[(y << 8) | c] = blockId("glowstone");
          else if (v < 0.44) b[(y << 8) | c] = blockId("oak_leaves");
        }
      }
      const want = relit(blocks);
      const store = createStore();
      const light = createLight(store, true);
      const chunks = blocks.map((b, cx) => makeChunk(cx, b));
      for (const k of order) {
        store.add(chunks[k]);
        light.lightChunk(chunks[k], tick);
      }
      same(want, chunks);
    });
  }
}
