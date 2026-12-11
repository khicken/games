// Hand-built landmarks south and west of Euclid Ave (Wade Park / Uptown), registered in landmarks.ts:
// the Cleveland Museum of Art (1916 marble building, Breuer wing, Vinoly wings and atrium), MOCA Cleveland,
// the Natural History museum and the Botanical Garden, plus Severance Hall in its real grey limestone.
// Everything goes into the shared per-material geometry (no new draw calls).
import * as THREE from "three";
import type { Building, XZ } from "./contracts";
import { Frame, type Geo, type V3 } from "./buildings-geo";
import { band, cap, groundRange, steelColor, walls, type Kit } from "./buildings-kit";
import { centroid, obb, offset, polyColliders, positive } from "./buildings-shape";
import { facadeTex } from "./buildings-tex";
import { buildGeneric } from "./buildings";
import { landmarkDoor } from "./interiors-doors";
import { clipRect, colBox, colStrip, column, curvedCap, facing, fit, nearestOnPath, pediment, ringWindows, signAt, steps, type Fit } from "./landmarks-kit";

const xyz = (p: V3) => ({ x: p[0], y: p[1], z: p[2] });

function footprintColliders(k: Kit, ring: XZ[], holes: XZ[][], y0: number, y1: number) {
  for (const c of polyColliders(ring, holes, y0, y1, 0.75)) k.colliders.push(c);
}

// One wall quad a->b of a positive ring (faces outward), pushed `off` meters out. uv in meters (v from vBase).
function edgeWall(g: Geo, a: XZ, b: XZ, y0: number, y1: number, off = 0, vBase = 0) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (L < 0.05) return;
  const nx = (b[1] - a[1]) / L, nz = -(b[0] - a[0]) / L;
  const ax = a[0] + nx * off, az = a[1] + nz * off, bx = b[0] + nx * off, bz = b[1] + nz * off;
  g.quad([bx, y0, bz], [ax, y0, az], [ax, y1, az], [bx, y1, bz], [L, y0 - vBase, 0, y0 - vBase, 0, y1 - vBase, L, y1 - vBase]);
}

// Frame on edge a->b: local x along the edge from a, local -z outward.
const edgeFrame = (a: XZ, b: XZ) => new Frame(a[0], 0, a[1], Math.atan2(-(b[1] - a[1]), b[0] - a[0]));

// ------------------------------------------------------------------------------------------------
// Cleveland Museum of Art. The 1916 Beaux-Arts building (Hubbell & Benes) is white Georgia marble, almost blank,
// with a pedimented Ionic portico in antis over the grand steps to Wade Lagoon. Breuer's 1971 north wing is
// banded light and dark granite with a cantilevered concrete canopy; Vinoly's east and west wings (2009-13) echo
// the bands, and his glass-roofed Ames Family Atrium fills the court between old and new.
// ------------------------------------------------------------------------------------------------
export function cmaSouth(k: Kit, b: Building) {
  const f = fit(k, b);
  const lo = f.lo;
  // The site falls ~9 m from the 1916 building to the wing corners: size the museum from the ground at the south
  // portico (lo is the lowest corner) so the marble front stands its real ~16 m above the lagoon terrace.
  const gy = k.world.heightAt(-306, -492);
  const top = Math.max(lo + 18, Math.hypot(f.ob.cx + 317, f.ob.cz + 560) < 45 ? gy + 16 : -Infinity);
  const marble = "#f5f2ea", grey = "#cfd0cc", granite = "#6a6d70";
  const near = Math.hypot(f.ob.cx + 317, f.ob.cz + 560) < 45; // the OSM footprint this was fitted to
  // The OSM ring bulges around the south portico; cut the bulge so the facade runs straight and the portico
  // stands in front of it.
  const ring = near ? positive(f.outer.filter((p) => !(p[0] > -334.5 && p[0] < -277.5 && p[1] > -496.2))) : f.outer;
  const isMarble = (x: number, z: number) => near && x > -362 && x < -238 && z > -545;
  const detail = k.quality !== "low";
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], c = ring[(i + 1) % ring.length];
    const L = Math.hypot(c[0] - a[0], c[1] - a[1]);
    if (L < 0.05) continue;
    const mx = (a[0] + c[0]) / 2, mz = (a[1] + c[1]) / 2;
    if (isMarble(mx, mz)) {
      edgeWall(k.g.ashlar.setCol(marble), a, c, lo - 0.4, top + 1.6);
      // plinth, cornice and blank attic over shallow pilasters
      edgeWall(k.g.ashlar.setCol("#ddd8cc"), a, c, lo - 0.4, lo + 1.6, 0.3);
      edgeWall(k.g.ashlar.setCol(marble, 1.02), a, c, top - 1.4, top - 0.4, 0.55);
      edgeWall(k.g.ashlar.setCol(marble, 0.97), a, c, top - 0.4, top, 0.25);
      if (detail && L > 6) {
        const F = edgeFrame(a, c), n = Math.max(1, Math.round(L / 7.5));
        for (let m = 0; m <= n; m++) F.box(k.g.ashlar.setCol(marble, 1.01), (L * m) / n, lo + 1.6, -0.15, 1.1, top - lo - 3, 0.3);
      }
    } else {
      edgeWall(k.g.ashlar.setCol(grey), a, c, lo - 0.4, top);
      // Breuer's granite bands, carried around the Vinoly wings
      for (let y = lo + 1.2; y < top - 0.5; y += 2.4) edgeWall(k.g.plain.setCol(granite), a, c, y, Math.min(top - 0.3, y + 0.85), 0.04);
      edgeWall(k.g.plain.setCol(granite, 0.8), a, c, top - 0.3, top + 0.4, 0.04);
      // Vinoly wings: tall glass slots in the stone
      const vin = !near || mx < -362 || mx > -238;
      if (vin && L > 14) {
        const F = edgeFrame(a, c);
        for (const t of [0.3, 0.7]) F.box(k.g.glass.setCol("#dfe9ee"), L * t, lo + 0.3, -0.06, Math.min(6, L * 0.18), top - lo - 2, 0.12);
      }
    }
  }
  cap(k.g.roofFlat.setCol("#d6d3cc"), ring, f.holes, top);
  for (const h of f.holes) walls(k.g.ashlar.setCol(grey), h, lo, top, 0, null);
  footprintColliders(k, ring, f.holes, lo - 0.5, top + 1.6);

  // Ames Family Atrium: a flat gridded glass roof on a glass clerestory between the 1916 and Breuer buildings.
  const atr: XZ[] = near ? [[-340, -596], [-284, -596], [-284, -548], [-340, -548]] : [];
  if (atr.length) {
    const r = positive(atr);
    walls(k.g.glass.setCol("#e6eff2"), r, top, top + 3.2, top, facadeTex("glass"));
    curvedCap(k.g.glass.setCol("#dbe8ee"), r, (x) => top + 3.2 + 0.9 * Math.sin(((x + 340) / 56) * Math.PI), 7, true);
    walls(k.g.plain.setCol("#e9e9e6"), offset(r, 0.25), top + 3.2, top + 3.5, 0, null);
  }

  if (!near) return;
  // ---- South portico in antis, centered on the 1916 building, facing the lagoon (+z).
  const zF = -497, F = new Frame(-306, 0, zF, Math.PI); // local -z = south
  const PW = 38, D = 9, plat = 2.6, colH = 11;
  const py = Math.max(lo, gy), ent = py + plat + colH, g = k.g.ashlar;
  F.box(g.setCol(marble), 0, py - 1.5, -D / 2, PW + 2, plat + 1.5, D + 0.2); // floor
  colBox(k, F, 0, -D / 2, PW + 2, D, py - 1.5, py + plat);
  steps(k, F, 0, PW - 4, -D - 9, -D, Math.min(py, k.world.heightAt(-306, -480)) - 0.2, py + plat, "#ece8df");
  for (const sx of [-1, 1]) {
    // antae: the end walls that frame the columns
    F.box(g.setCol(marble), sx * (PW / 2 - 1.6), py + plat, -D / 2, 3.2, colH, D);
    colBox(k, F, sx * (PW / 2 - 1.6), -D / 2, 3.2, D, py, ent);
    // the two banners hung on the antae
    if (detail) signAt(k, F, sx * (PW / 2 - 1.6), py + plat + 7.2, -D - 0.05, 2.2, 7.5, [
      { text: "CLEVELAND", size: 0.055, y: 0.34, weight: "700", family: "Helvetica, Arial, sans-serif" },
      { text: "MUSEUM", size: 0.055, y: 0.44, weight: "700", family: "Helvetica, Arial, sans-serif" },
      { text: "OF ART", size: 0.055, y: 0.54, weight: "700", family: "Helvetica, Arial, sans-serif" },
    ], "#ffffff", sx < 0 ? "#1f3a64" : "#7d1f2a");
  }
  const nCol = 6;
  for (let i = 0; i < nCol; i++) {
    const x = -PW / 2 + 5.2 + ((PW - 10.4) * i) / (nCol - 1);
    column(k, F, x, -D + 1.3, py + plat, colH, 0.95, "#fbf9f3", k.quality === "low" ? 8 : 16);
    if (detail) for (const sx of [-1, 1]) F.box(g.setCol("#f2eee5"), x + sx * 0.7, py + plat + colH - 0.95, -D + 1.3, 0.55, 0.55, 2.2); // Ionic volutes
  }
  F.box(g.setCol(marble, 1.02), 0, ent, -D / 2 - 0.3, PW + 1, 1.1, D + 0.8); // architrave
  F.box(g.setCol(marble, 0.98), 0, ent + 1.1, -D / 2 - 0.3, PW + 1, 1.3, D + 0.8); // frieze
  F.box(g.setCol(marble, 1.04), 0, ent + 2.4, -D / 2 - 0.4, PW + 2, 0.5, D + 1.2); // cornice
  pediment(k, F, PW / 2 + 1, -D - 1, -0.5, ent + 2.9, 3.8, marble, "#c9c6bd");
  signAt(k, F, 0, ent + 1.75, -D - 0.75, PW * 0.62, 1.0, [{ text: "THE CLEVELAND MUSEUM OF ART", size: 0.6, y: 0.53, family: "Georgia, 'Times New Roman', serif" }], "#6f6a5e", "#f3efe6");
  F.box(g.setCol("#d9d3c6"), 0, py + plat, -0.12, PW - 6.4, colH, 0.24); // shaded back wall
  // three bronze doors in the back wall, lit at night
  for (const x of [-7, 0, 7]) {
    F.box(k.g.dark.setCol("#2d2620"), x, py + plat, -0.25, 3, 6, 0.5);
    F.box(g.setCol("#e8e3d8"), x, py + plat + 6, -0.3, 4, 0.9, 0.6);
    k.lights.push({ ...xyz(F.p(x, py + plat + 3.5, -1.5)), r: 3.2, color: "#ffe2b8" });
  }
  landmarkDoor(k, F, b, 0, -0.3, py + plat);

  // ---- Breuer's north entrance: a deep cantilevered concrete canopy over a dark glass lobby.
  const N = new Frame(-298, 0, -611, 0); // local -z = north
  const gn = k.world.heightAt(-298, -618);
  N.box(k.g.dark.setCol("#26303a"), 0, gn, -0.6, 16, 4.6, 1.4);
  N.box(k.g.ashlar.setCol("#bdbab3"), 0, gn + 4.8, -7, 26, 1.5, 14);
  N.box(k.g.ashlar.setCol("#a9a69f"), 0, gn + 4.6, -13.6, 26, 0.2, 0.8);
  colBox(k, N, 0, -7, 26, 14, gn + 4.8, gn + 6.3);
  k.lights.push({ ...xyz(N.p(0, gn + 4, -4)), r: 4, color: "#ffe6c0" });
}

// ------------------------------------------------------------------------------------------------
// MOCA Cleveland (Farshid Moussavi, 2012): a faceted prism of black mirror-finish stainless steel that rises
// from a hexagonal footprint to a rectangular roof, about 19 m tall, with a glass lobby on the plaza corner.
// ------------------------------------------------------------------------------------------------
export function moca(k: Kit, b: Building) {
  const f = fit(k, b);
  const lo = f.lo, H = lo + 19;
  const [cx, cz] = centroid(f.outer);
  const ob = obb(f.outer);
  const c = Math.cos(ob.yaw), s = Math.sin(ob.yaw);
  const hl = ob.L * 0.46, hw = ob.W * 0.36;
  // rectangle in the OBB frame (same mapping as Frame.p)
  const topR: XZ[] = [[-hl, -hw], [hl, -hw], [hl, hw], [-hl, hw]].map(([x, z]) => [ob.cx + x * c + z * s, ob.cz - x * s + z * c] as XZ);
  const ang = (p: XZ) => Math.atan2(p[1] - cz, p[0] - cx);
  const a0 = ang(f.outer[0]);
  const rel = (p: XZ) => ((((ang(p) - a0) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI));
  const B = f.outer.map((p) => ({ p, a: rel(p) })).sort((u, v) => u.a - v.a);
  let T = topR.map((p) => ({ p, a: rel(p) })).sort((u, v) => u.a - v.a);
  if (T[T.length - 1].a > Math.PI * 1.5 && 2 * Math.PI - T[T.length - 1].a < T[0].a) {
    const last = T.pop()!;
    T = [{ p: last.p, a: last.a - 2 * Math.PI }, ...T];
  }
  B.push({ p: B[0].p, a: B[0].a + 2 * Math.PI });
  T.push({ p: T[0].p, a: T[0].a + 2 * Math.PI });
  const g = k.g.steel, col = new THREE.Color();
  const tri = (p: V3, q: V3, r: V3, i: number) => {
    const ox = (p[0] + q[0] + r[0]) / 3 - cx, oz = (p[2] + q[2] + r[2]) / 3 - cz;
    const ux = q[0] - p[0], uy = q[1] - p[1], uz = q[2] - p[2], vx = r[0] - p[0], vy = r[1] - p[1], vz = r[2] - p[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    if (nx * ox + nz * oz < 0) (nx = -nx), (ny = -ny), (nz = -nz);
    steelColor(col, nx, ny, nz, i * 0.7);
    g.col.setRGB(col.r * 0.045 + 0.004, col.g * 0.05 + 0.005, col.b * 0.06 + 0.008);
    g.triOut(p, q, r, ox, 0, oz);
  };
  let i = 0, j = 0, n = 0;
  const y0 = lo - 0.4;
  while (i < B.length - 1 || j < T.length - 1) {
    const bi: V3 = [B[i].p[0], y0, B[i].p[1]], tj: V3 = [T[j].p[0], H, T[j].p[1]];
    if (j >= T.length - 1 || (i < B.length - 1 && B[i + 1].a <= T[j + 1].a)) {
      tri(bi, [B[i + 1].p[0], y0, B[i + 1].p[1]], tj, n++);
      i++;
    } else {
      tri(bi, [T[j + 1].p[0], H, T[j + 1].p[1]], tj, n++);
      j++;
    }
  }
  cap(k.g.roofFlat.setCol("#4a4d52"), positive(topR), [], H);
  footprintColliders(k, f.outer, [], lo - 0.5, H);
  // glass lobby and sign toward Euclid / the plaza
  const eu = nearestOnPath(k.world, /Euclid/i, cx, cz) ?? [cx, cz - 50];
  const { F, hz } = facing(f, eu, "any");
  F.box(k.g.dark.setCol("#2a333c"), 0, lo, -hz + 0.6, 9, 4.2, 1.2);
  signAt(k, F, 0, lo + 5.2, -hz + 0.2, 5.4, 0.9, [{ text: "moCa  CLEVELAND", size: 0.6, y: 0.55, weight: "700", family: "Helvetica, Arial, sans-serif" }], "#ffffff", "#15181c");
  landmarkDoor(k, F, b, 0, -hz + 0.6, lo);
  k.lights.push({ ...xyz(F.p(0, lo + 3, -hz - 0.5)), r: 3.5, color: "#ffe9c8" });
}

// ------------------------------------------------------------------------------------------------
// Cleveland Museum of Natural History: low tan-brick galleries with ribbon windows, the Shafran Planetarium
// (a tilted bronze-plum metal drum) on the east front, and the 2024 glass pavilion under a wavy cream roof.
// ------------------------------------------------------------------------------------------------
export function cmnh(k: Kit, b: Building) {
  buildGeneric(k, { ...b, style: "buff", tint: "#ecd2b6", trim: "#d9cfbf", features: ["base"] });
  const f = fit(k, b);
  const lo = f.lo;
  // planetarium drum over the round bump in the footprint
  let best: { c: XZ; r: number } | null = null;
  const pc: XZ = [-389.5, -848];
  if (Math.hypot(f.ob.cx - pc[0], f.ob.cz - pc[1]) < 120) best = { c: pc, r: 8.6 };
  if (best) {
    const h = 16;
    const cyl = new THREE.CylinderGeometry(best.r, best.r, h, k.quality === "low" ? 14 : 28, 1, false);
    const m = new THREE.Matrix4().compose(new THREE.Vector3(best.c[0] + 0.8, k.world.heightAt(best.c[0], best.c[1]) + h / 2 - 0.6, best.c[1]), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.05, 0, -0.14)), new THREE.Vector3(1, 1, 1));
    k.g.steel.setCol("#7c5a60").add(cyl, m, "world");
    cyl.dispose();
    const r = best.r * 0.8;
    footprintColliders(k, [[best.c[0] - r, best.c[1] - r], [best.c[0] + r, best.c[1] - r], [best.c[0] + r, best.c[1] + r], [best.c[0] - r, best.c[1] + r]], [], lo - 0.5, lo + h);
  }
  // glass pavilion along the long diagonal east front
  let ea: XZ | null = null, eb: XZ | null = null, bl = 0;
  for (let i = 0; i < f.outer.length; i++) {
    const a = f.outer[i], c = f.outer[(i + 1) % f.outer.length];
    const L = Math.hypot(c[0] - a[0], c[1] - a[1]);
    if (L > bl && Math.hypot((a[0] + c[0]) / 2 + 354, (a[1] + c[1]) / 2 + 883) < 20) (bl = L), (ea = a), (eb = c);
  }
  if (ea && eb && bl > 30) {
    const lo = Math.min(k.world.heightAt(ea[0], ea[1]), k.world.heightAt(eb[0], eb[1]));
    const nx = (eb[1] - ea[1]) / bl, nz = -(eb[0] - ea[0]) / bl;
    const gl = positive([[ea[0], ea[1]], [eb[0], eb[1]], [eb[0] + nx * 0.4, eb[1] + nz * 0.4], [ea[0] + nx * 0.4, ea[1] + nz * 0.4]]);
    walls(k.g.glass.setCol("#e3eef2"), gl, lo - 0.3, lo + 7, lo, facadeTex("glass"));
    const roof: XZ[] = positive([[ea[0] - nx * 3, ea[1] - nz * 3], [eb[0] - nx * 3, eb[1] - nz * 3], [eb[0] + nx * 6, eb[1] + nz * 6], [ea[0] + nx * 6, ea[1] + nz * 6]]);
    const wave = (x: number, z: number) => {
      const t = ((x - ea![0]) * (eb![0] - ea![0]) + (z - ea![1]) * (eb![1] - ea![1])) / (bl * bl);
      return lo + 8 + 1.3 * Math.sin(t * Math.PI * 3);
    };
    curvedCap(k.g.plain.setCol("#f1e9da"), roof, wave, 3, true);
    curvedCap(k.g.plain.setCol("#e3dccd"), roof, (x, z) => wave(x, z) - 0.45, 3, false);
    const F = edgeFrame(ea, eb);
    for (let t = 4; t < bl - 2; t += 8) F.box(k.g.plain.setCol("#d9d4ca"), t, lo, -5.4, 0.35, 7.6, 0.35); // slim columns
    signAt(k, F, bl * 0.5, lo + 6.2, -0.5, 14, 1.1, [{ text: "CLEVELAND MUSEUM OF NATURAL HISTORY", size: 0.5, y: 0.55, weight: "600", family: "Helvetica, Arial, sans-serif" }], "#2a2a2a", "#e8e4dc");
  }
}

// ------------------------------------------------------------------------------------------------
// Cleveland Botanical Garden: a tan sandstone-and-stucco visitor building facing East Blvd, and the faceted
// Eleanor Armstrong Smith Glasshouse (2003) rising in glass peaks on the south side.
// ------------------------------------------------------------------------------------------------
export function cbg(k: Kit, b: Building) {
  const f = fit(k, b);
  const lo = f.lo;
  const split = -768;
  const north = positive(clipRect(f.outer, -1e5, -1e5, 1e5, split));
  const south = positive(clipRect(f.outer, -1e5, split, 1e5, 1e5));
  const near = north.length >= 3 && south.length >= 3 && Math.abs(centroid(f.outer)[1] - split) < 60;
  const name = "Cleveland Botanical Garden";
  if (!near) return buildGeneric(k, { ...b, name, style: "stone", tint: "#f6ead6", trim: "#e2d6c0", features: ["cornice"] });
  buildGeneric(k, { ...b, name, poly: north, holes: undefined, style: "stone", tint: "#f6ead6", trim: "#e2d6c0", features: ["cornice"] });
  const glo = groundRange(k.world, south).lo;
  const base = glo + 4.5;
  walls(k.g.glass.setCol("#e8f1f2"), south, glo - 0.3, base, lo, facadeTex("glass"));
  walls(k.g.plain.setCol("#e9e6df"), offset(south, 0.2), base - 0.2, base + 0.3, 0, null);
  const [cx, cz] = centroid(south);
  const P: V3[] = [[cx - 9, glo + 19, cz + 1], [cx + 12, glo + 14, cz + 4]];
  const g = k.g.glass;
  const pick = (x: number, z: number) => (Math.hypot(x - P[0][0], z - P[0][2]) * 1.1 < Math.hypot(x - P[1][0], z - P[1][2]) ? 0 : 1);
  const n = south.length;
  for (let i = 0; i < n; i++) {
    const a = south[i], c = south[(i + 1) % n];
    const A: V3 = [a[0], base, a[1]], C: V3 = [c[0], base, c[1]];
    const pi = pick((a[0] + c[0]) / 2, (a[1] + c[1]) / 2);
    const ox = (a[0] + c[0]) / 2 - cx, oz = (a[1] + c[1]) / 2 - cz;
    g.setCol(i % 2 ? "#d7e6ea" : "#e6f0f2").triOut(A, C, P[pi], ox, 2, oz, [0, 0, Math.hypot(c[0] - a[0], c[1] - a[1]), 0, 4, 12]);
    const pj = pick((c[0] + south[(i + 2) % n][0]) / 2, (c[1] + south[(i + 2) % n][1]) / 2);
    if (pj !== pi) g.setCol("#dceaee").triOut(C, P[0], P[1], c[0] - cx, 2, c[1] - cz, [0, 0, 8, 0, 4, 10]);
  }
  footprintColliders(k, south, [], glo - 0.5, base + 6);
}

// ------------------------------------------------------------------------------------------------
// Severance Hall (1931): the hand-built model from landmarks.ts in its real colors. The walls are grey-white
// Indiana limestone over a pink granite base, not the cream it was given.
// ------------------------------------------------------------------------------------------------
// Placement (2026 county aerial + 2019 LiDAR): the temple front is the 15 m bay that already sticks out of the mapped
// footprint at the Euclid / East Blvd corner, facing south-south-west. A terrace and one broad flight lead down from
// it to the fore-court; nothing reaches the Euclid sidewalk. Behind it a ten-sided auditorium steps up in three tiers,
// and the stage house (hipped metal roof) stands at the north.
export function severanceSouth(k: Kit, b: Building) {
  const f = fit(k, b);
  const stone = "#ebe8e1", lo = f.lo;
  const H = 16;
  const g = k.g.ashlar;
  // the bay: its two outer corners in the footprint, left out of the wall ring (it is an open portico)
  const A: XZ = [-126.8, -228.7], B: XZ = [-112.4, -224.2];
  const near = (p: XZ, q: XZ) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1.5;
  const body = f.outer.filter((p) => !near(p, A) && !near(p, B));
  walls(g.setCol(stone), body, lo - 0.4, lo + H, 0, null);
  for (const h of f.holes) walls(g, h, lo - 0.4, lo + H, 0, null);
  cap(k.g.roofFlat.setCol("#d9d6cf"), body, f.holes, lo + H);
  const o1 = offset(body, 0.6);
  walls(g.setCol(stone, 1.02), o1, lo + H - 1.1, lo + H - 0.3, 0, null);
  band(g, body, o1, lo + H - 1.1, false);
  band(g, body, o1, lo + H - 0.3, true);
  const o2 = offset(body, 0.15);
  walls(g.setCol(stone, 0.98), o2, lo + H - 0.3, lo + H + 1.2, 0, null);
  band(g, body, o2, lo + H + 1.2, true);
  const ob = offset(body, 0.12); // pink granite base course
  walls(g.setCol("#c9a99c"), ob, lo - 0.4, lo + 1.4, 0, null);
  band(g, body, ob, lo + 1.4, true);
  ringWindows(k, body, lo + 5.6, 1, 0, 1.9, 5.0, 8, 0.95, { g: k.g.ashlar, col: "#dcd8cf" });
  footprintColliders(k, body, f.holes, lo - 0.5, lo + H + 1.2);

  // auditorium: ten-sided tiers
  const ten = (r: number): XZ[] => positive(Array.from({ length: 10 }, (_, i): XZ => {
    const a = 0.09 + (i * Math.PI) / 5;
    return [-111.2 + Math.cos(a) * r, -246.4 + Math.sin(a) * r];
  }));
  let y = lo + H;
  for (const [r, top] of [[17.3, 19.2], [14.8, 22.6], [12.6, 25.4]]) {
    const ring = ten(r), lip = ten(r + 0.35);
    walls(g.setCol(stone, 0.98), ring, y - 0.2, lo + top, 0, null);
    walls(g.setCol(stone, 1.03), lip, lo + top - 0.7, lo + top, 0, null);
    band(g, ring, lip, lo + top - 0.7, false);
    cap(k.g.roofFlat.setCol("#cfcac1"), lip, undefined, lo + top);
    y = lo + top;
  }
  const dome = ten(12.2), c: [number, number, number] = [-111.2, y + 2.2, -246.4];
  dome.forEach((p, i) => {
    const q = dome[(i + 1) % dome.length];
    k.g.seam.setCol("#dcdcda").triOut([p[0], y, p[1]], [q[0], y, q[1]], c, (p[0] + q[0]) / 2 - c[0], 30, (p[1] + q[1]) / 2 - c[2]);
  });
  // stage house: stone walls, hipped metal roof round a flat middle
  const stage = positive([[-108.6, -291.6], [-87.7, -286.5], [-95, -249.6], [-121, -259.5]] as XZ[]), inner = offset(stage, -4);
  walls(g.setCol(stone, 0.96), stage, lo + H - 0.2, lo + 20.8, 0, null);
  stage.forEach((p, i) => {
    const q = stage[(i + 1) % 4], r = inner[(i + 1) % 4], t = inner[i];
    k.g.seam.setCol("#8d8478").quadOut([p[0], lo + 20.8, p[1]], [q[0], lo + 20.8, q[1]], [r[0], lo + 24.6, r[1]], [t[0], lo + 24.6, t[1]], (p[0] + q[0] - r[0] - t[0]) / 2, 4, (p[1] + q[1] - r[1] - t[1]) / 2);
  });
  cap(k.g.roofFlat.setCol("#c9c6c0"), inner, undefined, lo + 24.6);

  // temple front on the bay: local x along its face, -z out, 0 = the bay's outer line, WALL = the wall behind
  const dx = B[0] - A[0], dz = B[1] - A[1], PW = Math.hypot(dx, dz), WALL = 4.5;
  const F = new Frame((A[0] + B[0]) / 2, 0, (A[1] + B[1]) / 2, Math.atan2(dz / PW, -dx / PW));
  const at = (x: number, z: number) => { const p = F.p(x, 0, z); return k.world.heightAt(p[0], p[2]); };
  const P = at(0, 1) + 0.25, TW = 19, T = 4, SW = 16.5; // porch floor; terrace width and depth; stair width
  const foot = Math.min(at(0, -T - 4), at(-SW / 2, -T - 4), at(SW / 2, -T - 4)) + 0.02;
  const n = Math.max(1, Math.round((P - foot) / 0.155)), run = n * 0.4;
  F.box(g.setCol("#e2ded6"), 0, foot - 1.5, -T / 2, TW, P - foot + 1.5, T);
  colStrip(k, F, 0, -T / 2, TW, T, foot - 1.5, P);
  F.box(g, 0, foot - 1.5, WALL / 2, PW, P - foot + 1.5, WALL + 0.6);
  colStrip(k, F, 0, WALL / 2, PW, WALL + 0.6, foot - 1.5, P);
  steps(k, F, 0, SW, -T - run, -T, foot, P, "#dcd7cd");
  for (const sx of [-1, 1]) {
    // balustrade at the terrace ends, cheek walls beside the stair
    F.box(g.setCol(stone, 1.02), sx * (TW / 2 - 0.2), P, -T / 2, 0.4, 0.95, T);
    colStrip(k, F, sx * (TW / 2 - 0.2), -T / 2, 0.4, T, foot - 1, P + 0.95);
    F.box(g, sx * (TW / 2 - 0.65), foot - 1, -T - run / 2, 1.2, P - foot + 1.5, run);
    colStrip(k, F, sx * (TW / 2 - 0.65), -T - run / 2, 1.2, run, foot - 1, P + 0.5);
  }
  const colH = lo + H - 2.4 - P;
  for (let i = 0; i < 4; i++) column(k, F, -PW / 2 + 1.1 + ((PW - 2.2) * i) / 3, 1, P, colH, 0.72, "#f1eee8", k.quality === "low" ? 8 : 16);
  const ent = P + colH;
  F.box(g.setCol(stone, 1.03), 0, ent, WALL / 2 + 0.1, PW, 2.2, WALL + 0.2);
  F.box(g.setCol(stone, 1.05), 0, ent + 2.2, WALL / 2, PW + 1, 0.45, WALL + 1);
  pediment(k, F, PW / 2 + 0.4, 0, WALL + 3, ent + 2.65, 3.2, stone, "#9fa7a4");
  signAt(k, F, 0, ent + 1.3, -0.06, PW * 0.8, 0.9, [{ text: "SEVERANCE  HALL", size: 0.72, y: 0.52, family: "Georgia, 'Times New Roman', serif" }], "#55524b", "#e9e5dc");
  for (const x of [-4.2, 0, 4.2]) {
    F.box(k.g.dark.setCol("#2a2320"), x, P, WALL - 0.1, 2.4, 4.6, 0.5);
    F.box(g.setCol("#dedad0"), x, P + 4.6, WALL - 0.15, 3.1, 0.6, 0.6);
    k.lights.push({ ...xyz(F.p(x, P + 3, WALL - 1.2)), r: 3, color: "#ffd8a0" });
  }
  landmarkDoor(k, F, b, 0, WALL - 0.4, P);
  for (const x of [-6, 6]) k.lights.push({ ...xyz(F.p(x, P + 3, -0.5)), r: 2.5, color: "#ffe2b0" });
}
