// Cars you can drive. They wait in empty stalls of the real surface lots (next to the parked cars of world-street.ts)
// and in the parallel parking lanes OSM maps on campus streets. E at a door gets in, E again gets out on the kerb side
// (never into a wall). Arcade but believable: a bicycle model with speed-sensitive steering, brakes, reverse, about
// 40 km/h on streets and 20 off them; each wheel stands on the drawn ground (heightAt), kerbs bump, stairs, water,
// walls, trunks, poles and other cars stop you, and the car brakes for people: nobody is ever run over.
// Models: life-cars-model.ts. Draw cost: four InstancedMeshes (near bodies, their glass, their wheels, a far LOD),
// however many cars there are; low quality casts no car shadows.
// Net: a driver's own position is the seat; { t: "car" } says who got in or where a car was left.

import * as THREE from "three";
import type { GameEvent, InputState, Quality, RemotePlayer, World } from "./contracts";
import type { PlayerX, Seat } from "./player";
import { STREET } from "./data/campus-street";
import { CAMPUS, CAMPUS_EXTRA } from "./data/campus";
import { parseSection } from "./world-markings";
import { BODIES, carGeometries, carMaterials, SPECS, type CarBody } from "./life-cars-model";

export type { CarBody };

// The colours cars come in (white, black, grey and silver are three quarters of them), no makes, no logos.
const PAINT = [0xe8e8e4, 0xe8e8e4, 0x17181a, 0x17181a, 0x5f6368, 0x5f6368, 0xb2b6ba, 0xb2b6ba, 0x1d3866, 0x8a1a1c, 0x2b4536, 0x9c8f78, 0x3c4a5c];

// Driving
const TOP = 11.1; // m/s on a street (40 km/h)
const TOP_OFF = 5.6; // m/s on walks, plazas, lawns
const REV = 4;
const ACC = 3.8;
const BRAKE = 7.5; // m/s2, a firm stop
const COAST = 0.55;
const STEER = 0.6; // rad at a standstill; less with speed
const KERB = 0.24; // m a wheel climbs; more is a wall (or stairs)
const ENTER_R = 1.9; // m from a door
const HOME_T = 240; // s a car left somewhere else waits before it is back in its spot

export interface CarOffer {
  use: "in" | "out";
  label: string;
  x: number;
  z: number;
  bias: number;
  i: number;
}

export interface Car {
  readonly i: number;
  readonly body: CarBody;
  readonly home: { x: number; z: number; yaw: number };
  x: number;
  z: number;
  yaw: number;
  y: number;
  pitch: number;
  roll: number;
  driver: string | null; // "me", a peer id, or null
  idle: number;
}

export type CarNet = { t: "car"; i: number; on: boolean; x: number; z: number; yaw: number };

export interface Cars {
  readonly list: readonly Car[];
  readonly driving: boolean;
  /** Driving: speed (m/s, + forward), the car's middle (for the camera) and its heading. */
  readonly speed: number;
  readonly focus: THREE.Vector3;
  readonly yaw: number;
  offers(canEnter: boolean): readonly CarOffer[];
  /** Before player.update. use: what the E picker chose for this press (in / out). */
  update(dt: number, input: InputState, rp: ReadonlyMap<string, RemotePlayer>, people: readonly { x: number; z: number; active?: boolean }[], use?: CarOffer): GameEvent[];
  /** Other drivers' cars under them; sit(id) tells game.ts to seat that avatar. */
  syncRemotes(dt: number, rp: ReadonlyMap<string, RemotePlayer>, sit: (id: string, seat: Seat | null) => void): void;
  drain(): CarNet[];
  apply(from: string, ev: CarNet): void;
  snapshot(): CarNet[];
  /** Leave the car where it is (a teleport, going indoors). */
  leave(): void;
  dispose(): void;
}

// ---------------------------------------------------------------------------------------------------------------
// Where they wait

function spots(world: World): { x: number; z: number; yaw: number; body: CarBody; paint: number }[] {
  const out: { x: number; z: number; yaw: number; body: CarBody; paint: number }[] = [];
  const sp = world.data.spawn;
  const P = new THREE.Vector3();
  // the same circles the car drives with (drive() below) fit here, and a way out ahead or behind is open
  const free = (px: number, pz: number, h0: number) => {
    const h = world.heightAt(px, pz);
    if (Math.abs(h - h0) > 0.3 || world.surfaceAt(px, pz) === "water" || world.onStairs?.(px, pz)) return false;
    P.set(px, h - 0.3, pz);
    return !world.collide(P, 0.95, 1.9);
  };
  const clearAt = (x: number, z: number, yaw: number, L: number) => {
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw), h0 = world.heightAt(x, z), l0 = L / 2 - 0.9;
    for (const t of [-l0, 0, l0]) if (!free(x + fx * t, z + fz * t, h0)) return false;
    out: for (const dir of [1, -1]) {
      for (let t = l0 + 1.5; t <= l0 + 7.5; t += 1.5) if (!free(x + fx * t * dir, z + fz * t * dir, h0)) continue out;
      return true;
    }
    return false;
  };
  const spread = (x: number, z: number, d: number) => out.every((o) => Math.hypot(o.x - x, o.z - z) > d);
  const pick = (seed: number): { body: CarBody; paint: number } => ({ body: BIKE_MIX[seed % BIKE_MIX.length], paint: PAINT[(seed >> 2) % PAINT.length] });
  // 1. an empty stall beside a parked car, one or two per lot
  const C = STREET.cars;
  for (let i = 0; i < C.length; i += 4) {
    const x = C[i], z = C[i + 1], yaw = C[i + 2], seed = C[i + 3];
    if (Math.hypot(x - sp.x, z - sp.z) < 30 || !spread(x, z, 34)) continue;
    const rx = Math.cos(yaw), rz = -Math.sin(yaw); // the car's right
    for (const s of [2.6, -2.6]) {
      const cx = x + rx * s, cz = z + rz * s;
      let taken = false;
      for (let j = Math.max(0, i - 400); j < Math.min(C.length, i + 400) && !taken; j += 4) if (Math.hypot(C[j] - cx, C[j + 1] - cz) < 1.8) taken = true;
      if (taken || !clearAt(cx, cz, yaw, 4.8)) continue;
      out.push({ x: cx, z: cz, yaw, ...pick(seed + 7) });
      break;
    }
  }
  // 2. the parallel parking lanes OSM maps along streets
  const lanes = world.data === CAMPUS ? CAMPUS_EXTRA.lanes : [];
  world.data.paths.forEach((p, i) => {
    const spec = lanes[i];
    if (!spec || !spec.includes("p") || (CAMPUS_EXTRA.pathFlags[i] & 4) || (p.kind !== "road" && p.kind !== "major")) return;
    const toks = parseSection(spec, p.width / 2);
    if (!toks) return;
    const against = toks.some((t) => t.t === "r");
    let along = 0;
    for (let k = 1; k < p.pts.length; k++) {
      const [ax, az] = p.pts[k - 1], [bx, bz] = p.pts[k], L = Math.hypot(bx - ax, bz - az);
      if (L < 1e-3) continue;
      const dx = (bx - ax) / L, dz = (bz - az) / L;
      for (let d = 18 - (along % 40); d < L - 12; d += 40) {
        toks.forEach((t, n) => {
          if (t.t !== "p") return;
          const o = (t.x0 + t.x1) / 2, x = ax + dx * d - dz * o, z = az + dz * d + dx * o; // + offset = right of the way
          const left = o < 0;
          const fwd = left && against ? -1 : 1, yaw = Math.atan2(-dx * fwd, -dz * fwd);
          if (Math.hypot(x - sp.x, z - sp.z) < 30 || !spread(x, z, 30) || !clearAt(x, z, yaw, 4.8)) return;
          out.push({ x, z, yaw, ...pick(Math.floor(Math.abs(x * 13 + z * 7))) });
        });
      }
      along += L;
    }
  });
  return out.slice(0, 96);
}
const BIKE_MIX: CarBody[] = ["sedan", "suv", "sedan", "hatch", "suv", "sedan", "hatch", "suv"];

// ---------------------------------------------------------------------------------------------------------------

export function createCars(scene: THREE.Scene, world: World & { setMovers?(m: ((pos: THREE.Vector3, r: number, h: number) => boolean) | null): void }, player: PlayerX, quality: Quality = "high"): Cars {
  const group = new THREE.Group();
  group.name = "cars";
  scene.add(group);
  const places = spots(world);
  const list: (Car & { paint: THREE.Color; v: number; steer: number; spin: number; vy: number; wy: number[]; dirty: boolean; slot: number; lod: number; t: number; d2: number; brake: number; rev: number; sv: number; L: number; W: number })[] = [];
  const count: Record<CarBody, number> = { sedan: 0, suv: 0, hatch: 0 };
  for (const p of places) {
    const c = {
      i: list.length, body: p.body, home: { x: p.x, z: p.z, yaw: p.yaw }, x: p.x, z: p.z, yaw: p.yaw, y: 0, pitch: 0, roll: 0, driver: null, idle: 0,
      paint: new THREE.Color(p.paint), v: 0, steer: 0, spin: 0, vy: 0, wy: [0, 0, 0, 0], dirty: true, slot: -1, lod: -1, t: BODIES.indexOf(p.body), d2: 0, brake: 0, rev: 0, sv: 0,
      L: SPECS[p.body].L, W: SPECS[p.body].W,
    };
    count[p.body]++;
    list.push(c);
  }
  // meshes: near cars in detail (body, glass, wheels), the rest as the LOD; iType picks the body, iLamp lights it
  const geo = carGeometries(), mats = carMaterials(), shadows = quality !== "low";
  const DCAP = 16, DETAIL = 70;
  const inst = (g: THREE.BufferGeometry, n: number) => {
    g.setAttribute("iType", new THREE.InstancedBufferAttribute(new Float32Array(n), 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("iLamp", new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    return g;
  };
  const mk = (name: string, g: THREE.BufferGeometry, m: THREE.Material, n: number, cast: boolean) => {
    const im = new THREE.InstancedMesh(inst(g, n), m, n);
    im.name = name;
    im.castShadow = cast && shadows;
    im.receiveShadow = m !== mats.glass;
    if (im.castShadow) im.customDepthMaterial = mats.depth;
    im.frustumCulled = false;
    im.count = 0;
    im.visible = false;
    im.userData.noCull = true; // render-cull.ts compacts adopted buffers; cars keep their own near list (refill below)
    group.add(im);
    return im;
  };
  const bodies = mk("drivable-bodies", geo.body, mats.body, DCAP, true);
  const glass = mk("drivable-glass", geo.glass, mats.glass, DCAP, false);
  const wheels = mk("drivable-wheels", geo.wheel, mats.body, DCAP * 4, true);
  const lods = mk("drivable-far", geo.lod, mats.body, Math.max(1, list.length), true);
  glass.renderOrder = 1;
  const typeAt = (m: THREE.InstancedMesh) => m.geometry.getAttribute("iType") as THREE.InstancedBufferAttribute;
  const lampAt = (m: THREE.InstancedMesh) => m.geometry.getAttribute("iLamp") as THREE.InstancedBufferAttribute;

  // ground under a car: heights of the four wheels, and from them the body
  const wx = [0, 0, 0, 0], wz = [0, 0, 0, 0];
  const wheelsAt = (c: Car, x: number, z: number, yaw: number, out: number[]) => {
    const S = SPECS[c.body], s = Math.sin(yaw), co = Math.cos(yaw);
    for (let k = 0; k < 4; k++) {
      const lx = (k & 1 ? 0.5 : -0.5) * S.track, lz = (k & 2 ? 0.5 : -0.5) * S.wb;
      wx[k] = x + lx * co + lz * s;
      wz[k] = z - lx * s + lz * co;
      out[k] = world.heightAt(wx[k], wz[k]);
    }
  };
  const settleBody = (c: (typeof list)[number], dt: number, snap: boolean) => {
    const S = SPECS[c.body], h = c.wy;
    const front = (h[0] + h[1]) / 2, rear = (h[2] + h[3]) / 2, left = (h[0] + h[2]) / 2, right = (h[1] + h[3]) / 2;
    const yT = (front + rear) / 2;
    c.pitch = Math.atan2(front - rear, S.wb);
    c.roll = Math.atan2(right - left, S.track);
    if (snap || !(Math.abs(c.y - yT) < 0.5)) {
      c.y = yT;
      c.vy = 0;
    } else {
      // a little suspension: kerbs and dips bounce the body, never the wheels
      c.vy += (220 * (yT - c.y) - 18 * c.vy) * dt;
      c.y += c.vy * dt;
      c.y = Math.max(yT - 0.09, Math.min(yT + 0.09, c.y));
    }
  };
  for (const c of list) {
    wheelsAt(c, c.x, c.z, c.yaw, c.wy);
    settleBody(c, 0, true);
  }

  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1), SC = new THREE.Vector3();
  const draw = (c: (typeof list)[number]) => {
    const S = SPECS[c.body];
    E.set(c.pitch, c.yaw, c.roll, "YXZ");
    Q.setFromEuler(E);
    M.compose(V.set(c.x, c.y, c.z), Q, ONE);
    c.dirty = false;
    const on = c.driver !== null ? 1 : 0;
    if (c.lod >= 0) {
      lods.setMatrixAt(c.lod, M);
      lods.setColorAt(c.lod, c.paint);
      typeAt(lods).setX(c.lod, c.t);
      lampAt(lods).setXYZ(c.lod, on, c.brake, c.rev);
    }
    if (c.slot < 0) return;
    for (const m of [bodies, glass]) {
      m.setMatrixAt(c.slot, M);
      typeAt(m).setX(c.slot, c.t);
      lampAt(m).setXYZ(c.slot, on, c.brake, c.rev);
    }
    bodies.setColorAt(c.slot, c.paint);
    wheelsAt(c, c.x, c.z, c.yaw, c.wy);
    for (let k = 0; k < 4; k++) {
      E.set(c.spin, c.yaw + (k < 2 ? c.steer : 0), 0, "YXZ");
      Q.setFromEuler(E);
      // each wheel on its own ground (wy), its outer face 3 cm inside the body side
      const o = (k & 1 ? 1 : -1) * (S.W / 2 - 0.14) - (k & 1 ? 1 : -1) * (S.track / 2);
      M.compose(V.set(wx[k] + Math.cos(c.yaw) * o, c.wy[k] + S.r, wz[k] - Math.sin(c.yaw) * o), Q, SC.set(1, S.r, S.r));
      wheels.setMatrixAt(c.slot * 4 + k, M);
    }
  };
  const flush = () => {
    for (const m of [bodies, glass, wheels, lods]) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      typeAt(m).needsUpdate = true;
      lampAt(m).needsUpdate = true;
    }
  };
  // cars within NEAR m of the player are in the buffers (refilled every REFILL m, or when one comes into range):
  // drivers and the nearest DCAP within DETAIL m in detail, the others as the LOD
  const NEAR = 260, REFILL = 12;
  let fx = 1e9, fz = 1e9, refillT = 0;
  const near: (typeof list)[number][] = [];
  const refill = (x: number, z: number) => {
    fx = x;
    fz = z;
    refillT = 0;
    near.length = 0;
    for (const c of list) {
      c.slot = c.lod = -1;
      c.d2 = (c.x - x) ** 2 + (c.z - z) ** 2;
      if (c.driver !== null || c.d2 < NEAR * NEAR) near.push(c);
    }
    near.sort((a, b) => (a.driver === null ? 1 : 0) - (b.driver === null ? 1 : 0) || a.d2 - b.d2);
    let n = 0, m = 0;
    for (const c of near) {
      if (n < DCAP && (c.driver !== null || c.d2 < DETAIL * DETAIL)) c.slot = n++;
      else c.lod = m++;
      draw(c);
    }
    bodies.count = glass.count = n;
    wheels.count = n * 4;
    lods.count = m;
    bodies.visible = glass.visible = wheels.visible = n > 0;
    lods.visible = m > 0;
    flush();
  };

  // other things bump into cars like into a wall (world.collide); the driven car skips itself
  let self = -1;
  const movers = (pos: THREE.Vector3, radius: number, height: number) => {
    let hit = false;
    for (const c of list) {
      if (c.i === self) continue;
      const dx = pos.x - c.x, dz = pos.z - c.z;
      if (Math.abs(dx) > 3.2 + radius || Math.abs(dz) > 3.2 + radius) continue;
      const S = SPECS[c.body];
      if (pos.y + height <= c.y + 0.15 || pos.y >= c.y + S.H - 0.1) continue;
      const s = Math.sin(c.yaw), co = Math.cos(c.yaw);
      const lx = dx * co - dz * s, lz = dx * s + dz * co, hw = S.W / 2, hl = S.L / 2;
      const qx = Math.max(-hw, Math.min(lx, hw)), qz = Math.max(-hl, Math.min(lz, hl));
      let ex = lx - qx, ez = lz - qz;
      const d2 = ex * ex + ez * ez;
      if (d2 >= radius * radius) continue;
      hit = true;
      let nx: number, nz: number;
      if (d2 > 1e-8) {
        const d = Math.sqrt(d2), push = radius - d;
        nx = lx + (ex / d) * push;
        nz = lz + (ez / d) * push;
      } else {
        const m = Math.min(hw - lx, lx + hw, hl - lz, lz + hl);
        nx = lx;
        nz = lz;
        if (m === hw - lx) nx = hw + radius;
        else if (m === lx + hw) nx = -hw - radius;
        else if (m === hl - lz) nz = hl + radius;
        else nz = -hl - radius;
        ex = ez = 0;
      }
      pos.x = c.x + nx * co + nz * s;
      pos.z = c.z - nx * s + nz * co;
    }
    return hit;
  };
  world.setMovers?.(movers);

  // Building footprints, for the body's corners: the scanline colliders of buildings-shape.ts (0.6 m strips) sit up to
  // 0.3 m inside a slanted wall, enough for a bumper to end up in a drawn wall (car-test caught it at a garage).
  const FP = 32, fpCells = new Map<number, number[]>(), fpBox: number[] = [];
  const blds = world.data.buildings.filter((b) => !b.minHeight && b.poly.length >= 3);
  blds.forEach((b, i) => {
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const [x, z] of b.poly) (x0 = Math.min(x0, x)), (x1 = Math.max(x1, x)), (z0 = Math.min(z0, z)), (z1 = Math.max(z1, z));
    fpBox.push(x0, z0, x1, z1);
    for (let ix = Math.floor(x0 / FP); ix <= Math.floor(x1 / FP); ix++)
      for (let iz = Math.floor(z0 / FP); iz <= Math.floor(z1 / FP); iz++) {
        const k = (ix + 4096) * 8192 + iz + 4096;
        const l = fpCells.get(k);
        if (l) l.push(i);
        else fpCells.set(k, [i]);
      }
  });
  const inRing = (x: number, z: number, p: readonly (readonly number[])[]) => {
    let a = false;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > z !== p[j][1] > z && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) a = !a;
    return a;
  };
  const inBuilding = (x: number, z: number) => {
    const l = fpCells.get((Math.floor(x / FP) + 4096) * 8192 + Math.floor(z / FP) + 4096);
    if (l)
      for (const i of l) {
        if (x < fpBox[i * 4] || z < fpBox[i * 4 + 1] || x > fpBox[i * 4 + 2] || z > fpBox[i * 4 + 3]) continue;
        const b = blds[i];
        if (inRing(x, z, b.poly) && !b.holes?.some((h) => inRing(x, z, h))) return true;
      }
    return false;
  };
  // any corner of the body (or the middle of the nose and tail) inside a footprint
  const bodyIn = (c: Car, x: number, z: number, yaw: number) => {
    const S = SPECS[c.body], s = Math.sin(yaw), co = Math.cos(yaw), hw = S.W / 2 + 0.05, hl = S.L / 2 + 0.05; // 5 cm to spare
    for (let k = 0; k < 6; k++) {
      const lx = k < 4 ? (k & 1 ? hw : -hw) : 0, lz = k < 4 ? (k & 2 ? hl : -hl) : k === 4 ? hl : -hl;
      if (inBuilding(x + lx * co + lz * s, z - lx * s + lz * co)) return true;
    }
    return false;
  };

  // ---- driving ----
  let mine: (typeof list)[number] | null = null;
  let exitWanted = false, hornCd = 0, bumpCd = 0, tipped = false;
  let plunge = 0; // m/s: drove into deep water this frame; the car stays at the edge, the driver goes in (people)
  const WET = { level: 0, bed: 0 };
  const seat: Seat = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 };
  const focus = new THREE.Vector3();
  const outbox: CarNet[] = [];
  const events: GameEvent[] = [];
  const offers: CarOffer[] = [];
  const P = new THREE.Vector3();
  const seatOf = (c: Car, out: Seat) => {
    const S = SPECS[c.body];
    E.set(c.pitch, c.yaw, c.roll, "YXZ");
    V.set(S.seat[0], S.seat[1], S.seat[2]).applyEuler(E);
    out.x = c.x + V.x;
    out.y = c.y + V.y;
    out.z = c.z + V.z;
    out.yaw = c.yaw;
    out.pitch = c.pitch;
    out.roll = c.roll;
  };
  // where a driver can get out: the kerb side first (off the road), then the other, then behind
  const exitSpot = (c: Car): [number, number] | null => {
    const S = SPECS[c.body], s = Math.sin(c.yaw), co = Math.cos(c.yaw);
    const cand: [number, number][] = [];
    for (const [lx, lz] of [[-(S.W / 2 + 0.55), 0], [S.W / 2 + 0.55, 0], [-(S.W / 2 + 0.55), 0.9], [S.W / 2 + 0.55, 0.9], [0, S.L / 2 + 0.7], [0, -S.L / 2 - 0.7]]) cand.push([c.x + lx * co + lz * s, c.z - lx * s + lz * co]);
    cand.sort((a, b) => +(world.surfaceAt(a[0], a[1]) === "road") - +(world.surfaceAt(b[0], b[1]) === "road"));
    for (const [x, z] of cand) {
      const h = world.heightAt(x, z);
      if (Math.abs(h - c.y) > 0.6 || world.surfaceAt(x, z) === "water" || world.onStairs?.(x, z)) continue;
      P.set(x, h + 0.05, z);
      if (world.collide(P, 0.32, 1.7) && Math.hypot(P.x - x, P.z - z) > 0.05) continue;
      return [x, z];
    }
    return null;
  };
  const getIn = (c: (typeof list)[number]) => {
    mine = c;
    self = c.i;
    fx = 1e9; // in detail at once
    c.driver = "me";
    c.v = 0;
    c.idle = 0;
    exitWanted = false;
    seatOf(c, seat);
    player.seat(seat);
    events.push({ t: "bike", kind: "mount", x: c.x, z: c.z, veh: "skate" });
    if (!tipped) events.push({ t: "toast", icon: "🚗", text: "W / S drive and brake, A / D steer, Space handbrake, E gets out" });
    tipped = true;
    outbox.push({ t: "car", i: c.i, on: true, x: c.x, z: c.z, yaw: c.yaw });
  };
  const park = (c: (typeof list)[number]) => {
    c.driver = null;
    c.brake = c.rev = 0;
    c.v = 0;
    c.steer = 0;
    c.idle = 0;
    c.dirty = true;
  };
  const getOut = (force: boolean): boolean => {
    const c = mine;
    if (!c) return false;
    const spot = exitSpot(c);
    if (!spot && !force) {
      events.push({ t: "toast", text: "No room to open the door here", icon: "🚗" });
      return false;
    }
    mine = null;
    self = -1;
    park(c);
    if (player.seated) player.seat(null);
    if (spot) player.teleport(spot[0], spot[1], c.yaw);
    events.push({ t: "bike", kind: "dismount", x: c.x, z: c.z, veh: "skate" });
    outbox.push({ t: "car", i: c.i, on: false, x: c.x, z: c.z, yaw: c.yaw });
    return true;
  };

  const drive = (c: (typeof list)[number], dt: number, input: InputState, rp: ReadonlyMap<string, RemotePlayer>, people: readonly { x: number; z: number; active?: boolean }[]) => {
    const S = SPECS[c.body];
    let thr = exitWanted ? 0 : Math.max(-1, Math.min(1, input.moveY));
    const steerIn = exitWanted ? 0 : Math.max(-1, Math.min(1, input.moveX));
    const hand = input.jump || exitWanted;
    c.brake = (hand && Math.abs(c.v) > 0.2) || (thr < -0.05 && c.v > 0.2) || (thr > 0.05 && c.v < -0.2) || (Math.abs(c.v) < 0.05 && thr === 0) ? 1 : 0;
    c.rev = c.v < -0.1 && thr < -0.05 ? 1 : 0;
    const off = world.surfaceAt(c.x, c.z) !== "road";
    const top = off ? TOP_OFF : TOP;
    // longitudinal
    let a = 0;
    if (hand) a = -Math.sign(c.v) * BRAKE;
    else if (thr > 0.05) a = c.v < -0.2 ? BRAKE * thr : c.v > top ? -(c.v - top) * 3 : ACC * thr * (1 - 0.55 * Math.max(0, c.v) / top);
    else if (thr < -0.05) a = c.v > 0.2 ? -BRAKE * -thr : c.v < -REV ? (-REV - c.v) * 3 : -ACC * 0.7 * -thr;
    else a = -Math.sign(c.v) * (COAST + (off ? 1.2 : 0));
    a -= 9.8 * Math.sin(c.pitch) * 0.6 * (Math.abs(c.v) > 0.3 || Math.abs(thr) > 0.05 ? 1 : 0);
    const v0 = c.v;
    c.v += a * dt;
    if ((thr === 0 || hand || (thr > 0 && v0 < 0) || (thr < 0 && v0 > 0)) && Math.sign(c.v) !== Math.sign(v0) && v0 !== 0) c.v = 0;
    if (Math.abs(c.v) < 0.05 && Math.abs(thr) < 0.05) c.v = 0;
    // nobody is run over: brake for anyone in the way (people, other players, you leaning on it)
    const dir = c.v >= 0 ? -1 : 1, s = Math.sin(c.yaw), co = Math.cos(c.yaw);
    let room = Infinity;
    const look = (px: number, pz: number) => {
      const dx = px - c.x, dz = pz - c.z;
      if (Math.abs(dx) > 16 || Math.abs(dz) > 16) return;
      const lx = dx * co - dz * s, lz = (dx * s + dz * co) * dir; // + = the way we go (local z is -forward)
      const ahead = lz - S.L / 2;
      if (Math.abs(lx) < S.W / 2 + 0.9 && ahead > -1 && ahead < room) room = Math.max(0, ahead);
    };
    for (const p of people) if (p.active !== false) look(p.x, p.z);
    for (const p of rp.values()) if (p.veh === undefined || p.anim !== "sit") look(p.x, p.z);
    if (room < Infinity) {
      const vmax = Math.sqrt(2 * BRAKE * 0.8 * Math.max(0, room - 1.2));
      if (Math.abs(c.v) > vmax) c.v = Math.sign(c.v) * vmax;
    }
    // steering: less lock the faster you go
    const lock = STEER / (1 + (c.v / 7) ** 2);
    const want = steerIn * lock * -1; // stick right = turn right (yaw decreases)
    const rate = (Math.abs(want) < Math.abs(c.steer) ? 3.2 : 2.2) * dt;
    c.steer += Math.max(-rate, Math.min(rate, want - c.steer));
    // move
    let yaw = c.yaw + (c.v * Math.tan(c.steer) / S.wb) * dt;
    let x = c.x - Math.sin(yaw) * c.v * dt, z = c.z - Math.cos(yaw) * c.v * dt;
    // the ground: no stairs, water or ledges; kerbs bump
    const nh = [0, 0, 0, 0];
    wheelsAt(c, x, z, yaw, nh);
    let blocked = false, rise = 0;
    for (let k = 0; k < 4; k++) {
      const d = nh[k] - c.wy[k];
      if (d > KERB || world.onStairs?.(wx[k], wz[k]) || world.surfaceAt(wx[k], wz[k]) === "water") blocked = true;
      rise = Math.max(rise, d);
    }
    // walls, trunks, poles, parked and other cars: five circles round the body
    let px = 0, pz = 0;
    if (!blocked) {
      const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
      const r0 = S.W / 2, l0 = S.L / 2 - r0;
      for (const [lt, ls, r] of [[l0, 0, r0], [0, 0, r0], [-l0, 0, r0], [S.L / 2 - 0.3, S.W / 2 - 0.3, 0.3], [S.L / 2 - 0.3, -(S.W / 2 - 0.3), 0.3], [-(S.L / 2 - 0.3), S.W / 2 - 0.3, 0.3], [-(S.L / 2 - 0.3), -(S.W / 2 - 0.3), 0.3]]) {
        const cx = x + fx * lt + rx * ls, cz = z + fz * lt + rz * ls;
        P.set(cx, world.heightAt(cx, cz) - 0.3, cz);
        if (world.collide(P, r, 1.9)) {
          px += P.x - cx;
          pz += P.z - cz;
        }
      }
    }
    const push = Math.hypot(px, pz);
    if (blocked || push > 0.004) {
      const hard = Math.abs(c.v);
      if (blocked) {
        if (hard > 3 && c.v > 0 && c === mine) {
          const L = SPECS[c.body].L / 2 + 2.5, fx2 = c.x - Math.sin(c.yaw) * L, fz2 = c.z - Math.cos(c.yaw) * L;
          if (world.swimAt?.(fx2, fz2, world.heightAt(fx2, fz2) + 0.5, WET) && WET.level - WET.bed > 0.45) plunge = hard;
        }
        x = c.x;
        z = c.z;
        c.v = hard > 2 ? -c.v * 0.2 : 0;
      } else {
        x += px;
        z += pz;
        // speed into the wall: lose it, bounce back if hard
        const vn = (-Math.sin(yaw) * c.v * px + -Math.cos(yaw) * c.v * pz) / push;
        if (vn < -0.3) c.v = hard > 4 ? -c.v * 0.25 : c.v * 0.3;
      }
      if (hard > 2.5 && bumpCd <= 0) {
        bumpCd = 0.5;
        events.push({ t: "bike", kind: "crash", x, z, veh: "skate" }, { t: "shake", amount: Math.min(0.8, hard / 12) });
      }
      wheelsAt(c, x, z, yaw, nh);
    }
    // the drawn wall, not only its collider: a corner may not enter a footprint (unless the car was already in one)
    if (!blocked && (x !== c.x || z !== c.z || yaw !== c.yaw) && bodyIn(c, x, z, yaw) && !bodyIn(c, c.x, c.z, c.yaw)) {
      const hard = Math.abs(c.v);
      x = c.x;
      z = c.z;
      yaw = c.yaw;
      c.v = hard > 4 ? -c.v * 0.25 : 0;
      if (hard > 2.5 && bumpCd <= 0) {
        bumpCd = 0.5;
        events.push({ t: "bike", kind: "crash", x, z, veh: "skate" }, { t: "shake", amount: Math.min(0.8, hard / 12) });
      }
      wheelsAt(c, x, z, yaw, nh);
    } else if (rise > 0.07 && bumpCd <= 0 && Math.abs(c.v) > 1) {
      bumpCd = 0.3;
      c.vy += rise * 6;
      c.v *= 0.92;
      events.push({ t: "ride", kind: "bump", veh: "skate", x, z });
    }
    c.x = x;
    c.z = z;
    c.yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
    for (let k = 0; k < 4; k++) c.wy[k] = nh[k];
    c.spin -= (c.v * dt) / S.r;
    settleBody(c, dt, false);
    // horn
    if (input.bell && hornCd <= 0) {
      hornCd = 0.6;
      events.push({ t: "bike", kind: "bell", x: c.x, z: c.z, veh: "scooter" });
    }
  };

  const cars: Cars = {
    list,
    get driving() {
      return mine !== null;
    },
    get speed() {
      return mine ? mine.v : 0;
    },
    focus,
    get yaw() {
      return mine ? mine.yaw : 0;
    },
    offers(canEnter) {
      offers.length = 0;
      if (mine) {
        offers.push({ use: "out", label: Math.abs(mine.v) > 1 ? "Stop and get out" : "Get out", x: seat.x, z: seat.z, bias: 0.01, i: mine.i });
        return offers;
      }
      if (!canEnter || player.riding || player.seated) return offers;
      const ps = player.state;
      for (const c of list) {
        if (c.driver || Math.abs(c.x - ps.x) > 5 || Math.abs(c.z - ps.z) > 5) continue;
        const S = SPECS[c.body], s = Math.sin(c.yaw), co = Math.cos(c.yaw);
        for (const side of [-1, 1]) {
          const lx = side * (S.W / 2 + 0.3), lz = -0.1, x = c.x + lx * co + lz * s, z = c.z - lx * s + lz * co;
          if (Math.hypot(x - ps.x, z - ps.z) > ENTER_R || Math.abs(c.y - ps.y) > 1.2) continue;
          offers.push({ use: "in", label: "Drive car", x, z, bias: 0.9, i: c.i });
        }
      }
      return offers;
    },
    update(dt, input, rp, people, use) {
      events.length = 0;
      hornCd -= dt;
      bumpCd -= dt;
      // the seat was taken from us (teleport, interiors): the car stays where it is
      if (mine && !player.seated) {
        const c = mine;
        mine = null;
        self = -1;
        park(c);
        outbox.push({ t: "car", i: c.i, on: false, x: c.x, z: c.z, yaw: c.yaw });
      }
      if (input.interact && use) {
        if (use.use === "in" && !mine) {
          const c = list[use.i];
          if (c && !c.driver) getIn(c);
        } else if (use.use === "out" && mine) {
          if (Math.abs(mine.v) < 1.5) getOut(false);
          else exitWanted = true;
        }
      }
      if (mine) {
        drive(mine, Math.min(dt, 1 / 30), input, rp, people);
        if (exitWanted && Math.abs(mine.v) < 0.3) {
          exitWanted = false;
          getOut(false);
        }
        if (plunge > 0 && mine) {
          const c = mine, L = SPECS[c.body].L / 2 + 0.4, v = plunge;
          exitWanted = false;
          getOut(true);
          player.throwIn(c.x - Math.sin(c.yaw) * L, c.z - Math.cos(c.yaw) * L, c.yaw, v);
        }
        plunge = 0;
      }
      if (mine) {
        mine.dirty = true;
        seatOf(mine, seat);
        focus.set(mine.x, mine.y, mine.z);
      }
      // cars left somewhere go home after a while (when nobody is near enough to see it)
      for (const c of list) {
        if (c.driver || (c.x === c.home.x && c.z === c.home.z)) continue;
        c.idle += dt;
        if (c.idle > HOME_T && Math.hypot(player.state.x - c.x, player.state.z - c.z) > 60 && Math.hypot(player.state.x - c.home.x, player.state.z - c.home.z) > 60) {
          c.x = c.home.x;
          c.z = c.home.z;
          c.yaw = c.home.yaw;
          c.idle = 0;
          wheelsAt(c, c.x, c.z, c.yaw, c.wy);
          settleBody(c, 0, true);
          c.dirty = true;
        }
      }
      const ps = player.state;
      let any = false, come = false;
      refillT += dt;
      for (const c of list) {
        if (c.dirty && c.slot < 0 && c.lod < 0 && Math.hypot(c.x - ps.x, c.z - ps.z) < NEAR) come = true;
        // a driver coming close (or one in the far set) goes to the detailed set
        if (c.driver !== null && c.slot < 0 && refillT > 1) come = true;
      }
      if (come || Math.hypot(ps.x - fx, ps.z - fz) > REFILL) refill(ps.x, ps.z);
      for (const c of list)
        if (c.dirty) {
          if (!c.driver) {
            wheelsAt(c, c.x, c.z, c.yaw, c.wy);
            if (c !== mine) settleBody(c, 0, true);
          }
          draw(c);
          any = true;
        }
      if (any) flush();
      return events;
    },
    syncRemotes(dt, rp, sit) {
      let any = false;
      for (const c of list) {
        if (!c.driver || c.driver === "me") continue;
        const p = rp.get(c.driver);
        if (!p) {
          // they left: the car stays where it was
          park(c);
          continue;
        }
        if (p.anim !== "sit") continue;
        const S = SPECS[c.body], s = Math.sin(p.yaw), co = Math.cos(p.yaw);
        const x = p.x - (S.seat[0] * co + S.seat[2] * s), z = p.z - (-S.seat[0] * s + S.seat[2] * co);
        const moved = Math.hypot(x - c.x, z - c.z);
        const fwd = (c.x - x) * Math.sin(c.yaw) + (c.z - z) * Math.cos(c.yaw); // + when it went forward
        c.spin -= (moved > 3 ? 0 : Math.sign(fwd) * moved) / S.r;
        const v = moved > 3 || dt <= 0 ? c.sv : (Math.sign(fwd) * moved) / dt;
        const sv = c.sv + (v - c.sv) * Math.min(1, dt * 5);
        c.brake = (sv > 0.3 && (c.sv - sv) / Math.max(dt, 1e-3) > 1.2) || Math.abs(sv) < 0.1 ? 1 : c.brake > 0 && sv < c.sv ? 1 : 0;
        c.rev = sv < -0.3 ? 1 : 0;
        c.sv = sv;
        c.x = x;
        c.z = z;
        c.yaw = p.yaw;
        wheelsAt(c, x, z, c.yaw, c.wy);
        settleBody(c, dt, moved > 3);
        if (c.slot < 0 && c.lod < 0) c.dirty = true;
        else draw(c);
        any = true;
        seatOf(c, rseat);
        sit(c.driver, rseat);
      }
      if (any) flush();
    },
    drain() {
      const o = outbox.slice();
      outbox.length = 0;
      return o;
    },
    apply(from, ev) {
      const c = list[ev.i];
      if (!c || c === mine) return;
      if (ev.on) {
        c.driver = from;
        c.idle = 0;
        fx = 1e9;
      } else {
        if (c.driver && c.driver !== from) return;
        c.driver = null;
        c.x = ev.x;
        c.z = ev.z;
        c.yaw = ev.yaw;
        c.idle = 0;
        c.v = 0;
        c.steer = 0;
        c.dirty = true;
      }
    },
    snapshot() {
      const o: CarNet[] = [];
      for (const c of list) {
        if (c === mine) o.push({ t: "car", i: c.i, on: true, x: c.x, z: c.z, yaw: c.yaw });
        else if (!c.driver && (c.x !== c.home.x || c.z !== c.home.z)) o.push({ t: "car", i: c.i, on: false, x: c.x, z: c.z, yaw: c.yaw });
      }
      return o;
    },
    leave() {
      if (mine) getOut(true);
    },
    dispose() {
      world.setMovers?.(null);
      scene.remove(group);
      for (const g of [geo.body, geo.glass, geo.lod, geo.wheel]) g.dispose();
      mats.body.dispose();
      mats.glass.dispose();
      mats.depth.dispose();
    },
  };
  const rseat: Seat = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 };
  return cars;
}
