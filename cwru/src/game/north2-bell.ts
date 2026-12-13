// Bellflower Road: George Gund Hall, the law school (1971: two brick halls under pale green copper hip roofs with a
// flat well in the middle, joined by a glass link) and the Dively Building (slate cross gables, half-moon windows).
import type { Building, XZ } from "./contracts";
import { groundRange, type Kit } from "./buildings-kit";
import { positive } from "./buildings-shape";
import { Frame } from "./buildings-geo";
import { windowQ } from "./landmarks-kit";
import { chimney, course, flat, glassDoors, lights, mass, massCol, nameAt, roofAB, slab, wallAt, win } from "./north2-kit";
import { realDoor } from "./north2-mather";

const BRICK = "#d79a88", TEAL = "#a5dfd6", TEAL_D = "#6fa9a1";
const mid = (a: XZ, b: XZ, t = 0.5): XZ => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const center = (r: XZ[]): XZ => [r.reduce((a, p) => a + p[0], 0) / r.length, r.reduce((a, p) => a + p[1], 0) / r.length];
const edges = (ring: XZ[], fn: (F: Frame, L: number, a: XZ, b: XZ) => void) => {
  const r = positive(ring);
  for (let i = 0; i < r.length; i++) {
    const a = r[i], b = r[(i + 1) % r.length], dx = b[0] - a[0], dz = b[1] - a[1];
    fn(new Frame(a[0], 0, a[1], Math.atan2(-dz, dx)), Math.hypot(dx, dz), a, b);
  }
};

/** Standing-seam roof from an eave ring up to an inner ring (inner[i] belongs to outer[i]; equal points make hips). */
function loft(k: Kit, outer: XZ[], inner: XZ[], y0: number, y1: number) {
  const c = center(outer), n = outer.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, a = outer[i], b = outer[j], q = inner[j], p = inner[i];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L;
    const at = (v: XZ) => (v[0] - a[0]) * ux + (v[1] - a[1]) * uz;
    const run = Math.abs((p[0] - a[0]) * uz - (p[1] - a[1]) * ux), sl = Math.hypot(run, y1 - y0);
    const g = k.g.seam.setCol(TEAL), m = mid(a, b), ox = m[0] - c[0], oz = m[1] - c[1];
    if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.05) g.triOut([a[0], y0, a[1]], [b[0], y0, b[1]], [p[0], y1, p[1]], ox, 20, oz, [0, 0, L, 0, at(p), sl]);
    else g.quadOut([a[0], y0, a[1]], [b[0], y0, b[1]], [q[0], y1, q[1]], [p[0], y1, p[1]], ox, 20, oz, [0, 0, L, 0, at(q), sl, at(p), sl]);
    // fascia and soffit
    const f = k.g.plain.setCol(TEAL_D), w: XZ = [a[0] + (c[0] - a[0]) * 0.06, a[1] + (c[1] - a[1]) * 0.06], v: XZ = [b[0] + (c[0] - b[0]) * 0.06, b[1] + (c[1] - b[1]) * 0.06];
    f.quadOut([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y0 - 0.4, b[1]], [a[0], y0 - 0.4, a[1]], ox, 0, oz);
    k.g.plain.setCol("#8c857b").quadOut([a[0], y0 - 0.4, a[1]], [b[0], y0 - 0.4, b[1]], [v[0], y0 - 0.4, v[1]], [w[0], y0 - 0.4, w[1]], 0, -1, 0);
  }
}
const grow = (r: XZ[], d: number): XZ[] => {
  const c = center(r);
  return r.map((p) => {
    const l = Math.hypot(p[0] - c[0], p[1] - c[1]);
    return [c[0] + ((p[0] - c[0]) * (l + d)) / l, c[1] + ((p[1] - c[1]) * (l + d)) / l] as XZ;
  });
};

/** Tall brick piers with two floors of dark windows between them over a recessed ground floor. */
function piers(k: Kit, ring: XZ[], g0: number, top: number, floors: [number, number][]) {
  edges(ring, (F, L) => {
    if (L < 6) return;
    const n = Math.max(1, Math.round(L / 4.3));
    for (let m = 0; m <= n; m++) F.box(k.g.modbrick.setCol(BRICK), Math.min(L - 0.4, Math.max(0.4, (L * m) / n)), g0 - 1, -0.3, 0.8, top - g0 + 1, 0.6);
    for (let m = 0; m < n; m++) {
      const x0 = (L * m) / n + 0.55, x1 = (L * (m + 1)) / n - 0.55;
      for (const [y0, y1] of floors) {
        slab(k.g.plain.setCol("#3a3633"), F, x0 - 0.06, x1 + 0.06, g0 + y0 - 0.06, g0 + y1 + 0.06, 0.03);
        windowQ(k, F, x0, x1, g0 + y0, g0 + y1, -0.06);
      }
    }
  });
}

export function gund(k: Kit, b: Building) {
  const O = b.poly, g0 = groundRange(k.world, O).lo;
  const E = [...O.slice(17, 22), ...O.slice(0, 4)], W = O.slice(5, 17), LINK = [O[4], O[5], O[16], O[17]];
  const eE = g0 + 11.4, eW = g0 + 9, fl = g0 + 8.2;
  mass(k, E, g0 - 2, eE, "modbrick", BRICK);
  mass(k, W, g0 - 2, fl + 0.9, "modbrick", BRICK);
  massCol(k, E, g0 - 2, eE);
  massCol(k, W, g0 - 2, eW);
  flat(k, W, fl, 0.9, "#8a4438", "#b0a79c", "plain");
  piers(k, E, g0, eE, [[0.7, 3.1], [4.3, 6.7], [7.9, 10.6]]);
  piers(k, W, g0, fl, [[0.7, 3], [4.4, 7]]);
  for (const r of [E, W]) course(k, r, g0 + 3.5, g0 + 3.9, 0.1, "#8a4438", "plain");
  // the big hall: chamfered hip round a flat well of skylights and machines
  const er: XZ[] = [[-20.1, -685.9], [-16.4, -686.2], [2.9, -706.9], [2.9, -709.8], [-37.5, -748.4], [-41.3, -748.4], [-60.8, -728.1], [-60.7, -724]];
  const c = center(er), U: XZ = [-0.7245, -0.6893], V: XZ = [0.683, -0.7304];
  const w = (u: number, v: number): XZ => [c[0] + U[0] * u + V[0] * v, c[1] + U[1] * u + V[1] * v];
  const hu = 16, hv = 4.6, well = [w(-hu, -hv), w(-hu, -hv), w(-hu, hv), w(-hu, hv), w(hu, hv), w(hu, hv), w(hu, -hv), w(hu, -hv)];
  const yT = eE + 4.6;
  loft(k, grow(er, 1), well, eE + 0.2, yT);
  const wr = [well[0], well[2], well[4], well[6]];
  course(k, wr, yT - 0.3, yT + 0.5, 0.7, "#e9eeee", "plain");
  flat(k, wr, yT - 0.1, 0.6, "#e4e8e8", "#c9c6c0", "plain");
  for (const [u, v, s] of [[-9, 0, 3.4], [1, 1.2, 4.4], [9, -0.8, 3]] as const) {
    const p = w(u, v);
    k.g.plain.setCol("#aab0b2").box(p[0], yT - 0.1, p[1], s, 1.5, 2.6, Math.atan2(-U[1], U[0]));
  }
  // the smaller hall: an eight-sided hip with a pyramid skylight, and the long strip of roof on the lagoon side
  const oct: XZ[] = [[-53.9, -702.4], [-74.9, -702.4], [-80.6, -696.6], [-80.2, -677], [-73.5, -670.4], [-54, -670.4], [-47.4, -676.9], [-47.6, -696.4]];
  const oc = center(oct), in8 = oct.map((p): XZ => [oc[0] + (p[0] - oc[0]) * 0.3, oc[1] + (p[1] - oc[1]) * 0.3]);
  loft(k, grow(oct, 0.7), in8, eW + 0.3, eW + 4.6);
  flat(k, in8, eW + 4.5, 0.5, "#e4e8e8", "#d6d2c8", "plain");
  const sk: XZ[] = [[oc[0] - 2, oc[1] - 2], [oc[0] + 2, oc[1] - 2], [oc[0] + 2, oc[1] + 2], [oc[0] - 2, oc[1] + 2]];
  sk.forEach((p, i) => {
    const q = sk[(i + 1) % 4], m = mid(p, q);
    k.g.dark.setCol("#5d7886").triOut([p[0], eW + 4.5, p[1]], [q[0], eW + 4.5, q[1]], [oc[0], eW + 6.4, oc[1]], m[0] - oc[0], 1, m[1] - oc[1]);
  });
  mass(k, oct.map((p): XZ => [oc[0] + (p[0] - oc[0]) * 0.96, oc[1] + (p[1] - oc[1]) * 0.96]), fl, eW + 0.3, "modbrick", BRICK);
  const s0 = mid([-102.7, -679.1], [-96, -686]), s1 = mid([-69.2, -647.7], [-62.5, -654.6]);
  roofAB(k, s0, s1, 4.8, fl + 0.9, 3, { mat: "seam", col: TEAL, fascia: TEAL_D, ov: 0.5, e0: "hip", e1: "hip", hipRun: 6 });
  // the glass link and its two doors
  const lk = positive(LINK);
  flat(k, lk, g0 + 4.6, 0.5, "#8d8f90", "#b5b1a8", "plain");
  massCol(k, lk, g0 - 1, g0 + 4.6);
  for (const [a, d, x, z] of [[O[16], O[17], -44, -702.8], [O[4], O[5], -49.2, -707.4]] as const) {
    const Wl = wallAt(a, d, center(lk)), y = realDoor(k, b, x, z, g0 + 0.2);
    mass(k, lk, g0 - 1, y, "concrete", "#bdb7ab");
    slab(k.g.dark.setCol("#2d3b46"), Wl.F, 0, Wl.L, y - 2, g0 + 4.3, 0.06);
    glassDoors(k, Wl.F, Wl.L / 2, y, 2, { w: 1, h: 2.35, transom: 0.6, z: -0.08 });
    for (let t = 0; t <= Wl.L; t += Wl.L / 6) Wl.F.box(k.g.plain.setCol("#45413d"), t, y, -0.1, 0.09, g0 + 4.3 - y, 0.12);
    slab(k.g.plain.setCol("#7d7873"), Wl.F, -0.2, Wl.L + 0.2, g0 + 3.5, g0 + 3.8, 2.2);
    nameAt(k, Wl.F, "GEORGE GUND HALL", Wl.L / 2, g0 + 4.1, -0.16, 5, 0.46, "#f4f2ec", "#4a3733", false, 0.7);
    k.lights.push({ x: Wl.F.p(Wl.L / 2, 0, -1.4)[0], y: g0 + 3.3, z: Wl.F.p(Wl.L / 2, 0, -1.4)[2], r: 3.4, color: "#ffe9c8" });
  }
}

export function dively(k: Kit, b: Building) {
  const O = b.poly, g0 = groundRange(k.world, O).lo, o: XZ = [105.1, -679.3], q = Math.SQRT1_2;
  const P = (s: number, t: number): XZ => [o[0] + (s + t) * q, o[1] + (t - s) * q];
  const eave = g0 + 6.4, RED = "#d08c78", ST = "#d9d0c0", opt = { trim: ST, frame: "#e6e4dd" };
  mass(k, O, g0 - 1.5, eave + 0.05, "brick", RED);
  massCol(k, O, g0 - 1.5, eave + 2);
  course(k, O, g0 - 1.5, g0 + 0.8, 0.1, "#cfc6b6");
  const R = { wall: "brick" as const, wallCol: RED, cope: "#e2dccf", col: "#b9bbc4", ov: 0.35 };
  // two big cross gables, the long ridge through both, and the pair of small gables between
  for (const s of [8.2, 41.2]) roofAB(k, P(s, 0.2), P(s, 27), 8.2, eave, 8.2, { ...R, e0: "cope", e1: "cope" });
  roofAB(k, P(-5, 13.6), P(49.5, 13.6), 6.6, eave, 8.2, { ...R, e0: "cope", e1: "cope", copeUp: 0.35 });
  roofAB(k, P(16, 13.6), P(33, 13.6), 8.3, eave, 6.2, { ...R, e0: "open", e1: "open" });
  roofAB(k, P(24.6, 4.6), P(24.6, 22.8), 4, eave + 0.6, 4.6, { ...R, e0: "cope", e1: "cope", copeUp: 0.3 });
  mass(k, [P(20.6, 5), P(28.6, 5), P(28.6, 22.4), P(20.6, 22.4)], eave - 0.2, eave + 0.7, "brick", RED);
  for (const [s, t] of [[17.5, 17], [32, 10.5]]) chimney(k, P(s, t)[0], P(s, t)[1], eave + 2, eave + 10.6, 1.5, 2.2, Math.PI / 4, "brick", RED);
  const inside = P(22, 13.6);
  // gable ends of the cross wings: a tall middle light flanked by two, a small one high up. All the gable windows sit
  // on the footprint's own edges: lines drawn from the roof's (t = 0.2 / 27.1, s = -5 / 49.5) put the glass of
  // three of the six gables up to 20 cm inside the brick, so by day the wall showed through (the glass was behind it)
  for (const [i, j] of [[4, 5], [9, 10], [0, 1], [13, 14]]) {
    const W = wallAt(O[i], O[j], inside);
    for (const x of [3.2, W.L / 2, W.L - 3.2]) {
      lights(k, W.F, x, g0 + 1, 3, 0.75, 1.7, { ...opt, transom: true });
      lights(k, W.F, x, g0 + 4.4, 3, 0.75, 1.4, opt);
    }
    lights(k, W.F, W.L / 2, eave + 1.7, 3, 0.7, 1.5, opt);
    lights(k, W.F, W.L / 2, eave + 5.1, 1, 0.7, 0.9, opt);
  }
  // the long sides between, and the returns
  edges(O, (F, L) => {
    if (L < 4.6 || L > 17.5) return;
    if (L > 16.4) return;
    for (let x = 2.6; x < L - 1.6; x += 3.6) (lights(k, F, x, g0 + 1, 2, 0.8, 1.7, { ...opt, transom: true }), lights(k, F, x, g0 + 4.4, 2, 0.8, 1.4, opt));
  });
  // end gables with the half-moon window over tall lights; the south-west one is the front door
  for (const [i, j] of [[6, 7], [14, 0]]) {
    const W = wallAt(O[i], O[j], inside), x = W.L / 2;
    win(k, W.F, x, eave + 1.2, 3.8, 0.1, { arch: "round", rise: 1.9, trim: ST, tw: 0.3, jambs: false, sill: ST, frame: "#e6e4dd", cols: 5, rows: 1 });
    for (const e of [-5.4, 5.4]) {
      lights(k, W.F, x + e, g0 + 1, 2, 0.85, 1.8, { ...opt, transom: true });
      lights(k, W.F, x + e, g0 + 4.3, 2, 0.85, 1.5, opt);
    }
    for (const e of [-1.8, 1.8]) lights(k, W.F, x + e, g0 + 1.2, 2, 0.85, 3.6, { ...opt, transom: true });
  }
  // the front door is in the little slanted wall at the west corner (doors.ts draws it)
  const D = wallAt(O[5], O[6], inside);
  slab(k.g.plain.setCol("#e6e4dd"), D.F, D.L / 2 - 3, D.L / 2 + 3, g0 + 3.5, g0 + 3.75, 1.6);
  nameAt(k, D.F, "DIVELY BUILDING", D.L / 2, g0 + 4.2, -0.12, 4, 0.5, "#4a4034", ST);
}
