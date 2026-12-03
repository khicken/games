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
