// The one building kit: every helper the hand-built landmarks and the data-driven buildings (building-from-spec.ts)
// draw with. Walls, openings, windows, roofs, parapets, dormers, porches, doors, glass, railings, letters.
// north2-kit.ts and landmarks-quad-kit.ts used to be two copies of this; they now only re-export it.
//
// Everything is drawn in wall frames: local x runs along a wall from 0 to L, local -z points outward (so +x is on
// the LEFT of somebody looking at the wall). Everything goes into the Kit's one mesh per material: no draw calls.
//
// What to use:
//   wallAt(a, b, inside?)   a wall as a frame             panel / Hole        a wall with real openings in it
//   mass, course, parapetRoof   plain walls, a projecting course, a flat roof
//   win                     a window on the wall face (arches, trims, sills); recessedWin: one set back in a Hole
//   roofAB, dormer, chimney pitched roof over a line; what stands on it
//   glassDoors, woodDoors   solid-looking doors; glassFront: see-through doors into a lobby
//   letters, textSign, nameAt   raised capitals; painted lettering; a panel sign
import * as THREE from "three";
import type { Building, XZ } from "./contracts";
import { Frame, Geo, type V3 } from "./buildings-geo";
import { band, cap, nearKit, rev, setWallGround, walls, type Kit, type MatKey } from "./buildings-kit";
import { offset, polyColliders, positive } from "./buildings-shape";
import { facadeTex, type FacadeKind } from "./buildings-tex";
import { specOf } from "./glass-spec-pack";
import { colBox, signAt, windowQ } from "./landmarks-kit";

const SOLID = () => 1e4; // ground far above: the facade shader shows its window-free masonry

export interface Wall { F: Frame; L: number; a: XZ; b: XZ }

/** The wall from a to b as a frame, local -z outward. Without `inside` the ring must be positive (outward = right of
 *  a -> b); with it, the wall is turned so that point is behind it. x = 0 is at the end on the LEFT seen from inside. */
export function wallAt(a: XZ, b: XZ, inside?: XZ): Wall {
  let dx = b[0] - a[0], dz = b[1] - a[1];
  // outward normal of direction a->b is (dz, -dx)
  if (inside && dz * (inside[0] - a[0]) - dx * (inside[1] - a[1]) > 0) {
    [a, b] = [b, a];
    dx = -dx; dz = -dz;
  }
  return { F: new Frame(a[0], 0, a[1], Math.atan2(-dz, dx)), L: Math.hypot(dx, dz), a, b };
}

/** Every wall of a ring as a frame: local x along it, -z outward. */
export function sides(ring: XZ[]): Wall[] {
  const r = positive(ring);
  return r.map((a, i) => wallAt(a, r[(i + 1) % r.length]));
}
/** The wall of a list whose middle is nearest to a point. */
export const pickNearest = <W extends Wall>(ws: W[], [x, z]: XZ): W =>
  ws.reduce((m, w) => (Math.hypot((w.a[0] + w.b[0]) / 2 - x, (w.a[1] + w.b[1]) / 2 - z) < Math.hypot((m.a[0] + m.b[0]) / 2 - x, (m.a[1] + m.b[1]) / 2 - z) ? w : m));
/** The wall of a ring whose middle is nearest to a point. */
export const sideAt = (ring: XZ[], x: number, z: number) => pickNearest(sides(ring), [x, z]);
/** Local x on a wall of the point nearest to (x, z). */
export const along = (w: Wall, x: number, z: number) => (x - w.a[0]) * w.F.c - (z - w.a[1]) * w.F.s;
/** A run of see-in shop or lobby glass on a wall, its foot hidden below the ground. */
export const glass = (k: Kit, w: Wall, x0: number, x1: number, y0: number, y1: number, o: { col?: string; frame?: string; step?: number; z?: number } = {}) => {
  const z = o.z ?? -0.06;
  face(k.g.dark.setCol(o.col ?? "#31414d"), w.F, x0, x1, y0 - 2.8, y1, z);
  const n = Math.max(1, Math.round((x1 - x0) / (o.step ?? 1.6))), f = k.g.plain.setCol(o.frame ?? "#e8e6e0");
  for (let i = 0; i <= n; i++) slab(f, w.F, x0 + ((x1 - x0) * i) / n - 0.05, x0 + ((x1 - x0) * i) / n + 0.05, y0 - 0.6, y1, 0.09, z);
  slab(f, w.F, x0, x1, y1 - 0.1, y1 + 0.06, 0.09, z);
};

export const isFac = (m: MatKey): m is FacadeKind => !["ashlar", "plain", "roofFlat", "slate", "seam", "steel", "window", "dark", "shingle"].includes(m);

/** Draw with facade materials showing plain masonry only (no printed windows). */
export function solid(k: Kit, fn: () => void) {
  setWallGround(SOLID);
  try {
    fn();
  } finally {
    setWallGround((x, z) => k.world.heightAt(x, z));
  }
}

/** Plain masonry walls round a ring. */
export function mass(k: Kit, ring: XZ[], y0: number, y1: number, mat: MatKey, col: string) {
  solid(k, () => walls(k.g[mat].setCol(col), positive(ring), y0, y1, 0, isFac(mat) ? facadeTex(mat) : null));
}

/** Colliders for a footprint. */
export function massCol(k: Kit, ring: XZ[], y0: number, y1: number, cell = 0.9) {
  for (const c of polyColliders(positive(ring), undefined, y0, y1, cell)) k.colliders.push(c);
}

/** A course projecting d from a ring between y0 and y1 (belt course, cornice, plinth). */
export function course(k: Kit, ring: XZ[], y0: number, y1: number, d: number, col: string, mat: MatKey = "ashlar") {
  const r = positive(ring), o = offset(r, d), g = k.g[mat].setCol(col);
  walls(g, o, y0, y1, 0, null);
  for (let i = 0; i < r.length; i++) {
    const j = (i + 1) % r.length;
    for (const [y, up] of [[y1, 1], [y0, -1]] as const)
      g.quadOut([r[i][0], y, r[i][1]], [r[j][0], y, r[j][1]], [o[j][0], y, o[j][1]], [o[i][0], y, o[i][1]], 0, up, 0);
  }
}

/** Flat roof at y with a parapet ph high. The coping block runs from `lo` to `hi` (above y) and stands `out` proud. */
export function parapetRoof(k: Kit, ring: XZ[], y: number, ph: number, o: { cope: string; roof?: string; mat?: MatKey; lo?: number; hi?: number; out?: number; in?: number; wall?: { g: Geo; col: string }; holes?: XZ[][] }) {
  const r = positive(ring), hi = o.hi ?? ph, lo = o.lo ?? ph - 0.22;
  cap(k.g.roofFlat.setCol(o.roof ?? "#d8d5cd"), r, o.holes, y);
  if (ph <= 0) return;
  const inn = offset(r, -(o.in ?? 0.3)), out = offset(r, o.out ?? 0.12);
  if (o.wall) {
    o.wall.g.setCol(o.wall.col);
    wallRing(o.wall.g, r, y - 0.05, y + ph);
  }
  const g = k.g[o.mat ?? "ashlar"].setCol(o.cope);
  walls(g, rev(inn), y, y + hi, 0, null);
  walls(g, out, y + lo, y + hi, 0, null);
  band(g, inn, out, y + hi, true);
  band(g, r, out, y + lo, false);
}
/** A flat roof whose parapet is one stone block (north halls). */
export const flat = (k: Kit, ring: XZ[], y: number, ph: number, col: string, roofCol = "#d8d5cd", mat: MatKey = "ashlar") =>
  parapetRoof(k, ring, y, ph, { cope: col, roof: roofCol, mat, lo: -0.35 });
/** A flat roof whose parapet carries the wall up to a thin coping (quad halls). */
export const flatTop = (k: Kit, ring: XZ[], top: number, ph: number, coping: string, wall?: { g: Geo; col: string }, roofCol = "#d9d6cf") =>
  parapetRoof(k, ring, top, ph, { cope: coping, roof: roofCol, mat: "plain", hi: ph + 0.04, out: 0.08, wall });

// --- flat pieces in a frame -------------------------------------------------------------------

const dirOf = (F: Frame, z: number): V3 => [F.s * z, 0, F.c * z]; // local +z * z in world

/** Outward-facing rectangle at depth z (negative = proud of the wall). */
export function face(g: Geo, F: Frame, x0: number, x1: number, y0: number, y1: number, z: number) {
  const o = dirOf(F, -1);
  g.quadOut(F.p(x0, y0, z), F.p(x1, y0, z), F.p(x1, y1, z), F.p(x0, y1, z), o[0], 0, o[2], [x0, y0, x1, y0, x1, y1, x0, y1]);
}

/** Outward-facing rectangle of facade masonry without windows (wing walls, gable parapets). */
export function brickFace(k: Kit, mat: MatKey, col: string, F: Frame, x0: number, x1: number, y0: number, y1: number, z: number) {
  const g = k.g[mat].setCol(col);
  g.groundFn = isFac(mat) ? SOLID : null;
  face(g, F, x0, x1, y0, y1, z);
  g.groundFn = null;
}

/** A slab standing out from the wall: front, top, bottom and two ends (no back). */
export function slab(g: Geo, F: Frame, x0: number, x1: number, y0: number, y1: number, out: number, z = 0) {
  const f = dirOf(F, -1), l: V3 = [F.c, 0, -F.s];
  const A = z - out;
  face(g, F, x0, x1, y0, y1, A);
  g.quadOut(F.p(x0, y1, A), F.p(x1, y1, A), F.p(x1, y1, z), F.p(x0, y1, z), 0, 1, 0, [x0, 0, x1, 0, x1, out, x0, out]);
  g.quadOut(F.p(x0, y0, A), F.p(x1, y0, A), F.p(x1, y0, z), F.p(x0, y0, z), 0, -1, 0, [x0, 0, x1, 0, x1, out, x0, out]);
  g.quadOut(F.p(x1, y0, A), F.p(x1, y0, z), F.p(x1, y1, z), F.p(x1, y1, A), l[0], 0, l[2], [0, y0, out, y0, out, y1, 0, y1]);
  g.quadOut(F.p(x0, y0, A), F.p(x0, y0, z), F.p(x0, y1, z), F.p(x0, y1, A), -l[0], 0, -l[2], [0, y0, out, y0, out, y1, 0, y1]);
  void f;
}

// --- windows ----------------------------------------------------------------------------------

export type Arch = "round" | "pointed" | "seg";
export interface WinOpt {
  arch?: Arch;
  rise?: number; // arch height above the springing (default by shape)
  trim?: string; // stone surround colour (none: no surround)
  tw?: number; // surround width
  jambs?: boolean; // surround down the sides too
  quoin?: boolean; // toothed jamb blocks
  sill?: string;
  lintel?: string; // flat lintel over a square head
  key?: boolean; // keystone
  hood?: boolean; // projecting hood mould
  frame?: string;
  cols?: number;
  rows?: number;
  z?: number; // wall plane
  tint?: string; // glass tint
}

/** Points of an arch head from (x-w/2, y) to (x+w/2, y). */
function archPts(x: number, y: number, w: number, ah: number, kind: Arch, n: number): [number, number][] {
  const out: [number, number][] = [];
  const hw = w / 2;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    if (kind === "pointed") {
      const R = (hw * hw + ah * ah) / (2 * hw), end = Math.asin(Math.min(1, ah / R));
      const half = t <= 0.5 ? t * 2 : (1 - t) * 2;
      const a = half * end;
      const px = -hw + R - R * Math.cos(a), py = R * Math.sin(a);
      out.push([t <= 0.5 ? x + px : x - px, y + py]);
    } else out.push([x - hw * Math.cos(Math.PI * t), y + ah * Math.sin(Math.PI * t)]);
  }
  return out;
}

let cellN = 3;
/** One window: glass centred at x, sill at y, w by h to the springing (arch above that). */
export function win(k: Kit, F: Frame, x: number, y: number, w: number, h: number, o: WinOpt = {}) {
  const z = o.z ?? 0, x0 = x - w / 2, x1 = x + w / 2, top = y + h;
  const ah = o.arch ? o.rise ?? (o.arch === "round" ? w / 2 : o.arch === "pointed" ? w * 0.87 : w * 0.18) : 0;
  const out = dirOf(F, -1);
  if (!o.arch) {
    windowQ(k, F, x0, x1, y, top, z - 0.025, -1, 0);
  } else {
    // glass as a fan so the head follows the arch
    const g = k.g.window.setCol(o.tint ?? "#ffffff");
    const n = cellN >> 4, c = cellN++ * 7, i = c % 4, j = ((c / 4) | 0) % 4, du = n % 8, dv = (n >> 3) % 8; // whole-number offsets: a room per window (as windowQ)
    const U = (px: number) => du + i / 4 + 0.01 + ((px - x0) / w) * 0.23, V = (py: number) => dv + j / 4 + 0.01 + ((py - y) / (h + ah)) * 0.23;
    const pts = archPts(x, top, w, ah, o.arch, 8);
    const ring: [number, number][] = [[x1, y], ...pts.slice().reverse(), [x0, y]];
    const cx = x, cy = y + h * 0.5;
    const P = (q: [number, number]) => F.p(q[0], q[1], z - 0.025);
    for (let m = 0; m < ring.length; m++) {
      const a = ring[m], b = ring[(m + 1) % ring.length];
      g.triOut(P(a), P(b), F.p(cx, cy, z - 0.025), out[0], 0, out[2], [U(a[0]), V(a[1]), U(b[0]), V(b[1]), U(cx), V(cy)]);
    }
  }
  // sash frame and glazing bars: a few cm wide, under a pixel past LOD_NEAR, so drawn close up only (nearKit)
  if (o.frame) {
    const wp = F.p(x, y, z), g = nearKit(k, wp[0], wp[2]).g.plain.setCol(o.frame), zf = z - 0.05, f = Math.min(0.09, w * 0.08);
    face(g, F, x0, x0 + f, y, top, zf);
    face(g, F, x1 - f, x1, y, top, zf);
    face(g, F, x0, x1, y, y + f, zf);
    if (!o.arch) face(g, F, x0, x1, top - f, top, zf);
    else face(g, F, x0, x1, top - f * 0.5, top + f * 0.5, zf);
    for (let c = 1; c < (o.cols ?? 1); c++) {
      const cx = x0 + (w * c) / (o.cols ?? 1);
      face(g, F, cx - f * 0.4, cx + f * 0.4, y, top + (o.arch ? ah * (1 - Math.abs((2 * c) / (o.cols ?? 1) - 1)) * 0.9 : 0), zf);
    }
    for (let r = 1; r < (o.rows ?? 1); r++) {
      const ry = y + (h * r) / (o.rows ?? 1);
      face(g, F, x0, x1, ry - f * 0.4, ry + f * 0.4, zf);
    }
  }
  // masonry surround
  const tw = o.tw ?? 0.22;
  if (o.trim) {
    const g = k.g.ashlar.setCol(o.trim);
    if (o.jambs !== false) {
      if (o.quoin) {
        const n = Math.max(2, Math.round(h / 0.45));
        for (let m = 0; m < n; m++) {
          const ya = y + (h * m) / n, yb = y + (h * (m + 1)) / n, t = m % 2 ? tw : tw * 1.9;
          slab(g, F, x0 - t, x0, ya, yb, 0.09, z);
          slab(g, F, x1, x1 + t, ya, yb, 0.09, z);
        }
      } else {
        slab(g, F, x0 - tw, x0, y, top, 0.1, z);
        slab(g, F, x1, x1 + tw, y, top, 0.1, z);
      }
    }
    if (o.arch) {
      const a = archPts(x, top, w, ah, o.arch, 8), b = archPts(x, top, w + tw * 2, ah + tw, o.arch, 8);
      for (let m = 0; m < 8; m++) {
        const P = (q: [number, number], zz: number) => F.p(q[0], q[1], zz);
        g.quadOut(P(a[m], z - 0.11), P(a[m + 1], z - 0.11), P(b[m + 1], z - 0.11), P(b[m], z - 0.11), out[0], 0, out[2], [a[m][0], a[m][1], a[m + 1][0], a[m + 1][1], b[m + 1][0], b[m + 1][1], b[m][0], b[m][1]]);
        // soffit of the arch and its outer edge
        const mx = (a[m][0] + a[m + 1][0]) / 2 - x, my = (a[m][1] + a[m + 1][1]) / 2 - top + 0.01;
        g.quadOut(P(a[m], z - 0.11), P(a[m + 1], z - 0.11), P(a[m + 1], z), P(a[m], z), -mx * F.c, -my, mx * F.s);
        const ho = o.hood ? 0.26 : 0.11;
        g.quadOut(P(b[m], z - ho), P(b[m + 1], z - ho), P(b[m + 1], z), P(b[m], z), mx * F.c, my, -mx * F.s);
      }
    } else if (!o.lintel) slab(g, F, x0 - tw, x1 + tw, top, top + tw, 0.1, z);
    if (o.key) slab(g, F, x - 0.16, x + 0.16, top + ah - 0.05, top + ah + tw + 0.18, 0.18, z);
  }
  if (o.lintel) slab(k.g.ashlar.setCol(o.lintel), F, x0 - 0.18, x1 + 0.18, top, top + 0.3, 0.1, z);
  if (o.sill) slab(k.g.ashlar.setCol(o.sill), F, x0 - 0.15 - (o.trim ? tw : 0), x1 + 0.15 + (o.trim ? tw : 0), y - 0.16, y, 0.16, z);
}

/** n windows evenly spaced between x0 and x1. */
export function winRow(k: Kit, W: Wall, n: number, y: number, w: number, h: number, o: WinOpt = {}, x0 = 0, x1 = W.L) {
  for (let i = 0; i < n; i++) win(k, W.F, x0 + ((x1 - x0) * (i + 0.5)) / n, y, w, h, o);
}

/** Window group: `lights` narrow lights side by side with stone mullions (Tudor and Gothic halls). */
export function lights(k: Kit, F: Frame, x: number, y: number, n: number, w: number, h: number, o: WinOpt & { transom?: boolean }) {
  const gap = 0.16, W = n * w + (n - 1) * gap, z = o.z ?? 0;
  const t = o.trim ?? "#d8ccb0", g = k.g.ashlar;
  for (let i = 0; i < n; i++) win(k, F, x - W / 2 + w / 2 + i * (w + gap), y, w, h, { arch: o.arch, rise: o.rise, frame: o.frame, z });
  g.setCol(t);
  for (let i = 1; i < n; i++) {
    const mx = x - W / 2 + i * (w + gap) - gap / 2;
    slab(g, F, mx - gap / 2, mx + gap / 2, y, y + h, 0.1, z);
  }
  if (o.transom) slab(g, F, x - W / 2, x + W / 2, y + h * 0.58, y + h * 0.58 + 0.13, 0.1, z);
  const tw = o.tw ?? 0.24;
  slab(g, F, x - W / 2 - tw, x - W / 2, y, y + h, 0.1, z);
  slab(g, F, x + W / 2, x + W / 2 + tw, y, y + h, 0.1, z);
  const ah = o.arch ? o.rise ?? w * 0.6 : 0;
  slab(g, F, x - W / 2 - tw, x + W / 2 + tw, y + h + ah * 0.8, y + h + ah * 0.8 + tw, 0.14, z);
  if (ah) for (let i = 0; i <= n; i++) {
    // spandrels: cover the corners between the arched heads
    const sx = x - W / 2 + i * (w + gap) - gap / 2;
    face(g, F, Math.max(x - W / 2, sx - gap / 2), Math.min(x + W / 2, sx + gap / 2), y + h, y + h + ah * 0.8, z - 0.09);
  }
  slab(g, F, x - W / 2 - tw - 0.06, x + W / 2 + tw + 0.06, y - 0.18, y, 0.18, z);
}

/** Corner quoins at wall end x (blocks alternate long and short). */
export function quoins(k: Kit, F: Frame, x: number, dir: 1 | -1, y0: number, y1: number, col: string, z = 0, big = 0.75) {
  const n = Math.max(2, Math.round((y1 - y0) / 0.5)), g = k.g.ashlar.setCol(col);
  for (let i = 0; i < n; i++) {
    const t = i % 2 ? big * 0.6 : big, ya = y0 + ((y1 - y0) * i) / n, yb = y0 + ((y1 - y0) * (i + 1)) / n;
    slab(g, F, Math.min(x, x + dir * t), Math.max(x, x + dir * t), ya + 0.02, yb - 0.02, 0.07, z);
  }
}

// --- roofs ------------------------------------------------------------------------------------

export interface RoofOpt {
  col?: string;
  mat?: "slate" | "seam";
  ov?: number; // eave overhang
  fascia?: string;
  /** per end: "gable" (wall triangle), "cope" (parapet gable), "hip", "open" (runs into another roof) */
  e0?: "gable" | "cope" | "hip" | "open";
  e1?: "gable" | "cope" | "hip" | "open";
  hipRun?: number; // how far the ridge stops short of a hip end (default half width)
  wall?: MatKey;
  wallCol?: string;
  cope?: string;
  copeUp?: number; // parapet height above the slates
}

/** Pitched roof with its ridge over the line a -> b, half width hw, eaves at yE, ridge rise m higher. */
export function roofAB(k: Kit, a: XZ, b: XZ, hw: number, yE: number, rise: number, o: RoofOpt = {}) {
  const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz);
  const F = new Frame(a[0], 0, a[1], Math.atan2(-dz, dx));
  const ov = o.ov ?? 0.4, yO = yE - (ov * rise) / hw, yR = yE + rise;
  const e0 = o.e0 ?? "gable", e1 = o.e1 ?? "gable", run = o.hipRun ?? hw;
  const reach = (e: string) => (e === "hip" ? ov : e === "gable" ? 0.25 : e === "cope" ? -0.3 : 0);
  const x0 = -reach(e0), x1 = L + reach(e1);
  const r0 = e0 === "hip" ? run : x0, r1 = e1 === "hip" ? L - run : x1;
  const g = k.g[o.mat ?? "slate"].setCol(o.col ?? "#c9c9c9");
  const sl = Math.hypot(hw + ov, rise);
  for (const sz of [1, -1]) {
    const o3: V3 = [F.s * sz, 1, F.c * sz];
    g.quadOut(F.p(x0, yO, sz * (hw + ov)), F.p(x1, yO, sz * (hw + ov)), F.p(r1, yR, 0), F.p(r0, yR, 0), o3[0], o3[1], o3[2], [x0, 0, x1, 0, r1, sl, r0, sl]);
    if (ov > 0.05) {
      const p = k.g.plain.setCol(o.fascia ?? "#5b5550");
      p.quadOut(F.p(x0, yO, sz * (hw + ov)), F.p(x1, yO, sz * (hw + ov)), F.p(x1, yE, sz * hw), F.p(x0, yE, sz * hw), 0, -1, 0);
      p.quadOut(F.p(x0, yO - 0.16, sz * (hw + ov)), F.p(x1, yO - 0.16, sz * (hw + ov)), F.p(x1, yO + 0.03, sz * (hw + ov)), F.p(x0, yO + 0.03, sz * (hw + ov)), o3[0], 0, o3[2]);
    }
  }
  for (const [e, x, r, d] of [[e0, 0, r0, -1], [e1, L, r1, 1]] as const) {
    const ox = F.c * d, oz = -F.s * d;
    if (e === "hip") {
      g.triOut(F.p(x + d * ov, yO, hw + ov), F.p(x + d * ov, yO, -hw - ov), F.p(r, yR, 0), ox, 1, oz, [0, 0, 2 * (hw + ov), 0, hw + ov, Math.hypot(run + ov, rise)]);
      if (ov > 0.05) k.g.plain.setCol(o.fascia ?? "#5b5550").quadOut(F.p(x + d * ov, yO, hw + ov), F.p(x + d * ov, yO, -hw - ov), F.p(x, yE, -hw), F.p(x, yE, hw), 0, -1, 0);
      continue;
    }
    if (e === "open") continue;
    const m = o.wall ?? "ashlar", wg = k.g[m].setCol(o.wallCol ?? "#ffffff");
    wg.groundFn = isFac(m) ? SOLID : null;
    const up = e === "cope" ? o.copeUp ?? 0.55 : 0;
    const wt = (px: number, dir: number) => wg.triOut(F.p(px, yE - 0.02, hw), F.p(px, yE - 0.02, -hw), F.p(px, yR + up, 0), ox * dir, 0, oz * dir, [0, yE, 2 * hw, yE, hw, yR + up]);
    wt(x, 1);
    if (e === "cope") {
      // parapet back face and the coping stones up both rakes
      wt(x - d * 0.45, -1);
      const cg = k.g.ashlar.setCol(o.cope ?? "#d8ccb0"), t = 0.28;
      for (const sz of [1, -1]) {
        const A = (px: number, dy: number): V3 => F.p(px, yE + dy, sz * (hw + 0.15)), B = (px: number, dy: number): V3 => F.p(px, yR + up + dy, 0);
        const xo = x + d * 0.12, xi = x - d * 0.55, n: V3 = [F.s * sz, 1, F.c * sz];
        cg.quadOut(A(xo, t + up * 0.4), B(xo, t), B(xi, t), A(xi, t + up * 0.4), n[0], n[1], n[2]);
        cg.quadOut(A(xo, t + up * 0.4), B(xo, t), B(xo, -0.12), A(xo, -0.12), ox, 0, oz);
        cg.quadOut(A(xi, t + up * 0.4), B(xi, t), B(xi, -0.12), A(xi, -0.12), -ox, 0, -oz);
        cg.quadOut(A(xo, -0.12), A(xi, -0.12), A(xi, t + up * 0.4), A(xo, t + up * 0.4), F.s * sz, 0, F.c * sz);
        // kneeler at the foot
        F.box(cg, x - d * 0.2, yE - 0.5, sz * (hw + 0.02), 0.72, 0.75, 0.5);
      }
    }
    wg.groundFn = null;
  }
  return F;
}

/** A gabled dormer (or wall gable) on wall frame F: front face at depth z0 (inside the wall line is +), centred x. */
export function dormer(k: Kit, F: Frame, x: number, z0: number, y0: number, w: number, h: number, rise: number, depth: number,
  o: { wall?: MatKey; col?: string; roof?: string; trim?: string; hip?: boolean; cope?: string; win?: WinOpt & { w: number; h: number; y?: number; n?: number } }) {
  const m = o.wall ?? "plain", g = k.g[m].setCol(o.col ?? "#e8e2d4");
  const hw = w / 2, out = dirOf(F, -1), yT = y0 + h;
  g.groundFn = isFac(m) ? SOLID : null;
  face(g, F, x - hw, x + hw, y0, yT, z0);
  if (!o.hip) g.triOut(F.p(x - hw, yT, z0), F.p(x + hw, yT, z0), F.p(x, yT + rise, z0), out[0], 0, out[2], [x - hw, yT, x + hw, yT, x, yT + rise]);
  for (const s of [-1, 1]) g.quadOut(F.p(x + s * hw, y0, z0), F.p(x + s * hw, y0, z0 + depth), F.p(x + s * hw, yT, z0 + depth), F.p(x + s * hw, yT, z0), F.c * s, 0, -F.s * s, [0, y0, depth, y0, depth, yT, 0, yT]);
  g.groundFn = null;
  const r = k.g.slate.setCol(o.roof ?? "#c9c9c9"), ov = o.cope ? 0 : 0.18, zf = z0 - ov;
  const ez = o.hip ? z0 + hw : zf;
  for (const s of [-1, 1])
    r.quadOut(F.p(x + s * (hw + ov), yT - (ov * rise) / hw, zf), F.p(x + s * (hw + ov), yT - (ov * rise) / hw, z0 + depth), F.p(x, yT + rise, z0 + depth), F.p(x, yT + rise, ez), F.c * s, 1, -F.s * s, [0, 0, depth, 0, depth, hw * 1.4, 0, hw * 1.4]);
  if (o.hip) r.triOut(F.p(x - hw - ov, yT - (ov * rise) / hw, zf), F.p(x + hw + ov, yT - (ov * rise) / hw, zf), F.p(x, yT + rise, ez), out[0], 1, out[2]);
  if (o.trim && !o.hip) {
    const t = k.g.plain.setCol(o.trim);
    for (const s of [-1, 1]) t.quadOut(F.p(x + s * (hw + ov), yT - (ov * rise) / hw - 0.18, zf), F.p(x + s * (hw + ov), yT - (ov * rise) / hw, zf), F.p(x, yT + rise, zf), F.p(x, yT + rise - 0.2, zf), out[0], 0, out[2]);
  }
  if (o.cope) {
    const c = k.g.ashlar.setCol(o.cope);
    for (const s of [-1, 1]) {
      const A0 = F.p(x + s * (hw + 0.12), yT - 0.1, z0 - 0.1), A1 = F.p(x + s * (hw + 0.12), yT + 0.3, z0 - 0.1), B0 = F.p(x, yT + rise + 0.05, z0 - 0.1), B1 = F.p(x, yT + rise + 0.45, z0 - 0.1);
      const Ai = F.p(x + s * (hw + 0.12), yT + 0.3, z0 + 0.35), Bi = F.p(x, yT + rise + 0.45, z0 + 0.35);
      c.quadOut(A0, A1, B1, B0, out[0], 0, out[2]);
      c.quadOut(A1, Ai, Bi, B1, F.c * s, 1, -F.s * s);
      c.quadOut(A0, A1, Ai, F.p(x + s * (hw + 0.12), yT - 0.1, z0 + 0.35), F.c * s, 0, -F.s * s);
    }
  }
  if (o.win) {
    const n = o.win.n ?? 1;
    for (let i = 0; i < n; i++) win(k, F, x + (i - (n - 1) / 2) * (o.win.w + 0.15), o.win.y ?? y0 + 0.35, o.win.w, o.win.h, { ...o.win, z: z0 });
  }
}

/** Brick chimney with a stone cap and pots. World position, frame for its turn. */
export function chimney(k: Kit, x: number, z: number, y0: number, y1: number, w: number, d: number, yaw: number, mat: MatKey, col: string, capCol = "#cfc6b4") {
  const F = new Frame(x, 0, z, yaw);
  const g = k.g[mat].setCol(col);
  g.groundFn = isFac(mat) ? SOLID : null;
  F.box(g, 0, y0, 0, w, y1 - y0, d);
  g.groundFn = null;
  F.box(k.g.ashlar.setCol(capCol), 0, y1 - 0.1, 0, w + 0.3, 0.28, d + 0.3);
  const n = Math.max(1, Math.floor(w / 0.7));
  for (let i = 0; i < n; i++) F.box(k.g.plain.setCol("#8a5a44"), -w / 2 + (w * (i + 0.5)) / n, y1 + 0.18, 0, 0.28, 0.5, 0.28);
}

/** Stepped buttress against a wall at x: two stages with sloped weatherings. */
export function buttress(k: Kit, F: Frame, x: number, w: number, d: number, y0: number, y1: number, col: string, mat: MatKey = "ashlar") {
  const g = k.g[mat].setCol(col), mid = y0 + (y1 - y0) * 0.55;
  const stage = (ya: number, yb: number, dd: number, cut: number) => {
    slab(g, F, x - w / 2, x + w / 2, ya, yb, dd);
    // sloped top back to the next stage
    const out = dirOf(F, -1);
    g.quadOut(F.p(x - w / 2, yb, -dd), F.p(x + w / 2, yb, -dd), F.p(x + w / 2, yb + (dd - cut) * 1.6, -cut), F.p(x - w / 2, yb + (dd - cut) * 1.6, -cut), out[0], 0.6, out[2]);
    for (const s of [-1, 1]) g.triOut(F.p(x + (s * w) / 2, yb, -dd), F.p(x + (s * w) / 2, yb + (dd - cut) * 1.6, -cut), F.p(x + (s * w) / 2, yb, -cut), F.c * s, 0, -F.s * s);
  };
  stage(y0, mid, d, d * 0.6);
  stage(mid, y1 - d * 0.96, d * 0.6, 0);
}

/** Battlements along a wall frame from x0 to x1. */
export function merlons(k: Kit, F: Frame, x0: number, x1: number, y: number, col: string, o: { w?: number; gap?: number; h?: number; d?: number; mat?: MatKey; z?: number } = {}) {
  const w = o.w ?? 0.9, gap = o.gap ?? 0.7, h = o.h ?? 0.8, d = o.d ?? 0.4;
  const n = Math.max(1, Math.round((x1 - x0 + gap) / (w + gap))), st = (x1 - x0 + gap) / n, g = k.g[o.mat ?? "ashlar"].setCol(col);
  for (let i = 0; i < n; i++) F.box(g, x0 + st * i + (st - gap) / 2, y, (o.z ?? 0) + d / 2, st - gap, h, d);
}

/** Glass entrance: n leaves in metal frames with a transom, centred x, sill y, at depth z. */
export function glassDoors(k: Kit, F: Frame, x: number, y: number, n: number, o: { w?: number; h?: number; transom?: number; frame?: string; z?: number; glow?: boolean } = {}) {
  const w = o.w ?? 0.98, h = o.h ?? 2.25, tr = o.transom ?? 0.6, z = o.z ?? -0.06, W = n * w;
  face(k.g.dark.setCol("#33424c"), F, x - W / 2, x + W / 2, y, y + h + tr, z);
  const g = k.g.plain.setCol(o.frame ?? "#9ba1a6");
  for (let i = 0; i <= n; i++) slab(g, F, x - W / 2 + i * w - 0.05, x - W / 2 + i * w + 0.05, y, y + h + tr, 0.06, z);
  slab(g, F, x - W / 2, x + W / 2, y + h - 0.05, y + h + 0.06, 0.06, z);
  if (tr) slab(g, F, x - W / 2, x + W / 2, y + h + tr - 0.06, y + h + tr + 0.04, 0.06, z);
  slab(g, F, x - W / 2, x + W / 2, y, y + 0.16, 0.04, z);
  // pull handles
  const hg = k.g.plain.setCol("#d6d9db");
  for (let i = 0; i < n; i++) {
    const hx = x - W / 2 + i * w + (i % 2 ? 0.13 : w - 0.13);
    slab(hg, F, hx - 0.02, hx + 0.02, y + 0.95, y + 1.35, 0.1, z);
  }
  if (o.glow !== false) {
    const p = F.p(x, y + h, z - 0.6);
    k.lights.push({ x: p[0], y: p[1], z: p[2], r: 2.4, color: "#ffe2b0" });
  }
}

/** Panelled wooden double door with a stone surround, optionally arched. */
export function woodDoors(k: Kit, F: Frame, x: number, y: number, w: number, h: number, o: { arch?: Arch; rise?: number; col?: string; trim?: string; tw?: number; z?: number; glass?: boolean } = {}) {
  const z = o.z ?? 0, col = o.col ?? "#5b3a24", out = dirOf(F, -1);
  const ah = o.arch ? o.rise ?? (o.arch === "round" ? w / 2 : w * 0.7) : 0;
  const g = k.g.plain.setCol(col);
  face(g, F, x - w / 2, x + w / 2, y, y + h, z - 0.04);
  if (o.arch) {
    const a = archPts(x, y + h, w, ah, o.arch, 8), gg = o.glass ? k.g.dark.setCol("#2a3036") : g;
    for (let m = 0; m < 8; m++) gg.triOut(F.p(a[m][0], a[m][1], z - 0.04), F.p(a[m + 1][0], a[m + 1][1], z - 0.04), F.p(x, y + h, z - 0.04), out[0], 0, out[2]);
  }
  const dk = k.g.plain.setCol(col, 0.62);
  face(dk, F, x - 0.03, x + 0.03, y, y + h, z - 0.06);
  for (const s of [-1, 1])
    for (const [ya, yb] of [[0.1, 0.38], [0.46, 0.9]]) {
      const cx = x + (s * w) / 4;
      if (o.glass && ya > 0.3) face(k.g.dark.setCol("#2a3036"), F, cx - w * 0.16, cx + w * 0.16, y + h * ya, y + h * yb, z - 0.06);
      else face(dk, F, cx - w * 0.17, cx + w * 0.17, y + h * ya, y + h * yb, z - 0.055);
    }
  if (o.trim) {
    const t = k.g.ashlar.setCol(o.trim), tw = o.tw ?? 0.35;
    slab(t, F, x - w / 2 - tw, x - w / 2, y, y + h, 0.16, z);
    slab(t, F, x + w / 2, x + w / 2 + tw, y, y + h, 0.16, z);
    if (o.arch) {
      const a = archPts(x, y + h, w, ah, o.arch, 8), b = archPts(x, y + h, w + tw * 2, ah + tw, o.arch, 8);
      for (let m = 0; m < 8; m++) {
        t.quadOut(F.p(a[m][0], a[m][1], z - 0.16), F.p(a[m + 1][0], a[m + 1][1], z - 0.16), F.p(b[m + 1][0], b[m + 1][1], z - 0.16), F.p(b[m][0], b[m][1], z - 0.16), out[0], 0, out[2]);
        const mx = (b[m][0] + b[m + 1][0]) / 2 - x, my = (b[m][1] + b[m + 1][1]) / 2 - y - h + 0.01;
        t.quadOut(F.p(b[m][0], b[m][1], z - 0.16), F.p(b[m + 1][0], b[m + 1][1], z - 0.16), F.p(b[m + 1][0], b[m + 1][1], z), F.p(b[m][0], b[m][1], z), mx * F.c, my, -mx * F.s);
      }
    } else slab(t, F, x - w / 2 - tw, x + w / 2 + tw, y + h, y + h + tw, 0.2, z);
  }
  const p = F.p(x, y + h + 0.4, z - 0.8);
  k.lights.push({ x: p[0], y: p[1], z: p[2], r: 2.2, color: "#ffd59a" });
}

/** Register an entrance for interiors.ts (0.5 m out from the wall). */
export function doorAt(k: Kit, F: Frame, b: Building, x: number, y: number, z = 0, main = false) {
  const p = F.p(x, y, z - 0.5);
  k.doors.push({ x: p[0], z: p[2], y, ground: k.world.heightAt(p[0], p[2]), nx: -F.s, nz: -F.c, name: b.name, steps: 0, bid: b.id, main });
}

/** Round (or square) post with a collider. */
export function post(k: Kit, F: Frame, x: number, z: number, y0: number, y1: number, s: number, col: string, mat: MatKey = "plain") {
  F.box(k.g[mat].setCol(col), x, y0, z, s, y1 - y0, s);
  colBox(k, F, x, z, s, s, y0, y1);
}

/** One-line name sign. */
export function nameAt(k: Kit, F: Frame, text: string, x: number, y: number, z: number, w: number, h: number, col: string, bg: string, serif = true, size = 0.62) {
  signAt(k, F, x, y, z, w, h, [{ text, size, y: 0.54, weight: "700", family: serif ? "Georgia, 'Times New Roman', serif" : "Helvetica, Arial, sans-serif" }], col, bg);
}

/** Highest and lowest ground along the front of a wall between x0 and x1. */
export function groundAt(k: Kit, F: Frame, x0: number, x1: number, z = -0.4) {
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i <= 4; i++) {
    const p = F.p(x0 + ((x1 - x0) * i) / 4, 0, z), h = k.world.heightAt(p[0], p[2]);
    lo = Math.min(lo, h);
    hi = Math.max(hi, h);
  }
  return { lo, hi };
}

// --- walls with real openings, glass, railings, letters (from the Case Quad halls) ---------------

/** The wall of a positive ring whose two ends are nearest p and q (either order). */
export function edgeNear(ring: XZ[], p: XZ, q: XZ): Wall {
  let best: Wall | null = null, bd = Infinity;
  const d = (u: XZ, v: XZ) => Math.hypot(u[0] - v[0], u[1] - v[1]);
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    const s = Math.min(d(a, p) + d(b, q), d(a, q) + d(b, p));
    if (s < bd) (bd = s), (best = wallAt(a, b));
  }
  return best!;
}

export const sameEdge = (w: Wall, e: Wall) => w.a === e.a && w.b === e.b;

/** Runs fn with the facade grade attribute set so the facade texture shows no windows: bare masonry at real brick size. */
export function bare(g: Geo, fn: () => void) {
  g.groundFn = SOLID;
  fn();
  g.groundFn = null;
}

export interface Hole { x0: number; x1: number; y0: number; y1: number }

/** Flat wall panel in local x/y at depth lz with rectangular openings cut out, plus the reveals of each opening. */
export function panel(g: Geo, F: Frame, x0: number, x1: number, y0: number, y1: number, lz: number, holes: Hole[] = [], depth = 0.22) {
  const ox = -F.s, oz = -F.c;
  const q = (a0: number, a1: number, b0: number, b1: number) => {
    if (a1 - a0 < 0.005 || b1 - b0 < 0.005) return;
    g.quadOut(F.p(a0, b0, lz), F.p(a1, b0, lz), F.p(a1, b1, lz), F.p(a0, b1, lz), ox, 0, oz, [a0, b0, a1, b0, a1, b1, a0, b1]);
  };
  bare(g, () => {
    const hs = holes.filter((h) => h.x1 > x0 && h.x0 < x1 && h.y1 > y0 && h.y0 < y1);
    const xs = [...new Set([x0, x1, ...hs.flatMap((h) => [Math.max(x0, h.x0), Math.min(x1, h.x1)])])].sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i++) {
      const m = (xs[i] + xs[i + 1]) / 2;
      const cut = hs.filter((h) => h.x0 < m && h.x1 > m).sort((a, b) => a.y0 - b.y0);
      let y = y0;
      for (const h of cut) {
        q(xs[i], xs[i + 1], y, Math.max(y, h.y0));
        y = Math.max(y, h.y1);
      }
      q(xs[i], xs[i + 1], y, y1);
    }
    if (depth <= 0) return;
    for (const h of hs) {
      const P = (x: number, y: number, z: number) => F.p(x, y, lz + z);
      const uvS = [0, h.y0, depth, h.y0, depth, h.y1, 0, h.y1], uvT = [h.x0, 0, h.x1, 0, h.x1, depth, h.x0, depth];
      g.quadOut(P(h.x0, h.y0, 0), P(h.x0, h.y0, depth), P(h.x0, h.y1, depth), P(h.x0, h.y1, 0), F.c, 0, -F.s, uvS);
      g.quadOut(P(h.x1, h.y0, 0), P(h.x1, h.y0, depth), P(h.x1, h.y1, depth), P(h.x1, h.y1, 0), -F.c, 0, F.s, uvS);
      g.quadOut(P(h.x0, h.y0, 0), P(h.x1, h.y0, 0), P(h.x1, h.y0, depth), P(h.x0, h.y0, depth), 0, 1, 0, uvT);
      g.quadOut(P(h.x0, h.y1, 0), P(h.x1, h.y1, 0), P(h.x1, h.y1, depth), P(h.x0, h.y1, depth), 0, -1, 0, uvT);
    }
  });
}

/** Blank masonry walls round a positive ring. */
export function wallRing(g: Geo, ring: XZ[], y0: number, y1: number) {
  for (let i = 0; i < ring.length; i++) {
    const w = wallAt(ring[i], ring[(i + 1) % ring.length]);
    if (w.L > 0.02) panel(g, w.F, 0, w.L, y0, y1, 0, [], 0);
  }
}

/** Frame.box (centre x, z, bottom y) with only its front (-z), and the top and ends the caller asks for. */
function boxIn(g: Geo, F: Frame, x: number, y: number, z: number, w: number, h: number, d: number, top: boolean, nx: boolean, px: boolean) {
  const W = w / 2, D = d / 2, P = (a: number, b: number, c: number) => F.p(x + a, y + b, z + c);
  const v = [P(-W, 0, D), P(W, 0, D), P(W, h, D), P(-W, h, D), P(-W, 0, -D), P(W, 0, -D), P(W, h, -D), P(-W, h, -D)];
  g.quad(v[5], v[4], v[7], v[6], [0, 0, w, 0, w, h, 0, h]);
  if (px) g.quad(v[1], v[5], v[6], v[2], [0, 0, d, 0, d, h, 0, h]);
  if (nx) g.quad(v[4], v[0], v[3], v[7], [0, 0, d, 0, d, h, 0, h]);
  if (top) g.quad(v[3], v[2], v[6], v[7], [0, 0, w, 0, w, d, 0, d]);
}

/** (landmarks-quad-kit's `win`.) A framed window set back in an opening: cols x rows lights, each column on the lit-window atlas. */
export function recessedWin(k: Kit, F: Frame, h: Hole, lz: number, opt: { cols?: number; rows?: number; frame?: string; depth?: number; t?: number; sill?: string } = {}) {
  const { cols = 1, rows = 1, frame = "#3b4046", depth = 0.2, t = 0.07 } = opt;
  const z = lz + depth, w = (h.x1 - h.x0) / cols, hh = (h.y1 - h.y0) / rows;
  for (let c = 0; c < cols; c++) windowQ(k, F, h.x0 + w * c, h.x0 + w * (c + 1), h.y0, h.y1, z - 0.02);
  // mullions and rails as Frame.box would draw them, less the faces buried in the glass, the jambs and the head
  const g = k.g.plain.setCol(frame);
  for (let c = 0; c <= cols; c++) boxIn(g, F, h.x0 + w * c, h.y0, z - 0.05, t, h.y1 - h.y0, 0.1, false, c > 0, c < cols);
  for (let r = 0; r <= rows; r++) boxIn(g, F, (h.x0 + h.x1) / 2, h.y0 + hh * r - t / 2, z - 0.055, h.x1 - h.x0, t, 0.1, r < rows, false, false);
  if (opt.sill) F.box(k.g.ashlar.setCol(opt.sill), (h.x0 + h.x1) / 2, h.y0 - 0.14, lz - 0.02, h.x1 - h.x0 + 0.24, 0.14, 0.22);
}

/** Extrude a profile of [y, outward metres] points along local x (cornices, bullnose canopies). */
export function profile(g: Geo, F: Frame, x0: number, x1: number, y: number, lz: number, pts: [number, number][], caps = true) {
  let cy = 0, co = 0;
  for (const p of pts) (cy += p[0] / pts.length), (co += p[1] / pts.length);
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ya, oa] = pts[i], [yb, ob] = pts[i + 1];
    // normal in (y, outward): perpendicular to the segment, pointing away from the profile's middle
    let ny = ob - oa, no = -(yb - ya);
    if (ny * ((ya + yb) / 2 - cy) + no * ((oa + ob) / 2 - co) < 0) (ny = -ny), (no = -no);
    const sl = Math.hypot(yb - ya, ob - oa);
    g.quadOut(F.p(x0, y + ya, lz - oa), F.p(x1, y + ya, lz - oa), F.p(x1, y + yb, lz - ob), F.p(x0, y + yb, lz - ob), -F.s * no, ny, -F.c * no, [x0, 0, x1, 0, x1, sl, x0, sl]);
  }
  if (!caps) return;
  for (const [x, s] of [[x0, -1], [x1, 1]] as const)
    for (let i = 1; i + 1 < pts.length; i++) {
      const V = (j: number) => F.p(x, y + pts[j][0], lz - pts[j][1]);
      g.triOut(V(0), V(i), V(i + 1), F.c * s, 0, -F.s * s);
    }
}

// ------------------------------------------------------------------------------------------------
// See-through glass (entrance lobbies): one merged transparent mesh for every quad building.
// ------------------------------------------------------------------------------------------------
const glassOf = new WeakMap<Kit, Geo>();
export function quadGlass(k: Kit): Geo {
  let g = glassOf.get(k);
  if (!g) glassOf.set(k, (g = new Geo()));
  return g.setCol("#ffffff");
}

/** Call once every landmark is built: turns the collected glass into one mesh. */
export function finishQuadGlass(k: Kit) {
  const g = glassOf.get(k);
  if (!g?.count) return;
  // each building's entrance glass in its own spec's tint (data/glass-specs.ts), brighter than it reads in a facade
  const t = new THREE.Color();
  for (let v = 0; v < g.rm.length; v++) {
    if (!g.rm[v] || g.c[v * 3] + g.c[v * 3 + 1] + g.c[v * 3 + 2] < 2.999) continue; // a builder's own glass colour stays
    t.setHex(specOf(g.rm[v], g.n[v * 3], g.n[v * 3 + 2]).tint);
    const k = 0.45 / Math.max(t.r, t.g, t.b, 0.02);
    g.c[v * 3] = t.r * k;
    g.c[v * 3 + 1] = t.g * k;
    g.c[v * 3 + 2] = t.b * k;
  }
  const mat = new THREE.MeshStandardMaterial({ color: "#ffffff", vertexColors: true, transparent: true, opacity: 0.3, roughness: 0.05, metalness: 0.35, depthWrite: false, side: THREE.DoubleSide });
  const m = new THREE.Mesh(g.build(), mat);
  m.name = "bld-entrance-glass";
  m.matrixAutoUpdate = false;
  m.renderOrder = 2;
  k.extra.push(m);
}

/** A pane of entrance glass in local x/y at depth lz. */
export function pane(k: Kit, F: Frame, x0: number, x1: number, y0: number, y1: number, lz: number) {
  quadGlass(k).quadOut(F.p(x0, y0, lz), F.p(x1, y0, lz), F.p(x1, y1, lz), F.p(x0, y1, lz), -F.s, 0, -F.c);
}

/** A pane running out from the wall (side of a vestibule), at local x from lz z0 to z1. */
export function paneSide(k: Kit, F: Frame, x: number, z0: number, z1: number, y0: number, y1: number) {
  quadGlass(k).quadOut(F.p(x, y0, z0), F.p(x, y0, z1), F.p(x, y1, z1), F.p(x, y1, z0), F.c, 0, -F.s);
}

/**
 * A run of full-height metal-and-glass doors and sidelights along local x at depth lz.
 * kinds: "d" = a door leaf (stiles, kick rail, push bar), "g" = fixed glass; widths in metres.
 */
export function glassFront(k: Kit, F: Frame, x0: number, y: number, h: number, lz: number, bays: { kind: "d" | "g"; w: number }[], metal: string, t = 0.06, g: Geo = k.g.steel) {
  let x = x0;
  g.setCol(metal);
  for (const b of bays) {
    pane(k, F, x, x + b.w, y, y + h, lz);
    F.box(g, x, y, lz, t, h, 0.1);
    F.box(g, x + b.w / 2, y, lz, b.w, b.kind === "d" ? 0.16 : 0.1, 0.09); // kick rail
    F.box(g, x + b.w / 2, y + h - 0.09, lz, b.w, 0.09, 0.09); // head
    if (b.kind === "d") {
      const z = lz - 0.07;
      F.box(g, x + b.w / 2, y + 1.0, z, b.w - 0.14, 0.05, 0.05); // push bar
      F.box(g, x + b.w * 0.82, y + 1.0, z - 0.02, 0.045, 0.55, 0.05); // pull
      if (h > 2.3) F.box(g, x + b.w / 2, y + 2.12, lz, b.w, 0.05, 0.07); // transom line
    }
    x += b.w;
  }
  F.box(g, x, y, lz, t, h, 0.1);
  return x;
}

/** Pipe railing between two world points at deck level y: posts, a round top rail and `rails` lower rails. */
export function railing(k: Kit, a: XZ, b: XZ, y: number, col = "#e9ebea", hgt = 1.07, rails = 4, key: MatKey = "plain") {
  const w = wallAt(a, b), g = k.g[key].setCol(col);
  const n = Math.max(1, Math.round(w.L / 1.6));
  for (let i = 0; i <= n; i++) w.F.box(g, (w.L * i) / n, y, 0, 0.06, hgt, 0.06);
  w.F.box(g, w.L / 2, y + hgt - 0.03, 0, w.L + 0.06, 0.07, 0.09);
  for (let r = 1; r <= rails; r++) w.F.box(g, w.L / 2, y + (hgt * r) / (rails + 1) - 0.02, 0, w.L, 0.04, 0.04);
  // collider: small boxes along the run so diagonals stay thin
  const m = Math.max(1, Math.ceil(w.L / 0.4));
  for (let i = 0; i < m; i++) {
    const t0 = i / m, t1 = (i + 1) / m;
    const x0 = a[0] + (b[0] - a[0]) * t0, x1 = a[0] + (b[0] - a[0]) * t1, z0 = a[1] + (b[1] - a[1]) * t0, z1 = a[1] + (b[1] - a[1]) * t1;
    k.colliders.push({ minX: Math.min(x0, x1) - 0.06, maxX: Math.max(x0, x1) + 0.06, minZ: Math.min(z0, z1) - 0.06, maxZ: Math.max(z0, z1) + 0.06, minY: y, maxY: y + hgt });
  }
}

// ------------------------------------------------------------------------------------------------
// Raised letters: strokes on a 4 x 6 grid, extruded.
// ------------------------------------------------------------------------------------------------
const O = "0,1 1,0 3,0 4,1 4,5 3,6 1,6 0,5 0,1";
const FONT: Record<string, string> = {
  A: "0,0 2,6 4,0;0.8,2.2 3.2,2.2", B: "0,0 0,6 3,6 4,5.2 4,4 3,3.2 0,3.2;3,3.2 4,2.4 4,0.8 3,0 0,0", C: "4,1 3,0 1,0 0,1 0,5 1,6 3,6 4,5", D: "0,0 0,6 2.6,6 4,4.6 4,1.4 2.6,0 0,0",
  E: "4,0 0,0 0,6 4,6;0,3 3.2,3", F: "0,0 0,6 4,6;0,3 3.2,3", G: "4,5 3,6 1,6 0,5 0,1 1,0 3,0 4,1 4,3 2.4,3", H: "0,0 0,6;4,0 4,6;0,3 4,3", I: "2,0 2,6", J: "0,1 1,0 2,0 3,1 3,6", K: "0,0 0,6;4,6 0,2.6;1.4,3.6 4,0",
  L: "0,6 0,0 4,0", M: "0,0 0,6 2.2,2 4.4,6 4.4,0", N: "0,0 0,6 4,0 4,6", O, P: "0,0 0,6 3,6 4,5 4,4 3,3 0,3", Q: O + ";2.4,1.6 4,-0.4", R: "0,0 0,6 3,6 4,5 4,4.2 3,3.2 0,3.2;2.2,3.2 4,0", S: "0,1 1,0 3,0 4,1 4,2.2 3,3 1,3 0,3.8 0,5 1,6 3,6 4,5",
  T: "0,6 4,6;2,6 2,0", U: "0,6 0,1 1,0 3,0 4,1 4,6", V: "0,6 2,0 4,6", W: "0,6 1.2,0 2.4,4 3.6,0 4.8,6", X: "0,0 4,6;0,6 4,0", Y: "0,6 2,3 4,6;2,3 2,0", Z: "0,6 4,6 0,0 4,0", "0": O, "2": "0,5 1,6 3,6 4,5 4,4 0,0 4,0", "4": "3,0 3,6 0,2 4,2", "9": "0,1 1,0 3,0 4,1 4,5 3,6 1,6 0,5 0,4 1,3 4,3", "&": "4,0 0.6,4.6 1.4,6 2.6,5.2 0.2,2 1,0 2.2,0 4,2", ".": "0,0 0,0.5", "-": "0.6,3 3.4,3", "'": "1,6 1,4.8",
  "1": "1,5 2,6 2,0", "3": "0,5 1,6 3,6 4,5 4,4 3,3.2 1.4,3.2;3,3.2 4,2.4 4,1 3,0 1,0 0,1", "5": "4,6 0,6 0,3.4 3,3.4 4,2.4 4,1 3,0 1,0 0,1", "6": "4,5 3,6 1,6 0,5 0,1 1,0 3,0 4,1 4,2.4 3,3.4 0,3.4", "7": "0,6 4,6 1.4,0", "8": "1,3.2 0,4 0,5 1,6 3,6 4,5 4,4 3,3.2 1,3.2 0,2.4 0,1 1,0 3,0 4,1 4,2.4 3,3.2",
};

/** Metal letters standing off a wall: centred at local x (reads left to right for somebody facing the wall), baseline y, letter height h. */
export function letters(k: Kit, F: Frame, text: string, xc: number, y: number, lz: number, h: number, col: string, key: MatKey = "plain", weight = 0.15, proud = 0.07) {
  const u = h / 6, t = h * weight, g = k.g[key];
  const adv = (c: string) => (c === " " ? 3 : c === "I" || c === "." || c === "'" ? 2.6 : c === "M" || c === "W" ? 6.4 : 5.7) * u;
  let total = 0;
  for (const c of text) total += adv(c);
  let x = total / 2 - 0.8 * u; // reader's left is local +x
  for (const c of text) {
    const gl = FONT[c], off = c === "I" || c === "'" ? 1.1 : 0;
    for (const st of gl ? gl.split(";") : []) {
      const pts = st.split(" ").map((p) => p.split(",").map(Number));
      for (let i = 0; i + 1 < pts.length; i++) {
        const ax = xc + x - (pts[i][0] - off) * u, ay = y + pts[i][1] * u, bx = xc + x - (pts[i + 1][0] - off) * u, by = y + pts[i + 1][1] * u;
        const l = Math.hypot(bx - ax, by - ay) || 1, ex = ((bx - ax) / l) * t * 0.5, ey = ((by - ay) / l) * t * 0.5, nx = -ey, ny = ex;
        const c4: [number, number][] = [[ax - ex + nx, ay - ey + ny], [bx + ex + nx, by + ey + ny], [bx + ex - nx, by + ey - ny], [ax - ex - nx, ay - ey - ny]];
        g.setCol(col);
        const f: V3[] = c4.map((p) => F.p(p[0], p[1], lz - proud));
        g.quadOut(f[0], f[1], f[2], f[3], -F.s, 0, -F.c);
        g.setCol(col, 0.7);
        for (let e = 0; e < 4; e++) {
          const p = c4[e], r = c4[(e + 1) % 4];
          const mx = (p[0] + r[0]) / 2 - (ax + bx) / 2, my = (p[1] + r[1]) / 2 - (ay + by) / 2;
          g.quadOut(F.p(p[0], p[1], lz - proud), F.p(r[0], r[1], lz - proud), F.p(r[0], r[1], lz), F.p(p[0], p[1], lz), mx * F.c, my, -mx * F.s);
        }
      }
    }
    x -= adv(c);
  }
}

/** Mixed-case lettering painted straight on a wall (no backing panel): w x h metres, centred at local x, baseline box from y. */
export function textSign(k: Kit, F: Frame, lines: string[], xc: number, y: number, lz: number, w: number, h: number, col: string, align: "center" | "start" | "end" = "center", font = "600 {s}px Segoe UI, Helvetica, Arial, sans-serif") {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = Math.max(32, Math.round((512 * h) / w));
  const x = c.getContext("2d")!, row = c.height / lines.length;
  x.fillStyle = col;
  x.textBaseline = "middle";
  x.textAlign = align;
  let s = row * 0.82;
  x.font = font.replace("{s}", String(Math.round(s)));
  const wide = Math.max(...lines.map((l) => x.measureText(l).width));
  if (wide > c.width - 8) x.font = font.replace("{s}", String(Math.round((s *= (c.width - 8) / wide))));
  lines.forEach((l, i) => x.fillText(l, align === "center" ? c.width / 2 : align === "start" ? 4 : c.width - 4, row * (i + 0.5)));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 }));
  const p = F.p(xc, y + h / 2, lz - 0.03);
  m.position.set(p[0], p[1], p[2]);
  m.rotation.y = F.yaw + Math.PI;
  m.renderOrder = 1;
  k.extra.push(m);
}

export function doorLight(k: Kit, F: Frame, x: number, y: number, lz: number, r = 2.4, color = "#ffe9c4") {
  const p = F.p(x, y, lz);
  k.lights.push({ x: p[0], y: p[1], z: p[2], r, color });
}
