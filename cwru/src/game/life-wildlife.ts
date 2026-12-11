// Campus wildlife besides the squirrels: pigeon, sparrow and grackle flocks that peck on lawns and plazas and burst
// into the air when you walk at them, birds and geese passing high overhead, Canada geese and mallards on the water,
// cottontail rabbits on the lawns, fireflies on summer nights and leaves drifting down under the trees in fall.
// Everything is instanced: 7 draw calls in all. No allocations in update().

import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { World } from "./contracts";
import { currentSeason, type Season } from "./render-env";

type WorldWater = World & { waterAt?(x: number, z: number): number };

export interface Wildlife {
  // hours: local time of day; snow: snowing now. Returns how many birds just took off near the player (0 = none).
  update(dt: number, px: number, pz: number, pspeed: number, hours: number, snow: boolean): number;
  // Snowball splash, frisbee landing: birds and rabbits near (x, z) bolt.
  scare(x: number, z: number, r: number): void;
  dispose(): void;
}

// ---- geometry ---------------------------------------------------------------------------------------------------

function paint(g: THREE.BufferGeometry, c: THREE.ColorRepresentation): THREE.BufferGeometry {
  const col = new THREE.Color(c);
  const n = g.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([col.r, col.g, col.b], i * 3);
  g.setAttribute("color", new THREE.BufferAttribute(a, 3));
  g.deleteAttribute("uv");
  return g.index ? g.toNonIndexed() : g;
}
function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = mergeGeometries(parts)!;
  for (const p of parts) p.dispose();
  return g;
}

// A pigeon-sized bird, 0.32 m long, feet at the origin, facing -z. Grey values are tinted per instance.
function birdGeo(): THREE.BufferGeometry {
  const p: THREE.BufferGeometry[] = [];
  const body = new THREE.SphereGeometry(0.07, 10, 7);
  body.scale(0.85, 0.8, 1.6);
  body.rotateX(0.12);
  body.translate(0, 0.1, 0.01);
  p.push(paint(body, 0xd8d8d8));
  const breast = new THREE.SphereGeometry(0.055, 8, 6);
  breast.scale(0.9, 0.9, 1.1);
  breast.translate(0, 0.105, -0.05);
  p.push(paint(breast, 0xffffff));
  const head = new THREE.SphereGeometry(0.038, 8, 6);
  head.translate(0, 0.165, -0.1);
  p.push(paint(head, 0xc4c4c4));
  const beak = new THREE.ConeGeometry(0.009, 0.032, 5);
  beak.rotateX(-Math.PI / 2);
  beak.translate(0, 0.16, -0.148);
  p.push(paint(beak, 0x3a3a3a));
  for (const s of [-1, 1]) {
    const eye = new THREE.SphereGeometry(0.007, 4, 3);
    eye.translate(s * 0.03, 0.172, -0.118);
    p.push(paint(eye, 0x050505));
    const leg = new THREE.BoxGeometry(0.008, 0.06, 0.008);
    leg.translate(s * 0.022, 0.03, 0.0);
    p.push(paint(leg, 0x8a5048));
  }
  const tail = new THREE.BoxGeometry(0.07, 0.012, 0.11);
  tail.rotateX(-0.25);
  tail.translate(0, 0.115, 0.14);
  p.push(paint(tail, 0xa8a8a8));
  return merge(p);
}

// One wing, root at the origin, spanning +x. Instances mirror it for the left wing.
function wingGeo(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.05);
  shape.lineTo(0.12, -0.045);
  shape.lineTo(0.24, 0.0);
  shape.lineTo(0.2, 0.03);
  shape.lineTo(0.0, 0.05);
  const g = new THREE.ShapeGeometry(shape);
  g.rotateX(Math.PI / 2); // lie flat: shape y -> world z
  return paint(g, 0xbdbdbd);
}

function gooseGeo(): THREE.BufferGeometry {
  const p: THREE.BufferGeometry[] = [];
  const body = new THREE.SphereGeometry(0.17, 12, 8);
  body.scale(0.9, 0.7, 1.7);
  body.translate(0, 0.12, 0.02);
  p.push(paint(body, 0x6e5f50));
  const belly = new THREE.SphereGeometry(0.13, 10, 6);
  belly.scale(0.95, 0.6, 1.5);
  belly.translate(0, 0.08, 0.0);
  p.push(paint(belly, 0xcfc6b8));
  const tail = new THREE.ConeGeometry(0.07, 0.14, 6);
  tail.rotateX(Math.PI / 2 + 0.4);
  tail.translate(0, 0.16, 0.3);
  p.push(paint(tail, 0x1a1a1a));
  const neck = new THREE.CylinderGeometry(0.03, 0.045, 0.36, 7);
  neck.rotateX(-0.25);
  neck.translate(0, 0.33, -0.22);
  p.push(paint(neck, 0x111111));
  const head = new THREE.SphereGeometry(0.05, 8, 6);
  head.scale(0.85, 0.9, 1.3);
  head.translate(0, 0.52, -0.27);
  p.push(paint(head, 0x111111));
  const chin = new THREE.SphereGeometry(0.035, 6, 5);
  chin.scale(1.25, 0.8, 1.1);
  chin.translate(0, 0.49, -0.26);
  p.push(paint(chin, 0xf2f0ea));
  const bill = new THREE.ConeGeometry(0.02, 0.07, 6);
  bill.rotateX(-Math.PI / 2);
  bill.translate(0, 0.51, -0.35);
  p.push(paint(bill, 0x151515));
  return merge(p);
}

function mallardGeo(): THREE.BufferGeometry {
  const p: THREE.BufferGeometry[] = [];
  const body = new THREE.SphereGeometry(0.1, 10, 7);
  body.scale(0.9, 0.7, 1.7);
  body.translate(0, 0.07, 0.01);
  p.push(paint(body, 0x9a9488));
  const chest = new THREE.SphereGeometry(0.065, 8, 6);
  chest.translate(0, 0.08, -0.1);
  p.push(paint(chest, 0x6a3d2a));
  const tail = new THREE.ConeGeometry(0.04, 0.08, 6);
  tail.rotateX(Math.PI / 2 + 0.5);
  tail.translate(0, 0.1, 0.18);
  p.push(paint(tail, 0x222222));
  const head = new THREE.SphereGeometry(0.048, 8, 6);
  head.scale(0.85, 0.95, 1.2);
  head.translate(0, 0.19, -0.14);
  p.push(paint(head, 0x1d5a33));
  const ring = new THREE.TorusGeometry(0.035, 0.008, 4, 10);
  ring.rotateX(Math.PI / 2 - 0.3);
  ring.translate(0, 0.14, -0.13);
  p.push(paint(ring, 0xeeeeee));
  const bill = new THREE.BoxGeometry(0.03, 0.012, 0.06);
  bill.translate(0, 0.18, -0.21);
  p.push(paint(bill, 0xd8b23a));
  return merge(p);
}

function rabbitGeo(): THREE.BufferGeometry {
  const p: THREE.BufferGeometry[] = [];
  const body = new THREE.SphereGeometry(0.1, 10, 8);
  body.scale(0.85, 0.85, 1.35);
  body.translate(0, 0.1, 0.03);
  p.push(paint(body, 0x8a7562));
  const head = new THREE.SphereGeometry(0.055, 8, 6);
  head.scale(0.9, 0.95, 1.15);
  head.translate(0, 0.17, -0.1);
  p.push(paint(head, 0x8a7562));
  for (const s of [-1, 1]) {
    const ear = new THREE.SphereGeometry(0.02, 6, 4);
    ear.scale(0.8, 3.6, 0.45);
    ear.rotateZ(s * -0.18);
    ear.translate(s * 0.022, 0.27, -0.085);
    p.push(paint(ear, 0x7d6857));
    const eye = new THREE.SphereGeometry(0.01, 4, 3);
    eye.translate(s * 0.038, 0.185, -0.135);
    p.push(paint(eye, 0x050505));
  }
  const tail = new THREE.SphereGeometry(0.032, 6, 5);
  tail.translate(0, 0.13, 0.17);
  p.push(paint(tail, 0xf4f1ea));
  return merge(p);
}

function glowSprite(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 32;
  const g = c.getContext("2d")!;
  const r = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  r.addColorStop(0, "rgba(255,255,255,1)");
  r.addColorStop(0.25, "rgba(255,255,255,0.6)");
  r.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = r;
  g.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}

// ---- tuning --------------------------------------------------------------------------------------------------------

const FLOCKS = 6, PER = 8; // ground flocks
const NG = FLOCKS * PER;
const SKY_GROUPS = 3, SKY_PER = 5;
const NS = SKY_GROUPS * SKY_PER;
const NB = NG + NS; // all birds share the body + wing meshes
const NGOOSE = 7, NDUCK = 5;
const NR = 6; // rabbits
const NF = 90; // fireflies
const NL = 70; // falling leaves

// species: pigeons on plazas and paths, sparrows and grackles on lawns
const PIGEON = 0, SPARROW = 1, GRACKLE = 2;
const SPECIES_SCALE = [1, 0.55, 0.85];
const SPECIES_TINT = [
  [new THREE.Color("#8e939c"), new THREE.Color("#7d828c"), new THREE.Color("#a3a3a6"), new THREE.Color("#6f6a68")],
  [new THREE.Color("#8a6a4c"), new THREE.Color("#7a5e44"), new THREE.Color("#94765a")],
  [new THREE.Color("#26262c"), new THREE.Color("#1d1f26")],
];

// bird states
const GROUND = 0, WALK = 1, FLY = 2, OFF = 3;

export function createWildlife(group: THREE.Group, world: World): Wildlife {
  const W = world as WorldWater;
  const season: Season = currentSeason();

  // ---- meshes ----
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.9 });
  const wingMat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
  const bGeo = birdGeo(), wGeo = wingGeo(), gGeo = gooseGeo(), dGeo = mallardGeo(), rGeo = rabbitGeo();
  const birds = new THREE.InstancedMesh(bGeo, mat, NB);
  const wings = new THREE.InstancedMesh(wGeo, wingMat, NB * 2);
  const geese = new THREE.InstancedMesh(gGeo, mat, NGOOSE);
  const ducks = new THREE.InstancedMesh(dGeo, mat, NDUCK);
  const rabbits = new THREE.InstancedMesh(rGeo, mat, NR);
  for (const m of [birds, wings, geese, ducks, rabbits]) {
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.frustumCulled = false;
    m.castShadow = m !== wings;
  }
  birds.name = "wild-birds";
  geese.name = "wild-geese";
  rabbits.name = "wild-rabbits";

  // fireflies: one Points cloud, blinking through the color attribute (additive, so black = off)
  const ffPos = new Float32Array(NF * 3), ffCol = new Float32Array(NF * 3);
  const ffGeo = new THREE.BufferGeometry();
  ffGeo.setAttribute("position", new THREE.BufferAttribute(ffPos, 3).setUsage(THREE.DynamicDrawUsage));
  ffGeo.setAttribute("color", new THREE.BufferAttribute(ffCol, 3).setUsage(THREE.DynamicDrawUsage));
  const sprite = glowSprite();
  const ffMat = new THREE.PointsMaterial({ size: 0.34, map: sprite, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  const fireflies = new THREE.Points(ffGeo, ffMat);
  fireflies.frustumCulled = false;
  fireflies.visible = false;

  // falling leaves (fall only)
  const leafGeo = new THREE.PlaneGeometry(0.075, 0.055);
  const leafMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, side: THREE.DoubleSide });
  const leaves = new THREE.InstancedMesh(leafGeo, leafMat, NL);
  leaves.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  leaves.frustumCulled = false;
  leaves.visible = season === "fall";
  const LEAF = [new THREE.Color("#c4561c"), new THREE.Color("#d9902a"), new THREE.Color("#a8321e"), new THREE.Color("#c9a63a"), new THREE.Color("#8a4a22")];
  for (let i = 0; i < NL; i++) leaves.setColorAt(i, LEAF[i % LEAF.length]);

  group.add(birds, wings, geese, ducks, rabbits, fireflies, leaves);

  // ---- scratch ----
  const m4 = new THREE.Matrix4(), wl = new THREE.Matrix4(), mw = new THREE.Matrix4();
  const q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, "YXZ"), v = new THREE.Vector3(), s = new THREE.Vector3();
  const wq = new THREE.Quaternion(), we = new THREE.Euler(0, 0, 0, "YXZ"), wv = new THREE.Vector3(), ws = new THREE.Vector3();
  const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

  const okLawn = (x: number, z: number) => {
    const k = world.surfaceAt(x, z);
    return k === "grass" || k === "snow";
  };
  const okPigeon = (x: number, z: number) => {
    const k = world.surfaceAt(x, z);
    return k === "path" || k === "stone" || k === "grass" || k === "snow";
  };
  const okFor = (sp: number, x: number, z: number) => (sp === PIGEON ? okPigeon(x, z) : okLawn(x, z));
  // Free of buildings: a ray straight down from 6 m must reach the ground, not a roof.
  const down = new THREE.Vector3(0, -1, 0), ro = new THREE.Vector3();
  const open = (x: number, z: number) => {
    const g = world.heightAt(x, z);
    ro.set(x, g + 6, z);
    const d = world.raycast(ro, down, 7);
    return d < 0 || d > 5.8;
  };

  // ---- ground flocks ----
  const fSp = new Uint8Array(FLOCKS), fX = new Float32Array(FLOCKS), fZ = new Float32Array(FLOCKS);
  const fUp = new Uint8Array(FLOCKS); // 1 = flock is in the air
  const bx = new Float32Array(NB), by = new Float32Array(NB), bz = new Float32Array(NB), byaw = new Float32Array(NB);
  const bst = new Uint8Array(NB), bt = new Float32Array(NB), bph = new Float32Array(NB), bgrow = new Float32Array(NB);
  const bpk = new Float32Array(NB); // shown peck pitch (eased)
  // flight: quadratic bezier from (s) through (c) to (e), u in 0..1 over dur
  const sx = new Float32Array(NB), sy = new Float32Array(NB), sz = new Float32Array(NB);
  const cx = new Float32Array(NB), cy = new Float32Array(NB), cz = new Float32Array(NB);
  const ex = new Float32Array(NB), ey = new Float32Array(NB), ez = new Float32Array(NB);
  const bu = new Float32Array(NB), bdur = new Float32Array(NB), bdelay = new Float32Array(NB);
  const wx = new Float32Array(NB), wz = new Float32Array(NB); // walk target
  const bscale = new Float32Array(NB);

  // find a spot for a flock of species sp, r0..r1 from (px,pz), away from (ax,az) if given
  const spotOut = { x: 0, z: 0 };
  const findSpot = (sp: number, px: number, pz: number, r0: number, r1: number, awayA: number | null) => {
    for (let k = 0; k < 24; k++) {
      const a = awayA === null ? Math.random() * Math.PI * 2 : awayA + (Math.random() - 0.5) * (1 + k * 0.12);
      const r = r0 + Math.random() * (r1 - r0);
      const x = px + Math.cos(a) * r, z = pz + Math.sin(a) * r;
      if (okFor(sp, x, z) && open(x, z)) {
        spotOut.x = x;
        spotOut.z = z;
        return true;
      }
    }
    return false;
  };
  const placeFlock = (f: number, x: number, z: number, scaleIn: boolean) => {
    fX[f] = x;
    fZ[f] = z;
    fUp[f] = 0;
    for (let j = 0; j < PER; j++) {
      const i = f * PER + j;
      let bxx = x, bzz = z;
      for (let k = 0; k < 6; k++) {
        const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 2.6;
        bxx = x + Math.cos(a) * r;
        bzz = z + Math.sin(a) * r;
        if (okFor(fSp[f], bxx, bzz)) break;
      }
      bx[i] = bxx;
      bz[i] = bzz;
      by[i] = world.heightAt(bxx, bzz);
      byaw[i] = Math.random() * Math.PI * 2;
      bst[i] = GROUND;
      bt[i] = Math.random() * 2;
      if (scaleIn) bgrow[i] = 0;
    }
  };
  const launchFlock = (f: number, px: number, pz: number) => {
    // land 22-40 m away, roughly away from the player
    const away = Math.atan2(fZ[f] - pz, fX[f] - px);
    let lx: number, lz: number;
    if (findSpot(fSp[f], fX[f], fZ[f], 22, 40, away)) {
      lx = spotOut.x;
      lz = spotOut.z;
    } else {
      lx = fX[f] + Math.cos(away) * 30;
      lz = fZ[f] + Math.sin(away) * 30;
    }
    fUp[f] = 1;
    fX[f] = lx;
    fZ[f] = lz;
    for (let j = 0; j < PER; j++) {
      const i = f * PER + j;
      if (bst[i] === OFF) continue;
      sx[i] = bx[i];
      sy[i] = by[i];
      sz[i] = bz[i];
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 2.6;
      ex[i] = lx + Math.cos(a) * r;
      ez[i] = lz + Math.sin(a) * r;
      ey[i] = world.heightAt(ex[i], ez[i]);
      const h = 7 + Math.random() * 5;
      // control point: steep climb out of the start, so they clear people and benches
      cx[i] = sx[i] + (ex[i] - sx[i]) * 0.3;
      cz[i] = sz[i] + (ez[i] - sz[i]) * 0.3;
      cy[i] = Math.max(sy[i], ey[i]) + h * 2;
      bu[i] = 0;
      bdur[i] = Math.hypot(ex[i] - sx[i], ez[i] - sz[i]) / (7 + Math.random() * 2.5) + 0.8;
      bdelay[i] = Math.random() * 0.35;
      bst[i] = FLY;
    }
  };

  // ---- sky birds: groups that cross the sky in a line or a V ----
  const kX = new Float32Array(SKY_GROUPS), kZ = new Float32Array(SKY_GROUPS), kY = new Float32Array(SKY_GROUPS);
  const kDx = new Float32Array(SKY_GROUPS), kDz = new Float32Array(SKY_GROUPS), kSpd = new Float32Array(SKY_GROUPS);
  const kWait = new Float32Array(SKY_GROUPS), kLeft = new Float32Array(SKY_GROUPS), kKind = new Uint8Array(SKY_GROUPS);
  const GOOSE_SKY = 0, GULL = 1, CROW = 2;
  const migrating = season === "fall" || season === "spring";
  const startPass = (g: number, px: number, pz: number) => {
    const a = Math.random() * Math.PI * 2;
    const off = (Math.random() - 0.5) * 140; // miss the player sideways a bit
    const dirx = Math.cos(a), dirz = Math.sin(a);
    kX[g] = px - dirx * 260 - dirz * off;
    kZ[g] = pz - dirz * 260 + dirx * off;
    kDx[g] = dirx;
    kDz[g] = dirz;
    kKind[g] = migrating && Math.random() < 0.6 ? GOOSE_SKY : Math.random() < 0.55 ? GULL : CROW;
    kY[g] = world.heightAt(px, pz) + (kKind[g] === GOOSE_SKY ? 55 + Math.random() * 40 : 28 + Math.random() * 25);
    kSpd[g] = kKind[g] === GOOSE_SKY ? 13 : 9 + Math.random() * 3;
    kLeft[g] = 520 / kSpd[g];
    const tint = kKind[g] === GOOSE_SKY ? 0x5a5048 : kKind[g] === GULL ? 0xf2f2f0 : 0x1c1c20;
    _c.setHex(tint);
    for (let j = 0; j < SKY_PER; j++) birds.setColorAt(NG + g * SKY_PER + j, _c);
    if (birds.instanceColor) birds.instanceColor.needsUpdate = true;
  };
  const _c = new THREE.Color();

  // ---- waterfowl ----
  const NW = NGOOSE + NDUCK;
  const wfx = new Float32Array(NW), wfz = new Float32Array(NW), wfyaw = new Float32Array(NW), wftx = new Float32Array(NW), wftz = new Float32Array(NW);
  const wft = new Float32Array(NW), wfdive = new Float32Array(NW);
  let pond = -1; // water area index the waterfowl are on
  let pondCheck = 0;
  const waterAreas: number[] = [];
  const pondCx: number[] = [], pondCz: number[] = [];
  world.data.areas.forEach((a, i) => {
    if (a.kind !== "water") return;
    let x = 0, z = 0;
    for (const p of a.poly) { x += p[0]; z += p[1]; }
    waterAreas.push(i);
    pondCx.push(x / a.poly.length);
    pondCz.push(z / a.poly.length);
  });
  const waterY = (x: number, z: number) => (W.waterAt ? W.waterAt(x, z) : world.surfaceAt(x, z) === "water" ? world.heightAt(x, z) : NaN);
  const randomOnPond = (k: number) => {
    const a = world.data.areas[waterAreas[k]];
    let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
    for (const p of a.poly) {
      if (p[0] < minX) minX = p[0];
      if (p[0] > maxX) maxX = p[0];
      if (p[1] < minZ) minZ = p[1];
      if (p[1] > maxZ) maxZ = p[1];
    }
    for (let t = 0; t < 40; t++) {
      const x = minX + Math.random() * (maxX - minX), z = minZ + Math.random() * (maxZ - minZ);
      // keep a little off the bank
      if (!Number.isNaN(waterY(x, z)) && !Number.isNaN(waterY(x + 1.2, z)) && !Number.isNaN(waterY(x - 1.2, z)) && !Number.isNaN(waterY(x, z + 1.2)) && !Number.isNaN(waterY(x, z - 1.2))) {
        spotOut.x = x;
        spotOut.z = z;
        return true;
      }
    }
    return false;
  };

  // ---- rabbits ----
  const rx = new Float32Array(NR), rz = new Float32Array(NR), ry = new Float32Array(NR), ryaw = new Float32Array(NR);
  const rst = new Uint8Array(NR), rt = new Float32Array(NR), rtx = new Float32Array(NR), rtz = new Float32Array(NR), rph = new Float32Array(NR), rgrow = new Float32Array(NR);
  const rhops = new Uint8Array(NR);
  const SIT = 0, HOPR = 1, BOLT = 2;
  const spawnRabbit = (i: number, px: number, pz: number, r0: number, r1: number) => {
    for (let k = 0; k < 16; k++) {
      const a = Math.random() * Math.PI * 2, r = r0 + Math.random() * (r1 - r0);
      const x = px + Math.cos(a) * r, z = pz + Math.sin(a) * r;
      if (okLawn(x, z) && open(x, z)) {
        rx[i] = x;
        rz[i] = z;
        break;
      }
      rx[i] = x;
      rz[i] = z;
    }
    ry[i] = world.heightAt(rx[i], rz[i]);
    ryaw[i] = Math.random() * Math.PI * 2;
    rst[i] = SIT;
    rt[i] = 2 + Math.random() * 6;
    rgrow[i] = 0;
  };

  // ---- fireflies ----
  const ffPh = new Float32Array(NF), ffSpd = new Float32Array(NF), ffVx = new Float32Array(NF), ffVz = new Float32Array(NF), ffBase = new Float32Array(NF);
  let ffOn = false;
  const placeFirefly = (i: number, px: number, pz: number) => {
    let x = px, z = pz;
    for (let k = 0; k < 6; k++) {
      const a = Math.random() * Math.PI * 2, r = 2 + Math.random() * 18;
      x = px + Math.cos(a) * r;
      z = pz + Math.sin(a) * r;
      if (okLawn(x, z)) break;
    }
    ffPos[i * 3] = x;
    ffPos[i * 3 + 2] = z;
    ffBase[i] = 0.4 + Math.random() * 1.8;
    ffPos[i * 3 + 1] = world.heightAt(x, z) + ffBase[i];
    ffPh[i] = Math.random() * 10;
    ffSpd[i] = 0.25 + Math.random() * 0.35;
    const a = Math.random() * Math.PI * 2;
    ffVx[i] = Math.cos(a) * 0.25;
    ffVz[i] = Math.sin(a) * 0.25;
  };

  // ---- leaves ----
  const lx = new Float32Array(NL), ly = new Float32Array(NL), lz = new Float32Array(NL), lph = new Float32Array(NL), lspin = new Float32Array(NL), lg = new Float32Array(NL);
  const near: number[] = []; // broadleaf trees near the player, refreshed every 2 s
  let nearT = 0;
  const trees = world.data.trees;
  const dropLeaf = (i: number, px: number, pz: number) => {
    if (near.length === 0) {
      ly[i] = -1e4; // nothing nearby: park it
      return;
    }
    const T = trees[near[(Math.random() * near.length) | 0]];
    const cr = T.r ?? T.h / 3;
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * cr;
    lx[i] = T.x + Math.cos(a) * r;
    lz[i] = T.z + Math.sin(a) * r;
    lg[i] = world.heightAt(lx[i], lz[i]);
    ly[i] = lg[i] + T.h * (0.45 + Math.random() * 0.45);
    lph[i] = Math.random() * 10;
    lspin[i] = 1 + Math.random() * 3;
    void px;
    void pz;
  };

  let inited = false;
  let clock = 0;
  let flutter = 0; // birds that took off this frame near the player

  const scareAt = (x: number, z: number, r: number, px: number, pz: number) => {
    for (let f = 0; f < FLOCKS; f++) {
      if (fUp[f]) continue;
      if (Math.hypot(fX[f] - x, fZ[f] - z) < r + 2.6) {
        launchFlock(f, px, pz);
        if (Math.hypot(fX[f] - px, fZ[f] - pz) < 60) flutter += PER;
      }
    }
    for (let i = 0; i < NR; i++) {
      if (rst[i] === BOLT) continue;
      if (Math.hypot(rx[i] - x, rz[i] - z) < r + 2) boltRabbit(i, x, z);
    }
  };
  const boltRabbit = (i: number, fromX: number, fromZ: number) => {
    const a = Math.atan2(rz[i] - fromZ, rx[i] - fromX);
    rst[i] = BOLT;
    rhops[i] = 5 + ((Math.random() * 4) | 0);
    nextHop(i, a, 2.2);
  };
  const nextHop = (i: number, a: number, len: number) => {
    rph[i] = 0;
    for (let k = 0; k < 8; k++) {
      const aa = a + (Math.random() - 0.5) * (0.9 + k * 0.6);
      const x = rx[i] + Math.cos(aa) * len, z = rz[i] + Math.sin(aa) * len;
      if (okLawn(x, z) && open(x, z)) {
        rtx[i] = x;
        rtz[i] = z;
        return;
      }
    }
    // boxed in (road, pond or wall all round): stay put rather than hop through it
    rtx[i] = rx[i];
    rtz[i] = rz[i];
  };

  let lastPx = 0, lastPz = 0;
  const self: Wildlife = {
    update(dt, px, pz, pspeed, hours, snow) {
      clock += dt;
      flutter = 0;
      lastPx = px;
      lastPz = pz;
      const day = hours > 5.8 && hours < 20.4;
      const dusk = (hours > 5.5 && hours < 8.5) || (hours > 17.5 && hours < 21.5);

      if (!inited) {
        inited = true;
        for (let f = 0; f < FLOCKS; f++) {
          fSp[f] = f < 2 ? PIGEON : f < 5 ? SPARROW : GRACKLE;
          if (season === "winter" && fSp[f] === GRACKLE) fSp[f] = PIGEON; // grackles leave for the winter
          const ok = findSpot(fSp[f], px, pz, f === 0 ? 10 : 18, f === 0 ? 22 : 70, null);
          placeFlock(f, ok ? spotOut.x : px + 40, ok ? spotOut.z : pz, true);
          const tints = SPECIES_TINT[fSp[f]];
          for (let j = 0; j < PER; j++) {
            const i = f * PER + j;
            birds.setColorAt(i, tints[(Math.random() * tints.length) | 0]);
            bscale[i] = SPECIES_SCALE[fSp[f]] * (0.9 + Math.random() * 0.2);
          }
        }
        for (let g = 0; g < SKY_GROUPS; g++) {
          kWait[g] = 3 + g * 9 + Math.random() * 8;
          kLeft[g] = 0;
          for (let j = 0; j < SKY_PER; j++) {
            bst[NG + g * SKY_PER + j] = OFF;
            bgrow[NG + g * SKY_PER + j] = 1;
          }
        }
        for (let i = 0; i < NR; i++) spawnRabbit(i, px, pz, 15, 70);
        for (let i = 0; i < NF; i++) placeFirefly(i, px, pz);
        for (let i = 0; i < NL; i++) ly[i] = -1e4;
        if (birds.instanceColor) birds.instanceColor.needsUpdate = true;
      }

      // ---------------- ground flocks ----------------
      for (let f = 0; f < FLOCKS; f++) {
        const dF = Math.hypot(fX[f] - px, fZ[f] - pz);
        if (!fUp[f]) {
          // too far: move the flock somewhere near the player, scaled in
          if (dF > 95) {
            if (findSpot(fSp[f], px, pz, 30, 75, null)) placeFlock(f, spotOut.x, spotOut.z, true);
            continue;
          }
          // walk at them (or run near them) and they go
          if (day && (dF < 4.5 || (pspeed > 3.5 && dF < 9))) {
            launchFlock(f, px, pz);
            flutter += PER;
          }
        }
        let flying = 0;
        for (let j = 0; j < PER; j++) {
          const i = f * PER + j;
          // roost at night: shrink away where they stand
          if (!day) bgrow[i] = Math.max(0, bgrow[i] - dt * 0.8);
          else if (bgrow[i] < 1) bgrow[i] = Math.min(1, bgrow[i] + dt * 1.2);
          const sc = bscale[i];
          if (bst[i] === FLY) {
            flying++;
            if (bdelay[i] > 0) {
              bdelay[i] -= dt;
              writeBird(i, bx[i], by[i], bz[i], byaw[i], 0, sc, 0.25, 0);
              continue;
            }
            bu[i] = Math.min(1, bu[i] + dt / bdur[i]);
            // ease out at the end (flare and land)
            const u = bu[i] < 0.8 ? bu[i] : 0.8 + (1 - (1 - (bu[i] - 0.8) / 0.2) ** 2) * 0.2;
            const a = (1 - u) * (1 - u), b = 2 * u * (1 - u), c = u * u;
            const nx = a * sx[i] + b * cx[i] + c * ex[i];
            const ny = a * sy[i] + b * cy[i] + c * ey[i];
            const nz = a * sz[i] + b * cz[i] + c * ez[i];
            const dx = nx - bx[i], dy = ny - by[i], dz = nz - bz[i];
            const hd = Math.hypot(dx, dz);
            if (hd > 1e-4) {
              const want = Math.atan2(-dx, -dz);
              byaw[i] += Math.atan2(Math.sin(want - byaw[i]), Math.cos(want - byaw[i])) * Math.min(1, dt * 10);
            }
            const climb = hd > 1e-4 ? Math.atan2(dy, hd) : 0;
            bx[i] = nx;
            by[i] = ny;
            bz[i] = nz;
            bph[i] += dt * (fSp[f] === SPARROW ? 32 : 20);
            const landing = bu[i] > 0.85;
            const flap = landing ? Math.sin(bph[i] * 1.4) * 0.9 : u > 0.35 && u < 0.7 && Math.sin(clock * 0.7 + i) > 0.2 ? 0.15 : Math.sin(bph[i]) * 1.0;
            writeBird(i, nx, ny, nz, byaw[i], -climb * 0.7, sc, 1, flap);
            if (bu[i] >= 1) {
              bst[i] = GROUND;
              by[i] = ey[i];
              bt[i] = 0.5 + Math.random() * 2;
            }
            continue;
          }
          // on the ground: peck, look around, take a few steps
          if (bst[i] === GROUND) {
            bt[i] -= dt;
            if (bt[i] <= 0) {
              const a = Math.random() * Math.PI * 2, r = 0.3 + Math.random() * 0.9;
              const tx = bx[i] + Math.cos(a) * r, tz = bz[i] + Math.sin(a) * r;
              if (Math.hypot(tx - fX[f], tz - fZ[f]) < 3.5 && okFor(fSp[f], tx, tz)) {
                wx[i] = tx;
                wz[i] = tz;
                bst[i] = WALK;
              }
              bt[i] = 0.8 + Math.random() * 2.5;
            }
          } else if (bst[i] === WALK) {
            const dx = wx[i] - bx[i], dz = wz[i] - bz[i];
            const d = Math.hypot(dx, dz);
            const spd = fSp[f] === SPARROW ? 1.2 : 0.55;
            if (d < 0.03) bst[i] = GROUND;
            else {
              const st = Math.min(d, spd * dt);
              bx[i] += (dx / d) * st;
              bz[i] += (dz / d) * st;
              const want = Math.atan2(-dx, -dz);
              byaw[i] += Math.atan2(Math.sin(want - byaw[i]), Math.cos(want - byaw[i])) * Math.min(1, dt * 9);
              bph[i] += dt * 14;
            }
          }
          by[i] = world.heightAt(bx[i], bz[i]);
          // sparrows hop (little bounces), pigeons bob their heads (a pitch nod)
          const hop = bst[i] === WALK && fSp[f] === SPARROW ? Math.abs(Math.sin(bph[i])) * 0.04 : 0;
          const peckT = bst[i] === GROUND ? (Math.sin(clock * 3.1 + i * 2.3) > 0.2 ? 0.55 : -0.05) : bst[i] === WALK && fSp[f] !== SPARROW ? Math.sin(bph[i]) * 0.12 : 0;
          bpk[i] += (peckT - bpk[i]) * Math.min(1, dt * 10);
          writeBird(i, bx[i], by[i] + hop, bz[i], byaw[i], bpk[i], sc, 0.25, 0);
        }
        if (fUp[f] && flying === 0) fUp[f] = 0;
      }

      // ---------------- sky birds ----------------
      for (let g = 0; g < SKY_GROUPS; g++) {
        const base = NG + g * SKY_PER;
        if (kLeft[g] <= 0) {
          kWait[g] -= dt;
          for (let j = 0; j < SKY_PER; j++) birds.setMatrixAt(base + j, ZERO), hideWings(base + j);
          if (kWait[g] <= 0 && day && !snow) startPass(g, px, pz);
          continue;
        }
        kLeft[g] -= dt;
        if (kLeft[g] <= 0) kWait[g] = 8 + Math.random() * 25;
        kX[g] += kDx[g] * kSpd[g] * dt;
        kZ[g] += kDz[g] * kSpd[g] * dt;
        const yawG = Math.atan2(-kDx[g], -kDz[g]);
        const kind = kKind[g];
        const sc = kind === GOOSE_SKY ? 2.6 : kind === GULL ? 1.6 : 1.25;
        for (let j = 0; j < SKY_PER; j++) {
          const i = base + j;
          // a V for geese, a loose straggle for gulls and crows
          const side = j === 0 ? 0 : j % 2 ? 1 : -1, rank = Math.ceil(j / 2);
          const back = kind === GOOSE_SKY ? rank * 3.2 : j * 4 + Math.sin(clock * 0.3 + j) * 2;
          const lat = kind === GOOSE_SKY ? side * rank * 2.6 : side * (2 + Math.sin(clock * 0.4 + j * 3) * 3);
          const x = kX[g] - kDx[g] * back - kDz[g] * lat;
          const z = kZ[g] - kDz[g] * back + kDx[g] * lat;
          const y = kY[g] + Math.sin(clock * 0.5 + j) * 0.8;
          bph[i] += dt * (kind === GOOSE_SKY ? 6 : kind === GULL ? 5 : 8);
          // gulls glide most of the time; crows and geese row steadily
          const flap = kind === GULL && Math.sin(clock * 0.35 + j) > -0.2 ? 0.08 + Math.sin(clock * 0.9 + j) * 0.05 : Math.sin(bph[i]) * 0.8;
          writeBird(i, x, y, z, yawG, 0, sc, 1, flap);
        }
      }
      birds.instanceMatrix.needsUpdate = true;
      wings.instanceMatrix.needsUpdate = true;

      // ---------------- waterfowl ----------------
      pondCheck -= dt;
      if (pondCheck <= 0) {
        pondCheck = 2;
        let best = -1, bd = 220;
        for (let k = 0; k < waterAreas.length; k++) {
          const d = Math.hypot(pondCx[k] - px, pondCz[k] - pz);
          if (d < bd) { bd = d; best = k; }
        }
        if (best !== pond) {
          pond = best;
          if (pond >= 0) {
            for (let i = 0; i < NW; i++) {
              if (!randomOnPond(pond)) { pond = -1; break; }
              wfx[i] = wftx[i] = spotOut.x;
              wfz[i] = wftz[i] = spotOut.z;
              wfyaw[i] = Math.random() * Math.PI * 2;
              wft[i] = Math.random() * 4;
            }
          }
        }
      }
      geese.visible = ducks.visible = pond >= 0;
      if (pond >= 0) {
        for (let i = 0; i < NW; i++) {
          const goose = i < NGOOSE;
          const dP = Math.hypot(wfx[i] - px, wfz[i] - pz);
          // paddle away from a player standing on the bank
          if (dP < 5 && wft[i] > 0.5) {
            const a = Math.atan2(wfz[i] - pz, wfx[i] - px);
            const tx = wfx[i] + Math.cos(a) * 6, tz = wfz[i] + Math.sin(a) * 6;
            if (!Number.isNaN(waterY(tx, tz))) { wftx[i] = tx; wftz[i] = tz; wft[i] = 0; }
          }
          wft[i] -= dt;
          const dx = wftx[i] - wfx[i], dz = wftz[i] - wfz[i];
          const d = Math.hypot(dx, dz);
          if (d < 0.2 && wft[i] < -3) {
            // pick a new paddle target close by
            const a = Math.random() * Math.PI * 2, r = 2 + Math.random() * 6;
            const tx = wfx[i] + Math.cos(a) * r, tz = wfz[i] + Math.sin(a) * r;
            if (!Number.isNaN(waterY(tx, tz)) && !Number.isNaN(waterY(tx + Math.cos(a), tz + Math.sin(a)))) { wftx[i] = tx; wftz[i] = tz; }
            wft[i] = 2 + Math.random() * 6;
          } else if (d >= 0.2) {
            const spd = (dP < 6 ? 0.9 : 0.35) * (goose ? 1 : 1.2);
            const st = Math.min(d, spd * dt);
            const nx = wfx[i] + (dx / d) * st, nz = wfz[i] + (dz / d) * st;
            if (!Number.isNaN(waterY(nx, nz))) { wfx[i] = nx; wfz[i] = nz; }
            else { wftx[i] = wfx[i]; wftz[i] = wfz[i]; }
            const want = Math.atan2(-dx, -dz);
            wfyaw[i] += Math.atan2(Math.sin(want - wfyaw[i]), Math.cos(want - wfyaw[i])) * Math.min(1, dt * 2.5);
          }
          // ducks tip up to feed now and then
          if (!goose && wfdive[i] <= 0 && Math.random() < dt * 0.05) wfdive[i] = 2.5;
          if (wfdive[i] > 0) wfdive[i] -= dt;
          const tip = wfdive[i] > 0 ? Math.sin(Math.min(1, (2.5 - wfdive[i]) / 0.4) * Math.PI * 0.5) * Math.min(1, wfdive[i] / 0.4) * 1.9 : 0;
          const wy = waterY(wfx[i], wfz[i]);
          const y = (Number.isNaN(wy) ? world.heightAt(wfx[i], wfz[i]) : wy) - (goose ? 0.07 : 0.045) + Math.sin(clock * 1.7 + i) * 0.008;
          e.set(tip, wfyaw[i], Math.sin(clock * 1.3 + i * 2) * 0.03);
          q.setFromEuler(e);
          v.set(wfx[i], y, wfz[i]);
          const gs = goose ? 1 : 1;
          s.set(gs, gs, gs);
          m4.compose(v, q, s);
          if (goose) geese.setMatrixAt(i, m4);
          else ducks.setMatrixAt(i - NGOOSE, m4);
        }
        geese.instanceMatrix.needsUpdate = true;
        ducks.instanceMatrix.needsUpdate = true;
      }

      // ---------------- rabbits ----------------
      for (let i = 0; i < NR; i++) {
        const dp = Math.hypot(rx[i] - px, rz[i] - pz);
        if (dp > 95) {
          spawnRabbit(i, px, pz, 35, 75);
          continue;
        }
        // shy in the middle of the day, out at dawn and dusk: midday rabbits sit tight under cover (hidden)
        const want = dusk ? 1 : i < 2 ? 1 : 0;
        rgrow[i] += (want - rgrow[i]) * Math.min(1, dt * 0.6);
        if (rst[i] !== BOLT && dp < (pspeed > 3 ? 9 : 5.5)) boltRabbit(i, px, pz);
        if (rst[i] === SIT) {
          rt[i] -= dt;
          if (rt[i] <= 0) {
            rst[i] = HOPR;
            rhops[i] = 1 + ((Math.random() * 3) | 0);
            nextHop(i, Math.random() * Math.PI * 2, 0.6);
          }
        } else {
          const bolt = rst[i] === BOLT;
          const dx = rtx[i] - rx[i], dz = rtz[i] - rz[i];
          const d = Math.hypot(dx, dz);
          const spd = bolt ? 7 : 1.6;
          if (d < 0.02) {
            if (--rhops[i] > 0) nextHop(i, bolt ? Math.atan2(rz[i] - pz, rx[i] - px) : Math.atan2(-Math.cos(ryaw[i]), -Math.sin(ryaw[i])), bolt ? 2.2 : 0.6);
            else {
              rst[i] = SIT;
              rt[i] = 2 + Math.random() * 7;
            }
          } else {
            const st = Math.min(d, spd * dt);
            rx[i] += (dx / d) * st;
            rz[i] += (dz / d) * st;
            rph[i] += st / (bolt ? 2.2 : 0.6);
            const w = Math.atan2(-dx, -dz);
            ryaw[i] += Math.atan2(Math.sin(w - ryaw[i]), Math.cos(w - ryaw[i])) * Math.min(1, dt * 14);
          }
        }
        const g = world.heightAt(rx[i], rz[i]);
        const moving = rst[i] !== SIT;
        const arc = moving ? Math.sin(Math.min(1, rph[i]) * Math.PI) * (rst[i] === BOLT ? 0.28 : 0.1) : 0;
        ry[i] = g + arc;
        const nib = rst[i] === SIT ? Math.max(0, Math.sin(clock * 1.3 + i * 4)) * 0.18 : -0.15 * arc * 6;
        e.set(-nib, ryaw[i], 0);
        q.setFromEuler(e);
        v.set(rx[i], ry[i], rz[i]);
        const gs = rgrow[i] * rgrow[i] * (3 - 2 * rgrow[i]);
        s.set(gs, gs, gs * (moving ? 1.12 : 1));
        m4.compose(v, q, s);
        rabbits.setMatrixAt(i, m4);
      }
      rabbits.instanceMatrix.needsUpdate = true;

      // ---------------- fireflies: summer nights ----------------
      const ffWant = (season === "summer" || season === "spring") && (hours > 20.6 || hours < 4.5) && !snow;
      if (ffWant !== ffOn) {
        ffOn = ffWant;
        fireflies.visible = ffOn;
        if (ffOn) for (let i = 0; i < NF; i++) placeFirefly(i, px, pz);
      }
      if (ffOn) {
        for (let i = 0; i < NF; i++) {
          const o = i * 3;
          if (Math.hypot(ffPos[o] - px, ffPos[o + 2] - pz) > 32) placeFirefly(i, px, pz);
          ffPh[i] += dt * ffSpd[i];
          ffPos[o] += (ffVx[i] + Math.sin(clock * 0.7 + i) * 0.15) * dt;
          ffPos[o + 2] += (ffVz[i] + Math.cos(clock * 0.6 + i * 1.3) * 0.15) * dt;
          ffPos[o + 1] = world.heightAt(ffPos[o], ffPos[o + 2]) + ffBase[i] + Math.sin(clock * 0.8 + i) * 0.25;
          // a slow pulse, dark most of the cycle: real fireflies flash about once every few seconds
          const p = ffPh[i] % 1;
          const b = p < 0.3 ? Math.sin((p / 0.3) * Math.PI) * 1.6 : 0;
          ffCol[o] = 0.85 * b;
          ffCol[o + 1] = 1.0 * b;
          ffCol[o + 2] = 0.25 * b;
        }
        ffGeo.attributes.position.needsUpdate = true;
        ffGeo.attributes.color.needsUpdate = true;
      }

      // ---------------- leaves: fall ----------------
      if (leaves.visible) {
        nearT -= dt;
        if (nearT <= 0) {
          nearT = 2;
          near.length = 0;
          for (let k = 0; k < trees.length && near.length < 40; k++) {
            const T = trees[k];
            if (T.kind !== "deciduous") continue;
            if (Math.abs(T.x - px) < 28 && Math.abs(T.z - pz) < 28) near.push(k);
          }
        }
        const wind = 0.4 + Math.sin(clock * 0.21) * 0.3;
        for (let i = 0; i < NL; i++) {
          if (ly[i] < lg[i] - 1 || Math.abs(lx[i] - px) > 32 || Math.abs(lz[i] - pz) > 32) {
            // stagger the restart so they do not all fall in one wave
            if (Math.random() < dt * 0.6) dropLeaf(i, px, pz);
            leaves.setMatrixAt(i, ZERO);
            continue;
          }
          if (ly[i] <= lg[i] + 0.01) {
            // resting on the grass for a while, then gone
            ly[i] -= dt * 0.08;
            if (ly[i] < lg[i] - 0.01) ly[i] = lg[i] - 2;
          } else {
            lph[i] += dt * lspin[i];
            ly[i] = Math.max(lg[i] + 0.01, ly[i] - dt * (0.55 + Math.sin(lph[i] * 2) * 0.25));
            lx[i] += (Math.sin(lph[i]) * 0.45 + wind) * dt;
            lz[i] += Math.cos(lph[i] * 0.8) * 0.35 * dt;
          }
          const resting = ly[i] <= lg[i] + 0.01;
          e.set(resting ? -Math.PI / 2 : Math.sin(lph[i] * 1.7) * 1.2, lph[i] * 0.9, resting ? 0 : Math.cos(lph[i] * 1.3) * 1.2);
          q.setFromEuler(e);
          v.set(lx[i], Math.max(ly[i], lg[i] + 0.012), lz[i]);
          s.set(1, 1, 1);
          m4.compose(v, q, s);
          leaves.setMatrixAt(i, m4);
        }
        leaves.instanceMatrix.needsUpdate = true;
      }

      return flutter;
    },
    scare(x, z, r) {
      scareAt(x, z, r, lastPx, lastPz);
    },
    dispose() {
      group.remove(birds, wings, geese, ducks, rabbits, fireflies, leaves);
      for (const m of [birds, wings, geese, ducks, rabbits, leaves]) m.dispose();
      for (const g of [bGeo, wGeo, gGeo, dGeo, rGeo, ffGeo, leafGeo]) g.dispose();
      for (const m of [mat, wingMat, ffMat, leafMat]) m.dispose();
      sprite.dispose();
    },
  };

  // Body + both wings for bird i. pitch > 0 = nose down. fold: 0.25 = folded along the body, 1 = spread.
  function writeBird(i: number, x: number, y: number, z: number, yawv: number, pitchv: number, sc: number, spread: number, flap: number) {
    const gs = bgrow[i] * bgrow[i] * (3 - 2 * bgrow[i]) * sc;
    if (gs < 0.001) {
      birds.setMatrixAt(i, ZERO);
      hideWings(i);
      return;
    }
    e.set(-pitchv, yawv, 0);
    q.setFromEuler(e);
    v.set(x, y, z);
    s.set(gs, gs, gs);
    m4.compose(v, q, s);
    birds.setMatrixAt(i, m4);
    for (let k = 0; k < 2; k++) {
      const side = k === 0 ? 1 : -1;
      // folded wings lie back along the flanks; spread wings stand out and beat
      const fold = spread < 0.5 ? -1.45 : 0;
      we.set(0, fold * side, (spread < 0.5 ? -0.25 : flap) * side, "YXZ");
      wq.setFromEuler(we);
      wv.set(side * 0.035, 0.125, spread < 0.5 ? -0.02 : -0.03);
      ws.set(side * (spread < 0.5 ? 0.62 : 1), 1, 1);
      wl.compose(wv, wq, ws);
      mw.multiplyMatrices(m4, wl);
      wings.setMatrixAt(i * 2 + k, mw);
    }
  }
  function hideWings(i: number) {
    wings.setMatrixAt(i * 2, ZERO);
    wings.setMatrixAt(i * 2 + 1, ZERO);
  }

  // start hidden until the first update places everything
  for (let i = 0; i < NB; i++) {
    birds.setMatrixAt(i, ZERO);
    hideWings(i);
  }
  for (let i = 0; i < NGOOSE; i++) geese.setMatrixAt(i, ZERO);
  for (let i = 0; i < NDUCK; i++) ducks.setMatrixAt(i, ZERO);
  for (let i = 0; i < NR; i++) rabbits.setMatrixAt(i, ZERO);
  for (let i = 0; i < NL; i++) leaves.setMatrixAt(i, ZERO);
  return self;
}
