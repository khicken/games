// Shrinks big static geometry before it goes to the GPU, and frees the CPU copy once it is there.
//  - unindexed triangle soup (boxes, walls) is indexed: each vertex is compared with the last few, which finds the two
//    shared corners of every quad without hashing a million vertices
//  - normals and vertex colours become 16-bit, interleaved (float32 positions and uvs are kept as they are)
// Nothing visible changes. Meshes whose geometry is read later by the game must opt out with userData.keepGeometry.

import * as THREE from "three";
import { prepareCells } from "./render-cull";

const WINDOW = 10;

function freeArray(this: { array: unknown }) {
  if ((window as unknown as { __cwruKeepGeo?: boolean }).__cwruKeepGeo) return; // scripts/placement-test.mjs reads the meshes
  this.array = null;
}

/** Pack every large static mesh under `root`. A step generator (loading.ts): yields often, safe to stop between. */
export function* packGeometry(root: THREE.Object3D): Generator<void, void, void> {
  const done = new Set<THREE.BufferGeometry>();
  const list: THREE.BufferGeometry[] = [];
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || (m as unknown as THREE.InstancedMesh).isInstancedMesh || m.userData.keepGeometry || m.morphTargetInfluences) return;
    if (!done.has(m.geometry)) list.push(m.geometry);
    done.add(m.geometry);
  });
  for (const g of list) {
    yield* pack(g);
    yield;
  }
}

function* pack(g: THREE.BufferGeometry): Generator<void, void, void> {
  const pos = g.getAttribute("position");
  if (!pos || pos.count < 1500) return;
  const names = Object.keys(g.attributes);
  for (const k of names) {
    const a = g.attributes[k] as THREE.BufferAttribute;
    if ((a as unknown as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute || !(a.array instanceof Float32Array) || a.normalized) return;
  }
  if (!g.boundingSphere) g.computeBoundingSphere();
  const n = pos.count;
  const src = names.map((k) => ({ k, a: g.attributes[k].array as Float32Array, s: g.attributes[k].itemSize }));

  // 1. index
  let count = n;
  let keep: Uint32Array | null = null; // old index of each kept vertex
  if (!g.index) {
    const map = new Uint32Array(n);
    keep = new Uint32Array(n);
    count = 0;
    for (let i = 0; i < n; i++) {
      let hit = -1;
      for (let j = count - 1; j >= 0 && j >= count - WINDOW && hit < 0; j--) {
        const o = keep[j];
        let same = true;
        for (let c = 0; c < src.length && same; c++) {
          const { a, s } = src[c];
          for (let e = 0; e < s; e++)
            if (a[i * s + e] !== a[o * s + e]) {
              same = false;
              break;
            }
        }
        if (same) hit = j;
      }
      if (hit < 0) {
        hit = count++;
        keep[hit] = i;
      }
      map[i] = hit;
      if ((i & 0x7fff) === 0x7fff) yield;
    }
    g.setIndex(new THREE.BufferAttribute(count < 65536 ? new Uint16Array(map) : map, 1));
  }

  // 2. attributes
  const small = src.filter(({ k, a, s }) => {
    if (s !== 3 || (k !== "normal" && k !== "color")) return false;
    for (let i = 0; i < a.length; i++) if (!(a[i] >= -1.0001 && a[i] <= 1.0001)) return false; // HDR colours stay float
    return true;
  });
  for (const { k, a, s } of src) {
    if (small.some((x) => x.k === k)) continue;
    if (!keep) continue;
    const out = new Float32Array(count * s);
    for (let i = 0; i < count; i++) for (let e = 0; e < s; e++) out[i * s + e] = a[keep[i] * s + e];
    g.setAttribute(k, new THREE.BufferAttribute(out, s));
  }
  yield;
  if (small.length) {
    const stride = small.length * 4;
    const out = new Int16Array(count * stride);
    const ib = new THREE.InterleavedBuffer(out, stride);
    small.forEach(({ k, a }, c) => {
      for (let i = 0; i < count; i++) {
        const o = (keep ? keep[i] : i) * 3, d = i * stride + c * 4;
        for (let e = 0; e < 3; e++) out[d + e] = Math.round(Math.max(-1, Math.min(1, a[o + e])) * 32767);
      }
      g.setAttribute(k, new THREE.InterleavedBufferAttribute(ib, 3, c * 4, true));
    });
    ib.onUpload(freeArray as never);
  }
  yield;
  prepareCells(g); // sorts the triangles for culling while they can still be read
  for (const k of names) {
    const a = g.attributes[k] as THREE.BufferAttribute;
    if (!(a as unknown as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute) a.onUpload(freeArray as never);
  }
  g.index?.onUpload(freeArray as never);
}
