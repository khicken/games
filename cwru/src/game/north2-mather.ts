// Mather Quad: Clark Hall, Florence Harkness Memorial Chapel, Guilford House, Haydn Hall, Mather House and the Flora
// Stone Mather Memorial Building. Footprints are the real outlines; each hall is worked out in its own grid
// (s along the hall, t across it). What is measured and what is guessed: memory/cwru-buildings-north.md.
import type { Building, XZ } from "./contracts";
import { Frame } from "./buildings-geo";
import { groundRange, type Kit, type MatKey } from "./buildings-kit";
import { positive } from "./buildings-shape";
import { buildDoor, doorsOf } from "./doors";
import { colBox, column } from "./landmarks-kit";
import { buttress, chimney, course, dormer, flat, lights, mass, massCol, merlons, nameAt, roofAB, slab, wallAt, win, woodDoors, type Wall, type WinOpt } from "./north2-kit";

type Grid = (s: number, t: number) => XZ;
/** Grid with its origin at o and s running along the (normalised) direction d; t runs to the left of it, seen from above
 *  with north up ((dz, -dx): for a hall running south-east, t points north-east). */
const grid = (o: XZ, d: XZ): Grid => {
  const l = Math.hypot(d[0], d[1]), x = d[0] / l, z = d[1] / l;
  return (s, t) => [o[0] + x * s + z * t, o[1] + z * s - x * t];
};
const box = (P: Grid, s0: number, s1: number, t0: number, t1: number): XZ[] => [P(s0, t0), P(s1, t0), P(s1, t1), P(s0, t1)];
const wx = (W: Wall, p: XZ) => (p[0] - W.a[0]) * W.F.c - (p[1] - W.a[1]) * W.F.s;
/** Register the real entrance nearest (x, z) (steps and landing included) without drawing a leaf: sill height, or dflt. */
export function realDoor(k: Kit, b: Building, x: number, z: number, dflt: number) {
  let best = 6, hit = null;
  for (const d of doorsOf(k.world, b)) {
    const l = Math.hypot(d.x - x, d.z - z);
    if (l < best) (best = l), (hit = d);
  }
  return hit ? buildDoor(k, b, hit, { look: false }).y : dflt;
}
const center = (r: XZ[]): XZ => [r.reduce((a, p) => a + p[0], 0) / r.length, r.reduce((a, p) => a + p[1], 0) / r.length];
const RED = "#d9a08f", GOTH = "brick" as MatKey;

interface Row { y: number; h: number; n?: number; w?: number; transom?: boolean; arch?: "pointed" | "round" | "seg" }
interface Bays { trim: string; frame: string; every?: number; pad?: number; skip?: (x: number, row: number) => boolean; n?: number }
/** Rows of mullioned windows along a wall. */
function bays(k: Kit, W: Wall, g0: number, rows: Row[], o: Bays) {
  const pad = o.pad ?? 1.2, len = W.L - pad * 2;
  if (len < 1.6) return;
  const n = o.n ?? Math.max(1, Math.round(len / (o.every ?? 4)));
  for (let i = 0; i < n; i++) {
    const x = pad + (len * (i + 0.5)) / n;
    rows.forEach((r, j) => {
      if (o.skip?.(x, j)) return;
      lights(k, W.F, x, g0 + r.y, r.n ?? 2, r.w ?? 0.75, r.h, { trim: o.trim, frame: o.frame, transom: r.transom, arch: r.arch });
    });
  }
}
/** The same along every side of a ring longer than `min`. */
function ringBays(k: Kit, ring: XZ[], g0: number, rows: Row[], o: Bays, min = 4, skipEdge: (a: XZ, b: XZ) => boolean = () => false) {
  const r = positive(ring);
  for (let i = 0; i < r.length; i++) {
    const a = r[i], b = r[(i + 1) % r.length];
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) < min || skipEdge(a, b)) continue;
    // frame of edge a -> b of a positive ring faces out already
    const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz);
    bays(k, { F: new Frame(a[0], 0, a[1], Math.atan2(-dz, dx)), L, a, b }, g0, rows, o);
  }
}
function ringMerlons(k: Kit, ring: XZ[], y: number, col: string, min = 3) {
  const r = positive(ring);
  for (let i = 0; i < r.length; i++) {
    const a = r[i], b = r[(i + 1) % r.length], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz);
    if (L >= min) merlons(k, new Frame(a[0], 0, a[1], Math.atan2(-dz, dx)), 0.2, L - 0.2, y, col, { w: 0.9, gap: 0.8, h: 0.75 });
  }
}
const ngon = (c: XZ, r: number, n = 8): XZ[] => Array.from({ length: n }, (_, i) => [c[0] + r * Math.cos(((i + 0.5) * 2 * Math.PI) / n), c[1] + r * Math.sin(((i + 0.5) * 2 * Math.PI) / n)] as XZ);
/** Octagonal stone or brick turret with a battlemented head. */
function turret(k: Kit, c: XZ, r: number, y0: number, y1: number, mat: MatKey, col: string, cap: string) {
  const o = ngon(c, r);
  mass(k, o, y0, y1, mat, col);
  course(k, o, y1 - 1.5, y1 - 1.2, 0.16, cap);
  course(k, o, y1 - 0.15, y1 + 0.1, 0.12, cap);
  flat(k, o, y1 - 0.3, 0, cap);
  for (let i = 0; i < 8; i += 1) {
    const a = ((i + 0.5) * Math.PI) / 4;
    k.g.ashlar.setCol(cap).box(c[0] + Math.cos(a) * (r - 0.15), y1, c[1] + Math.sin(a) * (r - 0.15), 0.6, 0.75, 0.6, -a);
  }
}

// ------------------------------------------------------------------------------------------------
// Clark Hall (1892): red brick and pale stone, big grey slate roofs, the arched library window over the door.
// ------------------------------------------------------------------------------------------------
export function clark(k: Kit, b: Building) {
  const P = grid([47, -541.2], [0.73, 0.683]), g0 = groundRange(k.world, b.poly).lo, y = (h: number) => g0 + h;
  const ST = "#e6dcc6", FR = "#5c4a3c", SL = "#cfcac2", E = 10.6;
  const hall = [P(0, -1.8), P(10.1, -1.8), P(10.2, 8.6), P(11.6, 9.6), P(11.6, 12.6), P(10.5, 13.9), P(10.4, 19.4), P(0, 19.4)];
  const wing = box(P, -17.5, 0, 6.4, 18.1), front = box(P, -12.5, 0, -0.4, 6.4);
  for (const [r, e] of [[hall, E], [wing, E], [front, 8.4]] as const) {
    mass(k, r, g0 - 0.8, y(e), GOTH, RED);
    massCol(k, r, g0 - 0.8, y(e + 3));
    course(k, r, g0 - 0.8, y(1.3), 0.14, ST);
    course(k, r, y(5.1), y(5.35), 0.08, ST);
  }
  const roof = { col: SL, fascia: "#6b5b4d", wall: GOTH, wallCol: RED, cope: ST } as const;
  roofAB(k, P(5.05, -1.8), P(5.05, 19.4), 5.1, y(E), 7, { ...roof, e0: "cope", e1: "cope", copeUp: 0.6 });
  roofAB(k, P(-17.5, 12.25), P(2, 12.25), 5.9, y(E), 6.6, { ...roof, e0: "cope", e1: "open", copeUp: 0.5 });
  for (const s of [-9.4, -3.1]) roofAB(k, P(s, -0.4), P(s, 8), 3.1, y(8.4), 3.8, { ...roof, e0: "cope", e1: "open", copeUp: 0.35, ov: 0.1 });
  const inH = P(5, 9), inW = P(-8, 12), R2: Row[] = [{ y: 1.6, h: 2.6, transom: true }, { y: 6, h: 2.9, transom: true }];
  const o: Bays = { trim: ST, frame: FR };
  // the south-west gable: door, two rows of lights, the great arched window
  const G = wallAt(P(0, -1.8), P(10.1, -1.8), inH), gx = wx(G, [48.3, -537.4]);
  for (const x of [1.7, 8.2]) lights(k, G.F, x, y(1.6), 2, 0.7, 2.4, { trim: ST, frame: FR });
  woodDoors(k, G.F, gx, realDoor(k, b, 48.3, -537.4, y(0.2)), 1.8, 2.5, { arch: "round", trim: ST, tw: 0.5, col: "#4a3020", glass: true });
  nameAt(k, G.F, "CLARK HALL", gx, y(4.6), -0.16, 3.2, 0.4, "#5a4632", ST, true);
  lights(k, G.F, G.L / 2, y(5.7), 6, 0.72, 1.6, { trim: ST, frame: FR });
  win(k, G.F, G.L / 2, y(8.1), 5.6, 2.0, { arch: "round", trim: ST, tw: 0.45, hood: true, frame: ST, cols: 6, rows: 2 });
  for (const x of [G.L / 2 - 4.4, G.L / 2 + 4.4]) buttress(k, G.F, x, 0.7, 0.8, g0 - 0.5, y(8.6), ST);
  // south-east side: five tall window bays between brick buttresses, the polygonal bay with its own little roof
  const SE = wallAt(P(10.1, -1.8), P(10.2, 8.6), inH), SE2 = wallAt(P(10.5, 13.9), P(10.4, 19.4), inH);
  bays(k, SE, g0, R2, { ...o, n: 3 });
  bays(k, SE2, g0, R2, { ...o, n: 1 });
  for (let i = 0; i <= 3; i++) buttress(k, SE.F, 1.2 + ((SE.L - 2.4) * i) / 3, 0.6, 0.6, g0 - 0.5, y(9.2), RED, GOTH);
  for (const [p, q] of [[P(10.2, 8.6), P(11.6, 9.6)], [P(11.6, 9.6), P(11.6, 12.6)], [P(11.6, 12.6), P(10.5, 13.9)]] as const) {
    const W = wallAt(p, q, inH);
    for (const r of R2) lights(k, W.F, W.L / 2, g0 + r.y, W.L > 2.5 ? 2 : 1, 0.75, r.h, { trim: ST, frame: FR, transom: true });
  }
  roofAB(k, P(7, 11.1), P(11.8, 11.1), 2.2, y(E), 3.4, { ...roof, e0: "open", e1: "hip", hipRun: 2 });
  // the wing
  for (const [p, q] of [[P(-17.5, 18.1), P(0, 18.1)], [P(-17.5, 6.4), P(-17.5, 18.1)], [P(-17.5, 6.4), P(-12.5, 6.4)], [P(-12.5, -0.4), P(-12.5, 6.4)], [P(-12.5, -0.4), P(0, -0.4)], [P(0, 19.4), P(10.4, 19.4)]] as const)
    bays(k, wallAt(p, q, p[0] === P(0, 19.4)[0] ? inH : q[0] === P(0, -0.4)[0] || p[0] === P(-12.5, -0.4)[0] ? P(-6, 3) : inW), g0, [R2[0], { y: 5.9, h: 2 }], { ...o, every: 3.6 });
  const F = wallAt(P(-12.5, -0.4), P(0, -0.4), P(-6, 5));
  for (const s of [-9.4, -3.1]) lights(k, F.F, wx(F, P(s, -0.4)), y(8.7), 2, 0.6, 1.2, { trim: ST, frame: FR });
  const B = wallAt(P(-17.5, 6.4), P(0, 6.4), inW), BK = wallAt(P(-17.5, 18.1), P(0, 18.1), inW);
  for (const s of [-14.6, -6.2]) dormer(k, B.F, wx(B, P(s, 6.4)), 1.4, y(E + 1.2), 2.2, 1.3, 1.5, 4, { col: "#8b5a4a", roof: SL, hip: true, win: { w: 0.8, h: 1, n: 2, frame: "#e6e0d2" } });
  for (const s of [-13, -8, -3]) dormer(k, BK.F, wx(BK, P(s, 18.1)), 1.4, y(E + 1.2), 2.2, 1.3, 1.5, 4, { col: "#8b5a4a", roof: SL, hip: true, win: { w: 0.8, h: 1, n: 2, frame: "#e6e0d2" } });
  const c1 = P(-1.2, 8.4), c2 = P(2, 19);
  chimney(k, c1[0], c1[1], y(E), y(19.6), 1.5, 1.0, G.F.yaw, GOTH, RED, ST);
  chimney(k, c2[0], c2[1], y(E), y(18.8), 1.3, 0.9, G.F.yaw, GOTH, RED, ST);
}

// ------------------------------------------------------------------------------------------------
// Florence Harkness Memorial Chapel (1902): golden sandstone, one steep dark roof, lancets and buttresses.
// ------------------------------------------------------------------------------------------------
export function harkness(k: Kit, b: Building) {
  // s runs north-west from the east corner, t... the grid's t points north-east, so south-west is negative
  const P = grid([76.3, -579.1], [-0.72, -0.694]), Q: Grid = (s, v) => P(s, v); // v: toward the south-west
  const g0 = groundRange(k.world, b.poly).lo, y = (h: number) => g0 + h;
  const MAT = "limestone" as MatKey, ST = "#9d8b72", TR = "#b3a184", SL = "#8f8b86", COP = "#86b09c"; // compare sheet 07 (May 2026): weathered brown-grey rock-faced sandstone, dark slate roof
  const E = 8.4, RISE = 9.4, nave = box(Q, 7.6, 39.6, -0.6, 14), aisle = box(Q, 10, 35, -4.2, -0.6), narthex = box(Q, 0.2, 7.6, 0, 18.6), tower = box(Q, 6.6, 12.2, 17, 21.4), porch = box(Q, 12.2, 22, 14, 18.8), vestry = box(Q, 22, 31.5, 14, 17.4);
  for (const [r, e, ph] of [[nave, E, 0], [aisle, 4.2, 0.5], [narthex, 4.6, 0.6], [porch, 8.2, 0.7], [vestry, 4.4, 0.6]] as const) {
    mass(k, r, g0 - 0.8, y(e), MAT, ST);
    massCol(k, r, g0 - 0.8, y(e + (ph ? 0.6 : 5)));
    course(k, r, g0 - 0.8, y(0.9), 0.14, TR);
    if (ph) flat(k, r, y(e), ph, TR, "#a79c8a");
  }
  ringMerlons(k, porch, y(8.9), TR);
  roofAB(k, Q(7.6, 6.7), Q(39.6, 6.7), 7.4, y(E), RISE, { col: SL, fascia: TR, wall: MAT, wallCol: ST, cope: TR, e0: "cope", e1: "cope", copeUp: 0.7 });
  { // copper ridge
    const a = Q(8.4, 6.7), c = Q(38.8, 6.7), F = new Frame((a[0] + c[0]) / 2, 0, (a[1] + c[1]) / 2, Math.atan2(-(c[1] - a[1]), c[0] - a[0]));
    F.box(k.g.plain.setCol(COP), 0, y(E + RISE) - 0.12, 0, Math.hypot(c[0] - a[0], c[1] - a[1]), 0.3, 0.5);
  }
  // the square tower at the south corner: chimney-like, copper cap
  const th = 18.6;
  for (const c of [Q(9.4, 15.4), Q(38.4, 14)] as XZ[]) {
    const tall = c === Q(9.4, 15.4) ? th : th;
    const r = box(grid(c, [-0.72, -0.694]), -1.1, 1.1, -1.1, 1.1);
    mass(k, r, g0 - 0.8, y(tall - 3), MAT, ST);
    course(k, r, y(tall - 3.3), y(tall - 3), 0.25, TR);
    const o = ngon(c, 1.1);
    mass(k, o, y(tall - 3), y(tall), MAT, ST);
    course(k, o, y(tall), y(tall + 0.4), 0.2, COP, "plain");
    for (let i = 0; i < 8; i++) { const p = o[i], q = o[(i + 1) % 8]; k.g.plain.setCol(COP).triOut([p[0], y(tall + 0.4), p[1]], [q[0], y(tall + 0.4), q[1]], [c[0], y(tall + 1.7), c[1]], (p[0] + q[0]) / 2 - c[0], 0.6, (p[1] + q[1]) / 2 - c[1]); }
  }
  mass(k, tower, g0 - 0.8, y(9.4), MAT, ST);
  massCol(k, tower, g0 - 0.8, y(10));
  flat(k, tower, y(9.4), 0.4, TR, "#a79c8a");
  ringMerlons(k, tower, y(9.8), TR, 2);
  const st: WinOpt = { arch: "pointed", trim: TR, tw: 0.3, hood: true, tint: "#7f8aa0", frame: TR };
  const inN = Q(22, 7);
  const SE = wallAt(Q(7.6, -0.6), Q(7.6, 14), inN), m = wx(SE, Q(7.6, 6.7)); // gable toward Bellflower: three lancets
  for (const [d, h] of [[-1.5, 3.2], [0, 4], [1.5, 3.2]]) win(k, SE.F, m + d, y(7.6), 1.0, h, st);
  const NW = wallAt(Q(39.6, -0.6), Q(39.6, 14), inN), mw = wx(NW, Q(39.6, 6.7));
  for (const [d, h] of [[-2.2, 3], [0, 4.2], [2.2, 3]]) win(k, NW.F, mw + d, y(5.2), 1.4, h, st);
  const NE = wallAt(Q(7.6, -0.6), Q(39.6, -0.6), inN), NEa = wallAt(Q(10, -4.2), Q(35, -4.2), inN), SW = wallAt(Q(7.6, 14), Q(39.6, 14), inN), N = 6;
  for (let i = 0; i < N; i++) {
    const s = 12 + i * 4.15;
    win(k, NE.F, wx(NE, Q(s, -0.6)), y(4.9), 1.5, 2.2, { ...st, cols: 2 });
    lights(k, NEa.F, wx(NEa, Q(s, -4.2)), y(1.4), 2, 0.6, 1.7, { trim: TR, frame: "#5e5548" });
    buttress(k, NEa.F, wx(NEa, Q(s - 2.07, -4.2)), 0.8, 1.2, g0 - 0.6, y(4.6), TR);
    buttress(k, NE.F, wx(NE, Q(s - 2.07, -0.6)), 0.7, 1.0, y(3.5), y(8), TR);
    if (s > 22) win(k, SW.F, wx(SW, Q(s, 14)), y(4.9), 1.5, 2.2, { ...st, cols: 2 });
  }
  const PS = wallAt(Q(12.2, 18.8), Q(22, 18.8), Q(17, 16)), dx = Math.max(1.6, Math.min(PS.L - 1.6, wx(PS, [49.7, -577.7])));
  woodDoors(k, PS.F, dx, realDoor(k, b, 49.7, -577.7, y(0.2)), 2, 2.5, { arch: "pointed", rise: 1.3, trim: TR, tw: 0.5, col: "#4a2f1e" });
  win(k, PS.F, dx, y(5.2), 1.1, 1.6, st);
  nameAt(k, PS.F, "HARKNESS CHAPEL", dx, y(4.75), -0.14, 3, 0.36, "#5a4a30", TR);
  const NS = wallAt(Q(0.2, 0), Q(0.2, 18.6), Q(4, 9));
  for (const x of [3, 7, 11.6, 15.6]) lights(k, NS.F, x, y(1.5), 3, 0.6, 1.8, { trim: TR, frame: "#5e5548" });
}

// ------------------------------------------------------------------------------------------------
// Guilford House (1892): four storeys of cream brick, grey roof, a wide cross gable with a round window.
// ------------------------------------------------------------------------------------------------
export function guilford(k: Kit, b: Building) {
  const P = grid([-25.9, -519.5], [0.73, 0.684]), g0 = groundRange(k.world, b.poly).lo, y = (h: number) => g0 + h;
  const MAT = "buff" as MatKey, BR = "#fff1cf", WH = "#f1ece0", SL = "#c9c9cb", E = 11.6;
  const main = box(P, 0, 42.2, -0.2, 12.4), rear = box(P, 13.4, 27, 12.4, 17.6);
  for (const r of [main, rear]) {
    mass(k, r, g0 - 0.8, y(E), MAT, BR);
    massCol(k, r, g0 - 0.8, y(E + 3));
    course(k, r, g0 - 0.8, y(1.2), 0.12, "#cfc3a6");
    course(k, r, y(4.2), y(4.42), 0.08, "#e6d9b4");
    course(k, r, y(E - 0.5), y(E), 0.28, WH, "plain");
  }
  const roof = { col: SL, fascia: WH, wall: MAT, wallCol: BR, cope: "#d9cfb4" } as const;
  roofAB(k, P(0, 6.1), P(42.2, 6.1), 6.3, y(E), 5.4, { ...roof, e0: "cope", e1: "cope", copeUp: 0.4 });
  roofAB(k, P(18.5, -1.2), P(18.5, 8), 7.2, y(E), 4.7, { ...roof, e0: "gable", e1: "open" });
  roofAB(k, P(20.2, 17.6), P(20.2, 5), 6.9, y(E), 4.4, { ...roof, e0: "gable", e1: "open" });
  // the gabled middle stands a little forward
  const mid = box(P, 11.4, 25.6, -1.2, 0.2);
  mass(k, mid, g0 - 0.8, y(E), MAT, BR);
  massCol(k, mid, g0 - 0.8, y(E));
  course(k, mid, y(E - 0.5), y(E), 0.28, WH, "plain");
  const inM = P(20, 6), SW = wallAt(P(0, -0.2), P(42.2, -0.2), inM), MD = wallAt(P(11.4, -1.2), P(25.6, -1.2), inM);
  const w: WinOpt = { trim: undefined, sill: "#e6dcc0", lintel: "#e6d9b4", frame: "#f4f1e8", cols: 1, rows: 2 };
  const rowsAt = [1.5, 4.8, 7.6], hs = [1.9, 1.8, 1.8];
  const pair = (W: Wall, x: number, j: number) => { for (const d of [-0.62, 0.62]) win(k, W.F, x + d, y(rowsAt[j]), 0.9, hs[j], w); };
  for (let j = 0; j < 3; j++) {
    for (const s of [2.6, 9, 28.6, 34, 39.4]) if (!(j === 0 && s === 2.6)) pair(SW, wx(SW, P(s, -0.2)), j);
    for (const s of [13.6, 18.5, 23.4]) pair(MD, wx(MD, P(s, -1.2)), j);
  }
  for (const s of [15.6, 18.5, 21.4]) win(k, MD.F, wx(MD, P(s, -1.2)), y(10), 0.8, 1.3, w); // attic
  { // round window in the gable
    const x = wx(MD, P(18.5, -1.2)), c = y(13.6), F = MD.F, n = 14;
    for (let i = 0; i < n; i++) {
      const a = (i * 2 * Math.PI) / n, a2 = ((i + 1) * 2 * Math.PI) / n, q = (r: number, t: number, z: number) => F.p(x + Math.cos(t) * r, c + Math.sin(t) * r, z);
      k.g.dark.setCol("#36424c").triOut(q(0, 0, -0.06), q(0.75, a, -0.06), q(0.75, a2, -0.06), -F.s, 0, -F.c);
      k.g.plain.setCol(WH).quadOut(q(0.75, a, -0.09), q(0.75, a2, -0.09), q(1, a2, -0.09), q(1, a, -0.09), -F.s, 0, -F.c);
    }
  }
  // white bay window on the first floors, and the porch over the door near the north-west end
  for (const s of [6, 31.3]) {
    const x = wx(SW, P(s, -0.2)), F = SW.F;
    F.box(k.g.plain.setCol(WH), x, y(4.4), -0.6, 2.8, 5.4, 1.2);
    F.box(k.g.plain.setCol("#b9b9b9"), x, y(9.8), -0.65, 3.1, 0.35, 1.4);
    for (const h of [5, 7.6]) for (const d of [-0.85, 0, 0.85]) { slab(k.g.dark.setCol("#36424c"), F, x + d - 0.35, x + d + 0.35, y(h), y(h + 1.6), 0.02, -1.2); }
  }
  {
    const x = wx(SW, [-24.2, -517.8]), F = SW.F;
    F.box(k.g.plain.setCol(WH), x, y(3.5), -1.1, 4.4, 0.5, 2.4);
    F.box(k.g.plain.setCol("#b9b9b9"), x, y(4), -1.1, 4.7, 0.16, 2.7);
    for (const d of [-1.9, 1.9]) column(k, F, x + d, -2.0, g0 - 0.4, 3.9, 0.17, WH, 10);
    nameAt(k, F, "GUILFORD HOUSE", x, y(3.75), -2.34, 3.4, 0.34, "#33415a", WH);
  }
  for (const s of [5.2, 29.6, 34.2, 38.8]) dormer(k, SW.F, wx(SW, P(s, -0.2)), 1.3, y(E + 0.9), 1.7, 1.5, 1.1, 4, { col: WH, roof: SL, trim: WH, win: { w: 0.9, h: 1.2, frame: "#f4f1e8", cols: 2, rows: 2 } });
  // the quad side (north-east), the two ends, the rear wing
  const rr: [Wall, number][] = [[wallAt(P(0, 12.4), P(13.4, 12.4), inM), 4], [wallAt(P(27, 12.4), P(42.2, 12.4), inM), 4], [wallAt(P(0, -0.2), P(0, 12.4), inM), 3], [wallAt(P(42.2, -0.2), P(42.2, 12.4), inM), 3], [wallAt(P(13.4, 17.6), P(27, 17.6), inM), 4], [wallAt(P(13.4, 12.4), P(13.4, 17.6), P(20, 15)), 1], [wallAt(P(27, 12.4), P(27, 17.6), P(20, 15)), 1]];
  for (const [W, n] of rr) for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) pair(W, (W.L * (i + 0.5)) / n, j);
  const NE = wallAt(P(0, 12.4), P(42.2, 12.4), inM);
  for (const s of [5, 31, 37]) dormer(k, NE.F, wx(NE, P(s, 12.4)), 1.3, y(E + 0.9), 1.7, 1.5, 1.1, 4, { col: WH, roof: SL, trim: WH, win: { w: 0.9, h: 1.2, frame: "#f4f1e8", cols: 2, rows: 2 } });
  // columned porch on the rear wing, toward the quad
  {
    const W = wallAt(P(13.4, 17.6), P(27, 17.6), inM), x = wx(W, [-2.5, -521.7] as XZ), F = W.F, xx = Math.max(3, Math.min(W.L - 3, x));
    F.box(k.g.plain.setCol(WH), xx, y(3.4), -1.4, 6, 0.6, 2.8);
    for (const d of [-2.6, -0.9, 0.9, 2.6]) column(k, F, xx + d, -2.5, g0 - 0.4, 3.8, 0.17, WH, 10);
  }
  for (const [s, t] of [[7, 8], [12, 4.5], [26.5, 8.5], [40.5, 6]] as const) { const c = P(s, t); chimney(k, c[0], c[1], y(E), y(18.4), 1.3, 0.8, SW.F.yaw, GOTH, "#e0b3a2", "#cfc3a6"); }
  { // roof vent turret
    const c = P(22.5, 6.1), o = ngon(c, 0.9);
    mass(k, o, y(E + 5), y(E + 6.4), "plain", WH);
    for (let i = 0; i < 8; i++) { const p = o[i], q = o[(i + 1) % 8]; k.g.plain.setCol("#8d9295").triOut([p[0], y(E + 6.4), p[1]], [q[0], y(E + 6.4), q[1]], [c[0], y(E + 7.8), c[1]], (p[0] + q[0]) / 2 - c[0], 0.6, (p[1] + q[1]) / 2 - c[1]); }
  }
}

// ------------------------------------------------------------------------------------------------
// Haydn Hall (1902): red brick, four storeys, battlements, a taller middle bay between octagonal turrets.
// ------------------------------------------------------------------------------------------------
export function haydn(k: Kit, b: Building) {
  const P = grid([22.7, -502.8], [0.69, -0.723]), g0 = groundRange(k.world, b.poly).lo, y = (h: number) => g0 + h;
  // this grid's t points north-west, so the building lies at negative t
  const ST = "#e6dcc6", FR = "#e9e6dc", H = 13.4, L = 33.6, Wd = -13.2;
  const main = box(P, 0, L, Wd, 0), bay = box(P, 12.6, 21, Wd - 0.5, 0.5);
  for (const [r, h] of [[main, H], [bay, H + 1.8]] as const) {
    mass(k, r, g0 - 0.8, y(h), GOTH, RED);
    massCol(k, r, g0 - 0.8, y(h));
    course(k, r, g0 - 0.8, y(1.4), 0.14, ST);
    for (const c of [4.7, 8, 11.3]) course(k, r, y(c), y(c + 0.28), 0.1, ST);
    flat(k, r, y(h), 0.6, ST, "#b7b4ae");
    ringMerlons(k, r, y(h + 0.6), ST);
  }
  for (const [s0, s1] of [[1.2, 11.6], [22, 32.4]]) roofAB(k, P(s0, Wd / 2), P(s1, Wd / 2), 5.2, y(H + 0.1), 2.2, { col: "#c9c9cb", e0: "hip", e1: "hip", hipRun: 5, ov: 0.1 });
  for (const t of [0.5, Wd - 0.5]) for (const s of [12.8, 20.8]) turret(k, P(s, t), 0.95, g0 - 0.8, y(H + 3), GOTH, RED, ST);
  const inH = P(16, Wd / 2), rows: Row[] = [{ y: 1.9, h: 2 }, { y: 5.4, h: 1.9 }, { y: 8.7, h: 1.9 }, { y: 11.9, h: 1 }];
  const o: Bays = { trim: ST, frame: FR, pad: 0.8 };
  for (const t of [0, Wd]) {
    for (const [s0, s1] of [[0, 12], [21.6, L]]) bays(k, wallAt(P(s0, t), P(s1, t), inH), g0, rows, { ...o, n: 3 });
    bays(k, wallAt(P(14, t ? t - 0.5 : 0.5), P(19.6, t ? t - 0.5 : 0.5), inH), g0, rows, { ...o, n: 1 });
  }
  const EN = wallAt(P(L, 0), P(L, Wd), inH), dx = Math.max(2, Math.min(EN.L - 2, wx(EN, [53.5, -519.5])));
  bays(k, EN, g0, rows, { ...o, n: 3, skip: (x, j) => j === 0 && Math.abs(x - dx) < 2 });
  bays(k, wallAt(P(0, 0), P(0, Wd), inH), g0, rows, { ...o, n: 3 });
  woodDoors(k, EN.F, dx, realDoor(k, b, 53.5, -519.5, y(0.2)), 2, 2.5, { arch: "round", trim: ST, tw: 0.5, col: "#4a3020", glass: true });
  nameAt(k, EN.F, "HAYDN HALL", dx, y(4.86), -0.16, 3.2, 0.36, "#5a4632", ST);
}

// ------------------------------------------------------------------------------------------------
// Mather House (1913): Tudor brick. The south-east half has the steep tiled roof, the rest a flat one.
// ------------------------------------------------------------------------------------------------
export function matherHouse(k: Kit, b: Building) {
  const P = grid([-0.7, -445.9], [0.714, 0.7]), g0 = groundRange(k.world, b.poly).lo, y = (h: number) => g0 + h;
  const ST = "#d9ccb2", FR = "#e8e2d2", E = 9.2, M = 20.5, L = 43, Wd = 11.4, TILE = "#b98e74";
  const se = box(P, M, L, 0, Wd), nw = box(P, 0, M, 0, Wd), porch = box(P, L, L + 3.6, 3.1, 8.1);
  for (const [r, h] of [[se, E], [nw, E + 1]] as const) {
    mass(k, r, g0 - 0.8, y(h), GOTH, RED);
    massCol(k, r, g0 - 0.8, y(h + 1));
    course(k, r, g0 - 0.8, y(0.9), 0.12, ST);
    course(k, r, y(6.2), y(6.4), 0.08, ST);
  }
  flat(k, nw, y(E + 1), 0.8, ST, "#8f8d8a");
  roofAB(k, P(M, Wd / 2), P(L, Wd / 2), Wd / 2 + 0.1, y(E), 7.6, { col: TILE, fascia: "#4d3b2f", wall: GOTH, wallCol: RED, cope: ST, e0: "cope", e1: "cope", copeUp: 0.7 });
  mass(k, porch, g0 - 0.6, y(3.9), "limestone", "#efe2c6");
  massCol(k, porch, g0 - 0.6, y(4.4));
  flat(k, porch, y(3.9), 0.6, ST);
  const inH = P(L / 2, Wd / 2), rows: Row[] = [{ y: 1.3, h: 1.9, n: 3, w: 0.62, transom: true }, { y: 4.3, h: 1.6, n: 2, w: 0.7 }, { y: 7, h: 1.5, n: 2, w: 0.7 }];
  const o: Bays = { trim: ST, frame: FR, every: 4.2 };
  const SW = wallAt(P(0, 0), P(L, 0), inH), NE = wallAt(P(0, Wd), P(L, Wd), inH), SE = wallAt(P(L, 0), P(L, Wd), inH), dx = wx(NE, [23.1, -438.5]);
  bays(k, SW, g0, rows, o);
  bays(k, NE, g0, rows, { ...o, skip: (x, j) => j === 0 && Math.abs(x - dx) < 2.2 });
  bays(k, wallAt(P(0, 0), P(0, Wd), inH), g0, rows, { ...o, n: 2 });
  bays(k, SE, g0, [rows[1], rows[2]], { ...o, n: 2 });
  lights(k, SE.F, SE.L / 2, y(10.6), 2, 0.7, 1.6, { trim: ST, frame: FR });
  woodDoors(k, NE.F, dx, realDoor(k, b, 23.1, -438.5, y(0.15)), 1.9, 2.3, { arch: "seg", rise: 0.5, trim: ST, tw: 0.5, col: "#4a3122" });
  slab(k.g.ashlar.setCol(ST), NE.F, dx - 2, dx + 2, y(3.6), y(4.1), 0.3);
  nameAt(k, NE.F, "MATHER HOUSE", dx, y(3.85), -0.32, 3, 0.34, "#4a3b2a", ST);
  const PW = wallAt(P(L + 3.6, 3.1), P(L + 3.6, 8.1), inH);
  woodDoors(k, PW.F, PW.L / 2, y(0.2), 1.6, 2.1, { arch: "pointed", rise: 0.9, trim: ST, col: "#4a3122" });
  for (const [W, t] of [[SW, 0], [NE, Wd]] as const) {
    for (const s of [24, 27.4, 34.6, 38]) dormer(k, W.F, wx(W, P(s, t)), 1.5, y(E + 1.6), 1.5, 1.0, 0.9, 3.4, { col: "#7a5c4a", roof: TILE, win: { w: 0.9, h: 0.8, frame: FR, cols: 2 } });
    dormer(k, W.F, wx(W, P(31, t)), 0, y(E - 0.4), 3.6, 1.7, 2.6, 6, { wall: GOTH, col: RED, roof: TILE, cope: ST, win: { w: 0.75, h: 1.4, n: 2, trim: ST, frame: FR } });
  }
  for (const [s, t] of [[M, 3], [M - 12, 9], [L - 1, 8.6]] as const) { const c = P(s, t); chimney(k, c[0], c[1], y(E), y(18), 1.6, 1.0, SW.F.yaw, GOTH, RED, ST); }
}

// ------------------------------------------------------------------------------------------------
// Flora Stone Mather Memorial Building (1912): dark brick trimmed in white stone, battlements, and the white stone
// tower with its octagonal turrets at the Bellflower and Ford corner.
// ------------------------------------------------------------------------------------------------
export function memorial(k: Kit, b: Building) {
  const v = b.poly, g0 = groundRange(k.world, v).lo, y = (h: number) => g0 + h;
  const ST = "#eee6d6", FR = "#e8e2d2", H = 11.2, TH = 15.2;
  const west = [v[3], v[4], v[5], v[6], v[7], v[8]], tower = [[76.4, -637.4], v[8], v[9], [95.4, -636.2]] as XZ[];
  const north = [[92, -636], v[30], v[29], v[24], v[21], v[20], v[16], v[13], v[12], v[11], v[10], v[9]] as XZ[];
  for (const [r, h] of [[west, H - 2.4], [north, H]] as const) {
    mass(k, r, g0 - 0.8, y(h), GOTH, "#cf9a90");
    course(k, r, g0 - 0.8, y(1.2), 0.14, ST);
    for (const c of h > 10 ? [4.4, 7.8] : [4.4]) course(k, r, y(c), y(c + 0.3), 0.1, ST);
    flat(k, r, y(h), 0.7, ST, "#cfcdc8");
    ringMerlons(k, r, y(h + 0.7), ST);
  }
  mass(k, tower, g0 - 0.8, y(TH), "limestone", "#fff6e4");
  course(k, tower, g0 - 0.8, y(1.2), 0.14, ST);
  for (const c of [5.2, 9.6, TH - 0.8]) course(k, tower, y(c), y(c + 0.3), 0.14, ST);
  flat(k, tower, y(TH), 0.6, ST, "#cfcdc8");
  ringMerlons(k, tower, y(TH + 0.6), ST);
  massCol(k, v, g0 - 0.8, y(H));
  for (const c of [[77.3, -637.2], [92, -637.6], [80.6, -616.3], [90.6, -616.2]] as XZ[]) turret(k, c, 1.7, g0 - 0.8, y(TH + 3.6), "limestone", "#fff6e4", ST);
  for (const c of [[87, -576.6], [126.2, -610], [121.2, -615]] as XZ[]) turret(k, c, 1.2, g0 - 0.8, y(H + 2.2), GOTH, "#cf9a90", ST);
  // the bay over the tower door (north) with its tiers of lights
  const NF = wallAt([77.3, -637.9], [92, -638.1], [85, -625]), c = NF.L / 2, F = NF.F;
  F.box(k.g.ashlar.setCol("#f2ead9"), c, y(4.9), -0.9, 4.6, TH - 5.6, 1.8);
  colBox(k, F, c, 0, 9, 0.6, g0, y(4));
  for (const h of [5.8, 9.9]) for (const d of [-1.45, -0.48, 0.48, 1.45]) slab(k.g.dark.setCol("#3a434b"), F, c + d - 0.36, c + d + 0.36, y(h), y(h + 2.4), 0.02, -1.8);
  woodDoors(k, F, c, y(0.2), 2.4, 2.6, { arch: "pointed", rise: 1.3, trim: ST, tw: 0.6, col: "#4a3122" });
  for (const d of [-4.6, 4.6]) for (const h of [1.8, 6, 10.4]) lights(k, F, c + d, y(h), 2, 0.6, 2, { trim: ST, frame: FR });
  const rows: Row[] = [{ y: 1.6, h: 2.1, transom: true }, { y: 5.2, h: 1.9 }, { y: 8.4, h: 1.8 }];
  ringBays(k, north, g0, rows, { trim: ST, frame: FR, every: 4.2 }, 6, (p, q) => (Math.abs(p[0] - 92) < 4 && q[1] < -630) || (q[0] < 93 && q[1] < -612 && p[1] < -612));
  ringBays(k, west, g0, rows.slice(0, 2), { trim: ST, frame: FR, every: 4.2 }, 6, (p, q) => (p[1] < -634 && q[1] > -616.5) || (q[1] < -634 && p[1] > -616.5));
  // court door of the west wing
  const W = wallAt(v[4], v[5], center(west)), x = wx(W, [64.3, -614.2]);
  nameAt(k, W.F, "MATHER MEMORIAL BUILDING", x, y(4.55), -0.18, 4.6, 0.34, "#5a4a36", ST);
}
