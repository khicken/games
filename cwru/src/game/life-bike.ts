// Rides: E gets on what is in front of you (docked, parked, yours) and gets off again; holding E with nothing around
// calls your bike (it rolls in beside you and you hop on) or drops your skateboard (see interact.ts). Q rings the bell.
// The riding physics live in player.ts (with the collision code); this module owns the bike meshes,
// the summon / park / mount rules, and the bikes under remote riders (net state flag `bike`).
// Low-poly three.js geometry, CWRU blue frame. Geometry and materials are shared by every bike.

import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { GameEvent, InputState, RemotePlayer, Vehicle, World } from "./contracts";
import { RIDE_SPECS, type PlayerX } from "./player";
import { createVehicleMesh, type VehicleMesh } from "./life-vehicles";
import { settle, standLean, wheelStance } from "./life-wheels";
import { createRacks, type RackNear, type Racks } from "./life-racks";
import { Kit } from "./world-kit";

// Bike frame, in bike space: origin on the ground under the saddle, -z forward (the rider's avatar root sits here).
const WHEEL_R = 0.34;
const REAR_Z = 0.3;
const FRONT_Z = -0.76;
const BB = new THREE.Vector3(0, 0.3, -0.13); // bottom bracket (pedals)
const SEAT = new THREE.Vector3(0, 0.86, 0.02); // top of the seat tube
const HEAD_T = new THREE.Vector3(0, 0.93, -0.62);
const HEAD_B = new THREE.Vector3(0, 0.7, -0.67);
// The ride pose (avatar-anim) puts the hips on the saddle at ~0.95 m and the hands on the bars ~1.1 m, 0.45 m forward.
export const BIKE_SEAT_H = 0.95;
export const BIKE_BARS = { y: 1.1, fwd: 0.45 };

const MOUNT_R = 2.6; // m: E gets on a parked ride this close
const SUMMON_FROM = 9; // m behind you
const ROLL_T = 1.0; // s rolling in
const FALLEN_LEAN = 1.2;
const DESPAWN_D = 160; // a parked bike this far away vanishes after a while
const DESPAWN_T = 30;

type Mats = { frame: THREE.Material; accent: THREE.Material; metal: THREE.Material; dark: THREE.Material; tire: THREE.Material; red: THREE.Material; lamp: THREE.Material };
type Geos = { frame: THREE.BufferGeometry; accent: THREE.BufferGeometry; metal: THREE.BufferGeometry; dark: THREE.BufferGeometry; tire: THREE.BufferGeometry; rim: THREE.BufferGeometry; crank: THREE.BufferGeometry; stand: THREE.BufferGeometry; red: THREE.BufferGeometry; lamp: THREE.BufferGeometry };

let shared: { m: Mats; g: Geos; refs: number } | null = null;

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _q = new THREE.Quaternion();

function tube(a: THREE.Vector3, b: THREE.Vector3, r: number, seg = 6): THREE.BufferGeometry {
  _a.subVectors(b, a);
  const len = _a.length();
  const g = new THREE.CylinderGeometry(r, r, len, seg, 1);
  _q.setFromUnitVectors(_up, _a.normalize());
  g.applyQuaternion(_q);
  _b.addVectors(a, b).multiplyScalar(0.5);
  g.translate(_b.x, _b.y, _b.z);
  return g;
}
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);

function build(): { m: Mats; g: Geos } {
  const m: Mats = {
    frame: new THREE.MeshStandardMaterial({ color: "#003071", roughness: 0.35, metalness: 0.45 }),
    accent: new THREE.MeshStandardMaterial({ color: "#a6d2e6", roughness: 0.5, metalness: 0.1 }),
    metal: new THREE.MeshStandardMaterial({ color: "#c3c9d0", roughness: 0.3, metalness: 0.85 }),
    dark: new THREE.MeshStandardMaterial({ color: "#1c1f26", roughness: 0.75 }),
    tire: new THREE.MeshStandardMaterial({ color: "#16181c", roughness: 0.95 }),
    red: new THREE.MeshStandardMaterial({ color: "#ff2b1c", emissive: "#ff2b1c", emissiveIntensity: 1.4 }),
    lamp: new THREE.MeshStandardMaterial({ color: "#fff6d8", emissive: "#fff2c4", emissiveIntensity: 1.6 }),
  };
  const rearL = v(-0.065, WHEEL_R, REAR_Z), rearR = v(0.065, WHEEL_R, REAR_Z);
  const frontL = v(-0.05, WHEEL_R, FRONT_Z), frontR = v(0.05, WHEEL_R, FRONT_Z);
  const frame = mergeGeometries([
    tube(BB, SEAT, 0.024), // seat tube
    tube(SEAT, HEAD_T, 0.022), // top tube
    tube(BB, HEAD_B, 0.028), // down tube
    tube(HEAD_B, HEAD_T, 0.032), // head tube
    tube(BB, rearL, 0.014), tube(BB, rearR, 0.014), // chain stays
    tube(SEAT, rearL, 0.013), tube(SEAT, rearR, 0.013), // seat stays
  ])!;
  const accent = mergeGeometries([
    // fenders: thin arcs over each wheel, CWRU light blue
    new THREE.TorusGeometry(WHEEL_R + 0.05, 0.022, 4, 12, Math.PI * 0.75).rotateY(Math.PI / 2).rotateX(Math.PI * 0.125).translate(0, WHEEL_R, REAR_Z),
    new THREE.TorusGeometry(WHEEL_R + 0.05, 0.022, 4, 10, Math.PI * 0.55).rotateY(Math.PI / 2).rotateX(Math.PI * 0.3).translate(0, WHEEL_R, FRONT_Z),
  ])!;
  const metal = mergeGeometries([
    tube(HEAD_B, frontL, 0.014), tube(HEAD_B, frontR, 0.014), // fork
    tube(HEAD_T, v(0, 1.05, -0.5), 0.018), // stem
    tube(v(-0.27, BIKE_BARS.y - 0.02, -BIKE_BARS.fwd), v(0.27, BIKE_BARS.y - 0.02, -BIKE_BARS.fwd), 0.014), // bars
    tube(v(0, 1.05, -0.5), v(0, BIKE_BARS.y - 0.02, -BIKE_BARS.fwd), 0.016),
    tube(SEAT, v(0, 0.93, 0.035), 0.013), // seat post
    new THREE.CylinderGeometry(0.03, 0.03, 0.03, 10).rotateZ(Math.PI / 2).translate(0.08, 1.0, -0.47), // bell
  ])!;
  const dark = mergeGeometries([
    box(0.13, 0.05, 0.27, 0, BIKE_SEAT_H - 0.02, 0.04), // saddle
    tube(v(-0.3, BIKE_BARS.y - 0.02, -BIKE_BARS.fwd), v(-0.2, BIKE_BARS.y - 0.02, -BIKE_BARS.fwd), 0.02), // grips
    tube(v(0.2, BIKE_BARS.y - 0.02, -BIKE_BARS.fwd), v(0.3, BIKE_BARS.y - 0.02, -BIKE_BARS.fwd), 0.02),
    box(0.1, 0.12, 0.05, 0, 0.78, -0.72), // headlight housing
  ])!;
  const tire = new THREE.TorusGeometry(WHEEL_R - 0.028, 0.028, 6, 28).rotateY(Math.PI / 2);
  // rim + 6 spokes + hub, spun around x as one mesh per wheel
  const spokes: THREE.BufferGeometry[] = [new THREE.TorusGeometry(WHEEL_R - 0.062, 0.012, 4, 28).rotateY(Math.PI / 2), new THREE.CylinderGeometry(0.03, 0.03, 0.09, 8).rotateZ(Math.PI / 2)];
  for (let i = 0; i < 3; i++) spokes.push(new THREE.BoxGeometry(0.008, (WHEEL_R - 0.05) * 2, 0.008).rotateX((i / 3) * Math.PI));
  const rim = mergeGeometries(spokes)!;
  // crank: chainring + two arms + pedals, spun around x at the bottom bracket
  const crank = mergeGeometries([
    new THREE.CylinderGeometry(0.09, 0.09, 0.012, 14).rotateZ(Math.PI / 2).translate(0.05, 0, 0),
    box(0.016, 0.17, 0.025, 0.08, -0.085, 0), box(0.016, 0.17, 0.025, -0.08, 0.085, 0),
    box(0.09, 0.02, 0.06, 0.12, -0.17, 0), box(0.09, 0.02, 0.06, -0.12, 0.17, 0),
  ])!;
  const stand = tube(v(-0.04, 0.3, 0.0), v(-0.2, 0.034, 0.08), 0.012);
  const red = box(0.06, 0.04, 0.02, 0, 0.62, REAR_Z + 0.22);
  const lamp = box(0.07, 0.07, 0.02, 0, 0.78, -0.75);
  return { m, g: { frame, accent, metal, dark, tire, rim, crank, stand, red, lamp } };
}

/** One parked bike (upright, no stand) as a single vertex-colored geometry, for the instanced bikes in the racks. */
export function bikeKitGeo(): THREE.BufferGeometry {
  const { m, g } = build();
  const col = (mat: THREE.Material) => (mat as THREE.MeshStandardMaterial).color;
  const k = new Kit();
  const mt = new THREE.Matrix4();
  k.add(g.frame.clone(), col(m.frame));
  k.add(g.accent.clone(), col(m.accent));
  k.add(g.metal.clone(), col(m.metal));
  k.add(g.dark.clone(), col(m.dark));
  k.add(g.red.clone(), col(m.red));
  k.add(g.lamp.clone(), col(m.lamp));
  for (const z of [REAR_Z, FRONT_Z]) {
    k.add(g.tire.clone(), col(m.tire), mt.makeTranslation(0, WHEEL_R, z));
    k.add(g.rim.clone(), col(m.metal), mt.makeTranslation(0, WHEEL_R, z));
  }
  k.add(g.crank.clone(), col(m.metal), mt.makeTranslation(BB.x, BB.y, BB.z));
  for (const x of Object.values(g)) x.dispose();
  for (const x of Object.values(m)) x.dispose();
  return k.build();
}

function acquire() {
  if (!shared) shared = { ...build(), refs: 0 };
  shared.refs++;
  return shared;
}
function release() {
  if (!shared || --shared.refs > 0) return;
  for (const g of Object.values(shared.g)) g.dispose();
  for (const m of Object.values(shared.m)) m.dispose();
  shared = null;
}

/** One bike mesh. root sits on the ground under the saddle and yaws; lean rolls the frame around the tire contact line. */
export interface BikeMesh {
  readonly root: THREE.Group;
  set(x: number, y: number, z: number, yaw: number, lean: number, stand: boolean, slope?: number): void;
  spin(dist: number): void; // meters rolled since last call (+ forward)
  dispose(): void;
}

export function createBikeMesh(): BikeMesh {
  const s = acquire();
  const root = new THREE.Group();
  root.name = "bike";
  const leanG = new THREE.Group();
  root.add(leanG);
  const mk = (g: THREE.BufferGeometry, mat: THREE.Material) => {
    const mesh = new THREE.Mesh(g, mat);
    mesh.castShadow = true;
    return mesh;
  };
  leanG.add(mk(s.g.frame, s.m.frame), mk(s.g.accent, s.m.accent), mk(s.g.metal, s.m.metal), mk(s.g.dark, s.m.dark), mk(s.g.red, s.m.red), mk(s.g.lamp, s.m.lamp));
  const wheels: THREE.Group[] = [];
  for (const z of [REAR_Z, FRONT_Z]) {
    const w = new THREE.Group();
    w.position.set(0, WHEEL_R, z);
    w.add(mk(s.g.tire, s.m.tire), mk(s.g.rim, s.m.metal));
    leanG.add(w);
    wheels.push(w);
  }
  const crank = mk(s.g.crank, s.m.metal);
  crank.position.copy(BB);
  leanG.add(crank);
  const stand = mk(s.g.stand, s.m.metal);
  leanG.add(stand);
  let ang = 0;
  let disposed = false;
  return {
    root,
    set(x, y, z, yaw, lean, st, slope = 0) {
      // lying on its side: rest it on the pedal and bar end, not through the ground
      root.position.set(x, y + (Math.abs(lean) > 1 ? 0.05 : 0), z);
      root.rotation.set(slope, yaw, 0, "YXZ");
      leanG.rotation.z = lean;
      stand.visible = st;
      if (Math.abs(lean) > 1) crank.rotation.x = Math.PI / 2; // (or a pedal goes into the ground)
    },
    spin(dist) {
      ang -= dist / WHEEL_R;
      if (ang < -1e4 || ang > 1e4) ang %= Math.PI * 2;
      for (const w of wheels) w.rotation.x = ang;
      crank.rotation.x = ang * 0.42;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      root.removeFromParent();
      release();
    },
  };
}

export interface BikeHud {
  riding: boolean;
  parkedNear: boolean;
  speed: number;
  kind: Vehicle;
  /** On foot: the nearest rack / dock with something to ride, within NEAR_HINT m (for the "Scooter dock 14 m" hint). */
  near: { kind: "bike" | "scooter"; name: string; x: number; z: number; dist: number; free: number; other: number } | null; // other: scooters beside a bike rack, or bikes beside scooters
}

export interface Bikes {
  readonly group: THREE.Group;
  readonly racks: Racks;
  /** What E could do with a ride here: on foot up to two (a rack, your parked one), riding one (dock or get off). */
  offers(): readonly RideOffer[];
  /** Local vehicle. Reads input.bike / board / bell / interact (E: does what `use` says). */
  update(dt: number, input: InputState, blocked: boolean, use?: RideUse): GameEvent[];
  /** Put the ridden vehicle exactly under the rider as drawn. Call after player.update: before it, the vehicle trails a
   *  frame (12 cm at 7 m/s) behind. */
  pose(): void;
  /** Vehicles under remote riders (by their net `veh`); lean comes from their turn rate. setRoll leans and lifts the rider with it. */
  syncRemotes(dt: number, rp: ReadonlyMap<string, RemotePlayer>, setRoll: (id: string, roll: number, pitch: number, dy: number) => void): void;
  hud(): BikeHud;
  dispose(): void;
}

export type RideUse = "rack" | "own" | "dock" | "off";
export interface RideOffer { use: RideUse; label: string; x: number; z: number; bias: number }

type Kind = Exclude<Vehicle, "none">;
const RACK_R = 2.4; // m: E takes / docks this close to a rack slot
const RACK_CD = 0.45; // s after a take / dock before E works the rack again (a double tap must not undo it)
const E_BUFFER = 0.4; // s: E pressed mid-hop at a rack takes one on landing
const NEAR_HINT = 45; // m: show the "Scooter dock 14 m" hint this close
const ABANDON_T = 45; // s: a rack vehicle left lying around goes back to its rack
const NAMES: Record<Kind, string> = { bike: "bike", scooter: "scooter", skate: "skateboard" };

export function createBikes(scene: THREE.Scene, world: World, player: PlayerX): Bikes {
  const group = new THREE.Group();
  group.name = "bikes";
  scene.add(group);
  const racks = createRacks(scene, world);
  let mine: VehicleMesh | null = null;
  let kind: Kind | null = null;
  let src: { rack: number; slot: number } | null = null; // where a rack vehicle came from
  const ev: GameEvent[] = [];

  type Mode = "none" | "rolling" | "parked" | "ridden";
  let mode: Mode = "none";
  let bx = 0, by = 0, bz = 0, byaw = 0, blean = 0, bpitch = 0;
  let fromX = 0, fromZ = 0, rollT = 0, rollMax = ROLL_T;
  let farT = 0, idleT = 0;
  let lastX = 0, lastZ = 0;
  let brakeCd = 0, bellCd = 0;
  let rackCd = 0, eBuf = 0;
  let wasBraking = false;
  let justOff = false; // just got off it and have not moved or turned yet: anything else in reach gets E first
  let offPX = 0, offPZ = 0, offYaw = 0;
  const probe = new THREE.Vector3();
  // Ground under a vehicle near the player: the floor at about the player's height (a terrace, a plaza, steps), not
  // the terrain under it, so a bike that rolls up to you on a raised floor stands on it.
  const groundAt = (x: number, z: number) => {
    const t = world.heightAt(x, z);
    return Math.max(t, world.floorAt(x, z, Math.max(t, player.state.y) + 0.3, 0.25));
  };
  const remoteBikes = new Map<string, { mesh: VehicleMesh; x: number; z: number; yaw: number; lean: number; dy: number; pitch: number }>();

  const open = (x: number, z: number) => {
    probe.set(x, world.heightAt(x, z) + 0.1, z);
    if (world.collide(probe, 0.5, 1.5)) return false;
    const s = world.surfaceAt(x, z);
    return s !== "water";
  };
  const useMesh = (k: Kind) => {
    if (mine && mine.kind === k) return mine;
    mine?.dispose();
    mine = createVehicleMesh(k);
    group.add(mine.root);
    return mine;
  };
  const hide = () => {
    if (mine) mine.root.visible = false;
  };
  /** The current vehicle goes away: a rack vehicle back to its slot, a summoned bike / board just vanishes. */
  const vanish = () => {
    if (src) racks.restore(src.rack, src.slot);
    src = null;
    kind = null;
    mode = "none";
    hide();
  };

  const summon = () => {
    const P = player.state;
    const fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw);
    const rx = Math.cos(P.yaw), rz = -Math.sin(P.yaw);
    // target: just left of you, facing the way you face
    let tx = P.x - rx * 0.9, tz = P.z - rz * 0.9;
    if (!open(tx, tz)) {
      tx = P.x + rx * 0.9;
      tz = P.z + rz * 0.9;
      if (!open(tx, tz)) {
        tx = P.x;
        tz = P.z;
      }
    }
    // it rolls in from behind (or from the side if a wall is there)
    let sx = tx - fx * SUMMON_FROM, sz = tz - fz * SUMMON_FROM;
    for (const k of [1, -1, 0.5, -0.5]) {
      if (open(sx, sz)) break;
      sx = tx - fx * SUMMON_FROM * 0.5 + rx * SUMMON_FROM * k;
      sz = tz - fz * SUMMON_FROM * 0.5 + rz * SUMMON_FROM * k;
    }
    const inSight = kind === "bike" && mode === "parked" && Math.hypot(bx - P.x, bz - P.z) < 45;
    if (inSight) {
      // your parked bike is in sight: it rolls over from where it is
      sx = bx;
      sz = bz;
    } else {
      vanish();
      kind = "bike";
    }
    useMesh("bike").root.visible = true;
    fromX = sx;
    fromZ = sz;
    bx = sx;
    bz = sz;
    by = groundAt(sx, sz);
    byaw = Math.atan2(-(tx - sx), -(tz - sz));
    bpitch = 0;
    rollT = 0;
    rollMax = Math.min(2.2, Math.max(0.7, Math.hypot(tx - sx, tz - sz) / 9));
    mode = "rolling";
    ev.push({ t: "bike", kind: "summon", x: sx, z: sz, veh: "bike" });
  };

  const mount = () => {
    if (!kind) return;
    const P = player.state;
    // hop on: the rider stands / sits where the vehicle stands, at its height (without y, teleport drops to the
    // terrain: through a raised floor, then out of whatever is built on it)
    player.teleport(bx, bz, byaw, by);
    player.ride(true, byaw, kind);
    useMesh(kind).root.visible = true;
    mode = "ridden";
    idleT = 0;
    lastX = P.x;
    lastZ = P.z;
    ev.push({ t: "bike", kind: "mount", x: bx, z: bz, veh: kind });
  };

  const getOff = (fallen: boolean) => {
    const P = player.state;
    bx = P.x;
    by = P.y;
    bz = P.z;
    byaw = P.yaw;
    bpitch = 0;
    blean = kind === "skate" || !kind ? 0 : fallen ? FALLEN_LEAN : standLean(world, kind, bx, P.y, bz, byaw);
    if (player.riding) player.ride(false);
    by = world.heightAt(bx, bz) > by - 0.3 ? Math.max(world.heightAt(bx, bz), Math.min(by, world.floorAt(bx, bz, by + 0.2, 0.3))) : by;
    mode = "parked";
    justOff = true;
    offPX = player.state.x;
    offPZ = player.state.z;
    offYaw = player.state.yaw;
    farT = 0;
    idleT = 0;
    if (!fallen) ev.push({ t: "bike", kind: "dismount", x: bx, z: bz, veh: kind ?? "bike" });
  };

  const canAct = () => {
    const P = player.state;
    return P.stunned <= 0 && P.grounded && !player.crawling;
  };
  // Getting onto a vehicle that stands right there (rack slot, parked): crouching is fine, you stand up onto it.
  const canMount = () => {
    const P = player.state;
    return P.stunned <= 0 && P.grounded;
  };
  /** Something of yours parked right here that E gets back on. */
  const remountable = () => {
    const P = player.state;
    return mode === "parked" && !!kind && Math.hypot(bx - P.x, bz - P.z) < MOUNT_R;
  };

  /** Rack action E would do now: dock what you ride, or take one out. */
  const rackAction = (): { act: "dock" | "take"; near: RackNear } | null => {
    const P = player.state;
    if (mode === "ridden") {
      if (!src || (kind !== "bike" && kind !== "scooter")) return null;
      const near = racks.nearest(P.x, P.z, RACK_R + 0.6, kind);
      return near && near.open > 0 ? { act: "dock", near } : null;
    }
    const near = racks.nearest(P.x, P.z, RACK_R);
    return near && near.free > 0 ? { act: "take", near } : null;
  };

  const take = (near: RackNear) => {
    const P = player.state;
    const r = near.rack;
    // whatever you had goes away (rack vehicles go home)
    if (mode !== "none") vanish();
    const s = racks.take(r.i, P.x, P.z);
    if (s === null) return;
    rackCd = RACK_CD;
    const sl = r.slots[s];
    // wheel it out of the slot and turn it around, facing away from the rack
    const ox = Math.sin(sl.yaw), oz = Math.cos(sl.yaw);
    let x = sl.x + ox * 1.3, z = sl.z + oz * 1.3;
    if (!open(x, z)) (x = sl.x + ox * 0.7), (z = sl.z + oz * 0.7);
    kind = r.kind;
    src = { rack: r.i, slot: s };
    bx = x;
    bz = z;
    by = world.heightAt(x, z);
    byaw = sl.yaw + Math.PI;
    useMesh(kind);
    ev.push({ t: "ride", kind: "take", veh: kind, x, z });
    mount();
  };

  const dock = (near: RackNear) => {
    const P = player.state;
    const s = racks.dock(near.rack.i, P.x, P.z);
    if (s === null) return;
    rackCd = RACK_CD;
    const k = kind ?? "bike";
    if (player.riding) player.ride(false);
    // step back from the rack a little so you are not inside the parked vehicle
    const sl = near.rack.slots[s];
    const ox = Math.sin(sl.yaw), oz = Math.cos(sl.yaw);
    player.teleport(sl.x + ox * 1.1, sl.z + oz * 1.1, sl.yaw);
    src = null;
    kind = null;
    mode = "none";
    hide();
    ev.push({ t: "ride", kind: "dock", veh: k, x: sl.x, z: sl.z });
  };

  const board = () => {
    const P = player.state;
    if (mode !== "none") vanish();
    kind = "skate";
    src = null;
    bx = P.x;
    bz = P.z;
    by = P.y;
    byaw = P.yaw;
    useMesh("skate");
    ev.push({ t: "ride", kind: "board", veh: "skate", x: P.x, z: P.z });
    mount();
  };

  // E offers (reused objects; rebuilt on every offers() call)
  const offRack: RideOffer = { use: "rack", label: "", x: 0, z: 0, bias: 1 };
  const offOwn: RideOffer = { use: "own", label: "", x: 0, z: 0, bias: 1 };
  const offList: RideOffer[] = [];
  const offers = (): readonly RideOffer[] => {
    offList.length = 0;
    const P = player.state;
    const ra = rackAction();
    if (mode === "ridden") {
      offOwn.use = ra ? "dock" : "off";
      offOwn.label = ra ? `Dock ${NAMES[ra.near.rack.kind]}` : kind === "skate" ? "Pick up board" : "Get off";
      offOwn.x = P.x;
      offOwn.z = P.z;
      offOwn.bias = 1;
      offList.push(offOwn);
      return offList;
    }
    if (ra) {
      // the vehicle you would get: the closest one standing in the rack
      const r = ra.near.rack;
      let bd = Infinity;
      for (let i = 0; i < r.slots.length; i++) {
        if (!r.full[i]) continue;
        const d = Math.hypot(r.slots[i].x - P.x, r.slots[i].z - P.z);
        if (d < bd) (bd = d), (offRack.x = r.slots[i].x), (offRack.z = r.slots[i].z);
      }
      offRack.label = `Ride ${NAMES[r.kind]}`;
      offList.push(offRack);
    }
    if (remountable() && kind) {
      offOwn.use = "own";
      offOwn.label = `Ride ${NAMES[kind]}`;
      offOwn.x = bx;
      offOwn.z = bz;
      offOwn.bias = justOff ? 1.8 : 1;
      offList.push(offOwn);
    }
    return offList;
  };

  /** Step off the board and pick it up. */
  const pickUp = () => {
    const P = player.state;
    player.ride(false);
    ev.push({ t: "ride", kind: "pickup", veh: "skate", x: P.x, z: P.z });
    vanish();
  };

  return {
    group,
    racks,
    offers,
    update(dt, input, blocked, use) {
      ev.length = 0;
      const P = player.state;
      brakeCd -= dt;
      bellCd -= dt;
      rackCd -= dt;
      eBuf -= dt;
      racks.update(dt);

      // thrown off (crash, knocked by a snowball or a jab): it falls over where it was
      if (mode === "ridden" && !player.riding) getOff(true);

      if (justOff && (mode !== "parked" || Math.hypot(offPX - P.x, offPZ - P.z) > 0.8 || Math.cos(offYaw - P.yaw) < 0.4)) justOff = false;
      if (input.interact && !blocked && rackCd > 0 && (mode === "ridden" || rackAction())) {
        input.interact = false; // a double tap right after a take / dock: ignore, do not undo it or hop off
      } else if (input.interact && !blocked) {
        const ra = use === "own" ? null : rackAction();
        if (ra) {
          input.interact = false;
          if (ra.act === "dock") dock(ra.near);
          else if (canMount()) take(ra.near);
          else if (P.stunned <= 0) eBuf = E_BUFFER; // mid-hop: take one on landing
        } else if (mode === "ridden") {
          input.interact = false; // E gets off
          if (kind === "skate") pickUp();
          else getOff(false);
        } else if (remountable() && canMount()) {
          input.interact = false;
          if (Math.abs(blean) > 1 || kind === "skate") byaw = P.yaw;
          mount();
        }
      } else if (eBuf > 0 && !blocked && mode !== "ridden" && canMount()) {
        eBuf = 0;
        const ra = rackAction();
        if (ra?.act === "take") take(ra.near);
      }
      if (input.bike && !blocked) {
        if (mode === "ridden" && kind === "bike") getOff(false);
        else if (mode === "ridden") {
          getOff(false);
          if (canAct()) summon();
        } else if (canAct()) {
          if (mode === "parked" && kind === "bike" && Math.hypot(bx - P.x, bz - P.z) < MOUNT_R) {
            // stand it up first if it fell
            byaw = Math.abs(blean) > 1 ? P.yaw : byaw;
            mount();
          } else if (mode !== "rolling") summon();
        }
      }
      if (input.board && !blocked) {
        if (mode === "ridden" && kind === "skate") {
          pickUp();
        } else if (mode === "ridden") {
          getOff(false);
          vanish();
          if (canAct()) board();
        } else if (canAct()) {
          if (mode === "parked" && kind === "skate" && Math.hypot(bx - P.x, bz - P.z) < MOUNT_R) mount();
          else board();
        }
      }
      if (input.bell && bellCd <= 0 && kind !== "skate" && (mode === "ridden" || (mode === "parked" && kind === "bike" && Math.hypot(bx - P.x, bz - P.z) < MOUNT_R))) {
        bellCd = 0.35;
        ev.push({ t: "bike", kind: "bell", x: P.x, z: P.z, veh: kind ?? "bike" });
      }

      if (mode === "rolling" && mine) {
        rollT += dt;
        const k = Math.min(1, rollT / rollMax);
        // ease out: fast in, settles beside you
        const e = 1 - (1 - k) * (1 - k);
        // aim beside the player, even if they keep walking
        const rx = Math.cos(P.yaw), rz = -Math.sin(P.yaw);
        const tx = P.x - rx * 0.9, tz = P.z - rz * 0.9;
        const nx = fromX + (tx - fromX) * e, nz = fromZ + (tz - fromZ) * e;
        const d = Math.hypot(nx - bx, nz - bz);
        if (d > 0.02) byaw = Math.atan2(-(nx - bx), -(nz - bz));
        mine.spin(d);
        bx = nx;
        bz = nz;
        by = groundAt(bx, bz);
        blean = Math.sin(rollT * 9) * 0.05 * (1 - k);
        if (k >= 1) {
          byaw = P.yaw;
          if (Math.hypot(bx - P.x, bz - P.z) < MOUNT_R && P.stunned <= 0 && P.grounded && !blocked) mount();
          else {
            blean = standLean(world, "bike", bx, by, bz, byaw);
            mode = "parked";
          }
        }
      } else if (mode === "ridden" && mine) {
        const d = Math.hypot(P.x - lastX, P.z - lastZ);
        const B = player.bike;
        mine.spin(B.v >= 0 ? d : -d);
        bx = P.x;
        by = P.y;
        bz = P.z;
        byaw = P.yaw;
        blean = B.lean;
        // skateboard ollie: tail pops, nose rises, levels out before the landing
        const air = kind === "skate" && !B.grounded ? B.airT : 0;
        const goal = air > 0 ? 0.34 * Math.sin(Math.PI * Math.min(1, air / 0.5)) : 0;
        bpitch += (goal - bpitch) * (1 - Math.exp(-dt * 22));
        if (kind !== "skate") {
          const br = B.braking && B.v > 4;
          if (br && !wasBraking && brakeCd <= 0) {
            brakeCd = 0.8;
            ev.push({ t: "bike", kind: "brake", x: P.x, z: P.z, veh: kind ?? "bike" });
          }
          wasBraking = br;
        }
      } else if (mode === "parked") {
        const far = Math.hypot(bx - P.x, bz - P.z);
        farT = far > (kind === "skate" ? 40 : src ? 120 : DESPAWN_D) ? farT + dt : 0;
        idleT += dt;
        if (farT > (src ? 8 : kind === "skate" ? 10 : DESPAWN_T) || (src && idleT > ABANDON_T && far > 6)) vanish();
      }
      lastX = P.x;
      lastZ = P.z;
      if (mode !== "none" && mode !== "ridden" && mine) {
        const w = wheelStance(world, mine.kind, bx, by, bz, byaw);
        mine.set(bx, by + w.dy, bz, byaw, blean, mode === "parked" && kind !== "skate", bpitch, w.pitch);
      }
      return ev;
    },
    pose() {
      if (mode !== "ridden" || !mine) return;
      const A = player.avatar.root;
      mine.set(A.position.x, A.position.y, A.position.z, player.state.yaw, player.bike.lean, false, bpitch, A.rotation.x);
    },
    syncRemotes(dt, rp, setRoll) {
      for (const [id, r] of remoteBikes) {
        const p = rp.get(id);
        if (!p || !p.veh || p.veh === "none" || p.veh !== r.mesh.kind) {
          r.mesh.dispose();
          remoteBikes.delete(id);
          setRoll(id, 0, 0, 0);
        }
      }
      for (const p of rp.values()) {
        const k = p.veh;
        if (!k || k === "none") continue;
        let r = remoteBikes.get(p.id);
        if (!r) {
          r = { mesh: createVehicleMesh(k), x: p.x, z: p.z, yaw: p.yaw, lean: 0, dy: 0, pitch: 0 };
          group.add(r.mesh.root);
          remoteBikes.set(p.id, r);
        }
        const S = RIDE_SPECS[k];
        const dyaw = Math.atan2(Math.sin(p.yaw - r.yaw), Math.cos(p.yaw - r.yaw));
        const rate = dt > 0 ? dyaw / dt : 0;
        const goal = Math.max(-S.leanMax, Math.min(S.leanMax, rate * p.speed * S.leanK));
        r.lean += (goal - r.lean) * (1 - Math.exp(-dt * 6));
        const d = Math.hypot(p.x - r.x, p.z - r.z);
        const fwd = -Math.sin(p.yaw) * (p.x - r.x) - Math.cos(p.yaw) * (p.z - r.z);
        r.mesh.spin(fwd >= 0 ? d : -d);
        r.x = p.x;
        r.z = p.z;
        r.yaw = p.yaw;
        const up = k === "skate" ? p.y - world.heightAt(p.x, p.z) : 0;
        // wheels on the ground (unless it is in the air), like your own
        const w = wheelStance(world, k, p.x, p.y, p.z, p.yaw);
        const down = Math.abs(w.dy) < 0.2;
        const e = 1 - Math.exp(-dt * 12);
        r.dy += ((down ? w.dy : 0) - r.dy) * e;
        r.pitch += ((down ? w.pitch : 0) - r.pitch) * e;
        if (down) {
          const s = settle(k, r.dy, r.pitch, w);
          r.dy = s.dy;
          r.pitch = s.pitch;
        }
        r.mesh.set(p.x, p.y + r.dy, p.z, p.yaw, r.lean, false, up > 0.1 ? Math.min(0.3, up * 0.8) : 0, r.pitch);
        setRoll(p.id, r.lean, r.pitch, r.dy);
      }
    },
    hud() {
      const P = player.state;
      let near: BikeHud["near"] = null;
      if (mode !== "ridden") {
        const n = racks.nearestStocked(P.x, P.z, NEAR_HINT);
        if (n) {
          // scooters park beside the bike racks: count what stands there of the other kind too
          let other = 0;
          for (const r of racks.list)
            if (r.kind !== n.rack.kind && Math.abs(r.x - n.rack.x) < 15 && Math.abs(r.z - n.rack.z) < 15) for (const f of r.full) if (f) other++;
          near = { kind: n.rack.kind, name: n.rack.name, x: n.rack.x, z: n.rack.z, dist: n.d, free: n.free, other };
        }
      }
      return {
        riding: mode === "ridden",
        parkedNear: mode === "parked" && Math.hypot(bx - P.x, bz - P.z) < MOUNT_R,
        speed: mode === "ridden" ? Math.abs(player.bike.v) : 0,
        kind: kind ?? "none",
        near,
      };
    },
    dispose() {
      mine?.dispose();
      for (const r of remoteBikes.values()) r.mesh.dispose();
      remoteBikes.clear();
      racks.dispose();
      scene.remove(group);
    },
  };
}
