// The Cleveland Museum of Art (Hubbell & Benes's white marble front of 1916 with its copper-green hip roofs, the glass
// vault of the atrium behind it, two pale lift towers, and lower striped granite wings) and the Allen Memorial
// Medical Library (Walker & Weeks, 1926: a pale limestone block with tall hooded windows).
import type { Building, XZ } from "./contracts";
import { groundRange, type Kit } from "./buildings-kit";
import { positive } from "./buildings-shape";
import { Frame, type V3 } from "./buildings-geo";
import { colBox, column, pediment, steps } from "./landmarks-kit";
import { landmarkDoor } from "./interiors-doors";
import { course, face, flat, glassDoors, mass, massCol, nameAt, roofAB, slab, wallAt, win, woodDoors } from "./north2-kit";
import { realDoor } from "./north2-mather";

const edges = (ring: XZ[], fn: (F: Frame, L: number, a: XZ, b: XZ) => void) => {
  const r = positive(ring);
  for (let i = 0; i < r.length; i++) {
    const a = r[i], b = r[(i + 1) % r.length], dx = b[0] - a[0], dz = b[1] - a[1];
    fn(new Frame(a[0], 0, a[1], Math.atan2(-dz, dx)), Math.hypot(dx, dz), a, b);
  }
};

/** Slopes from a rectangle inset i0 (height y0) to one inset i1 (height y1). P maps (s, t). */
function slope(k: Kit, P: (s: number, t: number) => XZ, [s0, s1, t0, t1]: number[], i0: number, i1: number, y0: number, y1: number, col: string) {
  const c = (i: number): XZ[] => [P(s0 + i, t0 + i), P(s1 - i, t0 + i), P(s1 - i, t1 - i), P(s0 + i, t1 - i)];
  const A = c(i0), B = c(i1), g = k.g.seam.setCol(col), run = Math.hypot(i1 - i0, y1 - y0);
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4, L = Math.hypot(A[j][0] - A[i][0], A[j][1] - A[i][1]), d = i1 - i0;
    g.quadOut([A[i][0], y0, A[i][1]], [A[j][0], y0, A[j][1]], [B[j][0], y1, B[j][1]], [B[i][0], y1, B[i][1]], 0, 1, 0, [0, 0, L, 0, L - d, run, d, run]);
  }
}

export function cmaHall(k: Kit, b: Building) {
  const O = b.poly, C: XZ = [-288.2, -491.9], u: XZ = [0.9925, -0.1222];
  const P = (s: number, t: number): XZ => [C[0] + u[0] * s + u[1] * t, C[1] + u[1] * s - u[0] * t];
  const st = (p: XZ) => [(p[0] - C[0]) * u[0] + (p[1] - C[1]) * u[1], (p[0] - C[0]) * u[1] - (p[1] - C[1]) * u[0]];
  const MARBLE = "#f5f2ea", ROOF = "#9dbfbf", GREY = "#d3d3ce", lo = groundRange(k.world, O).lo;
  const gy = k.world.heightAt(...P(0, -8)), wing = lo + 19.5, top = Math.max(lo + 23.8, gy + 13.5);
  const R = [-44.2, 46.4, -0.3, 34], box = (s0: number, s1: number, t0: number, t1: number): XZ[] => [P(s0, t0), P(s1, t0), P(s1, t1), P(s0, t1)];
  // the mapped outline bulges round the south portico; left in, its wall stands in front of the bronze doors
  const O1 = O.filter((q) => { const [a, t] = st(q); return Math.abs(a) > 14 || t > -0.4; });
  // the striped wings of 1971 and 2009-13
  mass(k, O1, lo - 0.6, wing, "ashlar", GREY);
  massCol(k, O1, lo - 1, wing);
  flat(k, O1, wing - 0.5, 0.5, "#8b8d8e", "#a0968c", "plain");
  edges(O1, (F, L, a, c) => {
    const m = st([(a[0] + c[0]) / 2, (a[1] + c[1]) / 2]);
    if (L < 0.6 || (m[1] < 12 && m[0] > -47 && m[0] < 48)) return;
    const g = k.g.plain.setCol("#7b7e81");
    for (let y = lo + 1; y < wing - 0.8; y += 1.9) face(g, F, 0, L, y, y + 0.7, -0.05);
  });
  // ---- 1916: marble box, plinth, cornice, parapet
  const hall = box(R[0], R[1], R[2], R[3]);
  mass(k, hall, lo - 0.6, top, "ashlar", MARBLE);
  massCol(k, hall, wing - 1, top);
  course(k, hall, gy - 3, gy + 1.1, 0.25, "#e3ded2");
  course(k, hall, top - 3, top - 2.2, 0.6, MARBLE);
  course(k, hall, top - 2.2, top - 1.8, 0.8, "#fbf9f4");
  flat(k, hall, top - 0.3, 0.9, MARBLE, "#8f8d86");
  slope(k, P, R, 2, 8.5, top + 0.2, top + 4, ROOF);
  slope(k, P, R, 8.5, 10.5, top + 4, top + 1.6, "#7e9a9a");
  roofAB(k, P(-33, 17), P(35, 17), 6.6, top + 1.6, 3.6, { mat: "seam", col: ROOF, fascia: "#6f8a8a", ov: 0.2, e0: "hip", e1: "hip" });
  roofAB(k, P(0.6, 17), P(0.6, -2.2), 6.5, top + 1.4, 3.6, { mat: "seam", col: ROOF, fascia: "#6f8a8a", ov: 0.2, e0: "open", e1: "gable", wallCol: MARBLE });
  // front: flat pilasters by the ends, a row of low windows in the base
  const W = wallAt(P(R[0], R[2]), P(R[1], R[2]), P(0, 17)), F = W.F;
  const at = (s: number) => (P(s, R[2])[0] - W.a[0]) * F.c - (P(s, R[2])[1] - W.a[1]) * F.s;
  for (const s of [-42.6, -38, -14, 15.2, 40, 44.8]) F.box(k.g.ashlar.setCol("#fbf9f4"), at(s), gy + 1.1, -0.2, 1.6, top - gy - 4.1, 0.4);
  for (let i = 0; i < 6; i++) for (const sg of [-1, 1]) win(k, F, at(0.6 + sg * (17.6 + i * 3.3)), gy + 1.6, 1.5, 1.7, { trim: "#e9e5da", sill: "#e9e5da", frame: "#4c5f58" });
  for (const sg of [-1, 1]) slab(k.g.ashlar.setCol("#fbf9f4"), F, at(0.6 + sg * 26) - 9, at(0.6 + sg * 26) + 9, gy + 5, gy + 8.4, 0.08);
  // ends: three tall bronze-green windows between engaged columns
  for (const e of [R[0], R[1]]) {
    const E = wallAt(P(e, 4), P(e, 30), P(0, 17));
    for (let i = -1; i <= 1; i++) win(k, E.F, E.L / 2 + i * 4.4, gy + 2.6, 2.2, 5.4, { trim: "#eeeae0", frame: "#4d6f5f", cols: 2, rows: 4 });
    for (let i = -1.5; i <= 1.5; i++) column(k, E.F, E.L / 2 + i * 4.4, -0.45, gy + 1.1, top - gy - 4.1, 0.55, "#fbf9f3", 10);
  }
  // portico: four Ionic columns and a pediment over the steps
  const X = at(0.6), D = 5, py = Math.max(gy, lo), plat = 2.6, cH = top - 3 - py - plat;
  F.box(k.g.ashlar.setCol(MARBLE), X, py - 2, -D / 2, 17, plat + 2, D);
  // kept under 3.5 m tall: colBox leaves the middle of taller turned boxes hollow, and people fell through the floor
  colBox(k, F, X, -D / 2, 17, D, py - 0.4, py + plat);
  steps(k, F, X, 13.2, -D - 6, -D, /* the aerial's steps: 17 m over the cheeks, 6 m deep, clear of the walks beside them */ Math.min(py, k.world.heightAt(...P(0.6, -13))) - 0.2, py + plat, "#ece8df");
  for (const sx of [-1, 1]) {
    F.box(k.g.ashlar.setCol(MARBLE), X + sx * 7.5, py - 2, -D - 3, 1.8, plat + 1.6, 6);
    colBox(k, F, X + sx * 7.5, -D - 3, 1.8, 6, py - 2, py + plat - 0.4);
  }
  for (const x of [-7.2, -2.5, 2.5, 7.2]) {
    column(k, F, X + x, -D + 1, py + plat, cH, 0.62, "#fbf9f3", k.quality === "low" ? 8 : 16);
    colBox(k, F, X + x, -D + 1, 1, 1, py + plat, py + plat + 3);
    for (const sx of [-1, 1]) F.box(k.g.ashlar.setCol("#f2eee5"), X + x + sx * 0.5, py + plat + cH - 0.7, -D + 1, 0.4, 0.42, 1.5);
  }
  const ent = py + plat + cH;
  F.box(k.g.ashlar.setCol(MARBLE), X, ent, -D / 2 + 0.1, 17.4, 1.9, D + 0.2);
  F.box(k.g.ashlar.setCol("#fbf9f4"), X, ent + 1.9, -D / 2, 18.4, 0.45, D + 0.8);
  const PF = new Frame(...F.p(X, 0, 0), Math.atan2(F.s, F.c));
  pediment(k, PF, 9.2, -D - 0.3, 0.2, ent + 2.35, 2.8, MARBLE, "#d5d1c6");
  nameAt(k, F, "THE CLEVELAND MUSEUM OF ART", X, ent + 0.95, -D - 0.06, 13, 0.9, "#6f6a5e", "#f3efe6");
  for (const x of [-4.8, 0, 4.8]) {
    slab(k.g.ashlar.setCol("#e8e3d8"), F, X + x - 1.5, X + x + 1.5, py + plat, py + plat + 5.2, 0.12);
    woodDoors(k, F, X + x, py + plat, 2.2, 4.6, { col: "#5a4632", z: -0.16 });
  }
  landmarkDoor(k, F, b, X, -0.35, py + plat);
  const lp = F.p(X, py + plat + 4, -2.5);
  k.lights.push({ x: lp[0], y: lp[1], z: lp[2], r: 6, color: "#ffe2b8" });
  // ---- atrium: a long glass vault with white ribs and black-mullioned ends
  const V0 = -46, V1 = 47, T0 = 34, T1 = 67.5, vs = top + 0.6, rise = 4.6, N = 10;
  mass(k, box(V0, V1, T0, T1), wing - 1, vs, "plain", "#e7e7e3");
  const vy = (f: number) => vs + rise * Math.sin(Math.PI * (0.12 + 0.76 * f)) - rise * Math.sin(Math.PI * 0.12);
  for (let i = 0; i < N; i++) {
    const a = i / N, c = (i + 1) / N, ta = T0 + (T1 - T0) * a, tc = T0 + (T1 - T0) * c;
    const q = (s: number, t: number, y: number): V3 => [P(s, t)[0], y, P(s, t)[1]];
    k.g.shingle.setCol("#8fa9c4").quadOut(q(V0, ta, vy(a)), q(V1, ta, vy(a)), q(V1, tc, vy(c)), q(V0, tc, vy(c)), 0, 1, 0, [0, ta / 4, 24, ta / 4, 24, tc / 4, 0, tc / 4]);
    const rib = k.g.plain.setCol("#eef0f0");
    for (let m = 0; m <= 18; m++) {
      const s = V0 + ((V1 - V0) * m) / 18;
      rib.quadOut(q(s - 0.3, ta, vy(a) + 0.16), q(s + 0.3, ta, vy(a) + 0.16), q(s + 0.3, tc, vy(c) + 0.16), q(s - 0.3, tc, vy(c) + 0.16), 0, 1, 0);
    }
    for (const [s, n] of [[V0, -1], [V1, 1]] as const)
      k.g.dark.setCol("#2b3a46").quadOut(q(s, ta, vs - 5), q(s, tc, vs - 5), q(s, tc, vy(c)), q(s, ta, vy(a)), u[0] * n, 0, u[1] * n);
  }
  for (const e of [V0, V1]) {
    const E = wallAt(P(e, T0), P(e, T1), P(0, 50));
    for (let x = 0; x <= E.L; x += 1.5) E.F.box(k.g.plain.setCol("#23282c"), x, vs - 5, -0.08, 0.14, vy(Math.min(1, x / E.L)) - vs + 5, 0.16);
    E.F.box(k.g.plain.setCol("#f2f2ef"), E.L / 2, vs + rise * 0.02, -0.1, E.L + 0.6, 0.5, 0.2);
  }
  // Breuer's long bar behind it, and the lift towers at its ends
  const bar = box(-46, 47, 68, 86);
  mass(k, bar, wing - 1, lo + 25.4, "plain", "#e2dfd6");
  flat(k, bar, lo + 25.2, 0.5, "#d8d5cb", "#a0968c", "plain");
  for (const [s0, s1] of [[-61, -51], [47.5, 58]]) for (const [t0, t1] of [[71, 77], [79, 85]]) {
    const r = box(s0, s1, t0, t1);
    mass(k, r, wing - 1, lo + 30, "ashlar", "#e8ddc6");
    flat(k, r, lo + 29.7, 0.5, "#e8ddc6", "#8f8d86", "plain");
  }
  // north entrance: Breuer's concrete canopy over dark glass
  const g1 = k.world.heightAt(-298, -618);
  const Nf = new Frame(-298, 0, -611, 0);
  Nf.box(k.g.dark.setCol("#2d3b46"), 0, g1 - 2.5, -0.6, 16, 6.9, 1.2);
  Nf.box(k.g.ashlar.setCol("#bdbab3"), 0, g1 + 4.8, -6, 26, 1.5, 12);
  colBox(k, Nf, 0, -6, 26, 12, g1 + 4.8, g1 + 6.3);
  nameAt(k, Nf, "CLEVELAND MUSEUM OF ART", 0, g1 + 5.5, -12.06, 11, 0.8, "#3c3a36", "#bdbab3", false, 0.7);
  k.lights.push({ x: -298, y: g1 + 4.2, z: -615, r: 5, color: "#ffe6c0" });
}

export function allen(k: Kit, b: Building) {
  const O = b.poly, g0 = groundRange(k.world, O).lo, LS = "#ece5d6", TR = "#f6f1e6", top = g0 + 15.6;
  mass(k, O, g0 - 1.5, top, "ashlar", LS);
  massCol(k, O, g0 - 1.5, top + 1);
  course(k, O, g0 - 1.5, g0 + 0.9, 0.18, "#d8cfbd");
  course(k, O, g0 + 4.3, g0 + 4.75, 0.2, TR);
  course(k, O, g0 + 11.2, g0 + 11.5, 0.14, TR);
  course(k, O, top - 1.3, top - 0.9, 0.35, TR);
  course(k, O, top - 0.9, top - 0.45, 0.75, TR);
  course(k, O, top - 0.45, top - 0.1, 0.95, "#fbf8f0");
  flat(k, O, top - 0.1, 0.95, LS, "#c9c6be");
  // penthouse
  const c: XZ = [(O[0][0] + O[2][0]) / 2, (O[0][1] + O[2][1]) / 2], pent = O.map((p): XZ => [c[0] + (p[0] - c[0]) * 0.5, c[1] + (p[1] - c[1]) * 0.6]);
  mass(k, pent, top - 0.2, top + 3.2, "plain", "#d9d6cd");
  flat(k, pent, top + 3.1, 0.3, "#d9d6cd", "#c9c6be", "plain");
  edges(O, (F, L, a, d) => {
    const n = L > 33 ? 7 : 5, door = Math.hypot((a[0] + d[0]) / 2 + 41.2, (a[1] + d[1]) / 2 + 201.3) < 5;
    for (let i = 0; i < n; i++) {
      const x = 2.4 + ((L - 4.8) * (i + 0.5)) / n, main = door && i === n >> 1;
      // a tall hooded window on brackets, a small square one above, a square one in the base
      win(k, F, x, g0 + 5.5, 1.75, 4.2, { trim: TR, tw: 0.3, sill: TR, frame: "#3f4a46", cols: 2, rows: 4 });
      F.box(k.g.ashlar.setCol(TR), x, g0 + 10.05, -0.3, 2.9, 0.32, 0.6);
      for (const s of [-1, 1]) F.box(k.g.ashlar.setCol(TR), x + s * 1.2, g0 + 9.4, -0.2, 0.3, 0.68, 0.4);
      win(k, F, x, g0 + 12.1, 1.35, 1.6, { trim: TR, tw: 0.2, sill: TR, frame: "#3f4a46", cols: 2, rows: 2 });
      if (!main) win(k, F, x, g0 + 1.5, 1.4, 1.9, { trim: TR, tw: 0.16, sill: TR, frame: "#3f4a46", cols: 2, rows: 2 });
    }
    if (door) {
      const y = realDoor(k, b, -41.2, -201.3, g0 + 0.5), x = (-41.2 - a[0]) * F.c - (-201.3 - a[1]) * F.s;
      glassDoors(k, F, x, y, 2, { w: 1, h: 2.4, transom: 0.6, frame: "#3b352c", z: -0.12 });
      for (const s of [-1, 1]) F.box(k.g.ashlar.setCol(TR), x + s * 1.75, g0 - 0.6, -0.25, 0.6, y + 3.5 - g0 + 0.6, 0.5);
      F.box(k.g.ashlar.setCol(TR), x, y + 3.3, -0.4, 4.6, 0.6, 0.9);
      nameAt(k, F, "ALLEN MEMORIAL MEDICAL LIBRARY", x, g0 + 4.0 < y + 3.4 ? y + 4.25 : g0 + 4.02, -0.24, 6.4, 0.42, "#6a6150", TR);
    }
  });
}
