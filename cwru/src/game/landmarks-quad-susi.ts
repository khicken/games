// Roger E. Susi Interdisciplinary Research Building (w1563671790, "ISEB"; opened 22 October 2026, where Yost Hall was).
// From opening-week photos, the architect's elevations and the county's fall 2026 aerial (memory/cwru-buildings-quad.md):
// pale stone-coloured masonry and dark bronze metal. Toward the quad, left to right: a tall blank pale block by Wickenden
// behind a low bronze glass box, a glass link, a pale sign wall, then a three-storey bronze glass box by Tomlinson, all
// standing on a glass ground floor under one pale band. Two storeys lower on the MLK side.
import type { Building, XZ } from "./contracts";
import { cap, walls, type Kit } from "./buildings-kit";
import { polyColliders } from "./buildings-shape";
import { landmarkDoor } from "./interiors-doors";
import { colStrip, fit } from "./landmarks-kit";
import { michelsonMorley } from "./landmarks-quad-more";
import { susiRamp } from "./landmarks-quad-ramp";
import { doorLight, flatTop, glassFront, letters, pane, paneSide, panel, railing, textSign, wallAt, type Wall } from "./landmarks-quad-kit";

const STONE = "#fbf4f6", BRONZE = "#4d4440", BRONZE2 = "#3b3430", FIN = "#c2ab88", ROOF = "#eceae4";

// Building axes: U metres along the quad front toward Wickenden, V metres out toward the quad, from the notch in the front.
const O: XZ = [-61.1, 37.8], UX = 0.628, UZ = 0.778;
const P = (u: number, v: number): XZ => [O[0] + UX * u + UZ * v, O[1] + UZ * u - UX * v];

export function susi(k: Kit, b: Building) {
  const f = fit(k, b), W = k.world;
  const h = (u: number, v: number) => W.heightAt(...P(u, v));
  const q = h(1.4, 5) + 0.62; // ground floor: four steps up from the quad walk
  const base = f.lo - 0.6, T = q + 5.3; // T: top of the pale band, floor of the boxes
  const stone = k.g.buff;
  for (const c of polyColliders(f.outer, undefined, f.lo - 1, q + 17, 0.7)) k.colliders.push(c);

  // faces of a block: [quad side, Wickenden side, MLK side, Tomlinson side]
  const ringOf = (u0: number, u1: number, v0: number, v1: number): XZ[] => [P(u0, v1), P(u1, v1), P(u1, v0), P(u0, v0)];
  const faces = (r: XZ[]) => r.map((a, i) => wallAt(a, r[(i + 1) % 4]));
  // curtain wall of n storeys
  const curtain = (w: Wall, x0: number, x1: number, y0: number, y1: number, n: number, lz = 0) => {
    const g = k.g.glass.setCol("#e2ebef"), F = w.F, bays = Math.max(1, Math.round((x1 - x0) / 1.6)) * 1.6;
    g.quadOut(F.p(x0, y0, lz), F.p(x1, y0, lz), F.p(x1, y1, lz), F.p(x0, y1, lz), -F.s, 0, -F.c, [0, 0, bays, 0, bays, 4 * n, 0, 4 * n]);
  };
  // bronze picture frame with fins round a curtain wall
  const framed = (w: Wall, x0: number, x1: number, y0: number, y1: number, n: number, o: { top?: number; end?: number; gap?: number; mid?: number[] } = {}) => {
    const { top = 1.1, end = 0.5, gap = 3.1, mid = [] } = o, F = w.F, m = k.g.plain.setCol(BRONZE), xm = (x0 + x1) / 2, L = x1 - x0;
    curtain(w, x0, x1, y0, y1 - top, n, 0.05);
    F.box(m, xm, y1 - top, -0.12, L, top, 0.6);
    F.box(m, xm, y0 - 0.05, -0.12, L, 0.3, 0.6);
    for (const y of mid) F.box(m, xm, y - 0.35, -0.05, L, 0.7, 0.4);
    for (const x of [x0 + end / 2, x1 - end / 2]) F.box(m, x, y0, -0.12, end, y1 - y0, 0.6);
    const c = Math.max(1, Math.round((L - end * 2) / gap));
    for (let i = 1; i < c; i++) {
      const x = x0 + end + ((L - end * 2) * i) / c;
      // champagne-bronze satin fins (architect's rendering, case.edu news Oct 2026), the frame round them stays dark bronze
      F.box(k.g.steel.setCol(FIN), x, y0, -0.2, 0.16, y1 - y0 - 0.15, 0.5);
      F.box(k.g.steel.setCol(FIN), x, y0 + (y1 - y0) * 0.45, -0.32, 0.16, (y1 - y0) * 0.5, 0.5); // the fins deepen toward the top
    }
  };
  const blind = (w: Wall, y0: number, y1: number, lz = 0) => panel(stone.setCol(STONE), w.F, 0, w.L, y0, y1, lz, [], 0);

  // ---------------------------------------------------------------- north box (Tomlinson end): U -30.5..1.5, V -55.4..-3
  const N = ringOf(-30.5, 1.5, -55.4, -3), nF = faces(N), nTop = q + 13.8, mlkBot = q - 2.5;
  {
    const sign = 6.4; // the pale sign wall at the link end of the quad face
    framed(nF[0], 0, nF[0].L - sign, T, nTop, 2);
    panel(stone.setCol(STONE), nF[0].F, nF[0].L - sign, nF[0].L, T, nTop + 0.3, -0.25, [], 0);
    nF[0].F.box(stone.setCol(STONE, 0.9), nF[0].L, T, 0.6, 0.02, nTop + 0.3 - T, 1.7);
    textSign(k, nF[0].F, ["Roger E. Susi", "Interdisciplinary", "Research Building"], nF[0].L - sign + 2.3, T + 2.9, -0.3, 4.0, 2.1, "#17181a", "end");
    // Tomlinson side: finned bronze glass over stone; MLK bar drops one storey lower
    framed(nF[3], 0, nF[3].L, T, nTop, 2);
    framed(nF[3], 0, 6.2, mlkBot, T, 1, { top: 0.4 });
    framed(nF[2], 0, nF[2].L, mlkBot, nTop, 4, { mid: [T - 0.4] });
    framed(nF[1], nF[1].L - 6.2, nF[1].L, mlkBot, nTop, 4, { top: 1.1 });
    panel(stone.setCol(STONE), nF[1].F, 0, 6.5, T, nTop, 0, [], 0);
    cap(k.g.roofFlat.setCol(ROOF), N, undefined, nTop - 0.1);
    for (const w of nF) w.F.box(k.g.plain.setCol(BRONZE), w.L / 2, nTop - 0.2, 0.1, w.L + 0.5, 0.35, 0.5);
    cap(k.g.plain.setCol("#b9b2a8"), ringOf(-30.5, 1.5, -55.4, -49), undefined, mlkBot, false); // soffit over the MLK walk
    cap(k.g.plain.setCol("#cfc9bf"), ringOf(-30.5, 1.5, -10, -3), undefined, T - 1.4, false);
    // louvred bronze penthouse set back on the roof
    const ph = ringOf(-28.5, 1.7, -48.5, -9.5);
    walls(k.g.seam.setCol("#564b46"), ph, nTop - 0.1, q + 16.6, 0, null);
    cap(k.g.roofFlat.setCol(ROOF), ph, undefined, q + 16.5);
    for (const w of faces(ph)) for (let y = nTop + 0.8; y < q + 16.2; y += 0.55) w.F.box(k.g.plain.setCol(BRONZE2), w.L / 2, y, -0.03, w.L - 1.5, 0.14, 0.1);
  }

  // ---------------------------------------------------------------- glass link, set back between the two
  {
    const R = ringOf(1.5, 9.8, -51, -9.5), w = faces(R);
    curtain(w[0], 0, w[0].L, q + 3.9, q + 16.4, 3);
    curtain(w[2], 0, w[2].L, base, q + 16.4, 6);
    for (const s of [w[0], w[2]]) {
      for (const y of [q + 9.4, q + 13]) s.F.box(k.g.plain.setCol("#5f7f95"), s.L / 2, y, -0.03, s.L, 0.9, 0.06);
      s.F.box(k.g.plain.setCol(BRONZE), s.L / 2, q + 16.2, 0, s.L, 0.5, 0.5);
    }
    cap(k.g.roofFlat.setCol(ROOF), R, undefined, q + 16.3);
    curtain(wallAt(P(1.5, -9.5), P(1.5, -3)), 0, 6.5, T, nTop, 2, 0.02);
  }

  // ---------------------------------------------------------------- tall pale block (Wickenden end)
  {
    const R = ringOf(9.8, 38.6, -52.2, -6.5), w = faces(R), top = q + 23.4;
    panel(stone.setCol(STONE), w[0].F, 0, w[0].L, q + 3.9, top, 0, [], 0);
    framed(w[0], 0, 17.5, q + 10.4, q + 16.8, 1, { top: 0.9, gap: 1.75 });
    for (const i of [1, 2, 3]) blind(w[i], i === 3 ? q : base, top);
    framed(w[2], 11, 28.8, q - 2.5, q + 16.2, 4, { gap: 1.8, mid: [q + 2, q + 6.6, q + 11.2] });
    for (let r = 0; r < 5; r++) framed(w[2], 5.2, 6.8, q - 2 + r * 4.6, q + 0.6 + r * 4.6, 1, { top: 0.15, end: 0.12, gap: 5 });
    for (let r = 0; r < 4; r++) for (const x of [10, 22, 34]) framed(w[1], x, x + 1.6, q + 0.5 + r * 4.6, q + 3.4 + r * 4.6, 1, { top: 0.15, end: 0.12, gap: 5 });
    flatTop(k, R, top, 0.5, "#8c857c", { g: stone, col: STONE }, ROOF);
    // rooftop machinery in the yard behind the parapet: vaulted air handlers, three cooling-tower fans
    for (const [u, v, l, wd] of [[14, -30, 9, 7], [14, -44, 10, 8], [27, -42, 9, 7]] as const) {
      const fr = faces(ringOf(u, u + wd, v - l / 2, v + l / 2))[0].F;
      fr.box(k.g.seam.setCol("#a9aeb1"), wd / 2, top, l / 2, wd, 2.6, l);
      fr.box(k.g.plain.setCol("#6f6258"), wd / 2, top + 2.6, l / 2, wd * 0.8, 0.5, l * 0.9);
    }
  }

  // ---------------------------------------------------------------- low box on the quad in front of the tall block
  {
    const R = ringOf(11.2, 38.6, -6.5, 0), w = faces(R), top = q + 10.6;
    framed(w[0], 0, w[0].L, T, top, 1, { top: 0.9 });
    framed(w[1], 0, w[1].L, T, top, 1, { top: 0.9 });
    framed(w[3], 0, w[3].L, T, top, 1, { top: 0.9 });
    cap(k.g.roofFlat.setCol(ROOF), R, undefined, top - 0.05);
    for (const i of [0, 1, 3]) w[i].F.box(k.g.plain.setCol(BRONZE), w[i].L / 2, top - 0.15, 0.1, w[i].L + 0.4, 0.3, 0.5);
  }

  // ---------------------------------------------------------------- glass ground floor and the pale band over it
  {
    const slab = (u0: number, u1: number, v0: number, v1: number) => {
      const R = ringOf(u0, u1, v0, v1);
      for (const w of faces(R)) panel(stone.setCol(STONE), w.F, 0, w.L, q + 3.85, T, 0, [], 0);
      cap(k.g.plain.setCol("#c4bdb2"), R, undefined, q + 3.85, false);
      cap(k.g.plain.setCol("#b5afa6"), R, undefined, T);
    };
    slab(-30.9, 1.5, -54, -2.7);
    slab(-1.6, 11.2, -9.6, 0.3); // terrace over the entrance
    slab(11.2, 38.8, -6.6, 0.25);
    // glass balustrade on the terrace
    const g = wallAt(P(-1.4, 0.15), P(11.2, 0.15)), g2 = wallAt(P(-1.4, -2.7), P(-1.4, 0.15));
    for (const s of [g, g2]) {
      pane(k, s.F, 0, s.L, T, T + 1.1, 0);
      s.F.box(k.g.steel.setCol("#9aa0a2"), s.L / 2, T + 1.08, 0, s.L, 0.04, 0.05);
    }
    const col = (u: number, v: number, y0: number, y1: number, w = 0.5) => {
      const [x, z] = P(u, v);
      k.g.plain.setCol(BRONZE).box(x, y0, z, w, y1 - y0, w, Math.atan2(-UZ, UX));
    };
    // Tomlinson end: glass a little behind the band, stepping down into a planted well at the front
    const a = wallAt(P(-29.5, -3.4), P(-1.6, -3.4));
    curtain(a, 0, a.L, q - 0.1, q + 3.9, 1);
    panel(k.g.plain.setCol("#8e8980"), a.F, 0, a.L, base, q - 0.1, -0.05, [], 0);
    for (let u = -29; u < -2; u += 6.7) col(u, -3.1, base, q + 3.9);
    const sideN = wallAt(P(-29.5, -54), P(-29.5, -3.4));
    blind(sideN, base, q + 3.9);
    curtain(sideN, sideN.L - 12, sideN.L, q, q + 3.9, 1, -0.04);
    // under the MLK overhang: glass between columns
    const m = wallAt(P(1.5, -51), P(-29.5, -51));
    curtain(m, 0, m.L, f.lo, mlkBot, 1);
    for (let u = -29.5; u < 2; u += 7.6) col(u, -54.6, base, mlkBot, 0.8);
    // low box: glass and columns to the Wickenden corner
    const c = wallAt(P(11.2, -0.9), P(38.5, -0.9)), c2 = wallAt(P(38.5, -0.9), P(38.5, -6.5));
    curtain(c, 0, c.L, q, q + 3.9, 1);
    curtain(c2, 0, c2.L, q, q + 3.9, 1);
    panel(k.g.plain.setCol("#8e8980"), c.F, 0, c.L, base, q, 0, [], 0);
    panel(k.g.plain.setCol("#8e8980"), c2.F, 0, c2.L, base, q, 0, [], 0);
    for (let u = 11.4; u < 39; u += 5.4) col(Math.min(u, 38.3), -0.6, q - 0.6, q + 3.9);
  }

  // ---------------------------------------------------------------- quad entrance: lit wood lobby behind two pairs of doors
  {
    const e = wallAt(P(-1.6, -0.8), P(11.2, -0.8)), F = e.F, y = q, hh = 3.85, d = 4.5;
    const inq = (colr: string, pts: [number, number, number][], n: [number, number, number]) => k.g.plain.setCol(colr).quadOut(F.p(...pts[0]), F.p(...pts[1]), F.p(...pts[2]), F.p(...pts[3]), ...n);
    inq("#b98850", [[0, y, d], [e.L, y, d], [e.L, y + hh, d], [0, y + hh, d]], [-F.s, 0, -F.c]);
    for (const x of [0, e.L]) inq("#8f6a42", [[x, y, 0], [x, y, d], [x, y + hh, d], [x, y + hh, 0]], x === 0 ? [F.c, 0, -F.s] : [-F.c, 0, F.s]);
    inq("#b7b1a7", [[0, y, -0.2], [e.L, y, -0.2], [e.L, y, d], [0, y, d]], [0, 1, 0]);
    inq("#e8e5de", [[0, y + hh, 0], [e.L, y + hh, 0], [e.L, y + hh, d], [0, y + hh, d]], [0, -1, 0]);
    for (const x of [2.2, 6, 9.6]) F.box(k.g.dark.setCol("#fff4dc"), x, y + hh - 0.06, 2, 1.6, 0.05, 0.14);
    F.box(k.g.plain.setCol("#5b4630"), 8.2, y, 3.2, 3, 1.05, 0.7); // reception desk
    // door pairs at x 1.0..4.8 (from the Tomlinson side), glass bays after
    F.box(k.g.plain.setCol(BRONZE), 0.5, y - 0.4, -0.1, 1.0, hh + 0.4, 0.7);
    const bz = k.g.plain;
    glassFront(k, F, 1.0, y, 2.45, 0, [{ kind: "d", w: 0.95 }, { kind: "d", w: 0.95 }, { kind: "d", w: 0.95 }, { kind: "d", w: 0.95 }], BRONZE2, 0.1, bz);
    pane(k, F, 1.0, 4.8, y + 2.45, y + hh, 0);
    F.box(bz.setCol(BRONZE2), 2.9, y + 2.4, 0, 3.8, 0.12, 0.14);
    letters(k, F, "2049", 1.75, y + 2.85, -0.04, 0.24, "#f1f1ee", "plain", 0.17, 0.02);
    for (const [x0, x1] of [[4.9, 7.9], [8.6, e.L]]) {
      pane(k, F, x0, x1, y, y + hh, 0);
      for (const t of [x0, x1]) F.box(bz.setCol(BRONZE2), t, y, 0, 0.1, hh, 0.14);
      for (const yy of [y, y + 2.6, y + hh - 0.1]) F.box(bz.setCol(BRONZE2), (x0 + x1) / 2, yy, 0, x1 - x0, 0.1, 0.12);
    }
    F.box(bz.setCol(BRONZE), 8.25, y - 0.4, -0.1, 0.7, hh + 0.4, 0.7);
    const side = wallAt(P(-1.6, -3.4), P(-1.6, -0.8));
    paneSide(k, F, 0, 0, 2.6, y, y + hh);
    panel(k.g.plain.setCol("#8e8980"), side.F, 0, side.L, base, y, 0, [], 0);
    doorLight(k, F, 1.6, y + 3.2, -0.8), doorLight(k, F, 5.2, y + 3.2, -0.8);

    // raised terrace along the front, four steps up to the doors, dark railings
    const tv = 3.2, tEnd = 33, slabTop = y - 0.01;
    const TR = ringOf(-2.2, tEnd, -0.9, tv);
    cap(k.g.plain.setCol("#c9c5bc"), TR, undefined, slabTop);
    for (const w of faces(TR)) panel(k.g.plain.setCol("#aaa59b"), w.F, 0, w.L, base + 5, slabTop, 0, [], 0);
    for (const c of polyColliders(TR, undefined, y - 1.4, slabTop, 0.35)) k.colliders.push(c);
    const sw = wallAt(P(-1.4, tv), P(4.6, tv)), n = 4, rise = (y - h(1.4, 4.8)) / n;
    for (let i = 1; i < n; i++) {
      const dep = (n - i) * 0.34;
      sw.F.box(k.g.plain.setCol("#d3cfc6"), sw.L / 2, y - 1.4, -dep / 2, sw.L, 1.4 - rise * (n - i), dep); // the deepest is the lowest tread
      colStrip(k, sw.F, sw.L / 2, -dep + 0.17, sw.L, 0.34, y - 1.4, y - rise * (n - i));
    }
    const rail = (p: XZ, r: XZ) => {
      railing(k, p, r, slabTop, BRONZE2, 1.05, 0);
      const w = wallAt(p, r), c = Math.round(w.L / 0.32);
      for (let i = 0; i <= c; i++) w.F.box(k.g.plain.setCol(BRONZE2), (w.L * i) / c, slabTop + 0.1, 0, 0.025, 0.92, 0.025);
    };
    rail(P(4.8, tv - 0.1), P(tEnd, tv - 0.1));
    rail(P(-2.1, -0.8), P(-2.1, tv - 0.1));
    rail(P(-2.1, tv - 0.1), P(-1.6, tv - 0.1));
    // ramp down at the Wickenden end
    const rs = 8, re = 41, yEnd = h(re, 1.6);
    for (let i = 0; i < rs; i++) {
      const u0 = tEnd + ((re - tEnd) * i) / rs, u1 = tEnd + ((re - tEnd) * (i + 1)) / rs, y1 = slabTop + ((yEnd + 0.03 - slabTop) * (i + 0.5)) / rs;
      for (const c of polyColliders(ringOf(u0, u1, 0.1, tv), undefined, y1 - 1.4, y1, 0.35)) k.colliders.push(c);
    }
    const A = (u: number, v: number, yy: number) => { const p = P(u, v); return [p[0], yy, p[1]] as [number, number, number]; };
    const rg = k.g.plain.setCol("#c9c5bc");
    rg.quadOut(A(tEnd, 0.1, slabTop), A(re, 0.1, yEnd + 0.03), A(re, tv, yEnd + 0.03), A(tEnd, tv, slabTop), 0, 1, 0);
    rg.setCol("#aaa59b");
    rg.quadOut(A(tEnd, tv, slabTop), A(re, tv, yEnd + 0.03), A(re, tv, yEnd - 1), A(tEnd, tv, slabTop - 1.4), UZ, 0, -UX);
    // railing round the planted well in front of the Tomlinson end
    const wr = (p: XZ, r: XZ) => {
      const w = wallAt(p, r), y0 = Math.max(W.heightAt(...p), W.heightAt(...r));
      k.g.plain.setCol("#bdb8ae");
      w.F.box(k.g.plain, w.L / 2, y0 - 0.8, 0, w.L, 1.0, 0.25);
      railing(k, p, r, y0 + 0.2, BRONZE2, 0.95, 0);
      const c = Math.round(w.L / 0.32);
      for (let i = 0; i <= c; i++) w.F.box(k.g.plain.setCol(BRONZE2), (w.L * i) / c, y0 + 0.25, 0, 0.025, 0.85, 0.025);
    };
    wr([-81.4, 13.6], [-60.9, 35.2]);
    landmarkDoor(k, F, b, 2.9, 0, y);
    susiRamp(k);
    michelsonMorley(k);
  }
}
