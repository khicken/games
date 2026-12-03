import * as THREE from "three";

// Tiny low-poly mesh kit for the avatar: lofts (ring to ring), fans, and loose triangles, each vertex skinned to up
// to 4 bones and vertex-colored. Faces are flat-shaded unless a loft asks for smooth normals. build() dedupes
// vertices and returns one indexed geometry.

/** Skin weights: [bone, weight] pairs (normalized at build). */
export type Skin = readonly (readonly [number, number])[];
export type SkinFn = (ring: number, k: number, p: THREE.Vector3) => Skin;
export const sk = (bone: number): Skin => [[bone, 1]];
/** Blend: weight t on bone b, 1 - t on bone a. */
export function blend(a: number, b: number, t: number): Skin {
  if (t <= 0.001) return [[a, 1]];
  if (t >= 0.999) return [[b, 1]];
  return [[a, 1 - t], [b, t]];
}

const _n = new THREE.Vector3(), _e1 = new THREE.Vector3(), _e2 = new THREE.Vector3();

export class MeshBuilder {
  private P: number[] = [];
  private N: number[] = [];
  private Cl: number[] = [];
  private SI: number[] = [];
  private SW: number[] = [];
  tris = 0;

  private vert(p: THREE.Vector3, n: THREE.Vector3, c: THREE.Color, s: Skin) {
    this.P.push(p.x, p.y, p.z);
    this.N.push(n.x, n.y, n.z);
    this.Cl.push(c.r, c.g, c.b);
    let tot = 0;
    for (let i = 0; i < 4; i++) tot += i < s.length ? s[i][1] : 0;
    for (let i = 0; i < 4; i++) {
      this.SI.push(i < s.length ? s[i][0] : 0);
      this.SW.push(i < s.length ? s[i][1] / (tot || 1) : 0);
    }
  }

  /** One triangle (CCW = front). Normals: given per vertex, else the face normal. */
  tri(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, col: THREE.Color, sa: Skin, sb = sa, sc = sa,
    na?: THREE.Vector3, nb?: THREE.Vector3, nc?: THREE.Vector3) {
    _e1.subVectors(b, a);
    _e2.subVectors(c, a);
    _n.crossVectors(_e1, _e2);
    if (_n.lengthSq() < 1e-14) return;
    _n.normalize();
    this.vert(a, na ?? _n, col, sa);
    this.vert(b, nb ?? _n, col, sb);
    this.vert(c, nc ?? _n, col, sc);
    this.tris++;
  }

  /** Triangle flipped if needed so its normal points along `out`. */
  triOut(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, out: THREE.Vector3, col: THREE.Color, sa: Skin, sb = sa, sc = sa) {
    _e1.subVectors(b, a);
    _e2.subVectors(c, a);
    _n.crossVectors(_e1, _e2);
    if (_n.dot(out) < 0) this.tri(a, c, b, col, sa, sc, sb);
    else this.tri(a, b, c, col, sa, sb, sc);
  }

  quadOut(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, out: THREE.Vector3, col: THREE.Color, s: Skin) {
    this.triOut(a, b, c, out, col, s);
    this.triOut(a, c, d, out, col, s);
  }

  /**
   * Loft: connect rings of equal vertex count. Faces orient away from the local ring axis (or toward it with flip).
   * color(ring, seg, centroid) picks each quad's color; caps fan to the ring centroid (or a given apex).
   */
  loft(rings: THREE.Vector3[][], skin: Skin | SkinFn, o: LoftOpts) {
    const R = rings.length, K = rings[0].length;
    const segs = o.open ? K - 1 : K;
    const sf: SkinFn = typeof skin === "function" ? skin : () => skin;
    const cen = rings.map((r) => r.reduce((a, p) => a.add(p), new THREE.Vector3()).multiplyScalar(1 / r.length));
    const axisRef = o.axis;
    // per-quad outward normals (for orientation + smooth normals)
    const qn: THREE.Vector3[] = [];
    const out = new THREE.Vector3(), mid = new THREE.Vector3(), d1 = new THREE.Vector3(), d2 = new THREE.Vector3();
    for (let r = 0; r < R - 1; r++) {
      for (let k = 0; k < segs; k++) {
        const k2 = (k + 1) % K;
        const a = rings[r][k], b = rings[r][k2], c = rings[r + 1][k2], d = rings[r + 1][k];
        d1.subVectors(c, a);
        d2.subVectors(d, b);
        const n = new THREE.Vector3().crossVectors(d1, d2);
        mid.copy(a).add(b).add(c).add(d).multiplyScalar(0.25);
        if (axisRef) out.subVectors(mid, axisRef);
        else out.copy(mid).sub(cen[r]).sub(cen[r + 1]).add(mid); // mid - average centroid (x2)
        if (n.dot(out) < 0) n.negate();
        if (o.flip) n.negate();
        qn.push(n.normalize());
      }
    }
    let vn: THREE.Vector3[][] | null = null;
    if (o.smooth) {
      vn = rings.map((ring) => ring.map(() => new THREE.Vector3()));
      for (let r = 0; r < R - 1; r++)
        for (let k = 0; k < segs; k++) {
          const n = qn[r * segs + k], k2 = (k + 1) % K;
          vn[r][k].add(n);
          vn[r][k2].add(n);
          vn[r + 1][k].add(n);
          vn[r + 1][k2].add(n);
        }
      for (const ring of vn) for (const v of ring) v.normalize();
    }
    for (let r = 0; r < R - 1; r++) {
      for (let k = 0; k < segs; k++) {
        const k2 = (k + 1) % K;
        const a = rings[r][k], b = rings[r][k2], c = rings[r + 1][k2], d = rings[r + 1][k];
        const n = qn[r * segs + k];
        mid.copy(a).add(b).add(c).add(d).multiplyScalar(0.25);
        const col = o.color(r, k, mid);
        const sa = sf(r, k, a), sb = sf(r, k2, b), sc = sf(r + 1, k2, c), sd = sf(r + 1, k, d);
        // pick the diagonal that keeps the quad convex-ish (shorter one)
        const flipDiag = a.distanceToSquared(c) > b.distanceToSquared(d);
        const T = (p: THREE.Vector3, q: THREE.Vector3, s: THREE.Vector3, ps: Skin, qs: Skin, ss: Skin, pn?: THREE.Vector3, qn2?: THREE.Vector3, sn?: THREE.Vector3) => {
          _e1.subVectors(q, p);
          _e2.subVectors(s, p);
          _n.crossVectors(_e1, _e2);
          if (_n.dot(n) < 0) this.tri(p, s, q, col, ps, ss, qs, pn, sn, qn2);
          else this.tri(p, q, s, col, ps, qs, ss, pn, qn2, sn);
        };
        const N = vn;
        if (!flipDiag) {
          T(a, b, c, sa, sb, sc, N?.[r][k], N?.[r][k2], N?.[r + 1][k2]);
          T(a, c, d, sa, sc, sd, N?.[r][k], N?.[r + 1][k2], N?.[r + 1][k]);
        } else {
          T(a, b, d, sa, sb, sd, N?.[r][k], N?.[r][k2], N?.[r + 1][k]);
          T(b, c, d, sb, sc, sd, N?.[r][k2], N?.[r + 1][k2], N?.[r + 1][k]);
        }
      }
    }
    const capCol = o.capColor;
    if (o.capStart) {
      const apex = o.startApex ?? cen[0];
      const dir = new THREE.Vector3().subVectors(cen[0], cen[1]);
      if (o.flip) dir.negate();
      for (let k = 0; k < segs; k++) {
        const k2 = (k + 1) % K;
        this.triOut(apex, rings[0][k], rings[0][k2], dir, capCol ?? o.color(0, k, cen[0]), sf(0, k, apex), sf(0, k, rings[0][k]), sf(0, k2, rings[0][k2]));
      }
    }
    if (o.capEnd) {
      const apex = o.endApex ?? cen[R - 1];
      const dir = new THREE.Vector3().subVectors(cen[R - 1], cen[R - 2]);
      if (o.flip) dir.negate();
      for (let k = 0; k < segs; k++) {
        const k2 = (k + 1) % K;
        this.triOut(apex, rings[R - 1][k], rings[R - 1][k2], dir, capCol ?? o.color(R - 2, k, cen[R - 1]), sf(R - 1, k, apex), sf(R - 1, k, rings[R - 1][k]), sf(R - 1, k2, rings[R - 1][k2]));
      }
    }
  }

  /** Flat polygon fan (points in order) facing `out`, slightly domed by `dome` along out. */
  disc(pts: THREE.Vector3[], center: THREE.Vector3, out: THREE.Vector3, col: THREE.Color, s: Skin, dome = 0) {
    const c = center.clone().addScaledVector(out.clone().normalize(), dome);
    for (let i = 0; i < pts.length; i++) this.triOut(c, pts[i], pts[(i + 1) % pts.length], out, col, s);
  }

  /** Merge identical vertices and return an indexed, skinned, vertex-colored geometry. */
  build(): THREE.BufferGeometry {
    const n = this.P.length / 3;
    const map = new Map<string, number>();
    const remap = new Uint32Array(n);
    const P: number[] = [], N: number[] = [], C: number[] = [], SI: number[] = [], SW: number[] = [];
    const q = (v: number, s: number) => Math.round(v * s);
    for (let i = 0; i < n; i++) {
      const key = `${q(this.P[i * 3], 1e5)},${q(this.P[i * 3 + 1], 1e5)},${q(this.P[i * 3 + 2], 1e5)}|${q(this.N[i * 3], 1e3)},${q(this.N[i * 3 + 1], 1e3)},${q(this.N[i * 3 + 2], 1e3)}|${q(this.Cl[i * 3], 1e4)},${q(this.Cl[i * 3 + 1], 1e4)},${q(this.Cl[i * 3 + 2], 1e4)}|${this.SI[i * 4]},${this.SI[i * 4 + 1]},${q(this.SW[i * 4], 1e3)},${q(this.SW[i * 4 + 1], 1e3)},${this.SI[i * 4 + 2]},${q(this.SW[i * 4 + 2], 1e3)}`;
      let j = map.get(key);
      if (j === undefined) {
        j = P.length / 3;
        map.set(key, j);
        for (let k = 0; k < 3; k++) {
          P.push(this.P[i * 3 + k]);
          N.push(this.N[i * 3 + k]);
          C.push(this.Cl[i * 3 + k]);
        }
        for (let k = 0; k < 4; k++) {
          SI.push(this.SI[i * 4 + k]);
          SW.push(this.SW[i * 4 + k]);
        }
      }
      remap[i] = j;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3));
    g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(SI, 4));
    g.setAttribute("skinWeight", new THREE.Float32BufferAttribute(SW, 4));
    g.setIndex(P.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(remap, 1) : new THREE.Uint16BufferAttribute(remap, 1));
    g.computeBoundingSphere();
    this.P = this.N = this.Cl = this.SI = this.SW = [];
    return g;
  }
}

export interface LoftOpts {
  color: (ring: number, seg: number, centroid: THREE.Vector3) => THREE.Color;
  smooth?: boolean;
  open?: boolean;
  flip?: boolean;
  capStart?: boolean;
  capEnd?: boolean;
  capColor?: THREE.Color;
  startApex?: THREE.Vector3;
  endApex?: THREE.Vector3;
  /** Orientation reference point (faces point away from it). Default: the ring centroids. */
  axis?: THREE.Vector3;
}

// ---------------------------------------------------------------------------------------------
// Ring helpers
// ---------------------------------------------------------------------------------------------

/**
 * Horizontal (xz) superellipse ring at height y. Vertex 0 is at the front (-z), going toward +x.
 * rzF / rzB: front / back depth. e: 2 = ellipse, > 2 boxier.
 */
export function ringXZ(n: number, cx: number, y: number, cz: number, rx: number, rzF: number, rzB = rzF, e = 2, rot = 0): THREE.Vector3[] {
  const out: THREE.Vector3[] = [];
  for (let k = 0; k < n; k++) {
    const t = rot + (k / n) * Math.PI * 2;
    const s = Math.sin(t), c = Math.cos(t);
    const sx = Math.sign(s) * Math.pow(Math.abs(s), 2 / e);
    const cz2 = Math.sign(c) * Math.pow(Math.abs(c), 2 / e);
    out.push(new THREE.Vector3(cx + sx * rx, y, cz - cz2 * (c > 0 ? rzF : rzB)));
  }
  return out;
}

/** Ring in the plane through `c` spanned by unit vectors u, v (radii ru, rv). */
export function ringUV(n: number, c: THREE.Vector3, u: THREE.Vector3, v: THREE.Vector3, ru: number, rv: number, rot = 0, e = 2): THREE.Vector3[] {
  const out: THREE.Vector3[] = [];
  for (let k = 0; k < n; k++) {
    const t = rot + (k / n) * Math.PI * 2;
    const s = Math.sin(t), co = Math.cos(t);
    const a = Math.sign(co) * Math.pow(Math.abs(co), 2 / e), b = Math.sign(s) * Math.pow(Math.abs(s), 2 / e);
    out.push(c.clone().addScaledVector(u, a * ru).addScaledVector(v, b * rv));
  }
  return out;
}

/** Low-poly ellipsoid (lat-long) as a loft with pole caps. */
export function ellipsoid(mb: MeshBuilder, c: THREE.Vector3, rx: number, ry: number, rz: number, lon: number, lat: number,
  col: THREE.Color | ((r: number, k: number, p: THREE.Vector3) => THREE.Color), skin: Skin | SkinFn, m?: THREE.Matrix4, smooth = false) {
  const rings: THREE.Vector3[][] = [];
  for (let i = 1; i < lat; i++) {
    const ph = -Math.PI / 2 + (i / lat) * Math.PI;
    const r = Math.cos(ph);
    const ring: THREE.Vector3[] = [];
    for (let k = 0; k < lon; k++) {
      const t = (k / lon) * Math.PI * 2;
      const p = new THREE.Vector3(Math.sin(t) * r * rx, Math.sin(ph) * ry, -Math.cos(t) * r * rz);
      if (m) p.applyMatrix4(m);
      ring.push(p.add(c));
    }
    rings.push(ring);
  }
  const bot = new THREE.Vector3(0, -ry, 0), top = new THREE.Vector3(0, ry, 0);
  if (m) {
    bot.applyMatrix4(m);
    top.applyMatrix4(m);
  }
  bot.add(c);
  top.add(c);
  const cf = typeof col === "function" ? col : () => col;
  mb.loft(rings, skin, { color: cf, capStart: true, capEnd: true, startApex: bot, endApex: top, axis: c, smooth });
}

/** Rounded box as a loft of rounded-rect rings along y (in a local frame given by matrix m). */
export function roundBox(mb: MeshBuilder, m: THREE.Matrix4, hx: number, hy: number, hz: number, bevel: number, col: THREE.Color | ((r: number, k: number, p: THREE.Vector3) => THREE.Color), skin: Skin | SkinFn) {
  const ring = (y: number, inset: number) => {
    const pts: THREE.Vector3[] = [];
    const ax = hx - inset, az = hz - inset;
    const b = Math.min(bevel, ax * 0.9, az * 0.9);
    // 8 points: chamfered rectangle, starting at the front-left going clockwise seen from above
    const c = [
      [-ax + b, -az], [ax - b, -az], [ax, -az + b], [ax, az - b], [ax - b, az], [-ax + b, az], [-ax, az - b], [-ax, -az + b],
    ];
    for (const [x, z] of c) pts.push(new THREE.Vector3(x, y, z).applyMatrix4(m));
    return pts;
  };
  const rings = [ring(-hy, bevel), ring(-hy + bevel, 0), ring(hy - bevel, 0), ring(hy, bevel)];
  const cf = typeof col === "function" ? col : () => col;
  const center = new THREE.Vector3().applyMatrix4(m);
  mb.loft(rings, skin, { color: cf, capStart: true, capEnd: true, axis: center });
}

/** Strip (ribbon with thickness) along a polyline: rectangular section w x t, side vector given per point. */
export function strap(mb: MeshBuilder, path: THREE.Vector3[], side: THREE.Vector3[], normal: THREE.Vector3[], w: number, t: number,
  col: THREE.Color, skin: Skin | SkinFn, caps = true) {
  const rings = path.map((p, i) => {
    const s = side[i], n = normal[i];
    return [
      p.clone().addScaledVector(s, -w / 2).addScaledVector(n, -t / 2),
      p.clone().addScaledVector(s, w / 2).addScaledVector(n, -t / 2),
      p.clone().addScaledVector(s, w / 2).addScaledVector(n, t / 2),
      p.clone().addScaledVector(s, -w / 2).addScaledVector(n, t / 2),
    ];
  });
  mb.loft(rings, skin, { color: () => col, capStart: caps, capEnd: caps });
}
