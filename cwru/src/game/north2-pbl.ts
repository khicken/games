// Peter B. Lewis Building (Frank Gehry, 2002): orange-brick blocks about 20 m high with rounded corners, buried in
// folded sheets of stainless steel that crest at 36 m and, on the Bellflower / Ford side, pour down to the sidewalk.
// The steel is the LiDAR surface (data/pbl-roof.ts) with the brick blocks cut out of it, smooth-shaded, and shaded
// like brushed metal; along the street a bulging skirt carries it to the ground.
import type { Building, XZ } from "./contracts";
import { cap, groundRange, walls, type Kit } from "./buildings-kit";
import { offset, pointInRing, polyColliders, positive } from "./buildings-shape";
import { facadeTex } from "./buildings-tex";
import { buildingDoors } from "./doors";
import { PBL_ROOF } from "./data/pbl-roof";
import { glassSpecFor } from "./data/glass-specs";
import { mullOf } from "./glass-spec-pack";
import { clipRect } from "./landmarks-kit";
import { nameAt, wallAt } from "./north2-kit";

const BRICK = "#ffcaac"; // over the brick texture: the building's salmon-orange brick

// The brick blocks that stand clear of the steel: footprint and height above the ground (LiDAR).
const BLOCKS: { ring: XZ[]; h: number }[] = [
  { h: 20.6, ring: [[15.6, -706.1], [9.4, -695.6], [9, -692.6], [14.5, -687], [13.5, -681], [22.5, -681], [24, -685], [25.1, -690], [23.6, -691.1], [25.3, -692.9], [24.8, -696.3], [23.3, -699.1]] },
  { h: 20.6, ring: [[30.5, -687], [29, -681], [29.5, -669.5], [36, -668.5], [41.8, -672.7], [46, -677.1], [39.4, -683.7], [38.5, -686.5]] },
  { h: 24.6, ring: [[-33.9, -651.2], [-30.2, -647.3], [-26.2, -644.2], [-24.3, -643.9], [-20.6, -644.3], [-18.5, -645.5], [-13, -650.5], [-7.5, -657], [-5.5, -662], [-13, -664], [-20, -660.5], [-23.3, -659.5], [-27.6, -658.2], [-29.3, -657]] },
  { h: 20.6, ring: [[-24.2, -661.8], [-18.8, -667.2], [-16.1, -669], [-13.2, -670], [-10.7, -671.7], [-9.2, -671.4], [-9.5, -663], [-14, -661], [-20, -659.5], [-23.3, -659.5]] },
  { h: 14.5, ring: [[-3.8, -677.8], [-7.9, -680.9], [-9.8, -681.7], [-12, -680.1], [-14.8, -676], [-16.9, -674.3], [-17.5, -672.5], [-10.9, -674.4], [-8.9, -673.6], [-4, -673]] },
  { h: 17, ring: [[-0.3, -685.3], [9, -692.6], [14.5, -687], [13.5, -680], [4, -674], [-5, -673], [-3.8, -677.8], [-1.8, -683.6]] },
  { h: 20.6, ring: [[-12.1, -631.3], [-11, -631.3], [-6.1, -627.3], [-0.8, -624.3], [1.1, -623.5], [6.5, -632], [-1, -637.5], [-11.8, -636]] },
];

/** Brushed steel under an open sky: bright where it looks up, dark and streaked where it stands. */
function metal(nx: number, ny: number, nz: number, seam: number): [number, number, number] {
  const az = Math.atan2(nx, nz), up = Math.max(0, ny);
  const lobe = 0.5 + 0.5 * Math.cos(2 * az - 0.9) * 0.7 + 0.15 * Math.sin(5 * az + 3 * ny);
  const side = 0.3 + 0.5 * lobe; // reflects street and trees
  const t = Math.min(1, Math.pow(up, 0.85) * 1.25);
  const v = (side * (1 - t) + (0.82 + 0.1 * Math.sin(4 * nx + 3 * nz)) * t) * seam;
  const w = 1 - t;
  return [v * (1.1 + 0.03 * w), v * 1.0, v * (0.86 - 0.02 * w)];
}

export function lewis(k: Kit, b: Building) {
  const poly = positive(b.poly), g0 = groundRange(k.world, b.poly).lo;
  const { x0, z0, step, cols, rows, h } = PBL_ROOF;
  const at = (i: number, j: number) => j * cols + i;
  // --- the surface: LiDAR heights with holes filled, spread a little past the walls, and the brick blocks cut out
  let H = new Float32Array(cols * rows);
  for (let i = 0; i < H.length; i++) H[i] = h[i] / 10;
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) if (H[at(i, j)] < 8 && pointInRing(poly, x0 + (i + 0.5) * step, z0 + (j + 0.5) * step)) H[at(i, j)] = 0;
  for (let pass = 0; pass < 5; pass++) {
    const S = H.slice();
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++) {
        if (H[at(i, j)] > 0) continue;
        let s = 0, n = 0;
        for (let dj = -1; dj <= 1; dj++)
          for (let di = -1; di <= 1; di++) {
            const ii = i + di, jj = j + dj;
            if (ii < 0 || jj < 0 || ii >= cols || jj >= rows || !H[at(ii, jj)]) continue;
            s += H[at(ii, jj)];
            n++;
          }
        if (n > (pass < 2 ? 2 : 0)) S[at(i, j)] = s / n;
      }
    H = S;
  }
  const rings = BLOCKS.map((c) => ({ ring: positive(c.ring), h: c.h }));
  const block = (x: number, z: number) => rings.reduce((m, c) => (pointInRing(c.ring, x, z) ? Math.max(m, c.h) : m), 0);
  const B = new Float32Array(cols * rows);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) B[at(i, j)] = block(x0 + (i + 0.5) * step, z0 + (j + 0.5) * step);
  for (let pass = 0; pass < 1; pass++) {
    const S = H.slice();
    for (let j = 1; j < rows - 1; j++)
      for (let i = 1; i < cols - 1; i++) {
        let s = 0, n = 0;
        for (let dj = -1; dj <= 1; dj++)
          for (let di = -1; di <= 1; di++) {
            const v = H[at(i + di, j + dj)], w = di || dj ? (di && dj ? 0.5 : 1) : 4;
            if (v) (s += v * w), (n += w);
          }
        if (n) S[at(i, j)] = s / n;
      }
    H = S;
  }
  // under a block the steel drops out of sight unless it stands well above the parapet there
  for (let i = 0; i < H.length; i++) if (B[i] && H[i] < B[i] + 2.2) H[i] = Math.min(H[i], B[i] - 1.5);
  const hAt = (x: number, z: number) => {
    const u = Math.max(0, Math.min(cols - 1.001, (x - x0) / step - 0.5)), v = Math.max(0, Math.min(rows - 1.001, (z - z0) / step - 0.5));
    const i = Math.floor(u), j = Math.floor(v);
    let fu = u - i, fv = v - j;
    fu = fu * fu * (3 - 2 * fu) * 0.6 + fu * 0.4;
    fv = fv * fv * (3 - 2 * fv) * 0.6 + fv * 0.4;
    return (H[at(i, j)] * (1 - fu) + H[at(i + 1, j)] * fu) * (1 - fv) + (H[at(i, j + 1)] * (1 - fu) + H[at(i + 1, j + 1)] * fu) * fv;
  };
  const g = k.g.shingle;
  const put = (x: number, y: number, z: number, nx: number, ny: number, nz: number) => {
    const seam = 1 - 0.07 * Math.abs(Math.sin(y * 2.1 + x * 0.6 + z * 0.4));
    const c = metal(nx, ny, nz, seam);
    g.col.setRGB(c[0], c[1], c[2]);
    g.vert(x, g0 + y, z, nx, ny, nz, (x - z) * 0.18, y * 0.25 + (x + z) * 0.07);
  };
  const cell = k.quality === "low" ? 1.6 : 1.0, E = 0.75;
  let bx0 = Infinity, bx1 = -Infinity, bz0 = Infinity, bz1 = -Infinity;
  for (const p of poly) (bx0 = Math.min(bx0, p[0])), (bx1 = Math.max(bx1, p[0])), (bz0 = Math.min(bz0, p[1])), (bz1 = Math.max(bz1, p[1]));
  const V = (x: number, z: number) => {
    const gx = (hAt(x + E, z) - hAt(x - E, z)) / (2 * E), gz = (hAt(x, z + E) - hAt(x, z - E)) / (2 * E), l = Math.hypot(gx, 1, gz);
    put(x, hAt(x, z), z, -gx / l, 1 / l, -gz / l);
  };
  for (let x = bx0; x < bx1; x += cell)
    for (let z = bz0; z < bz1; z += cell) {
      const pc = clipRect(poly, x, z, x + cell, z + cell);
      if (pc.length < 3) continue;
      let sunk = true; // hidden inside a brick block
      for (const p of pc) if (block(p[0], p[1]) < hAt(p[0], p[1]) + 0.3) { sunk = false; break; }
      if (sunk) continue;
      for (let m = 1; m + 1 < pc.length; m++) {
        const a = pc[0], c = pc[m], d = pc[m + 1];
        const cr = (c[1] - a[1]) * (d[0] - a[0]) - (c[0] - a[0]) * (d[1] - a[1]);
        if (Math.abs(cr) < 1e-5) continue;
        V(a[0], a[1]);
        if (cr > 0) (V(c[0], c[1]), V(d[0], d[1]));
        else (V(d[0], d[1]), V(c[0], c[1]));
      }
    }

  // --- brick ----------------------------------------------------------------------------------
  const fac = facadeTex("brick"), br = k.g.brick;
  const LOW = 8.6, gm = mullOf(glassSpecFor(b), true); // the glass under the hem: its spec's mullions
  walls(br.setCol(BRICK), poly, g0 - 0.8, g0 + LOW, g0, fac);
  for (const c of rings) {
    walls(br.setCol(BRICK), c.ring, g0 + LOW, g0 + c.h, g0, fac);
    cap(k.g.roofFlat.setCol("#b9aea2"), c.ring, undefined, g0 + c.h - 0.9);
    const inn = offset(c.ring, -0.35), p = k.g.plain.setCol("#6a5148");
    walls(br.setCol(BRICK, 0.8), [...inn].reverse(), g0 + c.h - 0.9, g0 + c.h, g0, null);
    for (let i = 0; i < c.ring.length; i++) {
      const j = (i + 1) % c.ring.length, a = c.ring[i], d = c.ring[j], e = inn[j], f = inn[i];
      p.quadOut([a[0], g0 + c.h, a[1]], [d[0], g0 + c.h, d[1]], [e[0], g0 + c.h, e[1]], [f[0], g0 + c.h, f[1]], 0, 1, 0);
    }
  }

  // --- steel skirts along the edge ---------------------------------------------------------------
  // from / to: footprint vertices; foot: height of the hem above the ground; belly: how far it swells
  const O = b.poly;
  const skirt = (from: number, to: number, foot: (t: number) => number, belly: number, flare: number) => {
    const pts: XZ[] = [];
    const n = O.length, count = ((to - from + n) % n) + 1;
    const src = Array.from({ length: count }, (_, i) => O[(from + i) % n]);
    // resample about every metre along a smoothed line
    for (let i = 0; i + 1 < src.length; i++) {
      const p0 = src[Math.max(0, i - 1)], p1 = src[i], p2 = src[i + 1], p3 = src[Math.min(src.length - 1, i + 2)];
      const m = Math.max(1, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 1.1));
      for (let q = 0; q < m; q++) {
        const t = q / m, f = (a: number, c: number, d: number, e: number) => 0.5 * (2 * c + (d - a) * t + (2 * a - 5 * c + 4 * d - e) * t * t + (3 * c - a - 3 * d + e) * t * t * t);
        pts.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
      }
    }
    pts.push(src[src.length - 1]);
    const N = pts.length, R = 8;
    const dirs = pts.map((_, i) => {
      const a = pts[Math.max(0, i - 2)], c = pts[Math.min(N - 1, i + 2)], dx = c[0] - a[0], dz = c[1] - a[1], l = Math.hypot(dx, dz) || 1;
      let nx = dz / l, nz = -dx / l;
      if (pointInRing(poly, pts[i][0] + nx * 0.8, pts[i][1] + nz * 0.8)) (nx = -nx), (nz = -nz);
      return [nx, nz] as XZ;
    });
    const P = (i: number, j: number): [number, number, number] => {
      const ii = Math.max(0, Math.min(N - 1, i)), jj = Math.max(0, Math.min(R, j)), t = ii / (N - 1), v = jj / R;
      const p = pts[ii], d = dirs[ii];
      const top = hAt(p[0] - d[0] * 0.6, p[1] - d[1] * 0.6) + 0.15;
      const bot = Math.min(foot(t), top - 1);
      const ends = Math.min(1, Math.min(t, 1 - t) * 8);
      const out = 0.12 + ends * (belly * (0.55 + 0.45 * Math.sin(ii * 0.33 + 1.1)) * Math.sin(Math.PI * Math.pow(v, 0.8)) + flare * (1 - v) * (0.5 + 0.5 * Math.sin(ii * 0.21)));
      return [p[0] + d[0] * out, bot + (top - bot) * v, p[1] + d[1] * out];
    };
    const at2 = (i: number, j: number) => {
      const p = P(i, j), a = P(i + 1, j), c = P(i - 1, j), d = P(i, j + 1), e = P(i, j - 1);
      const ux = a[0] - c[0], uy = a[1] - c[1], uz = a[2] - c[2], vx = d[0] - e[0], vy = d[1] - e[1], vz = d[2] - e[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz) || 1, D = dirs[Math.max(0, Math.min(N - 1, i))];
      const s = nx * D[0] + nz * D[1] < 0 ? -1 / l : 1 / l;
      (nx *= s), (ny *= s), (nz *= s);
      put(p[0], p[1], p[2], nx, ny, nz);
    };
    const w = P(1, 0), w0 = P(0, 0), dirOK = (w[0] - w0[0]) * -dirs[0][1] + (w[2] - w0[2]) * dirs[0][0] > 0;
    for (let i = 0; i < N - 1; i++)
      for (let j = 0; j < R; j++) {
        const q: [number, number][] = dirOK ? [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]] : [[i + 1, j], [i, j], [i, j + 1], [i + 1, j + 1]];
        for (const m of [0, 1, 2, 0, 2, 3]) at2(q[m][0], q[m][1]);
      }
    // glass behind the hem
    for (let i = 0; i < N - 1; i++) {
      if (Math.max(foot(i / (N - 1)), foot((i + 1) / (N - 1))) > 6) continue;
      const a = pts[i], c = pts[i + 1], o = 0.06;
      k.g.dark.setCol("#2c3a44").quadOut([a[0] + dirs[i][0] * o, g0 - 0.8, a[1] + dirs[i][1] * o], [c[0] + dirs[i + 1][0] * o, g0 - 0.8, c[1] + dirs[i + 1][1] * o], [c[0] + dirs[i + 1][0] * o, g0 + LOW, c[1] + dirs[i + 1][1] * o], [a[0] + dirs[i][0] * o, g0 + LOW, a[1] + dirs[i][1] * o], dirs[i][0], 0, dirs[i][1]);
      if (i % 2 === 0) k.g.plain.setCol(gm.col).box(a[0] + dirs[i][0] * 0.1, g0 - 0.8, a[1] + dirs[i][1] * 0.1, Math.max(0.05, gm.w), LOW + 0.8, 0.16, Math.atan2(-dirs[i][0], -dirs[i][1]));
    }
  };
  // the long pour down to Bellflower: hem lifts over the side door (near (12.7,-618)) and at the main door end
  const hem = (t: number) => Math.max(0.5, 1.2 + 1.5 * Math.sin(t * 19 + 2.2)) + 3.2 * Math.exp(-(((t - 0.21) / 0.035) ** 2)) + (t > 0.94 ? (t - 0.94) * 40 : 0);
  skirt(40, 57, (t) => hem(t), 2.2, 0.35);
  skirt(30, 36, (t) => 8.2 + 1.2 * Math.sin(t * 7 + 1), 1.5, 1.6); // the sheet hanging between the two southern blocks
  skirt(59, 66, (t) => 9 + 2 * Math.sin(t * 6), 1.3, 1.4); // and the wave off the north-east corner

  for (const c of polyColliders(poly, undefined, g0 - 1, g0 + 14, 0.9)) k.colliders.push(c);
  const n = wallAt(O[57], O[58], [10, -660]);
  nameAt(k, n.F, "PETER B. LEWIS BUILDING", n.L / 2, g0 + 5.1, -0.12, 5, 0.5, "#e8ecef", "#5a4038", false, 0.62);
  buildingDoors(k, b);
}
