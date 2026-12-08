// Spatial check: lines the generated campus (src/game/data/campus.ts) up against the Cuyahoga County 2025 spring
// orthophoto and the USGS 3DEP 1 m lidar DEM (fetch both first: node scripts/spatial-ref.mjs).
//  1. Projection: compares the build's meters-per-degree and the local axes with an ellipsoidal (Vincenty) inverse.
//  2. Placement: at each control point, cross-correlates the gradient of the rasterised map (paths, buildings, water)
//     with the gradient of the ortho over +-10 m shifts; the peak is the offset of the map from the photo (metres east,
//     metres south). Also writes an overlay crop per control point (map outlines on the photo).
//  3. Elevation: game terrain (+ elev0) minus 3DEP at every 5 m grid node off buildings / water / rail, and profiles.
// usage: node scripts/spatial-check.mjs [tag]   -> shots/spatial/<tag>/ (gitignored)
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import sharp from "sharp";
import { metersPerDeg } from "./campus-geo.mjs";
import { BOX, DEM, FOOTPRINTS, ORTHO, readDem } from "./spatial-ref.mjs";

const TAG = process.argv[2] || "now", OUT = `shots/spatial/${TAG}`;
mkdirSync(OUT, { recursive: true });
const { CAMPUS, CAMPUS_EXTRA } = await import("../src/game/data/campus.ts");
const O = CAMPUS.origin, { lon: MX, lat: MZ } = metersPerDeg(O.lat);
const ll = (x, z) => [O.lat - z / MZ, O.lon + x / MX];
const log = [];
const say = (s) => { console.log(s); log.push(s); };

// ---------------------------------------------------------------------------------------------
// 1. Projection scale / rotation against an ellipsoidal inverse (WGS84 Vincenty)
function vincenty(la1, lo1, la2, lo2) {
  const a = 6378137, f = 1 / 298.257223563, b = a * (1 - f), r = Math.PI / 180;
  const L = (lo2 - lo1) * r, U1 = Math.atan((1 - f) * Math.tan(la1 * r)), U2 = Math.atan((1 - f) * Math.tan(la2 * r));
  const sU1 = Math.sin(U1), cU1 = Math.cos(U1), sU2 = Math.sin(U2), cU2 = Math.cos(U2);
  let l = L, lp, sS, cS, S, sA, c2A, c2M;
  do {
    const sl = Math.sin(l), cl = Math.cos(l);
    sS = Math.hypot(cU2 * sl, cU1 * sU2 - sU1 * cU2 * cl); cS = sU1 * sU2 + cU1 * cU2 * cl; S = Math.atan2(sS, cS);
    sA = (cU1 * cU2 * sl) / sS; c2A = 1 - sA * sA; c2M = c2A ? cS - (2 * sU1 * sU2) / c2A : 0;
    const C = (f / 16) * c2A * (4 + f * (4 - 3 * c2A));
    lp = l; l = L + (1 - C) * f * sA * (S + C * sS * (c2M + C * cS * (-1 + 2 * c2M * c2M)));
  } while (Math.abs(l - lp) > 1e-12);
  const u2 = (c2A * (a * a - b * b)) / (b * b), A = 1 + (u2 / 16384) * (4096 + u2 * (-768 + u2 * (320 - 175 * u2))), B = (u2 / 1024) * (256 + u2 * (-128 + u2 * (74 - 47 * u2)));
  const dS = B * sS * (c2M + (B / 4) * (cS * (-1 + 2 * c2M * c2M) - (B / 6) * c2M * (-3 + 4 * sS * sS) * (-3 + 4 * c2M * c2M)));
  const sl = Math.sin(l), cl = Math.cos(l);
  return { d: b * A * (S - dS), az: Math.atan2(cU2 * sl, cU1 * sU2 - sU1 * cU2 * cl) / r };
}
say(`# projection\nm/deg at ${O.lat}: lon ${MX.toFixed(2)}, lat ${MZ.toFixed(2)}`);
let pe = 0, pn = 0;
for (const [x, z] of [[1000, 0], [-700, 0], [0, -1400], [0, 850], [1000, -1400], [-700, 850], [1000, 850], [-700, -1400]]) {
  const [la, lo] = ll(x, z), v = vincenty(O.lat, O.lon, la, lo), dg = Math.hypot(x, z), azg = (Math.atan2(x, -z) * 180) / Math.PI;
  let da = v.az - azg; if (da > 180) da -= 360; if (da < -180) da += 360;
  const posErr = Math.hypot(v.d * Math.sin((v.az * Math.PI) / 180) - x, -v.d * Math.cos((v.az * Math.PI) / 180) - z);
  pe = Math.max(pe, posErr); pn++;
  say(`  (${x}, ${z}): game ${dg.toFixed(2)} m, geodesic ${v.d.toFixed(2)} m (scale err ${(((dg - v.d) / v.d) * 1e6).toFixed(0)} ppm), bearing err ${(da * 3600).toFixed(1)}"  -> ${posErr.toFixed(3)} m`);
}
say(`  worst projection position error at the map corners: ${pe.toFixed(3)} m`);

// ---------------------------------------------------------------------------------------------
// 2. Placement against the ortho
const img = await sharp(ORTHO).greyscale().raw().toBuffer({ resolveWithObject: true });
const OW = img.info.width, OH = img.info.height, OP = img.data;
const imgRGB = await sharp(ORTHO).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const toPix = (x, z) => { const [la, lo] = ll(x, z); return [((lo - BOX.w) / (BOX.e - BOX.w)) * OW, ((BOX.n - la) / (BOX.n - BOX.s)) * OH]; };
const sampleO = (x, z) => {
  const [px, py] = toPix(x, z), fx = px - 0.5, fy = py - 0.5, i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j;
  if (i < 0 || j < 0 || i >= OW - 1 || j >= OH - 1) return 0;
  const g = (a, b) => OP[b * OW + a];
  return (g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - v) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * v;
};
const pip = (x, z, r) => { let ins = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, zi] = r[i], [xj, zj] = r[j]; if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) ins = !ins; } return ins; };
const box = (r) => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const [x, z] of r) { a = Math.min(a, x); b = Math.min(b, z); c = Math.max(c, x); d = Math.max(d, z); } return [a, b, c, d]; };
const flags = CAMPUS_EXTRA.pathFlags;

// raster of the map around (cx, cz): `R` m half size, `res` m per cell
function rasterMap(cx, cz, R, res, layers) {
  const n = Math.round((2 * R) / res), M = new Float32Array(n * n), X0 = cx - R, Z0 = cz - R;
  const fill = (poly, holes, v) => {
    const [a, b, c, d] = box(poly);
    if (c < X0 || a > X0 + 2 * R || d < Z0 || b > Z0 + 2 * R) return;
    for (let j = Math.max(0, Math.floor((b - Z0) / res)); j < Math.min(n, Math.ceil((d - Z0) / res)); j++)
      for (let i = Math.max(0, Math.floor((a - X0) / res)); i < Math.min(n, Math.ceil((c - X0) / res)); i++) {
        const x = X0 + (i + 0.5) * res, z = Z0 + (j + 0.5) * res;
        if (pip(x, z, poly) && !(holes || []).some((h) => pip(x, z, h))) M[j * n + i] = v;
      }
  };
  if (layers.includes("areas")) for (const a of CAMPUS.areas) if (a.kind === "water" || a.kind === "parking" || a.kind === "plaza") fill(a.poly, a.holes, a.kind === "water" ? 0.3 : 0.6);
  if (layers.includes("paths")) for (let k = 0; k < CAMPUS.paths.length; k++) {
    const p = CAMPUS.paths[k];
    if (flags[k] & 64) continue;
    const v = p.kind === "footway" || p.kind === "steps" || p.kind === "cycleway" ? 0.8 : p.kind === "rail" ? 0.5 : 0.25, hw = p.width / 2;
    for (let s = 1; s < p.pts.length; s++) {
      const [ax, az] = p.pts[s - 1], [bx, bz] = p.pts[s], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1e-9;
      const x0 = Math.min(ax, bx) - hw, x1 = Math.max(ax, bx) + hw, z0 = Math.min(az, bz) - hw, z1 = Math.max(az, bz) + hw;
      if (x1 < X0 || x0 > X0 + 2 * R || z1 < Z0 || z0 > Z0 + 2 * R) continue;
      for (let j = Math.max(0, Math.floor((z0 - Z0) / res)); j < Math.min(n, Math.ceil((z1 - Z0) / res)); j++)
        for (let i = Math.max(0, Math.floor((x0 - X0) / res)); i < Math.min(n, Math.ceil((x1 - X0) / res)); i++) {
          const x = X0 + (i + 0.5) * res, z = Z0 + (j + 0.5) * res, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
          if ((x - ax - t * dx) ** 2 + (z - az - t * dz) ** 2 <= hw * hw) M[j * n + i] = v;
        }
    }
  }
  if (layers.includes("buildings")) for (const b of CAMPUS.buildings) fill(b.poly, b.holes, 1);
  return { n, M };
}
function blur(A, n, s) {
  const R = Math.ceil(s * 2.5), k = []; let ks = 0;
  for (let a = -R; a <= R; a++) { const w = Math.exp(-(a * a) / (2 * s * s)); k.push(w); ks += w; }
  const T = new Float32Array(A.length), O2 = new Float32Array(A.length);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let v = 0; for (let a = -R; a <= R; a++) v += A[j * n + Math.min(n - 1, Math.max(0, i + a))] * k[a + R]; T[j * n + i] = v / ks; }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let v = 0; for (let a = -R; a <= R; a++) v += T[Math.min(n - 1, Math.max(0, j + a)) * n + i] * k[a + R]; O2[j * n + i] = v / ks; }
  return O2;
}
function grad(A, n) {
  const G = new Float32Array(A.length);
  for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) G[j * n + i] = Math.hypot(A[j * n + i + 1] - A[j * n + i - 1], A[(j + 1) * n + i] - A[(j - 1) * n + i]);
  return G;
}
// best (dx, dz): the map shifted by (dx, dz) lines up with the photo. Returns the shift and the NCC peak.
function register(cx, cz, layers, R = 80, res = 0.5, S = 10) {
  const { n, M } = rasterMap(cx, cz, R + S, res, layers);
  const GM = grad(blur(M, n, 1.5), n);
  const P = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) P[j * n + i] = sampleO(cx - R - S + (i + 0.5) * res, cz - R - S + (j + 0.5) * res);
  const GP = grad(blur(P, n, 1.5), n);
  const m = Math.round(S / res), inner = n - 2 * m;
  // photo window fixed (centre), map window moves
  let pm = 0, pv = 0;
  for (let j = m; j < m + inner; j++) for (let i = m; i < m + inner; i++) pm += GP[j * n + i];
  pm /= inner * inner;
  for (let j = m; j < m + inner; j++) for (let i = m; i < m + inner; i++) pv += (GP[j * n + i] - pm) ** 2;
  const scores = [];
  let best = { s: -2 };
  for (let dj = -m; dj <= m; dj++) for (let di = -m; di <= m; di++) {
    let mm = 0, mv = 0, c = 0;
    for (let j = m; j < m + inner; j++) for (let i = m; i < m + inner; i++) mm += GM[(j - dj) * n + i - di];
    mm /= inner * inner;
    for (let j = m; j < m + inner; j++) for (let i = m; i < m + inner; i++) { const g = GM[(j - dj) * n + i - di] - mm; mv += g * g; c += g * (GP[j * n + i] - pm); }
    const s = c / Math.sqrt(mv * pv + 1e-9);
    scores.push(s);
    if (s > best.s) best = { s, dx: di * res, dz: dj * res };
  }
  // sub-cell parabolic refinement
  const at = (di, dj) => scores[(dj + m) * (2 * m + 1) + di + m];
  const bi = best.dx / res, bj = best.dz / res;
  if (Math.abs(bi) < m && Math.abs(bj) < m) {
    const qx = at(bi - 1, bj) - 2 * at(bi, bj) + at(bi + 1, bj), qz = at(bi, bj - 1) - 2 * at(bi, bj) + at(bi, bj + 1);
    if (qx < 0) best.dx += (res * 0.5 * (at(bi - 1, bj) - at(bi + 1, bj))) / qx;
    if (qz < 0) best.dz += (res * 0.5 * (at(bi, bj - 1) - at(bi, bj + 1))) / qz;
    // peak quality: drop to the mean of the 4 cells 3 m away
    const r3 = Math.round(3 / res), ring = [[r3, 0], [-r3, 0], [0, r3], [0, -r3]].map(([a, b]) => at(Math.max(-m, Math.min(m, bi + a)), Math.max(-m, Math.min(m, bj + b))));
    best.sharp = best.s - ring.reduce((a, b) => a + b) / 4;
  } else best.sharp = 0;
  return best;
}

// overlay crop: the photo with map outlines in metres-square pixels (res m/px)
let COUNTY = null; // county footprint rings (x, z), drawn in cyan when loaded
async function overlay(name, cx, cz, R, res, file, shift = [0, 0]) {
  const n = Math.round((2 * R) / res), buf = Buffer.alloc(n * n * 3), D = imgRGB.data;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const [px, py] = toPix(cx - R + (i + 0.5) * res, cz - R + (j + 0.5) * res), a = Math.floor(px), b = Math.floor(py);
    if (a < 0 || b < 0 || a >= OW || b >= OH) continue;
    const o = (b * OW + a) * 3;
    buf[(j * n + i) * 3] = D[o]; buf[(j * n + i) * 3 + 1] = D[o + 1]; buf[(j * n + i) * 3 + 2] = D[o + 2];
  }
  const P = (x, z) => `${(((x + shift[0] - cx + R) / res)).toFixed(1)},${(((z + shift[1] - cz + R) / res)).toFixed(1)}`;
  const near = (r) => { const [a, b, c, d] = box(r); return c > cx - R && a < cx + R && d > cz - R && b < cz + R; };
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${n}" height="${n}">`;
  for (const a of CAMPUS.areas) if (a.kind === "water" && near(a.poly)) svg += `<polygon points="${a.poly.map(([x, z]) => P(x, z)).join(" ")}" fill="none" stroke="#3cf" stroke-width="1.6"/>`;
  for (let k = 0; k < CAMPUS.paths.length; k++) {
    const p = CAMPUS.paths[k];
    if (!near(p.pts) || flags[k] & 64) continue;
    const col = p.kind === "rail" ? "#f0f" : p.kind === "footway" || p.kind === "steps" || p.kind === "cycleway" ? "#ff0" : "#f80";
    svg += `<polyline points="${p.pts.map(([x, z]) => P(x, z)).join(" ")}" fill="none" stroke="${col}" stroke-width="${p.kind === "footway" ? 1 : 1.4}" stroke-opacity="0.9"/>`;
    if (p.kind !== "footway" && p.kind !== "steps" && p.kind !== "rail") svg += `<polyline points="${p.pts.map(([x, z]) => P(x, z)).join(" ")}" fill="none" stroke="${col}" stroke-width="${(p.width / res).toFixed(1)}" stroke-opacity="0.18"/>`;
  }
  if (COUNTY) for (const c of COUNTY) if (near(c.rings[0])) svg += `<polygon points="${c.rings[0].map(([x, z]) => P(x, z)).join(" ")}" fill="none" stroke="#0ff" stroke-width="1.2" stroke-dasharray="5 3"/>`;
  for (const b of CAMPUS.buildings) if (near(b.poly)) svg += `<polygon points="${b.poly.map(([x, z]) => P(x, z)).join(" ")}" fill="none" stroke="#f33" stroke-width="1.8"/>`;
  svg += `<rect x="4" y="4" width="${Math.min(n - 8, 20 + name.length * 9)}" height="22" fill="#000a"/><text x="10" y="20" font-family="Arial" font-size="15" fill="#fff">${name}</text>`;
  svg += `<line x1="${n - 4 - 20 / res}" y1="${n - 10}" x2="${n - 4}" y2="${n - 10}" stroke="#fff" stroke-width="3"/><text x="${n - 4 - 20 / res}" y="${n - 16}" font-family="Arial" font-size="12" fill="#fff">20 m</text></svg>`;
  await sharp(buf, { raw: { width: n, height: n, channels: 3 } }).composite([{ input: Buffer.from(svg) }]).png().toFile(file);
}

// CROP="name:x,z;name:x,z" only writes overlay crops (with the county footprints) and exits
if (process.env.CROP) {
  COUNTY = JSON.parse(readFileSync(FOOTPRINTS, "utf8")).features.flatMap((f) => (f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates).map((p) => ({ rings: p.map((r) => r.map(([lo, la]) => [(lo - O.lon) * MX, -(la - O.lat) * MZ])) })));
  for (const c of process.env.CROP.split(";")) { const [n, xz] = c.split(":"), [x, z] = xz.split(",").map(Number); await overlay(n, x, z, +(process.env.CROP_R || 70), 0.25, `${OUT}/crop-${n}.png`); }
  process.exit(0);
}
const named = (re) => { const b = CAMPUS.buildings.find((b) => b.name && re.test(b.name)); const [a, c, d, e] = box(b.poly); return [(a + d) / 2, (c + e) / 2]; };
const CPS = [
  ["Case Quad", [0, -10]],
  ["Mather Quad", [20, -470]],
  ["KSL / Freiberger", [-110, -400]],
  ["Uptown", [320, -640]],
  ["Wade Lagoon", [-244, -226]],
  ["Museum of Art", [-300, -560]],
  ["Wade Oval", [-285, -752]],
  ["Natural History", [-431, -851]],
  ["NRV", [210, -1040]],
  ["NRV north", [260, -1160]],
  ["SRV", [600, 370]],
  ["Glennan / Van Horn", [100, 250]],
  ["Euclid / MLK", null],
  ["Murray Hill", [700, -400]],
  ["Ambler Park", [180, 700]],
  ["Rockefeller Park", [-600, -900]],
];
// Euclid / MLK: intersection of the two named roads
{
  const segs = (re) => CAMPUS.paths.filter((p) => p.name && re.test(p.name)).flatMap((p) => p.pts.slice(1).map((q, i) => [p.pts[i], q]));
  let hit = null;
  for (const [a, b] of segs(/^Euclid Avenue/)) for (const [c, d] of segs(/Martin Luther King/)) {
    const r = [b[0] - a[0], b[1] - a[1]], s = [d[0] - c[0], d[1] - c[1]], den = r[0] * s[1] - r[1] * s[0];
    if (Math.abs(den) < 1e-9) continue;
    const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den, u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den;
    if (t >= 0 && t <= 1 && u >= 0 && u <= 1) hit = [a[0] + r[0] * t, a[1] + r[1] * t];
  }
  CPS.find((c) => c[0] === "Euclid / MLK")[1] = hit || [-480, -420];
}
void named;
say(`\n# placement vs Cuyahoga County 2025 spring ortho (map shift that best fits the photo; +x east, +z south)`);
say(`| control point | x, z | paths dx, dz (m) | NCC / peak | buildings dx, dz (m) | NCC / peak |`);
say(`| --- | --- | --- | --- | --- | --- |`);
const reg = [];
for (const [name, [cx, cz]] of CPS) {
  const p = register(cx, cz, ["paths", "areas"]), b = register(cx, cz, ["buildings"]);
  reg.push({ name, cx, cz, p, b });
  say(`| ${name} | ${cx.toFixed(0)}, ${cz.toFixed(0)} | ${p.dx.toFixed(1)}, ${p.dz.toFixed(1)} | ${p.s.toFixed(2)} / ${p.sharp.toFixed(2)} | ${b.dx.toFixed(1)}, ${b.dz.toFixed(1)} | ${b.s.toFixed(2)} / ${b.sharp.toFixed(2)} |`);
  await overlay(name, cx, cz, 90, 0.25, `${OUT}/cp-${name.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.png`);
}
const good = reg.filter((r) => r.p.sharp > 0.045); // weaker peaks are ambiguous (checked by eye: Uptown 0.04 is a false peak)
const mean = (a) => a.reduce((s, v) => s + v, 0) / (a.length || 1);
const mx = mean(good.map((r) => r.p.dx)), mz = mean(good.map((r) => r.p.dz));
say(`\npaths (ground level), ${good.length} confident points: mean shift ${mx.toFixed(2)}, ${mz.toFixed(2)} m; RMS offset ${Math.sqrt(mean(good.map((r) => r.p.dx ** 2 + r.p.dz ** 2))).toFixed(2)} m; RMS about the mean ${Math.sqrt(mean(good.map((r) => (r.p.dx - mx) ** 2 + (r.p.dz - mz) ** 2))).toFixed(2)} m`);
// similarity fit (scale + rotation + shift) over the confident points
if (good.length >= 3) {
  const cxm = mean(good.map((r) => r.cx)), czm = mean(good.map((r) => r.cz));
  let sxx = 0, sxy = 0, n2 = 0;
  for (const r of good) { const x = r.cx - cxm, z = r.cz - czm, u = r.p.dx - mx, v = r.p.dz - mz; sxx += x * u + z * v; sxy += x * v - z * u; n2 += x * x + z * z; }
  say(`similarity fit: scale error ${((sxx / n2) * 1e6).toFixed(0)} ppm (${((sxx / n2) * 1000).toFixed(2)} m per km), rotation ${(((sxy / n2) * 180) / Math.PI * 3600).toFixed(0)}" (${((sxy / n2) * 1000).toFixed(2)} m per km)`);
}

// ---------------------------------------------------------------------------------------------
// 3. Elevation vs 3DEP 1 m bare earth
const dem = await readDem();
const demAt = (x, z) => dem.at(...ll(x, z));
const T = CAMPUS.terrain, Bd = CAMPUS.bounds, e0 = CAMPUS_EXTRA.elev0;
const gameAt = (x, z) => {
  const fx = Math.min(T.cols - 1.001, Math.max(0, (x - Bd.minX) / T.step)), fz = Math.min(T.rows - 1.001, Math.max(0, (z - Bd.minZ) / T.step));
  const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, h = T.h, c = T.cols;
  return e0 + (h[j * c + i] * (1 - u) + h[j * c + i + 1] * u) * (1 - v) + (h[(j + 1) * c + i] * (1 - u) + h[(j + 1) * c + i + 1] * u) * v;
};
// mask: buildings (3DEP bare earth is interpolated under them), water, rail beds / bridges (built on purpose)
const bgrid = new Map();
for (const b of CAMPUS.buildings) { const [a, c, d, e] = box(b.poly); for (let gx = Math.floor(a / 50); gx <= Math.floor(d / 50); gx++) for (let gz = Math.floor(c / 50); gz <= Math.floor(e / 50); gz++) { const k = gx * 1000 + gz; if (!bgrid.has(k)) bgrid.set(k, []); bgrid.get(k).push(b); } }
const inBld = (x, z) => (bgrid.get(Math.floor(x / 50) * 1000 + Math.floor(z / 50)) || []).some((b) => pip(x, z, b.poly));
const water = CAMPUS.areas.filter((a) => a.kind === "water");
const special = []; // rail, bridges: within 12 m
CAMPUS.paths.forEach((p, k) => { if (p.kind === "rail" || flags[k] & 4) special.push(p); });
const sgrid = new Map();
for (const p of special) for (const [x, z] of p.pts) { const k = Math.floor(x / 25) * 1000 + Math.floor(z / 25); if (!sgrid.has(k)) sgrid.set(k, []); sgrid.get(k).push(p); }
const nearSpecial = (x, z) => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const p of sgrid.get((Math.floor(x / 25) + a) * 1000 + Math.floor(z / 25) + b) || []) for (let s = 1; s < p.pts.length; s++) { const [ax, az] = p.pts[s - 1], [bx, bz] = p.pts[s], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1e-9, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2)); if ((x - ax - t * dx) ** 2 + (z - az - t * dz) ** 2 < 144) return true; } return false; };
const res2 = [];
// sampled on a 2.5 m lattice (grid nodes and cell centres / edge midpoints), so smoothing between nodes counts too
const EC = T.cols * 2, ER = T.rows * 2, errImg = Buffer.alloc(EC * ER * 3), bins = new Map();
for (let j = 0; j < ER; j++) for (let i = 0; i < EC; i++) {
  const x = Bd.minX + i * 2.5, z = Bd.minZ + j * 2.5;
  if (x > Bd.maxX - 1 || z > Bd.maxZ - 1) continue;
  const d = gameAt(x, z) - demAt(x, z), o = (j * EC + i) * 3;
  const masked = inBld(x, z) || water.some((a) => pip(x, z, a.poly)) || nearSpecial(x, z);
  // error image: red = game too high, blue = game too low, 1 m -> 120
  const c = Math.min(255, Math.abs(d) * 120);
  if (masked) { errImg[o] = errImg[o + 1] = errImg[o + 2] = 60; continue; }
  errImg[o] = d > 0 ? 255 : 255 - c; errImg[o + 1] = 255 - c; errImg[o + 2] = d < 0 ? 255 : 255 - c;
  res2.push(d);
  if (Math.abs(d) > 1) { const k = Math.floor(x / 40) * 1000 + Math.floor(z / 40), b = bins.get(k) || { n: 0, s: 0, x: 0, z: 0 }; b.n++; b.s += d; b.x += x; b.z += z; bins.set(k, b); }
}
await sharp(errImg, { raw: { width: EC, height: ER, channels: 3 } }).png().toFile(`${OUT}/terrain-error.png`);
res2.sort((a, b) => a - b);
const q = (p) => res2[Math.floor(p * (res2.length - 1))];
say(`\n# terrain vs USGS 3DEP 1 m bare earth (game - 3DEP, ${res2.length} open-ground nodes)`);
say(`mean ${mean(res2).toFixed(2)} m, RMSE ${Math.sqrt(mean(res2.map((v) => v * v))).toFixed(2)} m, |err| p50 ${Math.abs(q(0.5)).toFixed(2)}, p5..p95 ${q(0.05).toFixed(2)}..${q(0.95).toFixed(2)}, share |err| > 1 m: ${((res2.filter((v) => Math.abs(v) > 1).length / res2.length) * 100).toFixed(1)}%`);
say(`worst 40 m cells (count of 2.5 m samples off by > 1 m, mean error there):`);
for (const b of [...bins.values()].sort((a, c) => c.n - a.n).slice(0, 12)) say(`  ${(b.x / b.n).toFixed(0)}, ${(b.z / b.n).toFixed(0)}: ${b.n} samples, mean ${(b.s / b.n).toFixed(2)} m`);
// water surfaces vs the lidar water return (median of 3DEP inside the pond, 2 m in from the bank)
for (let k = 0; k < CAMPUS.areas.length; k++) {
  const a = CAMPUS.areas[k];
  if (a.kind !== "water") continue;
  const [x0, z0, x1, z1] = box(a.poly), v = [];
  for (let z = z0; z <= z1; z += 2) for (let x = x0; x <= x1; x += 2) if (pip(x, z, a.poly)) v.push(demAt(x, z));
  if (v.length < 20) continue;
  v.sort((p, q3) => p - q3);
  say(`water ${a.name || "(unnamed)"} at ${((x0 + x1) / 2).toFixed(0)}, ${((z0 + z1) / 2).toFixed(0)}: game surface ${(CAMPUS_EXTRA.waterY[k] + e0).toFixed(2)} m, 3DEP ${v[Math.floor(v.length / 2)].toFixed(2)} m`);
}
// hillshades (2.5 m lattice, sun from the north-west at 45 deg, x3 vertical exaggeration): game and 3DEP side by side
{
  const shade = (f) => {
    const im = Buffer.alloc(EC * ER);
    for (let j = 1; j < ER - 1; j++) for (let i = 1; i < EC - 1; i++) {
      const x = Bd.minX + i * 2.5, z = Bd.minZ + j * 2.5, gx = ((f(x + 2.5, z) - f(x - 2.5, z)) / 5) * 3, gz = ((f(x, z + 2.5) - f(x, z - 2.5)) / 5) * 3;
      const n = Math.hypot(gx, gz, 1), l = (-gx * -0.5 + -gz * -0.5 + 0.707) / n / 1.0;
      im[j * EC + i] = Math.max(0, Math.min(255, 40 + l * 215));
    }
    return sharp(im, { raw: { width: EC, height: ER, channels: 1 } }).png().toBuffer();
  };
  const lab = (t) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${EC}" height="40"><rect width="${EC}" height="40" fill="#000b"/><text x="12" y="28" font-family="Arial" font-size="24" fill="#fff">${t}</text></svg>`);
  await sharp({ create: { width: EC * 2 + 10, height: ER, channels: 3, background: "#222" } }).composite([{ input: await shade(gameAt), left: 0, top: 0 }, { input: await shade(demAt), left: EC + 10, top: 0 }, { input: lab(`game terrain (${TAG}), hillshade x3`), left: 0, top: 0 }, { input: lab("USGS 3DEP 1 m lidar bare earth, hillshade x3"), left: EC + 10, top: 0 }]).png().toFile(`${OUT}/hillshade.png`);
}
// profiles
const PROF = [
  ["Cedar Hill: Euclid at Adelbert to SRV (Fribley)", [60, 40], [450, 330]],
  ["Mather Quad (Haydn) to Case Quad (Adelbert Hall)", [39, -510], [-16, -85]],
  ["Wade Lagoon west bank to Severance", [-330, -230], [-105, -265]],
  ["Elephant Steps: Ambler Park up to Cedar Ave", [240, 600], [300, 480]],
  ["KSL to Euclid to Strosacker", [-127, -369], [52, 68]],
  ["Uptown: Euclid to Mayfield", [227, -589], [336, -704]],
];
say(`\n# profiles (every 10 m: game / 3DEP, m above sea level)`);
for (const [name, a, b] of PROF) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), N = Math.max(2, Math.round(L / 10));
  const rows = [];
  let worst = 0;
  for (let k = 0; k <= N; k++) {
    const x = a[0] + ((b[0] - a[0]) * k) / N, z = a[1] + ((b[1] - a[1]) * k) / N, g = gameAt(x, z), d = demAt(x, z);
    rows.push(`${g.toFixed(1)}/${d.toFixed(1)}${inBld(x, z) ? "b" : ""}`);
    if (!inBld(x, z)) worst = Math.max(worst, Math.abs(g - d));
  }
  say(`${name} (${L.toFixed(0)} m): rise game ${(gameAt(...b) - gameAt(...a)).toFixed(1)} m, 3DEP ${(demAt(...b) - demAt(...a)).toFixed(1)} m, worst open-ground err ${worst.toFixed(1)} m\n  ${rows.join(" ")}`);
}
// ---------------------------------------------------------------------------------------------
// 4. Footprints vs Cuyahoga County 2023 building footprints (photogrammetric roof outlines)
{
  const FP = JSON.parse(readFileSync(FOOTPRINTS, "utf8")).features;
  const toXZ = ([lo, la]) => [(lo - O.lon) * MX, -(la - O.lat) * MZ];
  const W = Bd.maxX - Bd.minX, Hh = Bd.maxZ - Bd.minZ;
  // scanline fill (even-odd over all rings) at 1 m, writing id+1
  const fillRings = (A, rings, id) => {
    let z0 = 1e9, z1 = -1e9;
    for (const r of rings) for (const p of r) { z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
    for (let j = Math.max(0, Math.floor(z0 - Bd.minZ)); j < Math.min(Hh, Math.ceil(z1 - Bd.minZ)); j++) {
      const z = Bd.minZ + j + 0.5, xs = [];
      for (const r of rings) for (let i = 0, k = r.length - 1; i < r.length; k = i++) { const [xi, zi] = r[i], [xk, zk] = r[k]; if (zi > z !== zk > z) xs.push(xi + ((z - zi) * (xk - xi)) / (zk - zi)); }
      xs.sort((a, b) => a - b);
      for (let q2 = 0; q2 + 1 < xs.length; q2 += 2) for (let i = Math.max(0, Math.ceil(xs[q2] - Bd.minX - 0.5)); i < Math.min(W, Math.floor(xs[q2 + 1] - Bd.minX - 0.5) + 1); i++) A[j * W + i] = id + 1;
    }
  };
  const OSMm = new Int32Array(W * Hh), CTm = new Int32Array(W * Hh);
  CAMPUS.buildings.forEach((b, k) => fillRings(OSMm, [b.poly, ...(b.holes || [])], k));
  const cty = [];
  for (const f of FP) {
    const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
    for (const p of polys) { const rings = p.map((r) => r.map(toXZ)); cty.push({ rings, h: f.properties.height, id: f.properties.objectid }); }
  }
  cty.forEach((c, k) => fillRings(CTm, c.rings, k));
  const oA = new Float64Array(CAMPUS.buildings.length), oIn = new Float64Array(CAMPUS.buildings.length), cA = new Float64Array(cty.length), cIn = new Float64Array(cty.length);
  const pair = new Map(); // "o,c" -> shared cells
  for (let q2 = 0; q2 < OSMm.length; q2++) {
    const o = OSMm[q2] - 1, c = CTm[q2] - 1;
    if (o >= 0) { oA[o]++; if (c >= 0) oIn[o]++; }
    if (c >= 0) { cA[c]++; if (o >= 0) { cIn[c]++; const k = o * 100000 + c; pair.set(k, (pair.get(k) || 0) + 1); } }
  }
  let inter = 0, uni = 0;
  for (let q2 = 0; q2 < OSMm.length; q2++) { const a = OSMm[q2] > 0, b = CTm[q2] > 0; if (a && b) inter++; if (a || b) uni++; }
  say(`\n# building footprints vs Cuyahoga County 2023 footprints (${cty.length} county polygons in the map)`);
  say(`map-wide building cover: OSM ${(oA.reduce((a, b) => a + b) / 1e4).toFixed(1)} ha, county ${(cA.reduce((a, b) => a + b) / 1e4).toFixed(1)} ha, IoU ${(inter / uni).toFixed(3)}`);
  // matched pairs: OSM building whose cells are >= 60% inside one county polygon and vice versa -> centroid offset
  const cen = (M, id) => null; void cen;
  const offs = [];
  const sum = new Map();
  for (let q2 = 0; q2 < OSMm.length; q2++) {
    const o = OSMm[q2] - 1, c = CTm[q2] - 1;
    if (o < 0 && c < 0) continue;
    const x = Bd.minX + (q2 % W) + 0.5, z = Bd.minZ + Math.floor(q2 / W) + 0.5;
    if (o >= 0) { const s = sum.get("o" + o) || [0, 0, 0]; s[0] += x; s[1] += z; s[2]++; sum.set("o" + o, s); }
    if (c >= 0) { const s = sum.get("c" + c) || [0, 0, 0]; s[0] += x; s[1] += z; s[2]++; sum.set("c" + c, s); }
  }
  for (const [k, n] of pair) {
    const o = Math.floor(k / 100000), c = k % 100000;
    if (n / oA[o] < 0.6 || n / cA[c] < 0.6 || oA[o] < 80) continue;
    const so = sum.get("o" + o), sc = sum.get("c" + c);
    offs.push({ o, c, dx: sc[0] / sc[2] - so[0] / so[2], dz: sc[1] / sc[2] - so[1] / so[2], ratio: oA[o] / cA[c], iou: n / (oA[o] + cA[c] - n) });
  }
  const mdx = mean(offs.map((p) => p.dx)), mdz = mean(offs.map((p) => p.dz)), med = (a) => { const s = a.slice().sort((p, q3) => p - q3); return s[Math.floor(s.length / 2)]; };
  say(`${offs.length} one-to-one matches: county minus OSM centroid mean ${mdx.toFixed(2)}, ${mdz.toFixed(2)} m (median ${med(offs.map((p) => p.dx)).toFixed(2)}, ${med(offs.map((p) => p.dz)).toFixed(2)}), RMS ${Math.sqrt(mean(offs.map((p) => p.dx ** 2 + p.dz ** 2))).toFixed(2)} m; area ratio OSM/county median ${med(offs.map((p) => p.ratio)).toFixed(3)}, IoU median ${med(offs.map((p) => p.iou)).toFixed(3)}`);
  // misses: county polygons >= 150 m2 with < 25% OSM cover; extras: OSM buildings >= 150 m2 with < 25% county cover
  const miss = cty.map((c, k) => ({ k, a: cA[k], f: cIn[k] / (cA[k] || 1), h: c.h, s: sum.get("c" + k) })).filter((m) => m.a >= 150 && m.f < 0.25).sort((a, b) => b.a - a.a);
  const extra = CAMPUS.buildings.map((b, k) => ({ b, a: oA[k], f: oIn[k] / (oA[k] || 1), s: sum.get("o" + k) })).filter((m) => m.a >= 150 && m.f < 0.25).sort((a, b) => b.a - a.a);
  const bad = offs.filter((p) => Math.hypot(p.dx, p.dz) > 3 || p.ratio < 0.7 || p.ratio > 1.4).sort((a, b) => Math.hypot(b.dx, b.dz) - Math.hypot(a.dx, a.dz));
  // heights: the county height field is US feet (roof height above ground); compare for matched pairs
  const hd = offs.map((p) => ({ p, b: CAMPUS.buildings[p.o], hc: cty[p.c].h * 0.3048 })).filter((r) => r.hc > 2 && r.b.height > 0);
  const dh = hd.map((r) => r.b.height - r.hc);
  say(`heights (game - county, ${hd.length} matched): median ${med(dh).toFixed(1)} m, mean |d| ${mean(dh.map(Math.abs)).toFixed(1)} m; |d| > 5 m: ${dh.filter((d) => Math.abs(d) > 5).length}`);
  for (const r of hd.filter((r) => r.b.name).sort((a, c) => Math.abs(c.b.height - c.hc) - Math.abs(a.b.height - a.hc)).slice(0, 15)) say(`  ${r.b.id} ${r.b.name}: game ${r.b.height.toFixed(1)} m, county ${r.hc.toFixed(1)} m`);
  say(`county buildings missing from the map (>= 150 m2, < 25% covered): ${miss.length}, ${(miss.reduce((s, m) => s + m.a, 0) / 1e4).toFixed(2)} ha`);
  for (const m of miss.slice(0, 40)) say(`  missing ${m.a.toFixed(0)} m2 h ${(m.h || 0).toFixed(1)} m at ${(m.s[0] / m.s[2]).toFixed(0)}, ${(m.s[1] / m.s[2]).toFixed(0)}  (county ${cty[m.k].id})`);
  say(`map buildings not in the county data (>= 150 m2, < 25% covered): ${extra.length}`);
  for (const m of extra.slice(0, 30)) say(`  extra ${m.a.toFixed(0)} m2 ${m.b.id} ${m.b.name || ""} at ${(m.s[0] / m.s[2]).toFixed(0)}, ${(m.s[1] / m.s[2]).toFixed(0)}`);
  say(`matched but off by > 3 m or area ratio outside 0.7..1.4: ${bad.length}`);
  for (const p of bad.slice(0, 30)) { const b = CAMPUS.buildings[p.o], s = sum.get("o" + p.o); say(`  ${b.id} ${b.name || ""} at ${(s[0] / s[2]).toFixed(0)}, ${(s[1] / s[2]).toFixed(0)}: offset ${p.dx.toFixed(1)}, ${p.dz.toFixed(1)} m, area ratio ${p.ratio.toFixed(2)}, IoU ${p.iou.toFixed(2)}`); }
  // footprint diff image: green = both, red = OSM only, blue = county only
  const im = Buffer.alloc(W * Hh * 3, 255);
  for (let q2 = 0; q2 < OSMm.length; q2++) { const a = OSMm[q2] > 0, b = CTm[q2] > 0; if (a && b) { im[q2 * 3] = 90; im[q2 * 3 + 1] = 170; im[q2 * 3 + 2] = 90; } else if (a) { im[q2 * 3] = 230; im[q2 * 3 + 1] = 40; im[q2 * 3 + 2] = 40; } else if (b) { im[q2 * 3] = 40; im[q2 * 3 + 1] = 80; im[q2 * 3 + 2] = 230; } }
  await sharp(im, { raw: { width: W, height: Hh, channels: 3 } }).png().toFile(`${OUT}/footprints-diff.png`);
  COUNTY = cty;
  mkdirSync(`${OUT}/fp`, { recursive: true });
  for (const m of miss.slice(0, 12)) await overlay(`missing ${cty[m.k].id} ${m.a.toFixed(0)} m2`, m.s[0] / m.s[2], m.s[1] / m.s[2], 70, 0.25, `${OUT}/fp/miss-${cty[m.k].id}.png`);
  for (const p of bad.slice(0, 12)) { const s = sum.get("o" + p.o); await overlay(`${CAMPUS.buildings[p.o].id} ${CAMPUS.buildings[p.o].name || ""}`, s[0] / s[2], s[1] / s[2], 90, 0.3, `${OUT}/fp/bad-${CAMPUS.buildings[p.o].id}.png`); }
  for (const m of extra.slice(0, 10)) await overlay(`extra ${m.b.id} ${m.b.name || ""}`, m.s[0] / m.s[2], m.s[1] / m.s[2], 70, 0.25, `${OUT}/fp/extra-${m.b.id}.png`);
  writeFileSync(`${OUT}/footprints.json`, JSON.stringify({ miss: miss.map((m) => ({ id: cty[m.k].id, a: m.a, h: m.h, x: m.s[0] / m.s[2], z: m.s[1] / m.s[2], ring: cty[m.k].rings[0] })), extra: extra.map((m) => ({ id: m.b.id, a: m.a })), bad: bad.map((p) => ({ id: CAMPUS.buildings[p.o].id, ...p })) }));
}

writeFileSync(`${OUT}/report.md`, log.join("\n") + "\n");
console.log(`\nwrote ${OUT}/report.md`);
void DEM;
