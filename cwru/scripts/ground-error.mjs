// How far the game's ground is from the real ground: the terrain mesh (data/campus.ts, as world-geom.ts lays it) against
// the USGS 3DEP 2019 lidar bare-earth DEM (scripts/.cache, fetched by spatial-ref.mjs), every 2 m across the map.
// Left out: inside and within 1.5 m of buildings (the DEM is guessed there), water, stair flights, rail and bridges.
//   node scripts/ground-error.mjs [--cell 20] [--top 25] [--box x0,z0,x1,z1] [--map [--full 2]]
// Prints the error overall and on walks, then the worst cells by size of error (m3 off) and by error on walks.
import { readDem, ensureDem } from "./spatial-ref.mjs";
import { metersPerDeg } from "./campus-geo.mjs";
import { register } from "node:module";
// the game's .ts modules import each other without the extension
register("data:text/javascript," + encodeURIComponent("export async function resolve(s,c,n){try{return await n(s,c)}catch(e){if(s.startsWith('.')&&!/\\.[a-z]+$/.test(s))return n(s+'.ts',c);throw e}}"));
const { CAMPUS, CAMPUS_EXTRA } = await import("../src/game/data/campus.ts");
const { createTerrain } = await import("../src/game/world-geom.ts");
const { walkSurface } = await import("../src/game/data/walks.ts");
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const CELL = +arg("--cell", 20), TOP = +arg("--top", 25), BOX = arg("--box", "")?.split(",").map(Number);
await ensureDem();
const dem = await readDem(), D = CAMPUS, O = D.origin, m = metersPerDeg(O.lat), e0 = CAMPUS_EXTRA.elev0;
const ll = (x, z) => [O.lat - z / m.lat, O.lon + x / m.lon];
const T = createTerrain(D, 1);
const inRing = (x, z, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > z !== r[j][1] > z && x < ((r[j][0] - r[i][0]) * (z - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
// coarse mask of what to leave out, on a 1 m raster
const b = D.bounds, W = b.maxX - b.minX + 1, H = b.maxZ - b.minZ + 1, mask = new Uint8Array(W * H), walk = new Uint8Array(W * H);
const fill = (poly, buf, pad = 0, holes = []) => {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const [x, z] of poly) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  for (let z = Math.max(b.minZ, Math.floor(z0 - pad)); z <= Math.min(b.maxZ, Math.ceil(z1 + pad)); z++)
    for (let x = Math.max(b.minX, Math.floor(x0 - pad)); x <= Math.min(b.maxX, Math.ceil(x1 + pad)); x++) {
      let on = inRing(x, z, poly) && !holes.some((h) => inRing(x, z, h));
      if (!on && pad) for (let i = 0; i < poly.length && !on; i++) { const a = poly[i], c = poly[(i + 1) % poly.length], dx = c[0] - a[0], dz = c[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); on = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) < pad; }
      if (on) buf[(z - b.minZ) * W + x - b.minX] = 1;
    }
};
for (const q of D.buildings) if (!(q.minHeight >= 2.5)) fill(q.poly, mask, 1.5);
for (const a of D.areas) if (a.kind === "water") fill(a.poly, mask, 1, a.holes || []);
D.paths.forEach((p, i) => {
  const f = CAMPUS_EXTRA.pathFlags[i] || 0;
  if (p.kind !== "steps" && p.kind !== "rail" && !(f & (4 | 64))) return;
  const r = p.width / 2 + (p.kind === "rail" ? 6 : 1.5);
  for (let k = 1; k < p.pts.length; k++) { const [ax, az] = p.pts[k - 1], [bx, bz] = p.pts[k], l = Math.hypot(bx - ax, bz - az) || 1, nx = (-(bz - az) / l) * r, nz = ((bx - ax) / l) * r; fill([[ax + nx, az + nz], [bx + nx, bz + nz], [bx - nx, bz - nz], [ax - nx, az - nz]], mask); }
});
const S = walkSurface();
for (const k of ["concrete", "brick", "pavers", "asphalt"]) for (const piece of S[k] || []) fill(piece[0], walk, 0, piece.slice(1));
// sample every 2 m
const cells = new Map();
let n = 0, s = 0, s2 = 0, nw = 0, sw = 0, sw2 = 0;
const errs = [];
for (let z = b.minZ + 2; z < b.maxZ - 2; z += 2) for (let x = b.minX + 2; x < b.maxX - 2; x += 2) {
  if (BOX && (x < BOX[0] || z < BOX[1] || x > BOX[2] || z > BOX[3])) continue;
  const [la, lo] = ll(x, z);
  if (!dem.inside(la, lo)) continue;
  const k = (z - b.minZ) * W + x - b.minX;
  if (mask[k]) continue;
  const d = T.at(x, z) - (dem.at(la, lo) - e0), onWalk = walk[k];
  n++; s += d; s2 += d * d; errs.push(Math.abs(d));
  if (onWalk) { nw++; sw += d; sw2 += d * d; }
  const ck = Math.floor(x / CELL) * 100000 + Math.floor(z / CELL);
  let c = cells.get(ck);
  if (!c) cells.set(ck, (c = { x: (Math.floor(x / CELL) + 0.5) * CELL, z: (Math.floor(z / CELL) + 0.5) * CELL, n: 0, abs: 0, sum: 0, max: 0, nw: 0, absw: 0 }));
  c.n++; c.abs += Math.abs(d); c.sum += d; if (Math.abs(d) > Math.abs(c.max)) c.max = d;
  if (onWalk) { c.nw++; c.absw += Math.abs(d); }
}
errs.sort((p, q) => p - q);
const f2 = (v) => v.toFixed(2);
console.log(`ground against lidar, ${n} samples every 2 m (${(n * 4 / 1e6).toFixed(2)} km2): mean ${f2(s / n)} m, rms ${f2(Math.sqrt(s2 / n))} m, p50 ${f2(errs[n >> 1])}, p95 ${f2(errs[Math.floor(n * 0.95)])}, p99 ${f2(errs[Math.floor(n * 0.99)])}`);
console.log(`on walks: ${nw} samples, mean ${f2(sw / nw)} m, rms ${f2(Math.sqrt(sw2 / nw))} m`);
const list = [...cells.values()].filter((c) => c.n >= 10);
const row = (c) => `  ${String(Math.round(c.x)).padStart(5)},${String(Math.round(c.z)).padEnd(6)} mean |err| ${f2(c.abs / c.n)} m, bias ${(c.sum / c.n >= 0 ? "+" : "") + f2(c.sum / c.n)}, worst ${(c.max >= 0 ? "+" : "") + f2(c.max)}, ${Math.round(c.abs * 4)} m3 off, walks ${c.nw * 4} m2 at ${c.nw ? f2(c.absw / c.nw) : "-"} m`;
console.log(`worst ${CELL} m cells by size of error (|err| x area):`);
for (const c of list.sort((p, q) => q.abs - p.abs).slice(0, TOP)) console.log(row(c));
console.log(`worst ${CELL} m cells by error where people walk (|err| x walk area):`);
for (const c of list.sort((p, q) => q.absw - p.absw).slice(0, TOP)) console.log(row(c));
if (process.argv.includes("--map")) {
  // shots/ground-error.png: 2 m a pixel, red = game too high, blue = too low (full colour at --full m, default 1), grey = left out
  const { default: sharp } = await import("sharp");
  const w = Math.floor((b.maxX - b.minX) / 2), h = Math.floor((b.maxZ - b.minZ) / 2), px = Buffer.alloc(w * h * 3, 40);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = b.minX + i * 2, z = b.minZ + j * 2, [la, lo] = ll(x, z), o = (j * w + i) * 3;
    if (!dem.inside(la, lo)) continue;
    const k = (z - b.minZ) * W + x - b.minX;
    if (mask[k]) { px.fill(90, o, o + 3); continue; }
    const d = Math.max(-1, Math.min(1, (T.at(x, z) - (dem.at(la, lo) - e0)) / +arg("--full", 1))), g = walk[k] ? 200 : 235;
    px[o] = d > 0 ? g : g * (1 + d); px[o + 1] = g * (1 - Math.abs(d)); px[o + 2] = d < 0 ? g : g * (1 - d);
  }
  await sharp(px, { raw: { width: w, height: h, channels: 3 } }).png().toFile("shots/ground-error.png");
  console.log("map: shots/ground-error.png, x " + b.minX + ".." + b.maxX + ", z " + b.minZ + ".." + b.maxZ + " at 2 m a pixel");
}
if (process.argv.includes("--shade")) {
  // shots/ground-shade.png: hillshade of the game's ground (left) and the lidar (right), --px m a pixel (default 1)
  // over --box (default the whole map): steps, ridges, terraces and pits show as lines the lidar does not have.
  // Walks tinted, buildings dark.
  const { default: sharp } = await import("sharp");
  // --tiles 3x4: the box cut into tiles, shots/ground-shade-<row><col>.png
  const P = +arg("--px", 1), [X0, Z0, X1, Z1] = BOX?.length === 4 ? BOX : [b.minX, b.minZ, b.maxX, b.maxZ];
  const [TX, TZ] = arg("--tiles", "1x1").split("x").map(Number);
  for (let tj = 0; tj < TZ; tj++) for (let ti = 0; ti < TX; ti++) {
  const x0 = X0 + ((X1 - X0) * ti) / TX, x1 = X0 + ((X1 - X0) * (ti + 1)) / TX, z0 = Z0 + ((Z1 - Z0) * tj) / TZ, z1 = Z0 + ((Z1 - Z0) * (tj + 1)) / TZ;
  const out = TX * TZ > 1 ? `shots/ground-shade-${tj}${ti}.png` : "shots/ground-shade.png";
  const w = Math.floor((x1 - x0) / P), h = Math.floor((z1 - z0) / P), px = Buffer.alloc(w * 2 * h * 3, 255);
  const lid = (x, z) => dem.at(...ll(x, z)) - e0;
  const L = [-0.5, 0.7, -0.5], ln = Math.hypot(...L);
  for (const [side, f] of [[0, (x, z) => T.at(x, z)], [1, lid]])
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const x = x0 + (i + 0.5) * P, z = z0 + (j + 0.5) * P, e = 0.5;
      const gx = (f(x + e, z) - f(x - e, z)) / (2 * e), gz = (f(x, z + e) - f(x, z - e)) / (2 * e);
      const nl = Math.hypot(gx * 2, 1, gz * 2), sh = Math.max(0, (-gx * 2 * L[0] + L[1] - gz * 2 * L[2]) / (nl * ln));
      const k = Math.round(x) - b.minX + (Math.round(z) - b.minZ) * W, inb = x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ;
      const v = 40 + 215 * sh, o = (j * w * 2 + side * w + i) * 3;
      const bld = inb && mask[k] && !walk[k] && D.buildings.length && false;
      px[o] = inb && walk[k] ? Math.min(255, v * 1.08) : v; px[o + 1] = v; px[o + 2] = inb && walk[k] ? v * 0.82 : bld ? v * 0.5 : v;
    }
  await sharp(px, { raw: { width: w * 2, height: h, channels: 3 } }).png().toFile(out);
  console.log(`shade: ${out}, game left, lidar right, x ${x0}..${x1}, z ${z0}..${z1} at ${P} m a pixel`);
  }
}
