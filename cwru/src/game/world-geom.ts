// Small geometry helpers shared by the world-* modules.

import * as THREE from "three";
import type { CampusData, XZ } from "./contracts";

export function pointInRing(x: number, z: number, r: XZ[]): boolean {
  let ins = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const xi = r[i][0], zi = r[i][1], xj = r[j][0], zj = r[j][1];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) ins = !ins;
  }
  return ins;
}

export function pointInPoly(x: number, z: number, poly: XZ[], holes?: XZ[][]): boolean {
  if (!pointInRing(x, z, poly)) return false;
  if (holes) for (const h of holes) if (pointInRing(x, z, h)) return false;
  return true;
}

export function ringArea(r: XZ[]): number {
  let a = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1];
  return Math.abs(a / 2);
}

export function ringBox(r: XZ[]): [number, number, number, number] {
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
  for (const p of r) {
    if (p[0] < a) a = p[0];
    if (p[1] < b) b = p[1];
    if (p[0] > c) c = p[0];
    if (p[1] > d) d = p[1];
  }
  return [a, b, c, d];
}

/** Triangulate a polygon with holes. Returns flat XZ vertex list and triangle indices. */
export function triangulate(poly: XZ[], holes?: XZ[][]): { pts: XZ[]; idx: number[] } {
  const c = poly.map((p) => new THREE.Vector2(p[0], p[1]));
  const hs = (holes || []).map((h) => h.map((p) => new THREE.Vector2(p[0], p[1])));
  const tris = THREE.ShapeUtils.triangulateShape(c, hs);
  const pts: XZ[] = [...poly, ...(holes || []).flat()];
  const idx: number[] = [];
  for (const t of tris) idx.push(t[0], t[1], t[2]);
  return { pts, idx };
}

/**
 * Terrain sampler matching the ground mesh exactly: the mesh is a grid of `sub` x the data step with vertices
 * from bilinear samples, split along one diagonal. Sampling the same triangles means paths and props never sink.
 * `sub` < 1 coarsens instead (0.5 = every other data sample); the mesh then stops up to one coarse cell short of
 * the data edge.
 */
export function createTerrain(data: CampusData, sub: number) {
  const t = data.terrain, b = data.bounds;
  const bil = (x: number, z: number) => {
    const fx = Math.min(t.cols - 1.0001, Math.max(0, (x - b.minX) / t.step));
    const fz = Math.min(t.rows - 1.0001, Math.max(0, (z - b.minZ) / t.step));
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, h = t.h, c = t.cols;
    return (h[j * c + i] * (1 - u) + h[j * c + i + 1] * u) * (1 - v) + (h[(j + 1) * c + i] * (1 - u) + h[(j + 1) * c + i + 1] * u) * v;
  };
  const step = t.step / sub;
  const cols = Math.floor((t.cols - 1) * sub + 1e-6) + 1, rows = Math.floor((t.rows - 1) * sub + 1e-6) + 1;
  const H = new Float32Array(cols * rows);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) H[j * cols + i] = bil(b.minX + i * step, b.minZ + j * step);
  const x1 = b.minX + (cols - 1) * step, z1 = b.minZ + (rows - 1) * step;
  return {
    /** Flat 2 x 2 blocks: see flatTriangles. */
    flat: flatTriangles(H, cols, rows),
    step,
    cols,
    rows,
    H,
    minX: b.minX,
    minZ: b.minZ,
    maxX: x1,
    maxZ: z1,
    /** Height on the mesh triangles (diagonal from (i,j) to (i+1,j+1)). */
    at(x: number, z: number): number {
      const fx = Math.min(cols - 1.0001, Math.max(0, (x - b.minX) / step));
      const fz = Math.min(rows - 1.0001, Math.max(0, (z - b.minZ) / step));
      const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
      const h00 = H[j * cols + i], h10 = H[j * cols + i + 1], h01 = H[(j + 1) * cols + i], h11 = H[(j + 1) * cols + i + 1];
      return u >= v ? h00 + (h10 - h00) * u + (h11 - h10) * v : h00 + (h11 - h01) * u + (h01 - h00) * v;
    },
  };
}
export type Terrain = ReturnType<typeof createTerrain>;

/**
 * The ground is a grid of 2 x 2 blocks (5 m on the 2.5 m grid). Where a block's in-between nodes lie on its two big
 * triangles (build-campus.mjs puts most of them there), each big triangle is flat and is drawn and draped as one piece.
 * flat[(bj * bc + bi) * 2 + h]: h 0 = the triangle on the +x side of the block's diagonal, 1 = the +z side; bc = (cols - 1) / 2.
 * Null when the grid has an odd number of cells either way.
 */
function flatTriangles(H: Float32Array, cols: number, rows: number): Uint8Array | null {
  if ((cols - 1) & 1 || (rows - 1) & 1) return null;
  const bc = (cols - 1) / 2, br = (rows - 1) / 2, f = new Uint8Array(bc * br * 2);
  const on = (k: number, a: number, b: number) => Math.abs(H[k] - (H[a] + H[b]) / 2) < 1e-3;
  for (let bj = 0; bj < br; bj++)
    for (let bi = 0; bi < bc; bi++) {
      const a = 2 * bj * cols + 2 * bi, b = a + 2, c = a + 2 * cols + 2, d = a + 2 * cols;
      if (!on(a + cols + 1, a, c)) continue;
      const q = (bj * bc + bi) * 2;
      f[q] = +(on(a + 1, a, b) && on(a + cols + 2, b, c));
      f[q + 1] = +(on(a + cols, a, d) && on(a + 2 * cols + 1, d, c));
    }
  return f;
}

/** Deterministic xorshift RNG. */
export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}
