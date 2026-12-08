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
import { clipRect, colBox, column, curvedCap, facing, fit, nearestOnPath, pediment, ringWindows, signAt, steps, type Fit } from "./landmarks-kit";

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
export function severanceSouth(k: Kit, b: Building, euclid: (k: Kit, f: Fit) => XZ) {
  const f = fit(k, b);
  const stone = "#ebe8e1", lo = f.lo;
  const H = 16;
  const g = k.g.ashlar;
  // walls, roof, cornice and parapet
  walls(g.setCol(stone), f.outer, lo - 0.4, lo + H, 0, null);
  for (const h of f.holes) walls(g, h, lo - 0.4, lo + H, 0, null);
  cap(k.g.roofFlat.setCol("#d9d6cf"), f.outer, f.holes, lo + H);
  const o1 = offset(f.outer, 0.8);
  walls(g.setCol(stone, 1.02), o1, lo + H - 1.1, lo + H - 0.3, 0, null);
  band(g, f.outer, o1, lo + H - 1.1, false);
  band(g, f.outer, o1, lo + H - 0.3, true);
  const o2 = offset(f.outer, 0.15);
  walls(g.setCol(stone, 0.98), o2, lo + H - 0.3, lo + H + 1.2, 0, null);
  band(g, f.outer, o2, lo + H + 1.2, true);
  // pink granite base course
  const ob = offset(f.outer, 0.25);
  walls(g.setCol("#c9a99c"), ob, lo - 0.4, lo + 1.4, 0, null);
  band(g, f.outer, ob, lo + 1.4, true);
  ringWindows(k, f.outer, lo + 2.6, 1, 0, 1.9, 5.0, 8, 0.95, { g: k.g.ashlar, col: "#dcd8cf" });
  footprintColliders(k, f.outer, f.holes, lo - 0.5, lo + H + 1.2);
  const { F, hx, hz } = facing(f, euclid(k, f), "any");
  const ux = hx * 0.62, uz = hz * 0.5;
  F.box(g.setCol(stone, 0.98), 0, lo + H, hz * 0.1, ux * 2, 6, uz * 2);
  F.box(g.setCol(stone, 1.0), 0, lo + H + 5.8, hz * 0.1, ux * 2 + 1.2, 0.7, uz * 2 + 1.2);
  F.box(g.setCol(stone, 0.96), 0, lo + H + 6.5, hz * 0.35, ux * 1.3, 5, uz * 1.1);
  F.box(g.setCol(stone, 1.0), 0, lo + H + 11.3, hz * 0.35, ux * 1.3 + 1, 0.6, uz * 1.1 + 1);
  const PW = Math.min(32, hx * 2 * 0.62), D = 8, colH = 12.8, plat = 2.2;
  const zf = -hz - D;
  F.box(g.setCol(stone, 1.02), 0, lo - 0.4, -hz - D / 2 + 2, PW, plat + 0.4, D + 4);
  colBox(k, F, 0, -hz - D / 2 + 2, PW, D + 4, lo - 0.5, lo + plat);
  F.box(g.setCol(stone), 0, lo, -hz + 3, PW - 2, colH + plat + 2.4, 8);
  colBox(k, F, 0, -hz + 3, PW - 2, 8, lo, lo + H);
  steps(k, F, 0, PW + 4, zf - 4.5, zf, lo, lo + plat, "#e2ded6");
  for (let i = 0; i < 6; i++) {
    const x = -PW / 2 + 1.8 + ((PW - 3.6) * i) / 5;
    column(k, F, x, zf + 1.4, lo + plat, colH, 0.78, "#f1eee8", k.quality === "low" ? 8 : 16);
  }
  for (const sx of [-1, 1]) F.box(g.setCol(stone, 0.98), sx * (PW / 2 - 0.6), lo + plat, -hz - D / 2 + 1, 1.4, colH, D - 1);
  const ent = lo + plat + colH;
  F.box(g.setCol(stone, 1.03), 0, ent, -hz - D / 2 + 1.5, PW + 0.8, 1.1, D + 3.5);
  F.box(g.setCol(stone, 0.99), 0, ent + 1.1, -hz - D / 2 + 1.5, PW + 0.8, 1.3, D + 3.5);
  F.box(g.setCol(stone, 1.04), 0, ent + 2.4, -hz - D / 2 + 1.5, PW + 1.6, 0.5, D + 4.3);
  pediment(k, F, PW / 2 + 0.8, zf - 0.75, -hz + 1, ent + 2.9, 3.6, stone, "#9fa7a4");
  signAt(k, F, 0, ent + 1.75, zf - 0.26, PW * 0.6, 1.0, [{ text: "SEVERANCE  HALL", size: 0.72, y: 0.52, family: "Georgia, 'Times New Roman', serif" }], "#55524b", "#e9e5dc");
  for (const x of [-PW * 0.28, 0, PW * 0.28]) {
    F.box(k.g.dark.setCol("#2a2320"), x, lo + plat, -hz - 0.2, 2.6, 5.2, 0.6);
    F.box(g.setCol("#dedad0"), x, lo + plat + 5.2, -hz - 0.25, 3.4, 0.8, 0.7);
    k.lights.push({ ...xyz(F.p(x, lo + plat + 3, -hz - 1.2)), r: 3, color: "#ffd8a0" });
  }
  landmarkDoor(k, F, b, 0, -hz - 1, lo + plat);
  for (const x of [-PW / 2 + 1, PW / 2 - 1]) k.lights.push({ ...xyz(F.p(x, lo + plat + 3, zf - 1)), r: 2.5, color: "#ffe2b0" });
}
