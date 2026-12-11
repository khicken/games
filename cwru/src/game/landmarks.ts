// Hand-built hero landmarks, snapped to their OSM footprint (position, size, orientation).
import { heroDoor } from "./doors";
import * as THREE from "three";
import type { Building, LandmarkId, XZ } from "./contracts";
import { Frame, type V3 } from "./buildings-geo";
import { band, cap, rev, steelColor, walls, type Kit } from "./buildings-kit";
import { centroid, offset, polyColliders, signedArea } from "./buildings-shape";
import { facadeTex } from "./buildings-tex";
import { buildGeneric } from "./buildings";
import { landmarkDoor } from "./interiors-doors";
import { isebBrick } from "./landmarks-north";
import { CAMPUS } from "./data/campus";
import { pavementOf } from "./pavement";
import { buildQuadLandmark } from "./landmarks-quad";
import { cbg, cmaSouth, cmnh, moca, severanceSouth } from "./landmarks-south";
import { bandWall, colBox, column, curvedCap, facing, fit, nearestOnPath, pediment, pilasters, ringWindows, signAt, steps, windowQ, zoneOr, type Fit } from "./landmarks-kit";

export const HERO = new Set<LandmarkId>(["pbl", "severance", "amasa", "ksl", "tink", "adelbert", "cma", "iseb", "moca", "cmnh", "cbg", "strosacker", "nord"]);

export function buildLandmark(k: Kit, b: Building) {
  if (buildQuadLandmark(k, b)) return; // landmarks-quad.ts
  switch (b.landmark) {
    case "severance": return severanceSouth(k, b); // landmarks-south.ts (real stone color)
    case "amasa": return amasa(k, b);
    case "ksl": return ksl(k, b);
    case "tink": return tink(k, b);
    case "adelbert": return adelbert(k, b);
    case "cma": return cmaSouth(k, b); // landmarks-south.ts
    case "moca": return moca(k, b);
    case "cmnh": return cmnh(k, b);
    case "cbg": return cbg(k, b);
    case "pbl": return pbl(k, b);
    case "iseb": return iseb(k, b), isebBrick(k, b);
    default: return buildGeneric(k, b);
  }
}

const euclid = (k: Kit, f: Fit): XZ => nearestOnPath(k.world, /Euclid/i, f.ob.cx, f.ob.cz) ?? [f.ob.cx, f.ob.cz - 100];
const quad = (k: Kit): XZ => zoneOr(k.world, ["case-quad"], [k.world.data.spawn.x, k.world.data.spawn.z]);

function footprintColliders(k: Kit, f: Fit, y1: number) {
  for (const c of polyColliders(f.outer, f.holes, f.lo - 0.5, y1, 0.75)) k.colliders.push(c);
}

// Masonry mass from the footprint: walls, flat roof, projecting cornice and parapet.
function mass(k: Kit, ring: XZ[], holes: XZ[][], y0: number, top: number, col: string, cornice = 0.7, parapet = 1.0) {
  const g = k.g.ashlar.setCol(col);
  walls(g, ring, y0, top, 0, null);
  for (const h of holes) walls(g, h, y0, top, 0, null);
  cap(k.g.roofFlat.setCol("#d9d6cf"), ring, holes, top);
  const o1 = offset(ring, cornice);
  const gc = k.g.ashlar.setCol(col, 0.97);
  walls(gc, o1, top - 1.1, top - 0.3, 0, null);
  band(gc, ring, o1, top - 1.1, false);
  band(gc, ring, o1, top - 0.3, true);
  if (parapet > 0) {
    const o2 = offset(ring, 0.15);
    walls(gc, o2, top - 0.3, top + parapet, 0, null);
    walls(gc, rev(ring), top, top + parapet, 0, null);
    band(gc, ring, o2, top + parapet, true);
  }
}

// ------------------------------------------------------------------------------------------------
// Severance Hall (1931): cream limestone neoclassical, a six-column portico raised on a podium of steps with a
// shallow pediment on Euclid, and the stepped auditorium and stage masses behind.
// ------------------------------------------------------------------------------------------------
function severance(k: Kit, b: Building) {
  const f = fit(k, b);
  const cream = "#f3e6c9", lo = f.lo;
  const H = 16;
  mass(k, f.outer, f.holes, lo - 0.4, lo + H, cream, 0.8, 1.2);
  ringWindows(k, f.outer, lo + 2.6, 1, 0, 1.9, 5.0, 8, 0.95, { g: k.g.ashlar, col: "#e3d3b0" });
  footprintColliders(k, f, lo + H + 1.2);
  const { F, hx, hz } = facing(f, euclid(k, f), "any");
  const g = k.g.ashlar;
  // Stepped upper masses: the auditorium block and the taller stage house behind it.
  const ux = hx * 0.62, uz = hz * 0.5;
  F.box(g.setCol(cream, 0.98), 0, lo + H, hz * 0.1, ux * 2, 6, uz * 2);
  F.box(g.setCol(cream, 1.0), 0, lo + H + 5.8, hz * 0.1, ux * 2 + 1.2, 0.7, uz * 2 + 1.2);
  F.box(g.setCol(cream, 0.96), 0, lo + H + 6.5, hz * 0.35, ux * 1.3, 5, uz * 1.1);
  F.box(g.setCol(cream, 1.0), 0, lo + H + 11.3, hz * 0.35, ux * 1.3 + 1, 0.6, uz * 1.1 + 1);
  // Portico.
  const PW = Math.min(32, hx * 2 * 0.62), D = 8, colH = 12.8, plat = 2.2;
  const zf = -hz - D; // front edge of the portico floor
  F.box(g.setCol(cream, 1.02), 0, lo - 0.4, -hz - D / 2 + 2, PW, plat + 0.4, D + 4); // platform (+ filler into the facade)
  colBox(k, F, 0, -hz - D / 2 + 2, PW, D + 4, lo - 0.5, lo + plat);
  F.box(g.setCol(cream), 0, lo, -hz + 3, PW - 2, colH + plat + 2.4, 8); // back wall block (fills footprint gaps)
  colBox(k, F, 0, -hz + 3, PW - 2, 8, lo, lo + H);
  steps(k, F, 0, PW + 4, zf - 4.5, zf, lo, lo + plat, "#e9dcc0");
  const nCol = 6;
  for (let i = 0; i < nCol; i++) {
    const x = -PW / 2 + 1.8 + ((PW - 3.6) * i) / (nCol - 1);
    column(k, F, x, zf + 1.4, lo + plat, colH, 0.78, "#f6ecd6", k.quality === "low" ? 8 : 16);
  }
  // side antae (corner piers)
  for (const sx of [-1, 1]) F.box(g.setCol(cream, 0.98), sx * (PW / 2 - 0.6), lo + plat, -hz - D / 2 + 1, 1.4, colH, D - 1);
  const ent = lo + plat + colH;
  F.box(g.setCol(cream, 1.03), 0, ent, -hz - D / 2 + 1.5, PW + 0.8, 1.1, D + 3.5); // architrave
  F.box(g.setCol(cream, 0.99), 0, ent + 1.1, -hz - D / 2 + 1.5, PW + 0.8, 1.3, D + 3.5); // frieze
  F.box(g.setCol(cream, 1.04), 0, ent + 2.4, -hz - D / 2 + 1.5, PW + 1.6, 0.5, D + 4.3); // cornice
  pediment(k, F, PW / 2 + 0.8, zf - 0.75, -hz + 1, ent + 2.9, 3.6, cream, "#9fb8aa");
  signAt(k, F, 0, ent + 1.75, zf - 0.26, PW * 0.6, 1.0, [{ text: "SEVERANCE  HALL", size: 0.72, y: 0.52, family: "Georgia, 'Times New Roman', serif" }], "#6b5d44", "#efe1c3");
  // Doors under the portico (glow warm at night).
  for (const x of [-PW * 0.28, 0, PW * 0.28]) {
    F.box(k.g.dark.setCol("#2a2320"), x, lo + plat, -hz - 0.2 + 0, 2.6, 5.2, 0.6);
    F.box(g.setCol("#e6d6b4"), x, lo + plat + 5.2, -hz - 0.25, 3.4, 0.8, 0.7);
    k.lights.push({ ...xyz(F.p(x, lo + plat + 3, -hz - 1.2)), r: 3, color: "#ffd8a0" });
  }
  landmarkDoor(k, F, b, 0, -hz - 1, lo + plat);
  // Lanterns between the columns.
  for (const x of [-PW / 2 + 1, PW / 2 - 1]) k.lights.push({ ...xyz(F.p(x, lo + plat + 3, zf - 1)), r: 2.5, color: "#ffe2b0" });
}

function xyz(p: V3) {
  return { x: p[0], y: p[1], z: p[2] };
}

// ------------------------------------------------------------------------------------------------
// Amasa Stone Chapel (1911): pale Indiana limestone Gothic chapel, steep slate roof, buttresses, and a square
// crenellated tower with four pinnacles (121 ft, about 37 m).
// ------------------------------------------------------------------------------------------------
function amasa(k: Kit, b: Building) {
  const f = fit(k, b);
  const lo = f.lo;
  const { F, hx, hz } = facing(f, euclid(k, f), "short");
  const stone = "#e9dfc8";
  const wallH = 11, rh = Math.min(hx * 1.15, 12);
  const g = k.g.ashlar.setCol(stone);
  // nave as the OBB rectangle (local x across, z along, front = -z)
  const rect = (x0: number, x1: number, z0: number, z1: number): XZ[] => [F.p(x0, 0, z0), F.p(x1, 0, z0), F.p(x1, 0, z1), F.p(x0, 0, z1)].map((p) => [p[0], p[2]] as XZ);
  const nave = rect(-hx, hx, -hz, hz);
  const ring = signedArea(nave) > 0 ? nave : rev(nave);
  walls(g, ring, lo - 0.4, lo + wallH, 0, null);
  // windows: lancets on the long sides
  const nW = Math.max(3, Math.floor((hz * 2 - 4) / 4.5));
  for (const sx of [-1, 1]) {
    const Fs = new Frame(...(F.p(sx * hx, 0, 0) as [number, number, number]), F.yaw + (sx > 0 ? -Math.PI / 2 : Math.PI / 2));
    for (let i = 0; i < nW; i++) {
      const zc = -hz + 4 + ((hz * 2 - 6) * (i + 0.5)) / nW;
      const lx = sx > 0 ? zc : -zc; // Fs local x runs along the wall
      windowQ(k, Fs, lx - 0.8, lx + 0.8, lo + 3, lo + 8.2, -0.08, -1, 1.3);
      // buttress between windows
      if (i < nW) {
        const bz = -hz + 4 + ((hz * 2 - 6) * i) / nW;
        F.box(g.setCol(stone, 0.95), sx * (hx + 0.5), lo - 0.4, bz, 1.0, wallH - 1.5, 1.1);
        F.box(g.setCol(stone, 0.95), sx * (hx + 0.3), lo + wallH - 1.9, bz, 0.6, 1.6, 0.9);
      }
    }
  }
  // steep gable roof along z
  const sl = k.g.slate.setCol("#c8c8cc");
  const top = lo + wallH;
  for (const sx of [-1, 1]) {
    const o = F.p(sx, 0, 0);
    sl.quadOut(F.p(sx * (hx + 0.5), top - 0.4, -hz - 0.3), F.p(sx * (hx + 0.5), top - 0.4, hz + 0.3), F.p(0, top + rh, hz + 0.3), F.p(0, top + rh, -hz - 0.3), o[0] - F.ox, 1, o[2] - F.oz, [0, 0, 2 * hz, 0, 2 * hz, rh * 1.2, 0, rh * 1.2]);
  }
  // gable ends (stone, with coping) and great west window
  for (const sz of [-1, 1]) {
    const o = F.p(0, 0, sz);
    g.setCol(stone).triOut(F.p(-hx - 0.2, top, sz * (hz + 0.35)), F.p(hx + 0.2, top, sz * (hz + 0.35)), F.p(0, top + rh + 0.6, sz * (hz + 0.35)), o[0] - F.ox, 0, o[2] - F.oz);
  }
  const Fb = new Frame(...(F.p(0, 0, hz + 0.4) as [number, number, number]), F.yaw + Math.PI);
  windowQ(k, Fb, -2.4, 2.4, lo + 3.2, lo + 10.2, -0.05, -1, 3.0);
  for (const x of [-0.8, 0.8]) Fb.box(g.setCol(stone, 1.04), x, lo + 3.2, -0.12, 0.18, 7.2, 0.12); // tracery mullions
  for (const sz of [-1, 1]) for (const sx of [-1, 1]) F.box(g.setCol(stone, 0.93), sx * (hx + 0.2), lo - 0.4, sz * (hz + 0.2), 1.4, wallH + 1.2, 1.4); // corner buttresses
  // Tower at the front corner.
  const s = Math.min(9, Math.max(6, hx * 1.1));
  const tx = hx - s / 2 + 1.2, tz = -hz + s / 2 - 1.5;
  const TH = 32, d = TH - 30;
  F.box(g.setCol(stone, 0.97), tx, lo - 0.4, tz, s, TH + 0.4, s);
  // corner buttresses, stepped
  for (const [cx, cz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    F.box(g.setCol(stone, 0.92), tx + cx * (s / 2), lo - 0.4, tz + cz * (s / 2), 1.5, 18 + d, 1.5);
    F.box(g.setCol(stone, 0.92), tx + cx * (s / 2), lo + 17.6 + d, tz + cz * (s / 2), 1.1, 8, 1.1);
  }
  // string courses
  for (const y of [lo + 12, lo + 21 + d]) F.box(g.setCol(stone, 1.03), tx, y, tz, s + 0.4, 0.45, s + 0.4);
  // belfry lancets and door on all faces
  for (let side = 0; side < 4; side++) {
    const yaw = F.yaw + (side * Math.PI) / 2;
    const c = F.p(tx, 0, tz);
    const Fs = new Frame(c[0], 0, c[2], yaw);
    for (const x of [-1.2, 1.2]) {
      k.g.dark.setCol("#1d1b19");
      const p = (xx: number, y: number): V3 => Fs.p(xx, y, -s / 2 - 0.05);
      const o = Fs.p(0, 0, -1);
      k.g.dark.quadOut(p(x - 0.65, lo + d + 22.5), p(x + 0.65, lo + d + 22.5), p(x + 0.65, lo + d + 27), p(x - 0.65, lo + d + 27), o[0] - Fs.ox, 0, o[2] - Fs.oz);
      k.g.dark.triOut(p(x - 0.65, lo + d + 27), p(x + 0.65, lo + d + 27), p(x, lo + d + 28.2), o[0] - Fs.ox, 0, o[2] - Fs.oz);
    }
    windowQ(k, Fs, -0.7, 0.7, lo + 13.5, lo + 18, -s / 2 - 0.06, -1, 1.0);
    if (side === 0) {
      { const d = F.p(tx, 0, tz - s / 2 - 1); heroDoor(k, F, tx, Math.max(lo, k.world.heightAt(d[0], d[2])), tz - s / 2, "wood2", 2.2, "#c9c3b4"); }
      k.lights.push({ ...xyz(F.p(tx, lo + 3.2, tz - s / 2 - 0.9)), r: 2.5, color: "#ffd8a0" });
      landmarkDoor(k, F, b, tx, tz - s / 2 - 0.75, lo);
    }
    // crenellations
    const n = 4;
    for (let m = 0; m < n; m++) {
      const x = -s / 2 + 0.7 + ((s - 1.4) * m) / (n - 1);
      Fs.box(g.setCol(stone, 1.02), x, lo + TH, -s / 2 + 0.35, 1.0, 1.3, 0.7);
    }
  }
  F.box(g.setCol(stone, 1.0), tx, lo + TH - 0.4, tz, s + 0.5, 0.5, s + 0.5);
  // pinnacles
  for (const [cx, cz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const px = tx + cx * (s / 2 - 0.1), pz = tz + cz * (s / 2 - 0.1);
    F.box(g.setCol(stone, 0.98), px, lo + TH - 0.5, pz, 1.2, 3.2, 1.2);
    const cone = new THREE.ConeGeometry(0.75, 3.2, 4);
    g.add(cone, F.m(px, lo + TH + 2.7 + 1.6, pz, Math.PI / 4), "world");
    cone.dispose();
  }
  cap(k.g.roofFlat.setCol("#9a958c"), [F.p(tx - s / 2, 0, tz - s / 2), F.p(tx + s / 2, 0, tz - s / 2), F.p(tx + s / 2, 0, tz + s / 2), F.p(tx - s / 2, 0, tz + s / 2)].map((p) => [p[0], p[2]] as XZ), undefined, lo + TH + 0.12);
  colBox(k, F, tx, tz, s + 1.5, s + 1.5, lo - 0.5, lo + TH + 3);
  colBox(k, F, 0, 0, hx * 2 + 1, hz * 2, lo - 0.5, top + rh * 0.6);
  footprintColliders(k, f, top);
}

// ------------------------------------------------------------------------------------------------
// Kelvin Smith Library (Hartman-Cox, 1996): cream Indiana limestone, three storeys and an attic under a deep
// cornice. The quad front bows inward around a two-storey colonnade, the name cut in its frieze.
// ------------------------------------------------------------------------------------------------
function ksl(k: Kit, b: Building) {
  const f = fit(k, b);
  const H = 16.5, lime = "#f3ead8";
  buildGeneric(k, { ...b, height: H, levels: 4, roof: "flat", tint: "#fbf3e4", trim: "#e9e0cc", color: undefined }, "limestone", { noRoofDetail: true });
  const lo = f.lo;
  const g = k.g.ashlar;
  // deep stone cornice under the parapet and a string course over the colonnade storeys
  for (const [y0, y1, o] of [[lo + H - 1.3, lo + H - 0.4, 0.7], [lo + 9.6, lo + 10.1, 0.25]] as const) {
    const out = offset(f.outer, o);
    walls(g.setCol("#ece2cc"), out, y0, y1, 0, null);
    band(g, f.outer, out, y0, false);
    band(g, f.outer, out, y1, true);
  }
  // The entrance front is the concave curve on the south-east side of the OSM footprint (it faces the walk from
  // Euclid Avenue): aim the frame along that normal and find the wall by casting from the footprint center.
  const [ccx, ccz] = centroid(f.outer);
  const dirX = 0.66, dirZ = 0.75;
  let hz = 10;
  for (let i = 0; i < f.outer.length; i++) {
    const a = f.outer[i], c = f.outer[(i + 1) % f.outer.length];
    const ex = c[0] - a[0], ez = c[1] - a[1], den = dirX * ez - dirZ * ex;
    if (Math.abs(den) < 1e-6) continue;
    const t = ((a[0] - ccx) * ez - (a[1] - ccz) * ex) / den, u = ((a[0] - ccx) * dirZ - (a[1] - ccz) * dirX) / den;
    if (t > 0 && u >= 0 && u <= 1) hz = t;
  }
  const F = new Frame(ccx, 0, ccz, Math.atan2(-dirX, -dirZ));
  const hx = 26;
  // concave colonnade: posts on a shallow arc, the middle set back toward the wall
  const CW = Math.min(34, hx * 2 * 0.66), sag = 2.6, D = 4.4, plat = 0.45, colH = 9;
  const zc = (x: number) => -hz - D + sag * (1 - (2 * x / CW) ** 2);
  const N = 10;
  const xs = Array.from({ length: N }, (_, i) => -CW / 2 + (CW * i) / (N - 1));
  // platform and steps
  F.box(g.setCol(lime, 0.98), 0, lo - 0.4, -hz - D / 2 - 0.6, CW + 3, plat + 0.4, D + 1.6);
  colBox(k, F, 0, -hz - D / 2 - 0.6, CW + 3, D + 1.6, lo - 0.5, lo + plat);
  steps(k, F, 0, CW * 0.6, -hz - D - 2.2, -hz - D - 1.4, lo, lo + plat, "#e6dcc6");
  // dark recessed glazing behind the colonnade
  const ent = lo + plat + colH;
  for (let i = 0; i < N; i++) {
    const x = xs[i], z = zc(x);
    if (i === 0 || i === N - 1) F.box(g.setCol(lime), x, lo + plat, z, 1.7, colH, 1.7); // end piers
    else column(k, F, x, z, lo + plat, colH, 0.55, "#f8f0e0", k.quality === "low" ? 8 : 14);
  }
  // entablature (architrave + frieze + cornice) along the arc, and the colonnade roof back to the wall
  for (let i = 0; i < N - 1; i++) {
    const x0 = xs[i], x1 = xs[i + 1], z0 = zc(x0), z1 = zc(x1);
    const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, L = Math.hypot(x1 - x0, z1 - z0) + 0.5, ry = Math.atan2(-(z1 - z0), x1 - x0);
    F.box(g.setCol(lime, 1.02), mx, ent, mz, L, 0.8, 1.5, ry);
    F.box(g.setCol(lime, 0.98), mx, ent + 0.8, mz, L, 1.3, 1.4, ry);
    F.box(g.setCol(lime, 1.04), mx, ent + 2.1, mz - 0.1, L + 0.3, 0.45, 1.9, ry);
    // the wall behind follows the same curve: dark recessed glazing and the colonnade ceiling back to it
    const wz = -hz - sag * 0.8 * ((mx * 2) / CW) ** 2;
    F.box(k.g.dark.setCol("#26313a"), mx, lo + plat, wz - 0.1, L - 0.6, colH - 0.6, 0.3, ry);
    F.box(g.setCol(lime, 0.96), mx, ent + 0.6, (mz + wz) / 2, Math.abs(x1 - x0), 1.9, Math.abs(wz - mz) + 0.6, ry);
  }
  colBox(k, F, 0, -hz - D / 2 + sag / 2, CW, D - sag + 1, ent, ent + 2.6);
  signAt(k, F, 0, ent + 1.45, zc(0) - 0.72, Math.min(14, CW * 0.55), 0.85, [{ text: "KELVIN SMITH LIBRARY", size: 0.62, y: 0.55, family: "Georgia, 'Times New Roman', serif" }], "#4a4436", "#f1e7d2");
  // entrance doors in the middle bay
  // where the walk from Euclid ends: a lit glass bay in white frames
  const dx = -102.6 - F.ox, dz = -360.1 - F.oz;
  const ex = dx * F.c - dz * F.s, ez = -hz - sag * 0.8 * ((ex * 2) / CW) ** 2 - 0.6;
  const ep = F.p(ex, 0, ez - 0.6), ey = Math.max(lo + plat, k.world.heightAt(ep[0], ep[2]));
  heroDoor(k, F, ex, ey, ez, "glass4", 4.4, "#e9e6dd");
  landmarkDoor(k, F, b, ex, ez - 0.1, ey);
  k.lights.push({ ...xyz(F.p(ex, lo + 3.6, -hz - 1.5)), r: 3, color: "#fff0d0" });
  for (const x of [xs[2], xs[N - 3]]) k.lights.push({ ...xyz(F.p(x, lo + 3.2, zc(x) - 1)), r: 2.4, color: "#ffe6b8" });
  // limestone monument sign out on the lawn
  // (beside the walk that crosses it, not on it: the nearest clear spot)
  const pave = pavementOf(CAMPUS), z0 = -hz - D - 12;
  const on = (sx: number, sz: number) => [-3.6, -1.8, 0, 1.8, 3.6].every((o) => { const q = F.p(sx + o, 0, sz); return pave.clear(q[0], q[2], 0.7); });
  let xs0 = 0, zs = z0;
  find: for (let d = 0; d < 14; d += 0.5) for (let a = 0; a < 16; a++) if (on(Math.cos((a * Math.PI) / 8) * d, z0 + Math.sin((a * Math.PI) / 8) * d)) { xs0 = Math.cos((a * Math.PI) / 8) * d; zs = z0 + Math.sin((a * Math.PI) / 8) * d; break find; }
  F.box(g.setCol("#e6dece"), xs0, lo - 0.2, zs, 7.5, 1.4, 0.8);
  colBox(k, F, xs0, zs, 7.5, 0.8, lo - 0.5, lo + 1.2);
  signAt(k, F, xs0, lo + 0.75, zs - 0.41, 6.6, 0.85, [
    { text: "KELVIN SMITH LIBRARY", size: 0.42, y: 0.4, weight: "600", family: "Georgia, serif" },
    { text: "CASE WESTERN RESERVE UNIVERSITY", size: 0.2, y: 0.78, family: "Georgia, serif" },
  ], "#0a2f5c", "#e6dece");
}

// ------------------------------------------------------------------------------------------------
// Tinkham Veale University Center (2014): two storeys of glass under a thin white fascia and a gently tilted green
// roof with deep wood soffits (about 10 m at its high end).
// ------------------------------------------------------------------------------------------------
function tink(k: Kit, b: Building) {
  const f = fit(k, b);
  const lo = f.lo;
  const { ob } = f;
  const c = Math.cos(ob.yaw), s = Math.sin(ob.yaw);
  const hx = ob.L / 2, hz = ob.W / 2;
  // roof height: low at one end, sweeping up to the other, cambered across
  const fy = (x: number, z: number) => {
    const dx = x - ob.cx, dz = z - ob.cz;
    const lx = dx * c - dz * s, lz = dx * s + dz * c;
    const t = THREE.MathUtils.clamp((lx / hx + 1) / 2, -0.1, 1.1);
    const q = THREE.MathUtils.clamp(lz / hz, -1.3, 1.3);
    return lo + 7.6 + 2.0 * Math.pow(Math.max(0, t), 1.4) + 0.5 * (1 - q * q);
  };
  const fac = facadeTex("glass");
  walls(k.g.glass.setCol("#e8f4f2"), f.outer, lo - 0.3, (x, z) => fy(x, z) - 0.3, lo, fac, 0, 2.5);
  for (const h of f.holes) walls(k.g.glass.setCol("#e8f4f2"), h, lo - 0.3, (x, z) => fy(x, z) - 0.3, lo, fac, 0, 2.5);
  const roof = offset(f.outer, 2.2);
  const cellSize = k.quality === "low" ? 5 : 3;
  const sed = ["#6f8b46", "#7a9750", "#647f3e", "#86a058", "#71904a"];
  curvedCap(k.g.plain.setCol(sed[0]), roof, (x, z) => fy(x, z) + 0.7, cellSize, true);
  curvedCap(k.g.plain.setCol("#b98a5a"), roof, (x, z) => fy(x, z) - 0.3, cellSize, false);
  bandWall(k.g.plain.setCol("#f0efe9"), roof, (x, z) => fy(x, z) - 0.3, (x, z) => fy(x, z) + 0.75);
  // slim white columns carrying the overhang
  const g = k.g.plain.setCol("#f2f2ee");
  for (let i = 0; i < roof.length; i++) {
    const a = roof[i], bb = roof[(i + 1) % roof.length];
    const len = Math.hypot(bb[0] - a[0], bb[1] - a[1]);
    const n = Math.floor(len / 7);
    for (let m = 1; m <= n; m++) {
      const t = m / (n + 1);
      const x = a[0] + (bb[0] - a[0]) * t, z = a[1] + (bb[1] - a[1]) * t;
      const ix = x + ((bb[1] - a[1]) / len) * -1.1, iz = z - ((bb[0] - a[0]) / len) * -1.1;
      g.box(ix, lo - 0.2, iz, 0.35, fy(ix, iz) - lo, 0.35);
    }
  }
  // warm interior glow sprites + a big sign
  const [cx, cz] = centroid(f.outer);
  k.lights.push({ x: cx, y: lo + 4, z: cz, r: 6, color: "#ffe3b8" });
  let maxY = lo;
  for (const p of f.outer) maxY = Math.max(maxY, fy(p[0], p[1]));
  footprintColliders(k, f, maxY + 0.7);
}

// ------------------------------------------------------------------------------------------------
// Adelbert Hall (1881): buff sandstone with darker red sandstone belt courses, four storeys under a steep slate
// hip roof with dormers, and a tall central tower with a pyramid roof on the quad front.
// ------------------------------------------------------------------------------------------------
function adelbert(k: Kit, b: Building) {
  const f = fit(k, b);
  const H = 17, sand = "#ecd6b2", red = "#a46a52";
  buildGeneric(k, { ...b, kind: "stone", roof: "hip", height: H, levels: 4, roofHeight: 6.5, color: undefined, tint: sand, trim: "#c9b08a" }, "stone");
  const lo = f.lo;
  // red sandstone belt courses at the floor lines
  for (const y of [lo + 0.9, lo + 4.6, lo + 8.6, lo + 12.6]) {
    const out = offset(f.outer, 0.12);
    walls(k.g.ashlar.setCol(red), out, y, y + 0.4, 0, null);
    band(k.g.ashlar, f.outer, out, y + 0.4, true);
    band(k.g.ashlar, f.outer, out, y, false);
  }
  const { F, hx, hz } = facing(f, quad(k), "long");
  // dormers along the front and back slopes
  const nd = Math.max(2, Math.min(6, Math.floor((hx * 2 - 16) / 7)));
  for (const sz of [-1, 1])
    for (let i = 0; i < nd; i++) {
      let x = -hx + 5 + ((hx * 2 - 10) * (i + 0.5)) / nd;
      if (sz < 0 && Math.abs(x) < 6) x += x < 0 ? -4 : 4; // clear the tower
      const z = sz * (hz - 2.2), y = lo + H + 0.4;
      F.box(k.g.ashlar.setCol(sand, 0.97), x, y, z, 2.4, 2.6, 2.2);
      F.box(k.g.dark.setCol("#26303a"), x, y + 0.5, z + sz * 1.12, 1.2, 1.6, 0.06);
      const roofP = k.g.slate.setCol("#ffffff");
      const a = F.p(x - 1.45, y + 2.6, z + sz * 1.25), c2 = F.p(x + 1.45, y + 2.6, z + sz * 1.25), ap = F.p(x, y + 4.0, z + sz * 1.25);
      const o = F.p(0, 0, sz);
      k.g.ashlar.setCol(sand, 0.97).triOut(a, c2, ap, o[0] - F.ox, 0, o[2] - F.oz);
      for (const sx of [-1, 1]) { const od = F.p(sx, 0, 0); roofP.quadOut(F.p(x + sx * 1.45, y + 2.6, z + sz * 1.25), F.p(x, y + 4.0, z + sz * 1.25), F.p(x, y + 4.0, z - sz * 1.4), F.p(x + sx * 1.45, y + 2.6, z - sz * 1.4), od[0] - F.ox, 1, od[2] - F.oz); }
    }
  // central tower, standing a little proud of the quad front
  const s = 7.2, TH = 27, tz = -hz + s / 2 - 2.2;
  const ring: XZ[] = [F.p(-s / 2, 0, tz - s / 2), F.p(s / 2, 0, tz - s / 2), F.p(s / 2, 0, tz + s / 2), F.p(-s / 2, 0, tz + s / 2)].map((p) => [p[0], p[2]] as XZ);
  const fac = facadeTex("stone");
  const tr = signedArea(ring) > 0 ? ring : rev(ring);
  walls(k.g.stone.setCol(sand), tr, lo - 0.4, lo + TH, lo, fac);
  for (const y of [lo + 4.6, lo + 8.6, lo + 12.6, lo + 17.4]) F.box(k.g.ashlar.setCol(red), 0, y, tz, s + 0.3, 0.4, s + 0.3);
  F.box(k.g.ashlar.setCol("#c9b08a"), 0, lo + TH - 0.2, tz, s + 0.9, 0.8, s + 0.9);
  // belfry: paired round-arched openings under the cornice
  for (let side = 0; side < 4; side++) {
    const c = F.p(0, 0, tz);
    const Fs = new Frame(c[0], 0, c[2], F.yaw + (side * Math.PI) / 2);
    for (const x of [-1.3, 1.3]) Fs.box(k.g.dark.setCol("#1d1b19"), x, lo + TH - 6.2, -s / 2 - 0.05, 1.3, 4.2, 0.1);
  }
  // steep pyramid roof
  const sp = k.g.slate.setCol("#d0d0d4");
  const RH = 9;
  const apex = F.p(0, lo + TH + RH, tz);
  const cs: V3[] = [F.p(-s / 2 - 0.5, lo + TH + 0.6, tz - s / 2 - 0.5), F.p(s / 2 + 0.5, lo + TH + 0.6, tz - s / 2 - 0.5), F.p(s / 2 + 0.5, lo + TH + 0.6, tz + s / 2 + 0.5), F.p(-s / 2 - 0.5, lo + TH + 0.6, tz + s / 2 + 0.5)];
  const ctr = F.p(0, lo + TH, tz);
  for (let i = 0; i < 4; i++) {
    const a = cs[i], bb = cs[(i + 1) % 4];
    sp.triOut(a, bb, apex, (a[0] + bb[0]) / 2 - ctr[0], 0.5, (a[2] + bb[2]) / 2 - ctr[2], [0, 0, s + 1, 0, (s + 1) / 2, RH]);
  }
  F.box(k.g.plain.setCol("#3b3b3b"), 0, lo + TH + RH - 0.4, tz, 0.15, 2.2, 0.15); // finial
  // arched entrance in the tower
  F.box(k.g.ashlar.setCol(red), 0, lo - 0.3, tz - s / 2 - 0.4, 3.8, 4.8, 0.8);
  { const d = F.p(0, 0, tz - s / 2 - 1.6); heroDoor(k, F, 0, Math.max(lo, k.world.heightAt(d[0], d[2])), tz - s / 2 - 0.8, "wood2", 2.2, red); }
  k.lights.push({ ...xyz(F.p(0, lo + 3.4, tz - s / 2 - 1.5)), r: 2.6, color: "#ffd8a0" });
  landmarkDoor(k, F, b, 0, tz - s / 2 - 0.8, lo);
  colBox(k, F, 0, tz, s + 1, s + 1, lo - 0.5, lo + TH + 2);
  // chimneys through the roof
  for (const x of [-f.ob.L * 0.32, f.ob.L * 0.32]) F.box(k.g.ashlar.setCol("#8e5a48"), x, lo + H, hz * 0.1, 1.2, 7.5, 1.6);
  signAt(k, F, 0, lo + 5.4, tz - s / 2 - 0.82, 3.4, 0.45, [{ text: "ADELBERT HALL", size: 0.7, y: 0.55, family: "Georgia, serif" }], "#3a2418", "#e2c8a8");
}

// ------------------------------------------------------------------------------------------------
// Cleveland Museum of Art: white marble Beaux-Arts block, Ionic portico and grand steps toward Wade Lagoon,
// glass atrium on top.
// ------------------------------------------------------------------------------------------------
function cma(k: Kit, b: Building) {
  const f = fit(k, b);
  const lo = f.lo, H = 19, marble = "#f7f4ee";
  mass(k, f.outer, f.holes, lo - 0.4, lo + H, marble, 0.9, 1.6);
  if (k.quality !== "low") pilasters(k, f.outer, lo + 1.5, lo + H - 1.1, 7, 1.0, "#fbf8f2");
  // base course
  const bo = offset(f.outer, 0.35);
  walls(k.g.ashlar.setCol("#d9d4c8"), bo, lo - 0.4, lo + 1.5, 0, null);
  band(k.g.ashlar, f.outer, bo, lo + 1.5, true);
  footprintColliders(k, f, lo + H + 1.6);
  // front toward the lagoon (south)
  let lag: XZ | null = null;
  for (const a of k.world.data.areas) if (a.kind === "water" && (!a.name || /Wade|Lagoon/i.test(a.name))) {
    const c = centroid(a.poly);
    if (!lag || Math.hypot(c[0] - f.ob.cx, c[1] - f.ob.cz) < Math.hypot(lag[0] - f.ob.cx, lag[1] - f.ob.cz)) lag = c;
  }
  const { F, hx, hz } = facing(f, lag ?? [f.ob.cx, f.ob.cz + 200], "any");
  const g = k.g.ashlar;
  const PW = Math.min(44, hx * 2 * 0.4), D = 6, plat = 2.6, colH = 12.5;
  const zf = -hz - D;
  F.box(g.setCol(marble), 0, lo - 0.4, -hz - D / 2 + 2.5, PW + 4, plat + 0.4, D + 5);
  colBox(k, F, 0, -hz - D / 2 + 2.5, PW + 4, D + 5, lo - 0.5, lo + plat);
  steps(k, F, 0, PW + 16, zf - 7, zf, lo, lo + plat, "#efebe2");
  F.box(g.setCol(marble, 0.99), 0, lo, -hz + 2.5, PW, H + 1, 6);
  colBox(k, F, 0, -hz + 2.5, PW, 6, lo, lo + H);
  const n = 8;
  for (let i = 0; i < n; i++) {
    const x = -PW / 2 + 2 + ((PW - 4) * i) / (n - 1);
    column(k, F, x, zf + 1.4, lo + plat, colH, 0.72, "#fdfbf6", k.quality === "low" ? 8 : 16);
  }
  const ent = lo + plat + colH;
  F.box(g.setCol(marble, 1.02), 0, ent, -hz - D / 2 + 1.5, PW + 1, 1.0, D + 3);
  F.box(g.setCol(marble, 0.99), 0, ent + 1.0, -hz - D / 2 + 1.5, PW + 1, 1.4, D + 3);
  F.box(g.setCol(marble, 1.03), 0, ent + 2.4, -hz - D / 2 + 1.5, PW + 2, 0.5, D + 4);
  F.box(g.setCol(marble, 0.98), 0, ent + 2.9, -hz - D / 2 + 2.5, PW - 4, 2.6, D + 1); // attic
  signAt(k, F, 0, ent + 1.7, zf - 0.21, PW * 0.75, 1.0, [{ text: "THE CLEVELAND MUSEUM OF ART", size: 0.62, y: 0.53, family: "Georgia, 'Times New Roman', serif" }], "#7c7564", "#f4f0e8");
  for (const x of [-PW * 0.22, PW * 0.22, 0]) F.box(k.g.dark.setCol("#22201d"), x, lo + plat, -hz - 0.6, 2.8, 5.5, 0.5);
  k.lights.push({ ...xyz(F.p(0, lo + plat + 4, -hz - 2)), r: 4, color: "#ffe2b8" });
  landmarkDoor(k, F, b, 0, -hz - 0.85, lo + plat);
  // Glass atrium rising from the middle of the roof.
  const ax = Math.min(hx * 0.45, 45), az = Math.min(hz * 0.4, 30);
  let at: XZ[] = [F.p(-ax, 0, -az + hz * 0.2), F.p(ax, 0, -az + hz * 0.2), F.p(ax, 0, az + hz * 0.2), F.p(-ax, 0, az + hz * 0.2)].map((p) => [p[0], p[2]] as XZ);
  if (signedArea(at) < 0) at = rev(at);
  walls(k.g.glass.setCol("#eef6f8"), at, lo + H, lo + H + 5, lo + H, facadeTex("glass"));
  const cc = F.p(0, 0, hz * 0.2);
  curvedCap(k.g.glass.setCol("#dfeef2"), at, (x, z) => {
    const d = Math.hypot(x - cc[0], z - cc[2]) / Math.max(ax, az);
    return lo + H + 5 + 2.5 * Math.max(0, 1 - d * d);
  }, 6, true);
}

// ------------------------------------------------------------------------------------------------
// Peter B. Lewis Building (Gehry): brick base with cascading stainless-steel ribbons over the top.
// ------------------------------------------------------------------------------------------------
function pbl(k: Kit, b: Building) {
  const f = fit(k, b);
  const H = 14;
  buildGeneric(k, { ...b, height: H, roof: "flat", color: "#e9c7b8" }, "brick", { noRoofDetail: true });
  const lo = f.lo, top = lo + H;
  const ob = f.ob;
  const F = new Frame(ob.cx, 0, ob.cz, ob.yaw);
  const hx = ob.L / 2, hz = ob.W / 2;
  const nu = k.quality === "low" ? 14 : 26, nv = k.quality === "low" ? 4 : 7;
  const col = new THREE.Color();
  const pts: V3[] = [];
  // Parametric sheet: fn(u, v) -> local point. Smooth normals from the grid; colors fake reflections.
  const sheet = (fn: (u: number, v: number) => V3, phase: number) => {
    pts.length = 0;
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) pts.push(fn(i / nu, (j / nv) * 2 - 1));
    const P = (i: number, j: number) => pts[Math.min(nu, Math.max(0, i)) * (nv + 1) + Math.min(nv, Math.max(0, j))];
    const W = (i: number, j: number): V3 => {
      const p = P(i, j);
      return F.p(p[0], p[1], p[2]);
    };
    const N = (i: number, j: number): V3 => {
      const a = W(i + 1, j), b0 = W(i - 1, j), c = W(i, j + 1), d = W(i, j - 1);
      const ux = a[0] - b0[0], uy = a[1] - b0[1], uz = a[2] - b0[2];
      const vx = c[0] - d[0], vy = c[1] - d[1], vz = c[2] - d[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      if (ny < 0) (nx = -nx), (ny = -ny), (nz = -nz);
      const l = Math.hypot(nx, ny, nz) || 1;
      return [nx / l, ny / l, nz / l];
    };
    const g = k.g.steel;
    const V = (i: number, j: number) => {
      const p = W(i, j), n = N(i, j);
      steelColor(col, n[0], n[1], n[2], phase + i * 0.15);
      g.col.copy(col);
      g.vert(p[0], p[1], p[2], n[0], n[1], n[2], i / nu, j / nv);
    };
    // Wind each triangle so its front face agrees with the (up-facing) normal; DoubleSide then flips correctly underneath.
    const tri = (a: [number, number], b: [number, number], c: [number, number]) => {
      const A = W(a[0], a[1]), B = W(b[0], b[1]), C = W(c[0], c[1]), n = N(a[0], a[1]);
      const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
      const d = (uy * vz - uz * vy) * n[0] + (uz * vx - ux * vz) * n[1] + (ux * vy - uy * vx) * n[2];
      if (d >= 0) (V(a[0], a[1]), V(b[0], b[1]), V(c[0], c[1]));
      else (V(a[0], a[1]), V(c[0], c[1]), V(b[0], b[1]));
    };
    for (let i = 0; i < nu; i++)
      for (let j = 0; j < nv; j++) {
        tri([i, j], [i + 1, j], [i + 1, j + 1]);
        tri([i, j], [i + 1, j + 1], [i, j + 1]);
      }
  };
  const rnd = mulberry(Math.round(Math.abs(ob.cx * 13 + ob.cz * 7)) + 11);
  // Petals: curved steel sheets, each rising from the roof into a crest and curling over, at random headings.
  // Near the edges they drape down outside the brick; toward the middle they pile up into the tall center.
  const np = k.quality === "low" ? 8 : 13;
  for (let i = 0; i < np; i++) {
    const ring = i < 4 ? 0.25 : 0.85; // first few form the tall core
    const px = (rnd() - 0.5) * hx * 1.6 * ring, pz = (rnd() - 0.5) * hz * 1.4 * ring;
    const edge = Math.max(Math.abs(px) / hx, Math.abs(pz) / hz);
    // head roughly outward so the curl falls over the nearest facade
    const out = Math.atan2(pz, px);
    const pyaw = i < 4 ? rnd() * Math.PI * 2 : out + (rnd() - 0.5) * 1.4;
    const A = (i < 4 ? 8 + rnd() * 5 : 3.5 + rnd() * 4) * (1 - 0.3 * edge);
    const R = 5 + rnd() * 6 + (i < 4 ? 2 : 0);
    const w = 6 + rnd() * 7;
    const twist = (rnd() - 0.5) * 1.8;
    const curl = 0.25 + rnd() * 0.55;
    const cp = Math.cos(pyaw), sp = Math.sin(pyaw);
    sheet((u, v) => {
      const a = THREE.MathUtils.lerp(Math.PI * 1.02, -curl, u);
      const along = R * Math.cos(a);
      let y = top - 0.6 + A * Math.sin(a);
      const half = (w / 2) * (0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, u * 1.2)));
      const tw = twist * (u - 0.4);
      const bb = v * half;
      const bOff = bb * Math.cos(tw);
      y += bb * Math.sin(tw) + 0.9 * Math.cos((v * Math.PI) / 2) * Math.sin(Math.PI * u);
      return [px + along * cp - bOff * sp, Math.max(lo + 2.5, y), pz + along * sp + bOff * cp];
    }, i * 1.7);
  }
  // Colliders: ribbons overhang the walls; block their footprint up to the top.
  footprintColliders(k, f, top + 10);
  const { F: Fe, hz: ez } = facing(f, nearestOnPath(k.world, /Bellflower/i, ob.cx, ob.cz), "any");
  signAt(k, Fe, 0, lo + 3.6, -ez - 0.3, 7, 0.6, [{ text: "WEATHERHEAD SCHOOL OF MANAGEMENT", size: 0.5, y: 0.55, weight: "600", family: "Helvetica, Arial, sans-serif" }], "#e8e8e8", "#3a2a24");
  landmarkDoor(k, Fe, b, 0, -ez, lo, true);
}

// ------------------------------------------------------------------------------------------------
// Roger E. Susi Interdisciplinary Research Building (ISEB, opened Oct 2026) on the west edge of the Case Quad, on the
// old Yost Hall site. Five floors of glass above the quad, more where the hill drops toward MLK Drive; silver metal
// floor bands and vertical fins; a three-storey glass gateway and a stone terrace face the quad.
// ------------------------------------------------------------------------------------------------
function iseb(k: Kit, b: Building) {
  const f = fit(k, b);
  const lo = f.lo, hi = f.hi, FL = 4.4;
  const top = hi + FL * 5;
  buildGeneric(k, { ...b, kind: "glass", roof: "flat", height: top - lo }, "glass", { noRoofDetail: true });
  const metal = "#d9dde0", fin = "#c3c8cc";
  const pg = k.g.plain;
  // floor bands (metal spandrels) wrapping the footprint, down the hill too
  const o = offset(f.outer, 0.25);
  for (let y = top - FL; y > lo + 1.5; y -= FL) {
    walls(pg.setCol(metal), o, y - 0.5, y + 0.4, 0, null);
    band(pg, f.outer, o, y + 0.4, true);
    band(pg, f.outer, o, y - 0.5, false);
  }
  // parapet
  walls(pg.setCol(metal), o, top - 0.2, top + 1.1, 0, null);
  walls(pg, rev(f.outer), top, top + 1.1, 0, null);
  band(pg, f.outer, o, top + 1.1, true);
  // vertical fins on the upper floors (the quad-level lobby floor stays clear glass)
  if (k.quality !== "low") {
    for (let i = 0; i < f.outer.length; i++) {
      const a = f.outer[i], c = f.outer[(i + 1) % f.outer.length];
      const dx = c[0] - a[0], dz = c[1] - a[1], len = Math.hypot(dx, dz);
      if (len < 4) continue;
      const nx = dz / len, nz = -dx / len; // outward normal of a positive ring
      const Fe = (t: number) => new Frame(a[0] + dx * t, 0, a[1] + dz * t, Math.atan2(-nx, -nz));
      const n = Math.floor(len / 3.2);
      for (let m = 1; m < n; m++) Fe(m / n).box(pg.setCol(fin, m % 3 === 0 ? 0.92 : 1), 0, hi + FL - 0.5, -0.55, 0.24, top - hi - FL + 1.5, 0.8);
    }
  }
  // mechanical penthouse, set back from the quad
  const { F, hx, hz } = facing(f, quad(k), "any");
  F.box(pg.setCol("#b9bec2"), 0, top, hz * 0.25, hx * 0.9, 4.2, hz * 0.7);
  F.box(pg.setCol("#cfd3d6"), 0, top + 4.2, hz * 0.25, hx * 0.9 + 0.6, 0.4, hz * 0.7 + 0.6);
  // Glass gateway toward the quad: three storeys standing proud of the facade, under a white canopy.
  const gp = F.p(0, 0, -hz - 3);
  const g0 = k.world.heightAt(gp[0], gp[2]);
  const GW = Math.min(18, hx * 0.7), GD = 3.5, GH = FL * 3;
  const r = (x0: number, x1: number, z0: number, z1: number): XZ[] => [F.p(x0, 0, z0), F.p(x1, 0, z0), F.p(x1, 0, z1), F.p(x0, 0, z1)].map((p) => [p[0], p[2]] as XZ);
  let gate = r(-GW / 2, GW / 2, -hz - GD, -hz + 1.5);
  if (signedArea(gate) < 0) gate = rev(gate);
  walls(k.g.glass.setCol("#e6f2f5"), gate, g0 - 0.4, g0 + GH, g0, facadeTex("glass"));
  cap(pg.setCol("#e9ebec"), gate, undefined, g0 + GH);
  for (let i = 0; i <= 6; i++) F.box(pg.setCol(metal), -GW / 2 + (GW * i) / 6, g0 - 0.3, -hz - GD - 0.1, 0.22, GH, 0.3); // mullions
  F.box(pg.setCol("#f2f3f3"), 0, g0 + GH, -hz - GD / 2 - 1, GW + 5, 0.6, GD + 5); // canopy slab
  colBox(k, F, 0, -hz - GD / 2 + 0.75, GW, GD + 1.5, g0 - 0.5, g0 + GH + 0.6);
  F.box(k.g.dark.setCol("#1c242b"), 0, g0, -hz - GD - 0.15, 5, 3.2, 0.3); // doors
  landmarkDoor(k, F, b, 0, -hz - GD - 0.3, g0);
  k.lights.push({ ...xyz(F.p(0, g0 + 3.4, -hz - GD - 1.2)), r: 3.2, color: "#fff0d8" });
  signAt(k, F, 0, g0 + GH + 0.3, -hz - GD - 3.52, (GW + 5) * 0.85, 0.5, [{ text: "SUSI INTERDISCIPLINARY RESEARCH BUILDING", size: 0.62, y: 0.55, weight: "600", family: "Helvetica, Arial, sans-serif" }], "#003071", "#f2f3f3");
  // Kelvin & Eleanor Smith Foundation Terrace: a pale stone deck in front of the gateway (only where the ground is
  // near level, so it never floats).
  const tz = -hz - GD - 4;
  let tlo = Infinity, thi = -Infinity;
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]]) {
    const p = F.p((sx * (GW + 8)) / 2, 0, tz + (sz * 7) / 2);
    const h = k.world.heightAt(p[0], p[2]);
    tlo = Math.min(tlo, h);
    thi = Math.max(thi, h);
  }
  if (thi - tlo < 1.2) F.box(k.g.ashlar.setCol("#ddd6c8"), 0, tlo - 0.6, tz, GW + 8, thi - tlo + 0.66, 7);
  // limestone monument sign at the lawn edge
  const mx = GW / 2 + 7, mz = tz - 3;
  const mp = F.p(mx, 0, mz), my = k.world.heightAt(mp[0], mp[2]);
  F.box(k.g.ashlar.setCol("#e6dece"), mx, my - 0.3, mz, 6.5, 1.5, 0.7);
  colBox(k, F, mx, mz, 6.5, 0.7, my - 0.5, my + 1.2);
  signAt(k, F, mx, my + 0.7, mz - 0.36, 5.8, 0.8, [
    { text: "SUSI RESEARCH BUILDING", size: 0.4, y: 0.42, weight: "600", family: "Georgia, serif" },
    { text: "INTERDISCIPLINARY SCIENCE & ENGINEERING", size: 0.18, y: 0.8, family: "Georgia, serif" },
  ], "#0a2f5c", "#e6dece");
}

function mulberry(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
