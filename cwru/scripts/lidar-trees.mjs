// Step 1 of 2 of the tree map: individual crowns from LiDAR + aerials -> scripts/trees-lidar.json (committed).
// Step 2 is build-trees.mjs, which reads that file and the footprints / paths in campus.ts and writes data/trees.ts;
// rerun only step 2 when the map changes.
//
// Inputs (scripts/.cache, gitignored): trees-*.f32/u8 (lidar-trees.py: USGS 3DEP, flown Nov 2019, leaves mostly off),
// ortho-*.png (tree-imagery.mjs: county orthophotos), the OSM Overpass reply.
//
// How: canopy height = highest return - ground. A cell is crown if it is > 2 m up and a good share of its pulses split
// into several returns (a crown lets light through, a roof or a wall does not), outside building footprints. The
// smoothed canopy is flooded from the top down: every peak that stands out enough from its neighbours is one tree and
// owns the cells that drain to it. OSM tree nodes that fall in a crown give it a trunk position (and split crowns that
// hold several mapped trees). Each tree is then looked at in four orthophotos (Oct 2023 .. Oct 2026): what colour it
// turned, whether it was green in April, and whether it is still there.
//
// Run: node scripts/lidar-trees.mjs
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { metersPerDeg } from "./campus-geo.mjs";
import { IMG } from "./tree-imagery-grid.mjs";

const HERE = dirname(fileURLToPath(import.meta.url)), CACHE = join(HERE, ".cache");
const G = JSON.parse(readFileSync(join(CACHE, "lidar-grid-trees.json"), "utf8"));
const { x0: X0, z0: Z0, cols: W, rows: H } = G, C = 0.5, N = W * H;
const f32 = (n) => { const b = readFileSync(join(CACHE, n)); return new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4); };
const u8 = (n) => new Uint8Array(readFileSync(join(CACHE, n)));
const top = f32("trees-top.f32"), gnd = f32("trees-gnd.f32"), n1 = u8("trees-n.u8"), multi = u8("trees-multi.u8"), ng = u8("trees-ng.u8"), all = u8("trees-all.u8");

// ---- ground everywhere: nearest known cell, two sweeps
{
  for (let r = 0; r < H; r++) { let v = NaN; for (let c = 0, i = r * W; c < W; c++, i++) { if (gnd[i] === gnd[i]) v = gnd[i]; else if (v === v) gnd[i] = v; } v = NaN; for (let c = W - 1, i = r * W + c; c >= 0; c--, i--) { if (gnd[i] === gnd[i]) v = gnd[i]; else gnd[i] = v; } }
  // box blur (2.5 m) so one low or high return does not move a tree top
  const t = new Float32Array(N);
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) { let s = 0, k = 0; for (let d = -2; d <= 2; d++) { const q = Math.min(W - 1, Math.max(0, c + d)); s += gnd[r * W + q]; k++; } t[r * W + c] = s / k; }
  for (let c = 0; c < W; c++) for (let r = 0; r < H; r++) { let s = 0, k = 0; for (let d = -2; d <= 2; d++) { const q = Math.min(H - 1, Math.max(0, r + d)); s += t[q * W + c]; k++; } gnd[r * W + c] = s / k; }
}
// ---- buildings (2023 county footprints + the game's), grown by one cell
const M = metersPerDeg(41.50402);
const toXZ = (lat, lon) => [(lon + 81.60813) * M.lon, -(lat - 41.50402) * M.lat];
const bld = new Uint8Array(N);
function fill(mask, rings, v) {
  let z0 = Infinity, z1 = -Infinity;
  for (const r of rings) for (const [, z] of r) { z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  for (let j = Math.max(0, Math.floor((z0 - Z0) / C)); j <= Math.min(H - 1, Math.ceil((z1 - Z0) / C)); j++) {
    const z = Z0 + (j + 0.5) * C, xs = [];
    for (const r of rings) for (let i = 0, k = r.length - 1; i < r.length; k = i++) { const [ax, az] = r[k], [bx, bz] = r[i]; if (az > z !== bz > z) xs.push(ax + ((bx - ax) * (z - az)) / (bz - az)); }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) for (let c = Math.max(0, Math.ceil((xs[k] - X0) / C - 0.5)); c <= Math.min(W - 1, Math.floor((xs[k + 1] - X0) / C - 0.5)); c++) mask[j * W + c] = v;
  }
}
const { CAMPUS } = await import("../src/game/data/campus.ts");
for (const b of CAMPUS.buildings) fill(bld, [b.poly], 1);
const FP = join(CACHE, "cuyahoga-2023-footprints.geojson");
if (existsSync(FP)) for (const f of JSON.parse(readFileSync(FP, "utf8")).features) {
  const g = f.geometry; if (!g) continue;
  for (const poly of g.type === "MultiPolygon" ? g.coordinates : [g.coordinates]) fill(bld, poly.map((r) => r.map(([lo, la]) => toXZ(la, lo))), 1);
}
{ const t = bld.slice(); for (let i = W + 1; i < N - W - 1; i++) if (!t[i] && (t[i - 1] || t[i + 1] || t[i - W] || t[i + W])) bld[i] = 2; }

// ---- crown cells
const chm = new Float32Array(N);
for (let i = 0; i < N; i++) { const h = top[i] - gnd[i]; chm[i] = h > 2 && h < 45 ? h : 0; }
// fill single-cell holes
{ const t = chm.slice(); for (let i = W + 1; i < N - W - 1; i++) if (!(top[i] === top[i])) { let s = 0, k = 0; for (const d of [-1, 1, -W, W, -W - 1, -W + 1, W - 1, W + 1]) if (t[i + d] > 0) { s += t[i + d]; k++; } if (k >= 4) chm[i] = s / k; } }
const isum = (a) => { const S = new Float64Array((W + 1) * (H + 1)); for (let r = 0; r < H; r++) { let s = 0; for (let c = 0; c < W; c++) { s += a[r * W + c]; S[(r + 1) * (W + 1) + c + 1] = S[r * (W + 1) + c + 1] + s; } } return (r, c, k) => { const r0 = Math.max(0, r - k), r1 = Math.min(H, r + k + 1), c0 = Math.max(0, c - k), c1 = Math.min(W, c + k + 1); return S[r1 * (W + 1) + c1] - S[r0 * (W + 1) + c1] - S[r1 * (W + 1) + c0] + S[r0 * (W + 1) + c0]; }; };
const Sn = isum(n1), Sm = isum(multi);
const veg = new Uint8Array(N);
for (let r = 0, i = 0; r < H; r++) for (let c = 0; c < W; c++, i++) if (chm[i] > 2 && !bld[i]) { const a = Sn(r, c, 2); if (a > 0 && Sm(r, c, 2) / a > 0.28) veg[i] = 1; }
const sm = new Float32Array(N);
{
  const K = [0.06, 0.24, 0.4, 0.24, 0.06], a = new Float32Array(N), b = new Float32Array(N);
  for (let r = 0; r < H; r++) for (let c = 2; c < W - 2; c++) { const i = r * W + c; let s = 0, w = 0; for (let d = -2; d <= 2; d++) if (veg[i + d]) { s += K[d + 2] * chm[i + d]; w += K[d + 2]; } a[i] = s; b[i] = w; }
  for (let r = 2; r < H - 2; r++) for (let c = 0; c < W; c++) { const i = r * W + c; if (!veg[i]) continue; let s = 0, w = 0; for (let d = -2; d <= 2; d++) { s += K[d + 2] * a[i + d * W]; w += K[d + 2] * b[i + d * W]; } sm[i] = w > 0 ? s / w : 0; }
}
// ---- flood from the top: one label per standing-out peak
const order = [];
for (let i = 0; i < N; i++) if (veg[i] && sm[i] > 2) order.push(i);
const idx = Int32Array.from(order).sort((a, b) => sm[b] - sm[a]);
const lab = new Int32Array(N);
const peak = [0], par = [0]; // peak cell per label, union-find parent
const find = (a) => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; };
const NB = [-1, 1, -W, W, -W - 1, -W + 1, W - 1, W + 1];
for (const i of idx) {
  const h = sm[i], around = [];
  for (const d of NB) { const l = lab[i + d]; if (l) { const f = find(l); if (!around.includes(f)) around.push(f); } }
  if (!around.length) { peak.push(i); par.push(par.length); lab[i] = par.length - 1; continue; }
  around.sort((a, b) => sm[peak[b]] - sm[peak[a]]);
  const A = around[0];
  // a peak that barely rises above the saddle, or sits close to a taller one, is a lobe of the same crown
  for (const B of around.slice(1)) {
    const hb = sm[peak[B]], pers = hb - h, pa = peak[A], pb = peak[B];
    const d = Math.hypot((pa % W) - (pb % W), Math.floor(pa / W) - Math.floor(pb / W)) * C;
    if ((pers < Math.max(0.7, 0.075 * hb) && d < 2.5 + 0.35 * hb) || (d < 1.2 + 0.11 * hb && pers < 0.22 * hb)) par[B] = A;
  }
  // the cell joins the closest of the crowns it touches
  let best = A, bd = Infinity;
  for (const B of around) { const f = find(B), p = peak[f]; const d = Math.hypot((p % W) - (i % W), Math.floor(p / W) - Math.floor(i / W)); if (d < bd) { bd = d; best = f; } }
  lab[i] = best;
}
// ---- crowns
const segs = new Map();
for (const i of idx) { const f = find(lab[i]); lab[i] = f; let s = segs.get(f); if (!s) segs.set(f, (s = { cells: [] })); s.cells.push(i); }
console.log(`${idx.length} crown cells, ${segs.size} peaks`);
// slivers: a piece too small for its height belongs to the crown it touches most
for (const [f, s] of [...segs].sort((a, b) => a[1].cells.length - b[1].cells.length)) {
  const h = sm[peak[f]];
  if (s.cells.length * C * C > Math.PI * (0.07 * h + 0.8) ** 2) continue;
  const border = new Map();
  for (const i of s.cells) for (const d of NB) { const l = lab[i + d]; if (l && l !== f) border.set(l, (border.get(l) ?? 0) + 1); }
  let b = 0, bn = 0;
  for (const [l, n] of border) if (n > bn) { bn = n; b = l; }
  if (!b || bn < 4) continue;
  for (const i of s.cells) { lab[i] = b; segs.get(b).cells.push(i); }
  segs.delete(f);
}
console.log(segs.size + " crowns after joining slivers");

// ---- OSM tree nodes -> crown they stand in
const nodes = [];
for (const f of readdirSync(CACHE).filter((f) => /^op-.*\.json$/.test(f))) {
  const j = JSON.parse(readFileSync(join(CACHE, f), "utf8"));
  for (const e of j.elements) if (e.tags?.natural === "tree" && !nodes.some((n) => n.id === e.id)) { const [x, z] = toXZ(e.lat, e.lon); nodes.push({ id: e.id, x, z, tags: e.tags }); }
}
const cellAt = (x, z) => { const c = Math.floor((x - X0) / C), r = Math.floor((z - Z0) / C); return c < 3 || r < 3 || c >= W - 3 || r >= H - 3 ? -1 : r * W + c; };
const owner = new Map(); // seg -> nodes
const loose = [];
for (const n of nodes) {
  const i = cellAt(n.x, n.z);
  if (i < 0) continue;
  let best = 0, bd = 3.01;
  for (let dz = -6; dz <= 6; dz++) for (let dx = -6; dx <= 6; dx++) { const l = lab[i + dz * W + dx], d = Math.hypot(dx, dz) * C; if (l && d < bd) { bd = d; best = l; } }
  if (best) (owner.get(best) ?? owner.set(best, []).get(best)).push(n);
  else loose.push(n);
}
// a crown piece with no trunk of its own right beside a mapped trunk is that tree's other half
{
  let merged = 0;
  const pk = (f) => { const p = peak[f]; return [X0 + ((p % W) + 0.5) * C, Z0 + (Math.floor(p / W) + 0.5) * C]; };
  const at = [...owner].flatMap(([f, ns]) => ns.map((n) => ({ f, n })));
  for (const [f, s] of segs) {
    if (owner.has(f)) continue;
    const [x, z] = pk(f), h = sm[peak[f]];
    let b = null, bd = Math.max(2.2, 0.28 * h);
    for (const o of at) { const d = Math.hypot(o.n.x - x, o.n.z - z); if (d < bd && sm[peak[o.f]] > h * 0.7) { bd = d; b = o; } }
    if (!b) continue;
    // only if the two really touch
    if (!s.cells.some((i) => NB.some((d) => lab[i + d] === b.f))) continue;
    for (const i of s.cells) { lab[i] = b.f; segs.get(b.f).cells.push(i); }
    segs.delete(f); merged++;
  }
  console.log(merged + " crown pieces joined to a mapped trunk");
}
const trees = [];
const measure = (cells) => {
  let sx = 0, sz = 0, sw = 0, mh = 0, pk = 0, gr = 0, al = 0, mu = 0, fr = 0;
  const hs = [];
  for (const i of cells) { const w = sm[i]; sx += ((i % W) + 0.5) * w; sz += (Math.floor(i / W) + 0.5) * w; sw += w; if (w > mh) { mh = w; pk = i; } hs.push(chm[i]); gr += ng[i]; al += all[i]; mu += multi[i]; fr += n1[i]; }
  hs.sort((a, b) => a - b);
  return { x: X0 + (sx / sw) * C, z: Z0 + (sz / sw) * C, px: X0 + ((pk % W) + 0.5) * C, pz: Z0 + (Math.floor(pk / W) + 0.5) * C, h: hs[Math.floor(hs.length * 0.98)], area: cells.length * C * C, through: gr / Math.max(1, al), multi: mu / Math.max(1, fr), cone: hs.reduce((a, b) => a + b, 0) / hs.length / hs[Math.floor(hs.length * 0.98)] };
};
for (const [f, s] of segs) {
  const own = owner.get(f);
  if (own && own.length > 1) {
    const part = own.map(() => []);
    for (const i of s.cells) { const x = X0 + ((i % W) + 0.5) * C, z = Z0 + (Math.floor(i / W) + 0.5) * C; let b = 0, bd = Infinity; own.forEach((n, k) => { const d = (n.x - x) ** 2 + (n.z - z) ** 2; if (d < bd) { bd = d; b = k; } }); part[b].push(i); }
    own.forEach((n, k) => { if (part[k].length < 6) loose.push(n); else { const m = measure(part[k]); trees.push({ ...m, x: n.x, z: n.z, src: 1, tags: n.tags }); } });
  } else {
    const m = measure(s.cells);
    if (m.area < 4 || m.h < 2.6) { if (own) loose.push(own[0]); continue; }
    if (own) trees.push({ ...m, x: own[0].x, z: own[0].z, src: 1, tags: own[0].tags });
    else trees.push({ ...m, x: (m.x + m.px) / 2, z: (m.z + m.pz) / 2, src: 0 });
  }
}
for (const n of loose) trees.push({ x: n.x, z: n.z, h: 0, area: 0, through: 1, multi: 0, src: 2, tags: n.tags });

// ---- what the aerials show in each crown
const LAYERS = ["2026_Fall_Aerial", "2025_Fall_Aerial", "2023FallAerial", "2026_Spring_Aerial", "2025SpringAerial"];
const imgs = [];
for (const n of LAYERS) imgs.push((await sharp(join(CACHE, `ortho-${n}.png`)).raw().toBuffer({ resolveWithObject: true })).data);
for (const t of trees) {
  const R = Math.max(1, Math.sqrt(t.area / Math.PI) * 0.75);
  t.img = imgs.map((d) => {
    let a = 0, b = 0, c = 0, k = 0, ll = 0, l1 = 0, gray = 0;
    for (let z = t.z - R; z <= t.z + R; z += 0.5) for (let x = t.x - R; x <= t.x + R; x += 0.5) {
      if ((x - t.x) ** 2 + (z - t.z) ** 2 > R * R) continue;
      const px = Math.round((x - IMG.minX) / IMG.px), py = Math.round((z - IMG.minZ) / IMG.px);
      if (px < 0 || py < 0 || px >= IMG.w || py >= IMG.h) continue;
      const o = (py * IMG.w + px) * 3, L = (d[o] + d[o + 1] + d[o + 2]) / 3;
      a += d[o]; b += d[o + 1]; c += d[o + 2]; k++; l1 += L; ll += L * L;
      const mx = Math.max(d[o], d[o + 1], d[o + 2]), mn = Math.min(d[o], d[o + 1], d[o + 2]);
      if (L > 105 && mx - mn < 0.14 * mx) gray++;
    }
    return k ? [a / k, b / k, c / k, Math.sqrt(Math.max(0, ll / k - (l1 / k) ** 2)), gray / k] : null;
  });
}

// ---- verdicts: still there? evergreen? what colour evidence
const D9 = (v, a, b) => Math.max(0, Math.min(9, Math.round(((v - a) / (b - a)) * 9)));
const B = CAMPUS.bounds, out = [], drop = { gone: 0, sliver: 0, outside: 0 };
for (const t of trees) {
  if (t.x < B.minX + 4 || t.x > B.maxX - 4 || t.z < B.minZ + 4 || t.z > B.maxZ - 4) { drop.outside++; continue; }
  const r = Math.sqrt(t.area / Math.PI), m = t.img;
  if (t.src === 0 && (r < 1.35 || t.h < 3)) { drop.sliver++; continue; }
  const L = m.map((i) => (i ? (i[0] + i[1] + i[2]) / 3 : 0));
  const red = (k) => (m[k] && L[k] > 48 ? (m[k][0] - m[k][1]) / L[k] : NaN), yel = (k) => (m[k] && L[k] > 48 ? (m[k][0] + m[k][1] - 2 * m[k][2]) / 2 / L[k] : NaN), grn = (k) => (m[k] && L[k] > 48 ? (2 * m[k][1] - m[k][0] - m[k][2]) / 2 / L[k] : NaN);
  // felled since 2019 and paved, dug up or built over: bare grey ground where the crown was, in the newest aerials
  if (t.src === 0 && m[0] && m[3] && m[0][4] > 0.42 && m[0][1] - m[0][2] < 5 && m[3][4] > 0.15 && m[3][1] - m[3][0] < 3) { drop.gone++; continue; }
  const q = m[4], ever = t.src !== 2 && t.area > 5 && q && L[4] < 108 && yel(4) > -0.01 && grn(4) > 0.025 && t.through < 0.22;
  const d = (v, a, b) => (v === v ? D9(v, a, b) : "-");
  // evidence digits 0-9 ("-" = in shadow): Oct 2025 red, Oct 2025 yellow, Nov 2023 red, Nov 2023 yellow, Oct 2026 red, spring 2026 green
  const ev = [d(red(1), -0.1, 0.25), d(yel(1), 0.05, 0.5), d(red(2), -0.08, 0.2), d(yel(2), -0.1, 0.22), d(red(0), -0.12, 0.1), d(grn(3), -0.04, 0.18)].join("");
  out.push([Math.round(t.x * 10), Math.round(t.z * 10), Math.round(t.h * 10), Math.round(r * 10), t.src, (ever ? "E" : "") + ev, ...(t.tags?.name || t.tags?.leaf_type === "needleleaved" || t.tags?.description ? [t.tags.name || t.tags.description || "needleleaved"] : [])]);
}
out.sort((a, b) => a[1] - b[1] || a[0] - b[0]);
writeFileSync(join(HERE, "trees-lidar.json"), "[\n" + out.map((o) => JSON.stringify(o)).join(",\n") + "\n]\n");
if (process.argv.includes("--raw")) writeFileSync(join(CACHE, "trees-raw.json"), JSON.stringify(trees));
const cnt = [0, 0, 0]; let ne = 0; for (const t of out) { cnt[t[4]]++; if (t[5][0] === "E") ne++; }
console.log(`${out.length} trees: ${cnt[1]} OSM trunk + LiDAR crown, ${cnt[0]} LiDAR only, ${cnt[2]} OSM only; ${ne} evergreen; dropped`, drop);
