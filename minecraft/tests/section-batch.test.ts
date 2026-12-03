// Run: npx tsx --test tests/section-batch.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { createSectionBatches, PAGE_VERTS } from "../src/game/render/section-batch";
import type { MeshBuffers } from "../src/game/contracts";

// Buffers are byte arrays, so moved or overlapping slots show up as wrong bytes.
function fakeGl() {
  const mem = new Map<object, Uint8Array>();
  const bound: Record<number, object | null> = {};
  const bytes = (src: ArrayBufferView, so = 0, len?: number) => {
    const el = (src as Uint8Array).BYTES_PER_ELEMENT;
    const n = len ?? (src as Uint8Array).length - so;
    return new Uint8Array(src.buffer, src.byteOffset + so * el, n * el);
  };
  const gl = {
    ARRAY_BUFFER: 1,
    COPY_READ_BUFFER: 2,
    COPY_WRITE_BUFFER: 3,
    DYNAMIC_DRAW: 0,
    createBuffer: () => ({}),
    deleteBuffer: (b: object) => mem.delete(b),
    bindBuffer: (t: number, b: object) => (bound[t] = b),
    bufferData: (t: number, size: number) => mem.set(bound[t]!, new Uint8Array(size)),
    bufferSubData: (t: number, off: number, src: ArrayBufferView, so?: number, len?: number) => mem.get(bound[t]!)!.set(bytes(src, so, len), off),
    copyBufferSubData: (r: number, w: number, ro: number, wo: number, n: number) =>
      mem.get(bound[w]!)!.set(mem.get(bound[r]!)!.slice(ro, ro + n), wo),
  };
  return { gl: gl as unknown as WebGL2RenderingContext, mem };
}

// aLayer (attribute 4, two Uint16 per vertex) carries the key, so every vertex says which section owns it.
function buffers(key: number, verts: number): MeshBuffers {
  return {
    attributes: {
      position: { array: new Float32Array(verts * 3), itemSize: 3 },
      aUv: { array: new Uint8Array(verts * 4), itemSize: 4 },
      aLight: { array: new Uint8Array(verts * 2), itemSize: 2 },
      aColor: { array: new Uint8Array(verts * 4), itemSize: 4 },
      aLayer: { array: new Uint16Array(verts * 2).fill(key), itemSize: 2 },
    },
    index: new Uint32Array((verts / 4) * 6),
  };
}

test("section pages are compacted and freed, and every live slot keeps its own vertices", () => {
  const { gl, mem } = fakeGl();
  const b = createSectionBatches(gl, new THREE.Group(), new THREE.MeshBasicMaterial(), 0, "t");
  let seed = 7;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const live = new Set<number>();
  const check = () => {
    for (const k of live) {
      const s = b.slotOf(k)!;
      const a = new Uint16Array(mem.get(s.buffers[4])!.buffer, s.start * 4, s.verts * 2);
      assert.ok(a.every((v) => v === k), `section ${k} lost its vertices`);
    }
  };
  // Walk: big sections in one stretch, small ones in the next, so freed space does not fit new sizes.
  let peak = 0;
  for (let key = 0; key < 12000; key++) {
    const big = Math.floor(key / 1500) % 2 === 0;
    const verts = 4 * Math.floor(1 + rnd() * (big ? 6000 : 300));
    b.set(key, buffers(key, verts), 0, 0, 0);
    live.add(key);
    if (key >= 800) {
      b.remove(key - 800);
      live.delete(key - 800);
    }
    b.begin();
    b.end();
    peak = Math.max(peak, b.pageCount());
    if (key % 997 === 0) check();
  }
  for (let i = 0; i < 400; i++) {
    b.begin();
    b.end();
  }
  check();
  let used = 0;
  for (const k of live) used += b.slotOf(k)!.verts;
  assert.ok(b.pageCount() <= Math.ceil(used / PAGE_VERTS) + 2, `${b.pageCount()} pages for ${used} verts (peak ${peak})`);
  for (const k of live) b.remove(k);
  assert.equal(b.pageCount(), 1, "empty pages are given back, one spare kept");
  b.dispose();
  assert.equal(mem.size, 0);
});
