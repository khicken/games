// Campus life: fearless gray and black squirrels. Two InstancedMeshes (body, tail) = 2 draw calls for all of them.
// They forage on grass, hop, flee up trees from runners, and approach a player who stands still. E feeds one.

import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { World } from "./contracts";

const N = 34;
const FORAGE = 0, HOP = 1, FLEE = 2, CLIMB = 3, UP = 4, DESCEND = 5, APPROACH = 6, BEG = 7, EAT = 8;

export interface Squirrels {
  readonly count: number;
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly z: Float32Array;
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

  const x = new Float32Array(N), y = new Float32Array(N), z = new Float32Array(N);
  const yaw = new Float32Array(N), pitch = new Float32Array(N);
  const st = new Uint8Array(N), t = new Float32Array(N), tx = new Float32Array(N), tz = new Float32Array(N);
  const phase = new Float32Array(N), fed = new Float32Array(N), tree = new Int32Array(N).fill(-1), ty = new Float32Array(N);
  const shy = new Float32Array(N);
  const pitchT = new Float32Array(N); // target pitch: the shown pitch eases toward it, so poses never snap
  const ang = new Float32Array(N); // which side of the trunk a climber is on (radians around the trunk)
  const grow = new Float32Array(N).fill(1); // 0..1 scale-in after a respawn, so squirrels never pop into view
  let approaching = 0;
  let still = 0; // seconds the player has stood still

  const okGround = (gx: number, gz: number) => {
    const s = world.surfaceAt(gx, gz);
    return s === "grass" || s === "snow";
  };
  const spawn = (i: number, px: number, pz: number, rMin: number, rMax: number) => {
    let sx = px, sz = pz;
    for (let k = 0; k < 10; k++) {
      const a = Math.random() * Math.PI * 2, r = rMin + Math.random() * (rMax - rMin);
      sx = px + Math.cos(a) * r;
      sz = pz + Math.sin(a) * r;
      if (okGround(sx, sz)) break;
      // try at a tree base instead
      const ti = nearestTree(sx, sz, 16);
      if (ti >= 0) {
        sx = trees[ti].x + (Math.random() - 0.5) * 3;
        sz = trees[ti].z + (Math.random() - 0.5) * 3;
        if (okGround(sx, sz)) break;
      }
    }
    x[i] = sx;
    z[i] = sz;
    y[i] = world.heightAt(sx, sz);
    st[i] = FORAGE;
    t[i] = 1 + Math.random() * 3;
    yaw[i] = Math.random() * Math.PI * 2;
    pitch[i] = pitchT[i] = 0.1;
    shy[i] = Math.random();
    tree[i] = -1;
    grow[i] = 0;
  };
  // A climber's spot on the trunk surface at height hb above the base: follows the trunk's lean and taper.
  const trunkSpot = (i: number, hb: number) => {
    const T = trees[tree[i]], k = T.trunk!;
    const f = Math.min(1, Math.max(0, hb / k.top));
    const cx = T.x + k.lx * f, cz = T.z + k.lz * f;
    const rad = k.r * (1 - 0.35 * f) + 0.012;
    x[i] = cx + Math.cos(ang[i]) * rad;
    z[i] = cz + Math.sin(ang[i]) * rad;
    return Math.atan2(-(cx - x[i]), -(cz - z[i])); // yaw that faces the trunk
  };
  let inited = false;

  const pickHop = (i: number, r: number) => {
    for (let k = 0; k < 4; k++) {
      const a = Math.random() * Math.PI * 2;
      const hx = x[i] + Math.cos(a) * r * (0.4 + Math.random() * 0.6), hz = z[i] + Math.sin(a) * r * (0.4 + Math.random() * 0.6);
      if (okGround(hx, hz) || k === 3) {
        tx[i] = hx;
        tz[i] = hz;
        st[i] = HOP;
        return;
      }
    }
  };
  // Move toward (tx,tz); returns true when arrived.
  const moveTo = (i: number, dt: number, speed: number, stop: number): boolean => {
    const dx = tx[i] - x[i], dz = tz[i] - z[i];
    const d = Math.hypot(dx, dz);
    if (d <= stop) return true;
    // Turn at a capped rate (a squirrel pivots fast, but not in one frame), and only scamper forward once it roughly
    // faces the target, so it never slides sideways or backwards.
    const want = Math.atan2(-dx, -dz);
    let dy = want - yaw[i];
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    const maxTurn = (speed > 4 ? 14 : 9) * dt;
    yaw[i] += Math.max(-maxTurn, Math.min(maxTurn, dy * Math.min(1, dt * 10)));
    const facing = Math.max(0, Math.cos(dy));
    const s = Math.min(d - stop, speed * dt * facing * facing);
    x[i] += (dx / d) * s;
    z[i] += (dz / d) * s;
    phase[i] += dt * (10 + speed * 3) * (0.3 + 0.7 * facing);
    return false;
  };
  // Run for the nearest climbable trunk; with none near, dash away from the threat across open ground.
  const goTree = (i: number, fromX: number, fromZ: number) => {
    const ti = nearestTree(x[i], z[i], 22, true);
    if (ti >= 0) {
      const T = trees[ti], k = T.trunk!;
      tree[i] = ti;
      ang[i] = Math.atan2(z[i] - T.z, x[i] - T.x);
      tx[i] = T.x + Math.cos(ang[i]) * (k.r + 0.06);
      tz[i] = T.z + Math.sin(ang[i]) * (k.r + 0.06);
      // up to just under the first fork, and never higher than 6 m
      ty[i] = Math.min(6, k.top * 0.85, Math.max(1.6, T.h * 0.4));
      st[i] = FLEE;
      return;
    }
    tree[i] = -1;
    const away = Math.atan2(z[i] - fromZ, x[i] - fromX);
    for (let k = 0; k < 5; k++) {
      const a = away + (Math.random() - 0.5) * (0.6 + k * 0.5);
      tx[i] = x[i] + Math.cos(a) * 8;
      tz[i] = z[i] + Math.sin(a) * 8;
      if (okGround(tx[i], tz[i])) break;
    }
    st[i] = FLEE;
  };

  const m = new THREE.Matrix4(), mt = new THREE.Matrix4(), tailLocal = new THREE.Matrix4();
  const q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, "YXZ"), pos = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), sc = new THREE.Vector3(1, 1, 1);
  const tailOff = new THREE.Vector3(0, 0.07, 0.11), tq = new THREE.Quaternion(), te = new THREE.Euler();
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
        // Runners scare squirrels up trees.
        if (grounded && s !== FLEE && s !== EAT && pspeed > 4.2 && dp < 4 + shy[i] * 3) {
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
        switch (st[i]) {
          case FORAGE: {
            // smooth peck: mostly heads-down nibbling with a look-up now and then
            const c = Math.sin(clock * 2.3 + i * 1.7);
            pitchT[i] = c > 0.55 ? -0.15 : 0.3 + Math.max(0, Math.sin(clock * 7 + i)) * 0.2;
            t[i] -= dt;
            if (food && fed[i] <= 0 && dp < 9 && dp > 1.3 && still > 1.5 && approaching < 2 && shy[i] < 0.6) {
              st[i] = APPROACH;
              approaching++;
            } else if (t[i] <= 0) {
              t[i] = 1.5 + Math.random() * 4;
              pickHop(i, 3);
            }
            break;
          }
          case HOP:
            pitchT[i] = -0.15;
            if (moveTo(i, dt, 2.2, 0.05)) {
              st[i] = FORAGE;
              t[i] = 1 + Math.random() * 3;
            }
            break;
          case FLEE:
            pitchT[i] = -0.25;
            if (moveTo(i, dt, 5.5, 0.02)) {
              if (tree[i] >= 0 && trees[tree[i]].trunk) {
                st[i] = CLIMB;
                ty[i] += world.heightAt(trees[tree[i]].x, trees[tree[i]].z); // absolute top of the climb
              } else {
                tree[i] = -1;
                st[i] = FORAGE;
                t[i] = 2;
              }
            }
            break;
          case CLIMB: {
            pitchT[i] = -1.45;
            const base = world.heightAt(trees[tree[i]].x, trees[tree[i]].z);
            y[i] = Math.min(ty[i], y[i] + dt * 2.6);
            // spiral a little as it goes, like real squirrels do
            ang[i] += dt * 0.6;
            const want = trunkSpot(i, y[i] - base);
            yaw[i] += Math.atan2(Math.sin(want - yaw[i]), Math.cos(want - yaw[i])) * Math.min(1, dt * 14);
            phase[i] += dt * 16;
            if (y[i] >= ty[i]) {
              st[i] = UP;
              t[i] = 5 + Math.random() * 8;
            }
            break;
          }
          case UP: {
            pitchT[i] = -1.45 + Math.sin(clock * 2 + i) * 0.1;
            const base = world.heightAt(trees[tree[i]].x, trees[tree[i]].z);
            const want = trunkSpot(i, y[i] - base);
            yaw[i] += Math.atan2(Math.sin(want - yaw[i]), Math.cos(want - yaw[i])) * Math.min(1, dt * 8);
            t[i] -= dt;
            if (t[i] <= 0 && (dp > 6 || pspeed < 1)) st[i] = DESCEND;
            break;
          }
          case DESCEND: {
            // head first, belly to the bark: face away from the trunk and tip nose-down
            pitchT[i] = 1.4;
            const base = world.heightAt(trees[tree[i]].x, trees[tree[i]].z);
            y[i] = Math.max(base, y[i] - dt * 2);
            const want = trunkSpot(i, y[i] - base) + Math.PI;
            yaw[i] += Math.atan2(Math.sin(want - yaw[i]), Math.cos(want - yaw[i])) * Math.min(1, dt * 10);
            phase[i] += dt * 14;
            if (y[i] <= base + 0.02) {
              // hop off away from the trunk
              const T = trees[tree[i]];
              const a = Math.atan2(z[i] - T.z, x[i] - T.x) + (Math.random() - 0.5);
              tx[i] = x[i] + Math.cos(a) * 2;
              tz[i] = z[i] + Math.sin(a) * 2;
              tree[i] = -1;
              st[i] = HOP;
            }
            break;
          }
          case APPROACH:
            pitchT[i] = -0.1;
            tx[i] = px;
            tz[i] = pz;
            if (pspeed > 1.5 || dp > 12 || !food) {
              st[i] = FORAGE;
              approaching--;
              t[i] = 2;
            } else if (moveTo(i, dt, 1.8, 0.95)) {
              st[i] = BEG;
              t[i] = 6 + Math.random() * 4;
            }
            break;
          case BEG: {
            // sit up and stare at the player
            pitchT[i] = -0.9 + Math.sin(clock * 6 + i) * 0.06;
            { const w = Math.atan2(-dpx, -dpz); yaw[i] += Math.atan2(Math.sin(w - yaw[i]), Math.cos(w - yaw[i])) * Math.min(1, dt * 6); }
            t[i] -= dt;
            if (t[i] <= 0 || dp > 3 || pspeed > 1.5) {
              st[i] = FORAGE;
              approaching--;
              t[i] = 3;
            }
            break;
          }
          case EAT:
            pitchT[i] = -0.95 + Math.sin(clock * 22) * 0.04;
            t[i] -= dt;
            if (t[i] <= 0) {
              st[i] = FORAGE;
              t[i] = 2;
            }
            break;
        }
        if (st[i] !== CLIMB && st[i] !== UP && st[i] !== DESCEND) {
          const moving = st[i] === HOP || st[i] === FLEE || st[i] === APPROACH;
          y[i] = world.heightAt(x[i], z[i]) + (moving ? Math.abs(Math.sin(phase[i])) * 0.09 : 0);
        }
        // matrices
        // pitch > 0 = nose down (peck, head-first descent); pitch < 0 = nose up (beg, climb)
        const onTree = st[i] === CLIMB || st[i] === UP || st[i] === DESCEND;
        const pt = pitchT[i] * (onTree ? 1 : 0.6);
        pitch[i] += (pt - pitch[i]) * Math.min(1, dt * 12);
        e.set(-pitch[i], yaw[i], 0);
        q.setFromEuler(e);
        pos.set(x[i], y[i], z[i]);
        const gs = grow[i] * grow[i] * (3 - 2 * grow[i]);
        sc.set(gs, gs, gs);
        m.compose(pos, q, sc);
        body.setMatrixAt(i, m);
        const flick = st[i] === BEG || st[i] === EAT ? 0.25 + Math.sin(clock * 5 + i) * 0.15 : Math.sin(clock * 3 + i * 1.7) * 0.12 + (st[i] === FLEE ? -0.5 : 0);
        te.set(-flick, 0, 0);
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
        if (s === CLIMB || s === UP || s === DESCEND || s === FLEE) continue;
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
