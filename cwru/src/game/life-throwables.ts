// Campus life: frisbees (lift + glide + spin) and snowballs (ballistic + splash). Shared geometry, pooled meshes,
// one Points draw call for all splash particles. No allocation in update.

import * as THREE from "three";
import type { World } from "./contracts";

export const G = 9.8;
const FLIFT = 0.034; // lift per (m/s)^2 of horizontal speed
const FLIFT_MAX = 0.82 * G;
const FDRAG = 0.1; // horizontal drag /s
const FVDAMP = 0.7; // vertical damping /s (glide)
const MAX_FRISBEES = 10;
const MAX_SNOWBALLS = 16;
const MAX_PARTS = 192;

export type ProjKind = "frisbee" | "snowball";

export interface Proj {
  readonly id: number;
  kind: ProjKind;
  mesh: THREE.Mesh;
  active: boolean;
  flying: boolean; // in the air (or sliding) and can hit/catch
  held: boolean; // in someone's hand (hidden)
  world: boolean; // permanent world frisbee (respawns at home) vs a temp remote one
  homeX: number;
  homeZ: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  spin: number;
  curve: number; // rad/s turn of horizontal velocity
  age: number; // seconds since thrown
  idle: number; // seconds lying still
  owner: string; // "me", remote peer id, or "npc"
  thrower: number; // npc index for npc throws, -1 otherwise
  seq: number;
  hitDone: boolean;
}

const tmpO = new THREE.Vector3();
const tmpD = new THREE.Vector3();

function frisbeeGeo(): THREE.BufferGeometry {
  // Lathe profile: flat top dome with a rolled rim.
  const pts: THREE.Vector2[] = [];
  pts.push(new THREE.Vector2(0, 0.035));
  pts.push(new THREE.Vector2(0.1, 0.034));
  pts.push(new THREE.Vector2(0.115, 0.03));
  pts.push(new THREE.Vector2(0.13, 0.018));
  pts.push(new THREE.Vector2(0.135, 0.0));
  pts.push(new THREE.Vector2(0.125, -0.006));
  pts.push(new THREE.Vector2(0.118, 0.012));
  pts.push(new THREE.Vector2(0.0, 0.02));
  return new THREE.LatheGeometry(pts, 20);
}

export interface Throwables {
  readonly list: readonly Proj[];
  addWorldFrisbee(x: number, z: number, color: string): Proj | null;
  // Launch a projectile. For a frisbee pass the entity to reuse (held one) or null to take a temp slot.
  launch(kind: ProjKind, p: Proj | null, x: number, y: number, z: number, vx: number, vy: number, vz: number, owner: string, seq: number, thrower: number): Proj | null;
  hold(p: Proj): void;
  remove(p: Proj): void;
  splash(x: number, y: number, z: number, n: number): void;
  update(dt: number, focusX: number, focusZ: number): void;
  dispose(): void;
}

export function createThrowables(group: THREE.Group, world: World): Throwables {
  const fGeo = frisbeeGeo();
  const sGeo = new THREE.SphereGeometry(0.09, 10, 8);
  const sMat = new THREE.MeshStandardMaterial({ color: 0xf4f8ff, roughness: 0.85 });
  const fMats = new Map<string, THREE.MeshStandardMaterial>();
  const fMat = (c: string) => {
    let m = fMats.get(c);
    if (!m) {
      m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.45, side: THREE.DoubleSide });
      fMats.set(c, m);
    }
    return m;
  };

  const list: Proj[] = [];
  const mk = (kind: ProjKind, mesh: THREE.Mesh): Proj => {
    const p: Proj = {
      id: list.length, kind, mesh, active: false, flying: false, held: false, world: false, homeX: 0, homeZ: 0,
      x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, spin: 0, curve: 0, age: 0, idle: 0, owner: "", thrower: -1, seq: 0, hitDone: false,
    };
    mesh.visible = false;
    mesh.castShadow = true;
    mesh.matrixAutoUpdate = true;
    group.add(mesh);
    list.push(p);
    return p;
  };
  for (let i = 0; i < MAX_FRISBEES; i++) mk("frisbee", new THREE.Mesh(fGeo, fMat(i % 2 ? "#ff7a1a" : "#2ad0ff")));
  for (let i = 0; i < MAX_SNOWBALLS; i++) mk("snowball", new THREE.Mesh(sGeo, sMat));

  // Splash particles: one Points object.
  const pPos = new Float32Array(MAX_PARTS * 3);
  const pVel = new Float32Array(MAX_PARTS * 3);
  const pLife = new Float32Array(MAX_PARTS);
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
  pGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
  const dot = document.createElement("canvas");
  dot.width = dot.height = 32;
  const dg = dot.getContext("2d")!;
  const grad = dg.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.55, "rgba(245,250,255,0.9)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  dg.fillStyle = grad;
  dg.fillRect(0, 0, 32, 32);
  const dotTex = new THREE.CanvasTexture(dot);
  const pMat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.16, map: dotTex, transparent: true, depthWrite: false, alphaTest: 0.05 });
  const points = new THREE.Points(pGeo, pMat);
  points.frustumCulled = false;
  group.add(points);
  for (let i = 0; i < MAX_PARTS; i++) pPos[i * 3 + 1] = -1000;
  let pNext = 0;
  let pAlive = 0;

  const place = (p: Proj) => {
    p.mesh.position.set(p.x, p.y, p.z);
  };

  const self: Throwables = {
    list,
    addWorldFrisbee(x, z, color) {
      for (const p of list) {
        if (p.kind !== "frisbee" || p.active) continue;
        p.active = true;
        p.world = true;
        p.homeX = x;
        p.homeZ = z;
        p.x = x;
        p.z = z;
        p.y = world.heightAt(x, z) + 0.03;
        p.flying = false;
        p.held = false;
        p.idle = 0;
        p.mesh.material = fMat(color);
        p.mesh.visible = true;
        p.mesh.rotation.set(0, 0, 0);
        place(p);
        return p;
      }
      return null;
    },
    launch(kind, ent, x, y, z, vx, vy, vz, owner, seq, thrower) {
      let p = ent;
      if (!p) {
        for (const q of list) if (q.kind === kind && !q.active) { p = q; break; }
        if (!p && kind === "snowball") {
          // recycle the oldest snowball
          let best: Proj | null = null;
          for (const q of list) if (q.kind === "snowball" && (!best || q.age > best.age)) best = q;
          p = best;
        }
        if (!p) return null;
        p.world = false;
        p.mesh.material = kind === "frisbee" ? fMat("#f5e663") : sMat;
      }
      p.active = true;
      p.flying = true;
      p.held = false;
      p.x = x;
      p.y = y;
      p.z = z;
      p.vx = vx;
      p.vy = vy;
      p.vz = vz;
      p.age = 0;
      p.idle = 0;
      p.owner = owner;
      p.thrower = thrower;
      p.seq = seq;
      p.hitDone = false;
      p.spin = 0;
      p.curve = kind === "frisbee" ? (Math.random() - 0.5) * 0.25 : 0;
      p.mesh.visible = true;
      place(p);
      return p;
    },
    hold(p) {
      p.held = true;
      p.flying = false;
      p.mesh.visible = false;
    },
    remove(p) {
      if (p.world) {
        // world frisbees go home
        p.held = false;
        p.flying = false;
        p.x = p.homeX;
        p.z = p.homeZ;
        p.y = world.heightAt(p.x, p.z) + 0.03;
        p.mesh.visible = true;
        p.mesh.rotation.set(0, 0, 0);
        place(p);
        return;
      }
      p.active = false;
      p.flying = false;
      p.held = false;
      p.mesh.visible = false;
    },
    splash(x, y, z, n) {
      for (let k = 0; k < n; k++) {
        const i = pNext;
        pNext = (pNext + 1) % MAX_PARTS;
        const a = Math.random() * Math.PI * 2;
        const s = 1 + Math.random() * 2.2;
        pPos[i * 3] = x;
        pPos[i * 3 + 1] = y;
        pPos[i * 3 + 2] = z;
        pVel[i * 3] = Math.cos(a) * s;
        pVel[i * 3 + 1] = 1.5 + Math.random() * 2.5;
        pVel[i * 3 + 2] = Math.sin(a) * s;
        pLife[i] = 0.5 + Math.random() * 0.4;
      }
      pAlive = MAX_PARTS;
    },
    update(dt, fx, fz) {
      for (const p of list) {
        if (!p.active || p.held) continue;
        if (p.flying) {
          p.age += dt;
          const sub = 2;
          const h = dt / sub;
          for (let s = 0; s < sub && p.flying; s++) {
            if (p.kind === "frisbee") {
              const sp = Math.hypot(p.vx, p.vz);
              const lift = Math.min(FLIFT_MAX, FLIFT * sp * sp);
              p.vy += (lift - G) * h;
              p.vy *= 1 - FVDAMP * h * (p.vy < 0 ? 1 : 0.3);
              const d = 1 - FDRAG * h;
              p.vx *= d;
              p.vz *= d;
              if (p.curve) {
                const c = Math.cos(p.curve * h), sn = Math.sin(p.curve * h);
                const vx = p.vx * c - p.vz * sn;
                p.vz = p.vx * sn + p.vz * c;
                p.vx = vx;
              }
            } else {
              p.vy -= G * h;
              const d = 1 - 0.02 * h;
              p.vx *= d;
              p.vz *= d;
            }
            const step = Math.hypot(p.vx * h, p.vy * h, p.vz * h);
            if (step > 1e-4) {
              tmpO.set(p.x, p.y, p.z);
              tmpD.set(p.vx * h, p.vy * h, p.vz * h).divideScalar(step);
              const hit = world.raycast(tmpO, tmpD, step + 0.05);
              if (hit >= 0 && hit <= step) {
                if (p.kind === "snowball") {
                  self.splash(p.x + tmpD.x * hit, p.y + tmpD.y * hit, p.z + tmpD.z * hit, 10);
                  self.remove(p);
                  break;
                }
                // frisbee bounces off a wall and drops
                p.vx *= -0.3;
                p.vz *= -0.3;
                p.vy = Math.min(p.vy, 0) * 0.5;
                continue;
              }
            }
            p.x += p.vx * h;
            p.y += p.vy * h;
            p.z += p.vz * h;
            const gy = world.heightAt(p.x, p.z);
            if (p.y <= gy + 0.03) {
              p.y = gy + 0.03;
              if (p.kind === "snowball") {
                self.splash(p.x, gy + 0.05, p.z, 8);
                self.remove(p);
                break;
              }
              // frisbee skids along the grass
              p.vy = 0;
              const f = Math.max(0, 1 - 4 * h);
              p.vx *= f;
              p.vz *= f;
              if (Math.hypot(p.vx, p.vz) < 0.4) {
                p.vx = p.vz = 0;
                p.flying = false;
                p.idle = 0;
              }
            }
          }
          if (p.active && p.kind === "frisbee") {
            const sp = Math.hypot(p.vx, p.vz);
            p.spin += dt * (6 + sp * 2.2);
            p.mesh.rotation.set(0, 0, 0);
            // bank slightly into the curve
            p.mesh.rotation.z = p.curve * 1.5;
            p.mesh.rotation.y = p.spin;
          }
          if (p.active) place(p);
          if (p.age > 12) self.remove(p);
        } else {
          p.idle += dt;
          // temp frisbees fade out after a while; world frisbees left far from home return when the player is away
          if (!p.world && p.idle > 25) self.remove(p);
          else if (p.world && p.idle > 60 && Math.hypot(p.x - fx, p.z - fz) > 50 && Math.hypot(p.x - p.homeX, p.z - p.homeZ) > 3) self.remove(p);
        }
      }
      if (pAlive > 0) {
        let alive = 0;
        for (let i = 0; i < MAX_PARTS; i++) {
          if (pLife[i] <= 0) continue;
          pLife[i] -= dt;
          if (pLife[i] <= 0) {
            pPos[i * 3 + 1] = -1000;
            continue;
          }
          alive++;
          pVel[i * 3 + 1] -= G * dt;
          pPos[i * 3] += pVel[i * 3] * dt;
          pPos[i * 3 + 1] += pVel[i * 3 + 1] * dt;
          pPos[i * 3 + 2] += pVel[i * 3 + 2] * dt;
        }
        pGeo.attributes.position.needsUpdate = true;
        pAlive = alive;
      }
    },
    dispose() {
      for (const p of list) group.remove(p.mesh);
      group.remove(points);
      fGeo.dispose();
      sGeo.dispose();
      sMat.dispose();
      for (const m of fMats.values()) m.dispose();
      pGeo.dispose();
      pMat.dispose();
      dotTex.dispose();
    },
  };
  return self;
}

// Simulate a frisbee throw (same physics as update) to find vy so it arrives near (tx, ty, tz).
// Horizontal speed `speed`. Returns [vx, vy, vz]. Used by NPC throws and aim assist. Allocation-free.
const aimOut: [number, number, number] = [0, 0, 0];
export function aimFrisbee(x: number, y: number, z: number, tx: number, ty: number, tz: number, speed: number): [number, number, number] {
  const dx = tx - x, dz = tz - z;
  const d = Math.hypot(dx, dz) || 1;
  const ux = dx / d, uz = dz / d;
  let lo = -4, hi = 10;
  for (let it = 0; it < 14; it++) {
    const vy0 = (lo + hi) / 2;
    // simulate until horizontal distance reached
    let px = 0, py = y, vh = speed, vy = vy0, t = 0;
    const h = 1 / 60;
    while (px < d && t < 6) {
      const lift = Math.min(FLIFT_MAX, FLIFT * vh * vh);
      vy += (lift - G) * h;
      vy *= 1 - FVDAMP * h * (vy < 0 ? 1 : 0.3);
      vh *= 1 - FDRAG * h;
      px += vh * h;
      py += vy * h;
      t += h;
      if (py < ty - 3) break;
    }
    if (py < ty || px < d) lo = vy0;
    else hi = vy0;
  }
  const vy = (lo + hi) / 2;
  aimOut[0] = ux * speed;
  aimOut[1] = vy;
  aimOut[2] = uz * speed;
  return aimOut;
}

// Ballistic snowball aim: vy so it reaches (tx,ty,tz) with horizontal speed `speed`.
export function aimBallistic(x: number, y: number, z: number, tx: number, ty: number, tz: number, speed: number): [number, number, number] {
  const dx = tx - x, dz = tz - z;
  const d = Math.hypot(dx, dz) || 1;
  const t = d / speed;
  aimOut[0] = (dx / d) * speed;
  aimOut[1] = (ty - y + 0.5 * G * t * t) / t;
  aimOut[2] = (dz / d) * speed;
  return aimOut;
}
