// Tinkham Veale University Center (Perkins+Will, 2014): a low folded star of glass under thin white roof edges and a
// brown sedum roof. The long glass wall faces Freiberger Field; the two-storey wing with the solar panels rises over
// the low link toward Bellflower; a planted ramp with a long stair climbs the west arm.
import type { Building, XZ } from "./contracts";
import type { V3 } from "./buildings-geo";
import { groundRange, type Kit } from "./buildings-kit";
import { offset, polyColliders, positive, signedArea } from "./buildings-shape";
import { face, nameAt, wallAt } from "./north2-kit";
import { glassSpecFor } from "./data/glass-specs";
import { aboveGround, inGround } from "./glass-spec-pack";

type P3 = [x: number, z: number, h: number];
const xz = (p: P3): XZ => [p[0], p[1]];

const SEDUM = ["#7d6a52", "#86725a", "#75644e", "#7f7452", "#8b7860"];
const WHITE = "#eceeee", GLASS = "#33444f";

export function tinkham(k: Kit, b: Building) {
  const g0 = groundRange(k.world, b.poly).lo;
  const Y = (h: number) => g0 + h;
  const v = b.poly;
  const at = (i: number, h: number): P3 => [v[i][0], v[i][1], h];
  const C: XZ = [-45, -440], N: XZ = [-52, -500];
  // the glass walls' mullions: the building's glass spec (data/glass-specs.ts), so outside and inside agree
  // (the ground storey under the white band takes the spec's ground part: dark storefront frames, set back)
  const hex = (n: number) => "#" + n.toString(16).padStart(6, "0");
  const gb = glassSpecFor(b), gs = aboveGround(gb), gg = inGround(gb) ?? gb, MULL = hex(gs.frame), GMULL = hex(gg.frame);

  // --- walls ---------------------------------------------------------------------------------
  /** A wall from height h0 up to the sloping roof edge a -> b: glass with white mullions, or white metal panels. */
  const wall = (a: P3, c: P3, inside: XZ, o: { white?: boolean; h0?: number | [number, number]; band?: number; strips?: number[]; step?: number } = {}) => {
    const W = wallAt(xz(a), xz(c), inside), flip = W.a[0] !== a[0] || W.a[1] !== a[1];
    const [p, q] = flip ? [c, a] : [a, c];
    const h0 = Array.isArray(o.h0) ? o.h0 : [o.h0 ?? -0.8, o.h0 ?? -0.8], hb = flip ? [h0[1], h0[0]] : h0;
    const top = (x: number) => Y(p[2] + ((q[2] - p[2]) * x) / W.L) - 0.4, bot = (x: number) => Y(hb[0] + ((hb[1] - hb[0]) * x) / W.L);
    const g = o.white ? k.g.plain.setCol("#dfe2e2") : k.g.dark.setCol(GLASS);
    g.quadOut(W.F.p(0, bot(0), 0), W.F.p(W.L, bot(W.L), 0), W.F.p(W.L, top(W.L), 0), W.F.p(0, top(0), 0), -W.F.s, 0, -W.F.c);
    const st = o.white ? 2.4 : o.step ?? gs.pane.w, n = Math.max(1, Math.round(W.L / st)), m = k.g.plain.setCol(o.white ? "#c3c8c9" : MULL);
    const yb = Y(o.band ?? 4.1);
    for (let i = 0; i <= n; i++) {
      const x = Math.min(W.L - 0.06, Math.max(0.06, (i * W.L) / n)), b0 = bot(x), t0 = top(x);
      if (o.white) W.F.box(m, x, b0, 0, 0.05, t0 - b0, 0.03);
      else {
        const split = b0 < yb && yb < t0 ? yb : b0;
        if (split > b0) W.F.box(k.g.plain.setCol(GMULL), x, b0, -0.05, i % 4 === 0 ? 0.2 : gg.mullion, split - b0, 0.22);
        W.F.box(k.g.plain.setCol(MULL), x, split, -0.05, i % 4 === 0 ? 0.2 : gs.mullion, t0 - split, 0.22);
      }
    }
    if (o.white) {
      for (const s of o.strips ?? []) {
        face(k.g.dark.setCol(GLASS), W.F, 1.2, W.L - 1.2, Y(s), Y(s + 1.5), -0.03);
        for (let x = 2.8; x < W.L - 1.4; x += 1.6) W.F.box(m, x, Y(s), -0.05, 0.08, 1.5, 0.1);
      }
    } else {
      // floor edge and transoms
      const lowTop = Math.min(top(0), top(W.L));
      const rail = (h: number, t: number, col: string) => Y(h) > bot(0) + 0.2 && Y(h) > bot(W.L) + 0.2 && Y(h) + t < lowTop && W.F.box(k.g.plain.setCol(col), W.L / 2, Y(h), -0.06, W.L, t, 0.2);
      const band = o.band ?? 4.1;
      rail(band, 0.55, "#e6e9e9");
      if (gg.pane.h < band - 0.3) rail(gg.pane.h, gg.mullion, GMULL);
      for (let h = band + 0.55 + gs.pane.h; h < 30; h += gs.pane.h) rail(h, gs.mullion, MULL);
    }
    return W;
  };

  // --- roofs ---------------------------------------------------------------------------------
  const sedum = (a: P3, c: P3, d: P3) => {
    const split = (p: P3, q: P3, r: P3) => {
      const l = [Math.hypot(p[0] - q[0], p[1] - q[1]), Math.hypot(q[0] - r[0], q[1] - r[1]), Math.hypot(r[0] - p[0], r[1] - p[1])];
      const m = Math.max(...l);
      if (m > (k.quality === "low" ? 14 : 6)) {
        const mid = (s: P3, t: P3): P3 => [(s[0] + t[0]) / 2, (s[1] + t[1]) / 2, (s[2] + t[2]) / 2];
        if (m === l[0]) { const z = mid(p, q); split(p, z, r); split(z, q, r); }
        else if (m === l[1]) { const z = mid(q, r); split(q, z, p); split(z, r, p); }
        else { const z = mid(r, p); split(r, z, q); split(z, p, q); }
        return;
      }
      const i = Math.abs(Math.floor(Math.sin(p[0] * 12.9 + q[1] * 78.2 + r[0] * 3.7) * 4375.5)) % SEDUM.length;
      k.g.plain.setCol(SEDUM[i]).triOut([p[0], Y(p[2]), p[1]], [q[0], Y(q[2]), q[1]], [r[0], Y(r[2]), r[1]], 0, 1, 0);
    };
    split(a, c, d);
  };
  /** White roof edge round a ring: coping, fascia and soffit, standing `d` out from the walls. */
  const edge = (pts: P3[], d: number, skip: number[] = [], th = 0.85) => {
    const r = signedArea(pts.map(xz)) > 0 ? pts : [...pts].reverse();
    const o = offset(r.map(xz), d), n = r.length;
    const sk = new Set(skip.map((i) => pts[i]));
    const g = k.g.plain;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, A = r[i], B = r[j], a = o[i], c = o[j];
      if (sk.has(r === pts ? A : B)) continue;
      const ya = Y(A[2]) + 0.08, yb = Y(B[2]) + 0.08, nx = c[1] - a[1], nz = -(c[0] - a[0]);
      g.setCol(WHITE).quadOut([a[0], ya - th, a[1]], [c[0], yb - th, c[1]], [c[0], yb, c[1]], [a[0], ya, a[1]], nx, 0, nz);
      g.quadOut([a[0], ya, a[1]], [c[0], yb, c[1]], [B[0], yb, B[1]], [A[0], ya, A[1]], 0, 1, 0);
      g.setCol("#d4d7d7").quadOut([a[0], ya - th, a[1]], [c[0], yb - th, c[1]], [B[0], yb - th, B[1]], [A[0], ya - th, A[1]], 0, -1, 0);
    }
  };

  // low link and north wing
  const A18: P3 = [-101, -500.2, 5.4], A1: P3 = [-101, -488.5, 5.4], a1 = at(1, 6.2), a2 = at(2, 8.6), a14 = at(14, 6.6), a15 = at(15, 8.2), a16 = at(16, 8.2), a17 = at(17, 5.9);
  const low = [A18, A1, a1, a2, a14, a15, a16, a17];
  sedum(A18, A1, a1); sedum(A18, a1, a17); sedum(a17, a1, a14); sedum(a1, a2, a14); sedum(a17, a14, a15); sedum(a17, a15, a16);
  edge(low, 0.7, [3]);
  wall(A1, a1, N);
  wall(a1, a2, C);
  wall(a14, a15, N);
  wall(a15, a16, N);
  wall(a16, a17, N, { band: 3.9 });
  wall(a17, A18, N, { white: true, strips: [1.1] });
  wall(A18, A1, N, { white: true });
  // the fold: a triangle of roof lifted at its east corner, glass under the raised edges
  const f1: P3 = [-65.4, -483, 6.75], f2: P3 = [-51.5, -473.5, 9.1], f3: P3 = [-61.6, -452.5, 8.2];
  sedum(f1, f2, f3);
  edge([f1, f2, f3], 0.35, [], 0.35);
  wall(f1, f2, [-60, -468], { h0: 6.0 });
  wall(f2, f3, [-60, -468], { h0: 6.0 });
  wall(f1, f3, [-60, -468], { h0: 6.0 });
  // louvred end of the west arm
  const g = k.g.plain;
  for (let x = -101; x < -90.6; x += 0.9) {
    const t = (x + 101) / 31.6, z0 = -500.2 - 4.1 * ((x + 101) / 29.7), z1 = -488.5 - 0.8 * t, h = 5.4 + 0.7 * t;
    g.setCol(WHITE).box(x, Y(h), (z0 + z1) / 2, 0.45, 0.22, z1 - z0, 0);
  }

  // the two-storey wing
  const b14 = at(14, 10.6), b13 = at(13, 11), b11 = at(11, 11), b10 = at(10, 10.9), b8 = at(8, 10.3), b6 = at(6, 10), b5 = at(5, 10), b4 = at(4, 9.2);
  const up = [a2, b4, b5, b6, b8, b10, b11, b13, b14];
  sedum(a2, b14, b4); sedum(b14, b8, b4); sedum(b4, b8, b5); sedum(b5, b8, b6); sedum(b14, b10, b8); sedum(b14, b13, b10); sedum(b13, b11, b10);
  edge(up, 0.8);
  wall(a2, b4, C);
  wall(b4, b5, C);
  wall(b5, b6, C);
  wall(b6, b8, C, { white: true, strips: [1.1, 5.6] });
  wall(b8, b10, C, { white: true, strips: [6] });
  wall(b10, b11, C, { white: true });
  wall(b11, b13, C, { white: true });
  wall(b13, b14, C, { step: 2.2 });
  wall(b14, a2, C, { h0: [6.3, 8.2] }); // clerestory over the link
  // solar panels on their pale deck
  {
    const W = wallAt([b13[0], b13[1]], [b14[0], b14[1]], C), L = W.L, F = W.F;
    F.box(g.setCol("#d9d8d2"), L * 0.5, Y(10.95), 8.5, 24, 0.14, 13.5);
    for (let i = 0; i < 7; i++)
      for (let j = 0; j < 4; j++) F.box(k.g.dark.setCol("#2f4468"), L * 0.5 - 9.3 + i * 3.1, Y(11.12), 4 + j * 2.75, 2.95, 0.12, 2.55);
  }

  // ground-floor bays that push out past the upper walls: the balcony over the field, the entry on the east side
  const bay = (pts: P3[], skip: number, inside: XZ, rail: boolean) => {
    const n = pts.length;
    for (let i = 0; i < n; i++) if (i !== skip) wall(pts[i], pts[(i + 1) % n], inside);
    g.setCol("#e3e5e4");
    for (let i = 1; i + 1 < n; i++) g.triOut(tp(pts[0]), tp(pts[i]), tp(pts[i + 1]), 0, 1, 0);
    edge(pts, 0.8, [skip], 0.5);
    if (rail) for (let i = 0; i < n; i++) if (i !== skip) {
      const W = wallAt(xz(pts[i]), xz(pts[(i + 1) % n]), inside);
      W.F.box(k.g.dark.setCol("#8fa3ad"), W.L / 2, Y(pts[0][2]) + 0.1, -0.5, W.L, 1.0, 0.06);
      W.F.box(g.setCol(WHITE), W.L / 2, Y(pts[0][2]) + 1.1, -0.5, W.L + 0.4, 0.07, 0.12);
    }
  };
  const tp = (p: P3): V3 => [p[0], Y(p[2]), p[1]];
  bay([at(2, 4.6), at(3, 4.6), at(4, 4.6)], 2, [-63, -437], true);
  bay([at(8, 4.4), at(9, 4.4), at(10, 4.4)], 2, [-30, -435], false);

  // --- the planted ramp and its stair -----------------------------------------------------------
  {
    const x0 = -165.4, x1 = -101, n = 34, gx = k.world.heightAt(x0 - 1, -489) - g0, hT = 4.7;
    const zN = (x: number) => -491.3 + ((x + 166.6) / 65.6) * -8.9, zS = (x: number) => -487 + ((x + 165.4) / 64.4) * -1.5;
    const dx = (x1 - x0) / n;
    for (let i = 0; i < n; i++) {
      const xa = x0 + i * dx, xb = xa + dx, top = gx + ((hT - gx) * (i + 1)) / n, zn = Math.max(zN(xa), zN(xb)), zs = zS(xa);
      const zm = zs - Math.min(2.4, (zs - zn) * 0.5);
      // treads (two to a slice) along the field side, the green bed beside them
      const r = (hT - gx) / n / 2;
      for (const [t, hh] of [[0.25, top - r], [0.75, top]] as const) g.setCol("#d6d3ca").box(xa + dx * t, Y(-1.5), (zs + zm) / 2, dx / 2, hh + 1.5, zs - zm, 0);
      const c = SEDUM[(i * 7) % SEDUM.length];
      g.setCol(c).quadOut([xa, Y(top - 2 * r + 0.25), zm], [xb, Y(top + 0.25), zm], [xb, Y(top + 0.25), zN(xb)], [xa, Y(top - 2 * r + 0.25), zN(xa)], 0, 1, 0);
      g.setCol(WHITE).quadOut([xa, Y(-1.5), zN(xa)], [xb, Y(-1.5), zN(xb)], [xb, Y(top + 0.45), zN(xb)], [xa, Y(top - 2 * r + 0.45), zN(xa)], 0, 0, -1);
      g.quadOut([xa, Y(-1), zm], [xb, Y(-1), zm], [xb, Y(top + 0.4), zm], [xa, Y(top - 2 * r + 0.4), zm], 0, 0, 1);
      k.colliders.push({ minX: xa, maxX: xa + dx / 2, minZ: zm, maxZ: zs, minY: Y(-2), maxY: Y(top - r) }, { minX: xa + dx / 2, maxX: xb, minZ: zm, maxZ: zs, minY: Y(-2), maxY: Y(top) });
      k.colliders.push({ minX: xa, maxX: xb, minZ: zn, maxZ: zm, minY: Y(-2), maxY: Y(top + 0.3) });
    }
    // landing at the top
    g.setCol("#d6d3ca").box(x1 - 0.2, Y(hT - 0.4), zS(x1) - 1.2, 0.6, 0.4, 2.4, 0);
  }

  // --- colliders and the name ------------------------------------------------------------------
  const solid = (ring: XZ[], y1: number) => { for (const c of polyColliders(positive(ring), undefined, g0 - 1, y1, 0.9)) k.colliders.push(c); };
  solid(low.map(xz), Y(5.6));
  solid(up.map(xz), Y(9.5));
  solid([v[2], v[3], v[4]], Y(5.6));
  solid([v[8], v[9], v[10]], Y(4.4));
  const S = wallAt(v[4], v[5], C);
  const xs = S.a[0] === v[5][0] ? 7 : S.L - 7;
  nameAt(k, S.F, "TINKHAM VEALE UNIVERSITY CENTER", xs, Y(4.38), -0.2, 9.5, 0.42, "#2b3d4f", "#e6e9e9", false, 0.7);
  const E = wallAt(v[15], v[16], N);
  nameAt(k, E.F, "TINKHAM VEALE UNIVERSITY CENTER", E.L / 2, Y(4.9), -0.2, 4.5, 0.36, "#2b3d4f", "#e6e9e9", false, 0.6);
  for (const [x, z] of [[-58.5, -402], [-35, -529], [-64, -470], [-68, -436]]) k.lights.push({ x, y: Y(4), z, r: 4, color: "#ffe9c8" });
}
