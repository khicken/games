// The quad's laboratory and classroom halls, from Street View and photos (memory/cwru-buildings-quad.md): the right
// stone or brick, real rows of windows on every side, the right roofline, and the main entrance as it really looks.
import type { Building, XZ } from "./contracts";
import { cap, walls, type Kit, type MatKey } from "./buildings-kit";
import { clean, polyColliders, positive, signedArea } from "./buildings-shape";
import { DOORS } from "./data/doors";
import { landmarkDoor } from "./interiors-doors";
import { fit, steps } from "./landmarks-kit";
import { doorLight, flatTop, glassFront, pane, panel, wallAt, win, type Hole, type Wall } from "./landmarks-quad-kit";

export interface Entry {
  at: XZ; // on the wall, middle of the opening
  w: number;
  h: number;
  doors: number; // leaves
  rise?: number; // floor above the walk
  canopy?: { w: number; out: number; t: number; col: string; y?: number };
  frame?: string;
  portal?: string; // stone surround
}
export interface Skin {
  g: MatKey;
  col: string;
  st: number; // storey height
  y1: number; // ground-floor sill above the door-side ground
  bay: number; // 0 = blank walls
  w: number;
  h: number;
  cols?: number;
  rows?: number;
  frame?: string;
  sill?: string;
  strip?: string; // pale spandrel strip behind each column of windows
  pier?: { col: string; w: number; d: number }; // proud piers between the bays
  belt?: { col: string; h: number; y: number }; // belt course, y above each sill
  base?: { col: string; h: number };
  cope: string;
  ph?: number;
  pent?: string; // rooftop machine-room colour
  at: XZ; // a point on the walk by the main door
  rings?: { poly: XZ[]; height: number }[]; // higher blocks, instead of the LiDAR parts
  wall?: (w: Wall) => Partial<Skin> | undefined;
  entry?: Entry;
  more?: (k: Kit, b: Building, q: number, lo: number) => void;
}

export const localX = (w: Wall, p: readonly number[]) => (p[0] - w.F.ox) * w.F.c - (p[1] - w.F.oz) * w.F.s;
export const localZ = (w: Wall, p: readonly number[]) => (p[0] - w.F.ox) * w.F.s + (p[1] - w.F.oz) * w.F.c;

/** The wall of a ring closest to p. */
export function nearest(r: XZ[], p: XZ): Wall {
  let best = wallAt(r[0], r[1]), bd = Infinity;
  for (let i = 0; i < r.length; i++) {
    const w = wallAt(r[i], r[(i + 1) % r.length]), x = localX(w, p);
    const d = Math.abs(localZ(w, p)) + Math.max(0, -x, x - w.L);
    if (d < bd) (bd = d), (best = w);
  }
  return best;
}

/** One wall: rows of real windows, piers, strips, belt courses and a stone base. */
export function windowWall(k: Kit, s: Skin, w: Wall, y0: number, y1: number, q: number, skip: Hole[], doors: readonly (readonly number[])[]) {
  const t: Skin = { ...s, ...s.wall?.(w) }, { F, L } = w;
  const n = t.bay > 0 && L > t.w + 1.2 ? Math.max(1, Math.floor((L - 0.6) / t.bay)) : 0;
  const holes: Hole[] = [];
  if (n) {
    const step = (L - 0.6) / n;
    for (let i = 0; i < n; i++) {
      const x = 0.3 + step * (i + 0.5), p = F.p(x, 0, -0.6), gr = k.world.heightAt(p[0], p[2]);
      for (let r = Math.floor((y0 - q) / t.st) - 1; r < 14; r++) {
        const a = q + t.y1 + r * t.st, b = a + t.h;
        if (b > y1 - 0.45) break;
        if (a < y0 + 0.2 || a < gr + 0.35) continue;
        if (a < gr + 2.6 && doors.some((d) => Math.abs(localZ(w, d)) < 1.5 && Math.abs(localX(w, d) - x) < (t.w + d[3]) / 2 + 0.5)) continue;
        const h = { x0: x - t.w / 2, x1: x + t.w / 2, y0: a, y1: b };
        if (skip.some((e) => e.x1 > h.x0 - 0.25 && e.x0 < h.x1 + 0.25 && e.y1 > h.y0 - 0.2 && e.y0 < h.y1)) continue;
        holes.push(h);
      }
    }
    if (t.pier)
      for (let i = 0; i <= n; i++) {
        const x = 0.3 + step * i, gr = skip.find((e) => x > e.x0 && x < e.x1)?.y1 ?? y0;
        F.box(k.g.ashlar.setCol(t.pier.col), x, gr, -t.pier.d / 2, t.pier.w, y1 - gr, t.pier.d);
      }
  }
  panel(k.g[t.g].setCol(t.col), F, 0, L, y0, y1, 0, [...holes, ...skip], 0.18);
  if (t.strip) {
    const by = new Map<number, Hole[]>();
    for (const h of holes) by.set(h.x0, [...(by.get(h.x0) ?? []), h]);
    for (const c of by.values()) panel(k.g.ashlar.setCol(t.strip), F, c[0].x0 - 0.12, c[0].x1 + 0.12, Math.max(y0, c[0].y0 - 1), Math.min(y1 - 0.6, c[c.length - 1].y1 + 0.7), -0.03, c, 0);
  }
  for (const h of holes) win(k, F, h, 0, { cols: t.cols ?? 1, rows: t.rows ?? 1, frame: t.frame ?? "#d8d4ca", depth: 0.18, t: 0.06, sill: t.sill });
  if (t.belt)
    for (let r = -2; r < 12; r++) {
      const y = q + t.y1 + r * t.st + t.belt.y;
      if (y > y0 + 1 && y + t.belt.h < y1 - 0.3 && !skip.some((e) => y > e.y0 - 1 && y < e.y1 + 0.2)) F.box(k.g.ashlar.setCol(t.belt.col), L / 2, y, -0.03, L, t.belt.h, 0.1);
    }
  if (t.base) {
    const y = Math.max(y0 + 0.2, k.world.heightAt(...w.a) + t.base.h, k.world.heightAt(...w.b) + t.base.h);
    const bx = skip.find((e) => e.y0 < y);
    for (const [a, b] of bx ? [[0, bx.x0], [bx.x1, L]] : [[0, L]]) if (b - a > 0.1) F.box(k.g.ashlar.setCol(t.base.col), (a + b) / 2, y0, 0, b - a + 0.1, y - y0, 0.16);
  }
}

/** A glazed entrance cut into the wall: lit lobby behind, door leaves in the middle, optional canopy, portal and steps. */
export function entrance(k: Kit, b: Building, w: Wall, x: number, y: number, e: Entry) {
  const { F } = w, x0 = x - e.w / 2, x1 = x + e.w / 2, d = 3, p = k.g.plain, fr = e.frame ?? "#62686c", H = y + e.h;
  const face = (col: string, v: [number, number, number][], n: [number, number, number]) => p.setCol(col).quadOut(F.p(...v[0]), F.p(...v[1]), F.p(...v[2]), F.p(...v[3]), ...n);
  face("#7a6a52", [[x0, y, d], [x1, y, d], [x1, H, d], [x0, H, d]], [-F.s, 0, -F.c]);
  face("#8b857b", [[x0, y + 0.01, 0], [x1, y + 0.01, 0], [x1, y + 0.01, d], [x0, y + 0.01, d]], [0, 1, 0]);
  face("#b9b5ac", [[x0, H, 0], [x1, H, 0], [x1, H, d], [x0, H, d]], [0, -1, 0]);
  face("#6c5e4a", [[x0, y, 0], [x0, y, d], [x0, H, d], [x0, H, 0]], [F.c, 0, -F.s]);
  face("#6c5e4a", [[x1, y, 0], [x1, y, d], [x1, H, d], [x1, H, 0]], [-F.c, 0, F.s]);
  for (let i = 0; i < Math.max(1, Math.round(e.w / 3)); i++) F.box(k.g.dark.setCol("#fff4dc"), x0 + 1 + i * 3, H - 0.06, 1.4, 1.2, 0.05, 0.2);
  // inner doors and a notice board on the back wall, so the vestibule reads as the way into a hall, not a box
  const iw = Math.min(1.9, e.w - 0.8), ih = Math.min(2.3, e.h - 0.3);
  F.box(p.setCol("#3b3027"), x, y, d - 0.05, iw + 0.16, ih + 0.08, 0.06);
  for (const s of [-1, 1]) F.box(p.setCol("#6b5440"), x + (s * iw) / 4, y, d - 0.08, iw / 2 - 0.05, ih, 0.04);
  if (e.w > 3.4) F.box(p.setCol("#d6c9a8"), x0 + 0.75, y + 1.15, d - 0.06, 0.8, 0.6, 0.03);
  const dw = 0.95, leaves = e.doors * dw, rest = (e.w - leaves) / 2, side = Math.max(1, Math.round(rest / 1.3)), dh = Math.min(2.4, e.h - 0.1);
  const g = rest > 0.2 ? Array.from({ length: side }, () => ({ kind: "g" as const, w: rest / side })) : [];
  const bays = [...g, ...Array.from({ length: e.doors }, () => ({ kind: "d" as const, w: dw })), ...g];
  const xs = rest > 0.2 ? x0 : x - leaves / 2;
  glassFront(k, F, xs, y, dh, 0.12, bays, fr, 0.08);
  if (e.h > dh + 0.3) {
    pane(k, F, x0, x1, y + dh, H, 0.12);
    let xx = xs;
    for (const v of bays) F.box(k.g.steel.setCol(fr), xx, y + dh, 0.12, 0.07, e.h - dh, 0.1), (xx += v.w);
    F.box(k.g.steel.setCol(fr), x, H - 0.1, 0.12, e.w, 0.1, 0.1);
  }
  if (e.portal) {
    const pg = k.g.ashlar.setCol(e.portal);
    for (const xx of [x0 - 0.35, x1 + 0.35]) F.box(pg, xx, y - 1.5, -0.3, 0.7, e.h + 1.5, 1.0);
    F.box(pg, x, H, -0.4, e.w + 1.4, 0.75, 1.4);
  }
  if (e.canopy) {
    const c = e.canopy, cy = y + (c.y ?? e.h);
    F.box(p.setCol(c.col), x, cy, -c.out / 2, c.w, c.t, c.out);
    F.box(k.g.dark.setCol("#fff0cf"), x, cy - 0.03, -c.out / 2, c.w * 0.5, 0.04, 0.25);
    if (c.out > 2.2) for (const xx of [x - c.w / 2 + 0.2, x + c.w / 2 - 0.2]) F.box(k.g.steel.setCol(fr), xx, y - 1, -c.out + 0.3, 0.14, cy - y + 1, 0.14);
  }
  doorLight(k, F, x, H - 0.3, -0.8);
  const rise = e.rise ?? 0;
  if (rise > 0.25) {
    const land = 1.6, n = Math.round(rise / 0.16), run = n * 0.34, col = "#c6c1b6", pipe = "#9a9d9f";
    steps(k, F, x, e.w + 0.6, -land - run, -land, y - rise, y, col);
    F.box(k.g.ashlar.setCol(col), x, y - rise - 0.4, -land / 2, e.w + 0.6, rise + 0.4, land);
    const C = (lx: number, lz: number): XZ => { const v = F.p(lx, 0, lz); return [v[0], v[2]]; };
    for (const c of polyColliders([C(x0 - 0.3, -land), C(x1 + 0.3, -land), C(x1 + 0.3, 0), C(x0 - 0.3, 0)], undefined, y - rise - 0.4, y, 0.3)) k.colliders.push(c);
    for (const xx of [x - e.w / 4, x + e.w / 4]) {
      const g2 = k.g.steel.setCol(pipe);
      F.box(g2, xx, y, -land, 0.05, 0.95, 0.05);
      F.box(g2, xx, y - rise, -land - run, 0.05, 0.95, 0.05);
      for (let i = 0; i < 6; i++) F.box(g2, xx, y + 0.9 - (rise * (i + 0.5)) / 6 - rise / 12, -land - (run * (i + 0.5)) / 6, 0.05, 0.05 + rise / 6, run / 6);
    }
  }
  landmarkDoor(k, F, b, x, 0.12, y);
}

/** A whole building: windowed walls round the footprint, the higher blocks, flat roofs, colliders and the entrance. */
export function hall(k: Kit, b: Building, s: Skin) {
  const f = fit(k, b), q = k.world.heightAt(...s.at), base = f.lo - 0.5, doors = DOORS[b.id] ?? [];
  const main = f.lo + b.height, skin = { g: k.g[s.g], col: s.col }, ph = s.ph ?? 0.6;
  const d = (a: XZ, c: XZ) => Math.hypot(a[0] - c[0], a[1] - c[1]), same = (w: Wall, v: Wall) => d(w.a, v.a) + d(w.b, v.b) < 1;
  const high = (s.rings ?? []).map((p) => positive(clean(p.poly))).flatMap((r) => r.map((a, i) => wallAt(a, r[(i + 1) % r.length]))); // faces that run straight down
  const ring = (r: XZ[], y0: number, y1: number, ent: boolean) => {
    const eW = s.entry ? nearest(r, s.entry.at) : null;
    for (let i = 0; i < r.length; i++) {
      const w = wallAt(r[i], r[(i + 1) % r.length]);
      if (w.L < 0.05 || (y0 === base && ent && high.some((v) => same(w, v)))) continue;
      const down = !ent && walls0.some((v) => same(w, v)), yb = down ? base : y0;
      const skip: Hole[] = [];
      if (eW && same(w, eW) && (ent || down)) {
        const e = s.entry!, x = Math.min(Math.max(localX(w, e.at), e.w / 2 + 0.2), w.L - e.w / 2 - 0.2);
        const p = w.F.p(x, 0, -2.4), y = k.world.heightAt(p[0], p[2]) + 0.04 + (e.rise ?? 0);
        skip.push({ x0: x - e.w / 2, x1: x + e.w / 2, y0: y, y1: y + e.h });
        entrance(k, b, w, x, y, e);
      }
      windowWall(k, s, w, yb, y1, q, skip, ent || down ? doors : []);
    }
  };
  const walls0 = f.outer.map((a, i) => wallAt(a, f.outer[(i + 1) % f.outer.length]));
  ring(f.outer, base, main, true);
  flatTop(k, f.outer, main, ph, s.cope, skin);
  for (const c of polyColliders(f.outer, undefined, f.lo - 1, main + 0.5, 0.8)) k.colliders.push(c);
  for (const p of s.rings ?? b.parts ?? []) {
    const r = positive(clean(p.poly as XZ[])), y = f.lo + p.height;
    if (!s.rings || Math.abs(signedArea(r)) < 230) {
      walls(k.g.seam.setCol(s.pent ?? "#b9b4aa"), r, main - 0.1, y, 0, null); // machine rooms
      cap(k.g.roofFlat.setCol("#d5d2cb"), r, undefined, y);
    } else {
      ring(r, main - 0.1, y, false);
      flatTop(k, r, y, ph, s.cope, skin);
    }
    for (const c of polyColliders(r, undefined, main, y, 0.9)) k.colliders.push(c);
  }
  s.more?.(k, b, q, f.lo);
}
