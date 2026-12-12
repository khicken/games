// Car models for life-cars.ts. Each body is lofted: about 60 cross-sections along the car, each a bevelled outline
// (wheel well, rocker, side, shoulder, window sill, tumblehome greenhouse, roof crown) whose heights follow per-body
// curves (bumper, hood and belt line, windshield, roof, rear glass), so hood, glass and roof slope and the plan view
// rounds at the corners. Glass quads go to a separate transparent mesh, the rest is one double-sided mesh whose back
// faces are the dark interior (with seats and a dash) seen through the glass.
// One geometry holds all three bodies; aType per vertex and iType per instance collapse the other two (3 x a few
// thousand vertices per near car), so bodies, glass, wheels and the far LOD are four draw calls in all.
// aKind per vertex picks the surface: paint (instance colour, clear coat), trim, metal, lamps, interior, tyre, plate.

import * as THREE from "three";
import { addSnow, ENV } from "./render-env";

export type CarBody = "sedan" | "suv" | "hatch";
export interface Spec {
  L: number; // length
  W: number; // width (body; mirrors stick out)
  H: number; // roof
  wb: number; // wheelbase (axles at -wb/2, +wb/2; front = -z)
  track: number;
  r: number; // wheel radius
  seat: [number, number, number]; // driver's avatar root (left front seat), car space
}
// 2015-2025 proportions: a midsize sedan, a compact SUV, a compact hatchback
export const SPECS: Record<CarBody, Spec> = {
  sedan: { L: 4.65, W: 1.82, H: 1.45, wb: 2.75, track: 1.56, r: 0.33, seat: [-0.37, 0.02, 0.24] },
  suv: { L: 4.6, W: 1.86, H: 1.69, wb: 2.69, track: 1.6, r: 0.36, seat: [-0.39, 0.14, 0.16] },
  hatch: { L: 4.26, W: 1.79, H: 1.46, wb: 2.62, track: 1.54, r: 0.315, seat: [-0.36, 0.02, 0.14] },
};
export const BODIES: CarBody[] = ["sedan", "suv", "hatch"];

// surfaces (aKind)
const PAINT = 0, GLOSS = 1, METAL = 2, HEAD = 3, TAIL = 4, CABIN = 5, TYRE = 6, PLATE = 7, REVERSE = 8, MATTE = 9;
const GLASS = 10, PRIVACY = 11, BEAM = 12;

type Key = readonly (readonly [number, number])[];
interface Shape {
  bottom: Key; // underbody line
  sh: Key; // shoulder: bumper top, hood edge, belt line, deck
  top: Key; // crown down the middle: hood, windshield, roof, rear glass, deck
  ws: number; // windshield base (u from the front bumper)
  roof: number; // windshield top
  rear0: number; // rear glass top
  rear1: number; // rear glass base
  side: [number, number]; // side windows from .. to
  pillars: number[]; // black pillars between side windows
  seams: number[]; // door shut lines
  handles: number[];
  plate: number;
  clad: boolean; // black wheel arch cladding (SUV)
  bench: number; // rear seat behind the driver's
}
const SHAPES: Record<CarBody, Shape> = {
  sedan: {
    bottom: [[0, 0.27], [0.1, 0.21], [0.45, 0.17], [4.2, 0.18], [4.53, 0.24], [4.65, 0.31]],
    sh: [[0, 0.64], [0.05, 0.71], [0.2, 0.76], [0.9, 0.83], [1.62, 0.9], [2.5, 0.95], [3.4, 0.99], [3.95, 1.02], [4.45, 1.04], [4.6, 1.0], [4.65, 0.95]],
    top: [[0, 0.68], [0.2, 0.8], [0.9, 0.87], [1.62, 0.94], [2.0, 1.19], [2.35, 1.39], [2.75, 1.45], [3.15, 1.44], [3.45, 1.37], [3.75, 1.2], [4.02, 1.075], [4.45, 1.08], [4.6, 1.04], [4.65, 0.985]],
    ws: 1.62, roof: 2.35, rear0: 3.45, rear1: 4.02,
    side: [1.74, 3.74], pillars: [2.7], seams: [1.71, 2.75, 3.52], handles: [2.46, 3.28],
    plate: 0.6, clad: false, bench: 0.92,
  },
  suv: {
    bottom: [[0, 0.37], [0.15, 0.25], [0.55, 0.21], [4.05, 0.22], [4.45, 0.3], [4.6, 0.4]],
    sh: [[0, 0.78], [0.06, 0.86], [0.25, 0.92], [0.95, 0.98], [1.4, 1.01], [2.5, 1.05], [3.7, 1.09], [4.4, 1.11], [4.55, 1.08], [4.6, 1.02]],
    top: [[0, 0.82], [0.25, 0.96], [0.95, 1.02], [1.4, 1.055], [1.75, 1.33], [2.1, 1.6], [2.45, 1.68], [3.6, 1.69], [4.25, 1.66], [4.45, 1.5], [4.56, 1.18], [4.6, 1.06]],
    ws: 1.4, roof: 2.1, rear0: 4.25, rear1: 4.55,
    side: [1.5, 4.3], pillars: [2.62, 3.74], seams: [1.48, 2.66, 3.5], handles: [2.37, 3.26],
    plate: 0.7, clad: true, bench: 0.92,
  },
  hatch: {
    bottom: [[0, 0.29], [0.1, 0.21], [0.45, 0.17], [3.85, 0.19], [4.15, 0.26], [4.26, 0.33]],
    sh: [[0, 0.66], [0.05, 0.73], [0.2, 0.78], [0.82, 0.85], [1.35, 0.9], [2.4, 0.95], [3.4, 0.99], [4.1, 1.01], [4.22, 0.98], [4.26, 0.93]],
    top: [[0, 0.7], [0.2, 0.82], [0.82, 0.89], [1.35, 0.94], [1.75, 1.2], [2.08, 1.4], [2.45, 1.46], [3.4, 1.45], [3.82, 1.41], [4.0, 1.3], [4.17, 1.08], [4.26, 0.97]],
    ws: 1.35, roof: 2.08, rear0: 3.82, rear1: 4.17,
    side: [1.45, 3.7], pillars: [2.5], seams: [1.43, 2.54, 3.3], handles: [2.26, 3.06],
    plate: 0.6, clad: false, bench: 0.84,
  },
};
const CROWN = 0.035;

// Catmull-Rom through keys (u ascending)
function curve(keys: Key, u: number): number {
  const n = keys.length;
  if (u <= keys[0][0]) return keys[0][1];
  if (u >= keys[n - 1][0]) return keys[n - 1][1];
  let i = 0;
  while (u > keys[i + 1][0]) i++;
  const p0 = keys[Math.max(0, i - 1)], p1 = keys[i], p2 = keys[i + 1], p3 = keys[Math.min(n - 1, i + 2)];
  const h = p2[0] - p1[0], t = (u - p1[0]) / h;
  const m1 = ((p2[1] - p0[1]) / (p2[0] - p0[0] || 1)) * h, m2 = ((p3[1] - p1[1]) / (p3[0] - p1[0] || 1)) * h;
  const t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * p1[1] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2[1] + (t3 - t2) * m2;
}

// one side of a cross-section at u: 12 points [x, y] from the middle of the underbody round to the middle of the roof
function section(b: CarBody, u: number): { p: number[][]; hw: number; yb: number; ysh: number; g: number } {
  const S = SPECS[b], F = SHAPES[b], W2 = S.W / 2;
  const rnd = (d: number, len: number, min: number) => min + (1 - min) * Math.sqrt(Math.max(0, 1 - (1 - Math.min(1, d / len)) ** 2));
  const hw = W2 * Math.min(rnd(u, 0.75, 0.7), rnd(S.L - u, 0.5, 0.8));
  const yb = curve(F.bottom, u), ysh = curve(F.sh, u);
  const g = Math.max(0, curve(F.top, u) - ysh - CROWN);
  const a1 = (S.L - S.wb) / 2, a2 = a1 + S.wb, ri = S.r + 0.045, ro = S.r + 0.075;
  const arch = (R: number, base: number) => {
    let y = base;
    for (const a of [a1, a2]) {
      const d = Math.abs(u - a);
      if (d < R) y = Math.max(y, S.r + Math.sqrt(R * R - d * d));
    }
    return y;
  };
  const y2 = arch(ri, yb), y3 = arch(ro, yb + 0.05);
  const y4 = Math.max(y3 + 0.04, yb + 0.14), y5 = Math.max(y4 + 0.01, ysh - 0.2), y6 = Math.max(y5 + 0.01, ysh - 0.04);
  const gx = Math.max(0.12, hw - 0.12 - 0.3 * g);
  const p = [
    [0, yb], [hw - 0.3, yb], [hw - 0.3, y2], [hw - 0.035, y3], [hw - 0.005, y4], [hw, y5], [hw - 0.025, y6], [hw - 0.085, Math.max(y6 + 0.005, ysh)],
    [hw - 0.12, Math.max(y6 + 0.008, ysh + Math.min(0.012, g * 0.3))], [gx, ysh + g * 0.88 + 0.01], [gx - 0.07, ysh + g * 0.985 + CROWN * 0.5], [0, ysh + g + CROWN],
  ];
  for (let j = 1; j < p.length; j++) if (j > 2 && p[j][1] < p[j - 1][1]) p[j][1] = p[j - 1][1];
  return { p, hw, yb, ysh, g };
}

// ---------------------------------------------------------------------------------------------------------------
// A small builder: non-indexed triangles with normal, colour, aKind and aType

type V3 = [number, number, number];
class G {
  p: number[] = [];
  n: number[] = [];
  c: number[] = [];
  k: number[] = [];
  t: number[] = [];
  type = 0;
  private col = new THREE.Color();
  vert(v: V3, nv: V3, hex: number, kind: number) {
    this.col.setHex(hex);
    this.p.push(v[0], v[1], v[2]);
    this.n.push(nv[0], nv[1], nv[2]);
    this.c.push(this.col.r, this.col.g, this.col.b);
    this.k.push(kind);
    this.t.push(this.type);
  }
  tri(a: V3, b: V3, c: V3, na: V3 | null, nb: V3 | null, nc: V3 | null, hex: number, kind: number) {
    if (!na || !nb || !nc) {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      const n: V3 = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
      const l = Math.hypot(n[0], n[1], n[2]);
      if (l < 1e-12) return;
      n[0] /= l;
      n[1] /= l;
      n[2] /= l;
      na = nb = nc = n;
    }
    this.vert(a, na, hex, kind);
    this.vert(b, nb!, hex, kind);
    this.vert(c, nc!, hex, kind);
  }
  // a flat rectangle facing +z (rear) or -z (front) at depth z
  rectZ(x0: number, x1: number, y0: number, y1: number, z: number, front: boolean, hex: number, kind: number) {
    const a: V3 = [x0, y0, z], b: V3 = [x1, y0, z], c: V3 = [x1, y1, z], d: V3 = [x0, y1, z];
    if (front) {
      this.tri(a, c, b, null, null, null, hex, kind);
      this.tri(a, d, c, null, null, null, hex, kind);
    } else {
      this.tri(a, b, c, null, null, null, hex, kind);
      this.tri(a, c, d, null, null, null, hex, kind);
    }
  }
  geo(src: THREE.BufferGeometry, m: THREE.Matrix4, hex: number, kind: number) {
    const g = src.index ? src.toNonIndexed() : src;
    g.applyMatrix4(m);
    if (!g.getAttribute("normal")) g.computeVertexNormals();
    const P = g.getAttribute("position"), N = g.getAttribute("normal");
    for (let i = 0; i < P.count; i++) this.vert([P.getX(i), P.getY(i), P.getZ(i)], [N.getX(i), N.getY(i), N.getZ(i)], hex, kind);
    g.dispose();
    if (g !== src) src.dispose();
  }
  box(w: number, h: number, d: number, x: number, y: number, z: number, hex: number, kind: number, rx = 0) {
    const m = new THREE.Matrix4().makeRotationX(rx).setPosition(x, y, z);
    this.geo(new THREE.BoxGeometry(w, h, d), m, hex, kind);
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute("aKind", new THREE.Float32BufferAttribute(this.k, 1));
    g.setAttribute("aType", new THREE.Float32BufferAttribute(this.t, 1));
    g.computeBoundingSphere();
    return g;
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Lofted body. body and glass get the quads; lod: fewer sections and points, glass opaque, wheels painted on.

const RING_FULL = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const RING_LOD = [0, 4, 5, 7, 8, 9, 10, 11];

function loft(b: CarBody, body: G, glass: G | null, lod: boolean) {
  const S = SPECS[b], F = SHAPES[b], L = S.L;
  const a1 = (L - S.wb) / 2, a2 = a1 + S.wb, ro = S.r + 0.075;
  // sections: dense at the ends, round the arches and at every edge of a colour band
  const us: number[] = [];
  const step = lod ? 0.32 : 0.1;
  for (let u = 0; u <= L + 1e-6; u += step) us.push(u);
  for (const e of lod ? [0.04, 0.12] : [0.012, 0.03, 0.055, 0.085, 0.125, 0.17, 0.23]) us.push(e, L - e);
  for (const a of [a1, a2]) for (let k = -6; k <= 6; k += lod ? 3 : 1) us.push(a + (k / 6) * ro);
  us.push(F.ws, F.roof, F.rear0, F.rear1, L);
  if (!lod) {
    us.push(F.ws + 0.02, F.side[0], F.side[1]);
    for (const p of F.pillars) us.push(p - 0.05, p + 0.05);
    for (const s of F.seams) us.push(s, s + 0.012);
    us.push(0.22, L - 0.2);
  }
  us.sort((p, q) => p - q);
  const U: number[] = [];
  for (const u of us) if (u >= 0 && u <= L && (!U.length || u - U[U.length - 1] > 0.004)) U.push(u);
  if (U[U.length - 1] < L) U.push(L);

  const ring = lod ? RING_LOD : RING_FULL, nr = ring.length;
  // full ring: right side up, left side down (x mirrored), back to the middle of the underbody
  const R = nr * 2 - 2;
  const secs = U.map((u) => section(b, u));
  const P: V3[][] = secs.map((s, i) => {
    const z = U[i] - L / 2, out: V3[] = [];
    for (let j = 0; j < nr; j++) out.push([s.p[ring[j]][0], s.p[ring[j]][1], z]);
    for (let j = nr - 2; j >= 1; j--) out.push([-s.p[ring[j]][0], s.p[ring[j]][1], z]);
    return out;
  });
  // smooth normals from the grid (averaged face normals)
  const N: V3[][] = P.map((row) => row.map(() => [0, 0, 0] as V3));
  const addN = (i: number, j: number, n: number[]) => {
    const v = N[i][j];
    v[0] += n[0];
    v[1] += n[1];
    v[2] += n[2];
  };
  for (let i = 0; i + 1 < U.length; i++)
    for (let j = 0; j < R; j++) {
      const j1 = (j + 1) % R, a = P[i][j], bq = P[i][j1], c = P[i + 1][j], d = P[i + 1][j1];
      const ux = d[0] - a[0], uy = d[1] - a[1], uz = d[2] - a[2], vx = c[0] - bq[0], vy = c[1] - bq[1], vz = c[2] - bq[2];
      // (d - a) x (c - b) points out (the quad's diagonals)
      const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
      addN(i, j, n);
      addN(i, j1, n);
      addN(i + 1, j, n);
      addN(i + 1, j1, n);
    }
  for (const row of N)
    for (const v of row) {
      const l = Math.hypot(v[0], v[1], v[2]) || 1;
      v[0] /= l;
      v[1] /= l;
      v[2] /= l;
    }

  const inBand = (u: number, list: number[], w: number) => list.some((p) => Math.abs(u - p) < w);
  // what a quad is: [kind, colour]; s = segment index of the one-sided outline (0 underbody .. 10 roof middle)
  const surf = (u: number, s: number, g: number): [number, number] => {
    if (s === 0) return [MATTE, 0x101112];
    if (s === 1 || s === 2) return [MATTE, 0x0b0b0c];
    if (!lod && s >= 3 && s <= 6 && F.seams.some((p) => u > p && u < p + 0.012)) return [MATTE, 0x0a0a0a];
    const nearArch = Math.min(Math.abs(u - a1), Math.abs(u - a2)) < ro + 0.06;
    if (s === 3 && (F.clad || (u > a1 + ro && u < a2 - ro))) return [MATTE, 0x1b1c1e];
    if (s === 4 && F.clad && nearArch) return [MATTE, 0x1b1c1e];
    const cabin = g > 0.06;
    if (s === 7 && cabin && u > F.side[0] - 0.06 && u < F.side[1] + 0.02) return [GLOSS, 0x0c0d0e];
    if (s === 8 && cabin && u > F.side[0] && u < F.side[1]) {
      if (inBand(u, F.pillars, 0.05)) return [GLOSS, 0x0c0d0e];
      return [b === "suv" && u > F.pillars[0] ? PRIVACY : GLASS, 0x0b0f13];
    }
    if (s === 10 && g > 0.04 && u > F.ws + 0.02 && u < F.roof) return [GLASS, 0x0d1115];
    if (s === 10 && g > 0.04 && u > F.rear0 && u < F.rear1) return [b === "sedan" ? GLASS : PRIVACY, 0x0b0f13];
    return [PAINT, 0xffffff];
  };
  for (let i = 0; i + 1 < U.length; i++) {
    const um = (U[i] + U[i + 1]) / 2, g = Math.max(secs[i].g, secs[i + 1].g);
    for (let j = 0; j < R; j++) {
      const j1 = (j + 1) % R;
      // the outline segment this ring edge belongs to (right side j -> j+1, left side mirrored)
      const s = j < nr - 1 ? ring[j] : ring[2 * nr - 3 - j];
      let [kind, hex] = surf(um, s, g);
      let G2 = body;
      if (kind === GLASS || kind === PRIVACY) {
        if (lod) (kind = GLOSS), (hex = 0x101418);
        else if (glass) G2 = glass;
      }
      const a = P[i][j], bq = P[i][j1], c = P[i + 1][j], d = P[i + 1][j1];
      G2.tri(a, bq, c, N[i][j], N[i][j1], N[i + 1][j], hex, kind);
      G2.tri(bq, d, c, N[i][j1], N[i + 1][j1], N[i + 1][j], hex, kind);
    }
  }
  // end caps (fans from the middle): the front and rear faces
  for (const [i, front] of [[0, true], [U.length - 1, false]] as [number, boolean][]) {
    const row = P[i], s = secs[i], z = U[i] - L / 2, mid: V3 = [0, (s.yb + s.ysh + s.g + CROWN) / 2, z], n: V3 = [0, 0, front ? -1 : 1];
    for (let j = 0; j < R; j++) {
      const j1 = (j + 1) % R;
      if (front) body.tri(mid, row[j1], row[j], n, n, n, 0xffffff, PAINT);
      else body.tri(mid, row[j], row[j1], n, n, n, 0xffffff, PAINT);
    }
  }

  // ---- details ----
  const f = secs[0], r = secs[secs.length - 1], zf = -L / 2 - 0.003, zr = L / 2 + 0.003;
  const sideX = (u: number, y: number) => {
    const p = section(b, u).p;
    for (let j = 3; j < 9; j++) if (y >= p[j][1] && y <= p[j + 1][1]) return p[j][0] + ((p[j + 1][0] - p[j][0]) * (y - p[j][1])) / Math.max(1e-6, p[j + 1][1] - p[j][1]);
    return p[5][0];
  };
  // a strip on both sides of the body, following it, 4 mm proud
  // (y0, y1 of u: a lamp that follows the shoulder line)
  const sidePatch = (u0: number, u1: number, y0: (u: number) => number, y1: (u: number) => number, hex: number, kind: number, n = 5) => {
    for (let k = 0; k < n; k++) {
      const ua = u0 + ((u1 - u0) * k) / n, ub = u0 + ((u1 - u0) * (k + 1)) / n;
      for (const sx of [1, -1]) {
        const v = (u: number, y: number): V3 => [sx * (sideX(u, y) + 0.004), y, u - L / 2];
        const a = v(ua, y0(ua)), bq = v(ua, y1(ua)), c = v(ub, y0(ub)), d = v(ub, y1(ub));
        if (sx > 0) {
          body.tri(a, bq, c, null, null, null, hex, kind);
          body.tri(bq, d, c, null, null, null, hex, kind);
        } else {
          body.tri(a, c, bq, null, null, null, hex, kind);
          body.tri(bq, c, d, null, null, null, hex, kind);
        }
      }
    }
  };
  const hf = f.hw, hr = r.hw, suv = b === "suv";
  // front: slim headlamps under the hood edge, swept back along the fender; the grille between; a lower intake
  const shF = (u: number) => curve(F.sh, u), hTop = (u: number) => shF(u) - 0.035, hBot = (u: number) => hTop(u) - (suv ? 0.085 : 0.07) + 0.02 * Math.min(1, u / 0.3);
  for (const sx of [1, -1]) {
    const x0 = sx * hf * 0.44, x1 = sx * (sideX(0, (hTop(0) + hBot(0)) / 2) - 0.004);
    body.rectZ(Math.min(x0, x1), Math.max(x0, x1), hBot(0), hTop(0), zf, true, 0xe6eaee, HEAD);
  }
  if (!lod) sidePatch(0, 0.3, hBot, hTop, 0xe6eaee, HEAD, 4);
  body.rectZ(-hf * 0.4, hf * 0.4, hTop(0) - (suv ? 0.3 : 0.19), hTop(0) - 0.015, zf, true, 0x0b0c0d, GLOSS);
  body.rectZ(-hf * 0.66, hf * 0.66, f.yb + 0.05, f.yb + 0.14, zf, true, 0x141516, MATTE);
  // rear: tail lamps wrapping round the corners (a light bar across on the SUV), reverse lamps, a blank plate, a diffuser
  const tTop = (u: number) => shF(u) - 0.045, tBot = (u: number) => tTop(u) - 0.09 + 0.03 * Math.min(1, (L - u) / 0.3);
  for (const sx of [1, -1]) {
    const x0 = sx * hr * 0.45, x1 = sx * (sideX(L, (tTop(L) + tBot(L)) / 2) - 0.004), xr = sx * (hr * 0.45 + 0.14);
    body.rectZ(Math.min(x0, x1), Math.max(x0, x1), tBot(L), tTop(L), zr, false, 0x8a0c12, TAIL);
    if (!lod) body.rectZ(Math.min(x0, xr), Math.max(x0, xr), tBot(L) - 0.04, tBot(L) - 0.006, zr, false, 0xd8dadc, REVERSE);
  }
  if (suv) body.rectZ(-hr * 0.45, hr * 0.45, tTop(L) - 0.025, tTop(L), zr, false, 0x8a0c12, TAIL);
  if (!lod) {
    sidePatch(L - 0.3, L, tBot, tTop, 0x8a0c12, TAIL, 4);
    body.rectZ(-0.17, 0.17, F.plate - 0.09, F.plate + 0.09, zr, false, 0x111213, MATTE);
    body.rectZ(-0.1525, 0.1525, F.plate - 0.076, F.plate + 0.076, zr + 0.003, false, 0xe9ebe6, PLATE);
    body.rectZ(-hr * 0.7, hr * 0.7, r.yb + 0.01, r.yb + 0.11, zr, false, 0x141516, MATTE);
    // high-mount brake lamp at the top of the rear glass (hatch and SUV)
    if (b !== "sedan") body.box(0.32, 0.03, 0.04, 0, curve(F.top, F.rear0) - 0.035, F.rear0 - L / 2 + 0.04, 0x8a0c12, TAIL);
    // door handles, mirrors
    for (const sx of [1, -1])
      for (const u of F.handles) {
        const y = curve(F.sh, u) - 0.1;
        body.box(0.03, 0.035, 0.2, sx * (sideX(u, y) + 0.012), y, u - L / 2, 0xa8adb3, METAL);
      }
    // mirrors on the door, just behind the A-pillar: a black base on the sill, the housing out over the side
    const um = F.ws + 0.22, ym = curve(F.sh, um) + 0.07, hm = section(b, um).hw;
    for (const sx of [1, -1]) {
      body.box(0.14, 0.05, 0.16, sx * (hm - 0.1), ym - 0.045, um - L / 2, 0x141516, MATTE);
      body.box(0.21, 0.11, 0.09, sx * (hm + 0.06), ym, um - L / 2 + 0.01, 0xffffff, PAINT);
      body.box(0.18, 0.085, 0.01, sx * (hm + 0.065), ym, um - L / 2 + 0.058, 0x8796a3, METAL);
    }
    if (b === "suv")
      for (const sx of [1, -1]) {
        const u0 = F.roof + 0.15, u1 = F.rear0 - 0.05, q = section(b, (u0 + u1) / 2).p[10];
        body.box(0.04, 0.035, u1 - u0, sx * (q[0] - 0.03), q[1] + 0.012, (u0 + u1) / 2 - L / 2, 0x1d1e20, MATTE);
      }
    // inside: seats, a bench, a dash and a wheel
    const [sx0, sy, sz] = S.seat, cush = sy + 0.24, IN = 0x2a2b2e;
    for (const x of [sx0, -sx0]) {
      body.box(0.5, 0.12, 0.5, x, cush, sz + 0.02, IN, CABIN);
      body.box(0.5, 0.62, 0.11, x, cush + 0.37, sz + 0.33, IN, CABIN, 0.22);
      body.box(0.26, 0.17, 0.1, x, cush + 0.76, sz + 0.43, IN, CABIN, 0.22);
    }
    body.box(S.W - 0.42, 0.12, 0.5, 0, cush, sz + F.bench, IN, CABIN);
    body.box(S.W - 0.42, 0.55, 0.11, 0, cush + 0.34, sz + F.bench + 0.3, IN, CABIN, 0.25);
    const yd = curve(F.sh, F.ws) - 0.03;
    body.box(S.W - 0.22, 0.16, 0.5, 0, yd, F.ws - L / 2 + 0.27, 0x1d1e20, CABIN);
    body.geo(new THREE.TorusGeometry(0.17, 0.02, 4, 14), new THREE.Matrix4().makeRotationX(-0.45).setPosition(sx0, cush + 0.45, sz - 0.42), 0x151617, CABIN);
  } else {
    // painted-on wheels for the far LOD
    for (const a of [a1, a2])
      for (const sx of [1, -1]) {
        const hw = section(b, a).hw + 0.006, z = a - L / 2, o: V3 = [sx * hw, S.r, z];
        for (let k = 0; k < 8; k++) {
          const t0 = (k / 8) * Math.PI * 2, t1 = ((k + 1) / 8) * Math.PI * 2;
          const p0: V3 = [sx * hw, S.r + Math.sin(t0) * S.r, z + Math.cos(t0) * S.r], p1: V3 = [sx * hw, S.r + Math.sin(t1) * S.r, z + Math.cos(t1) * S.r];
          if (sx > 0) body.tri(o, p1, p0, null, null, null, 0x161718, TYRE);
          else body.tri(o, p0, p1, null, null, null, 0x161718, TYRE);
        }
      }
  }
  // headlight pools on the road ahead (glass mesh, additive; lit only with the lamps on at night)
  if (glass) {
    const n0 = 9, n1 = 5, z0 = -L / 2 - 0.3, len = 15, up: V3 = [0, 1, 0];
    const at = (i: number, k: number): V3 => {
      const t = i / (n0 - 1), w = 0.75 + 4.2 * t, s = (k / (n1 - 1)) * 2 - 1;
      return [s * w, 0.06, z0 - t * len];
    };
    const lum = (i: number, k: number) => {
      const t = i / (n0 - 1), s = (k / (n1 - 1)) * 2 - 1;
      const v = Math.min(1, t * 8) * (1 - t) ** 1.6 * (1 - s * s);
      return Math.round(v * 255) * 0x010101;
    };
    for (let i = 0; i + 1 < n0; i++)
      for (let k = 0; k + 1 < n1; k++) {
        const a = at(i, k), bq = at(i, k + 1), c = at(i + 1, k), d = at(i + 1, k + 1);
        glass.vert(a, up, lum(i, k), BEAM);
        glass.vert(bq, up, lum(i, k + 1), BEAM);
        glass.vert(c, up, lum(i + 1, k), BEAM);
        glass.vert(bq, up, lum(i, k + 1), BEAM);
        glass.vert(d, up, lum(i + 1, k + 1), BEAM);
        glass.vert(c, up, lum(i + 1, k), BEAM);
      }
  }
}

export function carGeometries(): { body: THREE.BufferGeometry; glass: THREE.BufferGeometry; lod: THREE.BufferGeometry; wheel: THREE.BufferGeometry } {
  const body = new G(), glass = new G(), lod = new G();
  BODIES.forEach((b, t) => {
    body.type = glass.type = lod.type = t;
    loft(b, body, glass, false);
    loft(b, lod, null, true);
  });
  return { body: body.build(), glass: glass.build(), lod: lod.build(), wheel: wheelGeo() };
}

// radius 1 (scaled per car by r), 0.215 m wide, axle along x; the same both sides (left wheels are not mirrored)
function wheelGeo(): THREE.BufferGeometry {
  const w = new G(), rot = new THREE.Matrix4().makeRotationZ(Math.PI / 2);
  const tyre = [[0.66, -0.094], [0.79, -0.107], [0.92, -0.104], [0.982, -0.085], [1, -0.05], [1, 0.05], [0.982, 0.085], [0.92, 0.104], [0.79, 0.107], [0.66, 0.094]];
  w.geo(new THREE.LatheGeometry(tyre.map(([r, y]) => new THREE.Vector2(r, y)), 22), rot, 0x161718, TYRE);
  // rim lip and barrel, a dark disc behind the spokes, five spokes and a hub on each face
  const lip = [[0.665, 0.096], [0.6, 0.088], [0.6, -0.088], [0.665, -0.096]]; // faces the hub
  w.geo(new THREE.LatheGeometry(lip.map(([r, y]) => new THREE.Vector2(r, y)), 22), rot, 0xc3c7cc, METAL);
  w.geo(new THREE.CylinderGeometry(0.6, 0.6, 0.06, 18), rot, 0x2c2e31, GLOSS);
  for (const sx of [1, -1]) {
    for (let k = 0; k < 5; k++) {
      const m = new THREE.Matrix4().makeRotationX((k / 5) * Math.PI * 2).multiply(new THREE.Matrix4().makeTranslation(sx * 0.072, 0.4, 0));
      w.geo(new THREE.BoxGeometry(0.03, 0.42, 0.13), m, 0xc3c7cc, METAL);
    }
    w.geo(new THREE.CylinderGeometry(0.2, 0.22, 0.04, 12), new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(sx * 0.085, 0, 0), 0xb4b8bd, METAL);
  }
  return w.build();
}

// ---------------------------------------------------------------------------------------------------------------
// Materials: one physical material for bodies, wheels and the LOD (clear-coat paint picks up scene.environment, the
// sky); one transparent one for glass and headlight pools; one depth material that drops the other bodies.

const VERT_DECL = "attribute float aKind;\nattribute float aType;\nattribute float iType;\nattribute vec3 iLamp;\nvarying float vKind;\nvarying vec3 vLamp;\n";
const pick = (vs: string) =>
  vs
    .replace("#include <common>", "#include <common>\n" + VERT_DECL)
    .replace("#include <begin_vertex>", "#include <begin_vertex>\n  if (abs(aType - iType) > 0.5) transformed = vec3(0.0);\n  vKind = aKind;\n  vLamp = iLamp;");
const paintVert = (vs: string) =>
  pick(vs).replace(
    "#include <color_vertex>",
    "#include <color_vertex>\n#ifdef USE_INSTANCING_COLOR\n  vColor.rgb = aKind < 0.5 ? instanceColor.rgb : color.rgb;\n#endif",
  );

export function carMaterials(): { body: THREE.MeshPhysicalMaterial; glass: THREE.MeshPhysicalMaterial; depth: THREE.MeshDepthMaterial } {
  const body = addSnow(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.3, clearcoat: 1, clearcoatRoughness: 0.16, side: THREE.DoubleSide }), 0.6, "cars");
  const snow = body.onBeforeCompile;
  body.onBeforeCompile = (sh, r) => {
    snow.call(body, sh, r);
    sh.uniforms.uNight = ENV.night;
    sh.vertexShader = paintVert(sh.vertexShader);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vKind;\nvarying vec3 vLamp;\nuniform float uNight;")
      .replace("#include <color_fragment>", "#include <color_fragment>\n  float kind = floor(vKind + 0.5);\n  bool inner = !gl_FrontFacing;\n  float carMetal = 0.0;")
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
  if (kind < 0.5) { roughnessFactor = 0.36; carMetal = 0.4; }
  else if (kind < 1.5) roughnessFactor = 0.22;
  else if (kind < 2.5) { roughnessFactor = 0.24; carMetal = 0.95; }
  else if (kind < 3.5) { roughnessFactor = 0.08; carMetal = 0.6; }
  else if (kind < 4.5) roughnessFactor = 0.12;
  else if (kind < 5.5) roughnessFactor = 0.95;
  else if (kind < 6.5) roughnessFactor = 0.86;
  else if (kind < 7.5) roughnessFactor = 0.5;
  else if (kind < 8.5) { roughnessFactor = 0.1; carMetal = 0.4; }
  else roughnessFactor = 0.72;`,
      )
      .replace(
        "#include <metalnessmap_fragment>",
        `#include <metalnessmap_fragment>
  metalnessFactor = carMetal * (1.0 - sAmt);
  if (inner) { diffuseColor.rgb = vec3(0.022); roughnessFactor = 0.95; metalnessFactor = 0.0; }`,
      )
      .replace(
        "#include <lights_physical_fragment>",
        `#include <lights_physical_fragment>
#ifdef USE_CLEARCOAT
  material.clearcoat = inner || kind > 1.5 ? 0.0 : kind < 0.5 ? 1.0 - sAmt : 0.5;
#endif`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
  if (!inner) {
    if (kind > 2.5 && kind < 3.5) totalEmissiveRadiance += vec3(1.0, 0.95, 0.86) * vLamp.x * (0.6 + 3.4 * uNight);
    else if (kind > 3.5 && kind < 4.5) totalEmissiveRadiance += vec3(1.0, 0.012, 0.008) * (vLamp.x * (0.1 + 0.9 * uNight) + vLamp.y * 2.2);
    else if (kind > 7.5 && kind < 8.5) totalEmissiveRadiance += vec3(1.0, 0.98, 0.95) * vLamp.z * 2.4;
  }`,
      );
  };
  body.customProgramCacheKey = () => "cars-body-2";

  const glass = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.16, metalness: 0, transparent: true, premultipliedAlpha: true, depthWrite: false });
  glass.onBeforeCompile = (sh) => {
    sh.uniforms.uNight = ENV.night;
    sh.vertexShader = pick(sh.vertexShader);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vKind;\nvarying vec3 vLamp;\nuniform float uNight;")
      .replace("#include <color_fragment>", "#include <color_fragment>\n  float kind = floor(vKind + 0.5);\n  diffuseColor.a = kind < 10.5 ? 0.5 : 0.8;")
      .replace(
        "#include <normal_fragment_maps>",
        "#include <normal_fragment_maps>\n  diffuseColor.a = mix(diffuseColor.a, 0.96, pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 3.0));",
      )
      .replace("#include <dithering_fragment>", "#include <dithering_fragment>\n  if (kind > 11.5) gl_FragColor = vec4(vColor.rgb * vLamp.x * uNight * 0.5, 0.0);");
  };
  glass.customProgramCacheKey = () => "cars-glass";

  const depth = new THREE.MeshDepthMaterial();
  depth.onBeforeCompile = (sh) => {
    sh.vertexShader = pick(sh.vertexShader);
  };
  depth.customProgramCacheKey = () => "cars-depth";
  return { body, glass, depth };
}
