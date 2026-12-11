// Bike racks and e-scooter docks at real campus spots. E at a rack takes a bike / scooter (the slot empties), E at a
// rack of the same kind docks it back (a slot fills). Slot changes go out over the net (game.ts sends drain() as
// { t: "rack" } events and applies peers' with apply()), so a bike someone rides is not also still in the rack.
// What they look like and where they are is what is really on campus (life-rack-sites.ts, memory/cwru-bikes.md).
// Draw cost: one merged mesh for all rack hardware, one for the pads under them, one InstancedMesh per vehicle kind (empty
// slot = zero scale).

import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Collider, World } from "./contracts";
import { Kit } from "./world-kit";
import { bikeKitGeo } from "./life-bike";
import { scooterKitGeo } from "./life-vehicles";
import { pavementOf } from "./pavement";
import { standLean, WHEELBASE } from "./life-wheels";
import { RACK_SITES, type RackKind } from "./life-rack-sites";
import { doorsOf } from "./doors";
import { groundLayer } from "./ground-layers";
import { addSnow } from "./render-env";

export type { RackKind };

export interface RackSlot {
  x: number;
  z: number;
  yaw: number; // the parked vehicle's yaw (its nose points into the rack)
  y: number; // ground under it, and nose-up pitch: both wheels touch
  pitch: number;
  lean: number; // on its kickstand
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

const SPACING = 0.66;
// Parked vehicle origin, in rack space (rack local x along the row, vehicles nose in towards -z, the way in at +z).
const PARK_Z: Record<RackKind, number> = { bike: 0.18, scooter: 0.02 };
const HOOP_Z = -0.05; // the middle of a hoop: beside the bikes' frames
const NAVY = "#003071", STEEL = "#8a9096", WHITE = "#e9edf2", DARK = "#33373d", HUB = "#1f6fb5", PAD = "#b9b5ac";
const PAD_Y = 0.012; // top of the concrete pad over the ground
const HOOP: readonly [number, number][] = [[-0.3, -0.25], [-0.3, 0.62], [-0.24, 0.76], [-0.1, 0.84], [0.1, 0.84], [0.24, 0.76], [0.3, 0.62], [0.3, -0.25]]; // z, y

export function createRacks(scene: THREE.Scene, world: World & { mow?(x: number, z: number, r: number): void }): Racks {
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
  const doors = world.data.buildings.flatMap((b) => doorsOf(world, b).map((d): [number, number] => [d.x + d.nx * 1.5, d.z + d.nz * 1.5]));
  const taken: [number, number][] = []; // points of the racks placed so far
  // Height range of the ground under a rack and what is parked in it, or -1 if it does not fit there.
  const fits = (cx: number, cz: number, yaw: number, kind: RackKind, n: number) => {
    // never where players arrive, in the middle of Case Quad, or in front of a door
    const keep = 14 + (n * SPACING) / 2;
    if (Math.hypot(cx - world.data.spawn.x, cz - world.data.spawn.z) < keep || Math.hypot(cx, cz - 12) < 14) return -1;
    const w = (n - 1) * SPACING;
    const h0 = world.heightAt(cx, cz);
    let lo = h0, hi = h0;
    for (let i = kind === "bike" ? -1 : -2; i <= n; i++) {
      const lx = -w / 2 + i * SPACING;
      for (const lz of [-0.9, 0.2, 1.1, 2.4]) {
        const [x, z] = at(cx, cz, yaw, lx, lz);
        const h = world.heightAt(x, z);
        if (Math.abs(h - h0) > 0.25) return -1;
        if (!clear(x, z, 0.4)) return -1;
        if (lz > 1.5) continue; // the way in may be a walk; the rack and what is parked in it may not stand on one
        if (!pave.clear(x, z, 0.3)) return -1;
        for (const d of doors) if (Math.hypot(d[0] - x, d[1] - z) < 2.4) return -1;
        for (const t of taken) if (Math.hypot(t[0] - x, t[1] - z) < 1.4) return -1;
        lo = Math.min(lo, h);
        hi = Math.max(hi, h);
      }
    }
    return hi - lo;
  };
  // The way in faces the nearest street or walk.
  const facing = (x: number, z: number) => {
    let bd = 60, yaw = 0;
    for (const p of world.data.paths) {
      if (p.kind === "rail") continue;
      for (let i = 1; i < p.pts.length; i++) {
        const [ax, az] = p.pts[i - 1], dx = p.pts[i][0] - ax, dz = p.pts[i][1] - az, l = dx * dx + dz * dz;
        const t = l ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l)) : 0;
        const d = Math.hypot(ax + dx * t - x, az + dz * t - z);
        if (d < bd) (bd = d), (yaw = d > 0.3 ? Math.atan2(ax + dx * t - x, az + dz * t - z) : Math.atan2(-dz, dx));
      }
    }
    return yaw;
  };
  // The flattest spot near the real one: 5 cm less slope is worth walking about 1 m for.
  const place = (x0: number, z0: number, kind: RackKind, n: number, far: number): [number, number, number] | null => {
    let best: [number, number, number] | null = null, bs = Infinity;
    for (let r = 0; r <= far && r * 0.04 < bs; r += 1) {
      const steps = r === 0 ? 1 : Math.ceil((TAU * r) / 1.2);
      for (let k = 0; k < steps; k++) {
        const a = (k / steps) * TAU;
        const x = x0 + Math.cos(a) * r, z = z0 + Math.sin(a) * r;
        if (!clear(x, z, 0.4)) continue;
        const yaw0 = facing(x, z);
        for (let q = 0; q < 4; q++) {
          const c = r * 0.04 + (q === 0 ? 0 : q === 2 ? 0.05 : 0.07);
          if (c >= bs) continue;
          const yaw = yaw0 + (q * Math.PI) / 2, d = fits(x, z, yaw, kind, n);
          if (d < 0 || d + c >= bs) continue;
          bs = d + c;
          best = [x, z, yaw];
        }
      }
    }
    return best;
  };

  // hardware geometry (merged, vertex colors). Kit.add recolors what it is given, so each rack's built geometry is
  // moved into place and merged as is (that keeps the navy sign, blue caps and green lights).
  const hwParts: THREE.BufferGeometry[] = [];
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

  type Ground = (lx: number, lz: number) => number; // in rack space
  const hoop = (k: Kit, x: number, gy: Ground, color: string) => {
    const y = gy(x, HOOP_Z);
    for (let j = 1; j < HOOP.length; j++) k.limb(v(x, y + HOOP[j - 1][1], HOOP_Z + HOOP[j - 1][0]), v(x, y + HOOP[j][1], HOOP_Z + HOOP[j][0]), 0.027, 0.027, 8, color);
    for (const z of [-0.3, 0.3]) k.cyl(0.07, 0.07, 0.012, 10, x, gy(x, HOOP_Z + z), HOOP_Z + z, color); // flange
  };
  /** A small sign on a post, facing the way in: a panel with a white bike or scooter. */
  const sign = (k: Kit, px: number, pz: number, gy: Ground, kind: RackKind, hub: boolean) => {
    const g = gy(px, pz), w = hub ? 0.46 : 0.34, h = hub ? 0.74 : 0.34, y = g + (hub ? 1.62 : 1.5);
    k.limb(v(px, g - 0.3, pz), v(px, y + h / 2, pz), 0.028, 0.028, 8, hub ? STEEL : DARK);
    k.box(w, h, 0.03, px, y, pz + 0.03, hub || kind === "scooter" ? HUB : NAVY);
    const gz = pz + 0.048, gyy = hub ? y + 0.16 : y, S = hub ? 1.15 : 1;
    const bar = (x0: number, y0: number, x1: number, y1: number) => k.limb(v(px + x0 * S, gyy + y0 * S, gz), v(px + x1 * S, gyy + y1 * S, gz), 0.011, 0.011, 4, WHITE);
    const ring = (x: number, yy: number, r: number) => k.add(new THREE.TorusGeometry(r * S, 0.01, 4, 14), WHITE, new THREE.Matrix4().makeTranslation(px + x * S, gyy + yy * S, gz));
    if (kind === "bike") {
      ring(-0.085, -0.04, 0.058);
      ring(0.085, -0.04, 0.058);
      bar(-0.085, -0.04, -0.03, 0.045);
      bar(-0.03, 0.045, 0.06, 0.045);
      bar(-0.03, 0.045, 0.005, -0.04);
      bar(0.005, -0.04, 0.06, 0.045);
      bar(0.085, -0.04, 0.05, 0.085);
      bar(0.05, 0.085, 0.085, 0.09);
    } else {
      ring(-0.09, -0.09, 0.024);
      ring(0.085, -0.09, 0.024);
      bar(-0.09, -0.06, 0.06, -0.06);
      bar(0.06, -0.06, 0.035, 0.1);
      bar(0.0, 0.1, 0.06, 0.1);
    }
    if (hub) {
      // the rules, as lines of text too small to read
      k.box(w, 0.2, 0.032, px, y - 0.24, pz + 0.031, WHITE);
      for (let i = 0; i < 3; i++) k.box(w * (i === 2 ? 0.5 : 0.78), 0.016, 0.004, px - (i === 2 ? w * 0.14 : 0), y - 0.18 - i * 0.05, pz + 0.049, DARK);
    }
  };
  /** What stands there, and which points of it (x, z, half size, height) stop you. */
  const build = (kind: RackKind, style: string, n: number, gy: Ground) => {
    const k = new Kit(), w = (n - 1) * SPACING, hit: [number, number, number, number][] = [];
    const addHoop = (x: number, color: string) => {
      hoop(k, x, gy, color);
      for (const z of [-0.22, 0, 0.22]) hit.push([x, HOOP_Z + z, 0.09, 0.85]);
    };
    if (kind === "scooter") for (let i = 0; i < 2; i++) addHoop(-w / 2 - 0.62 - i * 0.7, style === "hub" ? HUB : STEEL);
    else if (style === "wave") {
      // one tube: up and over between the bikes, down and under beneath them
      const P: THREE.Vector3[] = [v(-w / 2 - 0.16, -0.25, 0)];
      for (let i = 0; i <= n; i++) {
        const c = -w / 2 + i * SPACING;
        for (let j = 0; j <= 6; j++) P.push(v(c - 0.165 * Math.cos((j / 6) * Math.PI), 0.25 - 0.165 * Math.sin((j / 6) * Math.PI), 0));
        if (i < n) for (let j = 0; j <= 6; j++) P.push(v(c + 0.33 - 0.165 * Math.cos((j / 6) * Math.PI), 0.68 + 0.165 * Math.sin((j / 6) * Math.PI), 0));
      }
      P.length -= 7;
      P.push(v(w / 2 + SPACING - 0.165, -0.25, 0));
      for (const p of P) p.set(p.x, p.y + gy(p.x, HOOP_Z), HOOP_Z);
      for (let i = 1; i < P.length; i++) k.limb(P[i - 1], P[i], 0.03, 0.03, 8, STEEL);
      for (let i = 0; i < n; i++) hit.push([-w / 2 + 0.33 + i * SPACING, HOOP_Z, 0.12, 0.8]);
    } else if (style === "grid") {
      const x0 = -w / 2 - 0.45, x1 = w / 2 + 0.45;
      const rail = (y: number, z: number) => k.limb(v(x0, y, z), v(x1, y, z), 0.025, 0.025, 6, STEEL);
      rail(0.03, -0.88);
      rail(0.03, -0.28);
      rail(0.74, -0.7);
      for (const x of [x0, x1]) for (const z of [-0.93, -0.14]) k.limb(v(x, -0.2, z), v(x, 0.74, -0.7), 0.022, 0.022, 6, STEEL);
      // a wheel bay per slot: two uprights hugging the front tire
      for (let i = 0; i < n; i++) for (const dx of [-0.06, 0.06]) k.limb(v(-w / 2 + i * SPACING + dx, 0.03, -0.88), v(-w / 2 + i * SPACING + dx, 0.74, -0.7), 0.012, 0.012, 5, STEEL);
      for (let lx = x0 + 0.2; lx <= x1; lx += 0.5) hit.push([lx, -0.62, 0.22, 0.65]);
    } else for (let i = 0; i < n; i += 2) addHoop(-w / 2 + (i + 0.5) * SPACING, STEEL); // two bikes a hoop
    const px = w / 2 + 0.75, pz = -0.6;
    sign(k, px, pz, style === "grid" ? () => 0 : gy, kind, style === "hub");
    hit.push([px, pz, 0.12, 2]);
    return { g: k.build(), hit, px };
  };

  // the pads: concrete draped over the ground, and white parking lines
  const padP: number[] = [], padC: number[] = [], padI: number[] = [];
  const col = new THREE.Color();
  const drape = (cx: number, cz: number, yaw: number, x0: number, x1: number, z0: number, z1: number, up: number, color: string) => {
    const nx = Math.max(1, Math.ceil((x1 - x0) / 0.5)), nz = Math.max(1, Math.ceil((z1 - z0) / 0.5)), o = padP.length / 3;
    col.set(color);
    for (let j = 0; j <= nz; j++)
      for (let i = 0; i <= nx; i++) {
        const [x, z] = at(cx, cz, yaw, x0 + ((x1 - x0) * i) / nx, z0 + ((z1 - z0) * j) / nz);
        padP.push(x, world.heightAt(x, z) + up, z);
        padC.push(col.r, col.g, col.b);
        if (i < nx && j < nz) {
          const a = o + j * (nx + 1) + i, b = a + nx + 1;
          padI.push(a, b, a + 1, a + 1, b, b + 1);
        }
      }
  };

  for (const s of RACK_SITES) {
    const p = place(s.x, s.z, s.kind, s.n, s.style === "hub" ? 30 : 20);
    if (!p) {
      if (process.env.NODE_ENV !== "production") console.warn(`no room for the ${s.kind} rack at ${s.name}`);
      continue;
    }
    const [cx, cz, yaw] = p;
    const slots: RackSlot[] = [];
    const w = (s.n - 1) * SPACING, x0 = -w / 2 - (s.kind === "scooter" ? 1.75 : 0.6), x1 = w / 2 + 1;
    const pad = world.surfaceAt(cx, cz) === "grass" ? PAD_Y : 0;
    const pl = s.style === "grid" ? groundPlane(cx, cz, yaw, -w / 2 - 0.45, x1) : null;
    const cy = (pl ? pl.c : world.heightAt(cx, cz)) + pad;
    const geo = build(s.kind, s.style, s.n, (lx, lz) => world.heightAt(...at(cx, cz, yaw, lx, lz)) + pad - cy);
    const W = WHEELBASE[s.kind];
    for (let i = 0; i < s.n; i++) {
      const lx = -w / 2 + i * SPACING, lz = PARK_Z[s.kind];
      const [x, z] = at(cx, cz, yaw, lx, lz);
      const hf = world.heightAt(...at(cx, cz, yaw, lx, lz - W.front)) + pad, hr = world.heightAt(...at(cx, cz, yaw, lx, lz + W.rear)) + pad;
      slots.push({ x, z, yaw, y: hr + ((hf - hr) * W.rear) / (W.front + W.rear), pitch: Math.atan2(hf - hr, W.front + W.rear), lean: s.kind === "scooter" ? standLean(world, "scooter", x, world.heightAt(x, z), z, yaw) : 0 });
      for (const tz of [-0.9, 0.2, 1.1]) taken.push(at(cx, cz, yaw, lx, tz));
    }
    taken.push(at(cx, cz, yaw, x0 + 0.3, 0), at(cx, cz, yaw, x1 - 0.3, -0.6));
    // start mostly full: one or two gaps, different per rack
    const g1 = (list.length * 2 + 1) % s.n, g2 = (list.length * 3 + 4) % s.n;
    const full = slots.map((_, i) => i !== g1 && !(s.n > 5 && i === g2));
    list.push({ i: list.length, kind: s.kind, name: s.name, x: cx, y: cy, z: cz, yaw, slots, full });
    const rm = rackM(cx, cy, cz, yaw);
    // (a rail rack is sheared, not tilted: it follows the ground and its posts stay upright)
    if (pl) rm.multiply(new THREE.Matrix4().set(1, 0, 0, 0, pl.a, 1, pl.b, 0, 0, 0, 1, 0, 0, 0, 0, 1));
    hwParts.push(geo.g.applyMatrix4(rm));
    for (const [lx, lz, r, h] of geo.hit) {
      const [x, z] = at(cx, cz, yaw, lx, lz), y = world.heightAt(x, z);
      colliders.push({ minX: x - r, maxX: x + r, minZ: z - r, maxZ: z + r, minY: y - 0.2, maxY: y + h });
    }
    if (pad) {
      drape(cx, cz, yaw, x0, x1, -1.1, 0.9, PAD_Y, PAD);
      for (let lx = x0; lx <= x1 + 0.01; lx += 0.7) for (const lz of [-0.75, 0, 0.6]) world.mow?.(...at(cx, cz, yaw, Math.min(lx, x1), lz), 1.1);
    }
    if (s.kind === "scooter") {
      const a = -w / 2 - 0.36, b = w / 2 + 0.36, up = pad + 0.014;
      drape(cx, cz, yaw, a - 0.04, a + 0.04, -0.85, 0.75, up, WHITE);
      drape(cx, cz, yaw, b - 0.04, b + 0.04, -0.85, 0.75, up, WHITE);
      drape(cx, cz, yaw, a - 0.04, b + 0.04, -0.89, -0.81, up, WHITE);
    }
  }
  world.addColliders(colliders);

  const hwMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.3 });
  const hwMesh = new THREE.Mesh(mergeGeometries(hwParts, false)!, hwMat);
  for (const g of hwParts) g.dispose();
  hwMesh.castShadow = true;
  hwMesh.receiveShadow = true;
  hwMesh.name = "rack-hardware";
  group.add(hwMesh);
  const padG = new THREE.BufferGeometry();
  padG.setAttribute("position", new THREE.Float32BufferAttribute(padP, 3));
  padG.setAttribute("color", new THREE.Float32BufferAttribute(padC, 3));
  padG.setIndex(padI);
  padG.computeVertexNormals();
  const padMat = addSnow(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), 0.5, "rack-pads");
  groundLayer(padMat, 5);
  const padMesh = new THREE.Mesh(padG, padMat);
  padMesh.name = "rack-pads";
  padMesh.receiveShadow = true;
  padMesh.renderOrder = 5;
  group.add(padMesh);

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
      e.set(sl.pitch, sl.yaw, sl.lean, "YXZ");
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
      padG.dispose();
      padMat.dispose();
      for (const k of ["bike", "scooter"] as RackKind[]) {
        inst[k].mesh.geometry.dispose();
        inst[k].mesh.dispose();
      }
      vMat.dispose();
    },
  };
}

const TAU = Math.PI * 2;
