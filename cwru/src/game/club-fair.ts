// The Student Activities Fair: tents, tables, signs, string lights and the students behind the tables. All of it is
// four meshes, so more booths cost no draw calls. The students are baked standing still; the real, talking one
// (life-npcs.ts) takes over within a few metres, and its baked twin folds away.

import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { CLUBS, FAIR, boothSpot, type BoothSpot, type Club } from "./club-list";
import { addBooth, DARK, GOLD, Parts, STEEL } from "./club-props";
import type { Avatar, Collider, World } from "./contracts";
import { ENV } from "./render-env";
import { lampsOn } from "./render-lamps";
import { face } from "./type";

export interface FairBooth extends BoothSpot {
  club: Club;
  table: { x: number; z: number };
  staff: { x: number; z: number };
  helper: { x: number; z: number; yaw: number } | null;
}

const at = (s: BoothSpot, lx: number, lz: number) => {
  const c = Math.cos(s.yaw), n = Math.sin(s.yaw);
  return { x: s.x + lx * c + lz * n, z: s.z - lx * n + lz * c };
};

export function fairBooths(): FairBooth[] {
  const out: FairBooth[] = [];
  CLUBS.forEach((club, i) => {
    const s = boothSpot(i);
    if (!s) return;
    const side = i % 2 ? 1 : -1, pair = i % 3 !== 1;
    out.push({
      ...s,
      club,
      table: at(s, 0, -0.7),
      staff: at(s, pair ? 0.4 * side : 0, 0.1),
      helper: pair ? { ...at(s, -0.62 * side, 0.3), yaw: s.yaw + 0.3 * side } : null,
    });
  });
  return out;
}

// ---------------------------------------------------------------------------------------------
// Signs: one sheet, two names across
// ---------------------------------------------------------------------------------------------
const SW = 1024, CELL_W = 512, CELL_H = 76, BANNER_H = 128;

function paintSigns(booths: readonly FairBooth[]): { tex: THREE.CanvasTexture; H: number } {
  const H = BANNER_H + Math.ceil(booths.length / 2) * CELL_H;
  const c = document.createElement("canvas");
  c.width = SW;
  c.height = H;
  const g = c.getContext("2d")!;
  g.textAlign = "center";
  g.textBaseline = "middle";
  const text = (s: string, x: number, y: number, w: number, px: number, font: string) => {
    do g.font = `800 ${px}px ${font}`;
    while (g.measureText(s).width > w && (px -= 2) > 12);
    g.fillStyle = "#ffffff";
    g.fillText(s, x, y);
  };
  g.fillStyle = "#003071";
  g.fillRect(0, 0, SW, BANNER_H);
  text("STUDENT ACTIVITIES FAIR", SW / 2, BANNER_H / 2 + 6, SW - 70, 92, face("block"));
  booths.forEach((b, i) => {
    const x = (i % 2) * CELL_W, y = BANNER_H + Math.floor(i / 2) * CELL_H;
    g.fillStyle = b.club.color;
    g.fillRect(x, y, CELL_W, CELL_H);
    text(b.club.sign, x + CELL_W / 2, y + CELL_H / 2 + 2, CELL_W - 36, 50, face("ui"));
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return { tex, H };
}

// ---------------------------------------------------------------------------------------------
// Students baked where they stand
// ---------------------------------------------------------------------------------------------
class Crowd {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private idx: number[] = [];
  private range: { from: number; count: number }[] = [];
  private full = new Uint32Array(0);
  private index: THREE.BufferAttribute | null = null;
  /** Returns this student's slot. */
  add(a: Avatar, x: number, y: number, z: number, yaw: number): number {
    const root = a.root;
    const p0 = root.position.clone(), r0 = root.rotation.y, v0 = root.visible;
    root.visible = true;
    root.position.set(0, 0, 0);
    root.rotation.y = 0;
    for (let k = 0; k < 4; k++) a.update(0.3, "idle", 0);
    root.updateMatrixWorld(true);
    const from = this.idx.length;
    const v = new THREE.Vector3(), w = new THREE.Vector3(), c = Math.cos(yaw), s = Math.sin(yaw);
    root.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      const C = m.isSkinnedMesh ? m.geometry.attributes.color : null;
      if (!C) return; // (the shirt print is too small to miss)
      const P = m.geometry.attributes.position, N = m.geometry.attributes.normal, I = m.geometry.index;
      const base = this.pos.length / 3;
      for (let i = 0; i < P.count; i++) {
        v.fromBufferAttribute(P, i);
        w.fromBufferAttribute(N, i).multiplyScalar(0.01).add(v);
        m.applyBoneTransform(i, v);
        m.applyBoneTransform(i, w);
        v.applyMatrix4(m.matrixWorld);
        w.applyMatrix4(m.matrixWorld).sub(v).normalize();
        this.pos.push(x + v.x * c + v.z * s, y + v.y, z - v.x * s + v.z * c);
        this.nor.push(w.x * c + w.z * s, w.y, -w.x * s + w.z * c);
        this.col.push(C.getX(i), C.getY(i), C.getZ(i));
      }
      const n = I ? I.count : P.count;
      for (let k = 0; k < n; k++) this.idx.push(base + (I ? I.getX(k) : k));
    });
    root.position.copy(p0);
    root.rotation.y = r0;
    root.visible = v0;
    this.range.push({ from, count: this.idx.length - from });
    return this.range.length - 1;
  }
  mesh(): THREE.Mesh {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(this.nor), 3));
    g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(this.col), 3));
    this.full = new Uint32Array(this.idx);
    this.index = new THREE.BufferAttribute(this.full.slice(), 1);
    this.index.setUsage(THREE.DynamicDrawUsage);
    g.setIndex(this.index);
    this.pos = this.nor = this.col = this.idx = [];
    const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 }));
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }
  show(slot: number, on: boolean) {
    const r = this.range[slot], idx = this.index;
    if (!r || !idx) return;
    const a = idx.array as Uint32Array;
    for (let i = r.from; i < r.from + r.count; i++) a[i] = on ? this.full[i] : this.full[r.from];
    idx.addUpdateRange(r.from, r.count);
    idx.needsUpdate = true;
  }
}

export interface ClubFair {
  group: THREE.Group;
  colliders: Collider[];
  /** Once a frame: which booths have their real student out, and how far away the camera's person is. */
  update(px: number, pz: number, out: (i: number) => boolean): void;
  dispose(): void;
}

/** `staff[i]` is booth i's student; `extra(seed)` makes one more to bake (freed straight after). */
export function* buildFair(world: World, booths: readonly FairBooth[], staff: readonly Avatar[], extra: (seed: number) => Avatar): Generator<void, ClubFair, void> {
  const group = new THREE.Group();
  group.name = "club-fair";
  const p = new Parts(), colliders: Collider[] = [];
  const { tex, H } = paintSigns(booths);
  const signs: THREE.BufferGeometry[] = [];
  const M = new THREE.Matrix4(), up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
  const panel = (w: number, h: number, x: number, y: number, z: number, ry: number, u0: number, v0: number, uw: number, vh: number, base: THREE.Matrix4 | null) => {
    const g = new THREE.PlaneGeometry(w, h);
    g.rotateY(ry).translate(x, y, z);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (u0 + uv.getX(i) * uw) / SW, 1 - (v0 + (1 - uv.getY(i)) * vh) / H);
    if (base) g.applyMatrix4(base);
    signs.push(g);
  };
  const ground: number[] = [];
  for (let i = 0; i < booths.length; i++) {
    const b = booths[i], y = world.heightAt(b.x, b.z);
    ground.push(y);
    M.compose(new THREE.Vector3(b.x, y, b.z), q.setFromAxisAngle(up, b.yaw), one);
    p.base.copy(M);
    addBooth(p, b.club.color, b.club.prop);
    const u0 = (i % 2) * CELL_W, v0 = BANNER_H + Math.floor(i / 2) * CELL_H;
    for (const s of [-1, 1]) panel(3.02, 0.45, 0, 2.43, s * 1.53, s < 0 ? Math.PI : 0, u0, v0, CELL_W, CELL_H, M);
    // (booths face north or south)
    colliders.push({ minX: b.table.x - 0.95, maxX: b.table.x + 0.95, minY: y - 0.3, maxY: y + 0.78, minZ: b.table.z - 0.38, maxZ: b.table.z + 0.38 });
  }
  p.base.identity();
  yield;

  // the banner over the main aisle, and strings of lights
  const bulbs: THREE.BufferGeometry[] = [];
  const string = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, sag: number) => {
    const n = Math.max(4, Math.round(Math.hypot(x1 - x0, z1 - z0) / 0.75));
    let px = x0, py = y0, pz = z0;
    for (let k = 1; k <= n; k++) {
      const t = k / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t, y = y0 + (y1 - y0) * t - sag * 4 * t * (1 - t);
      p.beam(0.014, DARK, px, py, pz, x, y, z);
      if (k < n) bulbs.push(new THREE.IcosahedronGeometry(0.06, 1).translate(x, y - 0.06, z));
      px = x;
      py = y;
      pz = z;
    }
  };
  const zF = FAIR.z + 11.6, bx = FAIR.aisle - 0.1, yF = world.heightAt(FAIR.x, zF);
  for (const s of [-1, 1]) {
    const x = FAIR.x + s * bx;
    p.cyl(0.06, 0.06, 5.4, STEEL, x, yF + 2.3, zF);
    p.ball(0.1, GOLD, x, yF + 5.05, zF);
    colliders.push({ minX: x - 0.1, maxX: x + 0.1, minY: yF - 1, maxY: yF + 4, minZ: zF - 0.1, maxZ: zF + 0.1 });
  }
  p.box(bx * 2 - 0.2, 0.98, 0.04, "#003071", FAIR.x, yF + 4.25, zF);
  for (const s of [-1, 1]) panel(bx * 2 - 0.2, 0.96, FAIR.x, yF + 4.25, zF + s * 0.03, s > 0 ? 0 : Math.PI, 0, 0, SW, BANNER_H, null);
  const peak = (a: number, b: number, sag: number) => {
    if (booths[a] && booths[b]) string(booths[a].x, ground[a] + 3.34, booths[a].z, booths[b].x, ground[b] + 3.34, booths[b].z, sag);
  };
  for (let k = 0; k < 8; k++) peak(8 + k, 16 + k, 0.45);
  peak(11, 12, 0.3);
  peak(19, 20, 0.3);

  const solid = new THREE.Mesh(p.merge(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, side: THREE.DoubleSide }));
  solid.castShadow = solid.receiveShadow = true;
  const signMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.75, emissive: "#ffffff", emissiveMap: tex, emissiveIntensity: 0 });
  const sign = new THREE.Mesh(mergeGeometries(signs)!, signMat);
  const bulbMat = new THREE.MeshStandardMaterial({ color: "#fff2c8", emissive: "#ffc766", emissiveIntensity: 0 });
  const lights = new THREE.Mesh(mergeGeometries(bulbs)!, bulbMat);
  for (const g of [...signs, ...bulbs]) g.dispose();
  yield;

  const crowd = new Crowd(), slot: number[] = [];
  for (let i = 0; i < booths.length; i++) {
    const b = booths[i];
    slot.push(crowd.add(staff[i], b.staff.x, world.heightAt(b.staff.x, b.staff.z), b.staff.z, b.yaw));
    if (b.helper) {
      const a = extra(340 + i * 7);
      crowd.add(a, b.helper.x, world.heightAt(b.helper.x, b.helper.z), b.helper.z, b.helper.yaw);
      a.dispose();
    }
    yield;
  }
  const people = crowd.mesh();
  const meshes = [solid, sign, lights, people];
  group.add(...meshes);
  for (const m of meshes) {
    m.matrixAutoUpdate = false;
    m.updateMatrix();
  }
  const real = booths.map(() => false);
  return {
    group,
    colliders,
    update(px, pz, out) {
      const d = Math.hypot(px - FAIR.x, pz - FAIR.z);
      people.visible = d < 260;
      people.castShadow = d < 70;
      solid.castShadow = d < 140;
      lights.visible = d < 260;
      const on = lampsOn(ENV.night.value);
      bulbMat.emissiveIntensity = 0.15 + on * 2.4;
      signMat.emissiveIntensity = on * 0.22;
      for (let i = 0; i < real.length; i++) {
        const r = out(i);
        if (r !== real[i]) crowd.show(slot[i], !(real[i] = r));
      }
    },
    dispose() {
      for (const m of meshes) {
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
      }
      tex.dispose();
    },
  };
}
