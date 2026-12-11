// The Den by Denny's (the old Silver Spartan Diner), 11419 Bellflower Road: a chrome 1950s-style dining car with a red
// neon line, sunburst panels over the windows and a taller porch with the bulb-lit DEN sign. From the University
// Circle photos (memory/cwru-buildings-north.md).
import type { Building, XZ } from "./contracts";
import type { V3 } from "./buildings-geo";
import { cap, groundRange, walls, type Kit } from "./buildings-kit";
import { offset, positive } from "./buildings-shape";
import { buildingDoors } from "./doors";
import { along, face, letters, massCol, pickNearest, sides, slab, type Wall } from "./building-kit";
import { colBox, signAt, windowQ } from "./landmarks-kit";

const RED = "#e2231a", CHROME = "#dfe4e8";

/** A band of chrome between two rings (bottom, top), in strips from the colours given: what polished steel mirrors. */
function chrome(k: Kit, r0: XZ[], y0: number, r1: XZ[], y1: number, cols: string[]) {
  const g = k.g.steel, n = cols.length;
  cols.forEach((c, j) => {
    g.setCol(c, 0.74);
    const t0 = j / n, t1 = (j + 1) / n;
    r0.forEach((_, i) => {
      const e = (i + 1) % r0.length, P = (m: number, t: number): V3 => [r0[m][0] + (r1[m][0] - r0[m][0]) * t, y0 + (y1 - y0) * t, r0[m][1] + (r1[m][1] - r0[m][1]) * t];
      const ox = r0[e][1] - r0[i][1], oz = r0[i][0] - r0[e][0], l = Math.hypot(ox, oz) || 1;
      g.quadOut(P(i, t0), P(e, t0), P(e, t1), P(i, t1), ox / l, 0.4, oz / l);
    });
  });
}

/** Overhanging eave: flat soffit, chrome fascia with the neon line, rolled top, roof. */
function eave(k: Kit, ring: XZ[], y: number, h: number) {
  const r = positive(ring), o = offset(r, 0.42), g = k.g.plain.setCol("#8d9294");
  r.forEach((_, i) => {
    const e = (i + 1) % r.length;
    g.quadOut([r[i][0], y, r[i][1]], [r[e][0], y, r[e][1]], [o[e][0], y, o[e][1]], [o[i][0], y, o[i][1]], 0, -1, 0);
  });
  chrome(k, o, y, o, y + 0.22, ["#8f989c", "#cdd4d8"]);
  walls(k.g.plain.setCol(RED), offset(r, 0.46), y + 0.22, y + 0.3, 0, null);
  chrome(k, o, y + 0.3, o, y + h, ["#505c57", "#39453f", "#5d6a6c", "#d3dce2", "#eef2f5"]);
  let a = o, ya = y + h;
  for (const [d, dy, c] of [[0.36, 0.14, "#f4f7f9"], [0.2, 0.28, "#e3e9ee"], [-0.05, 0.36, "#c4d2de"], [-0.4, 0.38, "#d9dfe3"]] as const) {
    const b = offset(r, d);
    chrome(k, a, ya, b, y + h + dy, [c]);
    (a = b), (ya = y + h + dy);
  }
  cap(k.g.roofFlat.setCol("#b9bcbc"), a, undefined, ya);
}

/** One wall of the dining car: fluted skirt, windows, sunbursts. */
function side(k: Kit, w: Wall, y: number, o: { windows?: boolean; from?: number; to?: number; posters?: number }) {
  const F = w.F, x0 = o.from ?? 0, x1 = o.to ?? w.L, g = k.g.steel;
  face(g.setCol("#3f4a43"), F, x0, x1, y - 1.2, y + 1.08, -0.02);
  g.setCol("#8f9c98");
  for (let x = x0 + 0.06; x < x1 - 0.06; x += 0.17) face(g, F, x, x + 0.09, y - 1, y + 1.05, -0.04);
  slab(g.setCol(CHROME), F, x0, x1, y + 1.05, y + 1.12, 0.06);
  // sunbursts over the windows
  const n = Math.max(1, Math.round((x1 - x0) / 2.2)), st = (x1 - x0) / n, ys = y + 2.04, yt = y + 2.72;
  for (let i = 0; i < n; i++) {
    const a = x0 + st * i, c = a + st / 2;
    const rim: [number, number][] = [[a, ys], [a, yt], ...[0.14, 0.28, 0.4, 0.5, 0.6, 0.72, 0.86].map((t): [number, number] => [a + st * t, yt]), [a + st, yt], [a + st, ys]];
    for (let j = 0; j + 1 < rim.length; j++) g.setCol(["#c3cbce", "#586361", "#98a3a6", "#333d3b"][j % 4]).triOut(F.p(c, ys, -0.03), F.p(rim[j][0], rim[j][1], -0.03), F.p(rim[j + 1][0], rim[j + 1][1], -0.03), -F.s, 0, -F.c);
    if (!o.windows) {
      face(g.setCol("#aab3b5"), F, a, a + st, y + 1.12, ys, -0.03);
      continue;
    }
    const p = k.g.plain, b = a + st;
    if (i < (o.posters ?? 0)) face(p.setCol("#dd7a66"), F, a + 0.08, b - 0.08, y + 1.14, ys, -0.04);
    else {
      windowQ(k, F, a, b, y + 1.12, ys, -0.03);
      face(p.setCol("#16181a"), F, a, b, y + 1.14, y + 1.34, -0.04);
    }
    p.setCol("#e9ecec");
    for (const x of [a, b]) face(p, F, Math.max(x0, x - 0.06), Math.min(x1, x + 0.06), y + 1.12, ys, -0.05);
    face(p, F, a, b, y + 1.12, y + 1.17, -0.05);
    face(p, F, a, b, ys - 0.05, ys, -0.05);
  }
  slab(g.setCol("#e6ebee"), F, x0, x1, yt, yt + 0.05, 0.07);
}

export function den(k: Kit, b: Building) {
  const P = positive(b.poly), { lo } = groundRange(k.world, P);
  buildingDoors(k, b, { look: false });
  const d = k.doors[k.doors.length - 1], y = d.y;
  d.w = 1.9;
  // the car, and the porch on its south-east side (its walls run back into the car)
  const car: XZ[] = positive([[176.8, -898.7], [163.6, -885.7], [170.7, -878.2], [183.6, -891.7]]);
  const mid: XZ = [d.x - d.nx * 0.5, d.z - d.nz * 0.5], tx = -d.nz, tz = d.nx;
  const at = (s: number, o: number): XZ => [mid[0] + tx * s + d.nx * o, mid[1] + tz * s + d.nz * o];
  const porch = positive([at(-1.9, 0), at(1.9, 0), at(1.9, -3.6), at(-1.9, -3.6)]);
  walls(k.g.steel.setCol("#9aa3a6"), car, lo - 1, y + 3.4, 0, null);
  walls(k.g.steel.setCol("#9aa3a6"), porch, lo - 1, y + 3.9, 0, null);
  massCol(k, P, lo - 1, y + 4, 0.5);
  for (const w of sides(car)) {
    const front = w === pickNearest(sides(car), mid) || (Math.abs(-w.F.s - d.nx) < 0.2 && Math.abs(-w.F.c - d.nz) < 0.2);
    if (front) {
      const x = along(w, mid[0], mid[1]);
      side(k, w, y, { windows: true, to: x - 1.9 });
      side(k, w, y, { windows: true, from: x + 1.9, posters: 2 });
    } else side(k, w, y, { windows: w.L < 14 || -w.F.s * d.nx - w.F.c * d.nz > -0.5 });
  }
  eave(k, car, y + 2.78, 0.72);
  eave(k, porch, y + 2.98, 0.95);
  const ws = sides(porch), f = pickNearest(ws, mid), F = f.F, c = along(f, mid[0], mid[1]);
  for (const w of ws) if (w !== f && Math.abs(w.F.s * F.s + w.F.c * F.c) < 0.3) side(k, w, y, { windows: true });
  // front: fluted pillars either side of white double doors
  const g = k.g.steel;
  for (const s of [-1, 1])
    for (let i = 0; i < 7; i++) face(g.setCol(i % 2 ? "#454f4e" : "#a9b4b6"), F, c + s * 1.45 + (i - 3.5) * 0.12, c + s * 1.45 + (i - 2.5) * 0.12, y - 0.6, y + 2.98, -0.03);
  face(g.setCol("#8a9496"), F, c - 1.06, c + 1.06, y - 0.6, y + 2.98, -0.02);
  const p = k.g.plain;
  face(k.g.dark.setCol("#26323a"), F, c - 0.95, c + 0.95, y - 2.6, y + 2.12, -0.04);
  face(k.g.dark.setCol("#26323a"), F, c - 0.95, c + 0.95, y + 2.2, y + 2.75, -0.04);
  p.setCol("#eef0f0");
  for (const x of [-1, -0.07, 0.07, 1]) slab(p, F, c + x - 0.07, c + x + 0.07, y, y + 2.8, 0.09);
  for (const [h, t] of [[0, 0.24], [0.82, 0.1], [2.1, 0.12], [2.74, 0.08]]) slab(p, F, c - 1, c + 1, y + h, y + h + t, 0.09);
  for (const s of [-1, 1]) slab(p, F, c + s * 0.17 - 0.02, c + s * 0.17 + 0.02, y + 0.95, y + 1.35, 0.2);
  // the sign: a white board on the porch's fascia, roof line over bulb letters
  const zs = -0.5, yb = y + 2.95, red = k.g.plain;
  F.box(p.setCol("#f2f1ec"), c, yb, zs, 1.7, 1.1, 0.16);
  signAt(k, F, c, yb + 0.55, zs - 0.1, 1.66, 1.06, [
    { text: "THE", size: 0.17, y: 0.15, weight: "600", family: "Helvetica, Arial, sans-serif" },
    { text: "BY DENNY'S", size: 0.14, y: 0.88, weight: "600", family: "Helvetica, Arial, sans-serif" },
  ], "#2b2b2b", "#f2f1ec");
  letters(k, F, "DEN", c, yb + 0.3, zs - 0.12, 0.4, "#4a1f18", "plain", 0.2, 0.1);
  for (let i = 0; i < 12; i++) F.box(red.setCol("#ffd36a"), c + 0.42 - (i % 6) * 0.17, yb + 0.36 + Math.floor(i / 6) * 0.22, zs - 0.23, 0.045, 0.045, 0.03);
  for (const s of [-1, 1]) p.setCol("#2b2b2b").quadOut(F.p(c + s * 0.62, yb + 0.78, zs - 0.12), F.p(c, yb + 0.98, zs - 0.12), F.p(c, yb + 1.02, zs - 0.12), F.p(c + s * 0.62, yb + 0.82, zs - 0.12), -F.s, 0, -F.c);
  const L = F.p(c, y + 2.7, -1.2);
  k.lights.push({ x: L[0], y: L[1], z: L[2], r: 3, color: "#fff0d0" });
  const o = offset(car, 0.6);
  o.forEach((q, i) => {
    const e = o[(i + 1) % o.length];
    for (const t of [0.1, 0.5, 0.9]) k.lights.push({ x: q[0] + (e[0] - q[0]) * t, y: y + 3.05, z: q[1] + (e[1] - q[1]) * t, r: 1.2, color: "#ff4030" });
  });
  // machines on the roof, and the white cold store behind on the courts' side
  const B = pickNearest(sides(car), [170.2, -892.2]);
  for (const [x, z] of [[4, 2.4], [14, 2.4], [4.5, 7.6], [13.5, 7.4]]) B.F.box(k.g.seam.setCol("#c6c8c8"), x, y + 3.85, z, 1.9, 1, 1.6);
  B.F.box(k.g.seam.setCol("#8d8f90"), 9, y + 3.85, 5, 3.4, 0.5, 0.7);
  B.F.box(k.g.plain.setCol("#c9c8c2"), B.L * 0.48, lo - 0.6, -1.4, 5.4, y + 3 - lo, 2.8);
  colBox(k, B.F, B.L * 0.48, -1.4, 5.4, 2.8, lo - 0.6, y + 2.4);
}
