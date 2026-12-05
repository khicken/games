// Tiny modelling kit: merge primitive parts (with per-part vertex colors) into one BufferGeometry.
// Used for tree and prop variants that are then drawn with InstancedMesh.

import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _d = new THREE.Vector3();

export class Kit {
  private parts: THREE.BufferGeometry[] = [];
  add(g: THREE.BufferGeometry, color: THREE.ColorRepresentation, m?: THREE.Matrix4): this {
    const geo = g.index ? g.toNonIndexed() : g;
    if (geo !== g) g.dispose();
    geo.deleteAttribute("uv");
    if (m) geo.applyMatrix4(m);
    const c = new THREE.Color(color);
    const n = geo.getAttribute("position").count;
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
    }
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    if (!geo.getAttribute("normal")) geo.computeVertexNormals();
    this.parts.push(geo);
    return this;
  }
  box(w: number, h: number, d: number, x: number, y: number, z: number, color: THREE.ColorRepresentation, rotY = 0, rotX = 0, rotZ = 0): this {
    _m.makeRotationFromEuler(new THREE.Euler(rotX, rotY, rotZ));
    _m.setPosition(x, y, z);
    return this.add(new THREE.BoxGeometry(w, h, d), color, _m.clone());
  }
  cyl(rTop: number, rBot: number, h: number, seg: number, x: number, y: number, z: number, color: THREE.ColorRepresentation, open = false): this {
    _m.makeTranslation(x, y + h / 2, z);
    return this.add(new THREE.CylinderGeometry(rTop, rBot, h, seg, 1, open), color, _m.clone());
  }
  /** Tapered cylinder from a to b. */
  limb(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, seg: number, color: THREE.ColorRepresentation): this {
    _d.subVectors(b, a);
    const L = _d.length();
    _q.setFromUnitVectors(_up, _d.normalize());
    _p.addVectors(a, b).multiplyScalar(0.5);
    _s.set(1, 1, 1);
    _m.compose(_p, _q, _s);
    return this.add(new THREE.CylinderGeometry(r1, r0, L, seg, 1, true), color, _m.clone());
  }
  sphere(r: number, x: number, y: number, z: number, color: THREE.ColorRepresentation, detail = 0, sx = 1, sy = 1, sz = 1): this {
    _m.makeScale(sx, sy, sz);
    _m.setPosition(x, y, z);
    return this.add(new THREE.IcosahedronGeometry(r, detail), color, _m.clone());
  }
  cone(r: number, h: number, seg: number, x: number, y: number, z: number, color: THREE.ColorRepresentation): this {
    _m.makeTranslation(x, y + h / 2, z);
    return this.add(new THREE.ConeGeometry(r, h, seg, 1, false), color, _m.clone());
  }
  build(): THREE.BufferGeometry {
    const g = mergeGeometries(this.parts, false)!;
    for (const p of this.parts) p.dispose();
    this.parts = [];
    g.computeBoundingSphere();
    return g;
  }
}

/**
 * Direct vertex builder for large static structures (bridges, track, walls): pushes indexed quads with vertex
 * colours into flat arrays, so thousands of parts cost no per-part geometry objects. Winding is not kept
 * consistent: draw with side = DoubleSide (three flips the normal on back faces).
 */
export class Mesher {
  pos: number[] = [];
  col: number[] = [];
  idx: number[] = [];
  private c = new THREE.Color();
  get verts() {
    return this.pos.length / 3;
  }
  /** Quad through four corners [x, y, z] in order around the edge. */
  quad(a: number[], b: number[], c: number[], d: number[], color: THREE.ColorRepresentation, shade = 1): this {
    const v = this.verts;
    this.c.set(color).multiplyScalar(shade);
    for (const p of [a, b, c, d]) {
      this.pos.push(p[0], p[1], p[2]);
      this.col.push(this.c.r, this.c.g, this.c.b);
    }
    this.idx.push(v, v + 1, v + 2, v, v + 2, v + 3);
    return this;
  }
  /**
   * Prism between ground points a and b, `w` wide (centred), top at topA/topB and bottom at botA/botB:
   * a sloped beam, deck slab, wall or rail. `caps` adds the end faces.
   */
  prism(ax: number, az: number, bx: number, bz: number, w: number, topA: number, topB: number, botA: number, botB: number, color: THREE.ColorRepresentation, caps = true): this {
    const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz) || 1, nx = (-dz / L) * w * 0.5, nz = (dx / L) * w * 0.5;
    const aLt = [ax + nx, topA, az + nz], aRt = [ax - nx, topA, az - nz], bLt = [bx + nx, topB, bz + nz], bRt = [bx - nx, topB, bz - nz];
    const aLb = [ax + nx, botA, az + nz], aRb = [ax - nx, botA, az - nz], bLb = [bx + nx, botB, bz + nz], bRb = [bx - nx, botB, bz - nz];
    this.quad(aLt, bLt, bRt, aRt, color);
    this.quad(aLb, aRb, bRb, bLb, color, 0.7);
    this.quad(aLt, aLb, bLb, bLt, color, 0.9);
    this.quad(aRt, bRt, bRb, aRb, color, 0.9);
    if (caps) {
      this.quad(aLt, aRt, aRb, aLb, color, 0.85);
      this.quad(bLt, bLb, bRb, bRt, color, 0.85);
    }
    return this;
  }
  /**
   * Sweep an open cross-section along samples (x, y, z with left normal nx, nz): profile points are
   * [offset to the left, dy]. Vertices are shared along the path, so normals are smooth along it and flat across.
   */
  extrude(S: { x: number; y: number; z: number; nx: number; nz: number }[], prof: number[][], color: THREE.ColorRepresentation): this {
    if (S.length < 2) return this;
    this.c.set(color);
    for (let k = 0; k + 1 < prof.length; k++) {
      const b0 = this.verts, shade = k === 0 || k === prof.length - 2 ? 0.9 : 1;
      for (let i = 0; i < S.length; i++) {
        const s = S[i];
        for (const [o, dy] of [prof[k], prof[k + 1]]) {
          this.pos.push(s.x + s.nx * o, s.y + dy, s.z + s.nz * o);
          this.col.push(this.c.r * shade, this.c.g * shade, this.c.b * shade);
        }
        if (i > 0) {
          const p = b0 + (i - 1) * 2, q = b0 + i * 2;
          this.idx.push(p, p + 1, q + 1, p, q + 1, q);
        }
      }
    }
    return this;
  }
  /** Flat horizontal polygon at height y from a triangulation (pts + triangle indices). */
  poly(pts: [number, number][], tris: number[], y: number, color: THREE.ColorRepresentation, shade = 1): this {
    const v = this.verts;
    this.c.set(color).multiplyScalar(shade);
    for (const [x, z] of pts) {
      this.pos.push(x, y, z);
      this.col.push(this.c.r, this.c.g, this.c.b);
    }
    for (const t of tris) this.idx.push(v + t);
    return this;
  }
  /** Axis-aligned square column from y0 to y1. */
  column(x: number, z: number, y0: number, y1: number, s: number, color: THREE.ColorRepresentation): this {
    return this.prism(x, z - s / 2, x, z + s / 2, s, y1, y1, y0, y0, color);
  }
  build(): THREE.BufferGeometry | null {
    if (!this.idx.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    g.computeVertexNormals();
    g.computeBoundingSphere();
    this.pos = [];
    this.col = [];
    this.idx = [];
    return g;
  }
}
