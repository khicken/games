// Hovorka Atrium, Bingham's brick, and the Michelson-Morley monument. Sources: memory/cwru-buildings-quad.md.
import * as THREE from "three";
import type { Building, XZ } from "./contracts";
import type { Kit } from "./buildings-kit";
import { clean, polyColliders, positive } from "./buildings-shape";
import { DOORS } from "./data/doors";
import { Frame } from "./buildings-geo";
import { fit } from "./landmarks-kit";
import { localX, localZ, type Skin } from "./landmarks-quad-halls";
import { flatTop, wallAt, win, type Wall } from "./landmarks-quad-kit";

// Bingham (1927): red-brown brick over a sandstone base, big white many-paned windows, sandstone band under the top floor.
const east = (w: Wall) => (w.a[0] + w.b[0]) / 2 > 119; // the lower wing, by the LiDAR
export const bingham: Skin = {
  g: "buff", col: "#c48f78", st: 4.5, y1: 1.7, bay: 4, w: 2.9, h: 2.8, cols: 4, rows: 4, frame: "#efeee9", sill: "#cdbd9c",
  base: { col: "#cdbb98", h: 1.35 }, cope: "#c9b893", pent: "#9c7f6d", at: [99.5, 216.5],
  rings: [
    { poly: [[82.9, 194.1], [81.8, 195.1], [84.8, 198.8], [86.5, 200.6], [87.9, 199.5], [107.3, 221.7], [118.5, 211.5], [106.8, 198.6], [115.4, 191.1], [104.6, 178], [116.2, 163.5], [106.2, 152.3], [92.4, 164.3], [91.8, 163.5], [85.4, 168.9], [86.3, 169.9], [72.4, 182]], height: 15.3 },
    { poly: [[115.4, 191.1], [127.4, 204.6], [157.3, 178.5], [144.2, 163.8], [133.8, 172.8], [127, 164.8], [128.9, 163], [123.5, 157], [116.2, 163.5], [104.6, 178]], height: 12.3 },
    { poly: [[106, 197.3], [115.1, 189.4], [104.6, 177.4], [95.5, 185.2]], height: 20.3 },
    { poly: [[142.7, 189.2], [148, 184.6], [138.1, 173.3], [132.9, 177.9]], height: 15.9 },
  ],
  wall: (w) => (east(w) ? { st: 3.7, y1: 1.3, h: 2.35 } : undefined),
  more: (k, b, q) => {
    const r = fit(k, b).outer;
    for (let i = 0; i < r.length; i++) {
      const w = wallAt(r[i], r[(i + 1) % r.length]);
      w.F.box(k.g.ashlar.setCol("#cdbb98"), w.L / 2, q + (east(w) ? 7.85 : 9.8), -0.02, w.L + 0.2, 0.5, 0.3);
    }
  },
};

// Hovorka Atrium: clear glass in a white steel grid, floor to roof, a white canopy over the doors on the Adelbert side.
export function hovorka(k: Kit, b: Building) {
  const r = positive(clean(b.poly)), f = fit(k, b), lo = f.lo, top = lo + b.height, P = k.g.plain, doors = DOORS[b.id] ?? [];
  const rows = Math.max(1, Math.round((top - lo) / 1.65)), hh = (top - lo) / rows;
  for (let i = 0; i < r.length; i++) {
    const w = wallAt(r[i], r[(i + 1) % r.length]);
    if (w.L < 0.3) continue;
    const n = Math.max(1, Math.round(w.L / 1.7));
    P.setCol("#e4e6e3");
    w.F.box(P, w.L / 2, lo - 0.6, 0.05, w.L, 0.7, 0.1);
    for (let y = 0; y < rows; y += 2) win(k, w.F, { x0: 0, x1: w.L, y0: lo + 0.1 + y * hh, y1: Math.min(top, lo + (y + 2) * hh) }, 0, { cols: n, rows: 2, frame: "#e9ece9", depth: 0.02, t: 0.07 });
    for (let j = 0; j <= n; j += 3) w.F.box(P.setCol("#dfe3e0"), (w.L * j) / n, lo, -0.02, 0.16, top - lo, 0.2);
    for (const d of doors)
      if (Math.abs(localZ(w, d)) < 0.8) {
        const x = localX(w, d), y = k.world.heightAt(d[0], d[1]);
        if (x < 0 || x > w.L) continue;
        w.F.box(P.setCol("#eceeea"), x, y + 3.1, -1.5, 7, 0.22, 3);
        w.F.box(P.setCol("#d7dad6"), x, y + 3.32, -1.5, 7.1, 0.06, 3.1);
        k.lights.push({ x: w.F.p(x, 0, -1)[0], y: y + 2.9, z: w.F.p(x, 0, -1)[2], r: 2.6, color: "#fff0d6" });
      }
  }
  flatTop(k, r, top, 0.35, "#e2e5e2");
  for (const c of polyColliders(r, undefined, lo - 1, top, 0.6)) k.colliders.push(c);
  // the sandstone name block on the Adelbert steps before the doors (the steps: build-campus.mjs)
  const d = doors[0];
  if (d) {
    const F = new Frame(d[0] + Math.sin((d[2] * Math.PI) / 180) * 10.5, 0, d[1] - Math.cos((d[2] * Math.PI) / 180) * 10.5, (-d[2] * Math.PI) / 180);
    const y = k.world.heightAt(F.ox, F.oz) + 0.25, A = k.g.ashlar;
    F.box(A.setCol("#d3b992"), 0, y - 0.6, 0, 3.4, 1.8, 2.2);
    F.box(A.setCol("#dcc5a1"), 0, y + 1.2, 0, 3.6, 0.14, 2.4);
    for (const s of [-1, 1]) F.box(k.g.plain.setCol("#33302c"), 0, y + 0.35, s * 1.1, 2.6, 0.65, 0.06);
    const K = (lx: number, lz: number): XZ => { const v = F.p(lx, 0, lz); return [v[0], v[2]]; };
    for (const c of polyColliders(positive([K(-1.7, -1.1), K(1.7, -1.1), K(1.7, 1.1), K(-1.7, 1.1)]), undefined, y - 0.6, y + 1.3, 0.3)) k.colliders.push(c);
  }
}

/** Michelson-Morley Fountain ("the lipstick"): a steel pillar, its top cut on a slant, on a low stone mound; since 2026 a
 *  curved bench wall on the Susi side. */
export function michelsonMorley(k: Kit) {
  const cx = -52, cz = 21.4, W = k.world, y = W.heightAt(cx, cz), px = -52.3, pz = 20.9, H = 8.4, R = 0.36, n = 20;
  const g = k.g.ashlar.setCol("#a39b90"), P = k.g.plain;
  const pt = (r: number, i: number, yy: number) => { const a = (i / n) * Math.PI * 2; return [cx + Math.cos(a) * r, yy, cz + Math.sin(a) * r] as [number, number, number]; };
  for (let i = 0; i < n; i++) {
    const m = ((i + 0.5) / n) * Math.PI * 2, c = Math.cos(m), s = Math.sin(m);
    g.setCol("#a39b90").quadOut(pt(2.9, i, y - 0.3), pt(2.9, i + 1, y - 0.3), pt(0.9, i + 1, y + 0.75), pt(0.9, i, y + 0.75), c, 1, s, [i, 0, i + 1, 0, i + 1, 2, i, 2]);
    g.triOut(pt(0.9, i, y + 0.75), pt(0.9, i + 1, y + 0.75), [cx, y + 0.78, cz], 0, 1, 0);
    P.setCol("#b9b3a8").quadOut(pt(3.15, i, y + 0.16), pt(3.15, i + 1, y + 0.16), pt(2.6, i + 1, y + 0.16), pt(2.6, i, y + 0.16), 0, 1, 0);
    P.quadOut(pt(3.15, i, y - 0.3), pt(3.15, i + 1, y - 0.3), pt(3.15, i + 1, y + 0.16), pt(3.15, i, y + 0.16), c, 0, s);
  }
  // the pillar: polished steel, slanted tip
  const q = (i: number, yy: number) => { const a = (i / 16) * Math.PI * 2; return [px + Math.cos(a) * R, yy, pz + Math.sin(a) * R] as [number, number, number]; };
  const tip = (i: number) => y + H - 0.9 * (0.5 + 0.5 * Math.cos((i / 16) * Math.PI * 2 - 0.8)), c0 = new THREE.Color();
  for (let i = 0; i < 16; i++) {
    const m = ((i + 0.5) / 16) * Math.PI * 2;
    c0.setHSL(0.58, 0.04, 0.45 + 0.18 * Math.sin(m * 2 + 0.6));
    k.g.steel.setCol("#" + c0.getHexString()).quadOut(q(i, y + 0.7), q(i + 1, y + 0.7), q(i + 1, tip(i + 1)), q(i, tip(i)), Math.cos(m), 0, Math.sin(m));
    k.g.steel.setCol("#b9bec1").triOut(q(i, tip(i)), q(i + 1, tip(i + 1)), [px, y + H - 0.45, pz], 0, 1, 0);
  }
  k.colliders.push({ minX: cx - 2.1, maxX: cx + 2.1, minZ: cz - 2.1, maxZ: cz + 2.1, minY: y - 0.5, maxY: y + 1 });
  k.colliders.push({ minX: px - R, maxX: px + R, minZ: pz - R, maxZ: pz + R, minY: y, maxY: y + H });
  // bench wall, quarter circle on the Susi side (fall 2026 aerial)
  for (let i = 0; i < 9; i++) {
    const a = 1.52 + ((i + 0.5) / 9) * 1.58, x = cx + Math.cos(a) * 7.6, z = cz + Math.sin(a) * 7.6, gy = W.heightAt(x, z);
    const F = new Frame(x, 0, z, Math.PI / 2 - a);
    F.box(k.g.ashlar.setCol("#cfc9bd"), 0, gy - 0.4, 0, 1.5, 0.86, 0.5);
    k.colliders.push({ minX: x - 0.6, maxX: x + 0.6, minZ: z - 0.6, maxZ: z + 0.6, minY: gy - 0.4, maxY: gy + 0.46 });
  }
}
