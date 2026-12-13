// Geometry accumulator for merged buildings. One Geo per material; everything is non-indexed triangles with
// position, normal, uv (in texture units chosen by the caller) and vertex color (tint, multiplies the map).
import * as THREE from "three";

export type V3 = [number, number, number];

/** aGround for vertices without a ground reference (the facade shader ignores them). */
export const NO_GROUND = -1e5;

const tmpV = new THREE.Vector3();
const tmpN = new THREE.Vector3();
const nMat = new THREE.Matrix3();

export class Geo {
  p: number[] = [];
  n: number[] = [];
  u: number[] = [];
  c: number[] = [];
  /** Ground height under each vertex (facade walls only, NO_GROUND elsewhere): the facade shader uses it to
   *  drop windows that would sit at or below grade on sloped sites and to draw a plinth at grade. */
  gnd: number[] = [];
  groundFn: ((x: number, z: number) => number) | null = null;
  col = new THREE.Color(1, 1, 1);
  /** Which building each vertex belongs to (buildings-glass.ts: the rooms behind its windows); 0 = none. */
  static room = 0;
  rm: number[] = [];

  setCol(hex: string | number | THREE.Color, k = 1) {
    this.col.set(hex);
    if (k !== 1) this.col.multiplyScalar(k);
    return this;
  }

  vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number) {
    this.p.push(x, y, z);
    this.n.push(nx, ny, nz);
    this.u.push(u, v);
    this.c.push(this.col.r, this.col.g, this.col.b);
    this.gnd.push(this.groundFn ? this.groundFn(x, z) : NO_GROUND);
    this.rm.push(Geo.room);
  }

  // Flat-shaded triangle. uv optional: [u0,v0,u1,v1,u2,v2].
  tri(a: V3, b: V3, c: V3, uv?: number[]) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz);
    if (l < 1e-9) return;
    nx /= l; ny /= l; nz /= l;
    const t = uv ?? [0, 0, 0, 0, 0, 0];
    this.vert(a[0], a[1], a[2], nx, ny, nz, t[0], t[1]);
    this.vert(b[0], b[1], b[2], nx, ny, nz, t[2], t[3]);
    this.vert(c[0], c[1], c[2], nx, ny, nz, t[4], t[5]);
  }

  // Quad a b c d, counter-clockwise seen from the front. uv per corner [ua,va, ub,vb, uc,vc, ud,vd].
  quad(a: V3, b: V3, c: V3, d: V3, uv?: number[]) {
    const t = uv ?? [0, 0, 1, 0, 1, 1, 0, 1];
    this.tri(a, b, c, [t[0], t[1], t[2], t[3], t[4], t[5]]);
    this.tri(a, c, d, [t[0], t[1], t[4], t[5], t[6], t[7]]);
  }

  // Quad that faces toward `out` (a direction), flipping winding if needed.
  quadOut(a: V3, b: V3, c: V3, d: V3, ox: number, oy: number, oz: number, uv?: number[]) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (nx * ox + ny * oy + nz * oz >= 0) this.quad(a, b, c, d, uv);
    else {
      const t = uv ?? [0, 0, 1, 0, 1, 1, 0, 1];
      this.quad(d, c, b, a, [t[6], t[7], t[4], t[5], t[2], t[3], t[0], t[1]]);
    }
  }

  triOut(a: V3, b: V3, c: V3, ox: number, oy: number, oz: number, uv?: number[]) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const t = uv ?? [0, 0, 1, 0, 0.5, 1];
    if (nx * ox + ny * oy + nz * oz >= 0) this.tri(a, b, c, t);
    else this.tri(a, c, b, [t[0], t[1], t[4], t[5], t[2], t[3]]);
  }

  // Vertical wall strip from (ax,az) to (bx,bz), y0..y1, facing outward normal (computed from direction,
  // outward = (dz, -dx) for a positive-area ring). u in meters along the wall starting at u0, v = y - vBase.
  wall(ax: number, az: number, bx: number, bz: number, y0: number, y1: number, u0: number, u1: number, vBase: number) {
    this.quad([ax, y0, az], [bx, y0, bz], [bx, y1, bz], [ax, y1, az], [u0, y0 - vBase, u1, y0 - vBase, u1, y1 - vBase, u0, y1 - vBase]);
  }

  // Box centered at (x, y + h/2, z) rotated by yaw (three.js rotation.y). World-space uv in meters.
  box(x: number, y: number, z: number, w: number, h: number, d: number, yaw = 0, bottom = false) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const P = (lx: number, ly: number, lz: number): V3 => [x + lx * c + lz * s, y + ly, z - lx * s + lz * c];
    const W = w / 2, D = d / 2;
    const v = [P(-W, 0, D), P(W, 0, D), P(W, h, D), P(-W, h, D), P(-W, 0, -D), P(W, 0, -D), P(W, h, -D), P(-W, h, -D)];
    const uvw = (a: number, b: number) => [0, 0, a, 0, a, b, 0, b];
    this.quad(v[0], v[1], v[2], v[3], uvw(w, h)); // +z
    this.quad(v[5], v[4], v[7], v[6], uvw(w, h)); // -z
    this.quad(v[1], v[5], v[6], v[2], uvw(d, h)); // +x
    this.quad(v[4], v[0], v[3], v[7], uvw(d, h)); // -x
    this.quad(v[3], v[2], v[6], v[7], uvw(w, d)); // top
    if (bottom) this.quad(v[4], v[5], v[1], v[0], uvw(w, d));
  }

  // Merge a three.js primitive (indexed or not) transformed by m. uvMode: "geo" keeps its uv scaled by uvScale,
  // "world" projects uv from world position (meters) by dominant normal axis.
  add(src: THREE.BufferGeometry, m: THREE.Matrix4, uvMode: "geo" | "world" = "world", uvScale = 1) {
    const g = src.index ? src.toNonIndexed() : src;
    const pos = g.getAttribute("position");
    const nor = g.getAttribute("normal");
    const uv = g.getAttribute("uv");
    nMat.getNormalMatrix(m);
    for (let i = 0; i < pos.count; i++) {
      tmpV.fromBufferAttribute(pos, i).applyMatrix4(m);
      if (nor) tmpN.fromBufferAttribute(nor, i).applyMatrix3(nMat).normalize();
      else tmpN.set(0, 1, 0);
      let u = 0, v = 0;
      if (uvMode === "geo" && uv) {
        u = uv.getX(i) * uvScale;
        v = uv.getY(i) * uvScale;
      } else {
        const ax = Math.abs(tmpN.x), ay = Math.abs(tmpN.y), az = Math.abs(tmpN.z);
        if (ay > ax && ay > az) { u = tmpV.x; v = tmpV.z; }
        else if (ax > az) { u = tmpV.z; v = tmpV.y; }
        else { u = tmpV.x; v = tmpV.y; }
      }
      this.vert(tmpV.x, tmpV.y, tmpV.z, tmpN.x, tmpN.y, tmpN.z, u, v);
    }
    if (g !== src) g.dispose();
  }

  get count() {
    return this.p.length / 3;
  }

  /** rooms: turns each vertex's building number (and facing) into its aRoom attribute (glass-bearing materials only). */
  build(rooms?: (id: number, x: number, z: number, nx: number, nz: number) => [number, number, number]): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute("aGround", new THREE.Float32BufferAttribute(this.gnd, 1));
    if (rooms) {
      const a = new Float32Array(this.rm.length * 3);
      this.rm.forEach((id, i) => a.set(rooms(id, this.p[i * 3], this.p[i * 3 + 2], this.n[i * 3], this.n[i * 3 + 2]), i * 3));
      g.setAttribute("aRoom", new THREE.BufferAttribute(a, 3));
    }
    g.computeBoundingSphere();
    g.computeBoundingBox();
    this.p = [];
    this.n = [];
    this.u = [];
    this.c = [];
    this.gnd = [];
    this.rm = [];
    return g;
  }
}

// Local frame for hand-built models: origin (ox, oy, oz), rotation yaw. Converts local (x, y, z) to world.
export class Frame {
  c: number;
  s: number;
  constructor(public ox: number, public oy: number, public oz: number, public yaw: number) {
    this.c = Math.cos(yaw);
    this.s = Math.sin(yaw);
  }
  p(x: number, y: number, z: number): V3 {
    return [this.ox + x * this.c + z * this.s, this.oy + y, this.oz - x * this.s + z * this.c];
  }
  // Matrix for merging primitives positioned in local space.
  m(x: number, y: number, z: number, ry = 0, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0): THREE.Matrix4 {
    const w = this.p(x, y, z);
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, this.yaw + ry, rz, "YXZ"));
    return new THREE.Matrix4().compose(new THREE.Vector3(w[0], w[1], w[2]), q, new THREE.Vector3(sx, sy, sz));
  }
  // Box in local space: center x,z, bottom y.
  box(g: Geo, x: number, y: number, z: number, w: number, h: number, d: number, ry = 0) {
    const w0 = this.p(x, y, z);
    g.box(w0[0], w0[1], w0[2], w, h, d, this.yaw + ry);
  }
}
