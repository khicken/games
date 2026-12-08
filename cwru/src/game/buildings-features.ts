// Distinctive pieces for real CWRU buildings (Building.features from scripts/campus-buildings.mjs): Gothic towers
// and crenellation, the Church of the Covenant bell tower, cupolas, turrets, chimneys, dormers, cross gables,
// porches, deep cornices and granite bases, plus a name sign over the main door. Everything goes into the shared
// per-material geometry (no new draw calls).
import * as THREE from "three";
import type { Building, XZ } from "./contracts";
import { Frame, type Geo } from "./buildings-geo";
import { band, cap, rev, walls, type Kit } from "./buildings-kit";
import { offset, polyColliders, positive, type OBB } from "./buildings-shape";
import { facadeTex, type FacadeKind } from "./buildings-tex";
import { nearestOnPath } from "./landmarks-kit";

export interface DoorSpot { mx: number; mz: number; nx: number; nz: number; dx: number; dz: number; y: number; yaw: number }

interface Ctx {
  k: Kit;
  b: Building;
  fk: FacadeKind;
  wallCol: string;
  trim: string;
  outer: XZ[];
  ob: OBB;
  lo: number;
  top: number; // wall top
  roofTop: number; // ridge / dome top
  pitched: boolean; // a real gable/hip roof on the OBB (not a mansard / flat)
  r: () => number;
  door?: DoorSpot;
}

const square = (F: Frame, x: number, z: number, w: number, d: number): XZ[] => {
  const pts = [F.p(x - w / 2, 0, z - d / 2), F.p(x + w / 2, 0, z - d / 2), F.p(x + w / 2, 0, z + d / 2), F.p(x - w / 2, 0, z + d / 2)];
  return positive(pts.map((p) => [p[0], p[2]] as XZ));
};

function colliders(k: Kit, ring: XZ[], y0: number, y1: number) {
  for (const c of polyColliders(ring, undefined, y0, y1, 0.9)) k.colliders.push(c);
}

/** Merlons along a ring (a crenellated parapet): blocks `w` wide every `step` m, from y up `h`. */
function crenels(g: Geo, ring: XZ[], y: number, h: number, step = 1.9, w = 0.95) {
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < step) continue;
    const n = Math.floor(L / step);
    const dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L;
    const yaw = Math.atan2(-dz, dx);
    const pad = (L - (n - 1) * step) / 2;
    for (let j = 0; j < n; j++) {
      const t = pad + j * step;
      g.box(a[0] + dx * t, y, a[1] + dz * t, w, h, 0.5, yaw);
    }
  }
}

/** A square masonry tower with a flat top, parapet and (optionally) crenels; returns its top. */
function tower(c: Ctx, F: Frame, x: number, z: number, w: number, y1: number, opts: { crenel?: boolean; spire?: number; belfry?: boolean; pinnacles?: boolean } = {}) {
  const { k, fk, lo } = c;
  const ring = square(F, x, z, w, w);
  const fac = facadeTex(fk);
  const y0 = lo - 0.4;
  walls(k.g[fk].setCol(c.wallCol), ring, y0, y1, lo, fac, 0);
  cap(k.g.roofFlat.setCol("#d8d4cc"), ring, undefined, y1);
  const out = offset(ring, 0.25);
  const pg = k.g.ashlar.setCol(c.trim);
  walls(pg, out, y1 - 0.6, y1 + 0.8, 0, null);
  walls(pg, rev(ring), y1, y1 + 0.8, 0, null);
  band(pg, ring, out, y1 + 0.8, true);
  band(pg, ring, out, y1 - 0.6, false);
  // a stone string course two thirds up
  const sc = offset(ring, 0.12), ys = lo + (y1 - lo) * 0.66;
  walls(pg, sc, ys - 0.3, ys, 0, null);
  band(pg, ring, sc, ys, true);
  band(pg, ring, sc, ys - 0.3, false);
  if (opts.crenel) crenels(pg, out, y1 + 0.8, 0.7, 1.5, 0.8);
  if (opts.belfry) {
    // louvered lancet openings, two per face, under the parapet
    for (const [fx, fz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
      for (const s of [-1, 1]) {
        const lx = x + (fz ? s * w * 0.2 : fx * (w / 2 + 0.02)), lz = z + (fx ? s * w * 0.2 : fz * (w / 2 + 0.02));
        const p = F.p(lx, 0, lz);
        const yaw = F.yaw + (fx ? Math.PI / 2 : 0);
        k.g.dark.setCol("#15181b").box(p[0], y1 - 7.5, p[2], w * 0.13, 5.5, 0.12, yaw);
        k.g.ashlar.setCol(c.trim).box(p[0], y1 - 7.9, p[2], w * 0.2, 0.4, 0.3, yaw);
        k.g.ashlar.setCol(c.trim).box(p[0], y1 - 2.2, p[2], w * 0.2, 0.5, 0.3, yaw);
      }
    }
  }
  let topY = y1 + 0.8;
  if (opts.pinnacles) {
    const cone = new THREE.ConeGeometry(0.55, 3.2, 4, 1);
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        const p = F.p(x + sx * (w / 2 - 0.3), 0, z + sz * (w / 2 - 0.3));
        k.g.ashlar.setCol(c.trim).box(p[0], y1 + 0.8, p[2], 1.1, 1.6, 1.1, F.yaw);
        k.g.ashlar.add(cone, new THREE.Matrix4().compose(new THREE.Vector3(p[0], y1 + 2.4 + 1.6, p[2]), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), F.yaw + Math.PI / 4), new THREE.Vector3(1, 1, 1)));
      }
    cone.dispose();
    topY = y1 + 5.6;
  }
  if (opts.spire) {
    const p = F.p(x, 0, z);
    const cone = new THREE.ConeGeometry(w * 0.48, opts.spire, 4, 1, true);
    k.g.slate.setCol("#ffffff").add(cone, new THREE.Matrix4().compose(new THREE.Vector3(p[0], y1 + 0.8 + opts.spire / 2, p[2]), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), F.yaw + Math.PI / 4), new THREE.Vector3(1, 1, 1)));
    cone.dispose();
    topY = y1 + 0.8 + opts.spire;
  }
  colliders(k, ring, y0, y1 + 0.8);
  return topY;
}

// Corner of the OBB (local) nearest the door, or a hashed one.
function corner(c: Ctx): [number, number] {
  const { ob, door } = c;
  if (door) {
    const F = new Frame(ob.cx, 0, ob.cz, ob.yaw);
    let best: [number, number] = [1, 1], bd = Infinity;
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        const p = F.p((sx * ob.L) / 2, 0, (sz * ob.W) / 2);
        const d = Math.hypot(p[0] - door.mx, p[2] - door.mz);
        if (d < bd) (bd = d), (best = [sx, sz]);
      }
    return best;
  }
  return [c.r() < 0.5 ? -1 : 1, c.r() < 0.5 ? -1 : 1];
}

/** Adds the building's feature pieces; returns the new highest point (for colliders / culling). */
export function buildFeatures(c: Ctx): number {
  const { k, b, ob, top, lo, trim } = c;
  const feats = new Set(b.features ?? []);
  const F = new Frame(ob.cx, 0, ob.cz, ob.yaw);
  let hiY = c.roofTop;
  const detail = k.quality !== "low";

  if (feats.has("base")) {
    // pale granite base course (Fayette / Noyes / Tubbs Jones)
    const out = offset(c.outer, 0.1);
    walls(k.g.ashlar.setCol("#a9a7a2"), out, lo - 0.4, lo + 1.3, lo, null);
    band(k.g.ashlar, c.outer, out, lo + 1.3, true);
  }
  if (feats.has("cornice") && !c.pitched) {
    // deep stone cornice under the parapet
    const out = offset(c.outer, 0.6);
    const g = k.g.ashlar.setCol(trim);
    walls(g, out, top - 0.9, top - 0.35, 0, null);
    band(g, c.outer, out, top - 0.35, true);
    band(g, c.outer, out, top - 0.9, false);
  }
  if (feats.has("crenel") && !c.pitched) crenels(k.g.ashlar.setCol(trim), offset(c.outer, 0.18), top + 0.9, 0.65);
  if (feats.has("fins") && detail) {
    // slim vertical piers at the corners and every ~6 m (mid-century towers, limestone slabs)
    const g = k.g.ashlar.setCol(trim);
    for (let i = 0; i < c.outer.length; i++) {
      const a = c.outer[i], bb = c.outer[(i + 1) % c.outer.length];
      const L = Math.hypot(bb[0] - a[0], bb[1] - a[1]);
      if (L < 4) continue;
      const dx = (bb[0] - a[0]) / L, dz = (bb[1] - a[1]) / L, nx = dz, nz = -dx;
      const yaw = Math.atan2(-dz, dx);
      const n = Math.max(1, Math.round(L / 6));
      for (let j = 0; j <= n; j++) {
        const t = (L * j) / n;
        g.box(a[0] + dx * t + nx * 0.2, lo - 0.4, a[1] + dz * t + nz * 0.2, 0.5, top - lo + 1.3, 0.4, yaw);
      }
    }
  }

  if (c.pitched) {
    const rh = c.roofTop - top;
    const W = ob.W / 2, L = ob.L / 2;
    if (feats.has("gables") && ob.L > 14) {
      // a cross gable at the middle of each long side
      const gw = Math.min(7, ob.L * 0.28), gh = Math.min(rh * 0.9, gw * 0.55);
      for (const sz of [1, -1]) {
        const z0 = sz * W, z1 = sz * (W + 0.15);
        const A = F.p(-gw / 2, top, z1), B = F.p(gw / 2, top, z1), Cp = F.p(0, top + gh, z1);
        const g = k.g[c.fk].setCol(c.wallCol);
        g.triOut(A, B, Cp, sz * Math.sin(ob.yaw), 0, sz * Math.cos(ob.yaw), [0, 0, gw, 0, gw / 2, gh]);
        // cheeks (the 0.5 m projection) and the two roof slopes back into the main roof
        const sg = k.g.slate.setCol("#ffffff");
        const back = sz * Math.max(0, W - (gh / rh) * W);
        for (const sx of [-1, 1]) {
          sg.quadOut(F.p((sx * (gw / 2 + 0.3)), top - 0.15, z1 + sz * 0.3), F.p(0, top + gh + 0.1, z1 + sz * 0.3), F.p(0, top + gh + 0.1, back), F.p(sx * (gw / 2 + 0.3), top - 0.15, z0), sx * Math.cos(ob.yaw) * 0.5, 1, -sx * Math.sin(ob.yaw) * 0.5);
        }
        // cast stone coping on the gable
        const kp = F.p(0, top + gh, z1 + sz * 0.05);
        k.g.ashlar.setCol(trim).box(kp[0], kp[1], kp[2], 0.5, 0.5, 0.6, ob.yaw);
      }
    }
    if (feats.has("dormers") && detail) {
      const n = Math.max(1, Math.floor((ob.L - 4) / 6));
      const sg = k.g.slate.setCol("#ffffff");
      for (const sz of [1, -1])
        for (let i = 0; i < n; i++) {
          const x = -L + 2 + ((ob.L - 4) * (i + 0.5)) / n;
          const zf = sz * W * 0.55, yb = top + rh * 0.42;
          const p = F.p(x, 0, zf);
          k.g.plain.setCol("#ece8df").box(p[0], yb - 0.6, p[2], 1.6, 2.0, 1.4, ob.yaw);
          const wp = F.p(x, 0, zf + sz * 0.71);
          k.g.dark.setCol("#26303a").box(wp[0], yb - 0.1, wp[2], 1.0, 1.2, 0.05, ob.yaw);
          // little hipped cap
          const pk = F.p(x, 0, zf);
          sg.add(capCone, new THREE.Matrix4().compose(new THREE.Vector3(pk[0], yb + 1.4 + 0.4, pk[2]), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ob.yaw + Math.PI / 4), new THREE.Vector3(1.25, 0.8, 1.05)));
        }
    }
    if (feats.has("chimneys")) {
      for (const sx of [-1, 1]) {
        const p = F.p(sx * (L - 1.4), 0, sx * W * 0.2);
        k.g.plain.setCol("#7e4436").box(p[0], top, p[2], 0.9, rh + 1.6, 1.6, ob.yaw);
        k.g.ashlar.setCol(trim).box(p[0], top + rh + 1.6, p[2], 1.1, 0.25, 1.8, ob.yaw);
      }
      hiY = Math.max(hiY, c.roofTop + 1.85);
    }
    if (feats.has("cupola")) {
      const y = c.roofTop - 0.4;
      k.g.plain.setCol("#f4f1ea").box(ob.cx, y, ob.cz, 2.4, 1.4, 2.4, ob.yaw);
      const drum = new THREE.CylinderGeometry(0.95, 0.95, 1.7, 8, 1, true);
      k.g.plain.setCol("#f4f1ea").add(drum, new THREE.Matrix4().makeTranslation(ob.cx, y + 1.4 + 0.85, ob.cz));
      const glazing = new THREE.CylinderGeometry(0.97, 0.97, 1.1, 8, 1, true);
      k.g.dark.setCol("#22282e").add(glazing, new THREE.Matrix4().makeTranslation(ob.cx, y + 2.25, ob.cz));
      glazing.dispose();
      const cone = new THREE.ConeGeometry(1.25, 2.0, 8, 1);
      k.g.seam.setCol("#7fb5a0").add(cone, new THREE.Matrix4().makeTranslation(ob.cx, y + 3.1 + 1.0, ob.cz), "geo", 4);
      drum.dispose();
      cone.dispose();
      hiY = Math.max(hiY, y + 5.1);
    }
  }

  if (feats.has("tower")) {
    const [sx, sz] = corner(c);
    const tw = Math.max(5, Math.min(8, ob.W * 0.42));
    const x = sx * (ob.L / 2 - tw * 0.3), z = sz * (ob.W / 2 - tw * 0.3);
    const y1 = Math.max(top + Math.min(9, tw * 1.25), c.roofTop + 2.5);
    hiY = Math.max(hiY, tower(c, F, x, z, tw, y1, { crenel: true }));
  }
  if (feats.has("midtower")) {
    // a central entrance tower with corner pinnacles, standing proud of the long side nearest the door
    // (Mather Memorial's Tudor Gothic tower)
    let sz = 1;
    if (c.door) sz = (c.door.mx - ob.cx) * F.s + (c.door.mz - ob.cz) * F.c >= 0 ? 1 : -1;
    const tw = Math.max(5, Math.min(7.5, ob.L * 0.16));
    const y1 = Math.max(top + Math.min(8, tw * 1.2), c.roofTop + 3);
    hiY = Math.max(hiY, tower(c, F, 0, sz * (ob.W / 2 + tw * 0.15), tw, y1, { crenel: false, pinnacles: true }));
  }
  if (feats.has("quoins") && detail) {
    // alternating long/short stone blocks up each real corner of the footprint
    const g = k.g.ashlar.setCol(trim);
    const n = c.outer.length;
    let made = 0;
    for (let i = 0; i < n && made < 16; i++) {
      const p = c.outer[(i + n - 1) % n], a = c.outer[i], q = c.outer[(i + 1) % n];
      const ux = a[0] - p[0], uz = a[1] - p[1], vx = q[0] - a[0], vz = q[1] - a[1];
      const lu = Math.hypot(ux, uz), lv = Math.hypot(vx, vz);
      if (lu < 3 || lv < 3) continue;
      const cos = (ux * vx + uz * vz) / (lu * lv);
      if (cos > 0.5) continue; // not a real corner
      made++;
      const yawU = Math.atan2(-uz, ux), yawV = Math.atan2(-vz, vx);
      for (let y = lo + 0.7, j = 0; y < top - 0.8; y += 0.62, j++) {
        const long = j % 2 === 0;
        // one block along each face, alternating which face gets the long one
        const lA = long ? 0.95 : 0.55, lB = long ? 0.55 : 0.95;
        g.box(a[0] - (ux / lu) * (lA / 2 - 0.05) + (uz / lu) * 0.1, y, a[1] - (uz / lu) * (lA / 2 - 0.05) - (ux / lu) * 0.1, lA, 0.5, 0.2, yawU);
        g.box(a[0] + (vx / lv) * (lB / 2 - 0.05) + (vz / lv) * 0.1, y, a[1] + (vz / lv) * (lB / 2 - 0.05) - (vx / lv) * 0.1, lB, 0.5, 0.2, yawV);
      }
    }
  }
  if (feats.has("bigtower")) {
    // Church of the Covenant: a 9 m square Gothic bell tower about 36 m to the top of its pinnacles
    let x = 0, z = 0;
    if (b.towerAt) {
      const dx = b.towerAt[0] - ob.cx, dz = b.towerAt[1] - ob.cz;
      const cc = Math.cos(ob.yaw), s = Math.sin(ob.yaw);
      x = dx * cc - dz * s;
      z = dx * s + dz * cc;
    } else {
      const [sx, sz] = corner(c);
      x = sx * (ob.L / 2 - 4);
      z = sz * (ob.W / 2 - 4);
    }
    hiY = Math.max(hiY, tower(c, F, x, z, 9, lo + 33, { crenel: true, belfry: true, pinnacles: true }));
  }
  if (feats.has("turret")) {
    // a round corner turret with a conical cap (Glidden House, Clark Hall)
    const [sx, sz] = corner(c);
    const p = F.p(-sx * (ob.L / 2 - 0.6), 0, sz * (ob.W / 2 - 0.6));
    const rad = 2.1, y1 = top + 1.2;
    const cyl = new THREE.CylinderGeometry(rad, rad, y1 - lo + 0.4, 12, 1, true);
    k.g[c.fk].setCol(c.wallCol).add(cyl, new THREE.Matrix4().makeTranslation(p[0], (y1 + lo - 0.4) / 2, p[2]));
    const cone = new THREE.ConeGeometry(rad * 1.15, 4.2, 12, 1, true);
    k.g.slate.setCol("#ffffff").add(cone, new THREE.Matrix4().makeTranslation(p[0], y1 + 2.1, p[2]), "geo", 3);
    cyl.dispose();
    cone.dispose();
    const ring: XZ[] = [[p[0] - rad, p[2] - rad], [p[0] + rad, p[2] - rad], [p[0] + rad, p[2] + rad], [p[0] - rad, p[2] + rad]];
    colliders(k, ring, lo - 0.4, y1);
    hiY = Math.max(hiY, y1 + 4.2);
  }
  if (feats.has("porch") && c.door) {
    // a deep entrance porch on slim dark columns (the 2024 SRV halls' front porches)
    const d = c.door, pw = 9, pd = 3.2, py = d.y + 3.9;
    const cx = d.mx + d.nx * (pd / 2), cz = d.mz + d.nz * (pd / 2);
    k.g.plain.setCol("#3c4248").box(cx, py, cz, pw, 0.35, pd, d.yaw);
    for (const s of [-1, 1]) {
      const px = d.mx + d.dx * s * (pw / 2 - 0.3) + d.nx * (pd - 0.3), pz = d.mz + d.dz * s * (pw / 2 - 0.3) + d.nz * (pd - 0.3);
      k.g.plain.setCol("#3c4248").box(px, d.y - 0.2, pz, 0.3, py - d.y + 0.2, 0.3, d.yaw);
    }
  }
  if (feats.has("storefront")) storefronts(c);
  return hiY;
}

// ------------------------------------------------------------------------------------------------
// Storefronts (Uptown on Euclid): a full-width glass shopfront ground floor with dark mullions, a slim canopy and
// tenant signs, on every wall that faces a named street within ~30 m. Tenants are handed out in building order so
// no name repeats.
// ------------------------------------------------------------------------------------------------
const TENANTS = ["Barnes & Noble", "Constantino's Market", "Chipotle", "The Corner Alley", "Starbucks", "Qdoba", "Jimmy John's", "Piada"];
const tenantNext = new WeakMap<Kit, number>();

function storefronts(c: Ctx) {
  const { k, lo, outer } = c;
  const shopH = 4.6, detail = k.quality !== "low";
  for (let i = 0; i < outer.length; i++) {
    const a = outer[i], bb = outer[(i + 1) % outer.length];
    const L = Math.hypot(bb[0] - a[0], bb[1] - a[1]);
    if (L < 8) continue;
    const dx = (bb[0] - a[0]) / L, dz = (bb[1] - a[1]) / L, nx = dz, nz = -dx;
    const mx = (a[0] + bb[0]) / 2, mz = (a[1] + bb[1]) / 2;
    const st = nearestOnPath(k.world, /Euclid|Ford|Mayfield|Uptown|Feltz/i, mx, mz);
    if (!st) continue;
    const ex = st[0] - mx, ez = st[1] - mz, ed = Math.hypot(ex, ez);
    if (ed > 32 || (ex * nx + ez * nz) / (ed || 1) < 0.35) continue;
    const yaw = Math.atan2(-dz, dx);
    const P = (t: number, o: number): [number, number] => [a[0] + dx * t + nx * o, a[1] + dz * t + nz * o];
    // glass (night-lit) and the head band above it
    const [gx, gz] = P(L / 2, 0.08);
    k.g.dark.setCol("#2c3741").box(gx, lo - 0.3, gz, L - 0.6, shopH + 0.3, 0.16, yaw);
    k.g.plain.setCol("#33373c").box(gx, lo + shopH, gz, L - 0.2, 0.7, 0.3, yaw);
    // canopy
    const [cx, cz] = P(L / 2, 1.0);
    k.g.plain.setCol("#3d4146").box(cx, lo + 3.7, cz, L - 1.2, 0.22, 1.8, yaw);
    if (detail) {
      const n = Math.max(2, Math.round(L / 3.2));
      for (let m = 0; m <= n; m++) {
        const [px, pz] = P(0.3 + ((L - 0.6) * m) / n, 0.2);
        k.g.plain.setCol("#2a2d31").box(px, lo - 0.3, pz, 0.2, shopH + 0.3, 0.16, yaw);
      }
    }
    // one tenant sign per ~22 m bay, on the head band
    const bays = Math.max(1, Math.floor(L / 22));
    for (let s = 0; s < bays; s++) {
      const ti = tenantNext.get(k) ?? 0;
      if (ti >= TENANTS.length) break;
      tenantNext.set(k, ti + 1);
      const name = TENANTS[ti];
      const w = Math.min(L / bays - 2, Math.max(3.5, name.length * 0.42)), h = 0.62;
      const [sx, sz] = P((L * (s + 0.5)) / bays, 0.27);
      const rx = -dx, rz = -dz;
      const y = lo + shopH + 0.35;
      k.signs.push({
        lines: [{ text: name, size: 0.62, y: 0.55, weight: "700", family: "Helvetica, Arial, sans-serif" }],
        color: "#ffffff",
        bg: "#23272b",
        corners: [[sx - rx * w / 2, y - h / 2, sz - rz * w / 2], [sx + rx * w / 2, y - h / 2, sz + rz * w / 2], [sx + rx * w / 2, y + h / 2, sz + rz * w / 2], [sx - rx * w / 2, y + h / 2, sz - rz * w / 2]],
        aspect: w / h,
      });
    }
  }
}


const capCone = new THREE.ConeGeometry(1, 1, 4, 1);

/** A name sign over the main door of a named campus building (packed into the shared sign atlas). */
export function nameSign(k: Kit, b: Building, d: DoorSpot, top: number, fk: FacadeKind) {
  if (!b.name || b.name.length > 48) return;
  const porch = b.features?.includes("porch");
  const name = b.name.replace(/\s*\(.*\)$/, "");
  const h = 0.6, w = Math.min(10, Math.max(2.6, name.length * 0.3));
  const y = Math.min(d.y + (porch ? 4.75 : 4.15), top - 0.6);
  if (y < d.y + 3.75) return;
  const o = 0.24; // just proud of the wall, in front of the door surround
  const cx = d.mx + d.nx * o, cz = d.mz + d.nz * o;
  const rx = -d.dx, rz = -d.dz; // viewer's right when facing the wall
  const bl: [number, number, number] = [cx - rx * w / 2, y - h / 2, cz - rz * w / 2];
  const br: [number, number, number] = [cx + rx * w / 2, y - h / 2, cz + rz * w / 2];
  const tr: [number, number, number] = [br[0], y + h / 2, br[2]];
  const tl: [number, number, number] = [bl[0], y + h / 2, bl[2]];
  const stone = fk === "gothic" || fk === "stone" || fk === "limestone" || fk === "georgian";
  k.signs.push({
    lines: [{ text: stone ? name.toUpperCase() : name, size: 0.56, y: 0.53, weight: stone ? "600" : "700", family: stone ? "Georgia, serif" : "Helvetica, Arial, sans-serif" }],
    color: stone ? "#3a3428" : "#ffffff",
    bg: stone ? "#ddd4c0" : "#2f3439",
    corners: [bl, br, tr, tl],
    aspect: w / h,
  });
}
