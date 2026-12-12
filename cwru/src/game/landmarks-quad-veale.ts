// Veale Center: massing from the 2019 LiDAR roof heights and the fall 2026 aerial, walls from Street View (MLK, May 2026)
// and Commons VealeCenter.jpg (entry court). Facts and guesses: memory/cwru-buildings-quad.md.
import type { Building, XZ } from "./contracts";
import { band, cap, walls, type Kit } from "./buildings-kit";
import type { V3 } from "./buildings-geo";
import { clean, offset, polyColliders, positive } from "./buildings-shape";
import { DOORS } from "./data/doors";
import { fit } from "./landmarks-kit";
import { entrance, localX, nearest, windowWall, type Skin } from "./landmarks-quad-halls";
import { bare, flatTop, letters, panel, wallAt, win, type Hole, type Wall } from "./landmarks-quad-kit";

const BRICK = "#d9b094", STONE = "#d6cbb6", WHITE = "#e9e9e5", GREEN = "#b1c9b4";

const plain: Skin = { g: "buff", col: BRICK, st: 4.6, y1: 0.6, bay: 0, w: 3, h: 2.3, cope: STONE, at: [146, 322] };
// the two storeys round the entry court: big white-grid windows, a stone band over each row
const court: Skin = { ...plain, bay: 4.4, w: 3.4, cols: 3, rows: 3, frame: WHITE, sill: STONE, belt: { col: STONE, h: 0.45, y: 2.3 } };
const back: Skin = { ...plain, bay: 8, w: 2.4, h: 1.5, y1: 1.2, cols: 2, rows: 1, frame: WHITE };
const arenaSkin: Skin = { ...plain, bay: 7.5, w: 3, h: 1.2, y1: 5, st: 20, cols: 3, rows: 1, frame: WHITE, belt: { col: STONE, h: 0.4, y: 1.2 }, base: { col: STONE, h: 0.7 } };

const GYM: XZ[] = [[112, 301.4], [118.9, 309.5], [113.8, 313.7], [136.8, 339.1], [145.1, 331.8], [143.6, 329.9], [149.4, 324.5], [151.1, 326.4], [159.5, 318.6], [163.5, 323.1], [169.1, 318.6], [194.5, 334.5], [184.1, 343.4], [186.1, 345.5], [181, 350.3], [178.7, 348.2], [174.9, 351.4], [164.5, 339.5], [143, 357.5], [126, 370.5], [123.2, 374.6], [120.3, 370.6], [117.1, 373.5], [77.7, 329.3], [79.5, 328], [78.1, 326.4]];
const POOL: XZ[] = [[94.5, 280.7], [62.1, 308.6], [78.1, 326.4], [112, 301.4]];
const EAST: XZ[] = [[157, 374], [163.3, 369], [165.5, 371.3], [171.1, 366.4], [169.1, 363.9], [178.7, 355.9], [174.9, 351.4], [164.5, 339.5], [143, 357.5]];
const LOW: XZ[] = [[125.2, 372.4], [145.4, 395.2], [162.4, 379.8], [157, 374], [143, 357.5], [126, 370.5]];
const ARENA: XZ[] = [[213.9, 239.2], [166.2, 316.4], [169.1, 318.6], [194.5, 334.5], [216.1, 337.1], [225.1, 322], [250.4, 281.4], [259.3, 266.9]];
const LEANTO: XZ[] = [[225.1, 322], [230.9, 325.3], [256.2, 285.4], [250.4, 281.4]];
const PROW: XZ[] = [[73.2, 332.7], [78.3, 328.4], [84, 335.4], [79.1, 339.4]]; // gravel-roofed box at the wall's foot, its corners from the Fall 2026 county aerial
const WELL: XZ[] = [[73.2, 332.7], [70.2, 329.5], [74.3, 326]]; // white screen round the chiller beside it

const mid = (w: Wall): XZ => [(w.a[0] + w.b[0]) / 2, (w.a[1] + w.b[1]) / 2];

/** The pool wing is its own building (Veale Natatorium, w1389656150): the same brick box, drawn under its own id. */
export function vealePool(k: Kit, b: Building) {
  const f = fit(k, b), q = k.world.heightAt(146, 322), top = q + 5.5, r = positive(clean(POOL)), doors = DOORS[b.id] ?? [];
  for (let i = 0; i < r.length; i++) windowWall(k, plain, wallAt(r[i], r[(i + 1) % r.length]), f.lo - 0.5, top, q, [], doors);
  flatTop(k, r, top, 0.6, STONE, { g: k.g.buff, col: BRICK });
  for (const c of polyColliders(r, undefined, f.lo - 1, top + 0.3, 0.8)) k.colliders.push(c);
}

export function veale(k: Kit, b: Building) {
  const f = fit(k, b), q = k.world.heightAt(146, 322), base = f.lo - 0.5, doors = DOORS[b.id] ?? [];
  const g = k.g.buff, brick = { g, col: BRICK }, S = k.g.ashlar, P = k.g.plain;
  const isMlk = (w: Wall) => Math.hypot(mid(w)[0] - 97.4, mid(w)[1] - 351.4) < 4;
  const isTower = (w: Wall) => Math.hypot(mid(w)[0] - 146.5, mid(w)[1] - 327.2) < 1;
  const block = (ring0: XZ[], top: number, skin: (w: Wall) => Skin | null, ph = 0.6) => {
    const r = positive(clean(ring0));
    for (let i = 0; i < r.length; i++) {
      const w = wallAt(r[i], r[(i + 1) % r.length]), s = skin(w);
      if (s) windowWall(k, s, w, base, top, q, [], doors);
    }
    if (ph) flatTop(k, r, top, ph, STONE, brick);
    for (const c of polyColliders(r, undefined, f.lo - 1, top + 0.3, 0.8)) k.colliders.push(c);
  };

  const inCourt = (w: Wall) => { const [x, z] = mid(w); return x > 120 && x < 168 && z < 331 && z > 314; };
  block(GYM, q + 8.9, (w) => (isMlk(w) || isTower(w) ? null : inCourt(w) ? court : mid(w)[0] > 170 && mid(w)[1] > 336 ? back : plain));
  block(EAST, q + 7.4, (w) => (mid(w)[0] > 158 ? back : plain));
  block(LOW, q + 1.7, () => plain);
  block(ARENA, q + 7.7, (w) => (w.L > 40 || mid(w)[1] < 260 ? arenaSkin : plain), 0);
  block(LEANTO, q + 5, () => plain, 0);

  // Entry tower: brick, two tall white-grid windows over the stone "VEALE CENTER" beam, a lantern storey, green hip roof.
  const w = nearest(f.outer, [146.6, 327.2]), { F, L } = w, T = q + 13.3, x = L / 2;
  const C = (lx: number, lz: number): XZ => { const v = F.p(lx, 0, lz); return [v[0], v[2]]; };
  const ring = positive([C(0, 0), C(L, 0), C(L, L), C(0, L)]);
  const ew = 5.8, dp = F.p(localX(w, [146.6, 327.2]), 0, -2.4), y = k.world.heightAt(dp[0], dp[2]) + 0.04;
  for (let i = 0; i < 4; i++) {
    const t = wallAt(ring[i], ring[(i + 1) % 4]), front = Math.abs(t.F.yaw - F.yaw) < 0.1, hs: Hole[] = [];
    for (const s of [-1, 1]) hs.push({ x0: L / 2 + s * 1.75 - 1.4, x1: L / 2 + s * 1.75 + 1.4, y0: q + 10.9, y1: q + 12.5 });
    const n = hs.length;
    if (front) for (const s of [-1, 1]) hs.push({ x0: L / 2 + s * 1.75 - 1.45, x1: L / 2 + s * 1.75 + 1.45, y0: q + 5, y1: q + 8.2 });
    const entry: Hole[] = front ? [{ x0: x - ew / 2, x1: x + ew / 2, y0: y, y1: y + 3 }] : [];
    panel(g.setCol(BRICK), t.F, 0, L, front ? base : q + 8, T, -0.06, [...hs, ...entry], 0.2);
    hs.forEach((h, j) => win(k, t.F, h, -0.06, { cols: 2, rows: j < n ? 2 : 4, frame: WHITE, depth: 0.2, t: 0.08, sill: STONE }));
    if (front) for (const [lx, lw] of [[L / 2, L - 1]]) t.F.box(S.setCol(STONE), lx, q + 8.25, -0.1, lw, 0.35, 0.14);
    for (const [yy, hh, out] of [[q + 9.9, 0.3, 0.2], [q + 10.2, 0.45, 0.45], [q + 12.6, 0.4, 0.16], [T - 0.3, 0.3, 0.3]] as const) t.F.box(S.setCol(STONE), L / 2, yy, -out / 2, L + out * 2, hh, out + 0.1);
  }
  entrance(k, b, { ...w }, x, y, { at: [146.6, 327.2], w: ew, h: 3, doors: 4, frame: WHITE });
  F.box(S.setCol(STONE), x, y + 3, -0.1, ew + 1, 0.95, 0.25);
  letters(k, F, "VEALE CENTER", x, y + 3.25, -0.23, 0.45, "#5b5750");
  const o = offset(ring, 0.75), apex: V3 = [(ring[0][0] + ring[2][0]) / 2, T + 2.2, (ring[0][1] + ring[2][1]) / 2], R = k.g.seam.setCol(GREEN);
  for (let i = 0; i < 4; i++) {
    const a = o[i], c = o[(i + 1) % 4];
    R.triOut([a[0], T, a[1]], [c[0], T, c[1]], apex, (a[0] + c[0]) / 2 - apex[0], 4, (a[1] + c[1]) / 2 - apex[2], [0, 0, L + 1.5, 0, L / 2, 5]);
  }
  cap(P.setCol("#6f8f80"), o, undefined, T, false);
  walls(P.setCol("#93a893"), o, T - 0.02, T + 0.2, 0, null);
  for (const c of polyColliders(ring, undefined, y + 3.2, T, 0.8)) k.colliders.push(c);

  // cream pyramid skylights over the lobby
  for (const [sx, sz] of [[157.9, 331.4], [153.4, 335.6], [148.5, 340]])
    for (let i = 0; i < 4; i++) {
      const c4: XZ[] = [0, 1, 2, 3].map((j) => { const a = F.yaw + Math.PI / 4 + (j * Math.PI) / 2; return [sx + Math.sin(a) * 3.2, sz + Math.cos(a) * 3.2]; });
      const a = c4[i], c = c4[(i + 1) % 4];
      P.setCol("#d9d3b8").triOut([a[0], q + 9, a[1]], [c[0], q + 9, c[1]], [sx, q + 10.7, sz], (a[0] + c[0]) / 2 - sx, 2, (a[1] + c[1]) / 2 - sz);
    }

  arenaRoof(k, q + 7.7);
  mlkSide(k, positive(clean(GYM)), isMlk, q, base);
}

/** The arena's long green standing-seam roof: a ridge with a gable standing on a hip skirt at each end. */
function arenaRoof(k: Kit, e: number) {
  const A = wallAt([213.9, 239.2], [166.2, 316.4]), ux = 0.852, uz = 0.524, vx = -0.526, vz = 0.851, G = k.g.seam;
  const p = (u: number, v: number, y: number): V3 => [A.a[0] + ux * u + vx * v, y, A.a[1] + uz * u + vz * v];
  const ga = e + 2.8, rd = e + 9.1, M = 26.6, S = 53.7;
  const dir = (u: number, v: number, up: number): [number, number, number] => [ux * u + vx * v, up, uz * u + vz * v];
  G.setCol(GREEN);
  const len = 74.5;
  G.quadOut(p(-0.4, 8.5, e), p(-0.4, 83, e), p(M, 83, rd), p(M, 8.5, rd), ...dir(-0.3, 0, 1), [0, 0, len, 0, len, 28.5, 0, 28.5]);
  G.quadOut(p(S, 8.5, e), p(S, 83, e), p(M, 83, rd), p(M, 8.5, rd), ...dir(0.3, 0, 1), [0, 0, len, 0, len, 28.5, 0, 28.5]);
  for (const [s, sv] of [[-0.4, -0.3], [S, 0.3]]) G.triOut(p(s, -0.4, e), p(s, 8.5, e), p(s < 0 ? 8 : 45.2, 8.5, ga), ...dir(sv, 0, 1), [0, 0, 8.9, 0, 8.9, 8.9]);
  G.quadOut(p(-0.4, -0.4, e), p(S, -0.4, e), p(45.2, 8.5, ga), p(8, 8.5, ga), ...dir(0, -0.3, 1), [0, 0, 54, 0, 45.6, 9.3, 8.4, 9.3]);
  // far end, its south corner cut off
  const t3 = (a: V3, b: V3, c: V3, d: [number, number, number]) => G.triOut(a, b, c, ...d, [0, 0, 20, 0, 10, 9]);
  t3(p(-0.4, 83, e), p(-0.4, 91.3, e), p(8, 83, ga), dir(-0.3, 0, 1));
  t3(p(8, 83, ga), p(-0.4, 91.3, e), p(33.4, 91.6, e), dir(0, 0.3, 1));
  t3(p(8, 83, ga), p(33.4, 91.6, e), p(45.2, 83, ga), dir(0, 0.3, 1));
  t3(p(45.2, 83, ga), p(33.4, 91.6, e), p(S, 83, e), dir(0.1, 0.3, 1));
  G.setCol("#a9b3a0");
  for (const [v, d] of [[8.5, -1], [83, 1]]) G.triOut(p(8, v, ga), p(45.2, v, ga), p(M, v, rd), ...dir(0, d, 0), [0, 0, 37, 0, 18.6, 6.3]);
  G.setCol(GREEN); // lean-to on the railway side
  G.quadOut(p(53.2, 16.3, e - 0.4), p(53.2, 64.8, e - 0.4), p(60.6, 64.8, e - 2.8), p(60.6, 16.3, e - 2.8), ...dir(0.3, 0, 1), [0, 8, 48, 8, 48, 0, 0, 0]);
  const r = positive(ARENA), o = offset(r, 0.45), f = k.g.plain.setCol("#93a893");
  walls(f, o, e - 0.35, e + 0.02, 0, null);
  band(f, r, o, e - 0.35, false);
}

/** MLK side: the tan concrete wall with its two white panel strips and the high blue-green windows, and the white glass prow. */
function mlkSide(k: Kit, gym: XZ[], isMlk: (w: Wall) => boolean, q: number, base: number) {
  const top = q + 8.9, P = k.g.plain;
  for (let i = 0; i < gym.length; i++) {
    const w = wallAt(gym[i], gym[(i + 1) % gym.length]);
    if (!isMlk(w)) continue;
    const { F, L } = w, far = localX(w, [117.1, 373.5]) > L / 2, at = (d: number) => (far ? d : L - d), gr = q - 9; // d metres from the white prow
    panel(P.setCol("#b5a792"), F, 0, L, base, top, 0);
    for (const yy of [gr + 0.7, gr + 4.3]) {
      F.box(P.setCol("#e3e2dc"), L / 2, yy, -0.06, L - 0.6, 2.1, 0.12);
      F.box(P.setCol("#c9c8c2"), L / 2, yy + 1, -0.1, L - 0.6, 0.08, 0.1);
      const n = 24;
      win(k, F, { x0: 0.3, x1: L - 0.3, y0: yy + 2.1, y1: yy + 3 }, -0.04, { cols: n, rows: 1, frame: "#6a7072", depth: 0.02, t: 0.06 });
    }
    const a = at(L * 0.42), c = at(L - 1);
    win(k, F, { x0: Math.min(a, c), x1: Math.max(a, c), y0: top - 2.6, y1: top - 0.5 }, -0.04, { cols: 16, rows: 2, frame: "#8fb7b4", depth: 0.02, t: 0.1 });
    for (let yy = gr + 8.2; yy < top; yy += 1.9) F.box(P.setCol("#a69882"), L / 2, yy, 0, L, 0.04, 0.03);
  }
  const r = positive(PROW), T = q + 3.3;
  for (let i = 0; i < 4; i++) {
    const w = wallAt(r[i], r[(i + 1) % 4]), n = Math.round(w.L / 1.2);
    panel(P.setCol("#dfe4e6"), w.F, 0, w.L, base, T, 0);
    for (let j = 0; j <= n; j++) w.F.box(k.g.steel.setCol("#b9c2c8"), (w.L * j) / n, base, -0.02, 0.06, T - base, 0.06);
    for (let yy = base + 1.5; yy < T; yy += 2) w.F.box(k.g.steel.setCol("#b9c2c8"), w.L / 2, yy, -0.02, w.L, 0.06, 0.06);
  }
  flatTop(k, r, T, 0.2, "#cfd5d8");
  for (const c of polyColliders(r, undefined, base, T, 0.6)) k.colliders.push(c);
  for (let i = 1; i < WELL.length; i++) {
    const w = wallAt(WELL[i - 1], WELL[i]), K = (lx: number, lz: number): XZ => { const v = w.F.p(lx, 0, lz); return [v[0], v[2]]; };
    w.F.box(P.setCol("#dfe4e6"), w.L / 2, base, 0, w.L, q - 6.2 - base, 0.2);
    for (const c of polyColliders(positive([K(0, -0.1), K(w.L, -0.1), K(w.L, 0.1), K(0, 0.1)]), undefined, base, q - 6.2, 0.4)) k.colliders.push(c);
  }
  wallAt([73, 330.3], [75, 328.6]).F.box(k.g.steel.setCol("#b9c2c8"), 1.3, base, 0, 2.2, q - 7.2 - base, 2);
}
