// The Mandel School on Bellflower Road and the three pieces of the Cleveland Institute of Art on Euclid Avenue.
// From Google Earth 3D (2023); what is guessed is in memory/cwru-buildings-north.md.
import type { Building, XZ } from "./contracts";
import { Frame, type V3 } from "./buildings-geo";
import { groundRange, type Kit } from "./buildings-kit";
import { positive } from "./buildings-shape";
import { doorsOf } from "./doors";
import { course, face, flat, lights, mass, massCol, nameAt, slab, win, type Wall } from "./north2-kit";
import { along, glass, sideAt, sides } from "./north2-nrv";

/** Rows of solar panels lying on a roof. */
export function solar(k: Kit, F: Frame, x0: number, x1: number, z0: number, z1: number, y: number) {
  const nx = Math.max(1, Math.round((x1 - x0) / 3.4)), nz = Math.max(1, Math.round((z1 - z0) / 1.9)), w = (x1 - x0) / nx, d = (z1 - z0) / nz;
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const x = x0 + w * (i + 0.5), z = z0 + d * (j + 0.5);
    F.box(k.g.plain.setCol("#c9ced4"), x, y + 0.1, z, w - 0.12, 0.1, d - 0.4);
    for (const s of [-1, 0, 1]) F.box(k.g.seam.setCol("#22304f"), x + (s * w) / 3, y + 0.16, z, w / 3 - 0.14, 0.08, d - 0.5);
  }
}
/** Big factory window: one sheet of glass with a grid of thin bars, between y0 and y1. */
export function sash(k: Kit, F: Frame, x0: number, x1: number, y0: number, y1: number, nx: number, ny: number, o: { col?: string; bar?: string; z?: number } = {}) {
  const z = o.z ?? -0.04, f = k.g.plain.setCol(o.bar ?? "#dfe3df");
  face(k.g.dark.setCol(o.col ?? "#3f5a5c"), F, x0, x1, y0, y1, z);
  for (let i = 0; i <= nx; i++) slab(f, F, x0 + ((x1 - x0) * i) / nx - 0.03, x0 + ((x1 - x0) * i) / nx + 0.03, y0, y1, 0.05, z);
  for (let j = 0; j <= ny; j++) slab(f, F, x0, x1, y0 + ((y1 - y0) * j) / ny - 0.03, y0 + ((y1 - y0) * j) / ny + 0.03, 0.05, z);
}
/** Is a real door within d of this point of a wall? */
const doorNear = (ds: { x: number; z: number }[], w: Wall, x: number, d: number) => {
  const p = w.F.p(x, 0, 0);
  return ds.some((q) => Math.hypot(q.x - p[0], q.z - p[2]) < d);
};

export function mandelSchool(k: Kit, b: Building) {
  const O = positive(b.poly), { lo, hi } = groundRange(k.world, O), top = Math.max(lo + b.height, hi + 11), BR = "#b98378", WH = "#e9e6de", ds = doorsOf(k.world, b);
  mass(k, O, lo - 1.5, top, "brick", BR);
  massCol(k, O, lo - 1.5, top);
  course(k, O, lo - 1.5, hi + 0.25, 0.06, "#8d8780", "plain");
  flat(k, O, top, 0.55, WH, "#d5d3ce", "plain");
  course(k, O, top - 0.5, top, 0.1, WH, "plain");
  const fh = 3.5, is = (w: Wall, x: number, z: number) => Math.hypot((w.a[0] + w.b[0]) / 2 - x, (w.a[1] + w.b[1]) / 2 - z) < 1.5;
  for (const w of sides(O)) {
    const mx = (w.a[0] + w.b[0]) / 2, mz = (w.a[1] + w.b[1]) / 2;
    const m = w.F.p(w.L / 2, 0, -0.5), gy = k.world.heightAt(m[0], m[2]), rows = Math.max(2, Math.floor((top - 1 - gy) / fh));
    const big = w.L > 20;
    if (big) {
      // the three long street walls: strips of paired windows between white piers, thin pale lines at each floor
      const n = Math.round(w.L / 5.2);
      for (let r = 1; r < rows; r++) slab(k.g.plain.setCol("#c9b9ae"), w.F, 0, w.L, top - 1 - r * fh - 0.1, top - 1 - r * fh + 0.08, 0.04);
      for (let i = 0; i < n; i++) {
        const x = (w.L * (i + 0.5)) / n;
        for (const s of [-1, 1]) slab(k.g.plain.setCol(WH), w.F, x + s * 1.5 - 0.11, x + s * 1.5 + 0.11, gy + 0.6, top - 0.4, 0.16);
        for (let r = 0; r < rows; r++) {
          const y = top - 1 - (r + 1) * fh + 0.75;
          if (y < gy + 0.5) break;
          for (const s of [-1, 1]) {
            win(k, w.F, x + s * 0.72, y, 1.05, 2.3, { frame: "#2e3438" });
            slab(k.g.plain.setCol("#b9b4aa"), w.F, x + s * 0.72 - 0.55, x + s * 0.72 + 0.55, y + 2.3, y + 2.42, 0.06);
          }
          slab(k.g.plain.setCol("#6e4a44"), w.F, x - 1.35, x + 1.35, y - 0.62, y - 0.05, 0.03);
        }
      }
    } else if (is(w, 78.2, -717.6)) {
      // the pale end wall with the school's name, facing the corner
      face(k.g.ashlar.setCol(WH), w.F, 0, w.L, gy - 0.5, top - 0.4, -0.05);
      for (let r = 1; r < 4; r++) slab(k.g.plain.setCol("#5c4a44"), w.F, 0.2, w.L * 0.7, top - 1 - r * 2.9, top - 0.85 - r * 2.9, 0.12, -0.05);
      nameAt(k, w.F, "MANDEL SCHOOL", w.L / 2, top - 1.7, -0.09, w.L - 0.8, 0.8, "#5a544c", WH, true, 0.8);
      nameAt(k, w.F, "OF APPLIED SOCIAL SCIENCES", w.L / 2, top - 2.5, -0.09, w.L - 0.8, 0.55, "#5a544c", WH, true, 0.7);
    } else if (w.L > 1 && mx > 63 && mx < 77 && mz > -724) {
      // the entrance notch: stacked bands of pale green glass that lean out floor by floor
      for (let r = 0; r < 4; r++) {
        const y0 = gy + 0.1 + r * 3.1, y1 = Math.min(top - 0.2, y0 + 2.7), z = -0.06 - (r ? 0.12 + (r % 2) * 0.22 : 0);
        if (y0 > top - 1.5) break;
        if (r === 0 && doorNear(ds, w, w.L / 2, 4)) {
          // the doors stand here: glass only beside and above them
          const q = ds.find((d) => doorNear([d], w, w.L / 2, 4))!, dx = along(w, q.x, q.z);
          for (const [a, c] of [[0.1, dx - q.w / 2 - 0.35], [dx + q.w / 2 + 0.35, w.L - 0.1]]) if (c - a > 0.5) glass(k, w, a, c, y0, y1, { col: "#4d6b66", frame: "#cfd8d3", step: 1.1 });
          continue;
        }
        face(k.g.dark.setCol("#4d6b66"), w.F, 0.1, w.L - 0.1, y0, y1, z);
        for (let q = 0; q <= 4; q++) slab(k.g.plain.setCol("#cfd8d3"), w.F, 0.1 + ((w.L - 0.2) * q) / 4 - 0.04, 0.1 + ((w.L - 0.2) * q) / 4 + 0.04, y0, y1, 0.07, z);
        if (r) slab(k.g.plain.setCol("#e4e9e5"), w.F, 0, w.L, y0 - 0.32, y0, 0.2 - z);
      }
    } else if (w.L > 3) {
      // the court: plain brick with square windows
      const n = Math.max(1, Math.floor(w.L / 4));
      for (let i = 0; i < n; i++) for (let r = 0; r < rows; r++) {
        const x = (w.L * (i + 0.5)) / n, y = top - 1 - (r + 1) * fh + 1;
        if (y < gy + 0.7 || (r === rows - 1 && doorNear(ds, w, x, 2.4))) break;
        win(k, w.F, x, y, 1.35, 1.35, { frame: "#2e3438", trim: "#cbc4b8", tw: 0.12, jambs: true });
      }
    }
  }
  // white end piers at the corners of the two street walls beside the notch
  for (const [x, z] of [[64.4, -716.3], [80.6, -715.2]] as XZ[]) new Frame(x, 0, z, 0.79).box(k.g.plain.setCol(WH), 0, lo - 1, 0, 0.9, top - lo + 1.7, 0.9);
  // dark tilted box over the entrance
  const T = new Frame(70.6, 0, -725.2, 0.79), Q = (x: number, y: number, z: number): V3 => T.p(x, y, z), dk = k.g.plain.setCol("#33373c");
  const hA = top + 1.3, hB = top + 4, w = 5.2, d = 4.6;
  dk.quadOut(Q(-w, hB, -d), Q(w, hB, -d), Q(w, top - 0.2, -d), Q(-w, top - 0.2, -d), -T.s, 0, -T.c);
  dk.quadOut(Q(-w, hA, d), Q(w, hA, d), Q(w, top - 0.2, d), Q(-w, top - 0.2, d), T.s, 0, T.c);
  for (const s of [-1, 1]) dk.quadOut(Q(s * w, top - 0.2, -d), Q(s * w, top - 0.2, d), Q(s * w, hA, d), Q(s * w, hB, -d), T.c * s, 0, -T.s * s);
  k.g.seam.setCol("#2c3036").quadOut(Q(-w - 0.3, hB + 0.12, -d - 0.5), Q(w + 0.3, hB + 0.12, -d - 0.5), Q(w + 0.3, hA, d + 0.3), Q(-w - 0.3, hA, d + 0.3), 0, 1, 0);
  // solar panels on the two wings
  const sw = sideAt(O, 53.6, -727.2), ne = sideAt(O, 87.5, -752.1), se = sideAt(O, 91.5, -726.2);
  solar(k, sw.F, 4, sw.L - 5, 1.6, 7, top);
  solar(k, ne.F, 4, ne.L - 4, 1.6, 8.5, top);
  solar(k, se.F, 8, se.L - 6, 1.4, 5, top);
}

const CREAM = "#eeece4";
/** The Institute's main block, the old Ford factory: red brick and white tile arches on Euclid, white concrete frame
 *  with big greenish window grids behind, brown gravel roof, a long ribbed roof along the parking side. */
export function ciaMain(k: Kit, b: Building) {
  const p = b.poly, A = p[2], D = p[24];
  const T = positive([p[0], p[1], p[2], p[3], p[4], p[5], p[6], p[7], p[8], p[9], p[10], p[11], p[19], p[20], p[23], p[24]]);
  const { lo, hi } = groundRange(k.world, T), top = Math.max(lo + 17.4, hi + 15), g0 = hi;
  mass(k, T, lo - 1.5, top, "plain", CREAM);
  massCol(k, T, lo - 1.5, top);
  flat(k, T, top, 0.5, "#f1efe9", "#8c7b6c", "plain");
  const fh = (top - 0.8 - g0) / 4;
  // parking side: ten bays of window grids between white piers
  const ne = sideAt(T, 493.6, -728.8), n = 11;
  for (let i = 0; i < n; i++) {
    const x0 = (ne.L * i) / n, x1 = (ne.L * (i + 1)) / n;
    slab(k.g.plain.setCol("#f4f2ec"), ne.F, x0 - 0.35, x0 + 0.35, lo - 1, top - 0.2, 0.5);
    for (let r = 0; r < 3; r++) sash(k, ne.F, x0 + 0.6, x1 - 0.6, g0 + r * fh + (r ? 1 : 1.2), g0 + (r + 1) * fh - 0.5, 6, 4, { col: "#48625f" });
    for (let q = 0; q < 3; q++) win(k, ne.F, x0 + 1.9 + q * 1.8, top - 2.2, 1.2, 0.6, { frame: "#6d7672" });
    sash(k, ne.F, x0 + 0.6, x1 - 0.6, g0 + 3 * fh + 0.35, top - 2.6, 6, 2, { col: "#48625f" });
  }
  // the ribbed white roof along that side
  const rf = k.g.seam.setCol("#e9eae8"), L = ne.L, N = (x: number, y: number, z: number): V3 => ne.F.p(x, y, z), nx = -ne.F.s, nz = -ne.F.c, rh = 3;
  rf.quadOut(N(-0.2, top - 0.1, -0.6), N(L + 0.2, top - 0.1, -0.6), N(L + 0.2, top + rh, 6), N(-0.2, top + rh, 6), nx * 0.4, 1, nz * 0.4, [0, 0, L, 0, L, 7.2, 0, 7.2]);
  rf.quadOut(N(-0.2, top + rh, 6), N(L + 0.2, top + rh, 6), N(L + 0.2, top + 1.6, 12), N(-0.2, top + 1.6, 12), -nx * 0.3, 1, -nz * 0.3, [0, 0, L, 0, L, 6, 0, 6]);
  k.g.plain.setCol(CREAM).quadOut(N(-0.2, top, 12), N(L + 0.2, top, 12), N(L + 0.2, top + 1.6, 12), N(-0.2, top + 1.6, 12), -nx, 0, -nz);
  for (const [x, s] of [[-0.2, -1], [L + 0.2, 1]]) for (const [u, v] of [[[-0.6, -0.1], [6, rh]], [[6, rh], [12, 1.6]]])
    k.g.plain.setCol(CREAM).quadOut(N(x, top - 0.2, u[0]), N(x, top - 0.2, v[0]), N(x, top + v[1], v[0]), N(x, top + u[1], u[0]), ne.F.c * s, 0, -ne.F.s * s);
  for (let i = 0; i < 13; i++) k.g.seam.setCol("#b9bfc0"), ne.F.box(k.g.seam, (L * (i + 0.5)) / 13, top, 12.3, 0.9, 1.2, 0.6);
  // Euclid Avenue front: brick piers, two floors of factory windows, white tile arches and frieze above
  const eu = sideAt(T, 443, -745.8), E = eu.F, BR = "#bd7a6c", y1 = g0 + fh, y3 = top - 3.4;
  const gA = Math.hypot(eu.a[0] - A[0], eu.a[1] - A[1]) < 2; // which end the pediment stands at
  const X = (x: number) => (gA ? x : eu.L - x), pav = 11.5, bays = 5, bw = (eu.L - pav - 0.4) / bays;
  const span = (x0: number, x1: number): [number, number] => [Math.min(X(x0), X(x1)), Math.max(X(x0), X(x1))];
  k.g.brick.groundFn = () => -999;
  slab(k.g.brick.setCol(BR), E, 0, eu.L, lo - 1, top + 0.1, 0.12);
  k.g.brick.groundFn = null;
  const cells: [number, number][] = [[0.8, pav / 2 - 0.3], [pav / 2 + 0.3, pav - 0.8]];
  for (let i = 0; i < bays; i++) cells.push([pav + bw * i + 0.5, pav + bw * (i + 1) - 0.5]);
  const ds = doorsOf(k.world, b);
  cells.forEach(([c0, c1], i) => {
    const [x0, x1] = span(c0, c1);
    for (let r = 0; r < 3; r++) {
      if (r === 0 && doorNear(ds, eu, (x0 + x1) / 2, 3)) continue;
      const ya = g0 + r * fh + (r ? 0.75 : 0.9), yb = r === 2 ? y3 + (i < 2 ? 0 : 0.2) : g0 + (r + 1) * fh - 0.45;
      sash(k, E, x0, x1, ya, yb, 7, r ? 4 : 3, { col: "#33464c", bar: "#59615f", z: -0.16 });
      slab(k.g.plain.setCol("#d9d3c4"), E, x0 - 0.1, x1 + 0.1, ya - 0.2, ya, 0.2, -0.12);
    }
    // the white segmental arch head over the bay
    if (i >= 2) for (let q = 0; q < 8; q++) {
      const u0 = q / 8, u1 = (q + 1) / 8, h = (u: number) => y3 - 0.9 + 1.5 * Math.sqrt(Math.max(0, 1 - (2 * u - 1) ** 2));
      k.g.plain.setCol(CREAM).quadOut(E.p(x0 + (x1 - x0) * u0, h(u0), -0.24), E.p(x0 + (x1 - x0) * u1, h(u1), -0.24), E.p(x0 + (x1 - x0) * u1, y3 + 0.8, -0.24), E.p(x0 + (x1 - x0) * u0, y3 + 0.8, -0.24), -E.s, 0, -E.c);
    }
  });
  const [m0, m1] = span(pav, eu.L), [q0, q1] = span(0, pav);
  slab(k.g.plain.setCol(CREAM), E, m0, m1, y3 + 0.5, top - 0.3, 0.14, -0.12);
  slab(k.g.plain.setCol("#f6f4ee"), E, m0, m1, top - 0.5, top + 0.5, 0.5, -0.12);
  for (const c of cells.slice(2)) for (const e of [c[0] - 0.5, c[1] + 0.5]) slab(k.g.plain.setCol("#f6f4ee"), E, X(e) - 0.35, X(e) + 0.35, top - 2.4, top + 0.9, 0.35, -0.12);
  // the end pavilion: white panel, stepped brick gable with a round white badge
  slab(k.g.plain.setCol(CREAM), E, q0 + 0.5, q1 - 0.5, top - 2.6, top - 1, 0.1, -0.12);
  slab(k.g.plain.setCol("#f6f4ee"), E, q0, q1, top - 0.7, top - 0.2, 0.4, -0.12);
  const cx = (q0 + q1) / 2;
  k.g.brick.groundFn = () => -999;
  E.box(k.g.brick.setCol(BR), cx, top - 0.2, 0.2, pav, 1.1, 0.7);
  E.box(k.g.brick.setCol(BR), cx, top + 0.9, 0.2, pav * 0.62, 0.9, 0.7);
  const G = (u: number, y: number, z: number): V3 => E.p(cx + u, y, z), hw = pav * 0.31;
  for (const [z, s] of [[-0.15, -1], [0.55, 1]]) k.g.brick.triOut(G(-hw, top + 1.8, z), G(hw, top + 1.8, z), G(0, top + 3.3, z), E.s * s, 0, E.c * s, [0, 0, 2 * hw, 0, hw, 1.5]);
  for (const s of [-1, 1]) {
    k.g.plain.setCol("#f6f4ee").quadOut(G(s * hw * 1.08, top + 1.72, -0.35), G(0, top + 3.28, -0.35), G(0, top + 3.28, 0.7), G(s * hw * 1.08, top + 1.72, 0.7), E.c * s, 1, -E.s * s);
    k.g.plain.quadOut(G(s * hw * 1.08, top + 1.72, -0.35), G(0, top + 3.28, -0.35), G(0, top + 3, -0.35), G(s * hw * 1.08, top + 1.44, -0.35), -E.s, 0, -E.c);
    E.box(k.g.plain, cx + s * pav * 0.41, top + 0.9, 0.2, pav * 0.18, 0.2, 0.9);
  }
  k.g.brick.groundFn = null;
  for (let q = 0; q < 14; q++) {
    const t0 = (q / 14) * Math.PI * 2, t1 = ((q + 1) / 14) * Math.PI * 2, P = (t: number) => E.p(cx + Math.cos(t) * 0.95, top + 1.35 + Math.sin(t) * 0.95, -0.2);
    k.g.plain.setCol("#f6f4ee").triOut(E.p(cx, top + 1.35, -0.2), P(t0), P(t1), -E.s, 0, -E.c);
  }
  nameAt(k, E, "CLEVELAND INSTITUTE OF ART", (m0 + m1) / 2, top - 1.5, -0.6, 13, 0.85, "#7a3b33", CREAM, true, 0.75);
  // back wall: three rows of four window grids
  for (const w of sides(T)) {
    const mx = (w.a[0] + w.b[0]) / 2, mz = (w.a[1] + w.b[1]) / 2;
    if (w.L < 5 || mx < 493 || mz < -705) continue;
    const c = Math.max(1, Math.round(w.L / 6));
    for (let i = 0; i < c; i++) for (let r = 1; r < 4; r++) {
      const x = (w.L * (i + 0.5)) / c;
      sash(k, w.F, x - Math.min(2, w.L / c / 2 - 0.4), x + Math.min(2, w.L / c / 2 - 0.4), g0 + r * fh + 0.9, g0 + (r + 1) * fh - 0.7, 5, 3, { col: "#4d6b66" });
    }
  }
  // low white loading rooms at the back
  for (const R of [[p[11], p[12], p[13], p[16], p[17], p[18], p[19]], [p[20], p[21], p[22], p[23]]] as XZ[][]) {
    const gr = groundRange(k.world, R), t = gr.hi + 4.6;
    mass(k, R, gr.lo - 1.5, t, "plain", CREAM);
    massCol(k, R, gr.lo - 1.5, t);
    flat(k, R, t, 0.3, "#e2dfd6", "#8c7b6c", "plain");
  }
  // machines, ducts and the brick penthouse on the roof
  const dir = sides([A, D, [490.8, -668.1], p[3]])[0].F;
  for (const [u, v, w2, h, d2, col] of [[66, 22, 6, 4.2, 5, "#9c4f45"], [58, 24, 6, 3.4, 4, "#b9c0c3"], [30, 20, 4, 2, 3, "#c9ced0"], [20, 26, 7, 1.8, 3, "#d9dbda"], [44, 21, 3, 2.2, 3, "#c9ced0"], [12, 20, 5, 1.6, 4, "#7c5a4d"]] as const)
    dir.box(k.g.plain.setCol(col), u, top, v, w2, h, d2);
  for (const u of [36, 40, 46, 50]) dir.box(k.g.seam.setCol("#cfd5d8"), u, top + 1.3, 27.5, 3.8, 0.9, 0.9);
}

/** The Institute's 2015 building: white panels with scattered dark slots, a dark glass ground floor, a tall dark window
 *  in the middle, the big screen at the Euclid end; white roof with solar panels and a long green-blue skylight. */
export function ciaNew(k: Kit, b: Building) {
  const O = positive(b.poly), { lo, hi } = groundRange(k.world, O), top = Math.max(lo + b.height, hi + 16.5), g0 = hi, W = "#eef0f0", ds = doorsOf(k.world, b);
  mass(k, O, lo - 1.5, top, "plain", W);
  massCol(k, O, lo - 1.5, top);
  flat(k, O, top, 0.6, "#f5f6f6", "#e9eaea", "plain");
  const sw = sideAt(O, 447.5, -684.6), nw = sideAt(O, 420.9, -722.3), se = sideAt(O, 486.5, -660), y1 = g0 + 4, fh = (top - y1) / 3;
  const nwEnd = along(sw, 414.7, -715.9) < sw.L / 2; // the Euclid end of the long wall
  const X = (x: number) => (nwEnd ? x : sw.L - x);
  let s = 7;
  const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280;
  for (const w of [sw, nw, se]) {
    face(k.g.plain.setCol(W), w.F, 0, w.L, y1 - 0.2, top - 0.35, -0.05);
    // ground floor of dark glass, between the doors
    const n = Math.max(2, Math.round(w.L / 4.5));
    for (let i = 0; i < n; i++) {
      const x0 = (w.L * i) / n + 0.15, x1 = (w.L * (i + 1)) / n - 0.15;
      if (doorNear(ds, w, (x0 + x1) / 2, 3.4) || (i % 5 === 3 && w === sw)) continue;
      glass(k, w, x0, x1, g0 + 0.1, y1 - 0.45, { col: "#2c3946", frame: "#4a5158", step: 1.5 });
    }
    slab(k.g.plain.setCol("#2e3338"), w.F, 0, w.L, y1 - 0.42, y1 - 0.2, 0.12);
    // three storeys of panels: dark joints and scattered slots, some glass, some grey metal
    for (let r = 0; r < 3; r++) {
      const ya = y1 + r * fh;
      if (r) face(k.g.plain.setCol("#50565d"), w.F, 0, w.L, ya - 0.06, ya + 0.06, -0.07);
      let x = 1 + rnd() * 3;
      while (x < w.L - 3) {
        const sl = 3.5 + rnd() * 5, hi2 = rnd(), y = ya + 0.8 + (hi2 > 0.5 ? fh * 0.45 : 0.2), e = Math.min(w.L - 0.8, x + sl);
        if (e - x > 1.5) {
          if (rnd() > 0.4) {
            face(k.g.window.setCol("#8d99a5"), w.F, x, e, y, y + 0.95, -0.08);
            for (let m = x; m <= e + 0.01; m += (e - x) / Math.max(1, Math.round((e - x) / 1.1))) slab(k.g.plain.setCol("#3a4047"), w.F, m - 0.05, m + 0.05, y - 0.05, y + 1, 0.05, -0.08);
          } else face(k.g.plain.setCol("#a4a9b0"), w.F, x, e, y, y + 0.85, -0.07);
        }
        x = e + 0.6 + rnd() * 4.5;
        if (rnd() > 0.72 && x < w.L - 3) face(k.g.plain.setCol("#454b52"), w.F, x - 0.25, x - 0.1, ya, ya + fh, -0.075);
      }
    }
  }
  // compare sheet 04 (Street View, May 2026): at the theatre end of the long wall a blue glass box hangs out over the
  // orange entry, deep blue glazed tile covers the top floor over it and runs on along floors 2 and 3
  const D = (d: number) => X(sw.L - d), fb = y1 + 2 * fh, OUT = 1.6;
  const tile = (d0: number, d1: number, ya: number, yb: number) => {
    const a = Math.min(D(d0), D(d1)), e = Math.max(D(d0), D(d1)), g = k.g.plain.setCol("#3a4790");
    face(k.g.plain.setCol("#262f6c"), sw.F, a, e, ya, yb, -0.14);
    for (let x = a + 0.9; x < e - 0.3; x += 0.9) face(g, sw.F, x - 0.025, x + 0.025, ya, yb, -0.15);
    for (let y = ya + 0.9; y < yb - 0.3; y += 0.9) face(g, sw.F, a, e, y - 0.025, y + 0.025, -0.15);
  };
  tile(9, 34, y1, fb);
  tile(0.4, 9, fb, top - 0.35);
  {
    const a = Math.min(D(0.4), D(9)), e = Math.max(D(0.4), D(9)), c = (a + e) / 2, fr = k.g.plain.setCol("#262b31");
    sw.F.box(k.g.plain.setCol("#2c4258"), c, y1, -OUT / 2, e - a, fb - y1, OUT);
    sw.F.box(k.g.plain.setCol("#e9eaea"), c, y1 - 0.3, -OUT / 2, e - a + 0.2, 0.3, OUT + 0.1);
    for (let i = 0; i <= 4; i++) slab(fr, sw.F, a + ((e - a) * i) / 4 - 0.06, a + ((e - a) * i) / 4 + 0.06, y1, fb, 0.04, -OUT);
    slab(fr, sw.F, a, e, y1 + fh - 0.06, y1 + fh + 0.06, 0.04, -OUT);
    // the orange frame round the entry under it, where there is a door
    const dr = ds.find((q) => { const u = along(sw, q.x, q.z); return u > a - 3 && u < e + 3 && Math.abs((q.x - sw.a[0]) * sw.F.s + (q.z - sw.a[1]) * sw.F.c) < 3; });
    if (dr) {
      const u = along(sw, dr.x, dr.z), og = k.g.plain.setCol("#e0562c");
      for (const s of [-1, 1]) slab(og, sw.F, u + s * 2.2 - 0.2, u + s * 2.2 + 0.2, g0 - 0.3, y1 - 0.45, 0.45, -0.06);
      slab(og, sw.F, u - 2.4, u + 2.4, y1 - 1.1, y1 - 0.45, 0.45, -0.06);
    }
  }
  // the tall dark window half way along, and the screen near Euclid
  const a0 = Math.min(X(46), X(56)), a1 = a0 + 10;
  face(k.g.plain.setCol("#3b4148"), sw.F, a0, a1, y1 + fh * 0.4, top - 0.35, -0.1);
  for (let r = 0; r < 4; r++) sash(k, sw.F, a0 + 0.3, a1 - 0.3, y1 + fh * 0.4 + 0.3 + r * 2.7, Math.min(top - 0.5, y1 + fh * 0.4 + 2.75 + r * 2.7), 6, 1, { col: "#2c3440", bar: "#59616a", z: -0.12 });
  const c0 = Math.min(X(4), X(20)), c1 = c0 + 16;
  slab(k.g.plain.setCol("#2b3036"), sw.F, c0 - 0.3, c1 + 0.3, y1 + 1.2, y1 + 10.2, 0.5);
  face(k.g.plain.setCol("#8f97ad"), sw.F, c0, c1, y1 + 1.5, y1 + 9.9, -0.52);
  nameAt(k, sw.F, "CLEVELAND INSTITUTE OF ART", (c0 + c1) / 2, y1 + 0.45, -0.1, 11, 0.8, "#2f3439", W, false, 0.75);
  nameAt(k, nw.F, "CIA", nw.L / 2, top - 2.4, -0.12, 4.2, 2, "#2f3439", W, false, 0.8);
  // roof
  solar(k, sw.F, Math.min(X(10), X(82)), Math.max(X(10), X(82)), 2.5, 9, top);
  const R = (x: number, y: number, z: number): V3 => sw.F.p(x, y, z), xa = 12, xb = sw.L - 12, ox = sw.F.s, oz = sw.F.c;
  k.g.seam.setCol("#5f9aa0").quadOut(R(xa, top + 0.5, 11.2), R(xb, top + 0.5, 11.2), R(xb, top + 2.8, 14.4), R(xa, top + 2.8, 14.4), -ox, 1, -oz, [0, 0, xb - xa, 0, xb - xa, 4, 0, 4]);
  k.g.plain.setCol("#e9eaea").quadOut(R(xa, top, 14.4), R(xb, top, 14.4), R(xb, top + 2.8, 14.4), R(xa, top + 2.8, 14.4), ox, 0, oz);
  for (const [x, d] of [[xa, -1], [xb, 1]]) k.g.plain.setCol("#e9eaea").quadOut(R(x, top, 11.2), R(x, top, 14.4), R(x, top + 2.8, 14.4), R(x, top + 0.5, 11.2), sw.F.c * d, 0, -sw.F.s * d);
}

/** The film theatre (Cinematheque) at the East 116th end: a beige block (compare sheet 04, May 2026) with a tall glass
 *  corner where it meets the long building. */
export function ciaTheatre(k: Kit, b: Building) {
  const O = positive(b.poly), { lo, hi } = groundRange(k.world, O), top = Math.max(lo + b.height, hi + 6), ds = doorsOf(k.world, b);
  mass(k, O, lo - 1.5, top, "concrete", "#dccfb6");
  massCol(k, O, lo - 1.5, top);
  flat(k, O, top, 0.45, "#f4f4f1", "#e4e4e0", "plain");
  course(k, O, lo - 1.5, hi + 0.5, 0.05, "#6b7076", "plain");
  for (const w of sides(O)) {
    if (w.L < 7) continue;
    const n = Math.floor(w.L / 7);
    for (let i = 0; i < n; i++) {
      const x = (w.L * (i + 0.5)) / n, q = w.F.p(x, 0, -0.5), y = k.world.heightAt(q[0], q[2]);
      if (doorNear(ds, w, x, 3)) continue;
      if (i % 2) lights(k, w.F, x, Math.max(y + 1, top - 3.4), 3, 1.2, 1.2, { frame: "#3a4047", trim: "#4a5158" });
      face(k.g.plain.setCol("#9aa0a8"), w.F, x - 2.2, x + 2.2, top - 1.6, top - 1.25, -0.04);
    }
  }
  const sw = sideAt(O, 491.7, -642.9), u = along(sw, 482, -652.2), a = u < sw.L / 2 ? 0.2 : sw.L - 6.6;
  const gq = sw.F.p(a + 3.2, 0, -0.5), gy = k.world.heightAt(gq[0], gq[2]);
  glass(k, sw, a, a + 6.4, gy + 0.1, top - 0.3, { col: "#3a4b57", frame: "#c9ccc8", step: 1.6, z: -0.3 });
  for (const y of [gy + 3.4, gy + 6.6]) slab(k.g.plain.setCol("#c9ccc8"), sw.F, a, a + 6.4, y - 0.05, y + 0.05, 0.09, -0.3);
  slab(k.g.plain.setCol("#e9eaea"), sw.F, a - 0.1, a + 6.5, top - 0.3, top + 0.2, 0.4, -0.25);
}
