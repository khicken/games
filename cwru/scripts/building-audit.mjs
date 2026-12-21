// Checks every building without a browser: builds them all in node and looks at the triangles.
// usage: node scripts/building-audit.mjs [--list] [--only=Name]
// FAILs on: numbers that aren't numbers, flat (zero-area) triangles in bulk, walls that don't reach the ground,
// buildings floating or buried, geometry far from its own footprint, windows off a wall or on top of each other, a
// pieces hanging in the air (not touching anything that reaches the ground), a data row whose footprint is gone, more meshes (draw calls) than the budget below.
// Then lists the named buildings that are still only a generic box (no landmark, no row in building-specs.ts).
import { spawnSync } from "node:child_process";
import { registerHooks } from "node:module";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

if (!process.execArgv.includes("--experimental-transform-types")) {
  const r = spawnSync(process.execPath, ["--experimental-transform-types", "--no-warnings", fileURLToPath(import.meta.url), ...process.argv.slice(2)], { stdio: "inherit" });
  process.exit(r.status ?? 1);
}
const MAX_MESHES = 90; // own meshes: one per material, plus the few with their own texture
const MAX_TRIS = 1_500_000;

// ---- what the game modules expect of a browser ----
registerHooks({
  resolve(spec, ctx, next) {
    if (spec.startsWith(".") && ctx.parentURL && !/\.\w+$/.test(spec)) {
      const u = new URL(spec + ".ts", ctx.parentURL);
      if (existsSync(u)) return next(u.href, ctx);
      const i = new URL(spec + "/index.ts", ctx.parentURL);
      if (existsSync(i)) return next(i.href, ctx);
    }
    return next(spec, ctx);
  },
});
const ctx2d = () => new Proxy({}, {
  get: (_, p) => p === "getImageData" || p === "createImageData" ? (x, y, w, h) => ({ data: new Uint8ClampedArray((w ?? x) * (h ?? y) * 4), width: w ?? x, height: h ?? y })
    : p === "measureText" ? (t) => ({ width: String(t).length * 10 })
    : /^create.*Gradient$/.test(String(p)) ? () => ({ addColorStop() {} }) : () => undefined,
  set: () => true,
});
const canvas = () => { const c = { width: 1, height: 1, style: {}, getContext: () => (c.ctx ??= Object.assign(ctx2d(), {})), addEventListener() {} }; return c; };
globalThis.document = { createElement: canvas, createElementNS: canvas, documentElement: {} };
globalThis.window ??= globalThis;
globalThis.getComputedStyle = () => ({ getPropertyValue: () => "" });

const G = "../src/game/";
const { CAMPUS } = await import(G + "data/campus.ts");
const { createTerrain } = await import(G + "world-geom.ts");
const { Geo } = await import(G + "buildings-geo.ts");
const { RoomBook } = await import(G + "buildings-glass.ts");
const shape = await import(G + "buildings-shape.ts");
const { createBuildings } = await import(G + "buildings.ts");
const { NORTH2 } = await import(G + "landmarks-north2.ts");
const { QUAD_HALLS } = await import(G + "landmarks-quad-list.ts");
const { HERO } = await import(G + "landmarks.ts");
const { south2 } = await import(G + "landmarks-south2.ts");
const { SPECS } = await import(G + "building-specs.ts");
const { specLog } = await import(G + "building-from-spec.ts");

const terrain = createTerrain(CAMPUS, 1);
const world = { data: CAMPUS, heightAt: (x, z) => terrain.at(x, z), surfaceAt: () => "grass", collide: () => false, addColliders() {}, zoneAt: () => null };

// ---- build, keeping every triangle and whose it is ----
const order = [null]; // room id -> building
const begin = RoomBook.prototype.begin;
RoomBook.prototype.begin = function (b, w) { order.push(b); return begin.call(this, b, w); };
const parts = [];
const build = Geo.prototype.build;
Geo.prototype.build = function (rooms) { parts.push({ p: this.p, n: this.n, rm: this.rm }); return build.call(this, rooms); };
const warns = [];
console.warn = (...a) => warns.push(a.map(String).join(" "));
let group;
for (const s of createBuildings({ add() {}, remove() {} }, world, "high")) group = s ?? group;

const fails = [];
const fail = (b, msg) => fails.push(`${b ? `${b.name ?? "(no name)"} ${b.id}` : "all"}: ${msg}`);
for (const w of warns) fail(null, w);

const per = new Map(); // building -> flat triangle list [x,y,z x3]
let tris = 0;
for (const { p, rm } of parts)
  for (let i = 0, t = 0; i < p.length; i += 9, t += 3) {
    tris++;
    const b = order[rm[t]];
    let a = per.get(b);
    if (!a) per.set(b, (a = []));
    for (let j = 0; j < 9; j++) a.push(p[i + j]);
  }

const only = process.argv.find((a) => a.startsWith("--only="))?.slice(7);
const H = world.heightAt;
const heroIds = new Set(CAMPUS.buildings.filter((b) => b.landmark && HERO.has(b.landmark)).map((b) => b.id));
const hand = (b) => !!(NORTH2[b.id] ?? QUAD_HALLS[b.id]) || heroIds.has(b.id);
/** Pieces (triangles joined by shared corners), grouped when their boxes touch: a group that never comes down to the
 *  ground is hanging in the air. Returns what is wrong, or "". */
function floating(t) {
  const key = (i) => `${Math.round(t[i] * 200)},${Math.round(t[i + 1] * 200)},${Math.round(t[i + 2] * 200)}`;
  const n = t.length / 9, up = new Int32Array(n).map((_, i) => i);
  const find = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  const join = (a, c) => { a = find(a); c = find(c); if (a !== c) up[a] = c; };
  const seen = new Map();
  for (let q = 0; q < n; q++) for (let j = 0; j < 9; j += 3) { const k = key(q * 9 + j), o = seen.get(k); if (o === undefined) seen.set(k, q); else join(q, o); }
  const box = new Map(); // piece -> [x0,y0,z0,x1,y1,z1]
  for (let q = 0; q < n; q++) {
    const r = find(q); let B = box.get(r);
    if (!B) box.set(r, (B = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]));
    for (let j = 0; j < 9; j += 3) for (let a = 0; a < 3; a++) { const v = t[q * 9 + j + a]; if (v < B[a]) B[a] = v; if (v > B[a + 3]) B[a + 3] = v; }
  }
  // pieces whose boxes touch (5 cm) belong together; a grid of 4 m cells keeps this quick
  const ids = [...box.keys()], P = ids.map((r) => box.get(r)), cell = new Map(), pad = 0.05;
  const gu = new Int32Array(P.length).map((_, i) => i), gf = (i) => { while (gu[i] !== i) i = gu[i] = gu[gu[i]]; return i; };
  P.forEach((B, i) => {
    for (let x = Math.floor((B[0] - pad) / 4); x <= Math.floor((B[3] + pad) / 4); x++) for (let z = Math.floor((B[2] - pad) / 4); z <= Math.floor((B[5] + pad) / 4); z++) {
      const k = x * 100003 + z, l = cell.get(k);
      if (!l) { cell.set(k, [i]); continue; }
      for (const j of l) {
        const C = P[j];
        if (B[0] - pad <= C[3] && C[0] - pad <= B[3] && B[1] - pad <= C[4] && C[1] - pad <= B[4] && B[2] - pad <= C[5] && C[2] - pad <= B[5]) { const a = gf(i), c = gf(j); if (a !== c) gu[a] = c; }
      }
      l.push(i);
    }
  });
  const grounded = new Set(), groups = new Map();
  P.forEach((B, i) => {
    const g = gf(i);
    let G = groups.get(g); if (!G) groups.set(g, (G = { lo: Infinity, at: null, n: 0 }));
    G.n++;
    const ground = Math.max(H(B[0], B[2]), H(B[3], B[5]), H((B[0] + B[3]) / 2, (B[2] + B[5]) / 2));
    if (B[1] < ground + 0.6) grounded.add(g);
    if (B[1] - ground < G.lo) { G.lo = B[1] - ground; G.at = [(B[0] + B[3]) / 2, (B[2] + B[5]) / 2]; }
  });
  // ...and is more than half a metre from anything that does (a bay or panel set just proud of its wall is fine)
  const gap = (B, C) => Math.hypot(Math.max(0, B[0] - C[3], C[0] - B[3]), Math.max(0, B[1] - C[4], C[1] - B[4]), Math.max(0, B[2] - C[5], C[2] - B[5]));
  const firm = P.filter((_, i) => grounded.has(gf(i)));
  const bad = [...groups].filter(([g, G]) => !grounded.has(g) && G.lo > 1.5 && P.every((B, i) => gf(i) !== g || firm.every((C) => gap(B, C) > 0.5)));
  if (process.env.DEBUGF) P.forEach((B, i) => { if (bad.some(([g]) => g === gf(i))) console.log(" ", B.map((v) => v.toFixed(2)).join(" ")); });
  if (!bad.length) return "";
  const w = bad.sort((a, c) => c[1].lo - a[1].lo)[0][1];
  return `${bad.length} piece(s) hanging in the air, the highest ${w.lo.toFixed(1)} m up at ${w.at.map((v) => v.toFixed(0))}`;
}
for (const [b, t] of per) {
  if (!b || (only && b.name !== only)) continue;
  let bad = 0, thin = 0, lo = Infinity, hi = -Infinity, far = 0;
  const bb = shape.bounds(b.poly);
  for (let i = 0; i < t.length; i += 9) {
    let nan = false;
    for (let j = 0; j < 9; j++) if (!Number.isFinite(t[i + j])) nan = true;
    if (nan) { bad++; continue; }
    const ux = t[i + 3] - t[i], uy = t[i + 4] - t[i + 1], uz = t[i + 5] - t[i + 2], vx = t[i + 6] - t[i], vy = t[i + 7] - t[i + 1], vz = t[i + 8] - t[i + 2];
    if (Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) < 2e-7) thin++;
    for (let j = 0; j < 9; j += 3) {
      const x = t[i + j], y = t[i + j + 1], z = t[i + j + 2];
      if (y < lo) lo = y;
      if (y > hi) hi = y;
      far = Math.max(far, bb.x0 - x, x - bb.x1, bb.z0 - z, z - bb.z1);
    }
  }
  if (bad) fail(b, `${bad} triangles with a bad number`);
  if (thin > 8 && thin > t.length / 9 * 0.02) fail(b, `${thin} flat triangles`);
  let gl = Infinity, gh = -Infinity;
  for (const [x, z] of b.poly) { const h = H(x, z); gl = Math.min(gl, h); gh = Math.max(gh, h); }
  if (!b.minHeight && lo > gh + 0.5) fail(b, `floats ${(lo - gh).toFixed(1)} m above the ground`);
  if (hi < gl + 1.5) fail(b, "is buried");
  if (far > 30) fail(b, `has geometry ${far.toFixed(0)} m outside its footprint`);
  const fl = b.minHeight ? "" : floating(t);
  if (fl) fail(b, fl);
  if (b.minHeight) continue;
  // walls reach the ground all the way round (hand-built fronts may step back from the mapped line: look wider)
  const ring = shape.clean(b.poly), reach = hand(b) || south2(b) ? 6 : 0.7;
  let gaps = 0, tot = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], c = ring[(i + 1) % ring.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]);
    if (L < 2) continue;
    for (const f of L > 12 ? [0.2, 0.5, 0.8] : [0.5]) {
      const x = a[0] + (c[0] - a[0]) * f, z = a[1] + (c[1] - a[1]) * f, g = H(x, z);
      tot++;
      let ok = false;
      for (let q = 0; q < t.length && !ok; q += 9) {
        const x0 = Math.min(t[q], t[q + 3], t[q + 6]), x1 = Math.max(t[q], t[q + 3], t[q + 6]), z0 = Math.min(t[q + 2], t[q + 5], t[q + 8]), z1 = Math.max(t[q + 2], t[q + 5], t[q + 8]);
        if (x < x0 - reach || x > x1 + reach || z < z0 - reach || z > z1 + reach) continue;
        const y0 = Math.min(t[q + 1], t[q + 4], t[q + 7]), y1 = Math.max(t[q + 1], t[q + 4], t[q + 7]);
        ok = y0 < g + 0.1 && y1 > g + 0.3;
      }
      if (!ok) gaps++;
    }
  }
  if (gaps && (gaps > tot * 0.25)) fail(b, `${gaps} of ${tot} wall spots don't reach the ground`);
}
for (const b of CAMPUS.buildings) if (!per.has(b) && !hand(b) && Math.abs(shape.signedArea(b.poly)) > 12) fail(b, "drew nothing");

// ---- data rows ----
const byId = new Map(CAMPUS.buildings.map((b) => [b.id, b]));
for (const id of Object.keys(SPECS)) if (!byId.has(id)) fail(null, `row ${id} (${SPECS[id].is}) has no footprint`);
for (const w of specLog) {
  const b = byId.get(w.id);
  for (const r of w.taken) if (r.x0 < -0.01 || r.x1 > w.L + 0.01) fail(b, "a window or sign hangs off its wall");
}
let meshes = 0;
group.traverse((o) => { if (o.isMesh || o.isPoints) meshes++; });
// near detail (nearKit) is drawn only round the camera: count the worst spot, not every square at once
const lod = group.userData.lod;
let lodNote = "";
if (lod?.cells.length) {
  const T = (m) => (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3;
  let all = 0, allM = 0, worst = { t: 0, m: 0, x: 0, z: 0 };
  for (const c of lod.cells) (c.t = c.meshes.reduce((a, m) => a + T(m), 0)), (all += c.t), (allM += c.meshes.length);
  const xs = lod.cells.map((c) => c.x0), zs = lod.cells.map((c) => c.z0);
  for (let x = Math.min(...xs); x <= Math.max(...xs) + lod.size; x += 25)
    for (let z = Math.min(...zs); z <= Math.max(...zs) + lod.size; z += 25) {
      let t = 0, m = 0;
      for (const c of lod.cells) {
        const dx = Math.max(c.x0 - x, 0, x - c.x0 - lod.size), dz = Math.max(c.z0 - z, 0, z - c.z0 - lod.size);
        if (Math.hypot(dx, dz) < lod.near + 15) (t += c.t), (m += c.meshes.length);
      }
      if (t > worst.t) worst = { t, m, x, z };
    }
  tris += worst.t - all;
  meshes += worst.m - allM;
  lodNote = ` Near detail: ${(all / 1000).toFixed(0)}k triangles in ${lod.cells.length} squares, at most ${(worst.t / 1000).toFixed(0)}k and ${worst.m} meshes at once (${worst.x},${worst.z}), counted that way.`;
}
if (meshes > MAX_MESHES) fail(null, `${meshes} meshes, budget ${MAX_MESHES}`);
if (tris > MAX_TRIS) fail(null, `${tris} triangles, budget ${MAX_TRIS}`);

// ---- what is still generic ----
const named = CAMPUS.buildings.filter((b) => b.name);
const left = named.filter((b) => !hand(b) && !south2(b) && !SPECS[b.id] && !b.style);
const styled = named.filter((b) => !hand(b) && !south2(b) && !SPECS[b.id] && b.style);
console.log(`${CAMPUS.buildings.length} buildings, ${named.length} named: ${named.filter((b) => hand(b) || south2(b)).length} hand-built, ${named.filter((b) => SPECS[b.id]).length} from rows, ${styled.length} styled only, ${left.length} plain. ${Object.keys(SPECS).length} rows. ${(tris / 1000).toFixed(0)}k triangles, ${meshes} meshes.${lodNote}`);
if (process.argv.includes("--list")) for (const b of [...styled, ...left]) console.log(`  ${b.style ? "styled" : "plain "}  ${b.name}  ${b.id}  ${Math.round(Math.abs(shape.signedArea(b.poly)))} m2  at ${b.poly[0].map(Math.round)}`);
if (process.argv.includes("--heavy")) for (const [b, t] of [...per].sort((x, y) => y[1].length - x[1].length).slice(0, 25)) console.log(`  ${(t.length / 9000).toFixed(1)}k  ${b?.name ?? b?.id ?? "shared"}`);
for (const f of fails.slice(0, 60)) console.log("FAIL", f);
console.log(fails.length ? `${fails.length} FAIL` : "PASS");
process.exit(fails.length ? 1 : 0);
