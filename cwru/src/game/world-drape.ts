// Lays flat shapes on the terrain mesh exactly: each triangle is cut along the mesh's own triangle edges, so every piece
// lies flat on one ground triangle, `lift` above it. Nothing pokes through, floats, or shows a step or a crack.

import type { Terrain } from "./world-geom";

type Poly = number[]; // x, z, x, z, ... convex

/** Splits a convex polygon at f = k, where f = a x + b z + c. `lo` gets f <= k, `hi` f >= k. */
function split(p: Poly, a: number, b: number, c: number, k: number, lo: Poly, hi: Poly) {
  lo.length = hi.length = 0;
  const n = p.length;
  for (let i = 0; i < n; i += 2) {
    const x = p[i], z = p[i + 1], j = (i + 2) % n, x2 = p[j], z2 = p[j + 1];
    let d = a * x + b * z + c - k, d2 = a * x2 + b * z2 + c - k;
    if (Math.abs(d) < 1e-5) d = 0;
    if (Math.abs(d2) < 1e-5) d2 = 0;
    if (d <= 0) lo.push(x, z);
    if (d >= 0) hi.push(x, z);
    if (d * d2 < 0) {
      // from the same end whichever side asks, so neighbours get the same point
      const t = x < x2 || (x === x2 && z < z2) ? d / (d - d2) : 1 - d2 / (d2 - d);
      const qx = x + (x2 - x) * t, qz = z + (z2 - z) * t;
      lo.push(qx, qz);
      hi.push(qx, qz);
    }
  }
}

export interface Drape {
  /** Adds a triangle (or any convex polygon, x z x z ...), facing up. */
  add(poly: number[], lift: number): void;
}

/** Appends to pos / uv / idx; vertices less than 2 mm apart at one lift are shared. uv = world metres / meters. */
export function createDrape(t: Terrain, pos: number[], uv: number[], idx: number[], meters: number): Drape {
  const layers = new Map<number, Map<number, number>>(), s = 1 / t.step, cx = -t.minX * s, cz = -t.minZ * s;
  let lift = 0, at = new Map<number, number>();
  const vert = (x: number, z: number) => {
    const k = Math.round((x - t.minX) * 500) * 4194304 + Math.round((z - t.minZ) * 500);
    let v = at.get(k);
    if (v === undefined) {
      at.set(k, (v = pos.length / 3));
      pos.push(x, t.at(x, z) + lift, z);
      uv.push(x / meters, z / meters);
    }
    return v;
  };
  const ids: number[] = [];
  const emit = (p: Poly) => {
    if (p.length < 6) return;
    ids.length = 0;
    for (let i = 0; i < p.length; i += 2) {
      const v = vert(p[i], p[i + 1]);
      if (v !== ids[ids.length - 1] && v !== ids[0]) ids.push(v);
    }
    let a2 = 0;
    for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) a2 += p[j] * p[i + 1] - p[i] * p[j + 1];
    if (Math.abs(a2) < 1e-5) return;
    for (let i = 1; i < ids.length - 1; i++) a2 > 0 ? idx.push(ids[0], ids[i + 1], ids[i]) : idx.push(ids[0], ids[i], ids[i + 1]);
  };
  // first along the 2 x 2 blocks' lines (world-geom.ts flatTriangles); a piece on a flat big triangle is done, others
  // are cut again along the grid's own lines
  const flat = t.flat, bc = (t.cols - 1) / 2;
  const cut = (p: Poly, fam: number, sc = flat ? 0.5 : 1): void => {
    if (fam === 3) {
      if (sc === 1) return emit(p);
      let mx = 0, mz = 0;
      for (let i = 0; i < p.length; i += 2) (mx += p[i]), (mz += p[i + 1]);
      const u = ((mx * 2) / p.length - t.minX) * s * 0.5, v = ((mz * 2) / p.length - t.minZ) * s * 0.5;
      const bi = Math.min(bc - 1, Math.max(0, Math.floor(u))), bj = Math.min((t.rows - 1) / 2 - 1, Math.max(0, Math.floor(v)));
      return flat![(bj * bc + bi) * 2 + (u - bi >= v - bj ? 0 : 1)] ? emit(p) : cut(p, 0, 1);
    }
    const a = fam === 1 ? 0 : s * sc, b = fam === 0 ? 0 : fam === 1 ? s * sc : -s * sc, c = (fam === 0 ? cx : fam === 1 ? cz : cx - cz) * sc;
    let mn = Infinity, mx = -Infinity;
    for (let i = 0; i < p.length; i += 2) {
      const f = a * p[i] + b * p[i + 1] + c;
      if (f < mn) mn = f;
      if (f > mx) mx = f;
    }
    let rest = p;
    for (let k = Math.ceil(mn + 1e-5); k < mx - 1e-5; k++) {
      const lo: Poly = [], hi: Poly = [];
      split(rest, a, b, c, k, lo, hi);
      if (lo.length >= 6) cut(lo, fam + 1, sc);
      rest = hi;
    }
    if (rest.length >= 6) cut(rest, fam + 1, sc);
  };
  return {
    add(poly, l) {
      lift = l;
      at = layers.get(l) || at;
      if (!layers.has(l)) layers.set(l, (at = new Map()));
      cut(poly, 0);
    },
  };
}
