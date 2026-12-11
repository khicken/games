// North Residential Village: Leutner Commons, Wade Commons and Denison Hall, the white Sprung tent hall, the Wyant
// field house and Stephanie Tubbs Jones Hall. From Google Earth 3D (2023); guesses in memory/cwru-buildings-north.md.
import type { Building, XZ } from "./contracts";
import { Frame, type V3 } from "./buildings-geo";
import { cap, groundRange, type Kit } from "./buildings-kit";
import { centroid, offset, positive } from "./buildings-shape";
import { colBox } from "./landmarks-kit";
import { course, face, flat, lights, mass, massCol, nameAt, post, slab, type Wall } from "./north2-kit";

/** Every wall of a ring as a frame: local x along it, -z outward. */
export function sides(ring: XZ[]): Wall[] {
  const r = positive(ring);
  return r.map((a, i) => {
    const b = r[(i + 1) % r.length], dx = b[0] - a[0], dz = b[1] - a[1];
    return { F: new Frame(a[0], 0, a[1], Math.atan2(-dz, dx)), L: Math.hypot(dx, dz), a, b };
  });
}
/** The wall whose middle is nearest to a point. */
export const sideAt = (ring: XZ[], x: number, z: number) =>
  sides(ring).reduce((m, w) => (Math.hypot((w.a[0] + w.b[0]) / 2 - x, (w.a[1] + w.b[1]) / 2 - z) < Math.hypot((m.a[0] + m.b[0]) / 2 - x, (m.a[1] + m.b[1]) / 2 - z) ? w : m));
/** Local x on a wall of the point nearest to (x, z). */
const along = (w: Wall, x: number, z: number) => (x - w.a[0]) * w.F.c - (z - w.a[1]) * w.F.s;
/** Out from a wall by d, as world x z. */
const out = (w: Wall, p: XZ, d: number): XZ => [p[0] - w.F.s * d, p[1] - w.F.c * d];
const glass = (k: Kit, w: Wall, x0: number, x1: number, y0: number, y1: number, o: { col?: string; frame?: string; step?: number; z?: number } = {}) => {
  const z = o.z ?? -0.06;
  face(k.g.dark.setCol(o.col ?? "#31414d"), w.F, x0, x1, y0 - 1.6, y1, z);
  const n = Math.max(1, Math.round((x1 - x0) / (o.step ?? 1.6))), f = k.g.plain.setCol(o.frame ?? "#e8e6e0");
  for (let i = 0; i <= n; i++) slab(f, w.F, x0 + ((x1 - x0) * i) / n - 0.05, x0 + ((x1 - x0) * i) / n + 0.05, y0 - 0.6, y1, 0.09, z);
  slab(f, w.F, x0, x1, y1 - 0.1, y1 + 0.06, 0.09, z);
};
export { glass, along };

export function leutner(k: Kit, b: Building) {
  const O = positive(b.poly), { lo, hi } = groundRange(k.world, O), top = Math.max(lo + b.height, hi + 4.6), W = "#efe9dc";
  mass(k, O, lo - 1.5, top, "buff", "#e2c6a6");
  massCol(k, O, lo - 1.5, top);
  course(k, O, lo - 1.5, hi + 0.3, 0.08, "#b9b3a8", "plain");
  // white roof edge, grooved like louvres
  for (let i = 0; i < 5; i++) course(k, O, top - 1.75 + i * 0.36, top - 1.5 + i * 0.36, 0.2 + i * 0.04, W, "plain");
  course(k, O, top - 1.8, top + 0.2, 0.12, "#cfcabd", "plain");
  // the front (Juniper side): the roof runs out on slim white columns over a tall glass dining room
  const S = sideAt(O, 192.5, -1048), dx = along(S, 181.2, -1034.7), OV = 2.7;
  const g = (x: number) => k.world.heightAt(...(S.F.p(x, 0, -1).filter((_, i) => i !== 1) as XZ));
  for (let x = 0.6; x < S.L - 3; x += 5.4) {
    const x1 = Math.min(S.L - 0.5, x + 5.1), y0 = Math.max(g(x), g(x1));
    if (x1 < dx - 1.6 || x > dx + 1.6) glass(k, S, x, x1, y0, top - 1.9, { step: 1.7 });
    if (Math.abs(x - 0.15 - dx) > 1.8) post(k, S.F, x - 0.15, -OV + 0.5, g(x) - 0.4, top - 0.9, 0.34, W);
  }
  S.F.box(k.g.plain.setCol(W), S.L / 2, top - 1, -OV / 2, S.L + 0.6, 0.9, OV);
  k.lights.push({ x: S.F.p(dx, 0, -1.6)[0], y: g(dx) + 3.2, z: S.F.p(dx, 0, -1.6)[2], r: 3.4, color: "#fff0d8" });
  // other sides: wide windows in pairs
  for (const w of sides(O)) {
    if (w.L < 7 || (Math.abs(w.a[0] - S.a[0]) < 0.1 && Math.abs(w.a[1] - S.a[1]) < 0.1)) continue;
    const n = Math.floor(w.L / 6.4);
    for (let i = 0; i < n; i++) {
      const x = (w.L * (i + 0.5)) / n, p = w.F.p(x, 0, -0.5), y = k.world.heightAt(p[0], p[2]) + 1;
      lights(k, w.F, x, y, 3, 1.15, Math.min(1.9, top - 2.2 - y), { frame: "#e9e5da", trim: W });
    }
  }
  flat(k, offset(O, 0.3), top, 0.25, W, "#efe6d3", "plain");
  // the raised spine with the kitchen machines on it, two thirds of the way back
  const back = sideAt(O, 169, -1094), m = S.L / 2, F = S.F;
  for (const z of [34, 38]) F.box(k.g.plain.setCol(W), m, top, z, S.L * 0.82, 0.8, 0.4);
  F.box(k.g.plain.setCol(W), m - S.L * 0.36, top, 36, 4.2, 2.1, 3);
  for (const [x, w, h] of [[-9, 3, 1.3], [-3, 2.2, 1], [5, 4.4, 1.5], [11, 2, 1.1]]) F.box(k.g.seam.setCol("#b9bdc0"), m + x, top, 36, w, h, 2.2);
  F.box(k.g.seam.setCol("#a9adb0"), m, top + 0.3, 42, 0.8, 0.8, 12);
  F.box(k.g.plain.setCol(W), m + S.L * 0.33, top, 5, 9, 1.1, 2.4);
  nameAt(k, S.F, "LEUTNER COMMONS", S.L / 2 + 4, top - 0.55, -OV - 0.08, 7, 0.62, "#3c4650", "#efe9dc", false, 0.7);
  void back;
}

/** Low pale walls with tall fins of window, brown gravel roof, dark skylight strips (Wade Commons, Denison Hall). */
function gravel(k: Kit, b: Building, strips: [number, number, number, number, number][], hat?: [number, number, number, number, number]) {
  const O = positive(b.poly), { lo, hi } = groundRange(k.world, O), top = Math.max(lo + b.height, hi + 3.9), WL = "#e2dccf";
  mass(k, O, lo - 1.5, top, "concrete", WL);
  massCol(k, O, lo - 1.5, top);
  course(k, O, top - 0.55, top + 0.3, 0.2, "#54483f", "plain");
  cap(k.g.roofFlat.setCol("#c0b2a2"), O, undefined, top + 0.12);
  course(k, O, lo - 1.5, hi + 0.2, 0.05, "#a39b8e", "plain");
  for (const w of sides(O)) {
    if (w.L < 5) continue;
    const n = Math.floor((w.L - 1) / 4.6);
    for (let i = 0; i < n; i++) {
      const x = (w.L * (i + 0.5)) / n, p = w.F.p(x, 0, -0.5), y = k.world.heightAt(p[0], p[2]);
      if (i % 3 === 1) {
        // a bank of fins
        face(k.g.dark.setCol("#2f3d48"), w.F, x - 1.7, x + 1.7, y + 0.3, top - 0.8, -0.03);
        for (let q = 0; q < 7; q++) slab(k.g.plain.setCol("#cfc8ba"), w.F, x - 1.7 + q * 0.53, x - 1.55 + q * 0.53, y + 0.2, top - 0.6, 0.3);
      } else lights(k, w.F, x, y + 1.1, 2, 1.1, Math.max(1.2, top - 1 - (y + 1.1) - 0.3), { frame: "#5d544b", trim: "#cfc8ba" });
    }
  }
  for (const [x, z, l, d, yaw] of strips) {
    const F = new Frame(x, 0, z, yaw);
    F.box(k.g.plain.setCol("#6f665d"), 0, top, 0, l + 0.6, 0.35, d + 0.6);
    F.box(k.g.seam.setCol("#59636d"), 0, top + 0.3, 0, l, 0.35, d);
  }
  if (hat) {
    const [x, z, l, d, yaw] = hat, F = new Frame(x, 0, z, yaw);
    F.box(k.g.plain.setCol("#4c433c"), 0, top, 0, l, 2.1, d);
    F.box(k.g.roofFlat.setCol("#c0b2a2"), 0, top + 2.08, 0, l - 0.5, 0.1, d - 0.5);
  }
}
const YAW = 0.688; // the two halls stand turned with Juniper Road
export const wadeCommons = (k: Kit, b: Building) => gravel(k, b, [[242, -1003, 6.5, 2, YAW + 1.57], [236, -1011, 6.5, 2, YAW + 1.57], [226, -983, 6.5, 2, YAW + 1.57], [221, -988, 6.5, 2, YAW + 1.57]], [232, -996.5, 11, 8, YAW]);
export const denison = (k: Kit, b: Building) => gravel(k, b, [[262, -1021, 6.5, 2, YAW + 1.57], [254, -1025, 6.5, 2, YAW + 1.57]]);

/** The white stretched-fabric hall behind Wade Commons: an arch with ribs. */
export function sprung(k: Kit, b: Building) {
  const A: XZ = [245.6, -1035.1], C: XZ = [251.9, -1042.9], D: XZ = [240.4, -1052.7], E: XZ = [224.5, -1036.2], G: XZ = [242.8, -1032.1];
  void A; void G;
  const lo = groundRange(k.world, b.poly).lo, P0: XZ = [236.8, -1025.4], n = 10, m = 10;
  // ridge along P0-E side direction; the span between E-D and P0-C
  const at = (u: number, v: number): XZ => {
    const s: XZ = [E[0] + (D[0] - E[0]) * u, E[1] + (D[1] - E[1]) * u], t: XZ = [P0[0] + (C[0] - P0[0]) * u, P0[1] + (C[1] - P0[1]) * u];
    return [s[0] + (t[0] - s[0]) * v, s[1] + (t[1] - s[1]) * v];
  };
  const Y = (v: number) => lo - 0.4 + 7.6 * Math.pow(Math.sin(Math.PI * Math.min(0.98, Math.max(0.02, v))), 0.62), g = k.g.plain;
  const c = centroid([P0, C, D, E]);
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
    const u0 = i / n, u1 = (i + 1) / n, v0 = j / m, v1 = (j + 1) / m, q = (u: number, v: number): V3 => { const p = at(u, v); return [p[0], Y(v), p[1]]; };
    const mid = at((u0 + u1) / 2, (v0 + v1) / 2), ax = at(0.5, 0.5);
    const p0 = at(0.5, 0), p1 = at(0.5, 1), s = (v0 + v1) / 2 - 0.5;
    g.setCol("#f3f3ef", i % 2 ? 1 : 0.97).quadOut(q(u0, v0), q(u1, v0), q(u1, v1), q(u0, v1), (p1[0] - p0[0]) * s * 0.2, 1, (p1[1] - p0[1]) * s * 0.2);
    void mid; void ax;
  }
  for (const u of [0, 1]) {
    const e = at(u, 0.5);
    for (let j = 0; j < m; j++) {
      const a = at(u, j / m), d = at(u, (j + 1) / m);
      g.setCol("#ebebe6").quadOut([a[0], lo - 1, a[1]], [d[0], lo - 1, d[1]], [d[0], Y((j + 1) / m), d[1]], [a[0], Y(j / m), a[1]], e[0] - c[0], 0, e[1] - c[1]);
    }
  }
  massCol(k, [P0, C, D, E], lo - 1, lo + 4);
}

/** Wyant Athletic and Wellness Center: brick hall bent along the running track, pale arched roof, glass and white
 *  balconies over the track, a flat-roofed brick block at the east end. */
export function wyant(k: Kit, b: Building) {
  const p = b.poly, M: XZ[] = [p[0], p[1], p[2], p[3], p[4], [409.4, -1151.5], p[10], p[11], p[12], p[13]];
  const E: XZ[] = [p[4], p[5], p[6], p[7], [409.4, -1151.5]];
  const { lo, hi } = groundRange(k.world, p), g0 = hi, ye = g0 + 8.6, BR = "#f0d2c4", WH = "#f2f1ec";
  mass(k, M, lo - 1.5, ye, "brick", BR);
  massCol(k, p, lo - 1.5, ye);
  mass(k, E, lo - 1.5, g0 + 7.4, "brick", BR);
  course(k, E, g0 + 6.5, g0 + 7.4, 0.35, WH, "plain");
  flat(k, E, g0 + 7.4, 0.35, WH, "#e8e7e2", "plain");
  course(k, M, lo - 1.5, g0 + 0.4, 0.06, "#cfc6b4", "plain");
  course(k, M, ye - 0.35, ye, 0.16, WH, "plain");
  // the arched roof, drawn across from the track side (south) to the ball park side
  const path = (pts: XZ[], t: number): XZ => {
    const l = pts.slice(1).map((q, i) => Math.hypot(q[0] - pts[i][0], q[1] - pts[i][1])), T = l.reduce((a, c) => a + c, 0);
    let s = t * T;
    for (let i = 0; i < l.length; i++) {
      if (s <= l[i] || i === l.length - 1) return [pts[i][0] + ((pts[i + 1][0] - pts[i][0]) * s) / l[i], pts[i][1] + ((pts[i + 1][1] - pts[i][1]) * s) / l[i]];
      s -= l[i];
    }
    return pts[0];
  };
  const S: XZ[] = [[375.8, -1141.4], [382.2, -1140.3], [395.4, -1136.2], p[4]], NN: XZ[] = [p[13], p[12], p[11], p[10], [409.4, -1151.5]];
  const n = 14, m = 8, R = 3.4;
  const V = (i: number, u: number): V3 => {
    const a = path(S, i / n), c = path(NN, i / n);
    return [a[0] + (c[0] - a[0]) * u, ye + R * Math.sin(Math.PI * Math.min(1, Math.max(0, u))) - (u < 0 || u > 1 ? 0.2 : 0), a[1] + (c[1] - a[1]) * u];
  };
  const us = [-0.05, ...Array.from({ length: m + 1 }, (_, j) => j / m), 1.05];
  for (let i = 0; i < n; i++) for (let j = 0; j + 1 < us.length; j++) k.g.seam.setCol("#d7dbdc").quadOut(V(i, us[j]), V(i + 1, us[j]), V(i + 1, us[j + 1]), V(i, us[j + 1]), 0, 1, 0, [i * 2.4, us[j] * 17, i * 2.4 + 2.4, us[j] * 17, i * 2.4 + 2.4, us[j + 1] * 17, i * 2.4, us[j + 1] * 17]);
  for (const i of [0, n]) for (let j = 0; j < m; j++) {
    const a = V(i, j / m), c = V(i, (j + 1) / m), d = i ? 1 : -1;
    k.g.plain.setCol("#a5604c").quadOut([a[0], ye - 0.1, a[2]], [c[0], ye - 0.1, c[2]], c, a, d, 0, 0);
    k.g.plain.setCol(WH).quadOut([a[0] + d * 0.06, a[1] - 0.35, a[2]], [c[0] + d * 0.06, c[1] - 0.35, c[2]], [c[0] + d * 0.06, c[1] + 0.06, c[2]], [a[0] + d * 0.06, a[1] + 0.06, a[2]], d, 0, 0);
  }
  // the track front: two glass storeys, white balcony fronts, brick piers, a white strip of roof in front
  const pts: XZ[] = [p[2], p[3], p[4]];
  for (let i = 0; i < 2; i++) {
    const W = sideAt([pts[i], pts[i + 1], [395, -1150]], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2), bays = i ? 2 : 3;
    for (let q = 0; q < bays; q++) {
      const x0 = (W.L * q) / bays + 0.35, x1 = (W.L * (q + 1)) / bays - 0.35, mx = (x0 + x1) / 2;
      const wp = W.F.p(mx, 0, -0.5), door = Math.hypot(wp[0] - 384.5, wp[2] + 1138.8) < 2.6 || Math.hypot(wp[0] - 405.5, wp[2] + 1130.6) < 2.6;
      if (!door) glass(k, W, x0, x1, g0 + 0.2, g0 + 3.1, { step: 1.4, frame: "#3d444a" });
      glass(k, W, x0, x1, g0 + 5.4, g0 + 6.7, { step: 1.4, frame: "#3d444a" });
      W.F.box(k.g.plain.setCol(WH), mx, g0 + 3.5, -0.55, x1 - x0 - 0.5, 1.15, 0.14);
      W.F.box(k.g.plain.setCol("#c9c7c0"), mx, g0 + 3.38, -0.3, x1 - x0 - 0.4, 0.16, 0.6);
    }
    W.F.box(k.g.seam.setCol("#eceeed"), W.L / 2, g0 + 6.95, -0.75, W.L + 0.8, 0.28, 1.7);
    slab(k.g.plain.setCol(WH), W.F, 0, W.L, g0 + 7.25, ye - 0.3, 0.06);
  }
  const A = sideAt(M, 379, -1142.1);
  nameAt(k, A.F, "WYANT FIELD HOUSE", A.L / 2, g0 + 5.6, -0.1, 4.6, 0.6, "#f2f1ec", "#8f4e3c", true, 0.7);
  // tall window bays of the east block, and the ball park side
  for (const w of sides(E)) {
    if (w.L < 6 || (w.a[0] + w.b[0]) / 2 < 408) continue;
    const c = Math.max(1, Math.round(w.L / 4.6));
    for (let i = 0; i < c; i++) {
      const x = (w.L * (i + 0.5)) / c;
      lights(k, w.F, x, g0 + 0.9, 3, 0.95, 2.1, { frame: "#3d444a", trim: WH, transom: true });
      slab(k.g.plain.setCol(WH), w.F, x - 1.75, x + 1.75, g0 + 3.25, g0 + 4, 0.08);
      lights(k, w.F, x, g0 + 4.1, 3, 0.95, 2, { frame: "#3d444a", trim: WH, transom: true });
    }
  }
  for (const w of sides(M)) {
    const mz = (w.a[1] + w.b[1]) / 2;
    if (mz > -1147 || w.L < 6) continue;
    lights(k, w.F, w.L * 0.35, g0 + 5.4, 2, 1.1, 1.5, { frame: "#3d444a", trim: WH });
    lights(k, w.F, w.L * 0.65, g0 + 1.6, 4, 0.9, 2.4, { frame: "#3d444a", trim: WH, transom: true });
  }
  // machine pen on the roof
  const F = new Frame(406, 0, -1146, 0.55);
  F.box(k.g.seam.setCol("#9aa1a6"), 0, g0 + 7.2, 0, 7, 3.4, 6.5);
  F.box(k.g.plain.setCol("#eceeed"), 0, g0 + 10.5, 0, 7.4, 0.22, 6.9);
}

/** Stephanie Tubbs Jones Hall (2005): orange brick, ribbons of windows with white frames and brown panels, the south
 *  wing up on columns over a green glass lobby and a way through to the court. */
export function tubbsJones(k: Kit, b: Building) {
  const p = b.poly, T: XZ[] = [...p.slice(0, 10), [276.1, -1192.5], ...p.slice(13)], low: XZ[] = [[265.9, -1192.4], [266.3, -1175.8], [276.5, -1175.9], [276.1, -1192.4]];
  const { lo } = groundRange(k.world, T), gs = groundRange(k.world, [[229, -1193], [262, -1193], [262, -1208], [238, -1208]]).hi;
  const top = Math.max(lo + b.height, gs + 15.6), y1 = gs + 4.7, BR = "#f0ab92", WH = "#efece4";
  const up = positive(T);
  // everything but the open ground floor of the south wing
  const G1: XZ[] = [...p.slice(0, 9), [229, -1194], [243, -1194], [243, -1208.2], p[20], ...p.slice(21)];
  // ring order follows the footprint: the east leg is its own piece
  const i20 = p.findIndex((q) => Math.hypot(q[0] - 238.3, q[1] + 1208.1) < 1);
  const main: XZ[] = [...p.slice(0, 9), [229, -1194], [243, -1194], [243, -1208.2], ...p.slice(i20)];
  void G1;
  const east: XZ[] = [[261, -1192.5], [276.1, -1192.5], p[13], p[14], p[15], p[16], [266.6, -1208.7], [261, -1208.6]];
  for (const r of [main, east]) {
    mass(k, r, lo - 1.5, y1 + 0.02, "buff", BR);
    massCol(k, r, lo - 1.5, y1);
  }
  mass(k, up, y1, top, "buff", BR);
  massCol(k, up, y1, top);
  cap(k.g.plain.setCol("#d9d6cf"), up, undefined, y1, false);
  course(k, up, y1 - 0.02, y1 + 0.4, 0.06, "#c9b9a6", "plain");
  course(k, up, top - 0.5, top, 0.14, WH, "plain");
  flat(k, up, top, 0.5, WH, "#dcdad4", "plain");
  // columns along the open side, round and white
  for (const x of [247.5, 252.5, 257.5]) for (const z of [-1194.2, -1206.8]) post(k, new Frame(x, 0, z, 0), 0, 0, k.world.heightAt(x, z) - 0.5, y1, 0.5, WH);
  // green glass lobby
  const s = sideAt(main, 236, -1194), e = sideAt(main, 243, -1201);
  for (const w of [s, e]) {
    const q = w.F.p(w.L / 2, 0, -0.5), gy = k.world.heightAt(q[0], q[2]);
    glass(k, w, 0.2, w.L - 0.2, gy + 0.1, y1 - 0.2, { col: "#2c5650", frame: "#dfe3df", step: 1.5 });
    slab(k.g.plain.setCol("#dfe3df"), w.F, 0.2, w.L - 0.2, gy + 2.5, gy + 2.62, 0.1, -0.06);
  }
  k.lights.push({ x: 252, y: y1 - 0.6, z: -1200, r: 4, color: "#fff0d8" }, { x: 237, y: y1 - 1, z: -1192, r: 3.4, color: "#e6fff2" });
  // windows: ribbons of three lights and two brown panels, staggered floor by floor
  const n = 4, fh = (top - 0.9 - y1) / Math.round((top - 0.9 - y1) / 3.3), rows = Math.round((top - 0.9 - y1) / fh);
  for (const w of sides(up)) {
    if (w.L < 5) continue;
    const c = Math.max(1, Math.floor((w.L - 1) / 8.4)), span = (w.L - 1) / c;
    const mid = w.F.p(w.L / 2, 0, -0.6), gy = k.world.heightAt(mid[0], mid[2]);
    for (let r = rows - 1; r >= -2; r--) {
      const y = y1 + r * fh + 1;
      if (y < gy + 0.8) break;
      if (r < 0 && (mid[1] === 0 || (Math.abs(w.F.c) > 0.9 && mid[2] > -1194 && mid[0] < 262))) break; // open ground floor
      for (let i = 0; i < c; i++) {
        const ww = Math.min(6.4, span - 1.2), x = 0.5 + span * (i + 0.5) + (span > 8 ? ((r + 4) % 2 ? 0.9 : -0.9) : 0);
        const u = ww / 8;
        slab(k.g.plain.setCol(WH), w.F, x - ww / 2 - 0.12, x + ww / 2 + 0.12, y - 0.14, y + 1.74, 0.05);
        // [narrow, brown, wide, wide, brown, narrow]
        let cx = x - ww / 2;
        for (const [wide, brown] of [[1, 0], [1.4, 1], [1.6, 0], [1.6, 0], [1.4, 1], [1, 0]] as const) {
          const W = wide * u;
          if (brown) face(k.g.plain.setCol("#6b4a41"), w.F, cx + 0.04, cx + W - 0.04, y, y + 1.6, -0.06);
          else lights(k, w.F, cx + W / 2, y, 1, W - 0.12, 1.6, { trim: WH, tw: 0.06, z: -0.05 });
          cx += W;
        }
      }
    }
  }
  void n;
  const f = sideAt(up, 247, -1192.5);
  nameAt(k, f.F, "STEPHANIE TUBBS JONES HALL", f.L * 0.5, y1 + 0.75, -0.1, 10, 0.55, "#4a3a34", "#c08a6c", true, 0.7);
  // tall green glass bay in the court
  const t = sideAt(up, 257, -1228.2);
  glass(k, t, t.L * 0.36, t.L * 0.36 + 4, gs + 4.2, top - 2, { col: "#2c5650", frame: "#dfe3df", step: 1.3, z: -0.5 });
  t.F.box(k.g.plain.setCol(WH), t.L * 0.36 + 2, top - 2, -0.2, 4.4, 0.3, 0.8);
  // white screens round the roof machines
  for (const [x, z, w, d] of [[247, -1200.5, 14, 8], [250, -1235, 22, 7], [253, -1276, 12, 7]]) {
    const F = new Frame(x, 0, z, 0);
    for (const sx of [-1, 1]) F.box(k.g.seam.setCol("#eeeeea"), (sx * w) / 2, top, 0, 0.2, 2.4, d), F.box(k.g.seam.setCol("#eeeeea"), 0, top, (sx * d) / 2, w, 2.4, 0.2);
    F.box(k.g.seam.setCol("#b3b7ba"), 0, top, 0, w * 0.4, 1.5, d * 0.45);
  }
  // the low wing beside E 115th with a planted roof
  const lg = groundRange(k.world, low), lt = Math.max(lg.lo + 4.4, lg.hi + 3.6);
  mass(k, low, lg.lo - 1.5, lt, "brick", "#8d8078");
  massCol(k, low, lg.lo - 1.5, lt);
  flat(k, low, lt, 0.3, "#5a524c", "#7b7a52", "plain");
  for (const w of sides(low)) {
    if (w.L < 6 || (w.a[1] + w.b[1]) / 2 < -1192) continue;
    const c = Math.floor(w.L / 2.6);
    for (let i = 0; i < c; i++) {
      const x = (w.L * (i + 0.5)) / c, q = w.F.p(x, 0, -0.5);
      if ([[276.4, -1179.6], [266.2, -1178], [266, -1187.1], [276.2, -1188.9], [276.2, -1192.1]].some((d) => Math.hypot(d[0] - q[0], d[1] - q[2]) < 1.5)) continue;
      lights(k, w.F, x, k.world.heightAt(q[0], q[2]) + 0.9, 1, 1.3, 1.8, { frame: "#e9e5da", trim: "#5a524c" });
    }
  }
  void colBox;
}
