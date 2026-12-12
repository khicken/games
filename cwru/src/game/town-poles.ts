// Overhead lines the map has no poles for (the lamp props stop where a street has no verge wide enough for them):
// Mayfield Road through Little Italy, Street View May 2026: tall wooden poles on the narrow strip between the kerb and
// the north sidewalk, a crossarm with three wires on top and two telephone cables lower down, running down the hill.
// Pole spacing and the side are from Street View (840, 923 and 975 east); the exact spots are where the strip is.
// Poles go into the base kit, wires into the near kit (nearKit: drawn close up only).

import * as THREE from "three";
import type { XZ } from "./contracts";
import { nearKit, type Kit } from "./buildings-kit";
import { pavementOf } from "./pavement";
import { pointInPoly } from "./world-geom";

const WOOD = "#5b4938", ARM = "#4e4034", WIRE = "#151617", GLASS = "#8f9499";

/** Lines: x range, the z band to look for the unpaved strip in, how far apart the poles stand. */
const LINES = [{ name: "Mayfield Road, north side", x0: 706, x1: 1012, z0: -527, z1: -515, every: 36 }];

export function overheadLines(k: Kit) {
  const data = k.world.data, pav = pavementOf(data);
  const lamps = data.props.filter((p) => p.kind === "lamp");
  const inside = (x: number, z: number) =>
    data.buildings.some((b) => {
      const p = b.poly;
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (const q of p) (x0 = Math.min(x0, q[0])), (x1 = Math.max(x1, q[0])), (z0 = Math.min(z0, q[1])), (z1 = Math.max(z1, q[1]));
      return x > x0 - 0.6 && x < x1 + 0.6 && z > z0 - 0.6 && z < z1 + 0.6 && pointInPoly(x, z, p);
    });
  for (const L of LINES) {
    /** the middle of the unpaved strip between kerb and sidewalk at x, or else just behind the sidewalk */
    const strip = (x: number): number | null => {
      let kerb: number | null = null, back: number | null = null;
      for (let z = L.z0; z < L.z1; ) {
        if (pav.depth(x, z) > 0) { z += 0.1; continue; }
        let e = z;
        while (e < L.z1 && pav.depth(x, e) <= 0) e += 0.1;
        const w = e - z, m = (z + e) / 2, south = pav.depth(x, e + 0.2) > 0;
        if (w > 0.55 && w < 2.2 && south && pav.depth(x, z - 0.3) > 0 && pav.clear(x, m, 0.22)) kerb = m;
        else if (w > 0.8 && south && pav.clear(x, e - 0.45, 0.22)) back = e - 0.45;
        z = e + 0.1;
      }
      return kerb ?? back;
    };
    const poles: XZ[] = [];
    for (let t = L.x0; t <= L.x1; t += L.every)
      for (const d of [0, 1.5, -1.5, 3, -3, 4.5, -4.5, 6, -6, 7.5, -7.5, 9, -9, 10.5, -10.5, 12, -12]) {
        const x = t + d, z = strip(x);
        if (z === null || inside(x, z) || lamps.some((p) => Math.hypot(p.x - x, p.z - z) < 8) || k.doors.some((d) => Math.hypot(d.x - x, d.z - z) < 2.6) || data.trees.some((q) => Math.hypot(q.x - x, q.z - z) < 1.2)) continue;
        poles.push([x, z]);
        break;
      }
    const top = (p: XZ) => k.world.heightAt(p[0], p[1]);
    const cyl = new THREE.CylinderGeometry(0.12, 0.17, 10.6, 8), ins = new THREE.CylinderGeometry(0.035, 0.05, 0.16, 6), M = new THREE.Matrix4();
    const yawOf = (i: number) => { // crossarm across the line
      const q = poles[Math.min(i + 1, poles.length - 1)], o = poles[Math.max(i - 1, 0)];
      return Math.atan2(-(q[1] - o[1]), q[0] - o[0]) + Math.PI / 2;
    };
    poles.forEach((p, i) => {
      const q = poles[Math.min(i + 1, poles.length - 1)], y = top(p), yaw = yawOf(i);
      k.g.plain.setCol(WOOD).add(cyl, M.makeTranslation(p[0], y + 5.3, p[1]));
      k.g.plain.setCol(ARM).box(p[0], y + 9.8, p[1], 2.3, 0.11, 0.09, yaw);
      for (const s of [-1.05, 0, 1.05]) k.g.plain.setCol(GLASS).add(ins, M.makeTranslation(p[0] + Math.cos(yaw) * s, y + 10.04, p[1] - Math.sin(yaw) * s));
      k.g.plain.setCol("#6a6f74").box(p[0], y + 6.85, p[1], 0.3, 0.55, 0.3, yaw); // cable clamps
      k.colliders.push({ minX: p[0] - 0.18, maxX: p[0] + 0.18, minZ: p[1] - 0.18, maxZ: p[1] + 0.18, minY: y - 0.2, maxY: y + 10.6 });
      if (i === poles.length - 1) return;
      const D = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (D > 80) return; // a gap with no strip for a pole: leave it unstrung
      const yq = top(q), ya = yawOf(i + 1), near = nearKit(k, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
      const off = (s: number, at: XZ, a: number): XZ => [at[0] + Math.cos(a) * s, at[1] - Math.sin(a) * s];
      for (const [s, h, sag, r] of [[-1.05, 10.12, 0.018, 0.024], [0, 10.12, 0.018, 0.024], [1.05, 10.12, 0.018, 0.024], [0.2, 7.3, 0.03, 0.05], [0.2, 6.95, 0.034, 0.035]]) {
        const A = off(s, p, yaw), B = off(s, q, ya), n = 6;
        let prev = new THREE.Vector3(A[0], y + h, A[1]);
        for (let j = 1; j <= n; j++) {
          const t = j / n, cur = new THREE.Vector3(A[0] + (B[0] - A[0]) * t, y + h + (yq - y) * t - 4 * sag * D * t * (1 - t), A[1] + (B[1] - A[1]) * t);
          const len = prev.distanceTo(cur), dir = cur.clone().sub(prev).normalize();
          const box = new THREE.BoxGeometry(r, r, len);
          M.compose(prev.clone().add(cur).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir), new THREE.Vector3(1, 1, 1));
          near.g.plain.setCol(WIRE).add(box, M);
          box.dispose();
          prev = cur;
        }
      }
    });
    cyl.dispose();
    ins.dispose();
  }
}
