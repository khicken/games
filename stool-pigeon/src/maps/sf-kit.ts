import * as THREE from "three";

// Collects painted shapes and bakes them into a few merged meshes with vertex colors.
export type Opt = { rx?: number; ry?: number; rz?: number; ch?: number; glow?: boolean; flat?: boolean; sx?: number; sz?: number };
type Buf = { p: number[]; n: number[]; c: number[]; u: number[] };
const buf = (): Buf => ({ p: [], n: [], c: [], u: [] });

const colors = new Map<string, THREE.Color>();
const col = (c: string) => { let v = colors.get(c); if (!v) colors.set(c, (v = new THREE.Color(c))); return v; };
const v3 = () => new THREE.Vector3();
const A = v3(), B = v3(), C = v3(), N = v3(), E = new THREE.Euler(), Q = new THREE.Quaternion(), S = v3(), T = v3(), M = new THREE.Matrix4(), L = new THREE.Matrix4();

// Sign atlas: one canvas for all text and paintings.
export class Atlas {
  readonly cv = document.createElement("canvas");
  readonly g: CanvasRenderingContext2D;
  private x = 4; private y = 4; private row = 0;
  constructor(readonly size: number, readonly ppm: number) { this.cv.width = this.cv.height = size; this.g = this.cv.getContext("2d")!; }
  // Draws in meters. Returns the uv rectangle.
  add(w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, ppm = this.ppm): [number, number, number, number] {
    const pw = Math.ceil(w * ppm), ph = Math.ceil(h * ppm);
    if (this.x + pw + 4 > this.size) { this.x = 4; this.y += this.row + 6; this.row = 0; }
    if (this.y + ph > this.size) throw new Error("sf sign atlas is full");
    const g = this.g;
    g.save(); g.translate(this.x, this.y); g.beginPath(); g.rect(-1, -1, pw + 2, ph + 2); g.clip(); g.scale(ppm, ppm); draw(g, w, h); g.restore();
    const s = this.size, r: [number, number, number, number] = [this.x / s, 1 - (this.y + ph) / s, (this.x + pw) / s, 1 - this.y / s];
    this.x += pw + 6; this.row = Math.max(this.row, ph);
    return r;
  }
}

export class Kit {
  private lit: Buf[]; private glowB = buf(); private signB = buf();
  private stack: THREE.Matrix4[] = [new THREE.Matrix4()];
  private seed = 7;
  tris = 0;
  constructor(readonly low: boolean, readonly atlas: Atlas | null, private cols = 1, private x0 = 0, private x1 = 1) { this.lit = Array.from({ length: cols }, buf); }
  rnd() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; }
  push(x: number, y: number, z: number, ry = 0, s = 1) {
    this.stack.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(s, s, s)).premultiply(this.stack[this.stack.length - 1]));
  }
  pop() { this.stack.pop(); }
  private local(x: number, y: number, z: number, o: Opt, sx = 1, sy = 1, sz = 1) {
    return M.compose(T.set(x, y, z), Q.setFromEuler(E.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0)), S.set(sx, sy, sz)).premultiply(this.stack[this.stack.length - 1]);
  }
  private target(m: THREE.Matrix4, glow?: boolean) {
    if (glow) return this.glowB;
    const i = Math.floor(((m.elements[12] - this.x0) / (this.x1 - this.x0)) * this.cols);
    return this.lit[Math.max(0, Math.min(this.cols - 1, i))];
  }
  private tint(b: Buf, y: number, c: THREE.Color, k: number, glow?: boolean) {
    // Darker near the floor: painted contact shade.
    const f = glow ? 1 : k * (0.62 + 0.38 * Math.max(0, Math.min(1, (y + 0.05) / 0.75)));
    b.c.push(c.r * f, c.g * f, c.b * f);
  }
  private tri(b: Buf, m: THREE.Matrix4, a: number[], q: number[], r: number[], c: THREE.Color, k: number, glow?: boolean, out?: THREE.Vector3) {
    A.set(a[0], a[1], a[2]); B.set(q[0], q[1], q[2]); C.set(r[0], r[1], r[2]);
    if (out) { N.copy(B).sub(A).cross(S.copy(C).sub(A)); if (N.dot(out) < 0) { S.copy(B); B.copy(C); C.copy(S); } }
    A.applyMatrix4(m); B.applyMatrix4(m); C.applyMatrix4(m);
    N.copy(B).sub(A).cross(S.copy(C).sub(A)).normalize();
    for (const v of [A, B, C]) { b.p.push(v.x, v.y, v.z); b.n.push(N.x, N.y, N.z); this.tint(b, v.y, c, k, glow); }
    this.tris++;
  }
  // y is the bottom of the box.
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: string, o: Opt = {}) {
    const m = L.copy(this.local(x, y + h / 2, z, o)), b = this.target(m, o.glow), c = col(color), k = 0.96 + this.rnd() * 0.08;
    const H = [w / 2, h / 2, d / 2], min = Math.min(w, h, d);
    const t = o.ch ?? (min < 0.09 || this.low ? 0 : Math.min(0.07, min * 0.2));
    const pt = (s: number[], ax: number) => s.map((v, i) => v * (i === ax ? H[i] : H[i] - t));
    const out = new THREE.Vector3();
    for (let ax = 0; ax < 3; ax++) for (const s of [1, -1]) {
      if (ax === 1 && s < 0) continue;
      const i = (ax + 1) % 3, j = (ax + 2) % 3;
      const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => { const g = [0, 0, 0]; g[ax] = s; g[i] = u; g[j] = v; return pt(g, ax); });
      out.set(0, 0, 0).setComponent(ax, s);
      this.tri(b, m, q[0], q[1], q[2], c, k, o.glow, out); this.tri(b, m, q[0], q[2], q[3], c, k, o.glow, out);
    }
    if (!t) return;
    for (let ax = 0; ax < 3; ax++) {
      const i = (ax + 1) % 3, j = (ax + 2) % 3;
      for (const u of [1, -1]) for (const v of [1, -1]) {
        if ((i === 1 && u < 0) || (j === 1 && v < 0)) continue;
        const g0 = [0, 0, 0], g1 = [0, 0, 0]; g0[ax] = -1; g1[ax] = 1; g0[i] = g1[i] = u; g0[j] = g1[j] = v;
        out.set(0, 0, 0).setComponent(i, u); out.setComponent(j, v);
        const p0 = pt(g0, i), p1 = pt(g1, i), p2 = pt(g1, j), p3 = pt(g0, j);
        this.tri(b, m, p0, p1, p2, c, k * 1.08, o.glow, out); this.tri(b, m, p0, p2, p3, c, k * 1.08, o.glow, out);
      }
    }
    for (const sx of [1, -1]) for (const sz of [1, -1]) { const g = [sx, 1, sz]; out.set(sx, 1, sz); this.tri(b, m, pt(g, 0), pt(g, 1), pt(g, 2), c, k * 1.08, o.glow, out); }
  }
  private geos = new Map<string, THREE.BufferGeometry>();
  private geo(key: string, make: () => THREE.BufferGeometry) {
    let g = this.geos.get(key);
    if (!g) { const raw = make(); g = raw.index ? raw.toNonIndexed() : raw; if (g !== raw) raw.dispose(); this.geos.set(key, g); }
    return g;
  }
  private mesh(g: THREE.BufferGeometry, m: THREE.Matrix4, color: string, o: Opt) {
    const b = this.target(m, o.glow), c = col(color), k = 0.96 + this.rnd() * 0.08, p = g.attributes.position, n = g.attributes.normal;
    const nm = new THREE.Matrix3().getNormalMatrix(m);
    for (let i = 0; i < p.count; i++) {
      A.fromBufferAttribute(p, i).applyMatrix4(m); N.fromBufferAttribute(n, i).applyMatrix3(nm).normalize();
      b.p.push(A.x, A.y, A.z); b.n.push(N.x, N.y, N.z); this.tint(b, A.y, c, k, o.glow);
    }
    this.tris += p.count / 3;
  }
  // y is the bottom. r0 is the bottom radius, r1 the top radius.
  cyl(x: number, y: number, z: number, r0: number, r1: number, h: number, color: string, seg = 10, o: Opt = {}) {
    const R = Math.max(r0, r1), q = (r1 / R).toFixed(2) + "," + (r0 / R).toFixed(2);
    const g = this.geo(`c${seg},${q},${o.flat}`, () => { const a = new THREE.CylinderGeometry(r1 / R, r0 / R, 1, seg); if (!o.flat) return a; const f = a.toNonIndexed(); f.computeVertexNormals(); a.dispose(); return f; });
    this.mesh(g, L.copy(this.local(x, y + (o.rx || o.rz ? 0 : h / 2), z, o, R * (o.sx ?? 1), h, R * (o.sz ?? 1))), color, o);
  }
  // x, y, z is the center.
  ball(x: number, y: number, z: number, rx: number, ry: number, rz: number, color: string, detail = 1, o: Opt = {}) {
    const d = this.low ? Math.min(1, detail) : detail;
    this.mesh(this.geo(`b${d}`, () => { const a = new THREE.IcosahedronGeometry(1, d); if (d > 1) { const p = a.attributes.position; a.setAttribute("normal", p.clone()); } return a; }), L.copy(this.local(x, y, z, o, rx, ry, rz)), color, o);
  }
  dome(x: number, y: number, z: number, r: number, h: number, color: string, seg = 16, o: Opt = {}) {
    this.mesh(this.geo(`d${seg}`, () => new THREE.SphereGeometry(1, seg, 6, 0, Math.PI * 2, 0, Math.PI / 2)), L.copy(this.local(x, y, z, o, r, h, r)), color, o);
  }
  torus(x: number, y: number, z: number, r: number, t: number, color: string, seg = 16, o: Opt = {}) {
    this.mesh(this.geo(`t${seg},${(t / r).toFixed(2)}`, () => new THREE.TorusGeometry(1, t / r, 5, seg)), L.copy(this.local(x, y, z, o, r, r, r)), color, o);
  }
  // A flat polygon in x and y, pushed along z. The center of the depth is at z.
  poly(x: number, y: number, z: number, pts: [number, number][], d: number, color: string, o: Opt = {}) {
    const s = new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, b)));
    const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }); g.translate(0, 0, -d / 2);
    const f = g.index ? g.toNonIndexed() : g;
    this.mesh(f, L.copy(this.local(x, y, z, o)), color, o);
    g.dispose(); f.dispose();
  }
  arch(x: number, y: number, z: number, w: number, h: number, d: number, color: string, o: Opt = {}) {
    const r = w / 2, pts: [number, number][] = [[-r, 0], [r, 0]];
    for (let i = 0; i <= 8; i++) pts.push([Math.cos((i / 8) * Math.PI) * r, h - r + Math.sin((i / 8) * Math.PI) * r]);
    this.poly(x, y, z, pts, d, color, o);
  }
  // A picture from the atlas. y is the center.
  sign(x: number, y: number, z: number, w: number, h: number, uv: [number, number, number, number], o: Opt = {}) {
    const m = L.copy(this.local(x, y, z, o)), b = this.signB;
    const q = [[-w / 2, -h / 2, uv[0], uv[1]], [w / 2, -h / 2, uv[2], uv[1]], [w / 2, h / 2, uv[2], uv[3]], [-w / 2, h / 2, uv[0], uv[3]]];
    N.set(0, 0, 1).transformDirection(m);
    for (const i of [0, 1, 2, 0, 2, 3]) { A.set(q[i][0], q[i][1], 0).applyMatrix4(m); b.p.push(A.x, A.y, A.z); b.n.push(N.x, N.y, N.z); b.u.push(q[i][2], q[i][3]); }
    this.tris += 2;
  }
  private make(b: Buf, uv = false) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(b.p, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(b.n, 3));
    if (uv) g.setAttribute("uv", new THREE.Float32BufferAttribute(b.u, 2)); else g.setAttribute("color", new THREE.Float32BufferAttribute(b.c, 3));
    g.computeBoundingSphere();
    return g;
  }
  bake(into: THREE.Object3D, lit: THREE.Material, glow: THREE.Material, sign?: THREE.Material) {
    for (const b of this.lit) if (b.p.length) { const m = new THREE.Mesh(this.make(b), lit); m.castShadow = m.receiveShadow = true; into.add(m); }
    if (this.glowB.p.length) into.add(new THREE.Mesh(this.make(this.glowB), glow));
    if (this.signB.p.length && sign) { const m = new THREE.Mesh(this.make(this.signB, true), sign); m.receiveShadow = true; into.add(m); }
    for (const g of this.geos.values()) g.dispose();
    this.lit = []; this.glowB = buf(); this.signB = buf();
    return into;
  }
  bakeGeometry(): THREE.BufferGeometry { const g = this.make(this.lit[0]); for (const q of this.geos.values()) q.dispose(); return g; }
}
