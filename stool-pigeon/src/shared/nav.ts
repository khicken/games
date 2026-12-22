import type { MapDef, Vec } from "./contracts";
import { blocked, solidOf } from "./physics";

// Grid path search. Bots use it, and the map test uses it to prove that every point is reachable.
const STEP = 0.5;
type Grid = { w: number; h: number; x0: number; z0: number; free: Uint8Array };
const cache = new WeakMap<MapDef, Grid>();

function gridOf(map: MapDef): Grid {
  const hit = cache.get(map);
  if (hit) return hit;
  const s = solidOf(map);
  const { x0, z0, x1, z1 } = map.bounds;
  const w = Math.floor((x1 - x0) / STEP) + 1, h = Math.floor((z1 - z0) / STEP) + 1;
  const free = new Uint8Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) free[j * w + i] = blocked(s, x0 + i * STEP, z0 + j * STEP, 0.42) ? 0 : 1;
  const g = { w, h, x0, z0, free };
  cache.set(map, g);
  return g;
}
function cell(g: Grid, p: Vec): number {
  const ci = Math.round((p.x - g.x0) / STEP), cj = Math.round((p.z - g.z0) / STEP);
  for (let r = 0; r < 6; r++)
    for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++)
      if (i >= 0 && j >= 0 && i < g.w && j < g.h && Math.max(Math.abs(i - ci), Math.abs(j - cj)) === r && g.free[j * g.w + i]) return j * g.w + i;
  return -1;
}
const D8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

// Returns way points from a to b, or null when there is no path.
export function findPath(map: MapDef, a: Vec, b: Vec): Vec[] | null {
  const g = gridOf(map), from = cell(g, a), to = cell(g, b);
  if (from < 0 || to < 0) return null;
  const cost = new Float64Array(g.w * g.h).fill(Infinity), prev = new Int32Array(g.w * g.h).fill(-1);
  const heap: [number, number][] = [[0, from]];
  const ti = to % g.w, tj = (to / g.w) | 0;
  cost[from] = 0;
  while (heap.length) {
    const [, c] = heap[0];
    const last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      for (let i = 0; ; ) {
        let m = i;
        for (const k of [2 * i + 1, 2 * i + 2]) if (k < heap.length && heap[k][0] < heap[m][0]) m = k;
        if (m === i) break;
        [heap[i], heap[m]] = [heap[m], heap[i]];
        i = m;
      }
    }
    if (c === to) break;
    const ci = c % g.w, cj = (c / g.w) | 0;
    for (const [dx, dz] of D8) {
      const i = ci + dx, j = cj + dz, n = j * g.w + i;
      if (i < 0 || j < 0 || i >= g.w || j >= g.h || !g.free[n]) continue;
      if (dx && dz && (!g.free[cj * g.w + i] || !g.free[j * g.w + ci])) continue;
      const v = cost[c] + (dx && dz ? 1.414 : 1);
      if (v >= cost[n]) continue;
      cost[n] = v;
      prev[n] = c;
      heap.push([v + Math.hypot(i - ti, j - tj), n]);
      for (let k = heap.length - 1; k > 0; ) {
        const p = (k - 1) >> 1;
        if (heap[p][0] <= heap[k][0]) break;
        [heap[p], heap[k]] = [heap[k], heap[p]];
        k = p;
      }
    }
  }
  if (cost[to] === Infinity) return null;
  const out: Vec[] = [];
  for (let c = to; c >= 0; c = prev[c]) out.push({ x: g.x0 + (c % g.w) * STEP, z: g.z0 + ((c / g.w) | 0) * STEP });
  return out.reverse();
}
