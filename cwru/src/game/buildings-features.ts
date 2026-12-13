// Distinctive pieces for real CWRU buildings (Building.features from scripts/campus-buildings.mjs): Gothic towers
// and crenellation, the Church of the Covenant bell tower, cupolas, turrets, chimneys, dormers, cross gables,
// porches, deep cornices and granite bases, plus a name sign over the main door. Everything goes into the shared
// per-material geometry (no new draw calls).
import * as THREE from "three";
import type { Building, XZ } from "./contracts";
import { Frame, type Geo } from "./buildings-geo";
import { band, cap, rev, walls, type Kit } from "./buildings-kit";
import { offset, pointIn, polyColliders, positive, type OBB } from "./buildings-shape";
import { thinkboxSkin } from "./thinkbox-skin";
import { thinkboxStair } from "./thinkbox-stair";
import { glassSpecFor } from "./data/glass-specs";
import { withPart } from "./glass-spec-pack";
import { facadeTex, type FacadeKind } from "./buildings-tex";
import { nearestOnPath, signAt } from "./landmarks-kit";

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
  pitched: boolean; // a real gable/hip roof (not a mansard / flat)
  ridge: OBB; // the rectangle under the main ridge (the OBB, or the largest wing)
  vBase: number; // facade texture floor line (m) and v scale, so modelled windows land on the painted ones
  vs: number;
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
    const ob = c.ridge, F = new Frame(ob.cx, 0, ob.cz, ob.yaw);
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
          if (feats.has("bays")) {
            // Village at 115: wide shed dormers in weathered copper, low on the slope
            const p = F.p(x, 0, sz * W * 0.6), w = F.p(x, 0, sz * (W * 0.6 + 1.2));
            k.g.seam.setCol("#9db8a8").box(p[0], top + rh * 0.12, p[2], 2.6, rh * 0.46, 2.4, ob.yaw);
            k.g.dark.setCol("#26303a").box(w[0], top + rh * 0.12 + 0.5, w[2], 2.0, rh * 0.46 - 0.8, 0.06, ob.yaw);
            continue;
          }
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
    // not into the building next door (Mather Memorial's stood against Harkness Chapel): then the other side
    const hits = square(F, 0, sz * (ob.W / 2 + tw * 0.15), tw + 8, tw + 8).some((p) => k.world.data.buildings.some((o) => o.id !== b.id && pointIn(o.poly, undefined, p[0], p[1])));
    if (hits) sz = -sz;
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
    if (c.fk === "modbrick") timberCanopy(c, d);
    else {
    const cx = d.mx + d.nx * (pd / 2), cz = d.mz + d.nz * (pd / 2);
    k.g.plain.setCol("#3c4248").box(cx, py, cz, pw, 0.35, pd, d.yaw);
    for (const s of [-1, 1]) {
      const px = d.mx + d.dx * s * (pw / 2 - 0.3) + d.nx * (pd - 0.3), pz = d.mz + d.dz * s * (pw / 2 - 0.3) + d.nz * (pd - 0.3);
      k.g.plain.setCol("#3c4248").box(px, d.y - 0.2, pz, 0.3, py - d.y + 0.2, 0.3, d.yaw);
    }
    }
  }
  hiY = Math.max(hiY, northFeatures(c, feats as Set<string>, F));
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
  if (b.features?.includes("letters")) return brickLetters(k, b, d, top);
  if (b.features?.includes("granite") || b.features?.includes("pavilion")) return; // their own lettering (northFeatures)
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
  const stone = fk === "gothic" || fk === "stone" || fk === "greystone" || fk === "limestone" || fk === "georgian";
  k.signs.push({
    lines: [{ text: stone ? name.toUpperCase() : name, size: 0.56, y: 0.53, weight: stone ? "600" : "700", family: stone ? "Georgia, serif" : "Helvetica, Arial, sans-serif" }],
    color: stone ? "#3a3428" : "#ffffff",
    bg: stone ? "#ddd4c0" : "#2f3439",
    corners: [bl, br, tr, tl],
    aspect: w / h,
  });
}

// ------------------------------------------------------------------------------------------------
// North of Euclid (facades-north audit, docs/map-audit2-facades-north.md): Glennan's roof masts, Veale's
// copper-capped entrance pavilion, Strosacker's granite base with its name, the glazed stair towers of Fayette
// and Noyes, the Village at 115's cream window-bay stacks, A. W. Smith's observatory dome. Shared materials only.
// ------------------------------------------------------------------------------------------------
const doorFrame = (d: DoorSpot) => new Frame(d.mx, 0, d.mz, d.yaw); // local +x along the wall, local -z outward

function northFeatures(c: Ctx, feats: Set<string>, F: Frame): number {
  const { k, b, ob, top, lo, trim } = c;
  const detail = k.quality !== "low";
  let hiY = c.roofTop;
  if (feats.has("masts") && !c.pitched) {
    // Glennan: a mechanical penthouse and tall lattice antenna masts on the roof (Flickr 9348228786)
    const y = top + 1.0;
    // the plant box and the masts where the 2019 LiDAR has them; the taller block along the White Building side is
    // a measured part (campus-lidar.json), which a penthouse in the middle used to hide
    const pg = k.g.plain.setCol("#cfc8b8");
    pg.box(68, y - 1, 286, 9, 3.6, 5, ob.yaw);
    const st = k.g.steel.setCol("#a7adb2");
    const masts: [number, number, number][] = [[76, 275, 19.5], [71.5, 279, 19.5]];
    for (const [wx, wz, h] of masts) {
      const x = (wx - ob.cx) * F.c - (wz - ob.cz) * F.s, z = (wx - ob.cx) * F.s + (wz - ob.cz) * F.c;
      F.box(st, x, y - 1, z, 0.35, h + 1, 0.35); // standing on the roof, not a metre above it
      for (let q = 2; q < h; q += 2.5) F.box(st, x, y + q, z, 1.6, 0.08, 0.08); // cross arms
      F.box(k.g.plain.setCol("#c2302a"), x, y + h, z, 0.25, 0.3, 0.25); // aviation light cap
      hiY = Math.max(hiY, y + h + 0.3);
    }
  }
  if (feats.has("obsdome") && !c.pitched) {
    // A. W. Smith: a small observatory dome on the roof (Commons 28593863747)
    const p = F.p(ob.L * 0.22, 0, 0), y = c.roofTop + 0.6;
    const drum = new THREE.CylinderGeometry(2.1, 2.1, 1.6, 16, 1, true);
    k.g.plain.setCol("#d9d4c8").add(drum, new THREE.Matrix4().makeTranslation(p[0], y + 0.8, p[2]));
    const dome = new THREE.SphereGeometry(2.2, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2);
    k.g.steel.setCol("#c4c8cb").add(dome, new THREE.Matrix4().makeTranslation(p[0], y + 1.6, p[2]));
    k.g.dark.setCol("#1d2226").box(p[0], y + 1.7, p[2], 0.7, 2.0, 4.42, ob.yaw); // shutter slot
    drum.dispose();
    dome.dispose();
    hiY = Math.max(hiY, y + 3.9);
  }
  if (feats.has("granite")) {
    // Strosacker: a dark granite base course under the blank brick, "STROSACKER AUDITORIUM" in metal letters
    const out = offset(c.outer, 0.12);
    walls(k.g.ashlar.setCol("#7a7874"), out, lo - 0.4, lo + 1.9, lo, null);
    band(k.g.ashlar, c.outer, out, lo + 1.9, true);
    if (c.door) {
      const d = c.door, DF = doorFrame(d);
      const name = (b.name ?? "").replace(/\s*\(.*\)$/, "").toUpperCase();
      const w = Math.min(11, name.length * 0.42);
      signAt(k, DF, 0, Math.max(lo + 1.05, d.y + 3.5), -0.25, w, 0.55, [{ text: name, size: 0.7, y: 0.54, weight: "600", family: "Helvetica, Arial, sans-serif" }], "#e2e2de", d.y + 3.5 > lo + 1.9 ? "#7c3c2c" : "#7a7874");
    }
  }
  const pav = feats.has("pavilion") ? longestWall(c) : undefined;
  if (pav) {
    // Veale: a square brick entrance pavilion with a clerestory, cast-stone bands, a green copper hip cap, and
    // "VEALE CENTER" in a stone band over the glass entry (Commons VealeCenter.jpg). It stands on the middle of the
    // longest wall: the door entrance() picks can face a neighbour across a narrow gap.
    const d = pav, DF = doorFrame(d);
    const tw = 10, z0 = -0.7, zc = z0 + tw / 2, y1 = Math.max(top + 4.5, d.y + 12);
    const ring = square(DF, 0, zc, tw, tw);
    walls(k.g[c.fk].setCol(c.wallCol), ring, lo - 0.4, y1, lo, facadeTex(c.fk), 0);
    cap(k.g.roofFlat.setCol("#d8d4cc"), ring, undefined, y1);
    const sg = k.g.ashlar.setCol(trim);
    for (const yb of [d.y + 5.2, y1 - 3.2, y1 - 0.5]) {
      const o = offset(ring, 0.1);
      walls(sg, o, yb, yb + 0.5, 0, null);
      band(sg, ring, o, yb + 0.5, true);
      band(sg, ring, o, yb, false);
    }
    // clerestory: a dark glass band all round between the top two stone bands
    walls(k.g.dark.setCol("#2c3844"), offset(ring, 0.06), y1 - 2.7, y1 - 0.5, 0, null);
    // copper hip roof
    const pc = DF.p(0, 0, zc);
    const cone = new THREE.ConeGeometry(tw * 0.74, 3.6, 4, 1);
    k.g.seam.setCol("#86b9a3").add(cone, new THREE.Matrix4().compose(new THREE.Vector3(pc[0], y1 + 0.5 + 1.8, pc[2]), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), d.yaw + Math.PI / 4), new THREE.Vector3(1, 1, 1)), "geo", 4);
    cone.dispose();
    // glass entry wall with mullions, stone name band above it
    DF.box(k.g.dark.setCol("#33414c"), 0, d.y - 0.1, z0 - 0.06, tw * 0.7, 4.9, 0.1);
    const mg = k.g.plain.setCol("#8a9196");
    for (let i = -3; i <= 3; i++) DF.box(mg, (i * tw * 0.7) / 6, d.y - 0.1, z0 - 0.13, 0.12, 4.9, 0.08);
    DF.box(mg, 0, d.y + 2.6, z0 - 0.13, tw * 0.7, 0.12, 0.08);
    signAt(k, DF, 0, d.y + 5.45, z0 - 0.2, 6.4, 0.75, [{ text: "VEALE CENTER", size: 0.62, y: 0.55, weight: "600", family: "Helvetica, Arial, sans-serif" }], "#3b3631", "#dcd2bd");
    hiY = Math.max(hiY, y1 + 4.1);
  }
  if (feats.has("stairtower")) hiY = Math.max(hiY, thinkbox(c, F));
  if (feats.has("glasspav")) hiY = Math.max(hiY, glassPavilion(c));
  if (feats.has("whitewin") && detail) {
    whiteWindows(c, c.outer, lo, top);
    for (const p of b.parts ?? []) whiteWindows(c, positive(p.poly), top + 0.9, lo + p.height);
  }
  if (feats.has("blockbase")) blockBase(c);
  if (feats.has("glassstair")) {
    // Fayette / Noyes: full-height glazed stair towers at the ends of the brick bars (case.edu housing rendering)
    for (const sx of [-1, 1]) {
      const x = sx * (ob.L / 2 - 1.6), z = 0;
      const ring = square(F, x, z, 4.6, Math.min(6, ob.W * 0.45));
      walls(k.g.glass.setCol("#ffffff"), offset(ring, 0.35), lo - 0.4, top + 0.6, lo, facadeTex("glass"), 0);
      cap(k.g.roofFlat.setCol("#cfcbc2"), offset(ring, 0.35), undefined, top + 0.6);
      walls(k.g.plain.setCol("#3c4248"), offset(ring, 0.45), top + 0.3, top + 0.9, 0, null);
    }
    hiY = Math.max(hiY, top + 0.9);
  }
  if (feats.has("bays") && detail) {
    // Village at 115: tall cream window-bay stacks rising up the red brick, every ~9 m along each long wall
    const floors = Math.max(2, Math.round((top - lo) / 3.05));
    const fh = (top - lo) / floors;
    const cg = k.g.plain.setCol("#e4dac4"), dg = k.g.dark.setCol("#2a333b");
    for (let i = 0; i < c.outer.length; i++) {
      const a = c.outer[i], q = c.outer[(i + 1) % c.outer.length];
      const L = Math.hypot(q[0] - a[0], q[1] - a[1]);
      if (L < 12) continue;
      const dx = (q[0] - a[0]) / L, dz = (q[1] - a[1]) / L, nx = dz, nz = -dx; // outward for a CCW-positive ring
      const yaw = Math.atan2(-dz, dx);
      const n = Math.max(1, Math.round((L - 4) / 10));
      for (let j = 0; j < n; j++) {
        const t = 2 + ((L - 4) * (j + 0.5)) / n;
        const x = a[0] + dx * t, z = a[1] + dz * t;
        cg.box(x + nx * 0.2, lo + 0.6, z + nz * 0.2, 2.6, top - lo - 0.4, 0.4, yaw);
        for (let f = 0; f < floors; f++) dg.box(x + nx * 0.42, lo + f * fh + 0.9, z + nz * 0.42, 1.8, fh - 1.3, 0.04, yaw);
      }
    }
  }
  return hiY;
}

// The 2024 halls' entrance: a wedge roof rising outward, warm timber underneath, a dark edge, two slim columns
// (cleveland.com photos of Fayette and Noyes; case.edu Noyes House rendering).
function timberCanopy(c: Ctx, d: DoorSpot) {
  const g = c.k.g.plain, w = 5.2, pd = 4.8, y0 = d.y + 3.7, y1 = d.y + 4.35;
  const P = (s: number, o: number, y: number): [number, number, number] => [d.mx + d.dx * s + d.nx * o, y, d.mz + d.dz * s + d.nz * o];
  const A = (y: number, o: number, s: number) => P(s * (o > 1 ? w : w * 0.72), o, y);
  const t = 0.4;
  g.setCol("#b5793f").quadOut(A(y0, 0, -1), A(y0, 0, 1), A(y1, pd, 1), A(y1, pd, -1), 0, -1, 0);
  g.setCol("#8f5c2e"); // board joints
  for (let i = 1; i < 10; i++) {
    const s = -1 + i / 5, e = 0.012;
    g.quadOut(A(y0 - 0.01, 0, s - e), A(y0 - 0.01, 0, s + e), A(y1 - 0.01, pd, s + e), A(y1 - 0.01, pd, s - e), 0, -1, 0);
  }
  g.setCol("#33383d");
  g.quadOut(A(y0 + t, 0, -1), A(y0 + t, 0, 1), A(y1 + t, pd, 1), A(y1 + t, pd, -1), 0, 1, 0);
  g.quadOut(A(y1, pd, -1), A(y1, pd, 1), A(y1 + t, pd, 1), A(y1 + t, pd, -1), d.nx, 0, d.nz);
  for (const s of [-1, 1]) {
    g.quadOut(A(y0, 0, s), A(y1, pd, s), A(y1 + t, pd, s), A(y0 + t, 0, s), d.dx * s, 0, d.dz * s);
    const [px, , pz] = P(s * (w - 0.5), pd - 0.5, 0), gy = c.k.world.heightAt(px, pz);
    g.box(px, gy - 0.2, pz, 0.22, y1 - 0.06 - gy + 0.2, 0.22, d.yaw);
  }
}

// Sears think[box] (photos, 2019 LiDAR): one blue-green glass stair tower on the Veale side, a grey corrugated metal
// block beside it carrying a box above the roof, a white truss bridge to Veale, and wall piers that rise past the
// parapet to little finials. World positions are the surveyed footprint's.
function thinkbox(c: Ctx, F: Frame): number {
  const { k, lo, top } = c;
  const shell = (pts: XZ[], mat: "seam", col: string, off: number, y1: number) => {
    const ring = offset(positive(pts), off);
    walls(k.g[mat].setCol(col), ring, lo - 0.4, y1, lo, null, 0);
    cap(k.g.roofFlat.setCol("#cfcbc2"), ring, undefined, y1);
  };
  const gs = glassSpecFor(c.b), sp = gs.parts?.find((p) => /stair/i.test(p.where)); // its glass: the spec's stair part
  thinkboxStair(k, lo, top, top + 1.1, c.b.levels || 7, sp ? withPart(gs, sp.spec) : gs); // the glass stair tower, with its stair
  shell([[213.8, 361.7], [204.2, 357.1], [200.9, 364], [210.5, 368.6]], "seam", "#9aa0a4", 0.2, top + 1.3);
  shell([[215.4, 363], [211, 360.8], [207.4, 367.9], [211.8, 370.2]], "seam", "#b9bec1", 0.2, lo + 29.4);
  // bridge: glass box between white trusses, second floor to second floor
  const ax = 186.5, az = 344, bx = 200.8, bz = 358.6, L = Math.hypot(bx - ax, bz - az);
  const B = new Frame((ax + bx) / 2, lo + 4.3, (az + bz) / 2, Math.atan2(az - bz, bx - ax));
  const white = k.g.plain.setCol("#eef0f0");
  B.box(white, 0, 0, 0, L, 0.45, 4);
  B.box(white, 0, 3.4, 0, L, 0.4, 4.2);
  B.box(k.g.dark.setCol("#4d6873"), 0, 0.45, 0, L, 2.95, 3.5);
  k.g.plain.quadOut(B.p(-L / 2, 0, -2), B.p(L / 2, 0, -2), B.p(L / 2, 0, 2), B.p(-L / 2, 0, 2), 0, -1, 0);
  const n = 5;
  for (const s of [-1, 1])
    for (let i = 0; i <= n; i++) {
      const x = -L / 2 + (L * i) / n;
      B.box(white, x, 0.4, s * 1.9, 0.2, 3.1, 0.2);
      if (i === n) break;
      // diagonals, alternating
      const x1 = x + L / n, [p, q] = i % 2 ? [x1, x] : [x, x1], w = 0.12, z = s * 1.97;
      white.quadOut(B.p(p - w, 0.4, z), B.p(p + w, 0.4, z), B.p(q + w, 3.4, z), B.p(q - w, 3.4, z), s * B.s, 0, s * B.c);
    }
  // piers with finials on the long and end walls
  const pg = k.g.ashlar.setCol("#ddd3bd");
  for (let i = 0; i < c.outer.length; i++) {
    const a = c.outer[i], q = c.outer[(i + 1) % c.outer.length], l = Math.hypot(q[0] - a[0], q[1] - a[1]);
    if (l < 18) continue;
    const dx = (q[0] - a[0]) / l, dz = (q[1] - a[1]) / l, m = Math.round(l / 6.2), yaw = Math.atan2(-dz, dx);
    for (let j = 0; j <= m; j++) {
      const t = Math.min(l - 0.6, Math.max(0.6, (l * j) / m));
      const x = a[0] + dx * t + dz * 0.2, z = a[1] + dz * t - dx * 0.2;
      // the footprint's low NE wing has no tall wall behind it
      pg.box(x, lo - 0.4, z, 0.9, top - lo + 1.9, 0.5, yaw);
      pg.box(x, top + 1.5, z, 0.5, 0.9, 0.5, yaw);
    }
  }
  thinkboxSkin(k, c.outer, lo, top);
  return lo + 29.4;
}

// Noyes' commons: glass on two floors under a dark folded roof with a timber soffit (case.edu rendering).
function glassPavilion(c: Ctx): number {
  const { k, ob, top } = c;
  const F = new Frame(ob.cx, 0, ob.cz, ob.yaw), L = ob.L / 2 + 1.6, W = ob.W / 2 + 1.6, n = 4;
  const Y = (i: number) => top + (i % 2 ? 2.3 : 0.5);
  for (let i = 0; i < n; i++) {
    const x0 = -L + (2 * L * i) / n, x1 = -L + (2 * L * (i + 1)) / n, t = 0.35;
    const q = (dy: number) => [F.p(x0, Y(i) + dy, -W), F.p(x1, Y(i + 1) + dy, -W), F.p(x1, Y(i + 1) + dy, W), F.p(x0, Y(i) + dy, W)] as const;
    const u = q(t), d = q(0);
    k.g.seam.setCol("#4a5056").quadOut(u[0], u[1], u[2], u[3], 0, 1, 0);
    k.g.plain.setCol("#b5793f").quadOut(d[0], d[1], d[2], d[3], 0, -1, 0);
    const e = k.g.plain.setCol("#33383d");
    e.quadOut(d[0], d[1], u[1], u[0], -F.s, 0, -F.c);
    e.quadOut(d[3], d[2], u[2], u[3], F.s, 0, F.c);
    if (i === 0) e.quadOut(d[0], d[3], u[3], u[0], -F.c, 0, F.s);
    if (i === n - 1) e.quadOut(d[1], d[2], u[2], u[1], F.c, 0, -F.s);
  }
  // clerestory glass from the wall head up to the folds
  F.box(k.g.dark.setCol("#4a5f6b"), 0, top - 0.1, 0, ob.L - 0.6, 1.1, ob.W - 0.6);
  return top + 2.7;
}

// Bingham: wide white multi-pane steel windows in red brick, one per bay and storey (Flickr 9348228786). They sit
// over the facade's painted windows, so they use its bay and floor spacing.
function whiteWindows(c: Ctx, ring: XZ[], y0: number, y1: number) {
  const fac = facadeTex(c.fk), fh = fac.floorH / c.vs, dg = c.k.g.dark, pg = c.k.g.plain;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], q = ring[(i + 1) % ring.length], l = Math.hypot(q[0] - a[0], q[1] - a[1]);
    if (l < fac.bayW * 0.6) continue;
    const dx = (q[0] - a[0]) / l, dz = (q[1] - a[1]) / l, nx = dz, nz = -dx, bays = Math.max(1, Math.round(l / fac.bayW));
    const w = Math.min(2.9, (l / bays) * 0.86);
    for (let j = 0; j < bays; j++) {
      const t = (l * (j + 0.5)) / bays, gy = c.k.world.heightAt(a[0] + dx * t, a[1] + dz * t);
      if (c.door && Math.hypot(a[0] + dx * t - c.door.mx, a[1] + dz * t - c.door.mz) < 3.4) continue;
      for (let f = Math.floor((y0 - c.vBase) / fh); ; f++) {
        const y = c.vBase + f * fh + 0.75, ye = y + Math.min(2.6, fh - 1.1), ys = Math.max(y, gy + 0.6, y0 + 0.2);
        if (ye > y1 + 0.2) break;
        if (ye - ys < 1) continue;
        const R = (g: Geo, s0: number, s1: number, v0: number, v1: number, o: number) => {
          const P = (s: number, v: number): [number, number, number] => [a[0] + dx * (t + s) + nx * o, v, a[1] + dz * (t + s) + nz * o];
          g.quadOut(P(s0, v0), P(s1, v0), P(s1, v1), P(s0, v1), nx, 0, nz);
        };
        dg.setCol("#34424c");
        R(dg, -w / 2, w / 2, ys, ye, 0.06);
        pg.setCol("#efece4");
        for (let m = 0; m <= 4; m++) R(pg, -w / 2 + (w * m) / 4 - 0.05, -w / 2 + (w * m) / 4 + 0.05, ys, ye, 0.09);
        for (let m = 0; m <= 3; m++) R(pg, -w / 2, w / 2, ys + ((ye - ys) * m) / 3 - 0.05, ys + ((ye - ys) * m) / 3 + 0.05, 0.1);
        pg.setCol("#d9d0c0");
        R(pg, -w / 2 - 0.15, w / 2 + 0.15, ys - 0.32, ys - 0.05, 0.11);
      }
    }
  }
}

// The Murray Hill and Carlton Road halls: a ground floor of buff split-face block between pale concrete piers, with
// dark windows set high (case.edu Howe House photo).
function blockBase(c: Ctx) {
  const { k, lo, outer } = c, h = 3.3, out = offset(outer, 0.14);
  walls(k.g.ashlar.setCol("#cdb68c"), out, lo - 0.4, lo + h, lo, null);
  walls(k.g.plain.setCol("#d8d2c4"), offset(outer, 0.2), lo + h, lo + h + 0.4, lo, null);
  band(k.g.plain, outer, offset(outer, 0.2), lo + h + 0.4, true);
  band(k.g.plain, outer, offset(outer, 0.2), lo + h, false);
  if (k.quality === "low") return;
  for (let i = 0; i < outer.length; i++) {
    const a = outer[i], q = outer[(i + 1) % outer.length], l = Math.hypot(q[0] - a[0], q[1] - a[1]);
    if (l < 5) continue;
    const dx = (q[0] - a[0]) / l, dz = (q[1] - a[1]) / l, n = Math.max(1, Math.round(l / 4.2)), yaw = Math.atan2(-dz, dx);
    for (let j = 0; j <= n; j++) {
      const at = (t: number, o: number): XZ => [a[0] + dx * t + dz * o, a[1] + dz * t - dx * o];
      const clear = (x: number, z: number, d: number) => !c.door || Math.hypot(x - c.door.mx, z - c.door.mz) > d;
      const [px, pz] = at(Math.min(l - 0.35, Math.max(0.35, (l * j) / n)), 0.18);
      if (clear(px, pz, 2)) k.g.plain.setCol("#d8d2c4").box(px, lo - 0.4, pz, 0.6, h + 0.4, 0.2, yaw);
      if (j === n) break;
      const [wx, wz] = at((l * (j + 0.5)) / n, 0.14);
      if (k.world.heightAt(wx, wz) > lo + 1.3 || !clear(wx, wz, 3.4)) continue;
      k.g.dark.setCol("#2b343b").box(wx, lo + 1.7, wz, (l / n) * 0.55, 1.2, 0.08, yaw);
    }
  }
}

/** A door-like spot at the middle of the footprint's longest wall (16 m or more). */
function longestWall(c: Ctx): DoorSpot | undefined {
  let best: DoorSpot | undefined, bl = 16;
  for (let i = 0; i < c.outer.length; i++) {
    const a = c.outer[i], q = c.outer[(i + 1) % c.outer.length];
    const L = Math.hypot(q[0] - a[0], q[1] - a[1]);
    if (L <= bl) continue;
    const dx = (q[0] - a[0]) / L, dz = (q[1] - a[1]) / L, mx = (a[0] + q[0]) / 2, mz = (a[1] + q[1]) / 2;
    bl = L;
    best = { mx, mz, nx: dz, nz: -dx, dx, dz, y: c.k.world.heightAt(mx + dz * 3, mz - dx * 3), yaw: Math.atan2(-dz, dx) };
  }
  return best;
}

/** Aluminum name letters straight on the brick, high over the door (the Murray Hill / SRV halls: "HOWE", "STALEY"). */
function brickLetters(k: Kit, b: Building, d: DoorSpot, top: number) {
  const name = (b.name ?? "").replace(/\s*\(.*\)$/, "").replace(/ House$/, "").toUpperCase();
  if (!name) return;
  const h = 1.0, w = Math.max(2.4, name.length * 0.78);
  const y = Math.min(d.y + 7.2, top - 1.4);
  if (y < d.y + 3.75) return;
  signAt(k, doorFrame(d), 0, y, -0.12, w, h, [{ text: name, size: 0.8, y: 0.54, weight: "700", family: "Helvetica, Arial, sans-serif" }], "#d9d9d4", "#8e4434");
}
