// E-scooter and skateboard meshes (the bike lives in life-bike.ts). Low-poly, vertex-colored, no brands: a bright
// rental-lime scooter with white trim (easy to spot in a dock across a quad), a navy-bottomed maple deck with cream
// wheels for the board.
// Vehicle space = the rider's avatar root: origin on the ground under the rider, -z forward. The geometry matches
// the scoot / skate poses in avatar-anim.ts (SCOOT, SKATE_G).

import * as THREE from "three";
import type { Vehicle } from "./contracts";
import { SCOOT, SKATE_G } from "./avatar-anim";
import { Kit } from "./world-kit";
import { createBikeMesh } from "./life-bike";

/** A ridable mesh. root sits on the ground under the rider and yaws; lean rolls it around the travel axis. */
export interface VehicleMesh {
  readonly root: THREE.Group;
  readonly kind: Exclude<Vehicle, "none">;
  /** stand: parked on its kickstand. pitch: nose up (rad), the skateboard's ollie. slope: nose up with the ground (rad). */
  set(x: number, y: number, z: number, yaw: number, lean: number, stand: boolean, pitch?: number, slope?: number): void;
  spin(dist: number): void; // meters rolled since last call (+ forward)
  dispose(): void;
}

const NAVY = "#003071", BLACK = "#1b1d21", BLUE = "#1c8ad6", LIGHT = "#a6d2e6", WHITE = "#e9edf2", GRAY = "#9aa2ac", DARK = "#24272c", TIRE = "#141619";
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

// E-scooter ------------------------------------------------------------------------------------------------------
const SC_WR = 0.1; // wheel radius
const SC_REAR = 0.36, SC_FRONT = -0.58;
const SC_HEAD = v(0, 0.3, -0.53); // bottom of the stem (fork crown)
const SC_TOP = v(0, SCOOT.barY - 0.04, SCOOT.barZ - 0.02); // top of the stem, under the bar

function scooterBody(k: Kit, stand: boolean) {
  const top = SCOOT.deckY;
  // (black with blue, like the ones the city lets out; no logo)
  // deck: dark grip top on a black shell, blue side stripes
  k.box(0.16, 0.05, 0.76, 0, top - 0.03, -0.04, BLACK);
  k.box(0.14, 0.008, 0.7, 0, top - 0.002, -0.04, DARK);
  k.box(0.004, 0.018, 0.6, -0.081, top - 0.03, -0.04, BLUE);
  k.box(0.004, 0.018, 0.6, 0.081, top - 0.03, -0.04, BLUE);
  // rear fender + tail light
  k.box(0.09, 0.012, 0.2, 0, SC_WR * 2 + 0.025, SC_REAR + 0.02, DARK, 0, -0.25);
  k.box(0.06, 0.025, 0.012, 0, SC_WR * 2 + 0.01, SC_REAR + 0.12, "#ff2b1c");
  // neck from the deck nose up to the stem foot
  k.limb(v(0, top - 0.03, -0.4), SC_HEAD, 0.04, 0.035, 8, BLUE);
  // fork down to the front axle
  k.limb(SC_HEAD, v(0.045, SC_WR, SC_FRONT), 0.012, 0.012, 5, GRAY);
  k.limb(SC_HEAD, v(-0.045, SC_WR, SC_FRONT), 0.012, 0.012, 5, GRAY);
  k.box(0.13, 0.018, 0.12, 0, SC_WR * 2 + 0.03, SC_FRONT + 0.01, DARK, 0, 0.3); // front fender
  // stem: black tube with a blue band, small display and headlight
  k.limb(SC_HEAD, SC_TOP, 0.024, 0.022, 8, BLACK);
  k.limb(v(0, 0.55, SC_HEAD.z + (SC_TOP.z - SC_HEAD.z) * ((0.55 - SC_HEAD.y) / (SC_TOP.y - SC_HEAD.y))), v(0, 0.63, SC_HEAD.z + (SC_TOP.z - SC_HEAD.z) * ((0.63 - SC_HEAD.y) / (SC_TOP.y - SC_HEAD.y))), 0.027, 0.027, 8, BLUE);
  k.box(0.07, 0.07, 0.03, 0, 0.82, SC_HEAD.z + (SC_TOP.z - SC_HEAD.z) * ((0.82 - SC_HEAD.y) / (SC_TOP.y - SC_HEAD.y)) - 0.03, "#fff6d8");
  k.box(0.1, 0.025, 0.07, 0, SC_TOP.y + 0.01, SC_TOP.z - 0.005, NAVY); // display pod
  k.box(0.06, 0.004, 0.04, 0, SC_TOP.y + 0.024, SC_TOP.z - 0.005, LIGHT);
  // T-bar with grips
  const by = SCOOT.barY - 0.015, bz = SCOOT.barZ;
  k.limb(v(-0.28, by, bz), v(0.28, by, bz), 0.014, 0.014, 6, GRAY);
  k.limb(v(-0.29, by, bz), v(-0.19, by, bz), 0.02, 0.02, 6, DARK);
  k.limb(v(0.19, by, bz), v(0.29, by, bz), 0.02, 0.02, 6, DARK);
  k.box(0.03, 0.012, 0.05, 0.17, by + 0.01, bz + 0.03, GRAY); // brake lever
  if (stand) k.limb(v(-0.075, top - 0.05, 0.05), v(-0.2, 0.024, 0.13), 0.01, 0.01, 4, GRAY);
}
/** A wheel around (0, y, z) (the origin for the spinning wheel mesh). */
function scooterWheel(k: Kit, y = 0, z = 0) {
  const t = new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(0, y, z);
  k.add(new THREE.CylinderGeometry(SC_WR, SC_WR, 0.05, 14), TIRE, t);
  k.add(new THREE.CylinderGeometry(SC_WR * 0.55, SC_WR * 0.55, 0.054, 10), GRAY, t.clone());
  k.box(0.056, SC_WR * 1.1, 0.012, 0, y, z, "#5b626b"); // hub spoke: shows the wheel turning
}

/** One docked e-scooter (on its kickstand) for instancing. */
export function scooterKitGeo(): THREE.BufferGeometry {
  const k = new Kit();
  scooterBody(k, true);
  // wheels built in place (Kit.add recolors a whole geometry, so a pre-built wheel would come out one color)
  for (const z of [SC_REAR, SC_FRONT]) scooterWheel(k, SC_WR, z);
  return k.build();
}

// Skateboard ------------------------------------------------------------------------------------------------------
const SK_WR = 0.028;
const SK_TRUCK = 0.24;
const SK_DECK_T = 0.022;

function skateDeck(k: Kit) {
  const top = SKATE_G.deckY - 0.004; // grip tape on top
  const y = top - SK_DECK_T / 2;
  // middle: maple ply edge, black grip on top, navy bottom with a light-blue stripe
  k.box(0.21, SK_DECK_T, 0.6, 0, y, 0, "#c99a62");
  k.box(0.205, 0.005, 0.6, 0, top + 0.002, 0, "#1d1f22");
  k.box(0.2, 0.003, 0.6, 0, y - SK_DECK_T / 2 - 0.001, 0, NAVY);
  k.box(0.05, 0.004, 0.5, 0, y - SK_DECK_T / 2 - 0.002, 0, LIGHT);
  // kicktails, nose (-z) and tail (+z), tipped up
  for (const s of [-1, 1]) {
    const a = 0.33 * s; // rotX: + tips the -z end up
    const zc = s * (0.3 + 0.065 * Math.cos(0.33)), yc = y + 0.065 * Math.sin(0.33);
    k.box(0.2, SK_DECK_T, 0.13, 0, yc, zc, "#c99a62", 0, -a);
    k.box(0.195, 0.005, 0.13, 0, yc + SK_DECK_T / 2 + 0.002, zc, "#1d1f22", 0, -a);
    k.box(0.19, 0.003, 0.13, 0, yc - SK_DECK_T / 2 - 0.001, zc, NAVY, 0, -a);
  }
  // trucks: baseplate, hanger, axle
  const under = y - SK_DECK_T / 2;
  for (const z of [-SK_TRUCK, SK_TRUCK]) {
    k.box(0.06, 0.012, 0.08, 0, under - 0.006, z, GRAY);
    k.box(0.05, 0.03, 0.04, 0, under - 0.025, z, "#b8bfc7");
    k.limb(v(-0.11, SK_WR, z), v(0.11, SK_WR, z), 0.007, 0.007, 5, GRAY);
    k.box(0.17, 0.018, 0.026, 0, SK_WR + 0.008, z, "#b8bfc7");
  }
}
function skateWheels(k: Kit, z: number) {
  const t = new THREE.Matrix4();
  for (const x of [-0.095, 0.095]) {
    t.makeRotationZ(Math.PI / 2).setPosition(x, 0, 0);
    k.add(new THREE.CylinderGeometry(SK_WR, SK_WR, 0.034, 10), "#f2e7c9", t.clone());
    k.box(0.036, SK_WR * 0.9, 0.006, x, 0, 0, "#cdbf99");
  }
  void z;
}

// Meshes -------------------------------------------------------------------------------------------------------------
type Shared = { mat: THREE.Material; geo: Record<string, THREE.BufferGeometry>; refs: number };
let shared: Shared | null = null;
function acquire(): Shared {
  if (!shared) {
    const sc = new Kit();
    scooterBody(sc, false);
    const st = new Kit();
    scooterBody(st, true);
    const sw = new Kit();
    scooterWheel(sw);
    const sk = new Kit();
    skateDeck(sk);
    const kw = new Kit();
    skateWheels(kw, 0);
    shared = {
      mat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.15 }),
      geo: { scooter: sc.build(), scooterStand: st.build(), scooterWheel: sw.build(), skate: sk.build(), skateWheels: kw.build() },
      refs: 0,
    };
  }
  shared.refs++;
  return shared;
}
function release() {
  if (!shared || --shared.refs > 0) return;
  for (const g of Object.values(shared.geo)) g.dispose();
  shared.mat.dispose();
  shared = null;
}

function mk(g: THREE.BufferGeometry, m: THREE.Material) {
  const mesh = new THREE.Mesh(g, m);
  mesh.castShadow = true;
  return mesh;
}

export function createScooterMesh(): VehicleMesh {
  const s = acquire();
  const root = new THREE.Group();
  root.name = "scooter";
  const leanG = new THREE.Group();
  root.add(leanG);
  const body = mk(s.geo.scooter, s.mat);
  const bodyStand = mk(s.geo.scooterStand, s.mat);
  bodyStand.visible = false;
  leanG.add(body, bodyStand);
  const wheels: THREE.Mesh[] = [];
  for (const z of [SC_REAR, SC_FRONT]) {
    const w = mk(s.geo.scooterWheel, s.mat);
    w.position.set(0, SC_WR, z);
    leanG.add(w);
    wheels.push(w);
  }
  let ang = 0, disposed = false;
  return {
    root,
    kind: "scooter",
    set(x, y, z, yaw, lean, stand, _pitch = 0, slope = 0) {
      // lying on its side: rest it on the bar end, not through the ground
      root.position.set(x, y + (Math.abs(lean) > 1 ? 0.07 : 0), z);
      root.rotation.set(slope, yaw, 0, "YXZ");
      leanG.rotation.z = lean;
      body.visible = !stand;
      bodyStand.visible = stand;
    },
    spin(d) {
      ang -= d / SC_WR;
      if (ang < -1e4 || ang > 1e4) ang %= Math.PI * 2;
      for (const w of wheels) w.rotation.x = ang;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      root.removeFromParent();
      release();
    },
  };
}

export function createSkateMesh(): VehicleMesh {
  const s = acquire();
  const root = new THREE.Group();
  root.name = "skateboard";
  const leanG = new THREE.Group();
  const pitchG = new THREE.Group();
  root.add(pitchG);
  pitchG.add(leanG);
  leanG.add(mk(s.geo.skate, s.mat));
  const wheels: THREE.Mesh[] = [];
  for (const z of [-SK_TRUCK, SK_TRUCK]) {
    const w = mk(s.geo.skateWheels, s.mat);
    w.position.set(0, SK_WR, z);
    pitchG.add(w);
    wheels.push(w);
  }
  let ang = 0, disposed = false;
  return {
    root,
    kind: "skate",
    set(x, y, z, yaw, lean, _stand, pitch = 0, slope = 0) {
      root.position.set(x, y, z);
      root.rotation.set(slope, yaw, 0, "YXZ");
      leanG.rotation.z = lean * 0.6; // the deck tilts on its trucks, less than the rider leans; the wheels stay flat
      // pitch around the tail wheels (pop) or the nose wheels (landing nose-first), so the board never sinks
      // rotate about the ground contact o = (0, 0, oz): p' = R p + (o - R o)
      const oz = pitch >= 0 ? SK_TRUCK : -SK_TRUCK;
      pitchG.rotation.x = pitch;
      pitchG.position.set(0, oz * Math.sin(pitch), oz - oz * Math.cos(pitch));
    },
    spin(d) {
      ang -= d / SK_WR;
      if (ang < -1e4 || ang > 1e4) ang %= Math.PI * 2;
      for (const w of wheels) w.rotation.x = ang;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      root.removeFromParent();
      release();
    },
  };
}

export function createVehicleMesh(kind: Exclude<Vehicle, "none">): VehicleMesh {
  if (kind === "scooter") return createScooterMesh();
  if (kind === "skate") return createSkateMesh();
  const b = createBikeMesh();
  return {
    root: b.root,
    kind: "bike",
    set: (x, y, z, yaw, lean, stand, _pitch, slope) => b.set(x, y, z, yaw, lean, stand, slope),
    spin: (d) => b.spin(d),
    dispose: () => b.dispose(),
  };
}
