// Where the streets and walks really are (campus.ts ribbons with their fitted half-widths), so whatever is placed on the
// map can stay off them. The one rule: nothing that stands up stands on a street, a drive or a walk.

import type { CampusData, XZ } from "./contracts";
import { CAMPUS, CAMPUS_EXTRA } from "./data/campus";

interface Strip { ax: number; az: number; ux: number; uz: number; L: number; l0: number; r0: number; l1: number; r1: number; step: boolean; j0: boolean; j1: boolean }
const CELL = 8, PAD = 3;

export class Pavement {
  private grid = new Map<number, Strip[]>();
  constructor(data: CampusData) {
    const flags = data === CAMPUS ? CAMPUS_EXTRA.pathFlags : null;
    data.paths.forEach((p, i) => {
      // bridges, covered walks and skywalks pass over or through things
      if (p.kind === "rail" || (flags && flags[i] & (4 | 32 | 64))) return;
      const h = p.width / 2, w = p.sides;
      for (let k = 1; k < p.pts.length; k++) {
        const [ax, az] = p.pts[k - 1], [bx, bz] = p.pts[k], L = Math.hypot(bx - ax, bz - az);
        if (L < 1e-6) continue;
        const s: Strip = { ax, az, ux: (bx - ax) / L, uz: (bz - az) / L, L, l0: w ? w[k * 2 - 2] : h, r0: w ? w[k * 2 - 1] : h, l1: w ? w[k * 2] : h, r1: w ? w[k * 2 + 1] : h, step: p.kind === "steps", j0: k > 1, j1: k < p.pts.length - 1 };
        const pad = Math.max(s.l0, s.l1, s.r0, s.r1) + PAD;
        for (let a = Math.floor((Math.min(ax, bx) - pad) / CELL); a <= Math.floor((Math.max(ax, bx) + pad) / CELL); a++)
          for (let b = Math.floor((Math.min(az, bz) - pad) / CELL); b <= Math.floor((Math.max(az, bz) + pad) / CELL); b++) {
            const key = a * 8192 + b, l = this.grid.get(key);
            if (l) l.push(s);
            else this.grid.set(key, [s]);
          }
      }
    });
  }
  /** How far inside a street or walk the point is, in metres from its edge (0 = off it). */
  depth(x: number, z: number): number {
    let best = 0;
    const l = this.grid.get(Math.floor(x / CELL) * 8192 + Math.floor(z / CELL));
    if (l) for (const s of l) {
      if (s.step) continue;
      const dx = x - s.ax, dz = z - s.az, t = dx * s.ux + dz * s.uz;
      if (t < 0 || t > s.L) {
        // the outside of a bend
        if (t < 0 ? s.j0 && -t < s.l0 + s.r0 : s.j1 && t - s.L < s.l1 + s.r1) best = Math.max(best, (t < 0 ? Math.min(s.l0, s.r0) : Math.min(s.l1, s.r1)) - Math.hypot(t < 0 ? t : t - s.L, -dx * s.uz + dz * s.ux));
        continue;
      }
      const o = -dx * s.uz + dz * s.ux, k = t / s.L, d = o >= 0 ? s.r0 + (s.r1 - s.r0) * k - o : s.l0 + (s.l1 - s.l0) * k + o;
      if (d > best) best = d;
    }
    return best;
  }
  /** Is a disc of radius r (up to 3 m) clear of every street, walk and flight of steps? */
  clear(x: number, z: number, r: number): boolean {
    const l = this.grid.get(Math.floor(x / CELL) * 8192 + Math.floor(z / CELL));
    if (l) for (const s of l) {
      const dx = x - s.ax, dz = z - s.az, t = dx * s.ux + dz * s.uz, k = Math.max(0, Math.min(1, t / s.L)), o = -dx * s.uz + dz * s.ux;
      const over = t < 0 ? -t : t > s.L ? t - s.L : 0, half = o >= 0 ? s.r0 + (s.r1 - s.r0) * k : s.l0 + (s.l1 - s.l0) * k;
      if (Math.hypot(Math.max(0, Math.abs(o) - half), over) < r) return false;
    }
    return true;
  }
  /** The shortest move that takes a set of points (x, z pairs) off the pavement; null when there is none within `max` m. */
  shift(pts: number[], max: number, ok: (dx: number, dz: number) => boolean): XZ | null {
    for (let d = 0; d <= max; d += 0.25) {
      const n = d ? 16 : 1;
      next: for (let i = 0; i < n; i++) {
        const dx = Math.cos((i / n) * Math.PI * 2) * d, dz = Math.sin((i / n) * Math.PI * 2) * d;
        for (let k = 0; k < pts.length; k += 2) if (this.depth(pts[k] + dx, pts[k + 1] + dz) > 0.05) continue next;
        if (ok(dx, dz)) return [dx, dz];
      }
    }
    return null;
  }
}

let cached: { data: CampusData; p: Pavement } | null = null;
export function pavementOf(data: CampusData): Pavement {
  if (cached?.data !== data) cached = { data, p: new Pavement(data) };
  return cached.p;
}

/** The plan points (x, z pairs) of a triangle soup between 0.25 and 2.1 m above y: what a person would walk into. */
export function standing(pos: ArrayLike<number>, from: number, to: number, y: number): number[] {
  const out: number[] = [], seen = new Set<number>();
  for (let i = from; i < to; i += 9)
    for (let e = 0; e < 3; e++) {
      const a = i + e * 3, b = i + ((e + 1) % 3) * 3, n = Math.max(1, Math.min(40, Math.ceil(Math.hypot(pos[b] - pos[a], pos[b + 2] - pos[a + 2], pos[b + 1] - pos[a + 1]) / 0.3)));
      for (let k = 0; k < n; k++) {
        const t = k / n, h = pos[a + 1] + (pos[b + 1] - pos[a + 1]) * t - y;
        if (h < 0.25 || h > 2.1) continue;
        const x = pos[a] + (pos[b] - pos[a]) * t, z = pos[a + 2] + (pos[b + 2] - pos[a + 2]) * t, q = Math.round(x * 8) * 65536 + Math.round(z * 8);
        if (seen.has(q)) continue;
        seen.add(q);
        out.push(x, z);
      }
    }
  return out;
}
