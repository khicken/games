// Streets that sit side by side: the two carriageways of a divided avenue, a busway beside the general lanes, the two
// ribbons where a two-way street splits. OSM draws each as a centre line with a width, so their ribbons overlap
// wherever the median is narrower than the half-widths add up to: double asphalt, two sets of lane lines over each other.
// fitCarriageways() pulls in the facing edges of every such pair to the line between them, in proportion to each
// side's half-width, so the asphalt stays continuous and nothing is drawn twice. Runs after fitPavement (p.w = per-point
// [left, right] half-widths) and writes p.w. scripts/street-test.mjs section 1 checks the result.
const STREET = (p) => p.kind === "major" || p.kind === "road";
const DECK = (p) => !!((p._f || 0) & (4 | 32 | 64));
const key = (q) => q[0].toFixed(2) + "," + q[1].toFixed(2);

export function fitCarriageways(paths) {
  const list = paths.filter((p) => STREET(p) && !DECK(p) && p.pts.length > 1);
  for (const p of list) if (!p.w) p.w = p.pts.flatMap(() => [p.width / 2, p.width / 2]);
  // half-widths change only at points: first find the pairs, give their pieces a point every 4 m, then fit
  const first = pass(list, false);
  for (const p of list) if (first.has(p)) densify(p, 4);
  const [n, pts] = pass(list, true);
  return [`carriageways: ${n} pairs of side-by-side streets overlapped; ${pts} edge points pulled in to the line between them`];
}

function densify(p, step) {
  const P = [], W = [];
  for (let k = 0; k < p.pts.length; k++) {
    if (k) {
      const a = p.pts[k - 1], b = p.pts[k], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step);
      for (let i = 1; i < n; i++) {
        const t = i / n;
        P.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
        W.push(p.w[k * 2 - 2] + (p.w[k * 2] - p.w[k * 2 - 2]) * t, p.w[k * 2 - 1] + (p.w[k * 2 + 1] - p.w[k * 2 - 1]) * t);
      }
    }
    P.push(p.pts[k]);
    W.push(p.w[k * 2], p.w[k * 2 + 1]);
  }
  p.pts = P;
  p.w = W;
}

/** Facing half-widths of side-by-side ribbons; apply = false only lists the paths involved. */
function pass(list, apply) {
  const id = new Map(list.map((p, i) => [p, i]));
  // segment grid
  const C = 16, grid = new Map();
  const segs = [];
  for (const p of list)
    for (let k = 1; k < p.pts.length; k++) {
      const [ax, az] = p.pts[k - 1], [bx, bz] = p.pts[k], L = Math.hypot(bx - ax, bz - az);
      if (L < 1e-3) continue;
      const s = { p, k, ax, az, bx, bz, L, tx: (bx - ax) / L, tz: (bz - az) / L };
      segs.push(s);
      const pad = p.width / 2 + 2;
      for (let a = Math.floor((Math.min(ax, bx) - pad) / C); a <= Math.floor((Math.max(ax, bx) + pad) / C); a++)
        for (let b = Math.floor((Math.min(az, bz) - pad) / C); b <= Math.floor((Math.max(az, bz) + pad) / C); b++) {
          const g = a * 8192 + b;
          (grid.get(g) || grid.set(g, []).get(g)).push(s);
        }
    }
  // end-to-end continuations (one piece of a street ending where the next begins, in line) are one carriageway
  const ends = new Map();
  for (const p of list) for (const j of [0, p.pts.length - 1]) { const k = key(p.pts[j]); (ends.get(k) || ends.set(k, []).get(k)).push([p, j]); }
  const away = (p, j) => { const a = p.pts[j], b = p.pts[j ? j - 1 : 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; };
  const cont = new Set();
  for (const e of ends.values())
    for (const [p, i] of e) for (const [q, j] of e) {
      if (p === q) continue;
      const u = away(p, i), v = away(q, j);
      if (u[0] * v[0] + u[1] * v[1] < -0.5) cont.add(id.get(p) * 65536 + id.get(q));
    }
  // facing half-widths: for each point of p, the nearest parallel ribbon on either side
  const want = new Map();
  let pairs = new Set(), pts = 0;
  for (const p of list) {
    const N = p.pts.length, w = want.set(p, p.w.slice()).get(p);
    for (let k = 0; k < N; k++) {
      const [x, z] = p.pts[k], a = p.pts[Math.max(0, k - 1)], b = p.pts[Math.min(N - 1, k + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const tx = (b[0] - a[0]) / L, tz = (b[1] - a[1]) / L;
      for (const s of grid.get(Math.floor(x / C) * 8192 + Math.floor(z / C)) || []) {
        const q = s.p;
        if (q === p || cont.has(id.get(p) * 65536 + id.get(q))) continue;
        if (Math.abs(tx * s.tx + tz * s.tz) < 0.87) continue; // a crossing street: a junction, not a neighbour
        const t = ((x - s.ax) * s.tx + (z - s.az) * s.tz) / s.L;
        if (t < 0 || t > 1) continue;
        const o = -(x - s.ax) * s.tz + (z - s.az) * s.tx; // + = p lies right of q
        const d = Math.abs(o);
        // which side of p faces q, and q's half-width facing p
        const side = -(s.ax + s.tx * t * s.L - x) * tz + (s.az + s.tz * t * s.L - z) * tx > 0 ? 1 : 0; // 1 = q on p's right
        const qi = o > 0 ? 1 : 0, qh = q.w[(s.k - 1) * 2 + qi] + (q.w[s.k * 2 + qi] - q.w[(s.k - 1) * 2 + qi]) * t;
        const ph = p.w[k * 2 + side];
        if (ph + qh <= d + 0.05) continue;
        const share = Math.max(0, d * (ph / (ph + qh)));
        if (share < w[k * 2 + side]) { w[k * 2 + side] = share; pts++; pairs.add(Math.min(id.get(p), id.get(q)) * 65536 + Math.max(id.get(p), id.get(q))); }
      }
    }
  }
  if (!apply) return new Set([...pairs].flatMap((k) => [list[Math.floor(k / 65536)], list[k % 65536]]));
  for (const [p, w] of want) p.w = w.map((v) => Math.round(v * 10) / 10);
  return [pairs.size, pts];
}

// Street grades. The ground grid is 5 m, fitted to lidar that still carries a few decimetres of noise, kerb-side banks and
// cut slopes; a road draped on it rises and dips every few metres (street-test section 10: 244 kinks of more than 10 %
// in a metre, up to a 1.5 m notch across Cedar Avenue on Cedar Hill). Real streets are graded: a smooth profile along
// the centre line and a small cross slope. smoothStreetGrades() pulls the grid nodes under and beside every street and
// drive toward that (a Gaussian along the centre line, sigma 6 m on main roads, 5 m on streets, 4 m on drives; the
// cross slope from kerb to kerb, at most 4 %), fading back to the ground 2 grid steps past the kerb. Decks, tunnels
// and covered ways keep their ground. Runs on the terrain grid before ground structures (rail beds and underpasses
// set their own heights after).
export function smoothStreetGrades(H, { cols, rows, STEP, minX, minZ, paths }) {
  const H0 = H.slice();
  const gh = (x, z) => {
    const fx = Math.min(cols - 1.001, Math.max(0, (x - minX) / STEP)), fz = Math.min(rows - 1.001, Math.max(0, (z - minZ) / STEP));
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
    return (H0[j * cols + i] * (1 - u) + H0[j * cols + i + 1] * u) * (1 - v) + (H0[(j + 1) * cols + i] * (1 - u) + H0[(j + 1) * cols + i + 1] * u) * v;
  };
  const sum = new Float64Array(H.length), wsum = new Float64Array(H.length), wmax = new Float64Array(H.length);
  const FADE = 2 * STEP, MAXD = 2;
  let nPaths = 0, moved = 0, worst = 0;
  const big = [];
  for (const p of paths) {
    if (!/^(major|road|service)$/.test(p.kind) || p.pts.length < 2) continue;
    const t = p._t || {};
    if (t.bridge || t.tunnel || t.covered === "yes" || (+t.layer || 0) !== 0 || (p._f || 0) & (4 | 32 | 64)) continue;
    nPaths++;
    // stations every metre: position, tangent, kerb half-widths
    const st = [];
    for (let k = 1; k < p.pts.length; k++) {
      const [ax, az] = p.pts[k - 1], [bx, bz] = p.pts[k], L = Math.hypot(bx - ax, bz - az);
      if (L < 1e-3) continue;
      const tx = (bx - ax) / L, tz = (bz - az) / L, n = Math.max(1, Math.round(L));
      for (let s = k === 1 ? 0 : 1; s <= n; s++) {
        const f = s / n, w = p.w || null;
        const l = w ? w[k * 2 - 2] + (w[k * 2] - w[k * 2 - 2]) * f : p.width / 2, r = w ? w[k * 2 - 1] + (w[k * 2 + 1] - w[k * 2 - 1]) * f : p.width / 2;
        st.push({ x: ax + (bx - ax) * f, z: az + (bz - az) * f, tx, tz, l, r, s: 0 });
      }
    }
    for (let k = 1; k < st.length; k++) st[k].s = st[k - 1].s + Math.hypot(st[k].x - st[k - 1].x, st[k].z - st[k - 1].z);
    // raw centre profile and cross slope (+ toward the right kerb: offset o = -dx*tz + dz*tx)
    const zc = st.map((q) => gh(q.x, q.z));
    const g = st.map((q) => {
      const zl = gh(q.x + q.tz * q.l, q.z - q.tx * q.l), zr = gh(q.x - q.tz * q.r, q.z + q.tx * q.r);
      return Math.max(-0.04, Math.min(0.04, (zr - zl) / Math.max(1, q.l + q.r)));
    });
    const sig = p.kind === "major" ? 6 : p.kind === "road" ? 5 : 4;
    const smooth = (v) => v.map((_, k) => {
      let a = 0, b = 0;
      for (let m = k; m >= 0 && st[k].s - st[m].s < 3 * sig; m--) { const w = Math.exp(-(((st[k].s - st[m].s) / sig) ** 2) / 2); a += v[m] * w; b += w; }
      for (let m = k + 1; m < st.length && st[m].s - st[k].s < 3 * sig; m++) { const w = Math.exp(-(((st[m].s - st[k].s) / sig) ** 2) / 2); a += v[m] * w; b += w; }
      return a / b;
    });
    const zs = smooth(zc), gs = smooth(g);
    // nearest station per grid node
    const best = new Map();
    st.forEach((q, k) => {
      const R = Math.max(q.l, q.r) + 1 + FADE;
      for (let j = Math.max(0, Math.floor((q.z - R - minZ) / STEP)); j <= Math.min(rows - 1, Math.ceil((q.z + R - minZ) / STEP)); j++)
        for (let i = Math.max(0, Math.floor((q.x - R - minX) / STEP)); i <= Math.min(cols - 1, Math.ceil((q.x + R - minX) / STEP)); i++) {
          const dx = minX + i * STEP - q.x, dz = minZ + j * STEP - q.z, d2 = dx * dx + dz * dz;
          if (d2 > R * R) continue;
          const id = j * cols + i, b = best.get(id);
          if (!b || d2 < b.d2) best.set(id, { d2, k, a: dx * q.tx + dz * q.tz, o: -dx * q.tz + dz * q.tx });
        }
    });
    for (const [id, b] of best) {
      const q = st[b.k];
      if (Math.abs(b.a) > 1.5) continue; // beyond an end of the street
      const e = Math.abs(b.o) - (b.o >= 0 ? q.r : q.l);
      const u = Math.min(1, Math.max(0, (e - 1) / FADE)), w = 1 - u * u * (3 - 2 * u);
      if (w <= 0) continue;
      const oc = Math.max(-q.l, Math.min(q.r, b.o)); // past the kerb the street level holds, then fades to the ground
      // under the carriageway and within a grid step of the kerb (nodes of the triangles under the lanes) the street
      // level wins up to 4 m (a bank or wall node beside the kerb tipped the lanes); farther out a step of 1.5 m or more
      // is a real one (a cut, a wall, a garage ramp) and is left as it is
      const dz = zs[b.k] + gs[b.k] * oc - H0[id], lim = e <= 0.8 * STEP ? 2 * MAXD : MAXD;
      const wd = w * Math.min(1, Math.max(0, (lim - Math.abs(dz)) / 0.5));
      if (wd <= 0) continue;
      sum[id] += (H0[id] + dz) * wd;
      wsum[id] += wd;
      wmax[id] = Math.max(wmax[id], wd);
    }
  }
  for (let id = 0; id < H.length; id++) {
    if (!wsum[id]) continue;
    const v = H0[id] + (sum[id] / wsum[id] - H0[id]) * wmax[id];
    if (Math.abs(v - H0[id]) > 0.02) moved++;
    worst = Math.max(worst, Math.abs(v - H0[id]));
    if (Math.abs(v - H0[id]) > 0.6) big.push([Math.abs(v - H0[id]), minX + (id % cols) * STEP, minZ + Math.floor(id / cols) * STEP]);
    H[id] = v;
  }
  return [`street grades: ${nPaths} streets and drives smoothed along their centre lines; ${moved} grid nodes moved over 2 cm, at most ${worst.toFixed(2)} m; ${big.length} over 0.6 m`, ...clusters(big)];
}

// the largest moves, grouped within 25 m (for the build log)
function clusters(big) {
  big.sort((a, b) => b[0] - a[0]);
  const out = [];
  for (const [d, x, z] of big) {
    const c = out.find((q) => Math.hypot(q.x - x, q.z - z) < 25);
    if (c) c.n++;
    else out.push({ d, x, z, n: 1 });
  }
  return out.slice(0, 8).map((c) => `  ${c.d.toFixed(2)} m at ${c.x.toFixed(0)},${c.z.toFixed(0)} (${c.n} nodes over 0.6 m)`);
}
