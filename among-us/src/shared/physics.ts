import { PLAYER_R, type Box, type MapDef, type Vec } from "./contracts";

const CELL = 4;
export type Solid = { boxes: Box[]; near(x: number, z: number): readonly Box[]; bounds: MapDef["bounds"] };
const cache = new WeakMap<MapDef, Solid>();

export function solidOf(map: MapDef): Solid {
  const hit = cache.get(map);
  if (hit) return hit;
  const grid = new Map<number, Box[]>();
  const key = (i: number, j: number) => i * 4096 + j;
  for (const b of map.boxes)
    for (let i = Math.floor((b.x0 - 1) / CELL); i <= Math.floor((b.x1 + 1) / CELL); i++)
      for (let j = Math.floor((b.z0 - 1) / CELL); j <= Math.floor((b.z1 + 1) / CELL); j++) {
        const k = key(i, j);
        const list = grid.get(k);
        if (list) list.push(b);
        else grid.set(k, [b]);
      }
  const none: Box[] = [];
  const s: Solid = { boxes: map.boxes, bounds: map.bounds, near: (x, z) => grid.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) ?? none };
  cache.set(map, s);
  return s;
}

export function blocked(s: Solid, x: number, z: number, r = PLAYER_R): boolean {
  const b = s.bounds;
  if (x < b.x0 + r || x > b.x1 - r || z < b.z0 + r || z > b.z1 - r) return true;
  for (const k of s.near(x, z)) {
    const dx = x - Math.max(k.x0, Math.min(x, k.x1));
    const dz = z - Math.max(k.z0, Math.min(z, k.z1));
    if (dx * dx + dz * dz < r * r - 1e-6) return true;
  }
  return false;
}

// Moves p by (dx, dz) and slides along boxes. Changes p in place.
export function move(s: Solid, p: Vec, dx: number, dz: number, r = PLAYER_R): void {
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / (r * 0.5)));
  const b = s.bounds;
  for (let i = 0; i < n; i++) {
    p.x += dx / n;
    p.z += dz / n;
    for (let pass = 0; pass < 2; pass++)
      for (const k of s.near(p.x, p.z)) {
        const cx = Math.max(k.x0, Math.min(p.x, k.x1));
        const cz = Math.max(k.z0, Math.min(p.z, k.z1));
        const ex = p.x - cx;
        const ez = p.z - cz;
        const d2 = ex * ex + ez * ez;
        if (d2 >= r * r) continue;
        if (d2 > 1e-9) {
          const d = Math.sqrt(d2);
          p.x = cx + (ex / d) * r;
          p.z = cz + (ez / d) * r;
        } else {
          // The center is inside the box: leave by the nearest side.
          const l = p.x - k.x0, q = k.x1 - p.x, u = p.z - k.z0, v = k.z1 - p.z;
          const m = Math.min(l, q, u, v);
          if (m === l) p.x = k.x0 - r;
          else if (m === q) p.x = k.x1 + r;
          else if (m === u) p.z = k.z0 - r;
          else p.z = k.z1 + r;
        }
      }
    p.x = Math.max(b.x0 + r, Math.min(b.x1 - r, p.x));
    p.z = Math.max(b.z0 + r, Math.min(b.z1 - r, p.z));
  }
}

// True when no sight-blocking box (h >= 1.6) is between a and b.
export function sees(s: Solid, a: Vec, b: Vec): boolean {
  const dx = b.x - a.x, dz = b.z - a.z;
  for (const k of s.boxes) {
    if (k.h < 1.6) continue;
    let t0 = 0, t1 = 1;
    if (Math.abs(dx) < 1e-9) { if (a.x < k.x0 || a.x > k.x1) continue; }
    else {
      const u = (k.x0 - a.x) / dx, v = (k.x1 - a.x) / dx;
      t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v));
    }
    if (Math.abs(dz) < 1e-9) { if (a.z < k.z0 || a.z > k.z1) continue; }
    else {
      const u = (k.z0 - a.z) / dz, v = (k.z1 - a.z) / dz;
      t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v));
    }
    if (t0 < t1) return false;
  }
  return true;
}

export const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.z - b.z);
