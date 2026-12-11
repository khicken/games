// The Cleveland Museum of Natural History as rebuilt in December 2024 (DLR Group): a rippling white concrete wave
// over tall glass along the Wade Oval side, the plum-coloured leaning planetarium, older tan blocks behind.
import * as THREE from "three";
import type { Building, XZ } from "./contracts";
import { groundRange, type Kit } from "./buildings-kit";
import { Frame, type V3 } from "./buildings-geo";
import { buildGeneric } from "./buildings";
import { doorsOf } from "./doors";
import { landmarkDoor } from "./interiors-doors";
import { glassDoors, massCol, nameAt } from "./north2-kit";

const FRONTS: XZ[][] = [
  [[-425.8, -797], [-408.7, -796.4], [-398, -807.6], [-387.2, -819.2], [-385.6, -826.2], [-387.8, -831.8], [-397.5, -837.6]],
  [[-403.3, -860.4], [-400.4, -863.3], [-394.4, -866.4], [-386.6, -866.5], [-374.6, -864.5], [-354, -883.3], [-333.9, -901.8]],
];

export function natural(k: Kit, b: Building) {
  buildGeneric(k, { ...b, style: "buff", tint: "#e6d3bd", trim: "#e9e6df", features: [] });
  const lo = groundRange(k.world, b.poly).lo, top = lo + Math.min(b.height, 17.4), WH = "#f4f4f0";
  // The rooms behind the glass are laid out in 4.2 m storeys up from the main door, which is lower than the Oval:
  // a white sill wall hides the strip of the storey below.
  const md = doorsOf(k.world, b)[0], sill = md ? k.world.heightAt(md.x + md.nx, md.z + md.nz) + 0.2 : lo;
  for (const pts of FRONTS) {
    // sample the front every metre or so, outward side on the right of travel
    const S: { x: number; z: number; nx: number; nz: number; s: number }[] = [];
    let s = 0;
    for (let i = 0; i + 1 < pts.length; i++) {
      const [a, c] = [pts[i], pts[i + 1]], dx = c[0] - a[0], dz = c[1] - a[1], L = Math.hypot(dx, dz), n = Math.max(1, Math.round(L / 1.2));
      for (let m = 0; m < n || (i + 2 === pts.length && m === n); m++) S.push({ x: a[0] + (dx * m) / n, z: a[1] + (dz * m) / n, nx: -dz / L, nz: dx / L, s: s + (L * m) / n });
      s += L;
    }
    // smooth the normals round the corners
    const N = S.map((_, i) => {
      let x = 0, z = 0;
      for (let d = -3; d <= 3; d++) {
        const q = S[Math.max(0, Math.min(S.length - 1, i + d))];
        (x += q.nx), (z += q.nz);
      }
      const l = Math.hypot(x, z);
      return [x / l, z / l];
    });
    // which way is out: away from the middle of the museum
    const m0 = S[S.length >> 1], sg = (m0.x + 440) * N[S.length >> 1][0] + (m0.z + 850) * N[S.length >> 1][1] > 0 ? 1 : -1;
    const V = (i: number, off: number, y: number): V3 => [S[i].x + N[i][0] * sg * off, y, S[i].z + N[i][1] * sg * off];
    const g = S.map((p, i) => k.world.heightAt(p.x + N[i][0] * sg, p.z + N[i][1] * sg));
    const rip = (t: number, f: number) => 0.28 * Math.sin(t * 0.95 + f * 2.2) + 0.22 * Math.sin(t * 0.37 - f * 1.3);
    const foot = (i: number) => Math.min(top - 2.4, g[i] + 5.4 + 0.9 * Math.sin(S[i].s * 0.14));
    const head = (i: number) => Math.max(top + 0.5, foot(i) + 2.6) + 0.5 * Math.sin(S[i].s * 0.11 + 1);
    const R = 5, off = (i: number, f: number) => 0.5 + 1.5 * Math.sin(f * 2.4 + 0.2) + rip(S[i].s, f);
    for (let i = 0; i + 1 < S.length; i++) {
      const j = i + 1, ox = N[i][0] * sg, oz = N[i][1] * sg;
      k.g.dark.setCol("#31424e").quadOut(V(i, 0.3, g[i] - 2), V(j, 0.3, g[j] - 2), V(j, 0.3, foot(j) + 0.2), V(i, 0.3, foot(i) + 0.2), ox, 0, oz);
      const yp = sill + 4.2 * Math.ceil((g[i] - sill) / 4.2), nearIn = pts === FRONTS[0] && Math.abs(S[i].s - S[Math.round(S.length * 0.42)].s) < 3;
      if (yp - g[i] < 1.5 && !nearIn) {
        k.g.plain.setCol("#e6e5df").quadOut(V(i, 0.5, g[i] - 2), V(j, 0.5, g[j] - 2), V(j, 0.5, yp), V(i, 0.5, yp), ox, 0, oz);
        k.g.plain.quadOut(V(i, 0.5, yp), V(j, 0.5, yp), V(j, 0.2, yp), V(i, 0.2, yp), 0, 1, 0);
      }
      if (i % 2 === 0) k.g.plain.setCol("#c9cdce").box(V(i, 0.42, 0)[0], g[i] - 0.4, V(i, 0.42, 0)[2], 0.1, foot(i) - g[i] + 0.5, 0.2, Math.atan2(ox, oz));
      const w = k.g.plain;
      for (let r = 0; r < R; r++) {
        const f0 = r / R, f1 = (r + 1) / R, y = (q: number, f: number) => foot(q) + (head(q) - foot(q)) * f;
        // shade the hollows of the ripples a little
        w.setCol(WH, 0.94 + 0.12 * (rip(S[i].s, (f0 + f1) / 2) + 0.5) * 0.5);
        w.quadOut(V(i, off(i, f0), y(i, f0)), V(j, off(j, f0), y(j, f0)), V(j, off(j, f1), y(j, f1)), V(i, off(i, f1), y(i, f1)), ox, 0.3, oz);
      }
      w.setCol("#dddcd6").quadOut(V(i, 0.2, foot(i)), V(j, 0.2, foot(j)), V(j, off(j, 0), foot(j)), V(i, off(i, 0), foot(i)), 0, -1, 0);
      w.setCol(WH).quadOut(V(i, -5, head(i) - 0.4), V(j, -5, head(j) - 0.4), V(j, off(j, 1), head(j)), V(i, off(i, 1), head(i)), 0, 1, 0);
    }
    massCol(k, [...pts, ...[...pts].reverse().map((p, n): XZ => [p[0] - (n % 2 ? 0.8 : 1), p[1] - 1])], lo - 1, top);
    // the way in from the Oval, on the long front
    if (pts === FRONTS[0]) {
      const i = Math.round(S.length * 0.42), p = V(i, 0.5, 0), F = new Frame(p[0], 0, p[2], Math.atan2(-N[i][0] * sg, -N[i][1] * sg)), y = g[i] + 0.06;
      glassDoors(k, F, 0, y, 4, { w: 1.05, h: 2.5, transom: 0.6 });
      landmarkDoor(k, F, b, 0, -0.2, y);
      nameAt(k, F, "CLEVELAND MUSEUM OF NATURAL HISTORY", 0, y + 3.7, -0.25, 9, 0.55, "#ffffff", "#33424d", false, 0.7);
      k.lights.push({ x: V(i, 2.4, 0)[0], y: y + 3.4, z: V(i, 2.4, 0)[2], r: 4, color: "#fff0d8" });
    }
  }
  // Shafran Planetarium (2002): a leaning plum-brown metal drum cut off at a slant
  const r = 9.5, gx = k.world.heightAt(-390, -848.3), h = top - gx + 6.6;
  const cyl = new THREE.CylinderGeometry(r * 0.95, r, h, 28, 1, false), pos = cyl.getAttribute("position");
  for (let i = 0; i < pos.count; i++) if (pos.getY(i) > 0) pos.setY(i, pos.getY(i) - 1 - (pos.getX(i) + pos.getZ(i)) * 0.23);
  cyl.computeVertexNormals();
  k.g.seam.setCol("#5e4540").add(cyl, new THREE.Matrix4().makeTranslation(-390, gx + h / 2 - 0.5, -848.3), "world");
  cyl.dispose();
}
