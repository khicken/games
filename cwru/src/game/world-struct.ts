// Shared helpers for the built ground structures (world-rail.ts, world-bridges.ts): path sampling with baked
// heights, height-along-a-path lookups, a path proximity index, and collider tiling of rotated rectangles.

import type { Collider, Path, XZ } from "./contracts";

export interface Sample {
  x: number;
  y: number;
  z: number;
  /** Left unit normal (from the averaged tangent). */
  nx: number;
  nz: number;
  /** Distance along the path. */
  s: number;
}

/** Resample pts to at most `maxSeg` m apart; y from the baked per-vertex heights, or from `h` where there are none. */
export function samplePath(pts: XZ[], ys: Float32Array | null, h: (x: number, z: number) => number, maxSeg: number): Sample[] {
  const raw: { x: number; y: number; z: number }[] = [];
  for (let i = 0; i < pts.length; i++) {
    const [x, z] = pts[i], y = ys ? ys[i] : h(x, z);
    if (i > 0) {
      const [px, pz] = pts[i - 1], py = ys ? ys[i - 1] : h(px, pz), L = Math.hypot(x - px, z - pz), n = Math.max(1, Math.ceil(L / maxSeg));
      for (let k = 1; k < n; k++) {
        const f = k / n, sx = px + (x - px) * f, sz = pz + (z - pz) * f;
        raw.push({ x: sx, z: sz, y: ys ? py + (y - py) * f : h(sx, sz) });
      }
    }
    raw.push({ x, y, z });
  }
  const out: Sample[] = [];
  let s = 0;
  for (let i = 0; i < raw.length; i++) {
    const a = raw[Math.max(0, i - 1)], c = raw[Math.min(raw.length - 1, i + 1)];
    const tx = c.x - a.x, tz = c.z - a.z, tl = Math.hypot(tx, tz) || 1;
    if (i > 0) s += Math.hypot(raw[i].x - raw[i - 1].x, raw[i].z - raw[i - 1].z);
    out.push({ x: raw[i].x, y: raw[i].y, z: raw[i].z, nx: -tz / tl, nz: tx / tl, s });
  }
  return out;
}

/** Height function for points near a path with baked heights: the y of the nearest point on the centre line. */
export function heightAlong(pts: XZ[], ys: Float32Array): (x: number, z: number) => number {
  let hint = 1;
  const seg = (i: number, x: number, z: number) => {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i], dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz;
    const t = L ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L)) : 0;
    return { d: (x - ax - dx * t) ** 2 + (z - az - dz * t) ** 2, y: ys[i - 1] + (ys[i] - ys[i - 1]) * t };
  };
  return (x, z) => {
    if (pts.length < 2) return ys[0];
    // ribbons query in order along the path: try the last segment and its neighbours before a full scan
    let best = seg(hint, x, z), bi = hint;
    for (const i of [hint - 1, hint + 1]) {
      if (i < 1 || i >= pts.length) continue;
      const r = seg(i, x, z);
      if (r.d < best.d) { best = r; bi = i; }
    }
    if (best.d > 9) {
      for (let i = 1; i < pts.length; i++) {
        const r = seg(i, x, z);
        if (r.d < best.d) { best = r; bi = i; }
      }
    }
    hint = bi;
    return best.y;
  };
}

/** Grid of path segments for "is there a path (street, walk, track) within r of here" queries. */
export function pathIndex(paths: Path[], keep: (p: Path, i: number) => boolean) {
  const C = 10, grid = new Map<number, number[]>();
  const key = (i: number, j: number) => (i + 4096) * 8192 + (j + 4096);
  paths.forEach((p, idx) => {
    if (!keep(p, idx)) return;
    for (let i = 1; i < p.pts.length; i++) {
      const [ax, az] = p.pts[i - 1], [bx, bz] = p.pts[i], hw = p.width / 2 + 1;
      for (let a = Math.floor((Math.min(ax, bx) - hw) / C); a <= Math.floor((Math.max(ax, bx) + hw) / C); a++)
        for (let b = Math.floor((Math.min(az, bz) - hw) / C); b <= Math.floor((Math.max(az, bz) + hw) / C); b++) {
          const k = key(a, b), l = grid.get(k), v = idx * 4096 + i;
          if (l) l.push(v);
          else grid.set(k, [v]);
        }
    }
  });
  return {
    /** Clearance from (x, z) to the nearest kept path's edge (negative = on it), up to ~C m. */
    clear(x: number, z: number): number {
      const l = grid.get(key(Math.floor(x / C), Math.floor(z / C)));
      let best = C;
      if (!l) return best;
      for (const v of l) {
        const p = paths[Math.floor(v / 4096)], i = v % 4096;
        const [ax, az] = p.pts[i - 1], [bx, bz] = p.pts[i], dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz;
        const t = L ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L)) : 0;
        best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t) - p.width / 2);
      }
      return best;
    },
  };
}

/**
 * Colliders for a rotated rectangle from a to b, halfW to each side, split into tiles of at most `tile` m so the
 * axis-aligned boxes hug the shape. Top interpolates from topA to topB (each tile takes its higher end, so feet
 * never sink into a slope); every box is `depth` deep.
 */
export function tileRect(out: Collider[], ax: number, az: number, bx: number, bz: number, halfW: number, topA: number, topB: number, depth: number, tile = 1) {
  const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz);
  if (L < 1e-3) return;
  const ux = dx / L, uz = dz / L, nx = -uz, nz = ux;
  const nL = Math.max(1, Math.ceil(L / tile)), nW = Math.max(1, Math.ceil((2 * halfW) / tile));
  for (let i = 0; i < nL; i++) {
    const s0 = (L * i) / nL, s1 = (L * (i + 1)) / nL, top = Math.max(topA + ((topB - topA) * s0) / L, topA + ((topB - topA) * s1) / L);
    for (let j = 0; j < nW; j++) {
      const o0 = -halfW + (2 * halfW * j) / nW, o1 = -halfW + (2 * halfW * (j + 1)) / nW;
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (const s of [s0, s1])
        for (const o of [o0, o1]) {
          const x = ax + ux * s + nx * o, z = az + uz * s + nz * o;
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (z < z0) z0 = z;
          if (z > z1) z1 = z;
        }
      out.push({ minX: x0, maxX: x1, minZ: z0, maxZ: z1, minY: top - depth, maxY: top });
    }
  }
}

/** Colliders filling a polygon at a flat top: 1 m cells inside it, merged into runs along x. */
export function tilePoly(out: Collider[], poly: XZ[], inside: (x: number, z: number) => boolean, top: number, bottom: number, cell = 1) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const [x, z] of poly) {
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    z0 = Math.min(z0, z);
    z1 = Math.max(z1, z);
  }
  for (let z = z0; z < z1; z += cell) {
    let run = -1;
    for (let x = x0; x <= x1 + cell; x += cell) {
      const ins = x <= x1 && inside(x + cell / 2, z + cell / 2);
      if (ins && run < 0) run = x;
      if (!ins && run >= 0) {
        out.push({ minX: run, maxX: x, minZ: z, maxZ: z + cell, minY: bottom, maxY: top });
        run = -1;
      }
    }
  }
}
