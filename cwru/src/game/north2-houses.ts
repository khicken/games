// The old houses and small halls between Bellflower Road and East Boulevard: Glidden House, the Alumni House with the
// Linsalata Alumni Center, Wolstein Hall, the Mandel Center and the Bellflower Road houses. Shapes and roofs from
// Google Earth 3D (2023); the street fronts are mostly hidden by trees there, so windows and porches are guesses.
import type { Building, XZ } from "./contracts";
import { Frame, type V3 } from "./buildings-geo";
import { cap, groundRange, type Kit, type MatKey } from "./buildings-kit";
import { offset, positive, wings } from "./buildings-shape";
import { doorsOf, type DoorSpec } from "./doors";
import { chimney, course, dormer, face, flat, lights, mass, massCol, nameAt, post, quoins, roofAB, slab, solid, win } from "./north2-kit";
import { sideAt, sides } from "./north2-nrv";

interface HouseOpt {
  eave: number; // m above the lowest ground
  rise?: number; // steepness: ridge height per half width
  mat: MatKey; col: string; roof: string; trim: string;
  upper?: [MatKey, string]; // top storey in another material
  timber?: boolean; // dark half-timbering on the gables
  dormers?: number; // one per this many metres of roof
  chimneys?: number;
  gables?: [number, number, number, number][]; // [x, z of a point on the wall, width, how far above the eaves the point stands]
  win?: { w: number; h: number; every: number };
  hip?: boolean;
  porch?: boolean;
}
const nearDoor = (ds: DoorSpec[], x: number, z: number, d: number) => ds.some((q) => Math.hypot(q.x - x, q.z - z) < d);

/** A steep-roofed old house on any footprint: a ridge over each wing, gables, dormers, chimneys, sash windows. */
export function manor(k: Kit, ring: XZ[], ds: DoorSpec[], o: HouseOpt) {
  const O = positive(ring), { lo, hi } = groundRange(k.world, O), yE = Math.max(lo + o.eave, hi + Math.min(o.eave, 4.6));
  const W = o.win ?? { w: 1.1, h: 1.7, every: 2.9 }, st = Math.max(1, Math.round((yE - hi) / 3.1)), fh = (yE - hi) / st;
  const yU = o.upper ? yE - fh * 0.95 : yE;
  mass(k, O, lo - 1.5, yU, o.mat, o.col);
  if (o.upper) {
    mass(k, offset(O, 0.12), yU, yE, o.upper[0], o.upper[1]);
    course(k, O, yU - 0.16, yU + 0.1, 0.2, o.trim, "plain");
  }
  massCol(k, O, lo - 1.5, yE);
  course(k, O, lo - 1.5, hi + 0.35, 0.04, "#a8a093", "ashlar");
  cap(k.g.roofFlat.setCol("#6b6863"), O, undefined, yE - 0.02);
  for (const w of sides(O)) {
    if (w.L < 1.9) continue;
    const n = Math.max(1, Math.floor((w.L - 0.6) / W.every));
    for (let i = 0; i < n; i++) for (let s = 0; s < st; s++) {
      const x = (w.L * (i + 0.5)) / n, p = w.F.p(x, 0, 0), y = hi + s * fh + 0.85;
      if (y - k.world.heightAt(p[0] - w.F.s, p[2] - w.F.c) < 0.5 || (s === 0 && nearDoor(ds, p[0], p[2], 2))) continue;
      if (w.L < 1.9 + W.w) continue;
      win(k, w.F, x, y, W.w, Math.min(W.h, fh - 1.1), { frame: "#efece4", trim: o.trim, tw: 0.13, jambs: true, sill: o.trim, z: s === st - 1 && o.upper ? -0.13 : 0 });
    }
  }
  const { wings: ws } = wings(O);
  const slope = o.rise ?? 1;
  let cn = 0;
  ws.forEach((w, wi) => {
    if (w.W < 3) return;
    const F = new Frame(w.cx, 0, w.cz, w.yaw), hw = w.W / 2 + 0.05, rise = Math.min(hw * slope, 6.4), a = F.p(-w.L / 2, 0, 0), e = F.p(w.L / 2, 0, 0);
    const end = (wall: boolean) => (wall ? (o.hip ? "hip" as const : "gable" as const) : "open" as const);
    roofAB(k, [a[0], a[2]], [e[0], e[2]], hw, yE, rise, { col: o.roof, ov: 0.5, e0: end(w.wallB), e1: end(w.wallA), wall: o.upper ? o.upper[0] : o.mat, wallCol: o.upper ? o.upper[1] : o.col, fascia: o.trim, hipRun: hw * 0.8 });
    // gable windows and half-timbering
    if (!o.hip) for (const [wall, sg] of [[w.wallA, 1], [w.wallB, -1]] as const) {
      if (!wall) continue;
      const G = new Frame(...F.p((sg * w.L) / 2, 0, 0), w.yaw + (sg > 0 ? -Math.PI / 2 : Math.PI / 2));
      win(k, G, 0, yE + 0.35, Math.min(1.2, hw * 0.4), Math.min(1.7, rise * 0.42), { frame: "#efece4", trim: o.trim, tw: 0.13, jambs: true, z: -0.05 });
      if (o.timber) for (const x of [-0.66, -0.33, 0.33, 0.66]) face(k.g.plain.setCol("#4a3b30"), G, x * hw - 0.09, x * hw + 0.09, yE, yE + rise * (1 - Math.abs(x)) - 0.2, -0.07);
      if (o.timber) face(k.g.plain.setCol("#4a3b30"), G, -hw + 0.2, hw - 0.2, yE, yE + 0.2, -0.08);
    }
    // dormers on both slopes, clear of the other wings' roofs
    const per = o.dormers ?? 0;
    if (per) for (const sg of [1, -1]) {
      const D = new Frame(w.cx, 0, w.cz, w.yaw + (sg > 0 ? 0 : Math.PI)), n = Math.floor((w.L - 3) / per);
      for (let i = 0; i < n; i++) {
        const x = -w.L / 2 + 1.5 + ((w.L - 3) * (i + 0.5)) / n, z0 = -hw + 1.1, q = D.p(x, 0, -hw - 0.8);
        if (ws.some((v, vi) => vi !== wi && inWing(v, q[0], q[2]))) continue;
        const y0 = yE + (1.1 / hw) * rise - 0.15, h = 1.35, r = 0.95;
        if (y0 + h + r > yE + rise - 0.2) continue;
        dormer(k, D, x, z0, y0, 1.7, h, r, ((h + r + 0.15) / rise) * hw, { col: o.trim, roof: o.roof, trim: o.trim, win: { w: 0.95, h: 1.05, frame: "#efece4" } });
      }
    }
    if (cn < (o.chimneys ?? 0)) {
      const c = F.p((cn % 2 ? -1 : 1) * (w.L / 2 - 1.2), 0, hw * 0.35);
      chimney(k, c[0], c[2], yE - 0.5, yE + rise + 1.4, 1.5, 0.85, w.yaw, "brick", "#c9988a");
      cn++;
    }
  });
  // big gabled bays standing proud of a wall
  for (const [x, z, bw, up] of o.gables ?? []) {
    const w = sideAtPoint(O, x, z), p = (x - w.a[0]) * w.F.c - (z - w.a[1]) * w.F.s, r = bw * 0.5 * Math.max(1, slope);
    const u = o.upper ?? [o.mat, o.col];
    dormer(k, w.F, p, -0.5, lo - 1, bw, yE + up - lo + 1, r, 6, { wall: u[0], col: u[1], roof: o.roof, trim: o.trim, win: { w: 0.95, h: 1.7, n: Math.max(2, Math.round(bw / 1.9)), y: yE - fh + 0.85, frame: "#efece4" } });
    for (let s = 0; s < st; s++) if (s < st - 1 && !nearDoor(ds, x, z, 2.4)) lights(k, w.F, p, hi + s * fh + 0.85, Math.max(2, Math.round(bw / 1.6)), 0.85, 1.6, { z: -0.5, trim: o.trim, frame: "#efece4" });
    win(k, w.F, p, yE + up + 0.2, 0.9, Math.min(1.4, r * 0.5), { z: -0.5, frame: "#efece4", trim: o.trim, tw: 0.12, jambs: true });
    if (o.timber) {
      for (const t of [-0.6, -0.28, 0.28, 0.6]) face(k.g.plain.setCol("#4a3b30"), w.F, p + (t * bw) / 2 - 0.08, p + (t * bw) / 2 + 0.08, yE + up - 0.1, yE + up + r * (1 - Math.abs(t)) - 0.2, -0.53);
      face(k.g.plain.setCol("#4a3b30"), w.F, p - bw / 2, p + bw / 2, yE + up - 0.2, yE + up, -0.54);
    }
  }
  // a porch roof on posts over the main door
  const d = o.porch ? ds.find((q) => q.main) ?? ds[0] : undefined;
  if (d) {
    const F = new Frame(d.x, 0, d.z, Math.atan2(-d.nx, -d.nz)), g = k.world.heightAt(d.x + d.nx, d.z + d.nz);
    F.box(k.g.plain.setCol(o.trim), 0, g + 2.95, -1.1, 4, 0.35, 2.3);
    k.g.slate.setCol(o.roof).quadOut(F.p(-2.2, g + 3.3, -2.5), F.p(2.2, g + 3.3, -2.5), F.p(2.2, g + 4.1, 0), F.p(-2.2, g + 4.1, 0), -F.s * 0.4, 1, -F.c * 0.4, [0, 0, 4.4, 0, 4.4, 2.6, 0, 2.6]);
    for (const sx of [-1.8, 1.8]) post(k, F, sx, -2.05, k.world.heightAt(...xz(F.p(sx, 0, -2.05))) - 0.3, g + 3, 0.22, o.trim);
  }
  return { yE, lo, hi };
}
const xz = (p: V3): [number, number] => [p[0], p[2]];
const inWing = (w: { cx: number; cz: number; yaw: number; L: number; W: number }, x: number, z: number) => {
  const c = Math.cos(w.yaw), s = Math.sin(w.yaw), dx = x - w.cx, dz = z - w.cz;
  return Math.abs(dx * c - dz * s) < w.L / 2 && Math.abs(dx * s + dz * c) < w.W / 2;
};
/** The wall passing nearest to a point. */
function sideAtPoint(ring: XZ[], x: number, z: number) {
  const d = (w: { a: XZ; b: XZ; L: number }) => {
    const t = Math.max(0, Math.min(1, ((x - w.a[0]) * (w.b[0] - w.a[0]) + (z - w.a[1]) * (w.b[1] - w.a[1])) / (w.L * w.L)));
    return Math.hypot(w.a[0] + (w.b[0] - w.a[0]) * t - x, w.a[1] + (w.b[1] - w.a[1]) * t - z);
  };
  return sides(ring).reduce((m, w) => (d(w) < d(m) ? w : m));
}
/** Sloped roof sides up to a flat top, over a rectangle of a frame. */
function mansard(k: Kit, F: Frame, x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, inset: number, col: string, topCol: string, ov = 0.5, mat: MatKey = "slate") {
  const A = [[x0 - ov, z0 - ov], [x1 + ov, z0 - ov], [x1 + ov, z1 + ov], [x0 - ov, z1 + ov]], B = [[x0 + inset, z0 + inset], [x1 - inset, z0 + inset], [x1 - inset, z1 - inset], [x0 + inset, z1 - inset]];
  const N = [[0, -1], [1, 0], [0, 1], [-1, 0]], sl = Math.hypot(inset + ov, y1 - y0);
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4, [nx, nz] = N[i], l = Math.hypot(A[j][0] - A[i][0], A[j][1] - A[i][1]);
    k.g[mat].setCol(col).quadOut(F.p(A[i][0], y0, A[i][1]), F.p(A[j][0], y0, A[j][1]), F.p(B[j][0], y1, B[j][1]), F.p(B[i][0], y1, B[i][1]), nx * F.c + nz * F.s, 0.7, -nx * F.s + nz * F.c, [0, 0, l, 0, l - inset, sl, inset, sl]);
    k.g.plain.setCol("#e6e2d8").quadOut(F.p(A[i][0], y0 - 0.3, A[i][1]), F.p(A[j][0], y0 - 0.3, A[j][1]), F.p(A[j][0], y0 + 0.02, A[j][1]), F.p(A[i][0], y0 + 0.02, A[i][1]), nx * F.c + nz * F.s, 0, -nx * F.s + nz * F.c);
    k.g.plain.quadOut(F.p(A[i][0], y0 - 0.3, A[i][1]), F.p(A[j][0], y0 - 0.3, A[j][1]), F.p(A[j][0] + (j === 0 || j === 3 ? ov : -ov), y0 - 0.3, A[j][1] + (j < 2 ? ov : -ov)), F.p(A[i][0] + (i === 0 || i === 3 ? ov : -ov), y0 - 0.3, A[i][1] + (i < 2 ? ov : -ov)), 0, -1, 0);
  }
  k.g.roofFlat.setCol(topCol).quadOut(F.p(B[0][0], y1, B[0][1]), F.p(B[1][0], y1, B[1][1]), F.p(B[2][0], y1, B[2][1]), F.p(B[3][0], y1, B[3][1]), 0, 1, 0);
}

const SLATE = "#a39c92", BRICK = "#d0a194";
export function glidden(k: Kit, b: Building) {
  const p = b.poly, ds = doorsOf(k.world, b);
  // the 1910 house: brick and white stone quoins, steep slates, a turret with a pointed cap
  const M: XZ[] = [p[12], p[13], p[14], p[15], p[16], p[17], p[18], p[19], p[20], p[21], p[22], p[23], p[24], p[25], p[26], p[27], p[28], p[29], p[30], p[31]];
  const m = manor(k, M, ds, { eave: 6.8, rise: 1.15, mat: "brick", col: BRICK, roof: SLATE, trim: "#e9e3d4", dormers: 4.5, chimneys: 3, gables: [[18.4, -762.4, 6, 1.2], [5, -775.5, 5, 0.6]], win: { w: 1.2, h: 1.8, every: 2.8 } });
  for (const w of sides(M)) if (w.L > 4) for (const [x, d] of [[0, 1], [w.L, -1]] as const) quoins(k, w.F, x, d, m.lo, m.yE, "#e9e3d4", 0, 0.6);
  const tx = 24.2, tz = -781, R = 2.1, tr: XZ[] = Array.from({ length: 10 }, (_, i): XZ => [tx + Math.cos((i / 10) * 6.2832) * R, tz + Math.sin((i / 10) * 6.2832) * R]), yt = m.yE + 2.6;
  mass(k, tr, m.lo - 1.5, yt, "brick", BRICK);
  massCol(k, tr, m.lo - 1.5, yt);
  course(k, tr, yt - 0.4, yt, 0.18, "#e9e3d4");
  for (let i = 0; i < 10; i++) {
    const a = tr[i], c = tr[(i + 1) % 10], g = (q: XZ): V3 => [tx + (q[0] - tx) * 1.18, yt - 0.1, tz + (q[1] - tz) * 1.18];
    k.g.slate.setCol(SLATE).triOut(g(a), g(c), [tx, yt + 6, tz], (a[0] + c[0]) / 2 - tx, 0.4, (a[1] + c[1]) / 2 - tz, [0, 0, 1.4, 0, 0.7, 6]);
  }
  // the long guest wing: three storeys, white window surrounds and bands, flat ribbed roof
  const w1: XZ[] = [p[0], p[1], p[2], p[7], p[8], p[9], p[10], p[11], p[12], ...p.slice(31)];
  const O = positive(w1), { lo, hi } = groundRange(k.world, O), top = Math.max(lo + 9.6, hi + 8.6), fh = (top - 0.8 - hi) / 3;
  mass(k, O, lo - 1.5, top, "brick", BRICK);
  massCol(k, O, lo - 1.5, top);
  solid(k, () => flat(k, O, top, 0.9, BRICK, "#97939a", "brick"));
  course(k, O, top + 0.75, top + 0.95, 0.2, "#e9e3d4");
  course(k, O, top - 0.5, top - 0.25, 0.1, "#e9e3d4");
  course(k, O, hi + fh - 0.15, hi + fh + 0.1, 0.08, "#e9e3d4");
  course(k, O, lo - 1.5, hi + 0.4, 0.08, "#b7ae9f");
  for (const w of sides(O)) {
    if (w.L < 2.2) continue;
    const n = Math.max(1, Math.floor(w.L / 3.4));
    for (let i = 0; i < n; i++) for (let s = 0; s < 3; s++) {
      const x = (w.L * (i + 0.5)) / n, q = w.F.p(x, 0, 0);
      if (s === 0 && nearDoor(ds, q[0], q[2], 2.2)) continue;
      lights(k, w.F, x, hi + s * fh + 0.9, 2, 0.75, 1.65, { trim: "#e9e3d4", frame: "#efece4" });
    }
  }
  const un = sideAt(O, 44, -802.5);
  for (let i = 0; i < 5; i++) un.F.box(k.g.seam.setCol("#b9bec2"), un.L * 0.75 + (i % 3) * 1.8 - 2, top, 6 + (i % 2) * 2, 1.2, 1.1, 1.1);
  // the little slate-roofed breakfast pavilion
  manor(k, [p[2], p[3], p[4], p[5], p[6], p[7]], ds, { eave: 4, rise: 0.5, mat: "brick", col: BRICK, roof: SLATE, trim: "#e9e3d4", hip: true, win: { w: 1.5, h: 2, every: 2.6 } });
  const s = sideAt(M, 18.4, -762.4);
  nameAt(k, s.F, "GLIDDEN HOUSE", s.L / 2, m.hi + 3.15, -0.62, 3.4, 0.45, "#5a4a3a", "#e9e3d4", true, 0.75);
}

export function linsalata(k: Kit, b: Building) {
  const p = b.poly, ds = doorsOf(k.world, b);
  // the Alumni House
  const H: XZ[] = p.slice(16, 35);
  manor(k, H, ds, { eave: 6.4, rise: 1.05, mat: "brick", col: "#c79a8e", roof: "#a9b0b8", trim: "#eeeae0", dormers: 4.2, chimneys: 3, porch: true });
  // the Linsalata hall: long brick wall and flat white roof on the parking side, big slate hips behind
  const O = positive([p[34], p[35], p[36], ...p.slice(0, 17)]), { lo, hi } = groundRange(k.world, O), top = Math.max(lo + 5.4, hi + 4.4);
  mass(k, O, lo - 1.5, top, "limestone", "#d8cab0"); // compare sheet 09 (Bellflower, May 2026): the hall is cream stone, not brick
  massCol(k, O, lo - 1.5, top);
  course(k, O, lo - 1.5, hi + 0.35, 0.07, "#b7ae9f");
  course(k, O, top - 0.6, top + 0.35, 0.18, "#efece4", "plain");
  cap(k.g.roofFlat.setCol("#eceae4"), O, undefined, top + 0.1);
  const S = sideAt(O, 127.9, -873.2);
  mansard(k, S.F, 2.5, S.L - 0.6, 9.5, 21.5, top + 0.3, top + 4.4, 4.6, "#a9b0b8", "#eceae4", 0.7);
  S.F.box(k.g.plain.setCol("#e6e4de"), S.L / 2, top - 0.2, 15.5, S.L - 3.1, 0.55, 12);
  for (const [x, w, h] of [[6, 4.5, 1.1], [13, 6, 1.4], [19, 3, 0.9]]) S.F.box(k.g.seam.setCol("#c3c8cb"), x, top, 5, w, h, 2);
  for (const w of sides(O)) {
    if (w.L < 4) continue;
    const n = Math.max(1, Math.round(w.L / 4));
    for (let i = 0; i < n; i++) {
      const x = (w.L * (i + 0.5)) / n, q = w.F.p(x, 0, 0), y = k.world.heightAt(q[0] - w.F.s, q[2] - w.F.c);
      if (nearDoor(ds, q[0], q[2], 2.4)) continue;
      if (w === S && i % 2) continue;
      lights(k, w.F, x, y + 0.9, 2, 1.05, Math.max(1.6, top - y - 2.2), { trim: "#efe9da", frame: "#efece4", transom: true });
    }
  }
  nameAt(k, S.F, "LINSALATA ALUMNI CENTER", S.L / 2, top - 1.15, -0.1, 9, 0.6, "#efece4", "#a3574a", true, 0.7);
}

/** Wolstein Hall: dark brick house under a steep grey roof with sharp dormers and a white flat well on top. */
export function wolstein(k: Kit, b: Building) {
  const O = positive(b.poly), ds = doorsOf(k.world, b), { lo, hi } = groundRange(k.world, O), yE = Math.max(lo + 6.2, hi + 5.4), T = "#ded8cb";
  mass(k, O, lo - 1.5, yE, "buff", "#c9ab80");
  massCol(k, O, lo - 1.5, yE);
  course(k, O, lo - 1.5, hi + 0.5, 0.08, "#a59d90");
  course(k, O, yE - 0.35, yE, 0.2, T, "plain");
  cap(k.g.roofFlat.setCol("#77736e"), O, undefined, yE - 0.02);
  const F = new Frame(181.2, 0, -736.8, Math.atan2(0.71, 0.7)), X = 11.4, Z = 8.8;
  mansard(k, F, -X, X, -Z, Z, yE, yE + 5.6, 5.2, "#aaa399", "#efeeea", 0.6);
  for (const [w2, h, x] of [[3, 1.2, -3], [4, 1.5, 2.5]]) F.box(k.g.seam.setCol("#c9cdd0"), x, yE + 5.6, 0, w2, h, 2.4);
  // sharp three-cornered dormers, three to a long side and one at each end
  const spike = (x: number, z: number, yaw: number) => {
    const D = new Frame(...F.p(x, 0, z), F.yaw + yaw), g = k.g.slate, y0 = yE + 1.9, w = 1.5, h = 2.4, zf = 1.2;
    k.g.plain.setCol("#d9d3c6").triOut(D.p(-w, y0, zf), D.p(w, y0, zf), D.p(0, y0 + h, zf), -D.s, 0, -D.c);
    win(k, D, 0, y0 + 0.25, 0.9, 0.9, { z: zf - 0.02, frame: "#4a3a2e" });
    for (const s of [-1, 1]) g.setCol("#aaa399").triOut(D.p(s * (w + 0.1), y0 - 0.05, zf - 0.15), D.p(0, y0 + h + 0.05, zf - 0.15), D.p(0, y0 + h + 0.05, 4.4), D.c * s, 0.7, -D.s * s, [0, 0, 2.6, 2, 3, 4]);
  };
  for (const s of [-1, 1]) {
    for (const x of [-5.4, 0, 5.4]) spike(x, -Z * s, s > 0 ? 0 : Math.PI);
    spike(X * s, 0, s > 0 ? -Math.PI / 2 : Math.PI / 2);
  }
  for (const [x, z] of [[-6, 4.6], [7, -4.2], [6.5, 4.6]]) {
    const q = F.p(x, 0, z);
    chimney(k, q[0], q[2], yE, yE + 8.4, 1.5, 1, F.yaw, "buff", "#c9ab80");
  }
  const st = 2, fh = (yE - hi) / st;
  for (const w of sides(O)) {
    if (w.L < 2.6) continue;
    const n = Math.max(1, Math.floor(w.L / 3));
    for (let i = 0; i < n; i++) for (let s = 0; s < st; s++) {
      const x = (w.L * (i + 0.5)) / n, q = w.F.p(x, 0, 0);
      if (s === 0 && nearDoor(ds, q[0], q[2], 2)) continue;
      lights(k, w.F, x, hi + s * fh + 0.8, 2, 0.72, 1.6, { trim: "#9a8466", frame: "#4a3a2e" });
    }
  }
  const d = ds.find((q) => q.main);
  if (d) {
    const D = new Frame(d.x, 0, d.z, Math.atan2(-d.nx, -d.nz)), g = k.world.heightAt(d.x + d.nx * 1.5, d.z + d.nz * 1.5);
    slab(k.g.ashlar.setCol(T), D, -2.2, 2.2, g + 2.85, g + 3.3, 1.5);
    for (const x of [-1.95, 1.95]) post(k, D, x, -1.25, g - 0.5, g + 2.9, 0.3, T);
    nameAt(k, D, "WOLSTEIN HALL", 0, g + 3.08, -1.56, 3, 0.36, "#4a443c", T, true, 0.8);
  }
}

/** Undergraduate Admission Welcome Center (the Mandel Community Studies Center): brick, a wide white flat eave all round, blue-grey sloped penthouse. */
export function mandelCenter(k: Kit, b: Building) {
  const O = positive(b.poly), ds = doorsOf(k.world, b), { lo, hi } = groundRange(k.world, O), top = Math.max(lo + 8.6, hi + 7.4), fh = (top - 0.6 - hi) / 2;
  mass(k, O, lo - 1.5, top, "buff", "#d6bb92");
  massCol(k, O, lo - 1.5, top);
  course(k, O, lo - 1.5, hi + 0.4, 0.07, "#c9c0ae");
  course(k, O, hi + fh - 0.2, hi + fh + 0.15, 0.07, "#e6e0d2");
  course(k, O, top - 0.7, top + 0.25, 1.1, "#e9ebec", "plain");
  course(k, O, top - 1.5, top - 0.7, 0.12, "#e6e0d2");
  cap(k.g.roofFlat.setCol("#dfe3e5"), O, undefined, top + 0.24);
  for (const w of sides(O)) {
    if (w.L < 4) continue;
    const n = Math.max(1, Math.floor(w.L / 3.6));
    for (let i = 0; i < n; i++) for (let s = 0; s < 2; s++) {
      const x = (w.L * (i + 0.5)) / n, q = w.F.p(x, 0, 0);
      if (s === 0 && nearDoor(ds, q[0], q[2], 2.2)) continue;
      // Street View (Hessler Ct, Nov 2020): big dark-framed windows below, a near-continuous band of tall glass under the eave
      if (s === 0) win(k, w.F, x, hi + 0.6, 2.4, 2.4, { frame: "#4a4f54", cols: 2, trim: "#d8cdb6", tw: 0.12 });
      else win(k, w.F, x, hi + fh + 0.3, 3.3, fh - 0.9, { frame: "#4a4f54", cols: 3, trim: "#d8cdb6", tw: 0.08 });
    }
  }
  const F = new Frame(211.5, 0, -776, -Math.PI / 4);
  mansard(k, F, -11, 11, -4.6, 4.6, top + 0.5, top + 3.6, 1.6, "#b9c9d4", "#dfe3e5", 0.2, "seam");
  F.box(k.g.plain.setCol("#dfe3e5"), 0, top, 0, 22.2, 0.6, 9.4);
}

// ---- Bellflower Road and Ford Drive houses --------------------------------------------------------
const house = (o: HouseOpt) => (k: Kit, b: Building) => void manor(k, b.poly, doorsOf(k.world, b), o);
export const HOUSES: Record<string, (k: Kit, b: Building) => void> = {
  // Bellflower House (Bellflower Hall): brick below, slate-grey above, two sharp dormers
  w109394543: house({ eave: 7.2, rise: 0.95, mat: "brick", col: "#c79a8e", roof: "#948d84", trim: "#ddd6c8", dormers: 4.6, chimneys: 2, gables: [[246.5, -879, 5, 0.4]] }),
  // Alpha Chi Omega: pale stucco and dark timber, steep slates
  w109394547: house({ eave: 6.6, rise: 1.05, mat: "brick", col: "#c79a8e", upper: ["plain", "#ddd4c0"], roof: "#8c857c", trim: "#d8d0be", timber: true, dormers: 6, chimneys: 2, porch: true, gables: [[231, -858.5, 4.6, 0.4]] }),
  // Steiner House (compare sheet 10, May 2026): cream stucco Craftsman, wide bracketed eaves, broad front gable, stone base
  w109394545: house({ eave: 6, rise: 0.75, mat: "plain", col: "#d6cab2", roof: "#8e8d87", trim: "#ece6d8", chimneys: 2, porch: true, gables: [[234, -807, 4.6, 0.4]] }),
  w109394546: house({ eave: 6.2, rise: 0.9, mat: "shingle", col: "#c9c4b8", roof: "#a09a90", trim: "#e9e6de", dormers: 5, chimneys: 1, porch: true, gables: [[249.5, -823.8, 4.6, 0.4]] }),
  w109394544: house({ eave: 7.4, rise: 0.6, mat: "brick", col: "#d8a698", roof: "#b0a9a0", trim: "#e6e0d2", chimneys: 2, porch: true }),
  w152411126: house({ eave: 6, rise: 0.85, mat: "brick", col: "#c79a8e", upper: ["shingle", "#9d958a"], roof: "#85706c", trim: "#ddd6c8", dormers: 5, chimneys: 2, porch: true }),
  // the Coffee House: white stucco Tudor with steep gables
  w109733147: house({ eave: 5.4, rise: 1.1, mat: "plain", col: "#e4dfd2", roof: "#a3a19d", trim: "#5a4a3e", timber: true, dormers: 5, chimneys: 2 }),
  w109766612: house({ eave: 4.2, rise: 0.8, mat: "brick", col: "#c79a8e", roof: "#8790a0", trim: "#e6e0d2", dormers: 5, chimneys: 2, hip: true }),
};
