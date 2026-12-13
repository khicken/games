// Cleveland Botanical Garden: the zigzag crystal glasshouse (2003) along East Boulevard, the black-roofed hall behind
// it and the white-roofed hall and pavilion to the north. From Google Earth 3D (2023).
import type { Building, XZ } from "./contracts";
import type { V3 } from "./buildings-geo";
import { cap, groundRange, type Kit } from "./buildings-kit";
import { centroid, pointInRing, positive } from "./buildings-shape";
import { quadGlass } from "./building-kit";
import { doorsOf } from "./doors";
import { course, mass, massCol, nameAt, slab } from "./north2-kit";
import { along, glass, sideAt, sides } from "./north2-nrv";

/** One facet of the glasshouse: see-through glass (the building's spec: clear, pale) in a white grid. A-B is the foot,
 *  C over B, D over A. The glass is `quadGlass` (buildings-glass.ts lobbyGlass), so the plants inside show. */
function facet(k: Kit, A: V3, B: V3, C: V3, D: V3, nu: number, nv: number, out: V3) {
  const at = (u: number, v: number): V3 => [0, 1, 2].map((i) => (A[i] + (B[i] - A[i]) * u) * (1 - v) + (D[i] + (C[i] - D[i]) * u) * v) as V3;
  quadGlass(k).quadOut(A, B, C, D, ...out);
  const l = Math.hypot(...out), o = out.map((c) => (c / l) * 0.07) as V3, up = (p: V3): V3 => [p[0] + o[0], p[1] + o[1], p[2] + o[2]];
  const wu = 0.07 / Math.max(1, Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2])), wv = 0.07 / Math.max(1, Math.hypot(D[0] - A[0], D[1] - A[1], D[2] - A[2])), g = k.g.plain.setCol("#f4f6f4");
  for (let i = 0; i <= nu; i++) {
    const u = i / nu, q = i % 3 ? wu * 0.6 : wu * 1.2;
    g.quadOut(up(at(u - q, 0)), up(at(u + q, 0)), up(at(u + q, 1)), up(at(u - q, 1)), ...out);
  }
  for (let j = 0; j <= nv; j++) {
    const v = j / nv, q = wv * 1.2;
    g.quadOut(up(at(0, v - q)), up(at(1, v - q)), up(at(1, v + q)), up(at(0, v + q)), ...out);
  }
}

/** What shows through the glasshouse: a paved floor, palms, broadleaf trees and low beds (Madagascar and Costa Rica
 *  biomes, guessed from photos of the glass). Plain merged boxes and fronds, drawn once with the building. */
function plants(k: Kit, ring: XZ[], fy: number) {
  const g = k.g.plain, h = (a: number, b: number) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
  cap(g.setCol("#8a7c68"), ring, undefined, fy);
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const [x, z] of ring) (x0 = Math.min(x0, x)), (x1 = Math.max(x1, x)), (z0 = Math.min(z0, z)), (z1 = Math.max(z1, z));
  const GREENS = ["#3f6b34", "#4d7a3a", "#2f5a2c", "#5b8a42", "#6a8f3a"];
  for (let x = x0 + 1.5; x < x1 - 1; x += 2.6)
    for (let z = z0 + 1.5; z < z1 - 1; z += 2.6) {
      const r = h(x, z), px = x + (h(z, x) - 0.5) * 1.8, pz = z + (r - 0.5) * 1.8;
      if (!pointInRing(ring, px, pz) || !pointInRing(ring, px + 1.2, pz) || !pointInRing(ring, px - 1.2, pz) || !pointInRing(ring, px, pz + 1.2) || !pointInRing(ring, px, pz - 1.2)) continue;
      const col = GREENS[Math.floor(h(px, pz) * GREENS.length)];
      if (r < 0.3) {
        // a palm: a ringed trunk and drooping fronds
        const th = 4 + h(px + 1, pz) * 6, top = fy + th;
        g.setCol("#7a6a52").box(px, fy, pz, 0.32, th, 0.32, r * 9);
        g.setCol(col);
        for (let f = 0; f < 7; f++) {
          const a = (f / 7) * Math.PI * 2 + r * 5, L = 2.2 + h(f, px) * 1.2, cx = Math.cos(a), cz = Math.sin(a), sx = -cz * 0.35, sz = cx * 0.35;
          const tip: V3 = [px + cx * L, top - 1.1, pz + cz * L], mid: V3 = [px + cx * L * 0.5, top + 0.25, pz + cz * L * 0.5];
          for (const o of [1, -1]) {
            g.quadOut([px, top, pz], [mid[0] + sx, mid[1], mid[2] + sz], tip, [mid[0] - sx, mid[1], mid[2] - sz], 0, o, 0);
          }
        }
      } else if (r < 0.62) {
        // a broadleaf tree: a short trunk under a few stacked leaf masses
        const th = 2 + h(px, pz + 2) * 3;
        g.setCol("#6b5a44").box(px, fy, pz, 0.22, th, 0.22, 0);
        for (let m = 0; m < 3; m++) {
          const s = 2.4 - m * 0.55, oy = th - 0.4 + m * 1.0;
          g.setCol(GREENS[(m + Math.floor(r * 10)) % GREENS.length]).box(px + (h(m, px) - 0.5) * 0.8, fy + oy, pz + (h(px, m) - 0.5) * 0.8, s, 1.3, s, r * 7 + m);
        }
      } else {
        // a low bed of ferns and shrubs
        for (let m = 0; m < 3; m++) g.setCol(GREENS[(m + Math.floor(r * 7)) % GREENS.length]).box(px + (h(m, pz) - 0.5) * 1.6, fy, pz + (h(pz, m) - 0.5) * 1.6, 0.9 + h(m, m + px), 0.5 + h(px, m) * 0.9, 0.9 + h(m + pz, m), r * 11 + m);
      }
    }
}

export function botanical(k: Kit, b: Building) {
  const p = b.poly, { lo } = groundRange(k.world, p), WALL = "#e9e3d6", ds = doorsOf(k.world, b);
  // the glasshouse: the zigzag street wall (south to north) with its height, and the line it comes down to behind
  const W: XZ[] = [...p.slice(28), p[0]], HT = [6.5, 8, 10, 12.5, 13, 15.5, 16, 14.5, 11.5];
  const I: XZ[] = [[-110.9, -731], [-112.5, -740], [-110, -749], [-112.5, -759], [-107.5, -770], [-112, -781], [-107.5, -793], [-113, -803], [-109.4, -827]];
  I[8] = [-112.5, -812];
  const base = groundRange(k.world, [...W, ...I.slice(1, 7)]).lo, c = centroid([...W, ...I]);
  const y = (q: XZ) => k.world.heightAt(q[0], q[1]);
  // each wall leans in a little
  const R: V3[] = W.map((q, i) => { const t: XZ = [q[0] + (c[0] - q[0]) * 0.1 - 1, q[1]]; return [t[0], base + HT[i], t[1]]; });
  // the two halls and the pavilion
  const H = positive([...p.slice(9, 28), ...I.slice(1, 6)]), NH = positive([...I.slice(5), p[0], p[1], p[2], p[3], p[8], p[9]]), PV = positive(p.slice(3, 9));
  const G = { H: groundRange(k.world, H), NH: groundRange(k.world, NH), PV: groundRange(k.world, PV) };
  const yH = Math.max(lo + 7.2, G.H.hi + 4.6), yN = Math.max(lo + 5.8, G.NH.hi + 4), yP = Math.max(lo + 4.8, G.PV.hi + 3.4);
  const IN: V3[] = I.map((q, i) => [q[0], (i <= 5 ? yH : yN) + 0.1, q[1]]);
  for (let i = 0; i + 1 < W.length; i++) {
    const a = W[i], e = W[i + 1], L = Math.hypot(e[0] - a[0], e[1] - a[1]), n: V3 = [-(e[1] - a[1]) / L, 0.12, (e[0] - a[0]) / L];
    const out: V3 = n[0] * ((a[0] + e[0]) / 2 - c[0]) + n[2] * ((a[1] + e[1]) / 2 - c[1]) >= 0 ? n : [-n[0], 0.12, -n[2]], f = base + 0.5;
    facet(k, [a[0], f, a[1]], [e[0], f, e[1]], R[i + 1], R[i], Math.max(3, Math.round(L / 1.1)), Math.max(4, Math.round(HT[i] / 2)), out);
    facet(k, R[i], R[i + 1], IN[i + 1], IN[i], Math.max(3, Math.round(L / 1.1)), 7, [-0.35, 1, 0]);
    // stone foot
    k.g.ashlar.setCol("#cfc7b6").quadOut([a[0], Math.min(y(a), y(e)) - 1, a[1]], [e[0], Math.min(y(a), y(e)) - 1, e[1]], [e[0], f, e[1]], [a[0], f, a[1]], ...out);
  }
  const gh = [...W, ...[...I].reverse()];
  massCol(k, positive(gh), base - 1, base + 8);
  // north end wall of the glasshouse
  for (const [i, o] of [[0, 1], [8, -1]] as const) facet(k, [W[i][0], base, W[i][1]], [I[i][0], base, I[i][1]], IN[i], R[i], 5, 5, [0, 0, o]);
  plants(k, positive(gh), base + 0.5);

  for (const [ring, top, edge, roof] of [[H, yH, "#2f333a", "#33373f"], [NH, yN, "#efece4", "#e6e4de"], [PV, yP, "#3a3f46", "#3a3f48"]] as const) {
    const g = groundRange(k.world, ring);
    mass(k, ring, g.lo - 1.5, top, "ashlar", WALL);
    massCol(k, ring, g.lo - 1.5, top);
    course(k, ring, top - 0.75, top + 0.15, ring === H ? 0.9 : 0.45, edge, "plain");
    cap(k.g.roofFlat.setCol(roof), ring, undefined, top + 0.14);
    course(k, ring, g.lo - 1.5, g.lo + 0.4, 0.06, "#a59b88", "plain");
    for (const w of sides(ring)) {
      const m = w.F.p(w.L / 2, 0, -0.6);
      if (w.L < 2.4 || m[0] > -104 || (m[0] > -124 && m[2] < -735 && m[2] > -818)) continue; // inside the glasshouse
      const gy = k.world.heightAt(m[0], m[2]), n = Math.max(1, Math.round(w.L / 5));
      if (top - gy < 3) continue;
      for (let i = 0; i < n; i++) {
        const x0 = (w.L * i) / n + 0.45, x1 = (w.L * (i + 1)) / n - 0.45, q = w.F.p((x0 + x1) / 2, 0, 0);
        if (x1 - x0 < 1.2 || ds.some((d) => Math.hypot(d.x - q[0], d.z - q[2]) < (x1 - x0) / 2 + d.w / 2 + 0.4)) continue;
        const a = k.world.heightAt(q[0] - w.F.s, q[2] - w.F.c);
        if (n > 1 && i % 3 === 2) {
          for (const s of [0.3, 0.7]) slab(k.g.ashlar.setCol("#d9cfba"), w.F, x0 + (x1 - x0) * s - 0.15, x0 + (x1 - x0) * s + 0.15, a - 0.5, top - 0.8, 0.12);
        } else glass(k, w, x0, x1, a + 0.15, top - 1.1, { col: "#33434e", frame: "#e9e5da", step: 1.4 });
      }
    }
  }
  // a long skylight on the black roof
  const sk = sideAt(H, -146.3, -753.8);
  sk.F.box(k.g.plain.setCol("#e6e8e8"), sk.L / 2, yH, 12, 2, 0.7, 14);
  k.g.seam.setCol("#9fb0b4");
  sk.F.box(k.g.seam, sk.L / 2, yH + 0.68, 12, 1.6, 0.15, 13.6);
  // the name beside the door
  const d = ds.find((q) => q.main) ?? ds[0];
  if (d) {
    const w = sides(H).reduce((m, s) => (Math.hypot((s.a[0] + s.b[0]) / 2 - d.x, (s.a[1] + s.b[1]) / 2 - d.z) < Math.hypot((m.a[0] + m.b[0]) / 2 - d.x, (m.a[1] + m.b[1]) / 2 - d.z) ? s : m));
    const x = along(w, d.x, d.z), gy = k.world.heightAt(d.x + d.nx, d.z + d.nz);
    nameAt(k, w.F, "CLEVELAND BOTANICAL GARDEN", Math.min(w.L - 3, Math.max(3, x)), yH - 0.3, -0.96, 6, 0.6, "#f2f1ec", "#2f333a", false, 0.75);
    // flat entrance canopy
    w.F.box(k.g.plain.setCol("#e9e6df"), x, gy + 2.85, -1.1, 5, 0.22, 2.2);
    const l = w.F.p(x, 0, -1.2);
    k.lights.push({ x: l[0], y: gy + 2.7, z: l[2], r: 3, color: "#fff0d8" });
  }
}
