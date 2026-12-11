// Campus life: fearless gray and black squirrels. Two InstancedMeshes (body, tail) = 2 draw calls for all of them.
// They forage on grass, hop, flee up trees from runners, and approach a player who stands still. E feeds one.
//
// Rules that keep them from glitching (each one was a real bug; scripts/squirrel-probe.mjs checks them):
// - Every move has a way to end: positions are doubles, "arrived" has slack, and a move that is blocked or takes too
//   long gives up. (With 32-bit positions a squirrel used to stop a hair short of its target and hop on the spot for ever.)
// - The hop is driven by distance covered, so a squirrel that is not moving cannot bounce.
// - Feet sit on world.floorAt and the body tilts about the feet that are down, so no pose digs into the ground.
// - On a trunk the body is built from the trunk's own directions (belly to the bark), and it stops head-height above the
//   ground on the way down.

import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { World } from "./contracts";

const N = 34;
const SIZE = 1.15; // a touch over life size, so they stand clear of the lawn's 10 cm blades
const FORAGE = 0, HOP = 1, FLEE = 2, CLIMB = 3, UP = 4, DESCEND = 5, APPROACH = 6, BEG = 7, EAT = 8;

export interface Squirrels {
  readonly count: number;
  readonly x: ArrayLike<number>;
  readonly y: ArrayLike<number>;
  readonly z: ArrayLike<number>;
  // ctx: player position, horizontal speed, and whether the player is a food holder (peanuts unlocked)
  update(dt: number, px: number, pz: number, pspeed: number, food: boolean): void;
  nearestFeedable(px: number, pz: number, maxD: number): number; // index or -1
  nearest(px: number, pz: number): number; // index of nearest on the ground (for quest marker)
  feed(i: number, px: number, pz: number): void;
  scare(x: number, z: number, r: number): void; // snowball splash etc.
  dispose(): void;
}

function colorGeo(g: THREE.BufferGeometry, c: number): THREE.BufferGeometry {
  const n = g.attributes.position.count;
  const col = new Float32Array(n * 3).fill(c);
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.deleteAttribute("uv");
  return g.index ? g.toNonIndexed() : g;
}

function bodyGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const body = new THREE.SphereGeometry(0.075, 10, 8);
  body.scale(0.85, 0.8, 1.45);
  body.rotateX(-0.35);
  body.translate(0, 0.1, 0.02);
  parts.push(colorGeo(body, 0.85));
  const belly = new THREE.SphereGeometry(0.05, 8, 6);
  belly.scale(0.9, 0.9, 1.4);
  belly.rotateX(-0.35);
  belly.translate(0, 0.085, -0.02);
  parts.push(colorGeo(belly, 1.0));
  const head = new THREE.SphereGeometry(0.048, 10, 8);
  head.scale(0.9, 0.9, 1.15);
  head.translate(0, 0.165, -0.1);
  parts.push(colorGeo(head, 0.85));
  for (const sx of [-1, 1]) {
    const ear = new THREE.ConeGeometry(0.014, 0.035, 5);
    ear.translate(sx * 0.024, 0.215, -0.09);
    parts.push(colorGeo(ear, 0.8));
    const eye = new THREE.SphereGeometry(0.009, 5, 4);
    eye.translate(sx * 0.03, 0.175, -0.135);
    parts.push(colorGeo(eye, 0.03));
    const leg = new THREE.BoxGeometry(0.02, 0.06, 0.035);
    leg.translate(sx * 0.035, 0.03, 0.06);
    parts.push(colorGeo(leg, 0.75));
    const arm = new THREE.BoxGeometry(0.015, 0.05, 0.02);
    arm.translate(sx * 0.03, 0.06, -0.07);
    parts.push(colorGeo(arm, 0.75));
  }
  const nose = new THREE.SphereGeometry(0.008, 4, 3);
  nose.translate(0, 0.165, -0.155);
  parts.push(colorGeo(nose, 0.05));
  const g = mergeGeometries(parts)!;
  for (const p of parts) p.dispose();
  return g;
}

function tailGeo(): THREE.BufferGeometry {
  // Fluffy S-curve from a chain of spheres. Pivot at the tail base (origin).
  const parts: THREE.BufferGeometry[] = [];
  const K = 7;
  for (let i = 0; i < K; i++) {
    const t = i / (K - 1);
    const r = 0.032 + 0.03 * Math.sin(t * Math.PI * 0.9);
    const s = new THREE.SphereGeometry(r, 7, 5);
    s.translate(0, 0.02 + t * 0.26, 0.03 + Math.sin(t * Math.PI) * 0.07 - t * t * 0.03);
    parts.push(colorGeo(s, 0.92));
  }
  const g = mergeGeometries(parts)!;
  for (const p of parts) p.dispose();
  return g;
}

const FUR = [new THREE.Color("#7d7873"), new THREE.Color("#8f877d"), new THREE.Color("#6b6660"), new THREE.Color("#1d1b1a"), new THREE.Color("#262220")];

export function createSquirrels(group: THREE.Group, world: World): Squirrels {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.95 });
  const bGeo = bodyGeo();
  const tGeo = tailGeo();
  const body = new THREE.InstancedMesh(bGeo, mat, N);
  const tail = new THREE.InstancedMesh(tGeo, mat, N);
  body.castShadow = tail.castShadow = true;
  body.frustumCulled = tail.frustumCulled = false;
  body.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  tail.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  for (let i = 0; i < N; i++) {
    const c = FUR[i % 3 === 0 ? 3 + (i % 2) : i % 3];
    body.setColorAt(i, c);
    tail.setColorAt(i, c);
  }
  group.add(body, tail);

  // Tree grid for climbing.
  const trees = world.data.trees;
  const CELL = 16;
  const grid = new Map<number, number[]>();
  const key = (cx: number, cz: number) => (cx + 4096) * 8192 + (cz + 4096);
  for (let i = 0; i < trees.length; i++) {
    const k = key(Math.floor(trees[i].x / CELL), Math.floor(trees[i].z / CELL));
    let a = grid.get(k);
    if (!a) grid.set(k, (a = []));
    a.push(i);
  }
  // climbable = a broadleaf with a real trunk (conifer branches reach the ground). Trunks are filled in by the tree
  // renderer, so check lazily.
  const nearestTree = (x: number, z: number, maxD: number, climbable = false): number => {
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    let best = -1, bd = maxD * maxD;
    for (let dx = -1; dx <= 1; dx++)
      for (let dz = -1; dz <= 1; dz++) {
        const a = grid.get(key(cx + dx, cz + dz));
        if (!a) continue;
        for (const i of a) {
          if (climbable && !trees[i].trunk) continue;
          const d = (trees[i].x - x) ** 2 + (trees[i].z - z) ** 2;
          if (d < bd) { bd = d; best = i; }
        }
      }
    return best;
  };

  const f64 = () => new Float64Array(N);
  const x = f64(), y = f64(), z = f64(); // where the feet are (y without the hop)
  const yaw = f64(), st = new Uint8Array(N), t = f64(), tx = f64(), tz = f64();
  const phase = f64(), fed = f64(), tree = new Int32Array(N).fill(-1), ty = f64();
  const shy = f64();
  const speed = f64(); // current ground speed, eased
  const air = f64(); // 0..1 how much it is bounding: eases in and out so a hop never starts or ends mid-air
  const busy = f64(); // seconds in the current move, to give up on one that never ends
  const calm = f64(); // seconds before it will start or scare again, so states cannot flap
  const tilt = f64(), lean = f64(); // ground slope under it, ahead and to the side (radians)
  const pitchT = f64(); // target pitch
  const ang = f64(); // which side of the trunk a climber is on (radians around the trunk)
  const grow = f64().fill(1); // 0..1 scale-in after a respawn, so squirrels never pop into view
  const rot = Array.from({ length: N }, () => new THREE.Quaternion()); // shown orientation, eased
  const fresh = new Uint8Array(N).fill(1); // take the target orientation at once
  let approaching = 0;
  let still = 0; // seconds the player has stood still

  const okGround = (gx: number, gz: number) => {
    const s = world.surfaceAt(gx, gz);
    return s === "grass" || s === "snow";
  };
  // What the feet land on: the drawn ground, or a low deck or step above it.
  const floor = (gx: number, gz: number, gy: number) => world.floorAt(gx, gz, gy - 0.2, 0.06);
  const probe = new THREE.Vector3();
  const walled = (gx: number, gy: number, gz: number) => {
    probe.set(gx, gy - 0.25, gz); // collide lets bodies step up 0.45 m: ask from lower down, squirrels walk around benches
    return world.collide(probe, 0.12, 0.55);
  };
  // Nothing in the way on a straight line: no wall, trunk or bench, no drop or ledge, no road to cross.
  const clear = (i: number, gx: number, gz: number, skipEnd: number) => {
    const L = Math.hypot(gx - x[i], gz - z[i]), n = Math.max(1, Math.ceil(L / 0.4));
    let gy = y[i];
    let inside = walled(x[i], gy, z[i]); // starting inside something (a trunk's square collider): may walk out of it
    for (let k = 1; k <= n; k++) {
      const u = k / n, qx = x[i] + (gx - x[i]) * u, qz = z[i] + (gz - z[i]) * u;
      const h = floor(qx, qz, gy);
      if (Math.abs(h - gy) > 0.35) return false;
      gy = h;
      if (L * (1 - u) < skipEnd) continue;
      const w = walled(qx, h, qz);
      if (w && !inside) return false;
      if (!w) inside = false;
      const s = world.surfaceAt(qx, qz);
      if (s === "road" || s === "water") return false;
    }
    return true;
  };
  const spawn = (i: number, px: number, pz: number, rMin: number, rMax: number) => {
    let sx = px, sz = pz, found = false;
    for (let k = 0; k < 10 && !found; k++) {
      const a = Math.random() * Math.PI * 2, r = rMin + Math.random() * (rMax - rMin);
      sx = px + Math.cos(a) * r;
      sz = pz + Math.sin(a) * r;
      if ((found = okGround(sx, sz) && !walled(sx, world.heightAt(sx, sz), sz))) break;
      // try at a tree base instead
      const ti = nearestTree(sx, sz, 16);
      if (ti >= 0) {
        sx = trees[ti].x + (Math.random() - 0.5) * 3;
        sz = trees[ti].z + (Math.random() - 0.5) * 3;
        found = okGround(sx, sz) && !walled(sx, world.heightAt(sx, sz), sz);
      }
    }
    if (!found) sx = px + 500; // nowhere good near here: out of sight, and tried again next frame
    x[i] = sx;
    z[i] = sz;
    y[i] = world.heightAt(sx, sz);
    st[i] = FORAGE;
    t[i] = 1 + Math.random() * 3;
    yaw[i] = Math.random() * Math.PI * 2;
    pitchT[i] = 0.1;
    speed[i] = air[i] = tilt[i] = lean[i] = calm[i] = 0;
    fresh[i] = 1;
    shy[i] = Math.random();
    tree[i] = -1;
    grow[i] = 0;
  };
  // A climber's spot on the trunk surface at height hb above the base: follows the trunk's lean, taper and root flare.
  const trunkSpot = (i: number, hb: number, dt: number) => {
    const T = trees[tree[i]], k = T.trunk!;
    const f = Math.min(1, Math.max(0, hb / k.top));
    const rad = k.r * (1 - 0.35 * f + 0.35 * Math.max(0, 1 - hb / 0.45)) + 0.012;
    const e = Math.min(1, dt * 14); // ease onto the bark
    x[i] += (T.x + k.lx * f + Math.cos(ang[i]) * rad - x[i]) * e;
    z[i] += (T.z + k.lz * f + Math.sin(ang[i]) * rad - z[i]) * e;
  };
  const treeBase = (i: number) => world.heightAt(trees[tree[i]].x, trees[tree[i]].z);
  let inited = false;

  const pickHop = (i: number, r: number, dir?: number) => {
    for (let k = 0; k < 5; k++) {
      const a = dir === undefined ? Math.random() * Math.PI * 2 : dir + (Math.random() - 0.5) * (0.6 + k * 0.6);
      const d = r * (0.4 + Math.random() * 0.6);
      const hx = x[i] + Math.cos(a) * d, hz = z[i] + Math.sin(a) * d;
      if (!okGround(hx, hz) || !clear(i, hx, hz, 0)) continue;
      tx[i] = hx;
      tz[i] = hz;
      st[i] = HOP;
      busy[i] = 0;
      return true;
    }
    return false;
  };
  const MOVING = 0, ARRIVED = 1, BLOCKED = 2;
  // Move toward (tx,tz), stopping short by `stop`.
  const moveTo = (i: number, dt: number, top: number, stop: number, stride: number): number => {
    const dx = tx[i] - x[i], dz = tz[i] - z[i];
    const d = Math.hypot(dx, dz);
    if (d <= stop + 0.03) return ARRIVED;
    busy[i] += dt;
    if (busy[i] > 12) return BLOCKED;
    // Turn at a capped rate (a squirrel pivots fast, but not in one frame), and only scamper forward once it roughly
    // faces the target, so it never slides sideways or backwards.
    const want = Math.atan2(-dx, -dz);
    let dy = want - yaw[i];
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    const maxTurn = (top > 4 ? 14 : 9) * dt;
    yaw[i] += Math.max(-maxTurn, Math.min(maxTurn, dy * Math.min(1, dt * 10)));
    const facing = Math.max(0, Math.cos(dy));
    const v = Math.min(top * facing * facing, 0.5 + (d - stop) * 6); // slow into the last steps
    speed[i] += (v - speed[i]) * Math.min(1, dt * 10);
    const step = Math.min(d - stop, speed[i] * dt);
    const nx = x[i] + (dx / d) * step, nz = z[i] + (dz / d) * step;
    if (tree[i] < 0 || d > 0.9) {
      const h = floor(nx, nz, y[i]);
      if (Math.abs(h - floor(x[i], z[i], y[i])) > 0.35 || (walled(nx, h, nz) && !walled(x[i], y[i], z[i]))) return BLOCKED;
    }
    x[i] = nx;
    z[i] = nz;
    phase[i] += (step / stride) * Math.PI;
    return MOVING;
  };
  // Run for the nearest climbable trunk; with none near, dash away from the threat across open ground.
  const goTree = (i: number, fromX: number, fromZ: number) => {
    const ti = nearestTree(x[i], z[i], 22, true);
    busy[i] = 0;
    calm[i] = 1.5;
    const a0 = ti >= 0 ? Math.atan2(z[i] - trees[ti].z, x[i] - trees[ti].x) : 0;
    const off = ti >= 0 ? trees[ti].trunk!.r * 1.35 + 0.05 : 0;
    if (ti >= 0 && clear(i, trees[ti].x + Math.cos(a0) * off, trees[ti].z + Math.sin(a0) * off, 0.9)) {
      const T = trees[ti], k = T.trunk!;
      tree[i] = ti;
      ang[i] = a0;
      tx[i] = T.x + Math.cos(a0) * off;
      tz[i] = T.z + Math.sin(a0) * off;
      // up to just under the first fork, and never higher than 6 m
      ty[i] = Math.min(6, k.top * 0.85, Math.max(1.6, T.h * 0.4));
      st[i] = FLEE;
      return;
    }
    tree[i] = -1;
    const away = Math.atan2(z[i] - fromZ, x[i] - fromX);
    for (let k = 0; k < 8; k++) {
      const a = away + (Math.random() - 0.5) * (0.6 + k * 0.5), r = 8 - k * 0.7;
      tx[i] = x[i] + Math.cos(a) * r;
      tz[i] = z[i] + Math.sin(a) * r;
      if (!okGround(tx[i], tz[i]) || !clear(i, tx[i], tz[i], 0)) continue;
      st[i] = FLEE;
      return;
    }
    // cornered: freeze
    st[i] = FORAGE;
    t[i] = 1.5;
  };

  const m = new THREE.Matrix4(), mt = new THREE.Matrix4(), tailLocal = new THREE.Matrix4();
  const q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, "YXZ"), up = new THREE.Vector3(), fwd = new THREE.Vector3(), side = new THREE.Vector3(), pos = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), sc = new THREE.Vector3(1, 1, 1);
  const tailOff = new THREE.Vector3(0, 0.07, 0.11), tq = new THREE.Quaternion(), te = new THREE.Euler();
  const tailFlick = f64();
  let clock = 0;

  const self: Squirrels = {
    count: N,
    x, y, z,
    update(dt, px, pz, pspeed, food) {
      clock += dt;
      if (!inited) {
        inited = true;
        for (let i = 0; i < N; i++) spawn(i, px, pz, i < 6 ? 5 : 10, i < 6 ? 13 : 60);
      }
      still = pspeed < 0.3 ? still + dt : 0;
      approaching = 0;
      for (let i = 0; i < N; i++) if (st[i] === APPROACH || st[i] === BEG) approaching++;
      for (let i = 0; i < N; i++) {
        const dpx = px - x[i], dpz = pz - z[i];
        const dp = Math.hypot(dpx, dpz);
        if (dp > 85) {
          if (st[i] === APPROACH || st[i] === BEG) approaching--;
          spawn(i, px, pz, 35, 70);
          continue;
        }
        if (fed[i] > 0) fed[i] -= dt;
        const s = st[i];
        const grounded = s !== CLIMB && s !== UP && s !== DESCEND;
        if (calm[i] > 0) calm[i] -= dt;
        // Runners scare squirrels up trees.
        if (grounded && s !== FLEE && s !== EAT && calm[i] <= 0 && pspeed > 4.2 && dp < 4 + shy[i] * 3) {
          if (s === APPROACH || s === BEG) approaching--;
          goTree(i, px, pz);
        }
        if (grow[i] < 1) grow[i] = Math.min(1, grow[i] + dt * 1.5);
        // a climber whose tree has no trunk data (should not happen) just drops back to the ground
        if ((st[i] === CLIMB || st[i] === UP || st[i] === DESCEND) && (tree[i] < 0 || !trees[tree[i]].trunk)) {
          st[i] = FORAGE;
          tree[i] = -1;
          t[i] = 1;
        }
        let vertical = 0; // on a trunk: 1 head up, -1 head down
        switch (st[i]) {
          case FORAGE: {
            // smooth peck: mostly heads-down nibbling with a look-up now and then
            const c = Math.sin(clock * 2.3 + i * 1.7);
            pitchT[i] = c > 0.55 ? -0.1 : 0.18 + Math.max(0, Math.sin(clock * 7 + i)) * 0.1;
            t[i] -= dt;
            if (food && fed[i] <= 0 && calm[i] <= 0 && dp < 9 && dp > 1.3 && still > 1.5 && approaching < 2 && shy[i] < 0.6) {
              calm[i] = 1; // a blocked one tries again later
              if (clear(i, px, pz, 1)) {
                st[i] = APPROACH;
                busy[i] = 0;
                approaching++;
              }
            } else if (t[i] <= 0) {
              t[i] = 1.5 + Math.random() * 4;
              pickHop(i, 3);
            }
            break;
          }
          case HOP:
            pitchT[i] = -0.08;
            if (moveTo(i, dt, 2.2, 0.05, 0.55) !== MOVING) {
              st[i] = FORAGE;
              t[i] = 1 + Math.random() * 3;
            }
            break;
          case FLEE: {
            pitchT[i] = -0.12;
            const r = moveTo(i, dt, 5.5, 0.02, 1.1);
            if (r === MOVING) break;
            if (r === ARRIVED && tree[i] >= 0 && trees[tree[i]].trunk) {
              st[i] = CLIMB;
              ty[i] += treeBase(i); // absolute top of the climb
            } else {
              tree[i] = -1;
              st[i] = FORAGE;
              t[i] = 2;
              calm[i] = 1.5;
            }
            break;
          }
          case CLIMB: {
            vertical = 1;
            y[i] = Math.min(ty[i], y[i] + dt * 2.6);
            // spiral a little as it goes, like real squirrels do
            ang[i] += dt * 0.6;
            trunkSpot(i, y[i] - treeBase(i), dt);
            if (y[i] >= ty[i]) {
              st[i] = UP;
              t[i] = 5 + Math.random() * 8;
            }
            break;
          }
          case UP: {
            vertical = 1;
            trunkSpot(i, y[i] - treeBase(i), dt);
            t[i] -= dt;
            if (t[i] <= 0 && (dp > 6 || pspeed < 1)) st[i] = DESCEND;
            break;
          }
          case DESCEND: {
            // head first, belly to the bark, down to a head's height above the roots; then hop off away from the trunk
            vertical = -1;
            const base = floor(x[i], z[i], treeBase(i));
            y[i] = Math.max(base + 0.3, y[i] - dt * 1.8);
            trunkSpot(i, y[i] - treeBase(i), dt);
            if (y[i] <= base + 0.301) {
              const a = ang[i];
              yaw[i] = Math.atan2(-Math.cos(a), -Math.sin(a));
              tree[i] = -1;
              vertical = 0;
              if (!pickHop(i, 2.5, a)) {
                st[i] = FORAGE;
                t[i] = 1;
              }
            }
            break;
          }
          case APPROACH:
            pitchT[i] = -0.06;
            tx[i] = px;
            tz[i] = pz;
            if (pspeed > 1.5 || dp > 12 || !food) {
              st[i] = FORAGE;
              approaching--;
              t[i] = 2;
              calm[i] = 3;
            } else {
              const r = moveTo(i, dt, 1.8, 0.95, 0.5);
              if (r === ARRIVED) {
                st[i] = BEG;
                t[i] = 6 + Math.random() * 4;
              } else if (r === BLOCKED) {
                st[i] = FORAGE;
                approaching--;
                t[i] = 2;
                calm[i] = 6;
              }
            }
            break;
          case BEG: {
            // sit up and stare at the player
            pitchT[i] = -0.55 + Math.sin(clock * 3 + i) * 0.03;
            { const w = Math.atan2(-dpx, -dpz); yaw[i] += Math.atan2(Math.sin(w - yaw[i]), Math.cos(w - yaw[i])) * Math.min(1, dt * 6); }
            t[i] -= dt;
            if (t[i] <= 0 || dp > 3 || pspeed > 1.5) {
              st[i] = FORAGE;
              approaching--;
              t[i] = 3;
              calm[i] = 8;
            }
            break;
          }
          case EAT:
            pitchT[i] = -0.5 + Math.sin(clock * 12) * 0.025;
            t[i] -= dt;
            if (t[i] <= 0) {
              st[i] = FORAGE;
              t[i] = 2;
            }
            break;
        }
        const moving = st[i] === HOP || st[i] === FLEE || st[i] === APPROACH;
        if (!moving) speed[i] = 0;
        air[i] += ((moving ? Math.min(1, speed[i] / 1.2) : 0) - air[i]) * Math.min(1, dt * 10);
        let lift = 0, pt = 0;
        if (vertical) {
          // belly to the bark, along the trunk
          const k = trees[tree[i]].trunk!;
          up.set(Math.cos(ang[i]), 0, Math.sin(ang[i]));
          fwd.set(k.lx, k.top, k.lz).normalize().multiplyScalar(vertical);
          up.addScaledVector(fwd, -up.dot(fwd)).normalize();
          side.crossVectors(fwd, up);
          m.makeBasis(side, up, fwd.negate());
          q.setFromRotationMatrix(m);
        } else {
          const cf = -Math.sin(yaw[i]), sf = -Math.cos(yaw[i]);
          const g = floor(x[i], z[i], y[i]);
          // look a little ahead when moving, so it is already rising when it meets a step
          const g2 = moving ? Math.max(g, floor(x[i] + cf * 0.12, z[i] + sf * 0.12, y[i])) : g;
          y[i] += (g2 - y[i]) * Math.min(1, dt * 18);
          if (y[i] < g - 0.06) y[i] = g - 0.06;
          if (moving || st[i] === BEG || fresh[i]) {
            const ga = floor(x[i] + cf * 0.1, z[i] + sf * 0.1, y[i]), gb = floor(x[i] - cf * 0.1, z[i] - sf * 0.1, y[i]);
            const gl = floor(x[i] + sf * 0.07, z[i] - cf * 0.07, y[i]), gr = floor(x[i] - sf * 0.07, z[i] + cf * 0.07, y[i]);
            const e1 = Math.min(1, dt * 10) || 1;
            tilt[i] += (Math.max(-0.5, Math.min(0.5, Math.atan2(ga - gb, 0.2))) - tilt[i]) * (fresh[i] ? 1 : e1);
            lean[i] += (Math.max(-0.3, Math.min(0.3, Math.atan2(gr - gl, 0.14))) - lean[i]) * (fresh[i] ? 1 : e1);
          }
          const big = st[i] === FLEE ? 0.09 : 0.055;
          lift = Math.abs(Math.sin(phase[i])) * big * air[i];
          // nose up leaving the ground, down coming back
          const rock = Math.sin(phase[i] * 2) * (st[i] === FLEE ? 0.22 : 0.14) * air[i];
          pt = pitchT[i] - rock - tilt[i];
          e.set(-pt, yaw[i], lean[i]);
          q.setFromEuler(e);
          // the body tips about its middle: raise it so the paws that swing down stay on the grass, not under it
          const rel = pitchT[i] - rock;
          lift += rel < 0 ? Math.sin(-rel) * 0.08 * SIZE : Math.sin(rel) * 0.04 * SIZE;
          lift += 0.012;
        }
        if (fresh[i]) {
          fresh[i] = 0;
          rot[i].copy(q);
        } else {
          const off = rot[i].angleTo(q);
          if (off > 1e-4) rot[i].rotateTowards(q, Math.min(off * 14, 9) * dt);
        }
        // matrices
        pos.set(x[i], y[i] + lift, z[i]);
        const gs = grow[i] * grow[i] * (3 - 2 * grow[i]) * SIZE;
        sc.set(gs, gs, gs);
        m.compose(pos, rot[i], sc);
        body.setMatrixAt(i, m);
        const flick = st[i] === BEG || st[i] === EAT ? 0.25 + Math.sin(clock * 5 + i) * 0.15 : Math.sin(clock * 3 + i * 1.7) * 0.12 + (st[i] === FLEE ? -0.5 : 0);
        tailFlick[i] += (flick - tailFlick[i]) * Math.min(1, dt * 8);
        te.set(-tailFlick[i], 0, 0);
        tq.setFromEuler(te);
        tailLocal.compose(tailOff, tq, one);
        mt.multiplyMatrices(m, tailLocal);
        tail.setMatrixAt(i, mt);
      }
      body.instanceMatrix.needsUpdate = true;
      tail.instanceMatrix.needsUpdate = true;
    },
    nearestFeedable(px, pz, maxD) {
      let best = -1, bd = maxD;
      for (let i = 0; i < N; i++) {
        if (fed[i] > 0 || st[i] === CLIMB || st[i] === UP || st[i] === DESCEND || st[i] === FLEE) continue;
        const d = Math.hypot(px - x[i], pz - z[i]);
        if (d < bd) { bd = d; best = i; }
      }
      return best;
    },
    nearest(px, pz) {
      let best = -1, bd = 1e9;
      for (let i = 0; i < N; i++) {
        if (st[i] === CLIMB || st[i] === UP || st[i] === DESCEND || fed[i] > 0) continue;
        const d = Math.hypot(px - x[i], pz - z[i]);
        if (d < bd) { bd = d; best = i; }
      }
      return best;
    },
    feed(i, px, pz) {
      if (st[i] === APPROACH || st[i] === BEG) approaching--;
      st[i] = EAT;
      t[i] = 3;
      fed[i] = 45;
      yaw[i] = Math.atan2(-(px - x[i]), -(pz - z[i]));
    },
    scare(sx, sz, r) {
      for (let i = 0; i < N; i++) {
        const s = st[i];
        if (s === CLIMB || s === UP || s === DESCEND || s === FLEE || calm[i] > 0) continue;
        if (Math.hypot(sx - x[i], sz - z[i]) < r) {
          if (s === APPROACH || s === BEG) approaching--;
          goTree(i, sx, sz);
        }
      }
    },
    dispose() {
      group.remove(body, tail);
      body.dispose();
      tail.dispose();
      bGeo.dispose();
      tGeo.dispose();
      mat.dispose();
    },
  };
  return self;
}
