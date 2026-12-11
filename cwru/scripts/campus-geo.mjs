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
 * sample(x, z) -> height or NaN; extra: more samples [x, z, weight] (where it matters most). Returns a new array.
 */
export function fitTerrain(H, cols, rows, step, x0, z0, sample, { n = 4, lambda = 0.05, mu = 0.01, iters = 300, extra = [] } = {}) {
  const N = cols * rows, D = new Float64Array(N), R = new Float64Array(N);
  // off-diagonal couplings: E (i+1), S (j+1), SE (i+1, j+1); the others are their mirrors
  const E = new Float64Array(N), S = new Float64Array(N), SE = new Float64Array(N);
  const add = (p, q, v) => { if (p === q) D[p] += v; else { const a = Math.min(p, q), d = Math.max(p, q) - a; (d === 1 ? E : d === cols ? S : SE)[a] += v; } };
  const put = (x, z, w) => {
    const fx = (x - x0) / step, fz = (z - z0) / step, i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, y = sample(x, z);
    if (i < 0 || j < 0 || i >= cols - 1 || j >= rows - 1 || Number.isNaN(y)) return;
    const k = j * cols + i;
      // u >= v: h00 + (h10 - h00) u + (h11 - h10) v; else h00 + (h11 - h01) u + (h01 - h00) v
      const nodes = u >= v ? [[k, 1 - u], [k + 1, u - v], [k + cols + 1, v]] : [[k, 1 - v], [k + cols, v - u], [k + cols + 1, u]];
    for (const [p, wp] of nodes) { R[p] += w * wp * y; for (const [q, wq] of nodes) if (p <= q) add(p, q, w * wp * wq); }
  };
  for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) put(x0 + (i + (a + 0.5) / n) * step, z0 + (j + (b + 0.5) / n) * step, 1);
  for (const [x, z, w] of extra) put(x, z, w);
  const touched = new Uint8Array(N);
  for (let k = 0; k < N; k++) touched[k] = D[k] > 0 ? 1 : 0;
  // membrane between neighbours along the mesh edges, and the pull to the start
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const k = j * cols + i;
    for (const q of [i + 1 < cols ? k + 1 : -1, j + 1 < rows ? k + cols : -1, i + 1 < cols && j + 1 < rows ? k + cols + 1 : -1]) if (q >= 0) { add(k, k, lambda); add(q, q, lambda); add(k, q, -lambda); }
    D[k] += mu; R[k] += mu * H[k];
  }
  const h = Float64Array.from(H);
  for (let it = 0; it < iters; it++) for (let k = 0; k < N; k++) {
    if (!touched[k]) continue;
    let s = R[k];
    if (k + 1 < N) s -= E[k] * h[k + 1];
    if (k >= 1) s -= E[k - 1] * h[k - 1];
    if (k + cols < N) s -= S[k] * h[k + cols];
    if (k >= cols) s -= S[k - cols] * h[k - cols];
    if (k + cols + 1 < N) s -= SE[k] * h[k + cols + 1];
    if (k >= cols + 1) s -= SE[k - cols - 1] * h[k - cols - 1];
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

