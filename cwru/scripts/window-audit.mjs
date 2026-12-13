// Checks every window without a browser: builds the campus and every room in node and compares the glass.
// usage: node scripts/window-audit.mjs [--only=Name] [--list] [--all]   (DBG=1 prints each pair it fails)
// Outside (glass-openings.ts reads the glass off the built geometry):
//   doubled   two panes of glass on top of each other (within 3 cm, overlapping)
//   zfight    a window or clear glass laid flat on a printed wall (within 6 mm): both have the polygon offset, so they
//             flicker. Glass with a plain trim in its plane only counts (trims=): the offset puts the trim in front.
// Inside (every room, built as interiors.ts builds it):
//   wall      a window outside with plain wall inside where the room's wall is the facade (not a door)
//   window    a window or glass wall inside where the facade outside is wall
//   covered   a pane inside with a picture, board or another pane over it
// Glass specs (data/glass-specs.ts; --specs lists the named buildings still on type defaults, --parts the parts placed nowhere):
//   spec      an entry with a value out of range, or an id that is no building
//   unspec    glass that does not read its building's spec: a built glass mesh without aRoom or the glass shader
//             (buildings-glass.ts), or a see-through glass material in a file that takes no spec (cars and the RTA
//             shelter's panels are no building's: NOT_BUILDING)
//   match     a room's glass (curtain frames and mullions, the window uniforms interiors-view.ts sets) that differs
//             from the outside's spec texture for that wall (tint, frame, mullion, pane grid)
// Prints how many rooms stand on the facade, how many windows they share with the outside, and the FAILs.
import { spawnSync } from "node:child_process";
import { registerHooks } from "node:module";
import { existsSync, readdirSync, readFileSync } from "node:fs";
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
const { pointIn } = await import(G + "buildings-shape.ts");
const { createBuildings } = await import(G + "buildings.ts");
const O = await import(G + "glass-openings.ts");
const IB = await import(G + "interiors-build.ts");
const GS = await import(G + "data/glass-specs.ts");
const PK = await import(G + "glass-spec-pack.ts");
const IV = await import(G + "interiors-view.ts");
const THREE = await import("three");

const terrain = createTerrain(CAMPUS, 1);
const world = { data: CAMPUS, heightAt: (x, z) => terrain.at(x, z), surfaceAt: () => "grass", collide: () => false, addColliders() {}, zoneAt: () => null };
const order = [null];
const begin = RoomBook.prototype.begin;
RoomBook.prototype.begin = function (b, w) { order.push(b); return begin.call(this, b, w); };
let doors = [];
const rd = RoomBook.prototype.doors;
RoomBook.prototype.doors = function (list) { doors = list; return rd.call(this, list); };
const solid = []; // geometry with no glass in it (the see-through entrance glass is glass)
const build = Geo.prototype.build;
Geo.prototype.build = function (rooms) { if (!rooms && !new Error().stack.includes("finishQuadGlass")) solid.push({ p: this.p, n: this.n, rm: this.rm }); return build.call(this, rooms); };
console.warn = () => {};
const added = [];
for (const s of createBuildings({ add(o) { added.push(o); }, remove() {} }, world, "high"));

const only = process.argv.find((a) => a.startsWith("--only="))?.slice(7)?.toLowerCase();
const pick = (b) => !only || (b.name ?? b.id).toLowerCase().includes(only);
const fails = [];
const fail = (b, kind, msg) => fails.push(`${kind.padEnd(8)}${b.name ?? "(no name)"} ${b.id}: ${msg}`);
const at = (q, a) => [q.s * q.nx - q.nz * a, q.s * q.nz + q.nx * a].map((v) => v.toFixed(1)).join(",");

// ---- glass specs: every value in range, every id a building ----
const ids = new Set(CAMPUS.buildings.map((b) => b.id));
const hexOk = (v) => Number.isInteger(v) && v >= 0 && v <= 0xffffff;
const inR = (v, a, b) => typeof v === "number" && v >= a && v <= b;
function specBad(s, part) {
  const bad = [];
  if (!part && !(typeof s.src === "string" && s.src.length > 3)) bad.push("src");
  if (s.kind !== undefined && !PK.KINDS.includes(s.kind)) bad.push("kind " + s.kind);
  for (const k of ["tint", "frame", "spandrel"]) if (s[k] !== undefined && !hexOk(s[k])) bad.push(k);
  for (const k of ["reflect", "clarity"]) if (s[k] !== undefined && !inR(s[k], 0, 1)) bad.push(k);
  if (s.mullion !== undefined && !inR(s.mullion, 0.01, 0.6)) bad.push("mullion");
  if (s.pane && !(inR(s.pane.w ?? 1, 0.08, 8) && inR(s.pane.h ?? 1, 0.08, 8))) bad.push("pane");
  const w = s.window;
  // spacing 0: the one window of its kind; sills up to 10 m: clerestories and lunettes
  if (w && !(inR(w.w, 0.2, 14) && inR(w.sill, 0, 10) && inR(w.head, w.sill + 0.2, 16) && (w.spacing === 0 || inR(w.spacing, w.w * 0.9, 40)))) bad.push("window");
  if (s.pattern !== undefined && !PK.PATTERNS.includes(s.pattern)) bad.push("pattern");
  if (s.behind !== undefined && !PK.BEHINDS.includes(s.behind)) bad.push("behind");
  if (!part) {
    for (const k of ["kind", "tint", "reflect", "clarity", "frame", "mullion", "pane"]) if (s[k] === undefined) bad.push("no " + k);
    for (const p of s.parts ?? []) for (const x of specBad(p.spec ?? {}, true)) bad.push("part '" + String(p.where).slice(0, 30) + "' " + x);
  }
  return bad;
}
let specN = 0;
for (const [id, s] of [...Object.entries(GS.GLASS_SPECS), ...Object.entries(GS.GLASS_DEFAULTS).map(([k, v]) => ["default:" + k, v])]) {
  const nb = { id, name: id.startsWith("default:") ? id : (CAMPUS.buildings.find((b) => b.id === id)?.name ?? "(no building)") };
  if (!id.startsWith("default:") && !ids.has(id)) fail(nb, "spec", "no building has this id");
  const bad = specBad(s, false);
  if (bad.length) fail(nb, "spec", bad.join(", "));
  specN++;
}
const named = CAMPUS.buildings.filter((b) => b.name), listed = named.filter((b) => GS.GLASS_SPECS[b.id]);
console.log(`glass specs: ${specN} checked; ${listed.length} of ${named.length} named buildings listed from photos, ${named.length - listed.length} on type defaults`);
if (process.argv.includes("--specs")) for (const b of named) if (!GS.GLASS_SPECS[b.id]) console.log("  default " + GS.glassDefault(b).padEnd(10) + " " + b.name + " " + b.id);
// where each part sits (glass-spec-pack partPlace): a face, the ground storey, the storeys over it, or nowhere (--parts lists those)
const placed = { face: 0, ground: 0, upper: 0, none: [] };
for (const [id, sp] of Object.entries(GS.GLASS_SPECS))
  for (const p of sp.parts ?? []) {
    const k = PK.partPlace(p.where);
    if (k) placed[k]++;
    else placed.none.push((CAMPUS.buildings.find((b) => b.id === id)?.name ?? id) + ": " + p.where);
  }
console.log(`glass parts: ${placed.face} on a face, ${placed.ground} on the ground storey, ${placed.upper} over it, ${placed.none.length} drawn with the main spec (a named bay, stair, wing or street side)`);
if (process.argv.includes("--parts")) for (const x of placed.none) console.log("  unplaced " + x);
// ---- every glass takes its building's spec ----
// (a printed facade, bld-glass among them, reads it in the kit's own shader through glassFacade: aRoom is enough)
const { FACADES } = await import(G + "buildings-kit.ts");
let glassMeshes = 0;
for (const o of added)
  o.traverse((m) => {
    if (!m.isMesh || !(/glass/i.test(m.name) || /^bld-(near-)?(dark|window)$/.test(m.name))) return;
    glassMeshes++;
    const fac = FACADES.includes(m.name.replace(/^bld-(near-)?/, ""));
    const progs = [m.material].flat().map((mt) => mt.customProgramCacheKey?.() ?? "");
    if (!m.geometry.getAttribute("aRoom") || !(fac || progs.every((k) => k.startsWith("cwru-glass")))) fail({ name: m.name, id: "mesh" }, "unspec", "glass that does not read its building's spec (aRoom + buildings-glass.ts)");
  });
const NOT_BUILDING = { "life-cars-model.ts": "car windows", "world-rail.ts": "the RTA shelters' back panels" };
const SRC = fileURLToPath(new URL(G, import.meta.url));
let glassFiles = 0;
for (const f of readdirSync(SRC)) {
  if (!f.endsWith(".ts") || NOT_BUILDING[f]) continue;
  const src = readFileSync(SRC + f, "utf8");
  if (!src.split("\n").some((l) => /transparent:\s*true/.test(l) && /glass/i.test(l))) continue;
  glassFiles++;
  if (f !== "buildings-glass.ts" && !/from "\.\/(data\/glass-specs|glass-spec-pack|buildings-glass)"/.test(src)) fail({ name: f, id: "source" }, "unspec", "a see-through glass material in a file that reads no glass spec");
}
console.log(`glass meshes: ${glassMeshes} built glass meshes and ${glassFiles} files with see-through glass checked against the spec (not a building's: ${Object.values(NOT_BUILDING).join(", ")})`);
let matched = 0;
// the outside's numbers (spec texture rows 0-4) for a building's wall facing (nx, nz), ground storey (the rooms are)
function outside(i, nx, nz) {
  let k = PK.slotFor(i, nx, nz);
  const T = PK.specTable();
  const px = (s, r) => { const o = ((Math.floor(s / 1024) * PK.SPEC_ROWS + r) * T.w + (s % 1024)) * 4; return [...T.data.subarray(o, o + 4)]; };
  const g = px(k, 5);
  if (g[0] >= 0) k = g[0];
  return [0, 1, 2, 3, 4].map((r) => px(k, r));
}
const near = (a, b, e = 2e-3) => a.every((v, j) => Math.abs(v - b[j]) < e);

// ---- outside ----
// solid vertical triangles by building, as [nx, nz, s, a0, a1, y0, y1]
const flat = new Map();
for (const { p, n, rm } of solid)
  for (let v = 0; v + 2 < rm.length; v += 3) {
    const b = order[rm[v]];
    if (!b || !pick(b) || Math.abs(n[v * 3 + 1]) > 0.3) continue;
    let nx = n[v * 3], nz = n[v * 3 + 2];
    const l = Math.hypot(nx, nz);
    nx /= l; nz /= l;
    let a0 = Infinity, a1 = -Infinity, y0 = Infinity, y1 = -Infinity, s = 0;
    for (let j = 0; j < 3; j++) {
      const x = p[(v + j) * 3], y = p[(v + j) * 3 + 1], z = p[(v + j) * 3 + 2], a = -x * nz + z * nx;
      a0 = Math.min(a0, a); a1 = Math.max(a1, a); y0 = Math.min(y0, y); y1 = Math.max(y1, y); s += (x * nx + z * nz) / 3;
    }
    let L = flat.get(b);
    if (!L) flat.set(b, (L = []));
    L.push([nx, nz, s, a0, a1, y0, y1]);
  }
const lap = (a0, a1, b0, b1) => Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));
let panes = 0, trims = 0;
for (const b of CAMPUS.buildings) {
  if (!pick(b)) continue;
  // glass below the ground, facing into the building (the back of a glazed box set in the wall) or edge on
  // (the side of one, 26 cm deep, hidden in the jamb) is no window
  const P = O.panesOf(b.id).filter((q) => {
    const m = (q.a0 + q.a1) / 2, x = q.s * q.nx - q.nz * m, z = q.s * q.nz + q.nx * m;
    return q.a1 - q.a0 >= 0.3 && q.y1 > world.heightAt(x, z) + 0.2 && !pointIn(b.poly, b.holes, x + q.nx * 0.3, z + q.nz * 0.3);
  });
  panes += P.length;
  let dbl = 0, zf = 0, dAt = "", zAt = "";
  const W = O.wallsOf(b.id);
  for (let i = 0; i < P.length; i++) {
    const q = P[i];
    for (let j = i + 1; j < P.length; j++) {
      const r = P[j];
      if (q.nx * r.nx + q.nz * r.nz < 0.995 || Math.abs(q.s - r.s) > 0.03) continue;
      // the same window twice, or two kinds of glass over each other (pieces of one arched head share a corner, so
      // glass of one kind only counts when the boxes match)
      const same = Math.abs(q.a0 - r.a0) < 0.03 && Math.abs(q.a1 - r.a1) < 0.03 && Math.abs(q.y0 - r.y0) < 0.03 && Math.abs(q.y1 - r.y1) < 0.03;
      if (!same && (q.src === r.src || lap(q.a0, q.a1, r.a0, r.a1) * lap(q.y0, q.y1, r.y0, r.y1) < 0.04)) continue;
      dbl++;
      dAt ||= `${at(q, q.a0)} y ${q.y0.toFixed(1)} (${q.src}/${r.src})`;
      if (process.env.DBG) console.log("  d", JSON.stringify(q), JSON.stringify(r));
    }
    for (const t of flat.get(b) ?? []) {
      if (q.nx * t[0] + q.nz * t[1] < 0.995 || Math.abs(q.s - t[2]) > 0.006) continue;
      if (lap(q.a0, q.a1, t[3], t[4]) < 0.04 || lap(q.y0, q.y1, t[5], t[6]) < 0.04) continue;
      trims++;
      break;
    }
    if (q.src !== O.Src.Facade)
      for (const t of W) {
        if (q.nx * t[0] + q.nz * t[1] < 0.995 || Math.abs(q.s - t[2]) > 0.006) continue;
        if (lap(q.a0, q.a1, t[3], t[4]) < 0.1 || lap(q.y0, q.y1, t[5], t[6]) < 0.1) continue;
        zf++;
      zAt ||= `${at(q, q.a0)} y ${q.y0.toFixed(1)}`;
      if (process.env.DBG) console.log("  z", JSON.stringify(q), JSON.stringify(t));
      break;
    }
  }
  if (dbl) fail(b, "doubled", `${dbl} pane(s) on top of another, first at ${dAt}`);
  if (zf) fail(b, "zfight", `${zf} pane(s) flat on a printed wall, first at ${zAt}`);
}

// ---- inside: places as interiors.ts makes them ----
const byId = new Map(CAMPUS.buildings.map((b) => [b.id, b]));
const places = new Map();
for (const d of doors) {
  const b = d.bid ? byId.get(d.bid) : undefined;
  if (!b) continue;
  let p = places.get(b.id);
  if (!p) places.set(b.id, (p = { b, doors: [], out: [] }));
  p.doors.push({ d, fx: d.x - d.nx * 0.5, fz: d.z - d.nz * 0.5, yaw: Math.atan2(-d.nx, -d.nz) });
}
let rooms = 0, ruled = 0, shared = 0, past = 0, dark = 0;
for (const p of places.values()) {
  if (!pick(p.b)) continue;
  const m = p.doors.findIndex((D) => D.d.main);
  if (m > 0) p.doors.unshift(...p.doors.splice(m, 1));
  const D = p.doors[0], d = D.d, b = p.b;
  let ins = 0;
  for (let t = 0; t <= 20; t += 0.5)
    if (pointIn(b.poly, b.holes, D.fx - d.nx * t, D.fz - d.nz * t) && pointIn(b.poly, b.holes, D.fx - d.nx * (t + 2), D.fz - d.nz * (t + 2))) { ins = t; break; }
  const ox = D.fx - d.nx * ins, oz = D.fz - d.nz * ins, yaw = D.yaw, c = Math.cos(yaw), sn = Math.sin(yaw);
  p.doors.forEach((q, k) => {
    const rx = q.fx - ox, rz = q.fz - oz;
    p.out.push(k === 0 ? { x: 0, z: 0, nx: 0, nz: -1, kind: d.kind } : { x: rx * c - rz * sn, z: rx * sn + rz * c, nx: q.d.nx * c - q.d.nz * sn, nz: q.d.nx * sn + q.d.nz * c, kind: q.d.kind });
  });
  const theme = IB.themeFor(b), rect = IB.rectFor(b, ox, oz, yaw, theme);
  const glaze = O.glazeFor(b, ox, oz, yaw, d.y);
  let it;
  try { it = IB.buildInterior(b, theme, rect, p.out, glaze); } catch (e) { fail(b, "build", String(e).slice(0, 120)); continue; }
  rooms++;
  // the room's glass against the outside's: curtain frames and mullions per wall, the window uniforms for the room
  {
    const bi = order.indexOf(b), co = Math.cos(yaw), si = Math.sin(yaw);
    const NWd = (dir) => { const L = dir === 0 ? [0, -1] : dir === 1 ? [0, 1] : dir === 2 ? [-1, 0] : [1, 0]; return [L[0] * co + L[1] * si, -L[0] * si + L[1] * co]; };
    const lin = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
    const f3 = (a) => a.map((v) => v.toFixed(3)).join(",");
    let bad = "";
    if (bi > 0) {
      for (const g of it.glassLog ?? []) {
        const o = outside(bi, ...NWd(g.dir));
        if (!near(lin(g.frame), o[1].slice(0, 3)) || Math.abs(g.mullion - o[1][3]) > 1e-3 || Math.abs(g.step - o[2][0]) > 1e-3 || Math.abs(g.rowH - o[2][1]) > 1e-3)
          bad ||= `wall ${g.dir} curtain ${g.frame} ${g.mullion} ${g.step}x${g.rowH}, outside frame ${f3(o[1])} grid ${o[2][0]}x${o[2][1]}`;
      }
      IV.setInteriorGlass(it.glassSpec);
      const u = IV.interiorGlassNow(), o = outside(bi, ...NWd(0));
      const t = o[0].slice(0, 3), m = Math.max(...t, 0.02), pat = o[2][3], k = (0.3 + 0.7 * o[2][2]) * (pat > 1.5 && pat < 2.5 ? 0.25 : pat > 0.5 && pat < 1.5 ? 0.7 : 1);
      const tr = t.map((v) => (1 + (v / m - 1) * 0.55) * k); // gTrans() in buildings-glass.ts
      const ut = [u.tint.r, u.tint.g, u.tint.b];
      if (!near([u.frame.r, u.frame.g, u.frame.b], o[1].slice(0, 3)) || !near([u.grid.x, u.grid.y, u.grid.z], [o[2][0], o[2][1], o[1][3]]) || !near(ut, tr))
        bad ||= `windows: frame ${u.frame.getHexString()} grid ${u.grid.x}x${u.grid.y}/${u.grid.z} tint ${f3(ut)}, outside ${f3(o[1])} ${o[2][0]}x${o[2][1]} tint ${f3(tr)}`;
      if (bad) fail(b, "match", bad);
      else matched++;
    }
  }
  const walls = [[0, 0, it.x0, it.x1], [1, it.d, it.x0, it.x1], [2, it.x0, 0, it.d], [3, it.x1, 0, it.d]];
  const plane = (bit, dir, c) => bit.dir === dir && Math.abs(bit.c - c) < 0.3;
  const door = (bit) => bit.k === "view" && bit.y < 0.1; // a door's glass: the doors' business, not the windows'
  const doors = it.bits.filter(door);
  for (const [dir, cc, lo, hi] of walls) {
    const want = glaze(dir, cc, lo, hi, it.H);
    if (!want) { past++; continue; }
    if (!it.rule[dir]) { fail(b, "rule", `wall ${dir} is on the facade but the room did not take its glass`); continue; }
    ruled++;
    const has = it.glass.filter((g) => g.dir === dir);
    const doorAt = p.out.filter((o) => Math.abs((dir < 2 ? o.z : o.x) - cc) < 0.9).map((o) => (dir < 2 ? o.x : o.z));
    for (const g of want) {
      if (has.some((h) => Math.abs(h.a0 - g.a0) < 0.05 && Math.abs(h.a1 - g.a1) < 0.05 && Math.abs(h.y0 - g.y0) < 0.05)) { shared++; continue; }
      if (g.y0 < 2.4 && doorAt.some((x) => x > g.a0 - 1.5 && x < g.a1 + 1.5)) continue;
      if (it.bits.some((o) => o.k === "art" && plane(o, dir, cc) && lap(o.a - o.w / 2, o.a + o.w / 2, g.a0, g.a1) > 0.02 && lap(o.y, o.y + o.h, g.y0, g.y1) > 0.02)) continue; // stained glass of the plan's own
      if (g.y0 < 2.8 && doors.some((o) => plane(o, dir, cc) && o.a - o.w / 2 - 0.3 < g.a1 && g.a0 < o.a + o.w / 2 + 0.3)) continue;
      fail(b, "wall", `wall ${dir}: window outside at a ${g.a0.toFixed(1)}..${g.a1.toFixed(1)} y ${g.y0.toFixed(1)}, plain wall inside`);
    }
    // every room on an outer wall gets a window when the building has windows on that side. Outer, on its own terms:
    // somewhere along it the outside is within 8 m (the room box is not the building). The wall is cut into rooms by
    // the full-height partitions that meet it.
    const co = Math.cos(yaw), si = Math.sin(yaw), WP = (lx, lz) => [ox + lx * co + lz * si, oz - lx * si + lz * co];
    const NL = dir === 0 ? [0, -1] : dir === 1 ? [0, 1] : dir === 2 ? [-1, 0] : [1, 0], NW = [NL[0] * co + NL[1] * si, -NL[0] * si + NL[1] * co];
    let outer = false;
    for (let t = lo + 0.5; t < hi - 0.25 && !outer; t += 1) {
      const [px, pz] = dir < 2 ? WP(t, cc) : WP(cc, t);
      if (!pointIn(b.poly, b.holes, px - NW[0] * 0.8, pz - NW[1] * 0.8)) continue; // past the footprint
      for (let k = 0.5; k <= 8 && !outer; k += 0.5) outer = !pointIn(b.poly, b.holes, px + NW[0] * k, pz + NW[1] * k);
    }
    const lit = O.panesOf(b.id).some((q) => q.nx * NW[0] + q.nz * NW[1] > 0.9 && q.y1 - q.y0 > 0.6);
    if (want.length || (outer && lit)) {
      const ax = dir < 2 ? 0 : 1, cuts = [lo, hi];
      for (const q of it.boxes) {
        const [t0, t1, n0, n1] = ax === 0 ? [q.x0, q.x1, q.z0, q.z1] : [q.z0, q.z1, q.x0, q.x1];
        if (t1 - t0 > 0.3 || n1 - n0 < 1 || q.y0 > 0.1 || q.y1 < Math.min(2.3, it.H - 0.3)) continue;
        if ((dir % 2 === 0 ? n0 - cc : cc - n1) > 0.35 || (dir % 2 === 0 ? n0 - cc : cc - n1) < -0.35) continue;
        cuts.push((t0 + t1) / 2);
      }
      cuts.sort((p, q) => p - q);
      for (let i = 0; i + 1 < cuts.length; i++) {
        const u0 = cuts[i], u1 = cuts[i + 1];
        if (u1 - u0 < 3) continue; // a corridor, its end, a closet, a stair alcove: a room is wider
        if (has.some((h) => Math.min(h.a1, u1) - Math.max(h.a0, u0) > 0.3)) continue;
        if (it.bits.some((o) => plane(o, dir, cc) && (o.k === "window" || o.k === "view" || o.k === "glass" || o.k === "art") && Math.min(o.a + o.w / 2, u1) - Math.max(o.a - o.w / 2, u0) > 0.3 && o.h > 0.4)) continue; // its own window, glass door or stained glass
        if (p.out.some((o) => Math.abs((dir < 2 ? o.z : o.x) - cc) < 0.9 && (dir < 2 ? o.x : o.z) > u0 - 0.5 && (dir < 2 ? o.x : o.z) < u1 + 0.5)) continue; // the way in
        dark++;
        fail(b, "dark", `wall ${dir}: the room at a ${u0.toFixed(1)}..${u1.toFixed(1)} has no window, the building has some on this side`);
      }
    }
    for (const bit of it.bits) {
      if (!plane(bit, dir, cc) || door(bit) || (bit.k !== "window" && bit.k !== "view" && bit.k !== "glass")) continue;
      if (has.some((h) => h.a0 < bit.a + bit.w / 2 - 0.02 && bit.a - bit.w / 2 < h.a1 - 0.02 && h.y0 < bit.y + bit.h - 0.02 && bit.y < h.y1 - 0.02)) continue;
      if (bit.y < 2.6 && doorAt.some((x) => Math.abs(x - bit.a) < bit.w / 2 + 0.2)) continue; // a glass door
      fail(b, "window", `wall ${dir}: ${bit.k} inside at a ${bit.a.toFixed(1)} y ${bit.y.toFixed(1)}, wall outside`);
    }
  }
  // nothing hung over a pane
  const glassy = it.bits.filter((x) => (x.k === "window" || x.k === "view") && !door(x));
  for (const g of glassy)
    for (const o of it.bits) {
      if (o === g || door(o) || o.dir !== g.dir || Math.abs(o.c - g.c) > 0.08 || (o.k === "view" && g.k === "view") || (o.k === "window" && g.k === "window")) continue;
      if (lap(g.a - g.w / 2, g.a + g.w / 2, o.a - o.w / 2, o.a + o.w / 2) * lap(g.y, g.y + g.h, o.y, o.y + o.h) < 0.05) continue;
      fail(b, "covered", `${o.k} over a ${g.k} at a ${g.a.toFixed(1)} y ${g.y.toFixed(1)} (wall ${g.dir})`);
      break;
    }
  if (process.argv.includes("--list")) console.log(`  ${b.name ?? b.id}: ${it.theme} ${rect.x0.toFixed(0)}..${rect.x1.toFixed(0)} x ${rect.d.toFixed(0)}, walls ruled ${it.rule.map(Number).join("")}, ${it.glass.length} windows`);
  it.dispose();
}
console.log(`glass: ${matched} rooms match the outside's spec (tint, frame, mullion, pane grid)`);
console.log(`${panes} panes outside (trims=${trims}); ${rooms} rooms, ${ruled} walls on the facade (${past} past the footprint), ${shared} windows shared with the outside.`);
const kinds = {};
for (const f of fails) kinds[f.slice(0, 8).trim()] = (kinds[f.slice(0, 8).trim()] ?? 0) + 1;
const shown = {};
for (const f of fails) { const k = f.slice(0, 8).trim(); if ((shown[k] = (shown[k] ?? 0) + 1) <= (process.argv.includes("--all") ? 1e9 : 8)) console.log("FAIL", f); }
console.log(fails.length ? `${fails.length} FAIL ${JSON.stringify(kinds)}` : "PASS");
process.exit(fails.length ? 1 : 0);
