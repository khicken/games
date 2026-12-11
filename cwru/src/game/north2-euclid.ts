// Thwing Center and the Church of the Covenant (north side of Euclid Avenue).
import type { Building, XZ } from "./contracts";
import { Frame, type V3 } from "./buildings-geo";
import { groundRange, walls, type Kit } from "./buildings-kit";
import { colBox, colStrip, column, steps } from "./landmarks-kit";
import { brickFace, buttress, chimney, course, doorAt, dormer, face, flat, glassDoors, groundAt, lights, mass, massCol, merlons, nameAt, post, quoins, roofAB, slab, wallAt, win, winRow, woodDoors, type Wall, type WinOpt } from "./north2-kit";

const mid = (a: XZ, b: XZ): XZ => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
/** Distance along wall W of a world point. */
const wx = (W: Wall, p: XZ) => (p[0] - W.a[0]) * W.F.c - (p[1] - W.a[1]) * W.F.s;

// ------------------------------------------------------------------------------------------------
// Thwing Center: three buildings round a glass atrium. NE, the Excelsior Club (1898): deep red brick, white stone
// trim, three storeys, a coped cross gable on Euclid and a long gabled hall behind. SW, Hitchcock House: brick
// Tudor with steep slate gables. Between them the atrium (1980): white metal grid and saw-tooth skylights.
// ------------------------------------------------------------------------------------------------
export function thwing(k: Kit, b: Building) {
  // s = metres NW from the Excelsior's east corner along the Mather Quad side, t = metres SW from it
  const P = (s: number, t: number): XZ => [21.5 - 0.713 * s - 0.701 * t, -370.5 - 0.701 * s + 0.713 * t];
  const q = (s0: number, s1: number, t0: number, t1: number): XZ[] => [P(s0, t0), P(s1, t0), P(s1, t1), P(s0, t1)];
  const g0 = groundRange(k.world, b.poly).lo;
  const BR = "#d8a49a", MAT = "gothic" as const, WH = "#efe9da", SL = "#ddd0c0";
  const y = (h: number) => g0 + h;
  const eave = 12.9;

  // --- Excelsior Club -----------------------------------------------------------------------
  const exc = q(0, 8.3, 0, 19.4), body = q(8.3, 27.5, 0, 19.4), hall = q(27.5, 61.4, 0, 17);
  for (const r of [exc, body, hall]) {
    mass(k, r, g0 - 0.6, y(eave), MAT, BR);
    massCol(k, r, g0 - 0.6, y(eave + 3));
    course(k, r, g0 - 0.6, y(1.15), 0.14, "#ddd5c4");
    course(k, r, y(eave - 0.55), y(eave), 0.3, WH);
  }
  for (const r of [exc, body]) {
    course(k, r, y(6.15), y(6.5), 0.12, WH);
    course(k, r, y(10.35), y(10.6), 0.1, WH);
  }
  course(k, exc, y(eave), y(eave + 0.28), 0.5, "#7fae9c", "plain"); // copper gutter
  const inE: XZ = P(20, 9);
  const roof = { col: SL, fascia: WH, wall: MAT, wallCol: BR, cope: WH } as const;
  roofAB(k, P(4.15, 0), P(4.15, 19.4), 4.15, y(eave + 0.2), 6.3, { ...roof, e0: "cope", e1: "cope", copeUp: 0.7 });
  roofAB(k, P(5, 9.7), P(27.5, 9.7), 9.7, y(eave), 5.6, { ...roof, e0: "open", e1: "open" });
  roofAB(k, P(27.5, 0), P(27.5, 18.4), 3.6, y(eave), 5.4, { ...roof, e0: "cope", e1: "cope", copeUp: 0.5, ov: 0.1 });
  roofAB(k, P(27.5, 8.5), P(55, 8.5), 8.5, y(eave), 7.0, { ...roof, e0: "open", e1: "cope", copeUp: 0.7 });
  roofAB(k, P(55, 8.5), P(61.4, 8.5), 8.5, y(eave - 0.6), 6.4, { ...roof, e0: "open", e1: "cope", copeUp: 0.8 });

  const tall: WinOpt = { trim: WH, frame: "#e9e6dc", cols: 2, rows: 3, sill: WH, key: true };
  const arched: WinOpt = { ...tall, arch: "round", tw: 0.34 };
  // SE front (Euclid): three round-arched windows, five over, small attic windows under the cornice
  const SE = wallAt(P(0, 0), P(0, 19.4), inE);
  winRow(k, SE, 3, y(2.1), 1.75, 2.3, arched, 1.2, SE.L - 1.2);
  for (let i = 0; i < 5; i++) {
    const x = 1.2 + ((SE.L - 2.4) * (i + 0.5)) / 5;
    if (i % 2) win(k, SE.F, x, y(7.3), 0.95, 1.5, { ...tall, arch: "round", cols: 1, rows: 2 });
    else {
      win(k, SE.F, x, y(7.1), 1.4, 2.0, tall);
      slab(k.g.ashlar.setCol(WH), SE.F, x - 1.15, x + 1.15, y(9.42), y(9.62), 0.3);
    }
    slab(k.g.ashlar.setCol(WH), SE.F, x - 0.85, x + 0.85, y(6.72), y(6.92), i % 2 ? 0.75 : 0.25);
    win(k, SE.F, x, y(11.0), 1.0, 0.95, { trim: WH, frame: "#e9e6dc", cols: 2 });
  }
  quoins(k, SE.F, 0, 1, y(1.2), y(eave - 0.6), WH);
  quoins(k, SE.F, SE.L, -1, y(1.2), y(eave - 0.6), WH);
  // SW flank on the plaza, NE flank on the Mather Quad
  const SW = wallAt(P(0, 19.4), P(8.3, 19.4), inE);
  win(k, SW.F, SW.L / 2, y(2.1), 1.75, 2.3, arched);
  for (const f of [0.28, 0.72]) win(k, SW.F, SW.L * f, y(7.1), 1.3, 2.0, tall);
  for (const f of [0.28, 0.72]) win(k, SW.F, SW.L * f, y(11.0), 1.0, 0.95, { trim: WH, frame: "#e9e6dc", cols: 2 });
  quoins(k, SW.F, 0, 1, y(1.2), y(eave - 0.6), WH);
  quoins(k, SW.F, SW.L, -1, y(1.2), y(eave - 0.6), WH);
  const NE = wallAt(P(0, 0), P(61.4, 0), inE);
  const N = (s: number) => wx(NE, P(s, 0));
  for (const s of [2.4, 5.9, 11, 14.5, 18, 21.5]) {
    win(k, NE.F, N(s), y(2.1), 1.4, 2.2, arched);
    win(k, NE.F, N(s), y(7.1), 1.3, 2.0, tall);
    win(k, NE.F, N(s), y(11.0), 1.0, 0.95, { trim: WH, frame: "#e9e6dc", cols: 2 });
  }
  for (const s of [0, 8.3]) quoins(k, NE.F, N(s) + (s ? 0.35 : 0), N(1) > N(0) ? 1 : -1, y(1.2), y(eave - 0.6), WH);
  // the gabled pavilion with a stone oriel
  for (const s of [24.1, 30.9]) quoins(k, NE.F, N(s), -1, y(1.2), y(eave - 0.6), WH);
  lights(k, NE.F, N(27.5), y(13.2), 2, 0.75, 1.6, { trim: WH, frame: "#e9e6dc" });
  brickFace(k, "ashlar", WH, NE.F, N(27.5) - 2, N(27.5) + 2, y(6.2), y(10.6), -0.9);
  slab(k.g.ashlar.setCol(WH), NE.F, N(27.5) - 2, N(27.5) + 2, y(6.0), y(6.9), 0.9);
  slab(k.g.ashlar.setCol(WH), NE.F, N(27.5) - 2.1, N(27.5) + 2.1, y(9.9), y(10.6), 1.0);
  for (const d of [-1.3, 0, 1.3]) win(k, NE.F, N(27.5) + d, y(7.1), 1.05, 2.5, { frame: "#e9e6dc", rows: 2, z: -0.93 });
  for (const s of [34, 39, 44, 49]) {
    win(k, NE.F, N(s), y(6.6), 2.1, 3.6, { ...tall, cols: 3, rows: 3 });
    lights(k, NE.F, N(s), y(2.0), 2, 0.9, 1.7, { trim: WH, frame: "#e9e6dc" });
  }
  for (const s of [31.4, 36.5, 41.5, 46.5, 51.6]) buttress(k, NE.F, N(s), 0.9, 0.7, g0 - 0.5, y(10.2), BR, MAT);
  for (const s of [57, 59.5]) win(k, NE.F, N(s), y(7), 1.1, 2, tall);
  // raised side entrance on the Mather Quad, up steps from a terrace
  const dx = N(14.5) + 1.75 * (N(1) > N(0) ? 1 : -1);
  const gs = groundAt(k, NE.F, dx - 2, dx + 2, -2.5).lo;
  woodDoors(k, NE.F, dx, y(1.15), 1.9, 2.5, { arch: "round", trim: WH, col: "#4c2f22", glass: true });
  NE.F.box(k.g.ashlar.setCol(WH), dx, gs - 0.4, -0.8, 3.6, y(1.15) - gs + 0.4, 1.6);
  colStrip(k, NE.F, dx, -0.8, 3.6, 1.6, gs - 0.4, y(1.15));
  if (y(1.15) - gs > 0.2) steps(k, NE.F, dx, 3.2, -1.6 - Math.ceil((y(1.15) - gs) / 0.17) * 0.32, -1.6, gs, y(1.15), "#cfc8b8");
  doorAt(k, NE.F, b, dx, y(1.15));
  // hall side above the atrium and the blank north-west end
  const HW = wallAt(P(27.5, 17), P(61.4, 17), inE);
  for (const s of [33, 38, 43]) win(k, HW.F, wx(HW, P(s, 17)), y(8.2), 2.1, 2.6, { ...tall, cols: 3, rows: 2 });
  const NW = wallAt(P(61.4, 0), P(61.4, 17), inE);
  for (const f of [0.3, 0.7]) win(k, NW.F, NW.L * f, y(8), 0.9, 1.6, tall);
  win(k, NW.F, NW.L / 2, y(14.2), 0.9, 1.5, { ...tall, arch: "round" });
  const yaw = NE.F.yaw;
  const chim = (s: number, t: number, y0: number, y1: number, w: number, d: number) => { const p = P(s, t); chimney(k, p[0], p[1], y(y0), y(y1), w, d, yaw, MAT, BR); };
  chim(52.5, 17.4, -0.5, 19.5, 2.2, 1.3);
  chim(11, 2.5, eave, eave + 5, 1.2, 0.9);
  chim(11, 16.9, eave, eave + 5, 1.2, 0.9);
  chim(21, 16.5, eave, eave + 5.5, 1.2, 0.9);

  // --- Hitchcock House ----------------------------------------------------------------------
  const HE = 7.4, HB = "#e4b3a2";
  const hit = q(4.8, 31.5, 33, 45.5), wingF = q(13, 20, 45.5, 48.6), wingB = q(25.5, 31.5, 45.5, 48.4);
  for (const r of [hit, wingF, wingB]) {
    mass(k, r, g0 - 0.6, y(HE), MAT, HB);
    massCol(k, r, g0 - 0.6, y(HE + 4));
    course(k, r, g0 - 0.6, y(0.9), 0.12, "#cbbfa8");
    course(k, r, y(3.85), y(4.05), 0.08, "#d9ccb2");
  }
  const tud = { col: SL, fascia: "#4d3b2f", wall: MAT, wallCol: HB, cope: "#d9ccb2" } as const;
  roofAB(k, P(4.8, 39.8), P(31.5, 39.8), 5.8, y(HE), 6.6, { ...tud, e0: "cope", e1: "cope", copeUp: 0.4 });
  for (const [s, t1] of [[16.5, 48.6], [28.5, 48.4]] as const) roofAB(k, P(s, t1), P(s, 39.8), 3.2, y(HE), 5.2, { ...tud, e0: "cope", e1: "open", copeUp: 0.35, ov: 0.1 });
  const inH: XZ = P(21, 40);
  const HN = wallAt(P(4.8, 33), P(31.5, 33), inH); // toward the atrium: two brick gables and two dormers
  for (const s of [8.5, 14.5, 19]) dormer(k, HN.F, wx(HN, P(s, 33)), 0, y(HE - 0.5), 3.6, 1.9, 2.4, 6, { wall: MAT, col: HB, roof: SL, cope: "#d9ccb2", win: { w: 0.8, h: 1.3, n: 2, trim: "#d9ccb2", frame: "#e8e2d2" } });
  for (const s of [24, 28]) dormer(k, HN.F, wx(HN, P(s, 33)), 1.2, y(HE + 0.8), 2.0, 1.5, 1.4, 4, { col: "#e6e0d2", roof: SL, trim: "#f0ece2", win: { w: 1.1, h: 1.1, frame: "#e8e2d2", cols: 2 } });
  for (const s of [7, 10, 13.2, 17.4, 21.6, 25.8, 29.6]) lights(k, HN.F, wx(HN, P(s, 33)), y(5), 2, 0.7, 1.5, { trim: "#d9ccb2", frame: "#e8e2d2" });
  const HF = wallAt(P(4.8, 33), P(4.8, 45.5), inH); // gable end on Euclid: chimney up the middle
  for (const f of [0.22, 0.78]) {
    lights(k, HF.F, HF.L * f, y(1.4), 3, 0.62, 1.7, { trim: "#d9ccb2", frame: "#e8e2d2", transom: true });
    lights(k, HF.F, HF.L * f, y(4.9), 2, 0.7, 1.6, { trim: "#d9ccb2", frame: "#e8e2d2" });
  }
  win(k, HF.F, HF.L * 0.5 + 1.9, y(9.1), 0.7, 1.4, { trim: "#d9ccb2", frame: "#e8e2d2", arch: "round" });
  chim(4.7, 39.8, -0.4, 16.5, 1.0, 1.9);
  chim(22, 41.4, HE + 4, 17, 1.6, 1.0);
  chim(30, 37.5, HE + 3, 16.2, 1.6, 1.0);
  const HS = wallAt(P(4.8, 45.5), P(31.5, 45.5), inH);
  for (const s of [10.2, 22, 23.8]) for (const h of [1.5, 4.9]) lights(k, HS.F, wx(HS, P(s, 45.5)), y(h), 2, 0.65, 1.6, { trim: "#d9ccb2", frame: "#e8e2d2" });
  for (const [s, t] of [[16.5, 48.6], [28.5, 48.4]] as const) {
    const G = wallAt(P(s - 3.2, t), P(s + 3.2, t), inH);
    for (const h of [1.4, 4.9]) lights(k, G.F, G.L / 2, y(h), 4, 0.66, 1.7, { trim: "#d9ccb2", frame: "#e8e2d2", transom: h < 2 });
    lights(k, G.F, G.L / 2, y(HE + 1.1), 2, 0.6, 1.3, { trim: "#d9ccb2", frame: "#e8e2d2" });
  }
  // low stone porch at the south corner
  const por = q(4.6, 8.6, 43.5, 48.4);
  mass(k, por, g0 - 0.6, y(3.6), "greystone", "#e8dcc4");
  massCol(k, por, g0 - 0.6, y(3.8));
  flat(k, por, y(3.6), 0.5, "#d9ccb2");
  const PO = wallAt(P(4.6, 43.5), P(4.6, 48.4), inH);
  woodDoors(k, PO.F, PO.L / 2, y(0.25), 1.5, 2.2, { arch: "pointed", rise: 0.8, trim: "#d9ccb2", col: "#4a3122" });

  // --- atrium and low west block ------------------------------------------------------------
  const WHT = "#f1f0ec", METAL = "#e6e8e8";
  const glass = (ring: XZ[], y0: number, y1: number) => {
    walls(k.g.dark.setCol("#4a5a64"), ring, y0, y1, 0, null);
  };
  // glazed front: white grid, three bays of different heights between the brick wings
  const bays: [number, number, number, number][] = [[11.7, 19.4, 24.6, 8.2], [11.7, 24.6, 29.4, 9.6], [13.5, 29.4, 33, 6.6]];
  for (const [s, t0, t1, h] of bays) {
    const r = q(s, 50, t0, t1);
    glass(r, g0 - 0.3, y(h - 1.1));
    walls(k.g.plain.setCol(WHT), r, y(h - 1.1), y(h), 0, null);
    flat(k, r, y(h), 0, WHT, "#e9e9e6");
    massCol(k, r, g0 - 0.4, y(h));
    const W = wallAt(P(s, t0), P(s, t1), P(s + 5, (t0 + t1) / 2)), g = k.g.plain.setCol(METAL);
    const n = Math.round(W.L / 1.2), rows = Math.round((h - 1.1) / 0.95);
    for (let i = 0; i <= n; i++) slab(g, W.F, (W.L * i) / n - 0.06, (W.L * i) / n + 0.06, g0, y(h - 1.1), 0.12);
    for (let i = 1; i <= rows; i++) slab(g, W.F, 0, W.L, g0 + ((h - 1.1) * i) / rows - 0.06, g0 + ((h - 1.1) * i) / rows + 0.06, 0.12);
    // saw-tooth monitor along the roof: glass on the SW slope, white back
    const c = (t0 + t1) / 2, s1 = t0 < 20 ? 50 : t0 < 25 ? 46 : 40;
    const M = new Frame(...([P(s + 0.5, c)[0], 0, P(s + 0.5, c)[1]] as V3), NE.F.yaw);
    void M;
    const A = P(s + 0.4, c + 1.2), B = P(s1, c + 1.2), C = P(s1, c - 0.6), D = P(s + 0.4, c - 0.6);
    const yy = y(h), up = 1.7;
    const v = (p: XZ, e: number): V3 => [p[0], yy + e, p[1]];
    k.g.dark.setCol("#3c4c57").quadOut(v(A, 0), v(B, 0), v(C, up), v(D, up), -0.701, 0.7, 0.713);
    k.g.plain.setCol(WHT).quadOut(v(D, 0), v(C, 0), v(C, up), v(D, up), 0.701, 0, -0.713);
    k.g.plain.triOut(v(A, 0), v(D, 0), v(D, up), 0.713, 0, 0.701);
    k.g.plain.triOut(v(B, 0), v(C, 0), v(C, up), -0.713, 0, -0.701);
    const nb = Math.round((s1 - s) / 1.6);
    for (let i = 0; i <= nb; i++) {
      const s2 = s + 0.4 + ((s1 - s - 0.4) * i) / nb;
      const a0 = P(s2 - 0.07, c + 1.2), a1 = P(s2 + 0.07, c + 1.2), d0 = P(s2 - 0.07, c - 0.6), d1 = P(s2 + 0.07, c - 0.6);
      k.g.plain.quadOut(v(a0, 0.04), v(a1, 0.04), v(d1, up + 0.04), v(d0, up + 0.04), -0.701, 0.7, 0.713);
    }
  }
  // white flat-roofed block to the west, brick below metal window bands
  const west: XZ[] = [P(31.5, 33), P(31.5, 45.5), [-37.2, -361.2], [-50.8, -374.5], [-54.6, -374.7], [-59, -377.6], [-56.7, -385], [-53.4, -381.4], [-39.3, -394.6], [-35.4, -398.1], P(54, 17), P(50, 17), P(50, 33)];
  mass(k, west, g0 - 0.6, y(6.2), MAT, HB);
  massCol(k, west, g0 - 0.6, y(6.4));
  flat(k, west, y(6.2), 0.45, "#eeeeea", "#f4f4f2", "plain");
  for (const [a, c] of [[[-37.2, -361.2], [-50.8, -374.5]], [[-53.4, -381.4], [-39.3, -394.6]]] as [XZ, XZ][]) {
    const W = wallAt(a, c, [-42, -378]);
    for (const h of [1.2, 4.0]) {
      face(k.g.dark.setCol("#35454f"), W.F, 1, W.L - 1, y(h), y(h + 1.6), -0.04);
      const g = k.g.plain.setCol("#7c8a94");
      slab(g, W.F, 0.9, W.L - 0.9, y(h + 1.6), y(h + 1.85), 0.1);
      slab(g, W.F, 0.9, W.L - 0.9, y(h - 0.2), y(h), 0.1);
      for (let x = 1; x <= W.L - 0.9; x += 1.45) slab(g, W.F, x - 0.04, x + 0.04, y(h), y(h + 1.6), 0.08);
    }
  }
  // rear door to the Veale walk
  const R = wallAt([-53.4, -381.4], [-39.3, -394.6], [-42, -378]);
  const gr = groundAt(k, R.F, R.L - 7, R.L - 3).hi;
  glassDoors(k, R.F, R.L - 5, gr + 0.06, 4, { transom: 0.5, z: -0.1 });
  R.F.box(k.g.plain.setCol("#7c8a94"), R.L - 5, gr + 3.1, -1.0, 5.4, 0.25, 2.2);
  doorAt(k, R.F, b, R.L - 5, gr + 0.06);

  // --- main entrance: limestone portico in front of the glass ---------------------------------
  const F = wallAt(P(11.7, 19.4), P(11.7, 33), P(20, 26));
  const X = wx(F, P(11.7, 23.6)), gm = groundAt(k, F.F, X - 4, X + 4, -3).hi;
  glassDoors(k, F.F, X, gm + 0.05, 4, { transom: 0.7, z: -0.16, frame: "#e6e8e8" });
  for (const d of [-3.2, -1.25, 1.25, 3.2]) column(k, F.F, X + d, -3.0, gm - 0.1, 3.9, 0.26, "#e9e2d0", 10);
  F.F.box(k.g.ashlar.setCol("#e9e2d0"), X, gm + 3.8, -3.0, 7.6, 0.75, 0.9, 0);
  F.F.box(k.g.ashlar.setCol("#efe9da"), X, gm + 4.55, -3.0, 8.0, 0.22, 1.3, 0);
  F.F.box(k.g.plain.setCol(METAL), X, gm + 3.9, -1.5, 7.2, 0.18, 2.6, 0);
  nameAt(k, F.F, "THWING CENTER", X, gm + 4.18, -3.47, 5.4, 0.52, "#5a5140", "#e9e2d0");
  doorAt(k, F.F, b, X, gm + 0.05, 0, true);
  k.lights.push({ x: P(8, 24)[0], y: gm + 3.4, z: P(8, 24)[1], r: 3, color: "#ffe6bd" });
  // flagpole in the forecourt
  const fp = P(3.5, 29), fy = k.world.heightAt(fp[0], fp[1]);
  post(k, new Frame(fp[0], 0, fp[1], 0), 0, 0, fy, fy + 11, 0.13, "#d9dadb");
  void mid; void merlons; void colBox;
}

// ------------------------------------------------------------------------------------------------
// Church of the Covenant (1911, Cram, Goodhue & Ferguson): pale Indiana limestone Gothic. Two spired corner
// turrets flank the Euclid gable with its rose window; a 43 m bell tower stands between nave and parish house.
// ------------------------------------------------------------------------------------------------
export function covenant(k: Kit, b: Building) {
  // u = metres back from the Euclid front, v = metres NE from the front's west corner
  const P = (u: number, v: number): XZ => [69.7 - 0.714 * u + 0.7 * v, -433.9 - 0.7 * u - 0.714 * v];
  const q = (u0: number, u1: number, v0: number, v1: number): XZ[] => [P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1)];
  const g0 = groundRange(k.world, b.poly).lo, y = (h: number) => g0 + h;
  const MAT = "limestone" as const, ST = "#f6edda", TR = "#c4baa2", SL = "#e6d9c2", DOOR = "#7a3a2a";
  const body = (r: XZ[], h: number, up = 0) => {
    mass(k, r, g0 - 0.6, y(h), MAT, ST);
    massCol(k, r, g0 - 0.6, y(h + up));
    course(k, r, g0 - 0.6, y(1.1), 0.16, TR);
  };
  const roof = { col: SL, fascia: "#8d8778", wall: MAT, wallCol: ST, cope: TR } as const;
  const inN: XZ = P(20, 8), stained: WinOpt = { arch: "pointed", trim: TR, tw: 0.4, hood: true, tint: "#8f9cb0", frame: TR, sill: TR };

  // nave
  const EAVE = 14.2, RISE = 9;
  body(q(1.2, 45.8, 0.6, 15.9), EAVE, 5);
  roofAB(k, P(1.4, 8.25), P(45.8, 8.25), 7.65, y(EAVE), RISE, { ...roof, e0: "cope", e1: "cope", copeUp: 0.9 });
  for (const v of [0.6, 15.9]) {
    const W = wallAt(P(1.2, v), P(45.8, v), inN);
    const us = [8.2, 13, 17.8, 22.6], more = v > 8 ? [43.2] : [];
    slab(k.g.ashlar.setCol(TR), W.F, 0, W.L, y(EAVE - 0.6), y(EAVE), 0.22);
    for (const u of [...us, ...(v > 8 ? [] : [])]) {
      const x = wx(W, P(u, v));
      win(k, W.F, x, y(3.6), 2.7, 4.6, stained);
      for (const d of [-0.45, 0.45]) slab(k.g.ashlar.setCol(TR), W.F, x + d - 0.07, x + d + 0.07, y(3.6), y(8.4), 0.14);
      slab(k.g.ashlar.setCol(TR), W.F, x - 1.35, x + 1.35, y(8.1), y(8.24), 0.13);
    }
    for (const u of [5.8, 10.6, 15.4, 20.2, 25]) buttress(k, W.F, wx(W, P(u, v)), 1.15, 1.5, g0 - 0.6, y(12.4), ST, MAT);
    for (const u of more) win(k, W.F, wx(W, P(u, v)), y(5), 1.6, 4.2, stained);
  }
  // chancel gable with its rose, facing the Mather Quad
  const back = wallAt(P(45.8, 0.6), P(45.8, 15.9), inN);
  rose(k, back, back.L / 2, y(14.2), 2.7, TR);
  for (const d of [-6.8, 6.8]) buttress(k, back.F, back.L / 2 + d, 1.3, 1.3, g0 - 0.6, y(14.5), ST, MAT);
  for (const d of [-3.2, 0, 3.2]) win(k, back.F, back.L / 2 + d, y(3.4), 1.2, 3.2, stained);

  // Euclid front between the turrets
  const FR = wallAt(P(0.4, 0), P(0.4, 16.5), inN), c = FR.L / 2;
  for (const [v0, v1] of [[0, 4.2], [12.3, 16.5]] as const) {
    const T = q(-0.4, 4, v0, v1);
    body(T, 21.5);
    for (const h of [7.4, 13.4, 19.2]) course(k, T, y(h), y(h + 0.35), 0.16, TR);
    course(k, T, y(20.9), y(21.7), 0.28, TR);
    const ctr = P(1.8, (v0 + v1) / 2), TF = new Frame(ctr[0], 0, ctr[1], FR.F.yaw);
    // spire: eight-sided, with a gablet on each face and corner pinnacles
    spire(k, TF, 0, 0, y(21.6), 2.1, 8.6, ST, 8);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      TF.box(k.g.ashlar.setCol(ST), sx * 1.8, y(21.6), sz * 1.8, 0.7, 1.6, 0.7);
      spire(k, TF, sx * 1.8, sz * 1.8, y(23.2), 0.5, 1.8, ST, 4);
      // angle buttresses
      TF.box(k.g[MAT].setCol(ST), sx * 2.15, g0 - 0.6, sz * 2.15, 0.9, 13, 0.9);
      TF.box(k.g[MAT].setCol(ST), sx * 2.1, g0 + 12.4, sz * 2.1, 0.6, 7, 0.6);
    }
    for (let i = 0; i < 4; i++) {
      const W = new Frame(ctr[0], 0, ctr[1], FR.F.yaw + (i * Math.PI) / 2);
      win(k, W, 0, y(14.8), 0.75, 2.9, { arch: "pointed", trim: TR, z: -2.22 });
      win(k, W, 0, y(8.9), 0.55, 2.2, { arch: "pointed", trim: TR, z: -2.22 });
      if (i === 0) win(k, W, 0, y(3), 0.5, 1.8, { arch: "pointed", trim: TR, z: -2.22 });
    }
  }
  // the great arch: rose window over a gallery over the portal
  const bw = 3.9;
  brickFace(k, MAT, ST, FR.F, c - bw, c + bw, g0 - 0.5, y(EAVE + 3.4), 0.5);
  rose(k, { ...FR, F: new Frame(FR.F.ox - 0.0, 0, FR.F.oz, FR.F.yaw) }, c, y(15.4), 2.75, TR, 0.45);
  const A = k.g.ashlar.setCol(TR);
  for (let i = 0; i < 14; i++) {
    // deep arch ring
    const a0 = (Math.PI * i) / 14, a1 = (Math.PI * (i + 1)) / 14, R = 3.3, R2 = 3.95;
    const pt = (r: number, a: number, z: number) => FR.F.p(c - r * Math.cos(a), y(15.4) + r * Math.sin(a), z);
    A.quadOut(pt(R, a0, -0.25), pt(R, a1, -0.25), pt(R2, a1, -0.25), pt(R2, a0, -0.25), -FR.F.s, 0, -FR.F.c);
    A.quadOut(pt(R, a0, -0.25), pt(R, a1, -0.25), pt(R, a1, 0.45), pt(R, a0, 0.45), FR.F.c * Math.cos((a0 + a1) / 2), -Math.sin((a0 + a1) / 2), -FR.F.s * Math.cos((a0 + a1) / 2));
  }
  for (const s of [-1, 1]) slab(A, FR.F, c + s * 3.62 - 0.32, c + s * 3.62 + 0.32, y(11.3), y(15.4), 0.7, 0.45);
  slab(A, FR.F, c - bw, c + bw, y(10.4), y(11.3), 1.0, 0.45);
  slab(A, FR.F, c - bw, c + bw, y(8.2), y(8.6), 0.9, 0.45);
  for (let i = 0; i < 7; i++) win(k, FR.F, c - 3 + i, y(8.7), 0.6, 1.1, { arch: "pointed", trim: TR, tw: 0.16, z: 0.45 });
  // stepped gable over it
  const gx = FR.F;
  A.setCol(ST).triOut(gx.p(c - 4.2, y(17.2), 0.2), gx.p(c + 4.2, y(17.2), 0.2), gx.p(c, y(23.4), 0.2), -gx.s, 0, -gx.c);
  for (const s of [-1, 1]) A.setCol(TR).quadOut(gx.p(c + s * 4.4, y(17.2), 0), gx.p(c + s * 4.4, y(17.2), 0.8), gx.p(c, y(24), 0.8), gx.p(c, y(24), 0), gx.c * s, 1, -gx.s * s);
  // portal
  const gp = groundAt(k, FR.F, c - 4, c + 4, -2).hi, sill = Math.max(gp + 0.5, y(0.9));
  woodDoors(k, FR.F, c, sill, 2.7, 2.9, { arch: "pointed", rise: 2.1, col: DOOR, trim: TR, tw: 0.55, z: -0.2 });
  slab(A.setCol(TR), FR.F, c - 3.2, c - 1.9, g0 - 0.4, y(6.4), 0.9, 0.4);
  slab(A, FR.F, c + 1.9, c + 3.2, g0 - 0.4, y(6.4), 0.9, 0.4);
  slab(A, FR.F, c - 3.6, c + 3.6, y(7.5), y(8.2), 1.05, 0.45);
  const n = Math.ceil((sill - gp) / 0.17) + 1;
  FR.F.box(k.g.ashlar.setCol("#d9d1bf"), c, g0 - 0.4, -1.1, 5.4, sill - g0 + 0.4, 2.2);
  colStrip(k, FR.F, c, -1.1, 5.4, 2.2, g0 - 0.4, sill);
  steps(k, FR.F, c, 5.4, -2.2 - n * 0.34, -2.2, gp, sill, "#d9d1bf");
  doorAt(k, FR.F, b, c, sill, -0.4, true);
  nameAt(k, FR.F, "CHURCH OF THE COVENANT", c, y(7.85), -0.62, 6, 0.5, "#6a5f4a", "#e9dfc9");

  // south-west chapel and transept gable
  body(q(24.2, 36.6, -4.9, 0.6), 9.6, 0.6);
  flat(k, q(24.2, 36.6, -4.9, 0.6), y(9.6), 0.8, TR);
  const CH = wallAt(P(24.2, -4.9), P(36.6, -4.9), inN);
  for (const f of [0.17, 0.5, 0.83]) win(k, CH.F, CH.L * f, y(3.4), 1.9, 3.4, stained);
  for (const f of [0, 0.335, 0.665, 1]) buttress(k, CH.F, CH.L * f, 0.9, 1.0, g0 - 0.5, y(9), ST, MAT);
  body(q(36.6, 42.9, -1.3, 2), 12.6, 3);
  roofAB(k, P(39.75, -1.3), P(39.75, 8.2), 3.15, y(12.6), 4.6, { ...roof, e0: "cope", e1: "open", copeUp: 0.4, ov: 0.1 });
  const TG = wallAt(P(36.6, -1.3), P(42.9, -1.3), inN);
  win(k, TG.F, TG.L / 2, y(5), 2.2, 4.6, stained);
  // porch between nave and tower
  body(q(23.4, 29.3, 15.9, 21.4), 8.2, 0.6);
  flat(k, q(23.4, 29.3, 15.9, 21.4), y(8.2), 0.7, TR);
  body(q(29.3, 41.3, 15.9, 20), 9.5, 0.4);
  flat(k, q(29.3, 41.3, 15.9, 20), y(9.5), 0.7, TR);
  const PD = wallAt(P(23.4, 16.4), P(23.4, 21.4), P(27, 19));
  const gq = groundAt(k, PD.F, 1, 4, -1).hi + 0.12;
  woodDoors(k, PD.F, PD.L / 2, gq, 1.9, 2.2, { arch: "pointed", rise: 1.2, col: DOOR, trim: TR, z: -0.02 });
  doorAt(k, PD.F, b, PD.L / 2, gq);

  // bell tower, 43 m
  const tc = P(35.2, 24.8), S = 9.4, TF = new Frame(tc[0], 0, tc[1], FR.F.yaw);
  const hw = S / 2, top = 37.2;
  const ring = [[-hw, -hw], [hw, -hw], [hw, hw], [-hw, hw]].map(([x, z]) => { const p = TF.p(x, 0, z); return [p[0], p[2]] as XZ; });
  mass(k, ring, g0 - 0.6, y(top), MAT, ST);
  massCol(k, ring, g0 - 0.6, y(top + 2));
  course(k, ring, g0 - 0.6, y(1.6), 0.3, TR);
  for (const h of [9.6, 16.2, 22.4]) course(k, ring, y(h), y(h + 0.4), 0.2, TR);
  course(k, ring, y(top - 1.4), y(top - 0.6), 0.45, TR);
  flat(k, ring, y(top), 1.0, TR);
  for (let i = 0; i < 4; i++) {
    const W = new Frame(tc[0], 0, tc[1], FR.F.yaw + (i * Math.PI) / 2), z = -hw;
    for (const d of [-1.45, 1.45]) {
      // belfry lancets
      win(k, W, d, y(24.2), 1.35, 8.4, { arch: "pointed", trim: TR, tw: 0.32, hood: true, z, tint: "#4a4d52", rise: 1.5 });
      for (let r = 0; r < 13; r++) slab(k.g.ashlar.setCol("#b5ab98"), W, d - 0.66, d + 0.66, y(24.5 + r * 0.64), y(24.64 + r * 0.64), 0.12, z);
      win(k, W, d, y(17.6), 0.8, 2.9, { arch: "pointed", trim: TR, z });
      win(k, W, d, y(11), 0.8, 3.0, { arch: "pointed", trim: TR, z });
    }
    merlons(k, W, -hw + 0.8, hw - 0.8, y(top + 0.9), TR, { w: 0.9, gap: 0.7, h: 0.9, d: 0.45, z: z - 0.1 });
    // clasping corner buttresses, thinner as they rise
    for (const s of [-1, 1]) {
      slab(k.g[MAT].setCol(ST), W, s * (hw - 0.75) - 0.75, s * (hw - 0.75) + 0.75, g0 - 0.6, y(16.4), 1.1, z);
      slab(k.g[MAT].setCol(ST), W, s * (hw - 0.65) - 0.6, s * (hw - 0.65) + 0.6, y(16.4), y(24), 0.75, z);
      slab(k.g[MAT].setCol(ST), W, s * (hw - 0.6) - 0.5, s * (hw - 0.6) + 0.5, y(24), y(top - 0.6), 0.45, z);
    }
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    TF.box(k.g.ashlar.setCol(ST), sx * (hw - 0.2), y(top - 0.6), sz * (hw - 0.2), 1.5, 3.4, 1.5);
    spire(k, TF, sx * (hw - 0.2), sz * (hw - 0.2), y(top + 2.8), 1.0, 4.6, ST, 4);
  }

  // parish house
  const PE = 9.2, par = q(27.1, 44.9, 30.6, 68.6), inP: XZ = P(36, 50);
  body(q(29.3, 41.3, 20, 31), PE, 2);
  body(par, PE, 5);
  roofAB(k, P(36, 30.6), P(36, 68.6), 8.9, y(PE), 8.2, { ...roof, e0: "cope", e1: "hip", hipRun: 7 });
  roofAB(k, P(27.1, 34.6), P(36, 34.6), 4, y(PE), 6, { ...roof, e0: "cope", e1: "open", copeUp: 0.3, ov: 0.15 });
  roofAB(k, P(27.1, 64.4), P(36, 64.4), 4.2, y(PE), 6, { ...roof, e0: "cope", e1: "open", copeUp: 0.3, ov: 0.15 });
  body(q(44.9, 49.5, 33.7, 42.6), PE - 1, 3);
  roofAB(k, P(49.5, 38.1), P(36, 38.1), 4.45, y(PE - 1), 5.4, { ...roof, e0: "hip", e1: "open" });
  const PS = wallAt(P(27.1, 30.6), P(27.1, 68.6), inP), L2: WinOpt & { transom?: boolean } = { trim: TR, frame: "#6a675e" };
  for (const v of [32.8, 36.4, 41, 45, 49.4, 53.8, 58, 62.6, 66.2]) {
    const x = wx(PS, P(27.1, v));
    if (v > 45 && v < 58) lights(k, PS.F, x, y(6), 3, 0.62, 1.6, L2);
    else lights(k, PS.F, x, y(5.8), 2, 0.7, 1.8, { ...L2, arch: "pointed" });
    if (v !== 66.2) lights(k, PS.F, x, y(1.8), 3, 0.62, 1.9, { ...L2, transom: true });
  }
  dormer(k, PS.F, wx(PS, P(27.1, 49.4)), 0, y(PE - 0.4), 6.6, 1.6, 4.4, 8, { wall: MAT, col: ST, roof: SL, cope: TR, win: { w: 0.75, h: 1.2, n: 3, trim: TR } });
  for (const v of [34.6, 64.4]) win(k, PS.F, wx(PS, P(27.1, v)), y(PE + 0.5), 1.1, 1.9, { arch: "pointed", trim: TR, hood: true });
  const gd = groundAt(k, PS.F, wx(PS, P(27.1, 66.2)) - 1.5, wx(PS, P(27.1, 66.2)) + 1.5, -1).hi + 0.12;
  woodDoors(k, PS.F, wx(PS, P(27.1, 66.2)), gd, 1.7, 2.1, { arch: "pointed", rise: 1.0, col: DOOR, trim: TR });
  doorAt(k, PS.F, b, wx(PS, P(27.1, 66.2)), gd);
  const PN = wallAt(P(44.9, 42.6), P(44.9, 68.6), inP);
  winRow(k, PN, 7, y(1.8), 1.2, 1.9, { trim: TR, frame: "#6a675e", cols: 2 });
  winRow(k, PN, 7, y(5.6), 1.2, 1.8, { trim: TR, frame: "#6a675e", cols: 2 });
  for (const v of [49, 57]) dormer(k, PN.F, wx(PN, P(44.9, v)), 0.2, y(PE - 0.2), 4.2, 1.2, 3.2, 6, { wall: MAT, col: ST, roof: SL, win: { w: 0.8, h: 1.1, n: 2, trim: TR } });
  const PX = wallAt(P(27.1, 68.6), P(44.9, 68.6), inP);
  winRow(k, PX, 4, y(1.8), 1.3, 1.9, { trim: TR, frame: "#6a675e", cols: 2 });
  winRow(k, PX, 4, y(5.6), 1.3, 1.8, { trim: TR, frame: "#6a675e", cols: 2 });
  const ch = P(32.6, 42.5);
  chimney(k, ch[0], ch[1], y(PE), y(22.5), 2.6, 1.3, FR.F.yaw, MAT, ST, TR);
}

/** A stone spire on frame F at local (x, z), base half-width r. */
function spire(k: Kit, F: Frame, x: number, z: number, y0: number, r: number, h: number, col: string, n: number) {
  const g = k.g.ashlar.setCol(col);
  for (let i = 0; i < n; i++) {
    const a0 = ((i + 0.5) / n) * Math.PI * 2, a1 = ((i + 1.5) / n) * Math.PI * 2, R = r / Math.cos(Math.PI / n);
    const am = (a0 + a1) / 2, o = [Math.cos(am), Math.sin(am)];
    g.triOut(F.p(x + R * Math.cos(a0), y0, z + R * Math.sin(a0)), F.p(x + R * Math.cos(a1), y0, z + R * Math.sin(a1)), F.p(x, y0 + h, z), o[0] * F.c + o[1] * F.s, 0.3, -o[0] * F.s + o[1] * F.c, [0, 0, r, 0, r / 2, h]);
  }
  F.box(g, x, y0 + h - 0.35, z, 0.34, 0.5, 0.34);
}

/** Rose window: dark glass disc, stone rim, hub and spokes. */
function rose(k: Kit, W: { F: Frame }, x: number, yc: number, r: number, col: string, z = 0) {
  const F = W.F, N = 20, ox = -F.s, oz = -F.c, A = k.g.ashlar;
  const pt = (rr: number, a: number, zz: number) => F.p(x + rr * Math.cos(a), yc + rr * Math.sin(a), zz);
  for (let i = 0; i < N; i++) {
    const a0 = (i / N) * Math.PI * 2, a1 = ((i + 1) / N) * Math.PI * 2;
    k.g.window.setCol("#7f8fae").triOut(pt(0, 0, z - 0.03), pt(r, a0, z - 0.03), pt(r, a1, z - 0.03), ox, 0, oz, [0.13, 0.13, 0.13 + 0.1 * Math.cos(a0), 0.13 + 0.1 * Math.sin(a0), 0.13 + 0.1 * Math.cos(a1), 0.13 + 0.1 * Math.sin(a1)]);
    A.setCol(col).quadOut(pt(r, a0, z - 0.2), pt(r, a1, z - 0.2), pt(r + 0.42, a1, z - 0.2), pt(r + 0.42, a0, z - 0.2), ox, 0, oz);
    A.quadOut(pt(r + 0.42, a0, z - 0.2), pt(r + 0.42, a1, z - 0.2), pt(r + 0.42, a1, z), pt(r + 0.42, a0, z), Math.cos(a0) * F.c, Math.sin(a0), -Math.cos(a0) * F.s);
    A.quadOut(pt(r * 0.3, a0, z - 0.1), pt(r * 0.3, a1, z - 0.1), pt(r * 0.36, a1, z - 0.1), pt(r * 0.36, a0, z - 0.1), ox, 0, oz);
    A.quadOut(pt(r * 0.66, a0, z - 0.09), pt(r * 0.66, a1, z - 0.09), pt(r * 0.7, a1, z - 0.09), pt(r * 0.7, a0, z - 0.09), ox, 0, oz);
  }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2, d = 0.07, ca = Math.cos(a), sa = Math.sin(a);
    const s = (rr: number, e: number) => F.p(x + rr * ca - e * sa, yc + rr * sa + e * ca, z - 0.1);
    A.setCol(col).quadOut(s(r * 0.33, -d), s(r, -d), s(r, d), s(r * 0.33, d), ox, 0, oz);
  }
}
