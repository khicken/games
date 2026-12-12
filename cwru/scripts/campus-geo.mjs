// Geometry helpers for build-campus.mjs (adapted from cars/scripts/maps-geo.mjs).
import { inflateSync } from "node:zlib";
import { terrarium } from "./campus-net.mjs";

export function decodePng(buf) {
  let p = 8, w = 0, h = 0, ct = 0;
  const idat = [];
  while (p < buf.length) {
    const len = buf.readUInt32BE(p), type = buf.toString("ascii", p + 4, p + 8), d = buf.subarray(p + 8, p + 8 + len);
    if (type === "IHDR") { w = d.readUInt32BE(0); h = d.readUInt32BE(4); ct = d[9]; if (d[8] !== 8) throw new Error("png depth"); }
    else if (type === "IDAT") idat.push(d);
    else if (type === "IEND") break;
    p += 12 + len;
  }
  const bpp = ct === 6 ? 4 : ct === 2 ? 3 : 0;
  if (!bpp) throw new Error("png color type " + ct);
  const raw = inflateSync(Buffer.concat(idat)), stride = w * bpp, out = new Uint8Array(h * stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], src = y * (stride + 1) + 1, o = y * stride;
    for (let i = 0; i < stride; i++) {
      const x = raw[src + i], a = i >= bpp ? out[o + i - bpp] : 0, b = y ? out[o + i - stride] : 0, c = y && i >= bpp ? out[o + i - stride - bpp] : 0;
      let v = x;
      if (f === 1) v = x + a;
      else if (f === 2) v = x + b;
      else if (f === 3) v = x + ((a + b) >> 1);
      else if (f === 4) { const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); v = x + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c); }
      out[o + i] = v & 255;
    }
  }
  return { w, h, bpp, data: out };
}

// Terrarium DEM at one zoom. load() fetches the tiles for a lat/lon box, at() samples bilinear.
export function createDem(zoom) {
  const n = 2 ** zoom, tiles = new Map();
  const px = (lat, lon) => {
    const s = Math.sin((lat * Math.PI) / 180);
    return [((lon + 180) / 360) * n * 256, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n * 256];
  };
  const raw = (gx, gy) => {
    const t = tiles.get(((gx >> 8) * n + (gy >> 8)));
    if (!t) throw new Error(`dem tile missing ${gx >> 8},${gy >> 8}`);
    const o = ((gy & 255) * 256 + (gx & 255)) * t.bpp, d = t.data;
    return d[o] * 256 + d[o + 1] + d[o + 2] / 256 - 32768;
  };
  return {
    async load(s, w, nn, e) {
      const [x0, y0] = px(nn, w), [x1, y1] = px(s, e);
      for (let tx = Math.floor(x0 / 256) - 0; tx <= Math.floor(x1 / 256); tx++)
        for (let ty = Math.floor(y0 / 256); ty <= Math.floor(y1 / 256); ty++)
          if (!tiles.has(tx * n + ty)) tiles.set(tx * n + ty, decodePng(await terrarium(zoom, tx, ty)));
    },
    at(lat, lon) {
      const [x, y] = px(lat, lon), fx = x - 0.5, fy = y - 0.5, ix = Math.floor(fx), iy = Math.floor(fy), u = fx - ix, v = fy - iy;
      return (raw(ix, iy) * (1 - u) + raw(ix + 1, iy) * u) * (1 - v) + (raw(ix, iy + 1) * (1 - u) + raw(ix + 1, iy + 1) * u) * v;
    },
  };
}

// WGS84 meters per degree of latitude / longitude at latitude `lat` (degrees). Accurate to ~1 cm/deg.
export function metersPerDeg(lat) {
  const p = (lat * Math.PI) / 180;
  return {
    lat: 111132.92 - 559.82 * Math.cos(2 * p) + 1.175 * Math.cos(4 * p) - 0.0023 * Math.cos(6 * p),
    lon: 111412.84 * Math.cos(p) - 93.5 * Math.cos(3 * p) + 0.118 * Math.cos(5 * p),
  };
}

// Slope-aware smoothing of a height grid (row-major, cols x rows, spacing `step` m). DEM resampling leaves
// stair-step bumps of a few decimeters on flat ground; a Gaussian blur of `sigma` cells removes them, but the same
// blur rounds off real banks. So the blur is blended out where the raw slope (rise/run, over +-1 cell) runs from
// s0 (full blur) to s1 (raw heights). Returns a new Float64Array.
// `dilate` (cells) takes the max slope over a neighbourhood, so ground just above or below a bank is not pulled
// toward it by the blur.
export function smoothTerrain(H, cols, rows, step, { sigma = 1, s0 = 0.18, s1 = 0.3, dilate = 0 } = {}) {
  const R = Math.max(1, Math.ceil(sigma * 2.5)), k = [];
  let ks = 0;
  for (let a = -R; a <= R; a++) { const w = Math.exp(-(a * a) / (2 * sigma * sigma)); k.push(w); ks += w; }
  for (let a = 0; a < k.length; a++) k[a] /= ks;
  const tmp = new Float64Array(H.length), S = new Float64Array(H.length);
  // separable, renormalised at the borders
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    let s = 0, n = 0;
    for (let a = -R; a <= R; a++) { const ii = i + a; if (ii < 0 || ii >= cols) continue; s += H[j * cols + ii] * k[a + R]; n += k[a + R]; }
    tmp[j * cols + i] = s / n;
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    let s = 0, n = 0;
    for (let a = -R; a <= R; a++) { const jj = j + a; if (jj < 0 || jj >= rows) continue; s += tmp[jj * cols + i] * k[a + R]; n += k[a + R]; }
    S[j * cols + i] = s / n;
  }
  let slope = new Float64Array(H.length);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const il = Math.max(0, i - 1), ir = Math.min(cols - 1, i + 1), jd = Math.max(0, j - 1), ju = Math.min(rows - 1, j + 1);
    const gx = (H[j * cols + ir] - H[j * cols + il]) / ((ir - il) * step), gz = (H[ju * cols + i] - H[jd * cols + i]) / ((ju - jd) * step);
    slope[j * cols + i] = Math.hypot(gx, gz);
  }
  if (dilate > 0) { // separable max filter
    const t2 = new Float64Array(H.length), d2 = new Float64Array(H.length);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      let m = 0;
      for (let a = Math.max(0, i - dilate); a <= Math.min(cols - 1, i + dilate); a++) m = Math.max(m, slope[j * cols + a]);
      t2[j * cols + i] = m;
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      let m = 0;
      for (let a = Math.max(0, j - dilate); a <= Math.min(rows - 1, j + dilate); a++) m = Math.max(m, t2[a * cols + i]);
      d2[j * cols + i] = m;
    }
    slope = d2;
  }
  const out = new Float64Array(H.length);
  const ss = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
  for (let q = 0; q < H.length; q++) out[q] = H[q] + (S[q] - H[q]) * (1 - ss(s0, s1, slope[q]));
  return out;
}

/**
 * Node heights for a grid mesh (cells split on the (i,j)-(i+1,j+1) diagonal, as world-geom.ts draws it) that follow a
 * fine height field as closely as that mesh can: least squares over samples every step/n, with a light pull towards
 * the neighbours (lambda) and the start heights (mu) so a node no sample touches stays put. Gauss-Seidel from H.
 * sample(x, z) -> height or NaN; extra: more samples [x, z, weight, height?] (where it matters most). Returns a new array.
 * fixed: nodes kept as they are in H. own: the membrane only joins nodes that have samples of their own (so a node
 * fitted to the walk beside it is not pulled up the bank by a neighbour that has none).
 */
export function fitTerrain(H, cols, rows, step, x0, z0, sample, { n = 4, lambda = 0.05, mu = 0.01, iters = 300, extra = [], fixed = null, own = false, terms = [] } = {}) {
  const N = cols * rows, D = new Float64Array(N), R = new Float64Array(N);
  // off-diagonal couplings: E (i+1), S (j+1), SE (i+1, j+1); the others are their mirrors; any other pair (the terms
  // below reach farther) in a map
  const E = new Float64Array(N), S = new Float64Array(N), SE = new Float64Array(N), far = new Map();
  const add = (p, q, v) => {
    if (p === q) { D[p] += v; return; }
    const a = Math.min(p, q), d = Math.max(p, q) - a;
    if (d === 1) E[a] += v; else if (d === cols) S[a] += v; else if (d === cols + 1) SE[a] += v; else far.set(a * N + a + d, (far.get(a * N + a + d) || 0) + v);
  };
  const bary = (x, z) => {
    const fx = (x - x0) / step, fz = (z - z0) / step, i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
    if (i < 0 || j < 0 || i >= cols - 1 || j >= rows - 1) return null;
    const k = j * cols + i;
    return u >= v ? [[k, 1 - u], [k + 1, u - v], [k + cols + 1, v]] : [[k, 1 - v], [k + cols, v - u], [k + cols + 1, u]];
  };
  const put = (x, z, w, y = sample(x, z)) => {
    const fx = (x - x0) / step, fz = (z - z0) / step, i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
    if (i < 0 || j < 0 || i >= cols - 1 || j >= rows - 1 || Number.isNaN(y)) return;
    const k = j * cols + i;
      // u >= v: h00 + (h10 - h00) u + (h11 - h10) v; else h00 + (h11 - h01) u + (h01 - h00) v
      const nodes = u >= v ? [[k, 1 - u], [k + 1, u - v], [k + cols + 1, v]] : [[k, 1 - v], [k + cols, v - u], [k + cols + 1, u]];
    for (const [p, wp] of nodes) { R[p] += w * wp * y; for (const [q, wq] of nodes) if (p <= q) add(p, q, w * wp * wq); }
  };
  for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) put(x0 + (i + (a + 0.5) / n) * step, z0 + (j + (b + 0.5) / n) * step, 1);
  for (const [x, z, w, y] of extra) put(x, z, w, y); // (y: a given height instead of the sample)
  // linear terms: w * (sum of c * height at (x, z) - t)^2, e.g. a road's curvature along its line or its cross slope
  for (const { p, t = 0, w } of terms) {
    const m = new Map();
    let ok = true;
    for (const [x, z, c] of p) { const b = bary(x, z); if (!b) { ok = false; break; } for (const [k, wk] of b) m.set(k, (m.get(k) || 0) + c * wk); }
    if (!ok) continue;
    const L = [...m];
    for (const [a, ca] of L) { R[a] += w * ca * t; for (const [b, cb] of L) if (a <= b) add(a, b, w * ca * cb); }
  }
  const FN = new Map(); // node -> [[other, coupling], ...] for the far pairs
  for (const [key, v] of far) { const a = Math.floor(key / N), b = key - a * N; (FN.get(a) || FN.set(a, []).get(a)).push([b, v]); (FN.get(b) || FN.set(b, []).get(b)).push([a, v]); }
  const touched = new Uint8Array(N);
  for (let k = 0; k < N; k++) touched[k] = D[k] > 0 ? 1 : 0;
  // membrane between neighbours along the mesh edges, and the pull to the start
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const k = j * cols + i;
    for (const q of [i + 1 < cols ? k + 1 : -1, j + 1 < rows ? k + cols : -1, i + 1 < cols && j + 1 < rows ? k + cols + 1 : -1]) if (q >= 0 && (!own || (touched[k] && touched[q]))) { add(k, k, lambda); add(q, q, lambda); add(k, q, -lambda); }
    D[k] += mu; R[k] += mu * H[k];
  }
  const h = Float64Array.from(H);
  for (let it = 0; it < iters; it++) for (let k = 0; k < N; k++) {
    if (!touched[k] || (fixed && fixed[k])) continue;
    let s = R[k];
    if (k + 1 < N) s -= E[k] * h[k + 1];
    if (k >= 1) s -= E[k - 1] * h[k - 1];
    if (k + cols < N) s -= S[k] * h[k + cols];
    if (k >= cols) s -= S[k - cols] * h[k - cols];
    if (k + cols + 1 < N) s -= SE[k] * h[k + cols + 1];
    if (k >= cols + 1) s -= SE[k - cols - 1] * h[k - cols - 1];
    const fn = FN.get(k);
    if (fn) for (const [q, v] of fn) s -= v * h[q];
    h[k] = (h[k] + 1.5 * (s / D[k] - h[k])); // over-relaxed
  }
  return h;
}

export function areaOf(pts) { // signed, in x,z. Negative = counterclockwise seen from above (north up).
  let a = 0;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) a += pts[j][0] * pts[i][1] - pts[i][0] * pts[j][1];
  return a / 2;
}

export function simplify(pts, tol, closed) {
  if (pts.length < 4) return pts;
  if (closed) {
    let far = 1, d = 0;
    for (let i = 1; i < pts.length; i++) { const q = (pts[i][0] - pts[0][0]) ** 2 + (pts[i][1] - pts[0][1]) ** 2; if (q > d) { d = q; far = i; } }
    const a = simplify(pts.slice(0, far + 1), tol, false), b = simplify([...pts.slice(far), pts[0]], tol, false);
    return [...a.slice(0, -1), ...b.slice(0, -1)];
  }
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [i, j] = stack.pop();
    const [ax, az] = pts[i], [bx, bz] = pts[j], dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz) || 1e-9;
    let k = -1, m = tol;
    for (let q = i + 1; q < j; q++) {
      const d = Math.abs((pts[q][0] - ax) * dz - (pts[q][1] - az) * dx) / L;
      if (d > m) { m = d; k = q; }
    }
    if (k > 0) { keep[k] = 1; stack.push([i, k], [k, j]); }
  }
  return pts.filter((_, i) => keep[i]);
}

export function clipRect(pts, x0, z0, x1, z1) {
  const edges = [[(p) => p[0] >= x0, (a, b) => [x0, a[1] + ((b[1] - a[1]) * (x0 - a[0])) / (b[0] - a[0])]], [(p) => p[0] <= x1, (a, b) => [x1, a[1] + ((b[1] - a[1]) * (x1 - a[0])) / (b[0] - a[0])]], [(p) => p[1] >= z0, (a, b) => [a[0] + ((b[0] - a[0]) * (z0 - a[1])) / (b[1] - a[1]), z0]], [(p) => p[1] <= z1, (a, b) => [a[0] + ((b[0] - a[0]) * (z1 - a[1])) / (b[1] - a[1]), z1]]];
  let out = pts;
  for (const [inside, cut] of edges) {
    const src = out;
    out = [];
    for (let i = 0; i < src.length; i++) {
      const a = src[(i + src.length - 1) % src.length], b = src[i];
      if (inside(b)) { if (!inside(a)) out.push(cut(a, b)); out.push(b); }
      else if (inside(a)) out.push(cut(a, b));
    }
    if (!out.length) break;
  }
  return out;
}


/**
 * The walk bands (each path's width, at least 1.2 m) on a 0.5 m raster, and the grid nodes of every cell they touch.
 * band(x, z): on a walk or street. nodes: Uint8Array over the grid, 1 = a corner of such a cell.
 */
export function benchNodes(paths, B, step, cols, rows) {
  const R = 0.5, W = Math.ceil((B.maxX - B.minX) / R), H = Math.ceil((B.maxZ - B.minZ) / R), band = new Uint8Array(W * H);
  for (const p of paths) {
    const r = Math.max(0.6, p.width / 2);
    for (let k = 1; k < p.pts.length; k++) {
      const [ax, az] = p.pts[k - 1], [bx, bz] = p.pts[k], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
      const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - r - B.minX) / R)), i1 = Math.min(W - 1, Math.floor((Math.max(ax, bx) + r - B.minX) / R));
      const j0 = Math.max(0, Math.floor((Math.min(az, bz) - r - B.minZ) / R)), j1 = Math.min(H - 1, Math.floor((Math.max(az, bz) + r - B.minZ) / R));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const x = B.minX + (i + 0.5) * R, z = B.minZ + (j + 0.5) * R, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
        if ((x - ax - dx * t) ** 2 + (z - az - dz * t) ** 2 <= r * r) band[j * W + i] = 1;
      }
    }
  }
  const nodes = new Uint8Array(cols * rows);
  let count = 0;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    if (!band[j * W + i]) continue;
    const ci = Math.min(cols - 2, Math.floor(((i + 0.5) * R) / step)), cj = Math.min(rows - 2, Math.floor(((j + 0.5) * R) / step)), k = cj * cols + ci;
    for (const q of [k, k + 1, k + cols, k + cols + 1]) if (!nodes[q]) { nodes[q] = 1; count++; }
  }
  return { nodes, count, band: (x, z) => { const i = Math.floor((x - B.minX) / R), j = Math.floor((z - B.minZ) / R); return i >= 0 && j >= 0 && i < W && j < H && band[j * W + i] === 1; } };
}

/**
 * Where the walks' own profile (at(x, z), every 0.5 m along each path) climbs steeper than grade g (the lidar has a wall
 * or an unmapped flight across a walk, or a short link runs straight down a bank), the climb is spread into a ramp of
 * grade g. The walks are one network (shared and crossing points, and a walk's end on another walk, are joined), so a
 * ramp too long for a short link carries on into the walks it meets. cut: only lower the high side (a dug-out
 * underpass keeps its depth). A walk the ramp would move more than `most` m is left as it is (a hillside path or
 * an unmapped flight: bulldozing it reshapes the hill), and no samples go where skip(x, z) (the rail beds). Returns
 * fit samples [x, z, weight, height] along the ramps (centre line and both sides), the number of walks eased and the
 * number left too steep.
 */
export function gradeLimit(paths, at, g = 0.4, weight = 40, cut = false, skip = () => false, most = 1.5) {
  const X = [], Z = [], P = [], NX = [], NZ = [], E = [];
  const runs = [];
  paths.forEach((p, pi) => {
    const first = X.length;
    for (let k = 1; k < p.pts.length; k++) {
      const [ax, az] = p.pts[k - 1], [bx, bz] = p.pts[k], l = Math.hypot(bx - ax, bz - az) || 1, m = Math.max(1, Math.ceil(l / 0.5));
      for (let i = k === 1 ? 0 : 1; i <= m; i++) {
        if (X.length > first) E.push([X.length - 1, X.length, l / m]);
        X.push(ax + ((bx - ax) * i) / m); Z.push(az + ((bz - az) * i) / m); P.push(pi); NX.push(-(bz - az) / l); NZ.push((bx - ax) / l);
      }
    }
    runs.push([first, X.length]);
  });
  // join: points of different walks within 0.3 m (shared and crossing nodes), and each walk's ends to the nearest point
  // of another walk within 1 m
  const grid = new Map(), key = (x, z) => `${Math.floor(x)},${Math.floor(z)}`;
  for (let i = 0; i < X.length; i++) { const kk = key(X[i], Z[i]); (grid.get(kk) || grid.set(kk, []).get(kk)).push(i); }
  const around = (x, z, r, fn) => { for (let gx = Math.floor(x - r); gx <= Math.floor(x + r); gx++) for (let gz = Math.floor(z - r); gz <= Math.floor(z + r); gz++) for (const q of grid.get(`${gx},${gz}`) || []) fn(q); };
  for (let i = 0; i < X.length; i++) around(X[i], Z[i], 0.3, (q) => { if (q > i && P[q] !== P[i]) { const d = Math.hypot(X[q] - X[i], Z[q] - Z[i]); if (d < 0.3) E.push([i, q, d]); } });
  for (const [s0, s1] of runs) for (const i of s1 > s0 ? [s0, s1 - 1] : []) {
    let best = -1, bd = 1;
    around(X[i], Z[i], 1, (q) => { if (P[q] !== P[i]) { const d = Math.hypot(X[q] - X[i], Z[q] - Z[i]); if (d < bd) { bd = d; best = q; } } });
    if (best >= 0) E.push([i, best, bd]);
  }
  const y0 = X.map((x, i) => at(x, Z[i])), y = y0.slice();
  for (let it = 0; it < 600; it++) {
    let worst = 0;
    const order = it % 2 ? E.length - 1 : 0, dir = it % 2 ? -1 : 1;
    for (let n = 0, e = order; n < E.length; n++, e += dir) {
      const [i, j, d] = E[e];
      if (Number.isNaN(y[i]) || Number.isNaN(y[j])) continue;
      const over = Math.abs(y[j] - y[i]) - g * d;
      if (over <= 1e-4) continue;
      const hi = y[j] > y[i] ? j : i, lo = hi === j ? i : j;
      if (cut) y[hi] -= over; else { y[hi] -= over / 2; y[lo] += over / 2; }
      worst = Math.max(worst, over);
    }
    if (worst < 0.003) break;
  }
  // the ramp and 3 m either side of it along its walk (so the fit cannot steepen where the ramp meets the walk)
  const near = new Uint8Array(X.length), eased = new Set(), steep = new Set();
  for (let i = 0; i < X.length; i++) if (Math.abs(y[i] - y0[i]) > most) steep.add(P[i]);
  for (const [s0, s1] of runs) for (let i = s0; i < s1; i++) if (Math.abs(y[i] - y0[i]) > 0.01 && !steep.has(P[i])) { eased.add(P[i]); for (let k = Math.max(s0, i - 6); k <= Math.min(s1 - 1, i + 6); k++) near[k] = 1; }
  const out = [];
  for (let i = 0; i < X.length; i++) if (near[i] && !Number.isNaN(y[i]) && !skip(X[i], Z[i])) {
    const r = Math.max(0.3, paths[P[i]].width / 2 - 0.2);
    for (const o of [-r, 0, r]) out.push([X[i] + NX[i] * o, Z[i] + NZ[i] * o, weight, y[i]]);
  }
  return { samples: out, ramps: eased.size, steep: steep.size };
}

/**
 * Walks checked the way a walker feels them (placement-test section 6): along each centre line every 8 cm, the rise
 * between points 8 cm either side. Where it is over limit the triangle under the walk has a corner far off the walk's
 * level (a rail cut, a carved bank or a pond bed one node away): that corner is moved halfway to the walk's level, so
 * the bank starts one node further out, as a retaining wall would. keep(k): nodes that may not move.
 * Returns the walks that still have a step: [x, z, rise] at the worst.
 */
export function smoothWalkSteps(paths, H, cols, rows, step, x0, z0, skip, keep, limit = 0.06, rounds = 60) {
  const at = (x, z) => {
    const fx = Math.min(cols - 1.0001, Math.max(0, (x - x0) / step)), fz = Math.min(rows - 1.0001, Math.max(0, (z - z0) / step));
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * cols + i;
    return u >= v ? { y: H[k] + (H[k + 1] - H[k]) * u + (H[k + cols + 1] - H[k + 1]) * v, n: [k, k + 1, k + cols + 1] } : { y: H[k] + (H[k + cols + 1] - H[k + cols]) * u + (H[k + cols] - H[k]) * v, n: [k, k + cols, k + cols + 1] };
  };
  let left = [];
  for (let r = 0; r < rounds; r++) {
    let moved = 0;
    left = [];
    for (const p of paths) {
      let bad = false;
      for (let k = 1; k < p.pts.length; k++) {
        const a = p.pts[k - 1], b = p.pts[k], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (l < 0.2) continue;
        // (the centre line and 15 cm either side: the game's copy of the line is rounded to 10 cm)
        for (let s = 0.1; s < l - 0.1; s += 0.08) for (const o of [-0.15, 0, 0.15]) {
          const P = (d) => [a[0] + ((b[0] - a[0]) * (s + d)) / l - ((b[1] - a[1]) * o) / l, a[1] + ((b[1] - a[1]) * (s + d)) / l + ((b[0] - a[0]) * o) / l];
          const A = at(...P(-0.08)), B = at(...P(0.08));
          if (Math.abs(B.y - A.y) <= limit || skip(...P(0))) continue;
          if (!bad || Math.abs(B.y - A.y) > bad[2]) bad = [...P(0), Math.abs(B.y - A.y)];
          const level = (A.y + B.y) / 2;
          let best = -1, bd = 0;
          for (const q of [...A.n, ...B.n]) if (!keep(q) && Math.abs(H[q] - level) > bd) { bd = Math.abs(H[q] - level); best = q; }
          if (best >= 0) { H[best] += (level - H[best]) * 0.5; moved++; }
        }
      }
      if (bad) left.push(bad);
    }
    if (!moved) break;
  }
  return left;
}

/**
 * Streets as part of the ground fit: along every street, drive and service way on the ground, three lines (the
 * centre and 0.5 m in from each kerb) get a curvature term (h(a) - 2 h(b) + h(c) over 1.25 m stations, so a car feels
 * no kink) and each station a cross term (straight across, kerb to kerb) and a cross slope term toward the survey's
 * own fall clamped to 2.5 %. sample(x, z): the lidar (NaN where none). Returns the terms for fitTerrain.
 */
export function roadTerms(paths, sample, { curve = 30, flat = 10, fall = 4, d = 1.25 } = {}) {
  const out = [];
  for (const p of paths) {
    if (!/^(major|road|service)$/.test(p.kind) || p.pts.length < 2) continue;
    const t = p._t || {};
    if (t.bridge || t.tunnel || t.covered === "yes" || (+t.layer || 0) !== 0 || (p._f || 0) & (4 | 32 | 64)) continue;
    const st = [];
    for (let k = 1; k < p.pts.length; k++) {
      const [ax, az] = p.pts[k - 1], [bx, bz] = p.pts[k], L = Math.hypot(bx - ax, bz - az);
      if (L < 1e-3) continue;
      const tx = (bx - ax) / L, tz = (bz - az) / L, n = Math.max(1, Math.round(L / d)), w = p.w || null;
      for (let s = st.length ? 1 : 0; s <= n; s++) {
        const f = s / n;
        const l = w ? w[k * 2 - 2] + (w[k * 2] - w[k * 2 - 2]) * f : p.width / 2, r = w ? w[k * 2 - 1] + (w[k * 2 + 1] - w[k * 2 - 1]) * f : p.width / 2;
        st.push({ x: ax + (bx - ax) * f, z: az + (bz - az) * f, tx, tz, l, r });
      }
    }
    const P = (q, o) => [q.x - q.tz * o, q.z + q.tx * o]; // o > 0: right of the line
    for (let k = 1; k + 1 < st.length; k++) {
      const a = st[k - 1], b = st[k], c = st[k + 1];
      for (const f of [-1, 0, 1]) {
        const o = (q) => (f < 0 ? -Math.max(0, q.l - 0.5) : f > 0 ? Math.max(0, q.r - 0.5) : 0);
        out.push({ p: [[...P(a, o(a)), 1], [...P(b, o(b)), -2], [...P(c, o(c)), 1]], w: curve });
      }
    }
    for (const q of st) {
      const L = P(q, -q.l), C = P(q, 0), Rr = P(q, q.r), W = q.l + q.r;
      if (W < 2) continue;
      out.push({ p: [[...L, q.r / W], [...C, -1], [...Rr, q.l / W]], w: flat });
      const yl = sample(...P(q, -q.l + 0.3)), yr = sample(...P(q, q.r - 0.3));
      if (yl === yl && yr === yr) out.push({ p: [[...Rr, 1], [...L, -1]], t: Math.max(-0.025, Math.min(0.025, (yr - yl) / (W - 0.6))) * W, w: fall });
    }
  }
  return out;
}

/**
 * Two-level ground: every other node (even i and j) is a 5 m grid; the nodes in between hold the 2.5 m detail.
 * (`tol`: metres, or a function of the node index.) Heights go to steps of `q` (build-campus.mjs: 5 cm, a 2.5 cm error, under the lidar's), and an in-between node within `tol` of the 5 m triangles' plane (the mean of its two
 * 5 m neighbours along the edge or diagonal it sits on) is put on it, unless `keep(i, j)`. A 5 m triangle whose three
 * in-between nodes all lie on it is one flat triangle: the game draws and drapes paving on it in one piece
 * (world-ground.ts, world-drape.ts), and the data stores a zero for it (packTerrain). Edits H in place.
 */
export function flattenFine(H, cols, rows, tol, keep = () => false, q = 0.02) {
  for (let j = 0; j < rows; j += 2) for (let i = 0; i < cols; i += 2) H[j * cols + i] = Math.round(H[j * cols + i] / q) * q;
  let moved = 0, kept = 0, se = 0;
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    if (!(i & 1) && !(j & 1)) continue;
    const ip = fineBase(H, cols, i, j), k = j * cols + i, d = H[k] - ip;
    if (Math.abs(d) <= (typeof tol === "number" ? tol : tol(k)) && !keep(i, j)) { H[k] = ip; se += d * d; moved++; }
    else { H[k] = ip + Math.round(d / q) * q; kept++; }
  }
  return { moved, kept, rms: Math.sqrt(se / Math.max(1, moved + kept)) };
}
/** The plane of the 5 m triangles at an in-between node: the mean of its two 5 m neighbours (cell diagonal (i-1, j-1)-(i+1, j+1)). */
export function fineBase(H, cols, i, j) {
  return i & 1 && j & 1 ? (H[(j - 1) * cols + i - 1] + H[(j + 1) * cols + i + 1]) / 2 : i & 1 ? (H[j * cols + i - 1] + H[j * cols + i + 1]) / 2 : (H[(j - 1) * cols + i] + H[(j + 1) * cols + i]) / 2;
}
