import * as THREE from "three";
import type { MeshBuffers } from "../contracts";

// three multi-draws a mesh flagged isBatchedMesh and binds its batchingTexture and batchingIdTexture,
// so a page reuses those names for the section offsets and the draw-to-slot map.
// Vertex data lives only on the GPU (GLBufferAttribute plus bufferSubData). Positions are Int16 in 1/1024 block.
export const PAGE_VERTS = 1 << 18;
const TEX = 64;
const MAX_SLOTS = TEX * TEX;
export const POS_SCALE = 1024;
const GL_BYTE = 0x1401, GL_SHORT = 0x1402, GL_USHORT = 0x1403;
const ATTRS: [string, number, number, number, boolean][] = [
  ["position", GL_SHORT, 2, 3, false],
  ["aUv", GL_BYTE, 1, 4, false],
  ["aLight", GL_BYTE, 1, 2, true],
  ["aColor", GL_BYTE, 1, 4, true],
  ["aLayer", GL_USHORT, 2, 2, false],
];
let sharedIndex: THREE.BufferAttribute | null = null;
function quadIndex() {
  if (sharedIndex) return sharedIndex;
  const a = new Uint32Array((PAGE_VERTS * 3) / 2);
  for (let q = 0, i = 0; q < PAGE_VERTS / 4; q++, i += 6) {
    const v = q * 4;
    a[i] = v; a[i + 1] = v + 1; a[i + 2] = v + 2; a[i + 3] = v; a[i + 4] = v + 2; a[i + 5] = v + 3;
  }
  return (sharedIndex = new THREE.BufferAttribute(a, 1));
}
let posScratch = new Int16Array(3 * 16384);

const CLASS: number[] = [];
for (let s = 64; s < PAGE_VERTS; s = Math.ceil((s * 1.25) / 4) * 4) CLASS.push(s);
CLASS.push(PAGE_VERTS);
function classOf(n: number) {
  let lo = 0, hi = CLASS.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (CLASS[mid] >= n) hi = mid;
    else lo = mid + 1;
  }
  return lo;
}

interface Page extends THREE.Mesh {
  buffers: WebGLBuffer[];
  next: number;
  // Free vertex ranges below `next`, sorted by start; neighbors merge on release so sizes can be reused across classes.
  freeStart: number[];
  freeLen: number[];
  live: Set<Slot>;
  used: number;
  freeIds: number[];
  nextId: number;
  count: number;
  offsets: Float32Array;
  offsetsDirty: boolean;
  starts: Int32Array;
  counts: Int32Array;
  ids: Uint32Array;
}

interface Slot {
  key: number;
  page: Page;
  id: number;
  start: number;
  cls: number;
  indexCount: number;
  verts: number;
}

const noRaycast = () => {};

export function createSectionBatches(gl: WebGL2RenderingContext, parent: THREE.Object3D, material: THREE.Material, renderOrder: number, name: string) {
  const pages: Page[] = [];
  const slots = new Map<number, Slot>();

  function newPage(): Page {
    const g = new THREE.BufferGeometry();
    const buffers: WebGLBuffer[] = [];
    for (const [n, type, bytes, size, norm] of ATTRS) {
      const buf = gl.createBuffer()!;
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, PAGE_VERTS * size * bytes, gl.DYNAMIC_DRAW);
      buffers.push(buf);
      g.setAttribute(n, new THREE.GLBufferAttribute(buf, type, size, bytes as 1 | 2 | 4, PAGE_VERTS, norm) as unknown as THREE.BufferAttribute);
    }
    g.setIndex(quadIndex());
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Infinity);
    const offsets = new Float32Array(MAX_SLOTS * 4);
    const ids = new Uint32Array(MAX_SLOTS);
    const offTex = new THREE.DataTexture(offsets, TEX, TEX, THREE.RGBAFormat, THREE.FloatType);
    const idTex = new THREE.DataTexture(ids, TEX, TEX, THREE.RedIntegerFormat, THREE.UnsignedIntType);
    const p = Object.assign(new THREE.Mesh(g, material), {
      buffers, next: 0, freeStart: [] as number[], freeLen: [] as number[], live: new Set<Slot>(), used: 0, freeIds: [] as number[], nextId: 0, count: 0,
      offsets, offsetsDirty: false, starts: new Int32Array(MAX_SLOTS), counts: new Int32Array(MAX_SLOTS), ids,
    }) as Page;
    const raw = p as unknown as Record<string, unknown>;
    raw.isBatchedMesh = true;
    raw._matricesTexture = offTex;
    raw._indirectTexture = idTex;
    raw._colorsTexture = null;
    raw._multiDrawStarts = p.starts;
    raw._multiDrawCounts = p.counts;
    raw._multiDrawCount = 0;
    p.raycast = noRaycast;
    p.frustumCulled = false;
    p.matrixAutoUpdate = false;
    p.renderOrder = renderOrder;
    p.name = name;
    p.visible = false;
    parent.add(p);
    pages.push(p);
    return p;
  }

  const hasId = (p: Page) => p.freeIds.length > 0 || p.nextId < MAX_SLOTS;

  // Best fit over every page's free ranges, then the unused tail of a page, then a new page.
  function alloc(key: number, cls: number, skip?: Page): Slot | null {
    const size = CLASS[cls];
    let bestPage: Page | null = null, bestIdx = -1, bestLen = Infinity;
    for (const p of pages) {
      if (p === skip || !hasId(p) || (skip && !p.live.size)) continue;
      for (let i = 0; i < p.freeLen.length; i++) {
        const len = p.freeLen[i];
        if (len >= size && len < bestLen) {
          bestPage = p;
          bestIdx = i;
          bestLen = len;
          if (len === size) break;
        }
      }
    }
    if (bestPage) {
      const start = bestPage.freeStart[bestIdx];
      if (bestLen === size) {
        bestPage.freeStart.splice(bestIdx, 1);
        bestPage.freeLen.splice(bestIdx, 1);
      } else {
        bestPage.freeStart[bestIdx] += size;
        bestPage.freeLen[bestIdx] -= size;
      }
      return take(key, bestPage, cls, start);
    }
    for (const p of pages) if (p !== skip && !(skip && !p.live.size) && p.next + size <= PAGE_VERTS && hasId(p)) return bump(key, p, cls);
    return skip ? null : bump(key, newPage(), cls);
  }

  function bump(key: number, p: Page, cls: number): Slot {
    const start = p.next;
    p.next += CLASS[cls];
    return take(key, p, cls, start);
  }

  function take(key: number, p: Page, cls: number, start: number): Slot {
    const id = p.freeIds.length ? p.freeIds.pop()! : p.nextId++;
    const s: Slot = { key, page: p, id, start, cls, indexCount: 0, verts: 0 };
    p.live.add(s);
    p.used += CLASS[cls];
    return s;
  }

  function release(s: Slot) {
    const p = s.page;
    p.freeIds.push(s.id);
    p.live.delete(s);
    p.used -= CLASS[s.cls];
    if (p.live.size === 0) {
      resetPage(p);
      return;
    }
    let start = s.start, len = CLASS[s.cls];
    const fs = p.freeStart, fl = p.freeLen;
    let i = 0;
    while (i < fs.length && fs[i] < start) i++;
    if (i > 0 && fs[i - 1] + fl[i - 1] === start) {
      i--;
      start = fs[i];
      len += fl[i];
      fs.splice(i, 1);
      fl.splice(i, 1);
    }
    if (i < fs.length && start + len === fs[i]) {
      len += fl[i];
      fs.splice(i, 1);
      fl.splice(i, 1);
    }
    if (start + len === p.next) p.next = start;
    else {
      fs.splice(i, 0, start);
      fl.splice(i, 0, len);
    }
  }

  // An empty page starts over; keep one spare per layer and give the rest back to the GPU.
  function resetPage(p: Page) {
    p.next = 0;
    p.freeStart.length = p.freeLen.length = 0;
    p.freeIds.length = 0;
    p.nextId = 0;
    let empty = 0;
    for (const q of pages) if (q.live.size === 0) empty++;
    if (empty > 1) {
      pages.splice(pages.indexOf(p), 1);
      disposePage(p);
    }
  }

  function disposePage(p: Page) {
    const raw = p as unknown as Record<string, THREE.DataTexture>;
    parent.remove(p);
    p.geometry.dispose();
    for (const buf of p.buffers) gl.deleteBuffer(buf);
    raw._matricesTexture.dispose();
    raw._indirectTexture.dispose();
  }

  function set(key: number, b: MeshBuffers, ox: number, oy: number, oz: number) {
    const n = b.attributes.position.array.length / 3;
    let s = slots.get(key);
    if (s && CLASS[s.cls] < n) {
      release(s);
      s = undefined;
    }
    if (!s) {
      s = alloc(key, classOf(n))!;
      slots.set(key, s);
    }
    const pos = b.attributes.position.array;
    if (posScratch.length < pos.length) posScratch = new Int16Array(pos.length * 2);
    for (let i = 0; i < pos.length; i++) posScratch[i] = Math.round(pos[i] * POS_SCALE);
    for (let a = 0; a < ATTRS.length; a++) {
      const [name, , bytes, size] = ATTRS[a];
      gl.bindBuffer(gl.ARRAY_BUFFER, s.page.buffers[a]);
      if (a === 0) gl.bufferSubData(gl.ARRAY_BUFFER, s.start * size * bytes, posScratch, 0, n * size);
      else gl.bufferSubData(gl.ARRAY_BUFFER, s.start * size * bytes, b.attributes[name].array);
    }
    s.indexCount = (n / 4) * 6;
    s.verts = n;
    const o = s.id * 4;
    s.page.offsets[o] = ox;
    s.page.offsets[o + 1] = oy;
    s.page.offsets[o + 2] = oz;
    s.page.offsetsDirty = true;
  }

  function remove(key: number) {
    const s = slots.get(key);
    if (!s) return;
    release(s);
    slots.delete(key);
  }

  // Sections come and go as the player moves, which leaves pages half empty. When the free space adds up to
  // more than a page, move the emptiest page's slots into the others on the GPU so that page can be freed.
  // This runs before the draw lists are built, so no frame draws a moved slot from its old place.
  const MOVES_PER_FRAME = 48;
  function compact() {
    if (pages.length < 2) return;
    let used = 0;
    let victim: Page | null = null;
    for (const p of pages) {
      used += p.used;
      if (p.live.size && (!victim || p.used < victim.used)) victim = p;
    }
    if (!victim || pages.length * PAGE_VERTS - used < PAGE_VERTS * 1.5) return;
    let moved = 0;
    for (const s of victim.live) {
      if (moved++ >= MOVES_PER_FRAME) break;
      const ns = alloc(s.key, s.cls, victim);
      if (!ns) break;
      const from = s.page, to = ns.page;
      for (let a = 0; a < ATTRS.length; a++) {
        const stride = ATTRS[a][2] * ATTRS[a][3];
        gl.bindBuffer(gl.COPY_READ_BUFFER, from.buffers[a]);
        gl.bindBuffer(gl.COPY_WRITE_BUFFER, to.buffers[a]);
        gl.copyBufferSubData(gl.COPY_READ_BUFFER, gl.COPY_WRITE_BUFFER, s.start * stride, ns.start * stride, s.verts * stride);
      }
      ns.indexCount = s.indexCount;
      ns.verts = s.verts;
      to.offsets.set(from.offsets.subarray(s.id * 4, s.id * 4 + 4), ns.id * 4);
      to.offsetsDirty = true;
      slots.set(s.key, ns);
      release(s);
    }
  }

  function begin() {
    compact();
    for (const p of pages) p.count = 0;
  }

  function draw(key: number) {
    const s = slots.get(key);
    if (!s) return;
    const p = s.page;
    p.starts[p.count] = ((s.start * 3) / 2) * 4;
    p.counts[p.count] = s.indexCount;
    p.ids[p.count] = s.id;
    p.count++;
  }

  function end() {
    for (const p of pages) {
      const raw = p as unknown as Record<string, unknown>;
      raw._multiDrawCount = p.count;
      p.visible = p.count > 0;
      if (p.count) (raw._indirectTexture as THREE.DataTexture).needsUpdate = true;
      if (p.offsetsDirty) {
        p.offsetsDirty = false;
        (raw._matricesTexture as THREE.DataTexture).needsUpdate = true;
      }
    }
  }

  function usedVerts() {
    let n = 0;
    for (const s of slots.values()) n += s.verts;
    return n;
  }

  function dispose() {
    for (const p of pages) disposePage(p);
    pages.length = 0;
    slots.clear();
  }

  // Where a section's vertices sit, for tests.
  function slotOf(key: number) {
    const s = slots.get(key);
    return s ? { buffers: s.page.buffers, start: s.start, verts: s.verts } : null;
  }

  return { set, remove, has: (key: number) => slots.has(key), slotOf, begin, draw, end, dispose, pageCount: () => pages.length, usedVerts };
}

export type SectionBatches = ReturnType<typeof createSectionBatches>;
