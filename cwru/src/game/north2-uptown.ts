// Uptown (Stanley Saitowitz / Natoma, 2012-15): long white blocks along Euclid, peppered with narrow upright windows
// and pairs of flat slots, over a dark glass shop floor with white piers. And MOCA Cleveland (Farshid Moussavi, 2012):
// a hexagon of black mirror steel that turns into a square roof.
import type { Building, XZ } from "./contracts";
import { cap, groundRange, walls, type Kit } from "./buildings-kit";
import { offset, polyColliders, positive } from "./buildings-shape";
import { Frame } from "./buildings-geo";
import { rng } from "./buildings-tex";
import { windowQ } from "./landmarks-kit";
import { nameAt, slab, wallAt, type Wall } from "./north2-kit";

const SHOP = 4.5, FLOOR = 3.35, WHITE = "#eff1f0";
interface Sign { t: string; at: XZ; w: number; col: string; bg: string }
interface Hole { at: XZ; w: number; y0: number; y1: number }

// Most shop signs come from the street data (world-street.ts); these are the ones it lacks.
const SIGNS: Record<string, Sign[]> = {
  w208907499: [
    { t: "UPTOWN", at: [222, -570.2], w: 4.6, col: "#ffffff", bg: "#2b2f33" },
  ],
  w174828096: [
    { t: "BARNES & NOBLE", at: [345, -683], w: 7.5, col: "#ffffff", bg: "#1f4d3a" },
    { t: "CWRU BOOKSTORE", at: [331, -668.4], w: 6, col: "#ffffff", bg: "#0a304e" },
  ],
  w174828095: [
    { t: "Falafel Cafe", at: [358, -627.6], w: 5, col: "#ffffff", bg: "#2f6b3a" },
  ],
};

export function uptown(k: Kit, b: Building) {
  const O = b.poly, g0 = groundRange(k.world, O).lo;
  const holes: Hole[] = [];
  let masses: { ring: XZ[]; h: number }[] = [{ ring: O, h: 4.6 + FLOOR * 3 }];
  if (b.id === "w208907499") {
    const A: XZ = [280, -615.1], B: XZ = [263, -631.6];
    masses = [
      { ring: [...O.slice(0, 9), A, B, ...O.slice(11)], h: SHOP + FLOOR * 5.7 },
      { ring: [A, O[9], O[10], B], h: SHOP + FLOOR * 3.1 },
    ];
    holes.push({ at: [259.5, -593.2], w: 15, y0: 13.2, y1: 21.8 }, { at: [275, -609.8], w: 8, y0: 0, y1: 10.4 });
  }
  let seed = 0;
  for (const ch of b.id) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const rand = rng(seed);
  for (const { ring, h } of masses) {
    const r = positive(ring), out = offset(r, 0.22), top = g0 + h;
    walls(k.g.dark.setCol("#25313b"), r, g0 - 2.6, g0 + SHOP + 0.2, 0, null);
    walls(k.g.plain.setCol(WHITE), out, g0 + SHOP, top, 0, null);
    cap(k.g.plain.setCol("#cfd2d1"), out, undefined, g0 + SHOP, false);
    const inn = offset(r, -0.35);
    cap(k.g.roofFlat.setCol("#f2eee4"), r, undefined, top - 0.8);
    walls(k.g.plain.setCol("#d9dbd9"), [...inn].reverse(), top - 0.8, top, 0, null);
    for (let i = 0; i < r.length; i++) {
      const j = (i + 1) % r.length;
      k.g.plain.setCol(WHITE).quadOut([inn[i][0], top, inn[i][1]], [inn[j][0], top, inn[j][1]], [out[j][0], top, out[j][1]], [out[i][0], top, out[i][1]], 0, 1, 0);
    }
    for (let i = 0; i < r.length; i++) {
      const a = r[i], c = r[(i + 1) % r.length], dx = c[0] - a[0], dz = c[1] - a[1], L = Math.hypot(dx, dz);
      if (L < 1.4) continue;
      const F = new Frame(a[0], 0, a[1], Math.atan2(-dz, dx));
      // an edge shared by the two masses: nothing to draw below the lower one's roof
      const shared = masses.length > 1 && masses.every((m) => [a, c].every((p) => m.ring.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.1)));
      const gl = Math.min(k.world.heightAt(a[0], a[1]), k.world.heightAt(c[0], c[1])) - 0.4;
      const hx = holes.map((o) => ({ x: (o.at[0] - a[0]) * F.c - (o.at[1] - a[1]) * F.s, d: Math.abs((o.at[0] - a[0]) * F.s + (o.at[1] - a[1]) * F.c), o })).filter((o) => o.d < 1.2 && o.x > 0 && o.x < L);
      if (!shared) {
        // shop floor: piers, door-head rail and thin mullions
        const bays = Math.max(1, Math.round(L / 7.4));
        for (let m = 0; m <= bays; m++) if (L > 5 || m === 0) F.box(k.g.plain.setCol(WHITE), Math.min(L - 0.3, Math.max(0.3, (m * L) / bays)), gl, -0.06, 0.62, g0 + SHOP - gl + 0.1, 0.44);
        const mu = k.g.plain.setCol("#3d454c");
        for (let x = 1.6; x < L - 0.8; x += 1.65) F.box(mu, x, gl, 0, 0.07, g0 + SHOP - gl, 0.14);
        F.box(mu, L / 2, g0 + 3.1, 0, L, 0.09, 0.14);
      }
      for (const { x, o } of hx) {
        slab(k.g.dark.setCol("#2a3944"), F, x - o.w / 2, x + o.w / 2, g0 + o.y0, g0 + o.y1, 0.02, -0.24);
        const mm = k.g.plain.setCol("#aab3b8");
        for (let q = 0; q <= o.w; q += 1.1) F.box(mm, x - o.w / 2 + q, g0 + o.y0, -0.32, 0.07, o.y1 - o.y0, 0.16);
        for (let yy = o.y0 + FLOOR; yy < o.y1 - 1; yy += FLOOR) F.box(mm, x, g0 + yy, -0.32, o.w, 0.12, 0.16);
        const fr = k.g.plain.setCol(WHITE);
        for (const s of [-1, 1]) F.box(fr, x + (s * o.w) / 2, g0 + o.y0, -0.45, 0.5, o.y1 - o.y0, 0.5);
        F.box(fr, x, g0 + o.y1, -0.45, o.w + 0.5, 0.45, 0.5);
      }
      // the scatter of windows above
      for (let f = 0; g0 + SHOP + (f + 1) * FLOOR < top + 0.2; f++) {
        const y0 = g0 + SHOP + f * FLOOR + 0.55;
        if (shared && y0 < g0 + SHOP + FLOOR * 3.1) continue;
        let x = 0.9 + rand() * 1.4;
        while (x < L - 1.6) {
          const kind = rand(), w = kind < 0.2 ? 2.6 : 0.78;
          if (x + w > L - 0.7) break;
          if (!hx.some(({ x: q, o }) => x + w > q - o.w / 2 - 0.5 && x < q + o.w / 2 + 0.5 && y0 + 2.3 > g0 + o.y0 && y0 < g0 + o.y1)) {
            const pane = (p0: number, p1: number, q0: number, q1: number) => {
              slab(k.g.plain.setCol("#9aa2a7"), F, p0 - 0.06, p1 + 0.06, q0 - 0.06, q1 + 0.06, 0.02, -0.22);
              windowQ(k, F, p0, p1, q0, q1, -0.27);
            };
            if (kind < 0.2) (pane(x, x + w, y0 + 0.2, y0 + 0.75), pane(x, x + w, y0 + 1.35, y0 + 1.9));
            else pane(x, x + w, y0, y0 + 2.25);
          }
          x += w + (rand() < 0.45 ? 0.5 : 1.5 + rand() * 2.2);
        }
      }
    }
    for (const c of polyColliders(r, undefined, g0 - 1, top, 0.9)) k.colliders.push(c);
  }
  // rooftop machines
  const n = O.length;
  for (let i = 0; i < 4; i++) {
    const p = O[(i * 3 + 1) % n], q = O[(i * 3 + 1 + (n >> 1)) % n], t = 0.5, h = masses[0].h;
    if (b.id === "w208907499" && i > 1) break;
    k.g.plain.setCol("#b9bdbe").box(p[0] + (q[0] - p[0]) * t + i * 3.2, g0 + h - 0.8, p[1] + (q[1] - p[1]) * t + i * 2.4, 2.6, 1.7, 2, 0.7);
  }
  for (const s of SIGNS[b.id] ?? []) {
    let best: Wall | null = null, bd = 4, bx = 0;
    const r = positive(O);
    for (let i = 0; i < r.length; i++) {
      const a = r[i], c = r[(i + 1) % r.length], dx = c[0] - a[0], dz = c[1] - a[1], L = Math.hypot(dx, dz);
      const x = ((s.at[0] - a[0]) * dx + (s.at[1] - a[1]) * dz) / L, d = Math.abs((s.at[0] - a[0]) * dz - (s.at[1] - a[1]) * dx) / L;
      if (x > -1 && x < L + 1 && d < bd) (bd = d), (bx = Math.max(s.w / 2 + 0.2, Math.min(L - s.w / 2 - 0.2, x))), (best = { F: new Frame(a[0], 0, a[1], Math.atan2(-dz, dx)), L, a, b: c });
    }
    if (!best) continue;
    nameAt(k, best.F, s.t, bx, g0 + SHOP - 0.42, -0.16, s.w, 0.74, s.col, s.bg, false, 0.6);
    const p = best.F.p(bx, g0 + SHOP, -1.4);
    k.lights.push({ x: p[0], y: p[1] - 0.6, z: p[2], r: 3.2, color: "#ffe9c8" });
  }
}

export function moca(k: Kit, b: Building) {
  const g0 = groundRange(k.world, b.poly).lo, H = 18.5;
  const base: XZ[] = [[263.4, -552.2], [275.2, -563.6], [292.6, -559.8], [298.6, -540], [286.9, -528.4], [269.6, -530.4]];
  const top: XZ[] = [[264.5, -534], [291, -527.5], [298.5, -554], [271, -562]];
  const C: XZ = [281, -545];
  const ang = (p: XZ) => Math.atan2(p[1] - C[1], p[0] - C[0]);
  const B = [...base].sort((p, q) => ang(p) - ang(q)), T = [...top].sort((p, q) => ang(p) - ang(q));
  const g = k.g.shingle, SH = ["#6b7280", "#7c8494", "#5d6472", "#8a92a2"];
  const tri = (p: XZ, yp: number, q: XZ, yq: number, r: XZ, yr: number, i: number) => {
    const mx = (p[0] + q[0] + r[0]) / 3 - C[0], mz = (p[1] + q[1] + r[1]) / 3 - C[1];
    g.setCol(SH[i % 4]).triOut([p[0], yp, p[1]], [q[0], yq, q[1]], [r[0], yr, r[1]], mx, 0.1, mz, [0, yp * 0.25, 3, yq * 0.25, 1.5, yr * 0.25]);
  };
  // walk both rings by angle, always closing the shorter diagonal
  let i = 0, j = 0, n = 0;
  const yb = g0 - 0.6, yt = g0 + H, wrap = (a: number) => ((a + 3 * Math.PI) % (2 * Math.PI)) - Math.PI;
  while (i < B.length || j < T.length) {
    const p = B[i % B.length], q = T[j % T.length], p2 = B[(i + 1) % B.length], q2 = T[(j + 1) % T.length];
    const stepB = i < B.length && (j >= T.length || wrap(ang(p2) - ang(q)) < wrap(ang(q2) - ang(p)));
    if (stepB) (tri(p, yb, p2, yb, q, yt, n++), i++);
    else (tri(p, yb, q, yt, q2, yt, n++), j++);
  }
  cap(k.g.roofFlat.setCol("#7a7d86"), positive(T), undefined, yt - 0.05);
  for (const c of polyColliders(positive(B), undefined, g0 - 1, yt, 0.9)) k.colliders.push(c);
  // strips of window slashed up the north-west face, clear glass at the foot by the entrance
  const W = wallAt([263.4, -552.2], [275.2, -563.6], C);
  for (let m = 0; m < 6; m++) {
    const x = 2.2 + m * 2.3;
    const o = (dx: number, y: number): [number, number, number] => W.F.p(x + dx + (y - g0) * 0.12, y, -0.35);
    k.g.dark.setCol("#7d8d9a").quadOut(o(-0.2, g0 + 5), o(0.2, g0 + 5), o(0.2, g0 + 15), o(-0.2, g0 + 15), -W.F.s, 0, -W.F.c);
  }
  const S = wallAt([269.6, -530.4], [286.9, -528.4], C);
  for (const w of [S]) {
    slab(k.g.dark.setCol("#33424d"), w.F, 1.2, w.L - 1.2, g0 + 0.1, g0 + 3.6, 0.12, -0.1);
    nameAt(k, w.F, "moCa CLEVELAND", w.L / 2, g0 + 4.4, -0.5, 6, 0.8, "#ffffff", "#23262d", false, 0.7);
  }
}
