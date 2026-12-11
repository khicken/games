// Building massing from USGS 3DEP LiDAR (OH_Statewide_Phase1_1_2019, first returns minus ground) for build-campus.mjs.
//
// For every OSM footprint: the real height above its lowest grade, the roof shape (flat / gable / hip with eave and
// ridge), taller parts (towers, stage houses, penthouses, high wings: each a rectangle-ish polygon drawn from the
// ground up to its own height) and open courtyards (ground-level voids inside the footprint).
//
// The raw rasters (scripts/lidar-raster.py -> scripts/.cache/lidar-*.f32) are big and gitignored, so the result is
// committed as scripts/campus-lidar.json and reused when the rasters are absent. Heights are relative to the lowest
// LiDAR ground around the footprint, like the renderer's own `lo` (lowest terrain under the footprint vertices).
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const CACHE = join(HERE, ".cache");
const OUT = join(HERE, "campus-lidar.json");

// Built (or rebuilt) after the 2019 flight: the LiDAR shows the old site, keep the facts table / OSM height.
const POST2019 = new Set([
  "w1287485114", // Fayette House (2024)
  "w1287485113", // Noyes House (2024)
  "w1563671790", // Susi Interdisciplinary Research Building (ISEB, 2026)
  "w981083310", // 1609 Hazel Apartments
  "w1240504165", // Medley
  "w1240507982", // Aura at Innovation Square
  "r18786186", // The Artisan
  "w1364855444", // The Artisan Garage
  "w1257562391", // Construction offices
]);

/** Loads the rasters or null. */
export function loadRasters() {
  const gf = join(CACHE, "lidar-grid.json");
  if (!existsSync(gf)) return null;
  const g = JSON.parse(readFileSync(gf, "utf8"));
  const rd = (n) => {
    const b = readFileSync(join(CACHE, n));
    return new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4);
  };
  return { ...g, dsm: rd("lidar-dsm.f32"), dtm: rd("lidar-dtm.f32") };
}

export function pip(x, z, r) {
  let ins = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, zi] = r[i], [xj, zj] = r[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) ins = !ins;
  }
  return ins;
}
function ringDist(x, z, r) {
  let d = Infinity;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const ax = r[j][0], az = r[j][1], dx = r[i][0] - ax, dz = r[i][1] - az, L = dx * dx + dz * dz;
    const t = L ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L)) : 0;
    d = Math.min(d, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return d;
}
function areaOf(r) {
  let a = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1];
  return a / 2;
}
// Minimum-area oriented rectangle: { cx, cz, ux, uz (long axis), L, W }
function obb(p) {
  let best = null;
  for (let i = 0; i < p.length; i++) {
    const j = (i + 1) % p.length, dx = p[j][0] - p[i][0], dz = p[j][1] - p[i][1], l = Math.hypot(dx, dz);
    if (l < 0.5) continue;
    const ux = dx / l, uz = dz / l;
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (const [x, z] of p) {
      const a = x * ux + z * uz, b = -x * uz + z * ux;
      a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b);
    }
    const A = (a1 - a0) * (b1 - b0);
    if (!best || A < best.A - 1e-6) {
      const am = (a0 + a1) / 2, bm = (b0 + b1) / 2;
      best = { A, cx: am * ux - bm * uz, cz: am * uz + bm * ux, ux, uz, L: a1 - a0, W: b1 - b0 };
    }
  }
  if (best && best.W > best.L) best = { ...best, ux: -best.uz, uz: best.ux, L: best.W, W: best.L };
  return best;
}
// Sutherland-Hodgman: subject polygon clipped by a convex polygon (both any orientation).
function clipConvex(subject, clip) {
  const s = areaOf(clip) > 0 ? 1 : -1;
  let out = subject;
  for (let i = 0; i < clip.length && out.length; i++) {
    const a = clip[i], b = clip[(i + 1) % clip.length];
    const side = (p) => s * ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]));
    const inp = out;
    out = [];
    for (let k = 0; k < inp.length; k++) {
      const P = inp[k], Q = inp[(k + 1) % inp.length], sp = side(P), sq = side(Q);
      if (sp >= 0) out.push(P);
      if ((sp >= 0) !== (sq >= 0)) {
        const t = sp / (sp - sq);
        out.push([P[0] + (Q[0] - P[0]) * t, P[1] + (Q[1] - P[1]) * t]);
      }
    }
  }
  // drop duplicates
  const r = [];
  for (const p of out) if (!r.length || Math.hypot(p[0] - r.at(-1)[0], p[1] - r.at(-1)[1]) > 0.05) r.push(p);
  if (r.length > 2 && Math.hypot(r[0][0] - r.at(-1)[0], r[0][1] - r.at(-1)[1]) < 0.05) r.pop();
  return r;
}
const pct = (a, q) => {
  if (!a.length) return NaN;
  const s = Float64Array.from(a).sort();
  return s[Math.min(s.length - 1, Math.max(0, Math.round(q * (s.length - 1))))];
};
const r1 = (v) => Math.round(v * 10) / 10;

/** Massing of one footprint from the rasters, or null when the LiDAR does not show it. */
function analyse(R, b) {
  const { x0, z0, cell, cols, rows, dsm, dtm } = R;
  const ring = b.poly, holes = b.holes || [];
  const area = Math.abs(areaOf(ring));
  if (area < 25) return null;
  let bx0 = Infinity, bz0 = Infinity, bx1 = -Infinity, bz1 = -Infinity;
  for (const [x, z] of ring) { bx0 = Math.min(bx0, x); bz0 = Math.min(bz0, z); bx1 = Math.max(bx1, x); bz1 = Math.max(bz1, z); }
  const c0 = Math.floor((bx0 - 4 - x0) / cell), c1 = Math.ceil((bx1 + 4 - x0) / cell);
  const q0 = Math.floor((bz0 - 4 - z0) / cell), q1 = Math.ceil((bz1 + 4 - z0) / cell);
  if (c0 < 0 || q0 < 0 || c1 >= cols || q1 >= rows) return null;
  const nc = c1 - c0 + 1, nr = q1 - q0 + 1;
  const X = (i) => x0 + (c0 + i + 0.5) * cell, Z = (j) => z0 + (q0 + j + 0.5) * cell;
  // in: 0 outside, 1 inside near the edge (walls / parapets / eaves), 2 interior (>= 0.8 m from the edge)
  const inn = new Uint8Array(nc * nr);
  const ground = [];
  for (let j = 0; j < nr; j++)
    for (let i = 0; i < nc; i++) {
      const x = X(i), z = Z(j);
      if (pip(x, z, ring) && !holes.some((h) => pip(x, z, h))) {
        const d = Math.min(ringDist(x, z, ring), ...holes.map((h) => ringDist(x, z, h)));
        inn[j * nc + i] = d >= 0.8 ? 2 : 1;
      } else {
        const d = ringDist(x, z, ring);
        if (d > 1.2 && d < 4) {
          const g = dtm[(q0 + j) * cols + c0 + i];
          if (g === g) ground.push(g);
        }
      }
    }
  if (ground.length < 8) return null;
  const g0 = pct(ground, 0.05); // lowest real grade around the footprint (the renderer's `lo`)
  const H = new Float32Array(nc * nr).fill(NaN);
  let nIn = 0, nHigh = 0;
  for (let j = 0; j < nr; j++)
    for (let i = 0; i < nc; i++) {
      const k = j * nc + i;
      if (!inn[k]) continue;
      const v = dsm[(q0 + j) * cols + c0 + i];
      if (v === v) H[k] = v - g0;
      if (inn[k] === 2) { nIn++; if (H[k] > 2.5) nHigh++; }
    }
  if (nIn < 40 || nHigh / nIn < 0.55) return { missing: true, cover: r1(nHigh / Math.max(1, nIn)) };

  // planar cells (flat or sloped surfaces; tree crowns and clutter are rough)
  const planar = new Uint8Array(nc * nr);
  for (let j = 1; j < nr - 1; j++)
    for (let i = 1; i < nc - 1; i++) {
      const k = j * nc + i, h = H[k];
      if (inn[k] !== 2 || h !== h) continue;
      const cx = H[k - 1] + H[k + 1] - 2 * h, cz = H[k - nc] + H[k + nc] - 2 * h;
      if (Math.abs(cx) < 0.6 && Math.abs(cz) < 0.6) planar[k] = 1;
    }
  // regions: 4-connected planar interior cells whose neighbours differ by < 0.9 m
  const reg = new Int32Array(nc * nr).fill(-1);
  const regs = [];
  const stack = [];
  for (let k0 = 0; k0 < nc * nr; k0++) {
    if (!planar[k0] || reg[k0] >= 0) continue;
    const id = regs.length, cells = [];
    reg[k0] = id;
    stack.push(k0);
    while (stack.length) {
      const k = stack.pop();
      cells.push(k);
      const i = k % nc;
      for (const n of [i > 0 ? k - 1 : -1, i < nc - 1 ? k + 1 : -1, k - nc, k + nc]) {
        if (n < 0 || n >= nc * nr || !planar[n] || reg[n] >= 0) continue;
        if (Math.abs(H[n] - H[k]) < 0.9) { reg[n] = id; stack.push(n); }
      }
    }
    regs.push({ id, cells });
  }
  const minA = Math.max(14, area * 0.025) / (cell * cell);
  const sig = regs.filter((r) => r.cells.length >= minA);
  if (!sig.length) return null;
  for (const r of sig) {
    const hs = r.cells.map((k) => H[k]);
    r.med = pct(hs, 0.5);
    r.lo = pct(hs, 0.05);
    r.hi = pct(hs, 0.97);
  }
  // levels: regions clustered by median height (gap >= 1.8 m starts a new level); ground-level regions are voids
  sig.sort((a, b) => a.med - b.med);
  const levels = [];
  for (const r of sig) {
    const L = levels.at(-1);
    if (L && r.med - L.top < 1.8) { L.regs.push(r); L.top = r.med; }
    else levels.push({ regs: [r], top: r.med });
  }
  for (const L of levels) {
    L.n = L.regs.reduce((s, r) => s + r.cells.length, 0);
    L.h = pct(L.regs.flatMap((r) => r.cells.map((k) => H[k])), 0.5);
  }
  const voids = levels.filter((L) => L.h < 1.6);
  const solid = levels.filter((L) => L.h >= 1.6);
  if (!solid.length) return null;
  // the rest of the interior (rooftop plant, skylights, clutter, small roofs): the level at or just below its local
  // median height (clutter stands on a roof). It counts toward level areas and part masks, not level heights.
  const extra = solid.map(() => []);
  for (let j = 1; j < nr - 1; j++)
    for (let i = 1; i < nc - 1; i++) {
      const k = j * nc + i;
      if (inn[k] !== 2 || planar[k] && reg[k] >= 0 && regs[reg[k]].cells.length >= minA) continue;
      const w = [];
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const v = H[k + dj * nc + di]; if (v === v) w.push(v); }
      if (w.length < 5) continue;
      const m = pct(w, 0.5);
      if (m < 1.6) continue;
      let li = -1;
      for (let l = 0; l < solid.length; l++) if (solid[l].h <= m + 1.0) li = l;
      if (li >= 0) extra[li].push(k);
    }
  solid.forEach((L, l) => { L.extra = extra[l]; L.n += extra[l].length; });
  const solidN = solid.reduce((s, L) => s + L.n, 0);
  // the main body: the level that leaves the least error. Lower levels fold into it (drawn too tall); higher ones
  // become parts, which cover them only roughly (counted at 30 %).
  let bi = 0, bestCost = Infinity;
  solid.forEach((C, c) => {
    let cost = 0;
    for (const L of solid) cost += L.n * (L.h < C.h ? C.h - L.h : (L.h - C.h) * 0.3);
    if (cost < bestCost) (bestCost = cost), (bi = c);
  });
  // A pitched-roof building (most of its planar roof slopes): facets, dormers and cross gables split into regions
  // and levels by height, but they are one roof. Everything up to the ridge is the main body; only what stands
  // clearly above the ridge (a tower, a belfry) becomes a part.
  const allCells = solid.flatMap((L) => L.regs.flatMap((r) => r.cells));
  let sl = 0;
  for (const k of allCells) {
    const g = Math.hypot((H[k + 1] - H[k - 1]) / (2 * cell), (H[k + nc] - H[k - nc]) / (2 * cell));
    if (g > 0.3 && g < 3) sl++;
  }
  const pitchedBldg = sl > allCells.length * 0.5;
  if (pitchedBldg) {
    const ridge = pct(allCells.map((k) => H[k]), 0.9) + 0.5;
    bi = 0;
    solid.forEach((L, l) => { if (L.h <= ridge) bi = l; });
  }
  const base = solid[bi];
  if (process.env.LIDAR_ID === b.id) console.log("levels", b.id, area.toFixed(0), "base", bi, solid.map((L) => [r1(L.h), r1(L.n * cell * cell), L.regs.length]), "voids", voids.map((L) => [r1(L.h), r1(L.n * cell * cell)]));
  const lvOf = new Int16Array(nc * nr).fill(-1);
  solid.forEach((L, li) => { for (const r of L.regs) for (const k of r.cells) lvOf[k] = Math.max(li, bi); for (const k of L.extra) lvOf[k] = Math.max(li, bi); });

  const roofOf = (cells) => roofShape(H, cells, nc, X, Z, cell);
  let main = roofOf(base.regs.flatMap((r) => r.cells));
  if (pitchedBldg) {
    // eave: the roof edge along the wall line (the edge band, minus porches and low wings); ridge: the top of the roof
    const band = [];
    for (let k = 0; k < nc * nr; k++) if (inn[k] === 1 && H[k] > 2.5) band.push(H[k]);
    const cells = solid.slice(0, bi + 1).flatMap((L) => L.regs.flatMap((r) => r.cells)).map((k) => H[k]);
    const ridge = pct(cells, 0.95);
    const eave = Math.min(ridge - 1.2, Math.max(pct(cells, 0.1) - 1, band.length > 10 ? pct(band, 0.6) : pct(cells, 0.04) - 0.5));
    main = { h: r1(Math.max(2.5, eave)), roof: "pitched", rh: r1(Math.max(1.2, ridge - Math.max(2.5, eave))) };
  }
  const res = { h: main.h, roof: main.roof, rh: main.rh };

  // taller parts: everything at or above each higher level, as rectangles in the footprint's own frame
  const ob = obb(ring);
  const parts = [];
  const maxParts = Math.round(Math.min(60, Math.max(16, area / 600)));
  for (let li = bi + 1; li < solid.length && parts.length < maxParts; li++) {
    const L = solid[li];
    if (L.h - base.h < 2.2) continue;
    const pr = roofOf(L.regs.flatMap((r) => r.cells));
    for (const poly of rectParts(ring, ob, lvOf, li, nc, nr, X, Z, x0 + c0 * cell, z0 + q0 * cell, cell, area)) {
      parts.push({ p: poly, h: pr.h, roof: pr.roof, rh: pr.rh });
      if (parts.length >= maxParts) break;
    }
  }
  if (parts.length) res.parts = parts;
  // open courtyards: ground-level voids not touching the footprint edge
  const yards = [];
  for (const L of voids)
    for (const r of L.regs) {
      if (r.cells.length * cell * cell < 60) continue;
      let edge = false;
      for (const k of r.cells) {
        for (const n of [k - 1, k + 1, k - nc, k + nc]) if (n < 0 || n >= nc * nr || inn[n] !== 2) edge = true;
        if (edge) break;
      }
      if (edge) continue;
      const y = rectParts(ring, ob, null, r, nc, nr, X, Z, x0 + c0 * cell, z0 + q0 * cell, cell, area, true);
      for (const p of y) if (Math.abs(areaOf(p)) >= 40) yards.push(p);
    }
  if (yards.length && !holes.length) res.yards = yards;
  return res;
}

// Roof of a set of cells: flat (height = median deck) or pitched (eave + ridge), gable vs hip from the slope pattern.
function roofShape(H, cells, nc, X, Z, cell) {
  const hs = cells.map((k) => H[k]);
  const med = pct(hs, 0.5), lo = pct(hs, 0.04), hi = pct(hs, 0.97);
  // slope per cell (central differences)
  let sloped = 0;
  for (const k of cells) {
    const gx = (H[k + 1] - H[k - 1]) / (2 * cell), gz = (H[k + nc] - H[k - nc]) / (2 * cell);
    const s = Math.hypot(gx, gz);
    if (s === s && s > 0.3 && s < 3) sloped++;
  }
  const fs = sloped / cells.length;
  if (fs > 0.55 && hi - lo > 1.6) {
    // pitched. The eave is a little below the lowest interior cell (cells start 0.8 m in from the wall line).
    const eave = Math.max(2.5, lo - 0.5);
    return { h: r1(eave), roof: "pitched", rh: r1(Math.max(1.2, hi - eave)) };
  }
  return { h: r1(med), roof: "flat", rh: 0 };
}

// Greedy rectangle cover (in the footprint's OBB frame, 1 m grid) of the cells at or above level li (or of one region's
// cells when `region` is given), each rectangle grown to the footprint edge where it reaches it, then clipped to the
// footprint. Returns world polygons.
function rectParts(ring, ob, lvOf, li, nc, nr, X, Z, gx0, gz0, cell, area, isRegion = false) {
  const S = 1.0;
  const nu = Math.ceil(ob.L / S) + 2, nv = Math.ceil(ob.W / S) + 2;
  const u0 = -ob.L / 2 - S, v0 = -ob.W / 2 - S;
  const W = (u, v) => [ob.cx + u * ob.ux - v * ob.uz, ob.cz + u * ob.uz + v * ob.ux];
  const set = isRegion ? new Set(li.cells) : null;
  const M = new Uint8Array(nu * nv); // 1 = in the mask, 2 = unknown (edge / clutter inside the footprint), 0 = no
  let n1 = 0;
  for (let b = 0; b < nv; b++)
    for (let a = 0; a < nu; a++) {
      const [x, z] = W(u0 + (a + 0.5) * S, v0 + (b + 0.5) * S);
      const i = Math.floor((x - gx0) / cell), j = Math.floor((z - gz0) / cell);
      if (i < 0 || j < 0 || i >= nc || j >= nr) continue;
      const k = j * nc + i;
      if (isRegion) M[b * nu + a] = set.has(k) ? 1 : 0;
      else {
        if (lvOf[k] >= li) M[b * nu + a] = 1;
        else if (lvOf[k] < 0 && pip(x, z, ring)) M[b * nu + a] = 2;
      }
      if (M[b * nu + a] === 1) n1++;
    }
  // close pinholes: a cell surrounded by >= 3 mask neighbours joins the mask
  for (let b = 1; b < nv - 1; b++)
    for (let a = 1; a < nu - 1; a++) {
      const k = b * nu + a;
      if (M[k] === 1) continue;
      const n = (M[k - 1] === 1) + (M[k + 1] === 1) + (M[k - nu] === 1) + (M[k + nu] === 1);
      if (n >= 3) { M[k] = 1; n1++; }
    }
  const minCells = Math.max(isRegion ? 40 : 16, Math.min(60, area * 0.02)) / (S * S);
  const out = [];
  const used = new Uint8Array(nu * nv);
  let covered = 0;
  const hgt = new Int32Array(nu);
  const maxRects = Math.round(Math.min(14, Math.max(5, area / 1200)));
  for (let it = 0, tries = 0; it < maxRects && tries < 40 && covered < n1 * 0.92; tries++) {
    // largest rectangle of unused mask-or-unknown cells (histogram method); it must be mostly mask
    hgt.fill(0);
    let best = null;
    for (let b = 0; b < nv; b++) {
      for (let a = 0; a < nu; a++) hgt[a] = M[b * nu + a] !== 0 && !used[b * nu + a] ? hgt[a] + 1 : 0;
      const st = [];
      for (let a = 0; a <= nu; a++) {
        const h = a < nu ? hgt[a] : 0;
        let start = a;
        while (st.length && st.at(-1)[1] >= h) {
          const [s, hh] = st.pop();
          const ar = hh * (a - s);
          if (hh >= 3 && a - s >= 3 && (!best || ar > best.ar)) best = { ar, a0: s, a1: a, b0: b - hh + 1, b1: b + 1 };
          start = s;
        }
        st.push([start, h]);
      }
    }
    if (!best || best.ar < minCells) break;
    let ones = 0;
    for (let b = best.b0; b < best.b1; b++) for (let a = best.a0; a < best.a1; a++) ones += M[b * nu + a] === 1;
    if (ones < best.ar * 0.65) {
      // mostly clutter: rule its unknown cells out and look again
      for (let b = best.b0; b < best.b1; b++) for (let a = best.a0; a < best.a1; a++) if (M[b * nu + a] === 2) M[b * nu + a] = 0;
      continue;
    }
    if (ones < minCells) break;
    it++;
    for (let b = best.b0; b < best.b1; b++) for (let a = best.a0; a < best.a1; a++) { used[b * nu + a] = 1; covered += M[b * nu + a] === 1; }
    // grow each side over unknown / outside cells (up to 2 m) so the part reaches the real wall line
    let { a0, a1, b0, b1 } = best;
    const ok = (a, b) => a < 0 || b < 0 || a >= nu || b >= nv || M[b * nu + a] !== 0 || !pip(...W(u0 + (a + 0.5) * S, v0 + (b + 0.5) * S), ring);
    const okA = (a) => { for (let b = b0; b < b1; b++) if (!ok(a, b)) return false; return true; };
    const okB = (b) => { for (let a = a0; a < a1; a++) if (!ok(a, b)) return false; return true; };
    for (let s = 0; s < 2 && okA(a0 - 1); s++) a0--;
    for (let s = 0; s < 2 && okA(a1); s++) a1++;
    for (let s = 0; s < 2 && okB(b0 - 1); s++) b0--;
    for (let s = 0; s < 2 && okB(b1); s++) b1++;
    const ua = u0 + a0 * S, ub = u0 + a1 * S, va = v0 + b0 * S, vb = v0 + b1 * S;
    const rect = [W(ua, va), W(ub, va), W(ub, vb), W(ua, vb)];
    const poly = isRegion ? rect : clipConvex(ring, rect);
    if (poly.length >= 3 && Math.abs(areaOf(poly)) >= minCells * S * S * 0.6) out.push(poly.map(([x, z]) => [r1(x), r1(z)]));
  }
  return out;
}

/**
 * Applies LiDAR massing to the building records (mutates): height (walls / flat deck), roof + roofHeight, parts and
 * courtyard holes. Skips landmarks drawn by hand, bridges and post-2019 buildings. Returns a log.
 */
// Hand corrections after the survey. The eave measurement reads the 60th percentile along the wall line, which is too
// high where gable walls and wall dormers stand up from the eave: the Village houses' LiDAR profiles show 45 degree
// roofs with the ridge 19-21 m up, so the eave is about 12.5 m (four storeys of brick, the fifth in the roof).
const VILLAGE = { w108283677: 7.4, w108283676: 6.6, w108283702: 7.2, w108283703: 7.2, w108286405: 6.6, w108286404: 7, w108291898: 7.2, w108291899: 7.6 };
// Noyes (built 2024, after the survey): its south-west end is a two-storey glass commons, not the five-storey bar
const NOYES = "w1287485113", NOYES_COMMONS = [[464.3, 260.5], [454.4, 256.1], [444.2, 276.9], [464.4, 280.6]];
function roofFixes(buildings, orient, log) {
  for (const b of [...buildings]) {
    const rh = VILLAGE[b.id];
    if (rh) {
      b.height = 12.5;
      b.roof = "gable";
      b.roofHeight = rh;
      b.levels = 4;
    }
    if (b.id === NOYES) {
      const has = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.6;
      const n = b.poly.length;
      b.poly = b.poly.filter((p) => !has(p, NOYES_COMMONS[1]) && !has(p, NOYES_COMMONS[2]));
      if (n - b.poly.length === 2)
        buildings.push({ ...b, id: NOYES + "c", name: undefined, poly: orient(NOYES_COMMONS, true), height: 8.5, levels: 2, roof: "flat", style: "glass", tint: "#ffffff", trim: "#33383d", feat: ["glasspav"], holes: undefined, parts: undefined });
      else b.poly.length === n || log.push("Noyes: commons corners not found");
    }
  }
}

export function lidarMassing(buildings, { orient }) {
  const R = loadRasters();
  let data;
  if (R) {
    data = {};
    for (const b of buildings) {
      if (b.minHeight || POST2019.has(b.id)) continue;
      const m = analyse(R, b);
      if (m) data[b.id] = m;
    }
    writeFileSync(OUT, JSON.stringify({ source: "USGS 3DEP LiDAR OH_Statewide_Phase1_1_2019 (EPT, s3://usgs-lidar-public), first returns minus ground; scripts/campus-lidar.mjs", buildings: data }) + "\n");
  } else if (existsSync(OUT)) data = JSON.parse(readFileSync(OUT, "utf8")).buildings;
  else return ["no LiDAR rasters or campus-lidar.json: OSM / facts heights kept"];
  const log = [];
  let n = 0, np = 0, ny = 0, nr = 0, miss = 0;
  for (const b of buildings) {
    const m = data[b.id];
    if (!m) continue;
    if (m.missing) { miss++; continue; }
    n++;
    const was = `${b.height.toFixed(1)}${b.roof === "flat" ? "" : " " + b.roof}`;
    b.lidar = true;
    if (m.roof === "pitched") {
      // gable vs hip: keep the table / OSM choice when it already says pitched, else hip on complex footprints
      const roof = b.roof === "gable" || b.roof === "hip" ? b.roof : b.poly.length <= 6 ? "gable" : "hip";
      if (roof !== b.roof) nr++;
      b.roof = roof;
      b.height = Math.max(3, m.h);
      b.roofHeight = Math.max(1.2, m.rh);
    } else {
      if (b.roof === "gable" || b.roof === "hip") nr++;
      if (b.roof !== "dome" && b.roof !== "spire") { b.roof = "flat"; b.roofHeight = undefined; }
      b.height = Math.max(3, m.h);
    }
    if (m.parts) {
      b.parts = m.parts.map((p) => ({ poly: orient(p.p, true), height: Math.max(3, p.h), roof: p.roof === "pitched" ? "hip" : "flat", roofHeight: p.roof === "pitched" ? p.rh : undefined }));
      np += b.parts.length;
    }
    if (m.yards && !b.holes) { b.holes = m.yards.map((y) => orient(y, false)); ny += m.yards.length; }
    if (b.name && (Math.abs(parseFloat(was) - b.height) > 3 || m.parts)) log.push(`${b.name}: ${was} -> ${b.height.toFixed(1)}${b.roof === "flat" ? "" : ` ${b.roof} +${b.roofHeight.toFixed(1)}`}${m.parts ? `, ${m.parts.length} parts up to ${Math.max(...m.parts.map((p) => p.h)).toFixed(1)}` : ""}${m.yards ? `, ${m.yards.length} courtyard` : ""}`);
  }
  roofFixes(buildings, orient, log);
  if (process.env.LIDAR_DEBUG) writeFileSync(process.env.LIDAR_DEBUG, JSON.stringify(buildings.map((b) => ({ id: b.id, n: b.name, p: b.poly, o: b.holes, h: b.height, r: b.roof, rh: b.roofHeight, pt: b.parts, l: b.levels, lm: b.landmark }))));
  log.unshift(`LiDAR massing (${R ? "rasters" : "campus-lidar.json"}): ${n} buildings measured, ${np} taller parts, ${ny} courtyards, ${nr} roof shapes changed, ${miss} not in the 2019 survey`);
  return log;
}
