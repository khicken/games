// Checks every building without a browser: builds them all in node and looks at the triangles.
// usage: node scripts/building-audit.mjs [--list] [--only=Name]
// FAILs on: numbers that aren't numbers, flat (zero-area) triangles in bulk, walls that don't reach the ground,
// buildings floating or buried, geometry far from its own footprint, windows off a wall or on top of each other, a
// data row whose footprint is gone, more meshes (draw calls) than the budget below.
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
if (meshes > MAX_MESHES) fail(null, `${meshes} meshes, budget ${MAX_MESHES}`);
if (tris > MAX_TRIS) fail(null, `${tris} triangles, budget ${MAX_TRIS}`);

// ---- what is still generic ----
const named = CAMPUS.buildings.filter((b) => b.name);
const left = named.filter((b) => !hand(b) && !south2(b) && !SPECS[b.id] && !b.style);
const styled = named.filter((b) => !hand(b) && !south2(b) && !SPECS[b.id] && b.style);
console.log(`${CAMPUS.buildings.length} buildings, ${named.length} named: ${named.filter((b) => hand(b) || south2(b)).length} hand-built, ${named.filter((b) => SPECS[b.id]).length} from rows, ${styled.length} styled only, ${left.length} plain. ${Object.keys(SPECS).length} rows. ${(tris / 1000).toFixed(0)}k triangles, ${meshes} meshes.`);
if (process.argv.includes("--list")) for (const b of [...styled, ...left]) console.log(`  ${b.style ? "styled" : "plain "}  ${b.name}  ${b.id}  ${Math.round(Math.abs(shape.signedArea(b.poly)))} m2  at ${b.poly[0].map(Math.round)}`);
if (process.argv.includes("--heavy")) for (const [b, t] of [...per].sort((x, y) => y[1].length - x[1].length).slice(0, 25)) console.log(`  ${(t.length / 9000).toFixed(1)}k  ${b?.name ?? b?.id ?? "shared"}`);
for (const f of fails.slice(0, 60)) console.log("FAIL", f);
console.log(fails.length ? `${fails.length} FAIL` : "PASS");
process.exit(fails.length ? 1 : 0);
