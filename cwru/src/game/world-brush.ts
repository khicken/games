// What gives way and what does not: trunks and leg-thick limbs stop you as round posts of their real size; twigs,
// low boughs, hedges and shrubs only slow you, bend away from each body and spring back, with a soft rustle.
//  - collide / raycast: called by world.ts after its boxes
//  - density: how thick the greenery is round a body (0..1), which player.ts turns into a slower walk
//  - update: the bodies near the camera, through a springy lag, into BEND, which the vertex shaders read (BEND_GLSL)

import * as THREE from "three";
import type { GameEvent, Quality } from "./contracts";
import { ENV } from "./render-env";
import { DAY } from "./season";
import type { TreeBody } from "./world-trees";

const N = 5; // bodies that bend things at once: you and the nearest four
export const BEND = { uBend: { value: Array.from({ length: N }, () => new THREE.Vector4()) } };
/** vec3 bendBy(world position): how far greenery there is pushed. x, feet y, z, reach (0 = nobody) per body. */
export const BEND_GLSL = /* glsl */ `
uniform vec4 uBend[${N}];
vec3 bendBy(vec3 w) {
  vec3 o = vec3(0.0);
  for (int i = 0; i < ${N}; i++) {
    vec4 b = uBend[i];
    vec2 d = w.xz - b.xz;
    float r = length(d) + 1e-3, h = w.y - b.y;
    if (b.w <= 0.0 || r > b.w || h > 2.8) continue;
    float k = (1.0 - r / b.w);
    k = k * (2.0 - k) * smoothstep(0.0, 0.5, h) * (1.0 - smoothstep(1.8, 2.8, h)) * smoothstep(0.0, 0.5, b.w);
    o.xz += d / r * k * 0.6;
    o.y -= k * 0.15;
  }
  return o;
}`;

/**
 * Greenery inside a merged mesh bends too: its vertices are marked with a negative red (limp), which the shader turns
 * back into the colour. Call on the material after any other onBeforeCompile.
 */
export function bendMarked<T extends THREE.Material>(mat: T, on: boolean): T {
  const prev = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.onBeforeCompile = (sh, r) => {
    prev.call(mat, sh, r);
    Object.assign(sh.uniforms, BEND);
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>" + (on ? BEND_GLSL : "")).replace("#include <color_vertex>", "#include <color_vertex>\n  vColor = abs(vColor);");
    if (on) sh.vertexShader = sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n  if (color.r < 0.0) transformed += bendBy(transformed) * 0.6;");
  };
  mat.customProgramCacheKey = () => key + "bend" + on;
  return mat;
}
/** Marks a geometry's vertex colours (bendMarked). */
export function limp<T extends THREE.BufferGeometry>(g: T): T {
  const c = g.getAttribute("color");
  for (let i = 0; i < c.count; i++) c.setX(i, -Math.max(0.004, c.getX(i)));
  return g;
}

/** A hedge or shrub to wade through: centre, unit direction along it, half length, half width, top above ground, density (2). */
export interface Hedge { x: number; z: number; tx: number; tz: number; hl: number; hw: number; y: number; top: number; k?: number }
let hedges: Hedge[] = [];
export const addHedge = (h: Hedge) => void hedges.push(h);
export const resetHedges = () => void (hedges = []);

/** Lowest greenery over each half-unit square of a tree shape (10 m reference tree), for twigs and for leaves. */
const G = 28, Q = 0.5;
interface LowMap { wood: Float32Array; leaf: Float32Array; min: number }
function lowMap(body: TreeBody["shape"]): LowMap {
  const wood = new Float32Array(G * G).fill(99), leaf = new Float32Array(G * G).fill(99);
  let min = 99;
  for (const c of body.cards) {
    if (c.c.y - 1.2 > 6) continue;
    const m = c.leaf ? leaf : wood;
    for (let a = -0.6; a <= 0.61; a += 0.3)
      for (let b = -0.6; b <= 0.61; b += 0.3) {
        const x = c.c.x + c.r.x * a + c.u.x * b, y = c.c.y + c.r.y * a + c.u.y * b, z = c.c.z + c.r.z * a + c.u.z * b;
        const i = Math.floor(x / Q + G / 2), j = Math.floor(z / Q + G / 2);
        if (i < 0 || j < 0 || i >= G || j >= G) continue;
        m[j * G + i] = Math.min(m[j * G + i], y);
        min = Math.min(min, y);
      }
  }
  return { wood, leaf, min };
}

export interface Brush {
  /** Trunks and thick limbs: pushes pos out sideways. */
  collide(pos: THREE.Vector3, radius: number, height: number): boolean;
  /** Distance to the first trunk along unit d, or -1. `soft` (camera): only a thick trunk, or one the far end would sit in. */
  raycast(o: THREE.Vector3, d: THREE.Vector3, maxDist: number, soft: boolean): number;
  /** 0 open air .. 1 thick greenery round a body standing at (x, y, z). Hedges count 2 (slower). */
  density(x: number, y: number, z: number): number;
  update(dt: number, bodies: readonly Body[]): GameEvent[];
  readonly group: THREE.Group;
  dispose(): void;
}
export interface Body { id: string; x: number; y: number; z: number; speed: number; me?: boolean }

const CELL = 8;
const THICK = 0.25 + 0.4; // a trunk this wide hides you, so the camera comes round in front of it; thinner ones it passes
const key = (i: number, j: number) => (i + 4096) * 8192 + j + 4096;

export function createBrush(trees: TreeBody[], groundAt: (x: number, z: number) => number, quality: Quality): Brush {
  const lows = new Map<TreeBody["shape"], LowMap>();
  const solid = new Map<number, TreeBody[]>(), soft = new Map<number, TreeBody[]>(), hedgeAt = new Map<number, Hedge[]>();
  const put = <T>(m: Map<number, T[]>, x: number, z: number, r: number, v: T) => {
    for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++)
      for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) {
        const k = key(i, j), l = m.get(k);
        if (l) l.push(v);
        else m.set(k, [v]);
      }
  };
  for (const t of trees) {
    let lm = lows.get(t.shape);
    if (!lm) lows.set(t.shape, (lm = lowMap(t.shape)));
    put(solid, t.x, t.z, 2.6, t);
    if (lm.min * t.sy < 1.75) put(soft, t.x, t.z, Math.min(7, 5 * t.sx), t);
  }
  for (const h of hedges) put(hedgeAt, h.x, h.z, h.hl + h.hw + 0.5, h);

  // ---- solid wood of a tree near the ground, in world metres: [ax ay az ar bx by bz br trunk?]..., worked out when first needed
  const segs = new WeakMap<TreeBody, Float32Array>();
  const _a = new THREE.Vector3(), _b = new THREE.Vector3();
  const wood = (t: TreeBody) => {
    let s = segs.get(t);
    if (s) return s;
    const out: number[] = [], foot = t.m.elements[13];
    t.shape.tubes.forEach((tube, ti) => {
      for (let i = 0; i + 1 < tube.pts.length; i++) {
        _a.copy(tube.pts[i]).applyMatrix4(t.m);
        _b.copy(tube.pts[i + 1]).applyMatrix4(t.m);
        if (Math.min(_a.y, _b.y) > foot + 2.6) continue;
        const ra = tube.rad[i] * t.sx, rb = tube.rad[i + 1] * t.sx;
        if (ti > 1 && Math.max(ra, rb) < 0.075) continue; // thinner than a leg: it gives
        out.push(_a.x, _a.y, _a.z, ra, _b.x, _b.y, _b.z, rb, ti > 1 ? 0 : 1);
      }
    });
    segs.set(t, (s = new Float32Array(out)));
    return s;
  };

  const collide = (pos: THREE.Vector3, radius: number, height: number) => {
    const l = solid.get(key(Math.floor(pos.x / CELL), Math.floor(pos.z / CELL)));
    if (!l) return false;
    let hit = false;
    const body = radius * 0.8; // shoulders turn past bark
    for (const t of l) {
      if ((t.x - pos.x) ** 2 + (t.z - pos.z) ** 2 > 9) continue;
      const s = wood(t);
      for (let i = 0; i < s.length; i += 9) {
        // a limb stops you anywhere between shin and head; a trunk is one circle at chest height, so nothing to snag on
        const y0 = pos.y + (s[i + 8] ? height * 0.6 : 0.35), y1 = s[i + 8] ? y0 : pos.y + height;
        const ay = s[i + 1], by = s[i + 5], dy = by - ay;
        let f0 = 0, f1 = 1;
        if (Math.abs(dy) < 1e-4) {
          if (ay < y0 || ay > y1) continue;
        } else {
          f0 = (y0 - ay) / dy;
          f1 = (y1 - ay) / dy;
          if (f0 > f1) [f0, f1] = [f1, f0];
          f0 = Math.max(0, f0);
          f1 = Math.min(1, f1);
          if (f0 > f1) continue;
        }
        const dx = s[i + 4] - s[i], dz = s[i + 6] - s[i + 2], L = dx * dx + dz * dz;
        const f = L < 1e-6 ? f0 : Math.max(f0, Math.min(f1, ((pos.x - s[i]) * dx + (pos.z - s[i + 2]) * dz) / L));
        const R = s[i + 3] + (s[i + 7] - s[i + 3]) * f + body;
        let ox = pos.x - s[i] - dx * f, oz = pos.z - s[i + 2] - dz * f;
        const d2 = ox * ox + oz * oz;
        if (d2 >= R * R) continue;
        hit = true;
        const d = Math.sqrt(d2);
        if (d < 1e-4) {
          ox = 1;
          oz = 0;
        } else {
          ox /= d;
          oz /= d;
        }
        pos.x += ox * (R - d);
        pos.z += oz * (R - d);
      }
    }
    return hit;
  };

  const raycast = (o: THREE.Vector3, d: THREE.Vector3, maxDist: number, far: boolean) => {
    let best = -1;
    const flat = d.x * d.x + d.z * d.z;
    if (flat < 1e-6) return best;
    const seen = (t: TreeBody) => {
      const ex = t.x - o.x, ez = t.z - o.z, b = (ex * d.x + ez * d.z) / flat, r = t.shape.tubes[0].rad[0] * 0.8 * t.sx + (far ? 0.25 : 0);
      const off2 = (ex - d.x * b) ** 2 + (ez - d.z * b) ** 2;
      if (off2 >= r * r) return;
      const half = Math.sqrt((r * r - off2) / flat), e = b - half;
      if (e < 0 || e > maxDist || (far && r < THICK && b + half < maxDist) || (best >= 0 && e >= best)) return;
      const y = o.y + d.y * e - t.m.elements[13];
      if (y > 0 && y < 4.5 * t.sy) best = e;
    };
    let last = NaN;
    for (let s = 0; s <= maxDist + 2; s += 2) {
      const q = Math.min(s, maxDist), k = key(Math.floor((o.x + d.x * q) / CELL), Math.floor((o.z + d.z * q) / CELL));
      if (k !== last) for (const t of solid.get((last = k)) ?? []) seen(t);
      if (best >= 0 && best < q) break;
    }
    return best;
  };

  let leafOf: TreeBody | null = null; // the tree last found by density()
  const density = (x: number, y: number, z: number) => {
    let k = 0;
    leafOf = null;
    const c = key(Math.floor(x / CELL), Math.floor(z / CELL));
    for (const t of soft.get(c) ?? []) {
      const e = t.m.elements, dx = x - t.x, dz = z - t.z, up = y - e[13];
      if (up < -1.5 || up > 4) continue;
      // into the tree's own frame (turned and stretched)
      const lx = (dx * e[0] + dz * e[2]) / (e[0] * e[0] + e[2] * e[2]), lz = (dx * e[8] + dz * e[10]) / (e[8] * e[8] + e[10] * e[10]);
      const i = Math.floor(lx / Q + G / 2), j = Math.floor(lz / Q + G / 2);
      if (i < 0 || j < 0 || i >= G || j >= G) continue;
      const lm = lows.get(t.shape)!, n = j * G + i, low = Math.min(lm.wood[n], t.dens > 0.25 ? lm.leaf[n] : 99) * t.sy - up;
      const q = Math.max(0, Math.min(1, (1.85 - low) / 0.7));
      if (q > k) {
        k = q;
        leafOf = t;
      }
    }
    for (const h of hedgeAt.get(c) ?? []) {
      if (y > h.y + h.top - 0.15 || y < h.y - 1) continue;
      const dx = x - h.x, dz = z - h.z;
      if (Math.abs(dx * h.tx + dz * h.tz) < h.hl + 0.15 && Math.abs(dx * h.tz - dz * h.tx) < h.hw + 0.15) k = Math.max(k, h.k ?? 2);
    }
    return k;
  };

  // ---- bodies: each drags a springy point behind it, so twigs lag, overshoot and settle
  interface Slot { id: string; x: number; y: number; z: number; vx: number; vz: number; w: number; tx: number; tz: number; seen: boolean; cd: number }
  const slots: Slot[] = [];
  const events: GameEvent[] = [];

  // a few leaves or a dust of snow: one small instanced mesh, hidden (no draw call) when nothing is falling
  const NP = 36, group = new THREE.Group();
  const pGeo = new THREE.PlaneGeometry(0.07, 0.05), pMat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  const mesh = new THREE.InstancedMesh(pGeo, pMat, NP);
  mesh.name = "brush-bits";
  mesh.frustumCulled = mesh.visible = false;
  group.add(mesh);
  const bits = Array.from({ length: NP }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, spin: 0, snow: false }));
  let nextBit = 0, anyBits = false;
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), white = new THREE.Color(0.9, 0.93, 0.97);
  const shed = (b: Body, t: TreeBody | null) => {
    const snow = ENV.snow.value > 0.4, leaf = !!t && t.dens > 0.04 && t.leaf && DAY > 262;
    if (!snow && !leaf) return;
    const n = snow ? 7 : 3;
    for (let i = 0; i < n; i++) {
      const p = bits[nextBit];
      const a = Math.random() * 6.28, r = 0.3 + Math.random() * 0.5;
      Object.assign(p, { x: b.x + Math.cos(a) * r, y: b.y + 1.2 + Math.random() * 0.9, z: b.z + Math.sin(a) * r, vx: (Math.random() - 0.5) * 0.8, vy: 0.2, vz: (Math.random() - 0.5) * 0.8, t: 2.6, spin: Math.random() * 6, snow });
      mesh.setColorAt(nextBit, snow ? white : t!.leaf!);
      nextBit = (nextBit + 1) % NP;
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    anyBits = true;
  };

  const bends = quality !== "low";
  const update = (dt: number, bodies: readonly Body[]) => {
    events.length = 0;
    for (const s of slots) s.seen = false;
    for (let i = 0; i < Math.min(N, bodies.length); i++) {
      const b = bodies[i];
      let s = slots.find((q) => q.id === b.id);
      if (!s) {
        if (slots.length >= N) continue;
        slots.push((s = { id: b.id, x: b.x, y: b.y, z: b.z, vx: 0, vz: 0, w: 0, tx: b.x, tz: b.z, seen: true, cd: 0 }));
      }
      s.seen = true;
      const jump = (b.x - s.tx) ** 2 + (b.z - s.tz) ** 2 > 25;
      s.tx = b.x;
      s.tz = b.z;
      s.y = b.y;
      if (jump) {
        s.x = b.x;
        s.z = b.z;
        s.vx = s.vz = 0;
      }
      const k = density(b.x, b.y, b.z);
      s.cd -= dt;
      if (k > 0.25 && b.speed > 0.7 && s.cd <= 0) {
        s.cd = b.speed > 3 ? 0.34 : 0.6;
        events.push({ t: "rustle", x: b.x, z: b.z, k: Math.min(1, k) * Math.min(1, 0.35 + b.speed / 7), me: !!b.me });
        shed(b, leafOf);
      }
    }
    for (let i = slots.length - 1; i >= 0; i--) {
      const s = slots[i];
      s.w += ((s.seen ? 1.35 : 0) - s.w) * (1 - Math.exp(-dt * 6));
      const h = Math.min(dt, 0.033);
      s.vx += ((s.tx - s.x) * 190 - s.vx * 15) * h;
      s.vz += ((s.tz - s.z) * 190 - s.vz * 15) * h;
      s.x += s.vx * h;
      s.z += s.vz * h;
      if (!s.seen && s.w < 0.05) slots.splice(i, 1);
    }
    for (let i = 0; i < N; i++) {
      const s = slots[i];
      if (s && bends) BEND.uBend.value[i].set(s.x, s.y, s.z, s.w);
      else BEND.uBend.value[i].w = 0;
    }
    if (anyBits) {
      anyBits = false;
      for (let i = 0; i < NP; i++) {
        const p = bits[i];
        if (p.t > 0) {
          p.t -= dt;
          p.vy = Math.max(p.snow ? -1.5 : -0.75, p.vy - dt * 4);
          p.vx *= 1 - dt;
          p.vz *= 1 - dt;
          p.x += (p.vx + Math.sin(p.t * 5 + p.spin) * (p.snow ? 0.1 : 0.35)) * dt;
          p.z += p.vz * dt;
          p.y += p.vy * dt;
          if (p.y < groundAt(p.x, p.z) + 0.03) p.t = 0;
          anyBits ||= p.t > 0;
        }
        const live = p.t > 0 ? Math.min(1, p.t * 3) : 0;
        _m.compose(_p.set(p.x, p.y, p.z), _q.setFromEuler(_e.set(p.spin + p.t * 3, p.spin * 2 + p.t * 2, 0)), _s.setScalar(p.snow ? live * 0.45 : live));
        mesh.setMatrixAt(i, _m);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
    mesh.visible = anyBits;
    return events;
  };

  return {
    group,
    collide,
    raycast,
    density,
    update,
    dispose() {
      for (const v of BEND.uBend.value) v.w = 0;
      mesh.dispose();
      pGeo.dispose();
      pMat.dispose();
    },
  };
}
