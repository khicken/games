// Bike racks and e-scooter docks at real campus spots. E at a rack takes a bike / scooter (the slot empties), E at a
// rack of the same kind docks it back (a slot fills). Slot changes go out over the net (game.ts sends drain() as
// { t: "rack" } events and applies peers' with apply()), so a bike someone rides is not also still in the rack.
// Each rack has a tall lit beacon (lime for scooters, CWRU blue for bikes) so it reads from across a quad.
// Draw cost: one merged mesh for all rack hardware, one for the beacons, one InstancedMesh per vehicle kind (empty
// slot = zero scale).

import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Collider, World } from "./contracts";
import { Kit } from "./world-kit";
import { bikeKitGeo } from "./life-bike";
import { scooterKitGeo } from "./life-vehicles";
import { pavementOf } from "./pavement";
import { WHEELBASE } from "./life-wheels";

export type RackKind = "bike" | "scooter";

export interface RackSlot {
  x: number;
  z: number;
  yaw: number; // the parked vehicle's yaw (its nose points into the rack)
  y: number; // ground under it, and nose-up pitch: both wheels touch
  pitch: number;
}
export interface Rack {
  readonly i: number;
  readonly kind: RackKind;
  readonly name: string;
  readonly x: number; // center
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  readonly slots: readonly RackSlot[];
  readonly full: boolean[]; // per slot: a vehicle is parked there
}
export interface RackNear {
  rack: Rack;
  d: number;
  free: number; // filled slots ("free to take")
  open: number; // empty slots ("room to dock")
}

export interface Racks {
  readonly group: THREE.Group;
  readonly list: readonly Rack[];
  /** Nearest rack within r (of a kind, if given), measured to its closest slot. */
  nearest(x: number, z: number, r: number, kind?: RackKind): RackNear | null;
  /** Nearest rack within r that has something to take. */
  nearestStocked(x: number, z: number, r: number): RackNear | null;
  /** Racks whose slots changed here since the last call, as slot bitmasks (bit s = slot s full), for the net. */
  drain(): { i: number; full: number }[];
  /** Every rack that is not as it started (for a peer who just joined). */
  snapshot(): { i: number; full: number }[];
  /** A peer's rack state. */
  apply(i: number, full: number): void;
  /** Take one vehicle out (the slot nearest to x, z). Returns the slot it came from, or null if the rack is empty. */
  take(i: number, x: number, z: number): number | null;
  /** Dock one vehicle (the empty slot nearest to x, z). Returns the slot, or null when the rack is full. */
  dock(i: number, x: number, z: number): number | null;
  /** A taken vehicle comes home: refill that slot, or any empty one on the same rack. */
  restore(i: number, slot: number): void;
  /** Racks emptied out slowly refill (staff rebalancing). */
  update(dt: number): void;
  /** Floating "Bikes 4/6" tags for racks near (x, z). */
  tags(x: number, z: number, maxD: number): { key: string; pos: THREE.Vector3; name: string }[];
  dispose(): void;
}

// Sites: a point near the real spot (campus meters), which kind, how many slots. Placement searches nearby open
// ground (not road, water, or inside anything).
const SITES: { name: string; x: number; z: number; kind: RackKind; n: number }[] = [
  { name: "Case Quad", x: 9, z: -2, kind: "bike", n: 6 },
  { name: "Case Quad", x: 47, z: 32, kind: "scooter", n: 5 },
  { name: "KSL", x: -119, z: -331, kind: "bike", n: 7 }, // OSM rack sits on the footprint edge: just outside it
  { name: "KSL", x: -108, z: -352, kind: "scooter", n: 5 },
  { name: "Thwing", x: -5, z: -352, kind: "bike", n: 5 },
  { name: "Thwing", x: -25, z: -333, kind: "scooter", n: 4 }, // was inside Thwing
  { name: "Tinkham Veale", x: 8, z: -479, kind: "bike", n: 6 },
  { name: "Tinkham Veale", x: -40, z: -482, kind: "scooter", n: 5 },
  { name: "PBL", x: -41, z: -688, kind: "bike", n: 5 }, // OSM rack by Gund Hall, off its wall
  { name: "PBL", x: -67, z: -706, kind: "scooter", n: 4 },
  { name: "Severance", x: -90, z: -240, kind: "scooter", n: 5 }, // Euclid side of the portico (was the hall centroid)
  { name: "Wade Lagoon", x: -198, z: -248, kind: "bike", n: 4 }, // east bank walk by East Blvd (was mid-lagoon)
  { name: "NRV", x: 179, z: -979, kind: "bike", n: 6 },
  { name: "NRV", x: 162, z: -1039, kind: "scooter", n: 5 },
  { name: "SRV", x: 656, z: 358, kind: "bike", n: 6 },
  { name: "SRV", x: 576, z: 402, kind: "scooter", n: 4 },
  { name: "HealthLine Adelbert", x: 11, z: -291, kind: "scooter", n: 5 },
  { name: "HealthLine E105", x: -561, z: 22, kind: "bike", n: 4 }, // south sidewalk (was mid-intersection)
  { name: "HealthLine E105", x: -575, z: 25, kind: "scooter", n: 4 },
  { name: "HealthLine Little Italy", x: 637, z: -587, kind: "scooter", n: 4 },
  // more docks along the main walks, so one is never far: spawn edge of the Quad, the engineering side, Veale /
  // think[box], Fribley, Mather Quad, Uptown, Bellflower, Wade Oval
  { name: "Case Quad West", x: -10, z: 18, kind: "scooter", n: 5 },
  { name: "ISEB", x: -58, z: 62, kind: "bike", n: 5 },
  { name: "Nord Hall", x: 34, z: 150, kind: "bike", n: 5 },
  { name: "Glennan", x: 52, z: 252, kind: "scooter", n: 5 },
  { name: "Veale Center", x: 150, z: 296, kind: "bike", n: 6 },
  { name: "think[box]", x: 190, z: 352, kind: "scooter", n: 5 },
  { name: "Fribley", x: 430, z: 315, kind: "scooter", n: 4 },
  { name: "Mather Quad", x: 72, z: -552, kind: "scooter", n: 5 },
  { name: "Uptown", x: 306, z: -618, kind: "scooter", n: 5 },
  { name: "Uptown", x: 318, z: -654, kind: "bike", n: 5 },
  { name: "Bellflower", x: 170, z: -750, kind: "scooter", n: 4 },
  { name: "Wade Oval", x: -205, z: -690, kind: "scooter", n: 4 },
];

const SPACING: Record<RackKind, number> = { bike: 0.78, scooter: 0.66 };
// Parked vehicle origin, in rack space (rack local x along the row, -z = the hardware side, vehicles nose in).
const PARK_Z: Record<RackKind, number> = { bike: 0.18, scooter: 0.02 };
const NAVY = "#003071", BLUE = "#2359ef", STEEL = "#8e959d", WHITE = "#e9edf2", DARK = "#33373d", LIME = "#62d82e";
const PLATE = 0.04; // top of the scooter dock's base plate
const BEACON_Y = 2.75; // center of the lit sign box on top of the end post
const BEACON_S = 0.5; // its size

export function createRacks(scene: THREE.Scene, world: World): Racks {
  const group = new THREE.Group();
  group.name = "racks";
  scene.add(group);
  const probe = new THREE.Vector3();
  const list: Rack[] = [];
  const colliders: Collider[] = [];

  const pave = pavementOf(world.data);
  const clear = (x: number, z: number, r: number) => {
    const s = world.surfaceAt(x, z);
    if (s === "water" || s === "road") return false;
    probe.set(x, world.heightAt(x, z) + 0.05, z);
    return !world.collide(probe, r, 1.6);
  };
  // rack space -> world
  const at = (cx: number, cz: number, yaw: number, lx: number, lz: number): [number, number] => {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    return [cx + lx * c + lz * s, cz - lx * s + lz * c];
  };
  // Height range of the ground under a rack and what is parked in it, or -1 if it does not fit there.
  const fits = (cx: number, cz: number, yaw: number, kind: RackKind, n: number) => {
    // never where players arrive, nor out on the middle of Case Quad
    if (Math.hypot(cx - world.data.spawn.x, cz - world.data.spawn.z) < 14 || Math.hypot(cx, cz - 12) < 14) return -1;
    const w = (n - 1) * SPACING[kind];
    const h0 = world.heightAt(cx, cz);
    let lo = h0, hi = h0;
    for (let i = -1; i <= n; i++) {
      const lx = -w / 2 + i * SPACING[kind];
      for (const lz of [-0.9, 0.2, 1.1, 2.4]) {
        const [x, z] = at(cx, cz, yaw, lx, lz);
        const h = world.heightAt(x, z);
        if (Math.abs(h - h0) > 0.25) return -1;
        if (!clear(x, z, 0.4)) return -1;
        if (lz > 1.5) continue; // the way in may be a walk; the rack and what is parked in it may not stand on one
        if (!pave.clear(x, z, 0.3)) return -1;
        lo = Math.min(lo, h);
        hi = Math.max(hi, h);
      }
    }
    return hi - lo;
  };
  // The flattest spot near the real one: 8 cm less slope is worth walking about 5 m for.
  const place = (x0: number, z0: number, kind: RackKind, n: number): [number, number, number] | null => {
    let best: [number, number, number] | null = null, bs = Infinity;
    for (let r = 0; r <= 36 && r * 0.015 < bs; r += 1.5) {
      const steps = r === 0 ? 1 : Math.ceil((TAU * r) / 1.5);
      for (let k = 0; k < steps; k++) {
        const a = (k / steps) * TAU;
        const x = x0 + Math.cos(a) * r, z = z0 + Math.sin(a) * r;
        for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
          const d = fits(x, z, yaw, kind, n);
          if (d < 0 || d + r * 0.015 >= bs) continue;
          bs = d + r * 0.015;
          best = [x, z, yaw];
        }
      }
    }
    return best;
  };

  // hardware geometry (merged, vertex colors). Kit.add recolors what it is given, so each rack's built geometry is
  // moved into place and merged as is (that keeps the navy sign, blue caps and green lights).
  const hwParts: THREE.BufferGeometry[] = [];
  const beaconParts: THREE.BufferGeometry[] = [];
  const m4 = new THREE.Matrix4();
  const e = new THREE.Euler();
  const tmp = new THREE.Vector3(), tmpQ = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
  const rackM = (cx: number, cy: number, cz: number, yaw: number) => {
    e.set(0, yaw, 0, "YXZ");
    tmpQ.setFromEuler(e);
    return m4.compose(tmp.set(cx, cy, cz), tmpQ, one).clone();
  };
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  // The plane of the ground under a rack's hardware, in rack space: y = c + a x + b z. Raised so that no ground pokes
  // through the hardware; the posts reach below it, so nothing hangs in the air either.
  const groundPlane = (cx: number, cz: number, yaw: number, x0: number, x1: number) => {
    const P: [number, number, number][] = [];
    for (let i = 0; i <= 10; i++)
      for (const lz of [-0.95, -0.7, -0.45, -0.2]) {
        const lx = x0 + ((x1 - x0) * i) / 10;
        P.push([lx, lz, world.heightAt(...at(cx, cz, yaw, lx, lz))]);
      }
    let mx = 0, mz = 0, my = 0;
    for (const [x, z, y] of P) (mx += x / P.length), (mz += z / P.length), (my += y / P.length);
    let sxx = 0, szz = 0, sxy = 0, szy = 0;
    for (const [x, z, y] of P) (sxx += (x - mx) ** 2), (szz += (z - mz) ** 2), (sxy += (x - mx) * (y - my)), (szy += (z - mz) * (y - my));
    const a = sxy / sxx, b = szy / szz;
    let c = -Infinity;
    for (const [x, z, y] of P) c = Math.max(c, y - a * x - b * z);
    return { a, b, c: Math.min(c, my - a * mx - b * mz + 0.06) };
  };

  const bikeRack = (n: number) => {
    const k = new Kit();
    const w = (n - 1) * SPACING.bike;
    const x0 = -w / 2 - 0.45, x1 = w / 2 + 0.45;
    // ground rails and a top rail the front wheels slot under
    k.limb(v(x0, 0.03, -0.88), v(x1, 0.03, -0.88), 0.025, 0.025, 6, STEEL);
    k.limb(v(x0, 0.03, -0.28), v(x1, 0.03, -0.28), 0.025, 0.025, 6, STEEL);
    k.limb(v(x0, 0.74, -0.7), v(x1, 0.74, -0.7), 0.022, 0.022, 6, STEEL);
    for (const x of [x0, x1]) {
      k.limb(v(x, -0.2, -0.93), v(x, 0.74, -0.7), 0.022, 0.022, 6, STEEL);
      k.limb(v(x, -0.2, -0.14), v(x, 0.74, -0.7), 0.022, 0.022, 6, STEEL);
    }
    // a wheel bay per slot: two short uprights hugging the front tire
    for (let i = 0; i < n; i++) {
      const sx = -w / 2 + i * SPACING.bike;
      for (const dx of [-0.06, 0.06]) k.limb(v(sx + dx, 0.03, -0.88), v(sx + dx, 0.74, -0.7), 0.012, 0.012, 5, STEEL);
    }
    // sign on a post at one end: navy panel, white bike glyph; the post carries the beacon up top
    const px = x1 + 0.25;
    k.limb(v(px, -0.3, -0.45), v(px, BEACON_Y - BEACON_S / 2, -0.45), 0.03, 0.03, 6, DARK);
    k.box(0.04, 0.46, 0.46, px, 1.5, -0.45, NAVY);
    for (const s of [-1, 1]) {
      k.add(new THREE.TorusGeometry(0.07, 0.012, 4, 12).rotateY(Math.PI / 2), WHITE, new THREE.Matrix4().makeTranslation(px + s * 0.025, 1.43, -0.45 - 0.1));
      k.add(new THREE.TorusGeometry(0.07, 0.012, 4, 12).rotateY(Math.PI / 2), WHITE, new THREE.Matrix4().makeTranslation(px + s * 0.025, 1.43, -0.45 + 0.1));
      k.limb(v(px + s * 0.025, 1.43, -0.55), v(px + s * 0.025, 1.52, -0.47), 0.011, 0.011, 4, WHITE);
      k.limb(v(px + s * 0.025, 1.52, -0.47), v(px + s * 0.025, 1.43, -0.35), 0.011, 0.011, 4, WHITE);
      k.limb(v(px + s * 0.025, 1.52, -0.47), v(px + s * 0.025, 1.43, -0.45), 0.011, 0.011, 4, WHITE);
    }
    return { g: k.build(), w: x1 - x0 + 0.5, px, pz: -0.45 };
  };
  const scooterDock = (n: number) => {
    const k = new Kit();
    const w = (n - 1) * SPACING.scooter;
    const x0 = -w / 2 - 0.4, x1 = w / 2 + 0.4;
    k.box(x1 - x0, 0.24, 0.5, 0, PLATE - 0.12, -0.66, DARK); // base plate, with a footing below ground
    k.box(x1 - x0, 0.014, 0.05, 0, 0.045, -0.43, LIME); // lime edge strip
    for (let i = 0; i < n; i++) {
      const sx = -w / 2 + i * SPACING.scooter;
      // charging post in front of each front wheel: white, lime cap, little green light
      k.box(0.1, 0.62, 0.1, sx, 0.35, -0.78, WHITE);
      k.box(0.11, 0.06, 0.11, sx, 0.68, -0.78, LIME);
      k.box(0.04, 0.025, 0.012, sx, 0.56, -0.725, "#38d46a");
      k.box(0.07, 0.05, 0.1, sx, 0.17, -0.7, DARK); // wheel clamp
    }
    // info totem at one end, a pole on top for the beacon
    const px = x1 + 0.3;
    k.box(0.3, 2.2, 0.22, px, 0.8, -0.66, WHITE);
    k.box(0.31, 0.7, 0.23, px, 1.4, -0.66, LIME);
    k.box(0.2, 0.06, 0.235, px, 1.62, -0.66, WHITE);
    k.box(0.2, 0.06, 0.235, px, 1.45, -0.66, WHITE);
    k.box(0.12, 0.06, 0.235, px, 1.28, -0.66, WHITE);
    k.limb(v(px, 1.9, -0.66), v(px, BEACON_Y - BEACON_S / 2, -0.66), 0.035, 0.035, 6, DARK);
    return { g: k.build(), w: x1 - x0 + 0.6, px, pz: -0.66 };
  };
  // Beacon: a lit (unshaded) sign box on top of the end post, a white glyph on all four faces. Lime + scooter for
  // scooter docks, CWRU blue + bike for bike racks. It reads from ~100 m, by day and at night.
  const faceM = new THREE.Matrix4(), rotM = new THREE.Matrix4(), offM = new THREE.Matrix4();
  const beacon = (kind: RackKind, px: number, pz: number) => {
    const k = new Kit();
    const S = BEACON_S, h = S / 2 + 0.004;
    k.box(S, S, S, px, BEACON_Y, pz, kind === "scooter" ? LIME : BLUE);
    k.box(S + 0.04, 0.05, S + 0.04, px, BEACON_Y + S / 2 + 0.02, pz, WHITE); // cap
    // part on a face: (u, v) across / up the face, rotZ in the face plane
    const part = (th: number, g: THREE.BufferGeometry, u: number, vv: number, rz = 0) => {
      faceM.makeTranslation(px, BEACON_Y, pz).multiply(rotM.makeRotationY(th)).multiply(offM.makeTranslation(u, vv, h));
      if (rz) faceM.multiply(rotM.makeRotationZ(rz));
      k.add(g, WHITE, faceM.clone());
    };
    for (const th of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      if (kind === "scooter") {
        part(th, new THREE.BoxGeometry(0.26, 0.04, 0.008), -0.02, -0.11); // deck
        part(th, new THREE.BoxGeometry(0.04, 0.27, 0.008), 0.12, 0.0, -0.18); // stem
        part(th, new THREE.BoxGeometry(0.1, 0.035, 0.008), 0.13, 0.13); // bar
        part(th, new THREE.CircleGeometry(0.045, 10), -0.12, -0.15); // wheels
        part(th, new THREE.CircleGeometry(0.045, 10), 0.11, -0.15);
      } else {
        part(th, new THREE.TorusGeometry(0.075, 0.014, 4, 14), -0.11, -0.07);
        part(th, new THREE.TorusGeometry(0.075, 0.014, 4, 14), 0.11, -0.07);
        part(th, new THREE.BoxGeometry(0.22, 0.03, 0.008), 0.0, 0.02, 0); // top tube
        part(th, new THREE.BoxGeometry(0.03, 0.12, 0.008), -0.03, -0.03, 0.45); // seat tube
        part(th, new THREE.BoxGeometry(0.03, 0.14, 0.008), 0.08, -0.01, -0.35); // fork
      }
    }
    return k.build();
  };

  for (const s of SITES) {
    const p = place(s.x, s.z, s.kind, s.n);
    if (!p) continue;
    const [cx, cz, yaw] = p;
    const slots: RackSlot[] = [];
    const w = (s.n - 1) * SPACING[s.kind];
    const geo = s.kind === "bike" ? bikeRack(s.n) : scooterDock(s.n);
    const pl = groundPlane(cx, cz, yaw, -w / 2 - 0.45, geo.px + 0.15);
    const cy = pl.c;
    const W = WHEELBASE[s.kind];
    for (let i = 0; i < s.n; i++) {
      const lx = -w / 2 + i * SPACING[s.kind], lz = PARK_Z[s.kind];
      const [x, z] = at(cx, cz, yaw, lx, lz);
      // a scooter's front wheel stands on the dock's plate (or the ground, if that is higher), the rest on the ground
      const zf = lz - W.front;
      const gf = world.heightAt(...at(cx, cz, yaw, lx, zf));
      const hf = s.kind === "scooter" ? Math.max(gf, pl.c + pl.a * lx + pl.b * zf + PLATE) : gf;
      const hr = world.heightAt(...at(cx, cz, yaw, lx, lz + W.rear));
      slots.push({ x, z, yaw, y: hr + ((hf - hr) * W.rear) / (W.front + W.rear), pitch: Math.atan2(hf - hr, W.front + W.rear) });
    }
    // start mostly full: one or two gaps, different per rack
    const g1 = (list.length * 2 + 1) % s.n, g2 = (list.length * 3 + 4) % s.n;
    const full = slots.map((_, i) => i !== g1 && !(s.n > 5 && i === g2));
    const r: Rack = { i: list.length, kind: s.kind, name: s.name, x: cx, y: cy, z: cz, yaw, slots, full };
    list.push(r);
    // (sheared, not tilted: the hardware follows the ground and its posts stay upright)
    const rm = rackM(cx, cy, cz, yaw).multiply(new THREE.Matrix4().set(1, 0, 0, 0, pl.a, 1, pl.b, 0, 0, 0, 1, 0, 0, 0, 0, 1));
    hwParts.push(geo.g.applyMatrix4(rm));
    beaconParts.push(beacon(s.kind, geo.px, geo.pz).applyMatrix4(rm));
    // colliders: the hardware row (thin, so you can ride right up to it) and the sign / totem
    const hw0 = geo.w;
    for (let lx = -hw0 / 2 + 0.3; lx <= hw0 / 2 - 0.3 + 1e-3; lx += 0.5) {
      const [x, z] = at(cx, cz, yaw, lx, -0.62);
      colliders.push({ minX: x - 0.22, maxX: x + 0.22, minZ: z - 0.22, maxZ: z + 0.22, minY: cy - 0.2, maxY: cy + 0.65 });
    }
    const [tx, tz] = at(cx, cz, yaw, hw0 / 2 - 0.05, -0.5);
    colliders.push({ minX: tx - 0.2, maxX: tx + 0.2, minZ: tz - 0.2, maxZ: tz + 0.2, minY: cy - 0.2, maxY: cy + BEACON_Y + BEACON_S / 2 });
  }
  world.addColliders(colliders);

  const hwMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.3 });
  const hwMesh = new THREE.Mesh(mergeGeometries(hwParts, false)!, hwMat);
  for (const g of hwParts) g.dispose();
  hwMesh.castShadow = true;
  hwMesh.receiveShadow = true;
  hwMesh.name = "rack-hardware";
  group.add(hwMesh);
  const beaconMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  const beaconMesh = new THREE.Mesh(mergeGeometries(beaconParts, false)!, beaconMat);
  for (const g of beaconParts) g.dispose();
  beaconMesh.castShadow = true;
  beaconMesh.name = "rack-beacons";
  group.add(beaconMesh);

  // parked vehicles: one InstancedMesh per kind
  const vMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.25 });
  // (src = every slot; render-cull.ts keeps only the ones in view in the mesh itself)
  const inst: Record<RackKind, { mesh: THREE.InstancedMesh; index: number[][]; src: Float32Array }> = {} as never;
  for (const kind of ["bike", "scooter"] as RackKind[]) {
    const racks = list.filter((r) => r.kind === kind);
    const count = racks.reduce((a, r) => a + r.slots.length, 0);
    const mesh = new THREE.InstancedMesh(kind === "bike" ? bikeKitGeo() : scooterKitGeo(), vMat, Math.max(1, count));
    mesh.name = "parked-" + kind;
    mesh.castShadow = true;
    const index: number[][] = [];
    let n = 0;
    for (const r of list) {
      if (r.kind !== kind) continue;
      index[r.i] = r.slots.map(() => n++);
    }
    mesh.count = n;
    const src = new Float32Array(Math.max(1, count) * 16);
    mesh.userData.cullSource = { src, count: n, version: 0 };
    inst[kind] = { mesh, index, src };
    group.add(mesh);
  }
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const setSlot = (r: Rack, s: number) => {
    const I = inst[r.kind];
    const id = I.index[r.i][s];
    if (r.full[s]) {
      const sl = r.slots[s];
      e.set(sl.pitch, sl.yaw, 0, "YXZ");
      m4.compose(tmp.set(sl.x, sl.y, sl.z), tmpQ.setFromEuler(e), one).toArray(I.src, id * 16);
    } else zero.toArray(I.src, id * 16);
    I.mesh.userData.cullSource.version++;
  };
  for (const r of list) for (let s = 0; s < r.slots.length; s++) setSlot(r, s);
  for (const k of ["bike", "scooter"] as RackKind[]) {
    inst[k].mesh.instanceMatrix.array.set(inst[k].src);
    inst[k].mesh.computeBoundingSphere();
    inst[k].mesh.computeBoundingBox();
  }

  const count = (r: Rack) => r.full.reduce((a, f) => a + (f ? 1 : 0), 0);
  const nearSlot = (r: Rack, x: number, z: number, want: boolean) => {
    let best = -1, bd = Infinity;
    for (let s = 0; s < r.slots.length; s++) {
      if (r.full[s] !== want) continue;
      const d = Math.hypot(r.slots[s].x - x, r.slots[s].z - z);
      if (d < bd) (bd = d), (best = s);
    }
    return best;
  };
  let refillT = 0;
  const tagPos = list.map((r) => new THREE.Vector3());
  const tagOut: { key: string; pos: THREE.Vector3; name: string }[] = [];
  const mask = (r: Rack) => r.full.reduce((a, f, s) => a | (f ? 1 << s : 0), 0);
  const start = list.map(mask);
  const changed = new Set<number>();
  const fill = (r: Rack, s: number, f: boolean) => {
    r.full[s] = f;
    setSlot(r, s);
    changed.add(r.i);
  };

  return {
    group,
    list,
    nearestStocked(x, z, r) {
      let best: RackNear | null = null;
      for (const rk of list) {
        if (Math.abs(rk.x - x) > r || Math.abs(rk.z - z) > r) continue;
        const d = Math.hypot(rk.x - x, rk.z - z);
        if (d > r || (best && d >= best.d)) continue;
        const f = count(rk);
        if (f > 0) best = { rack: rk, d, free: f, open: rk.slots.length - f };
      }
      return best;
    },
    drain() {
      const out: { i: number; full: number }[] = [];
      for (const i of changed) out.push({ i, full: mask(list[i]) });
      changed.clear();
      return out;
    },
    snapshot() {
      const out: { i: number; full: number }[] = [];
      for (const r of list) if (mask(r) !== start[r.i]) out.push({ i: r.i, full: mask(r) });
      return out;
    },
    apply(i, full) {
      const r = list[i];
      if (!r) return;
      for (let s = 0; s < r.slots.length; s++) {
        const f = (full & (1 << s)) !== 0;
        if (f === r.full[s]) continue;
        r.full[s] = f;
        setSlot(r, s);
      }
    },
    nearest(x, z, r, kind) {
      let best: RackNear | null = null;
      for (const rk of list) {
        if (kind && rk.kind !== kind) continue;
        if (Math.abs(rk.x - x) > r + 4 || Math.abs(rk.z - z) > r + 4) continue;
        let d = Infinity;
        for (const s of rk.slots) d = Math.min(d, Math.hypot(s.x - x, s.z - z));
        if (d <= r && (!best || d < best.d)) {
          const f = count(rk);
          best = { rack: rk, d, free: f, open: rk.slots.length - f };
        }
      }
      return best;
    },
    take(i, x, z) {
      const r = list[i];
      if (!r) return null;
      const s = nearSlot(r, x, z, true);
      if (s < 0) return null;
      fill(r, s, false);
      return s;
    },
    dock(i, x, z) {
      const r = list[i];
      if (!r) return null;
      const s = nearSlot(r, x, z, false);
      if (s < 0) return null;
      fill(r, s, true);
      return s;
    },
    restore(i, slot) {
      const r = list[i];
      if (!r) return;
      const s = !r.full[slot] ? slot : nearSlot(r, r.slots[slot]?.x ?? r.x, r.slots[slot]?.z ?? r.z, false);
      if (s < 0 || s >= r.slots.length) return;
      fill(r, s, true);
    },
    update(dt) {
      refillT += dt;
      if (refillT < 60) return;
      refillT = 0;
      for (const r of list) {
        if (count(r) > 0) continue;
        fill(r, 0, true);
      }
    },
    tags(x, z, maxD) {
      tagOut.length = 0;
      for (const r of list) {
        if (Math.abs(r.x - x) > maxD || Math.abs(r.z - z) > maxD || Math.hypot(r.x - x, r.z - z) > maxD) continue;
        const [tx, tz] = at(r.x, r.z, r.yaw, 0, -0.55);
        tagPos[r.i].set(tx, r.y + 1.55, tz);
        tagOut.push({ key: "rack" + r.i, pos: tagPos[r.i], name: `${r.kind === "bike" ? "Bikes" : "Scooters"} ${count(r)}/${r.slots.length}` });
      }
      return tagOut;
    },
    dispose() {
      scene.remove(group);
      hwMesh.geometry.dispose();
      hwMat.dispose();
      beaconMesh.geometry.dispose();
      beaconMat.dispose();
      for (const k of ["bike", "scooter"] as RackKind[]) {
        inst[k].mesh.geometry.dispose();
        inst[k].mesh.dispose();
      }
      vMat.dispose();
    },
  };
}

const TAU = Math.PI * 2;
