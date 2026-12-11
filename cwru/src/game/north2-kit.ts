// Parts for the hand-built halls north of Euclid (landmarks-north2.ts): solid masonry walls, windows with frames,
// sills and arches, pitched roofs with copings, dormers, chimneys, buttresses, battlements, portals.
// Everything is drawn in wall frames: local x runs along a wall from 0 to L, local -z points outward.
import type { Building, XZ } from "./contracts";
import { Frame, type Geo, type V3 } from "./buildings-geo";
import { cap, setWallGround, walls, type Kit, type MatKey } from "./buildings-kit";
import { offset, polyColliders, positive } from "./buildings-shape";
import { facadeTex, type FacadeKind } from "./buildings-tex";
import { colBox, signAt, windowQ } from "./landmarks-kit";

const SOLID = () => 1e4; // ground far above: the facade shader shows its window-free masonry

export interface Wall { F: Frame; L: number; a: XZ; b: XZ }

/** The wall through a and b as a frame whose -z faces away from `inside`. x = 0 is at the end that is on the LEFT
 *  seen from inside (so on the right for somebody looking at the wall from outside). */
export function wallAt(a: XZ, b: XZ, inside: XZ): Wall {
  let dx = b[0] - a[0], dz = b[1] - a[1];
  // outward normal of direction a->b is (dz, -dx)
  if (dz * (inside[0] - a[0]) - dx * (inside[1] - a[1]) > 0) {
    [a, b] = [b, a];
    dx = -dx; dz = -dz;
  }
  return { F: new Frame(a[0], 0, a[1], Math.atan2(-dz, dx)), L: Math.hypot(dx, dz), a, b };
}

const isFac = (m: MatKey): m is FacadeKind => !["ashlar", "plain", "roofFlat", "slate", "seam", "steel", "window", "dark", "shingle"].includes(m);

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

/** Flat roof with a parapet. */
export function flat(k: Kit, ring: XZ[], y: number, ph: number, col: string, roofCol = "#d8d5cd", mat: MatKey = "ashlar") {
  const r = positive(ring);
  cap(k.g.roofFlat.setCol(roofCol), r, undefined, y);
  if (ph <= 0) return;
  const o = offset(r, 0.12), i0 = offset(r, -0.3), g = k.g[mat].setCol(col);
  walls(g, o, y - 0.35, y + ph, 0, null);
  walls(g, [...i0].reverse(), y, y + ph, 0, null);
  for (let i = 0; i < r.length; i++) {
    const j = (i + 1) % r.length;
    g.quadOut([i0[i][0], y + ph, i0[i][1]], [i0[j][0], y + ph, i0[j][1]], [o[j][0], y + ph, o[j][1]], [o[i][0], y + ph, o[i][1]], 0, 1, 0);
    g.quadOut([r[i][0], y - 0.35, r[i][1]], [r[j][0], y - 0.35, r[j][1]], [o[j][0], y - 0.35, o[j][1]], [o[i][0], y - 0.35, o[i][1]], 0, -1, 0);
  }
}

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
    const c = cellN++ * 7, i = c % 4, j = ((c / 4) | 0) % 4;
    const U = (px: number) => i / 4 + 0.01 + ((px - x0) / w) * 0.23, V = (py: number) => j / 4 + 0.01 + ((py - y) / (h + ah)) * 0.23;
    const pts = archPts(x, top, w, ah, o.arch, 8);
    const ring: [number, number][] = [[x1, y], ...pts.slice().reverse(), [x0, y]];
    const cx = x, cy = y + h * 0.5;
    const P = (q: [number, number]) => F.p(q[0], q[1], z - 0.025);
    for (let m = 0; m < ring.length; m++) {
      const a = ring[m], b = ring[(m + 1) % ring.length];
      g.triOut(P(a), P(b), F.p(cx, cy, z - 0.025), out[0], 0, out[2], [U(a[0]), V(a[1]), U(b[0]), V(b[1]), U(cx), V(cy)]);
    }
  }
  // sash frame and glazing bars
  if (o.frame) {
    const g = k.g.plain.setCol(o.frame), zf = z - 0.05, f = Math.min(0.09, w * 0.08);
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
