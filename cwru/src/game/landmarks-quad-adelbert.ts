// Adelbert Hall (w. 1881), from photographs: rock-faced brown sandstone with dark red bands, three tall storeys under a
// grey slate roof, gabled stone dormers, corner pavilions with a two-storey bay and a balustrade, and the central tower
// with its pyramid roof over a columned porch lettered ADELBERT COLLEGE.
import type { Building, XZ } from "./contracts";
import { Frame, type V3 } from "./buildings-geo";
import { band, cap, walls, type Kit } from "./buildings-kit";
import { offset, polyColliders } from "./buildings-shape";
import { DOORS } from "./data/doors";
import { heroDoor } from "./doors";
import { landmarkDoor } from "./interiors-doors";
import { colBox, column, fit } from "./landmarks-kit";
import { localX, localZ } from "./landmarks-quad-halls";
import { doorLight, panel, textSign, wallAt, win, type Hole } from "./landmarks-quad-kit";

const STONE = "#cfbda4", TRIM = "#cbb591", RED = "#80594a", SLATE = "#e6d6bc", SASH = "#e6e2d8";
const SILL = [3, 8.3, 13.4], HIGH = [3.3, 3.2, 3];
const BANDS: [number, number][] = [[2.3, 0.3], [4.4, 0.22], [6.6, 0.3], [7.7, 0.3], [9.7, 0.22], [11.8, 0.3], [12.8, 0.3], [14.7, 0.22], [16.6, 0.3]];

export function adelbertHall(k: Kit, b: Building) {
  const f = fit(k, b), W = k.world, H = 18.6;
  // local x toward the north-west (viewer's left from the quad), z into the building, origin at the middle of the quad front
  const A = new Frame(-22.4, 0, -78.5, Math.atan2(0.684, -0.729));
  const Q = W.heightAt(-23.5, -75.5), base = f.lo - 0.5, E = Q + H;
  const g = k.g.stone, loc = (p: XZ) => [(p[0] - A.ox) * A.c - (p[1] - A.oz) * A.s, (p[0] - A.ox) * A.s + (p[1] - A.oz) * A.c];
  const doors = DOORS[b.id] ?? [];

  const face = (F: Frame, L: number, y0: number, y1: number, holes: Hole[], cols = 1) => {
    const hs = holes.filter((h) => h.y0 > y0 && h.y1 < y1);
    panel(g.setCol(STONE), F, 0, L, y0, y1, 0, hs, 0.28);
    for (const [y, h] of BANDS) if (Q + y > y0 && Q + y + h < y1) panel(k.g.ashlar.setCol(RED), F, 0, L, Q + y, Q + y + h, -0.025, hs, 0);
    for (const h of hs) win(k, F, h, 0, { cols, rows: h.y1 - h.y0 > 1.5 ? 2 : 1, frame: SASH, depth: 0.26, t: 0.07, sill: TRIM });
  };
  const rows = (xs: number[], w: number) => xs.flatMap((x) => SILL.map((s, r): Hole => ({ x0: x - w / 2, x1: x + w / 2, y0: Q + s, y1: Q + s + HIGH[r] })));

  const R = f.outer, n = R.length;
  const ls = R.map(loc);
  for (let i = 0; i < n; i++) {
    const w = wallAt(R[i], R[(i + 1) % n]), { F, L } = w, m = loc([(w.a[0] + w.b[0]) / 2, (w.a[1] + w.b[1]) / 2]);
    if (L < 0.05) continue;
    const fr = -F.s * -A.s + -F.c * -A.c; // how squarely the wall faces the quad
    const inBay = Math.abs(Math.abs(m[0]) - 15) < 2.9 && m[1] < -1.9;
    if (fr > 0.9 && L > 15) {
      const tx = localX(w, [A.ox, A.oz]);
      face(F, L, base, E, rows([tx - 8.1, tx - 6.7, tx - 5.3, tx + 5.3, tx + 6.7, tx + 8.1], 0.98));
    } else if (inBay) {
      // the bay: two storeys of wide paired windows
      const top = Q + 12.5, xs = fr > 0.9 ? [L / 2 - 0.85, L / 2 + 0.85] : [];
      face(F, L, base, top, rows(xs, 1.45));
      F.box(k.g.ashlar.setCol(TRIM), L / 2, top - 0.35, -0.1, L + 0.2, 0.4, 0.5);
      if (fr > 0.9) {
        F.box(k.g.ashlar.setCol(TRIM), L / 2, top + 0.85, 0.1, L, 0.18, 0.3);
        for (let x = 0.2; x < L; x += 0.34) F.box(k.g.ashlar.setCol(TRIM), x, top, 0.1, 0.15, 0.9, 0.15);
      }
    } else {
      const c = L < 2.2 ? 0 : Math.max(1, Math.floor((L - 0.6) / 2.75)), st = L / Math.max(1, c), xs = Array.from({ length: c }, (_, j) => st * (j + 0.5));
      const low: Hole[] = [];
      for (const x of xs) {
        const p = F.p(x, 0, -0.4), gr = W.heightAt(p[0], p[2]);
        if (Q + 0.7 > gr + 0.15 && !doors.some((d) => Math.abs(localZ(w, d)) < 2 && Math.abs(localX(w, d) - x) < 2.2)) low.push({ x0: x - 0.5, x1: x + 0.5, y0: Q + 0.7, y1: Q + 1.6 });
      }
      face(F, L, base, E, [...rows(xs, 1.1), ...low]);
    }
  }
  // pavilion wall behind each bay, third floor
  for (const sg of [-1, 1]) {
    const F = new Frame(...(A.p(sg * 14.9 - 3.1, 0, -1.9) as V3), A.yaw);
    face(F, 6.2, Q + 12.3, E, [{ x0: 1.85, x1: 2.95, y0: Q + 13.4, y1: Q + 16.4 }, { x0: 3.25, x1: 4.35, y0: Q + 13.4, y1: Q + 16.4 }]);
    k.g.ashlar.setCol(TRIM).quadOut(A.p(sg * 14.9 - 2.5, Q + 12.5, -3.1), A.p(sg * 14.9 + 2.5, Q + 12.5, -3.1), A.p(sg * 14.9 + 2.5, Q + 12.5, -1.9), A.p(sg * 14.9 - 2.5, Q + 12.5, -1.9), 0, 1, 0);
  }

  // --- cornice and gutter
  const eave = R.filter((_, i) => !(Math.abs(Math.abs(ls[i][0]) - 15) < 2.9 && ls[i][1] < -1.2 && Math.abs(Math.abs(ls[i][0]) - 15) < 2.8));
  const tg = k.g.ashlar;
  for (const [y0, y1, o] of [[E - 1.2, E - 0.9, 0.12], [E - 0.45, E, 0.4]] as const) {
    const out = offset(eave, o);
    walls(tg.setCol(TRIM), out, y0, y1, 0, null);
    band(tg, eave, out, y0, false);
    band(tg, eave, out, y1, true);
  }
  cap(k.g.roofFlat.setCol("#8b8780"), eave, undefined, E - 0.05);

  // --- slate roofs: a hip frustum over the middle, hips over every projection
  const sl = k.g.slate;
  const slope = (q: V3[], out: V3) => {
    sl.setCol(SLATE);
    const ox = out[0] - A.ox, oz = out[2] - A.oz, d = Math.hypot(q[1][0] - q[0][0], q[1][2] - q[0][2]), t = Math.hypot(q[2][0] - q[1][0], q[2][1] - q[1][1], q[2][2] - q[1][2]);
    if (q.length === 4) sl.quadOut(q[0], q[1], q[2], q[3], ox, 1.2, oz, [0, 0, d, 0, d, t, 0, t]);
    else sl.triOut(q[0], q[1], q[2], ox, 1.2, oz, [0, 0, d, 0, d / 2, t]);
  };
  const hip = (x0: number, x1: number, z0: number, z1: number, rise: number, run: number) => {
    const o = 0.45, a0 = x0 - o, a1 = x1 + o, c0 = z0 - o, c1 = z1 + o;
    const r = Math.min(run, (a1 - a0) / 2, (c1 - c0) / 2), P = (x: number, z: number, up = 0) => A.p(x, E + up, z);
    const t = [P(a0 + r, c0 + r, rise), P(a1 - r, c0 + r, rise), P(a1 - r, c1 - r, rise), P(a0 + r, c1 - r, rise)], e = [P(a0, c0), P(a1, c0), P(a1, c1), P(a0, c1)];
    const N: V3[] = [A.p(0, 0, -1), A.p(1, 0, 0), A.p(0, 0, 1), A.p(-1, 0, 0)];
    for (let i = 0; i < 4; i++) slope([e[i], e[(i + 1) % 4], t[(i + 1) % 4], t[i]], N[i]);
    k.g.roofFlat.setCol("#8b8780").quadOut(t[0], t[1], t[2], t[3], 0, 1, 0);
  };
  hip(-20.3, 20.3, 0, 26, 4.6, 6.5);
  for (const sg of [-1, 1]) hip(sg < 0 ? -20.4 : 9.9, sg < 0 ? -9.9 : 20.4, -2, 14, 4.4, 5.2);
  hip(-22.6, 22.4, 8.2, 16, 3.4, 3.9);
  hip(-8.6, 9.3, 20, 28.6, 4.5, 4.3);

  // --- gabled stone dormers: w wide, standing on the wall at local (x, z), facing yaw turn
  const dormer = (x: number, z: number, turn: number, w: number, wh: number, gh: number, back: number) => {
    const F = new Frame(...(A.p(x, 0, z) as V3), A.yaw + turn), hw = w / 2, y0 = E - 0.5, y1 = E + wh;
    const c = w > 5 ? [-1.9, 0, 1.9] : [-0.62, 0.62];
    const hs = c.map((m): Hole => ({ x0: m - 0.48, x1: m + 0.48, y0: E - 0.1, y1: E + wh - 0.35 }));
    panel(g.setCol(STONE), F, -hw, hw, y0, y1, -0.12, hs, 0.3);
    for (const h of hs) win(k, F, h, -0.12, { rows: 2, frame: SASH, depth: 0.28, t: 0.07, sill: TRIM });
    g.setCol(STONE).triOut(F.p(-hw, y1, -0.12), F.p(hw, y1, -0.12), F.p(0, y1 + gh, -0.12), -F.s, 0, -F.c, [0, 0, w, 0, hw, gh]);
    for (const s of [-1, 1]) {
      g.setCol(STONE, 0.94).quadOut(F.p(s * hw, y0, -0.12), F.p(s * hw, y0, back), F.p(s * hw, y1, back), F.p(s * hw, y1, -0.12), F.c * s, 0, -F.s * s, [0, 0, back, 0, back, y1 - y0, 0, y1 - y0]);
      const ed: V3[] = [F.p(s * (hw + 0.25), y1 - 0.15, -0.3), F.p(0, y1 + gh + 0.15, -0.3), F.p(0, y1 + gh + 0.15, back), F.p(s * (hw + 0.25), y1 - 0.15, back)];
      sl.setCol(SLATE).quadOut(ed[0], ed[1], ed[2], ed[3], F.c * s, 1, -F.s * s, [0, 0, 0, hw * 1.4, back, hw * 1.4, back, 0]);
      // stone coping on the gable
      tg.setCol(TRIM).quadOut(F.p(s * (hw + 0.25), y1 - 0.4, -0.32), F.p(s * (hw + 0.25), y1 - 0.12, -0.32), F.p(0, y1 + gh + 0.2, -0.32), F.p(0, y1 + gh - 0.12, -0.32), -F.s, 0, -F.c);
    }
  };
  for (const s of [-1, 1]) {
    dormer(s * 14.9, -1.9, 0, 3.9, 2.2, 2.1, 5);
    dormer(s * 6.7, 0, 0, 3.6, 2.2, 2, 5);
    dormer(s * 15, 26, Math.PI, 3.6, 2.2, 2, 5);
    dormer(s * 20.3, 3.4, -s * Math.PI / 2, 3.6, 2.2, 2, 5);
    dormer(s * 22.5, 12.1, -s * Math.PI / 2, 3.6, 2.2, 2, 5);
    dormer(s * 20.3, 21.2, -s * Math.PI / 2, 3.6, 2.2, 2, 5);
  }
  dormer(0.35, 28.6, Math.PI, 7.4, 3.4, 3.4, 6);
  for (const x of [-4.4, 5.1]) {
    A.box(g.setCol(STONE), x, E - 0.5, 28.2, 1.3, 5.4, 1.3);
    A.box(tg.setCol(TRIM), x, E + 4.9, 28.2, 1.6, 0.4, 1.6);
  }
  for (const x of [-13, 13]) {
    A.box(g.setCol(RED), x, E + 2, 13, 1.2, 5, 1.8);
    A.box(tg.setCol(TRIM), x, E + 7, 13, 1.5, 0.3, 2.1);
  }

  // --- the tower
  const hw = 3.5, zf = -2.9, T = Q + 26.4;
  const front = new Frame(...(A.p(0, 0, zf) as V3), A.yaw);
  const top: Hole[] = [-0.95, 0.95].flatMap((x) => [[18, 21], [21.8, 24.6]].map(([a, c]): Hole => ({ x0: x - 0.62, x1: x + 0.62, y0: Q + a, y1: Q + c })));
  const door: Hole = { x0: -1.5, x1: 1.5, y0: Q - 1, y1: Q + 4.5 };
  const tall: Hole[] = [{ x0: -1.6, x1: 1.6, y0: Q + 7.5, y1: Q + 11 }, { x0: -1.65, x1: 1.65, y0: Q + 12.9, y1: Q + 16.2 }];
  panel(g.setCol(STONE), front, -hw, hw, base, T, 0, [door, ...tall, ...top], 0.5);
  for (const h of tall) win(k, front, h, 0, { cols: 3, rows: 2, frame: SASH, depth: 0.45, sill: TRIM });
  for (const [y, h] of BANDS) if (y > 6.8) panel(tg.setCol(RED), front, -hw, hw, Q + y, Q + y + h, -0.025, tall, 0);
  for (let s = 0; s < 4; s++) {
    const c = A.p(0, 0, zf + hw), F = new Frame(c[0], 0, c[2], A.yaw + (s * Math.PI) / 2);
    if (s) panel(g.setCol(STONE), F, -hw, hw, s === 2 ? E : base, T, -hw, top, 0.4);
    for (const h of top) win(k, F, h, -hw, { rows: 2, frame: SASH, depth: 0.38, t: 0.08 });
    // clustered corner piers and the round hood over the top lights
    for (const x of [-2.9, 2.9]) F.box(g.setCol(STONE, 0.97), x, s === 2 ? E : Q + 6, -hw - 0.1, 1.15, T - (s === 2 ? E : Q + 6), 0.5);
    F.box(tg.setCol(TRIM), 0, Q + 17.1, -hw - 0.2, 4.6, 0.25, 0.7);
    for (let x = -2; x <= 2.01; x += 0.36) F.box(tg.setCol(TRIM), x, Q + 16.6, -hw - 0.35, 0.16, 0.55, 0.16);
    F.box(tg.setCol(TRIM), 0, Q + 16.4, -hw - 0.2, 4.6, 0.22, 0.7);
    F.box(tg.setCol(TRIM), 0, Q + 21.1, -hw - 0.03, 4.1, 0.6, 0.12);
    for (let a = 0; a < 10; a++) {
      const t0 = (Math.PI * a) / 10, t1 = (Math.PI * (a + 1)) / 10, q = (r: number, t: number) => F.p(Math.cos(t) * r * 1.0, Q + 24 + Math.sin(t) * r * 0.85, -hw - 0.1);
      tg.setCol(TRIM).quadOut(q(1.75, t0), q(1.75, t1), q(2.1, t1), q(2.1, t0), -F.s, 0, -F.c);
    }
  }
  A.box(tg.setCol(TRIM), 0, T - 0.7, zf + hw, 2 * hw + 0.6, 0.35, 2 * hw + 0.6);
  A.box(tg.setCol(TRIM), 0, T - 0.1, zf + hw, 2 * hw + 1.1, 0.55, 2 * hw + 1.1);
  const ap = A.p(0, T + 5.4, zf + hw), o = hw + 0.5, cr = [A.p(-o, T + 0.4, zf - 0.5), A.p(o, T + 0.4, zf - 0.5), A.p(o, T + 0.4, zf + 2 * hw + 0.5), A.p(-o, T + 0.4, zf + 2 * hw + 0.5)];
  const dirs = [A.p(0, 0, -1), A.p(1, 0, 0), A.p(0, 0, 1), A.p(-1, 0, 0)];
  for (let i = 0; i < 4; i++) slope([cr[i], cr[(i + 1) % 4], ap], dirs[i]);
  A.box(k.g.plain.setCol("#4a4a48"), 0, T + 5.2, zf + hw, 0.12, 1.4, 0.12);

  // --- the porch: paired columns, lettered lintel, balcony; arch and wood doors behind
  const zp = zf - 1;
  for (const s of [-1, 1]) {
    A.box(tg.setCol("#c4ad8a"), s * 2.55, Q - 0.6, zp, 1.9, 1.9, 1.1);
    colBox(k, A, s * 2.55, zp, 1.9, 1.1, Q - 1, Q + 5);
    for (const d of [-0.45, 0.45]) column(k, A, s * 2.55 + d, zp, Q + 1.3, 2.9, 0.26, TRIM, 12);
  }
  A.box(tg.setCol("#d2ba95"), 0, Q + 4.2, zp + 0.35, 7.2, 1.5, 1.9);
  A.box(tg.setCol(TRIM), 0, Q + 5.7, zp + 0.35, 7.6, 0.3, 2.2);
  const sign = new Frame(...(A.p(0, 0, zp - 0.6) as V3), A.yaw);
  textSign(k, sign, ["ADELBERT COLLEGE"], 0, Q + 4.6, 0, 5.4, 0.7, "#6b5138", "center", "700 {s}px Georgia, 'Times New Roman', serif");
  A.box(tg.setCol(TRIM), 0, Q + 6.85, zp - 0.35, 5, 0.2, 0.35);
  for (let x = -2.4; x <= 2.41; x += 0.4) A.box(tg.setCol(TRIM), x, Q + 6, zp - 0.35, 0.18, 0.9, 0.18);
  for (const x of [-3, 3]) A.box(tg.setCol(TRIM), x, Q + 6, zp - 0.35, 0.8, 1.3, 0.6);
  A.box(tg.setCol("#c7ae88"), 0, Q + 2.7, zf + 0.55, 3, 1.9, 0.15);
  heroDoor(k, A, 0, Q, zf + 0.42, "wood2", 2.2, "#b9986c");
  doorLight(k, A, 0, Q + 3.6, zp - 0.2, 2.6, "#ffd8a0");
  landmarkDoor(k, A, b, 0, zf - 0.1, Q);
  colBox(k, A, 0, zf + hw, 2 * hw, 2 * hw, f.lo - 0.5, T);
  for (const c of polyColliders(R, undefined, f.lo - 1, E, 0.6)) k.colliders.push(c);
}
