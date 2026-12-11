// Builds src/game/data/doors.ts: where the real entrances are, per building.
// Run: node scripts/build-doors.mjs      (after build-campus.mjs; network results are cached in scripts/.cache)
// Sources, best first:
//  1. scripts/campus-doors.mjs  hand-checked facts for the named CWRU buildings (photos, Street View, floor plans)
//  2. CWRU's own campus map (map.case.edu, Concept3D map 2244), layer "Accessible Building Entrances"
//  3. OpenStreetMap entrance=* / door=* nodes (people walked the campus and mapped ~430 of them here)
//  4. OpenStreetMap footways that end at a wall
// Each point is moved onto the nearest outside wall of its building. Buildings without any evidence are left out:
// the game picks a door for those from the paths around them (game/doors.ts).
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createJiti } from "jiti";
import { metersPerDeg } from "./campus-geo.mjs";
import { overpass } from "./campus-net.mjs";
import { ADA, HAND, KINDS } from "./campus-doors.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const { CAMPUS } = await createJiti(join(HERE, "x.mjs")).import(join(HERE, "..", "src", "game", "data", "campus.ts"));
const OUT = join(HERE, "..", "src", "game", "data", "doors.ts");
const M = metersPerDeg(CAMPUS.origin.lat);
export const xz = (lat, lon) => [(lon - CAMPUS.origin.lon) * M.lon, -(lat - CAMPUS.origin.lat) * M.lat];
export const ll = (x, z) => [CAMPUS.origin.lat - z / M.lat, CAMPUS.origin.lon + x / M.lon];
const BOX = { s: 41.4952, n: 41.5178, w: -81.6175, e: -81.5948 };
const F = `${BOX.s},${BOX.w},${BOX.n},${BOX.e}`;

export const osm = await overpass(`[out:json][timeout:120];(node["entrance"](${F});node["door"](${F}););out body;way["highway"~"^(footway|path|steps|pedestrian|cycleway)$"](${F});out body geom;`);
const ada = () => ADA.map(([lat, lon, name]) => ({ lat, lon, name }));

// ---- footprints: outward wall edges ----
const area2 = (p) => { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return a / 2; };
const pip = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > z !== p[j][1] > z && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
const B = CAMPUS.buildings.map((b) => {
  const outer = area2(b.poly) >= 0 ? b.poly : b.poly.slice().reverse();
  const edges = [];
  for (const ring of [outer, ...(b.holes ?? []).map((h) => (area2(h) <= 0 ? h : h.slice().reverse()))])
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i], q = ring[(i + 1) % ring.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (l > 0.3) edges.push({ a: p, d: [(q[0] - p[0]) / l, (q[1] - p[1]) / l], l, hole: ring !== outer });
    }
  const xs = outer.map((p) => p[0]), zs = outer.map((p) => p[1]);
  return { b, outer, edges, area: Math.abs(area2(outer)), x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
});
export const byId = new Map(B.map((q) => [q.b.id, q]));
const inBuilding = (q, x, z) => x >= q.x0 && x <= q.x1 && z >= q.z0 && z <= q.z1 && pip(q.outer, x, z) && !(q.b.holes ?? []).some((h) => pip(h, x, z));
const solid = (x, z, but) => B.find((q) => q !== but && !q.b.minHeight && x >= q.x0 - 1 && x <= q.x1 + 1 && z >= q.z0 - 1 && z <= q.z1 + 1 && inBuilding(q, x, z));
/** Nearest outside wall point of building q to (x, z). dir: preferred outward direction (hand entries). */
export function snap(q, x, z, maxD, dir) {
  let best = null;
  for (const e of q.edges) {
    if (e.l < 1.2) continue;
    const pad = Math.min(0.8, e.l / 2);
    const t = Math.max(pad, Math.min(e.l - pad, (x - e.a[0]) * e.d[0] + (z - e.a[1]) * e.d[1]));
    const px = e.a[0] + e.d[0] * t, pz = e.a[1] + e.d[1] * t, nx = e.d[1], nz = -e.d[0];
    let d = Math.hypot(px - x, pz - z);
    if (dir && nx * dir[0] + nz * dir[1] < 0.5) d += 8;
    // a wall against another building is an inside door
    if (solid(px + nx * 1.1, pz + nz * 1.1, q)) d += 5;
    if (inBuilding(q, px + nx * 0.6, pz + nz * 0.6)) d += 5;
    if (d < maxD && (!best || d < best.d - 1e-6)) best = { d, x: px, z: pz, nx, nz, l: e.l, t };
  }
  return best;
}

const doors = new Map(); // id -> [{ x, z, nx, nz, main, acc, exit, src, kind, w, rise, score }]
const add = (id, s, o) => {
  let l = doors.get(id);
  if (!l) doors.set(id, (l = []));
  const near = l.find((d) => Math.hypot(d.x - s.x, d.z - s.z) < (o.merge ?? 2.6) && d.nx * s.nx + d.nz * s.nz > 0.2);
  if (near) {
    near.main ||= o.main;
    near.acc ||= o.acc;
    if (o.name && !near.name) near.name = o.name;
    if (!near.src.includes(o.src)) near.src += "+" + o.src;
    return near;
  }
  const d = { x: s.x, z: s.z, nx: s.nx, nz: s.nz, score: 0, ...o };
  l.push(d);
  return d;
};
const usable = (q) => !HAND[q.b.id]?.skip && !q.b.minHeight && q.b.kind !== "garage" && q.area > 12;

// ---- 1. hand-checked
for (const [id, h] of Object.entries(HAND)) {
  const q = byId.get(id);
  if (!q) { console.warn("hand entry for an unknown building", id); continue; }
  for (const d of h.doors ?? []) {
    const s = d.free ? { x: d.x, z: d.z, nx: d.dir[0], nz: d.dir[1] } : snap(q, d.x, d.z, 12, d.dir);
    if (!s) { console.warn("hand door off the wall", id, q.b.name, d.x, d.z); continue; }
    if (d.dir && s.nx * d.dir[0] + s.nz * d.dir[1] < 0.5) console.warn("hand door faces another way", id, q.b.name, d, s);
    add(id, s, { main: !!d.main, acc: !!d.acc, src: "hand", kind: d.kind, w: d.w, rise: d.rise, exit: !!d.exit, free: d.free, merge: 1 });
  }
}
// ---- 2. the campus map's accessible entrances
const strays = [];
for (const a of ada()) {
  const [x, z] = xz(a.lat, a.lon);
  let best = null;
  for (const q of B) {
    if (!usable(q) || x < q.x0 - 9 || x > q.x1 + 9 || z < q.z0 - 9 || z > q.z1 + 9) continue;
    const s = snap(q, x, z, 9);
    if (s && (!best || s.d < best.s.d)) best = { q, s };
  }
  a.x = x; a.z = z;
  if (best) a.q = best.q, a.s = best.s;
  else strays.push(a.name);
}
// ---- 3. OSM entrances
export const ents = [];
for (const n of osm.elements) {
  if (n.type !== "node" || !n.tags || !(n.tags.entrance || n.tags.door)) continue;
  if (/^home$/.test(n.tags.entrance ?? "")) n.tags.entrance = "yes";
  const [x, z] = xz(n.lat, n.lon);
  let best = null;
  for (const q of B) {
    if (!usable(q) || x < q.x0 - 4 || x > q.x1 + 4 || z < q.z0 - 4 || z > q.z1 + 4) continue;
    const s = snap(q, x, z, 4);
    if (s && (!best || s.d < best.s.d)) best = { q, s };
  }
  ents.push({ x, z, tags: n.tags, id: n.id, q: best?.q, s: best?.s });
  if (!best || HAND[best.q.b.id]?.only) continue;
  if ((HAND[best.q.b.id]?.drop ?? []).some(([a, b]) => Math.hypot(best.s.x - a, best.s.z - b) < 3)) continue;
  add(best.q.b.id, best.s, { main: /^main$/.test(n.tags.entrance ?? ""), acc: n.tags.wheelchair === "yes", exit: /^(exit|emergency)$/.test(n.tags.entrance ?? ""), src: "osm" });
}
// the campus map points sit a few metres off: match each to the mapped door it means, else add it
for (const a of ada()) {
  const m = { ...a };
  const [x, z] = xz(a.lat, a.lon);
  let best = null;
  for (const q of B) {
    if (!usable(q) || x < q.x0 - 9 || x > q.x1 + 9 || z < q.z0 - 9 || z > q.z1 + 9) continue;
    const s = snap(q, x, z, 9);
    if (s && (!best || s.d < best.s.d)) best = { q, s };
  }
  if (!best) continue;
  const id = best.q.b.id;
  let near = null;
  for (const d of doors.get(id) ?? []) {
    const dd = Math.hypot(d.x - x, d.z - z);
    if (dd < 11 && (!near || dd < near.dd)) near = { d, dd };
  }
  if (near) {
    near.d.acc = true;
    near.d.score += 2;
    if (!near.d.src.includes("map")) near.d.src += "+map";
    near.d.name ??= m.name;
  } else if (!HAND[id]?.only && !(HAND[id]?.drop ?? []).some(([u, v]) => Math.hypot(best.s.x - u, best.s.z - v) < 1.5)) add(id, best.s, { main: false, acc: true, src: "map", name: m.name }).score += 2;
}
// ---- 4. footways that end at a wall
const ends = [];
for (const w of osm.elements) {
  if (w.type !== "way" || !w.geometry) continue;
  const t = w.tags ?? {};
  if (/^(yes|building_passage)$/.test(t.tunnel ?? "") || t.indoor === "yes" || t.highway === "corridor" || (t.level && t.level !== "0") || t.layer < 0) continue;
  for (const p of [w.geometry[0], w.geometry.at(-1)]) ends.push([...xz(p.lat, p.lon), w]);
}
for (const [x, z] of ends)
  for (const q of B) {
    if (!usable(q) || x < q.x0 - 2 || x > q.x1 + 2 || z < q.z0 - 2 || z > q.z1 + 2) continue;
    const s = snap(q, x, z, 1.6);
    if (!s) continue;
    const l = doors.get(q.b.id);
    const near = l?.find((d) => Math.hypot(d.x - s.x, d.z - s.z) < 3);
    if (near) { near.score += 1; if (!near.src.includes("path")) near.src += "+path"; }
    // where people mapped the entrances, a path end alone is not one
    else if (!l?.some((d) => /hand|osm|map/.test(d.src))) add(q.b.id, s, { main: false, src: "path", merge: 4 }).score += 1;
  }

// ---- main door, kinds, widths
const WOOD = new Set(["gothic", "stone", "georgian", "greystone"]), big = (q) => q.area > 350;
for (const [id, l] of doors) {
  const q = byId.get(id), b = q.b;
  for (const d of l) {
    // a door nobody can stand in front of is an inside door
    d.bad = !d.free && [0.8, 1.6].some((t) => solid(d.x + d.nx * t, d.z + d.nz * t, q));
  }
  const good = l.filter((d) => !d.bad || d.src.includes("hand"));
  if (!good.length) { doors.delete(id); continue; }
  const mains = good.filter((d) => d.main);
  // one main door: the hand pick, else OSM's, else the accessible one with the most evidence, else the one by a path
  const rank = (d) => (d.main ? 20 : 0) + (d.src.includes("hand") ? 10 : 0) + (d.acc ? 3 : 0) + d.score * 1 - (d.exit ? 20 : 0) + (/Quad|Main/.test(d.name ?? "") ? 2 : 0);
  good.sort((a, c) => rank(c) - rank(a));
  good.forEach((d, i) => {
    const m = i === 0;
    d.first = m;
    const st = b.style ?? "";
    const wood = WOOD.has(st) || b.kind === "house" || (b.kind === "church") || (!st && b.kind === "stone");
    d.kind ??= d.exit ? "steel" : wood ? (m && big(q) ? "wood2" : "wood1") : m || d.acc || mains.includes(d) ? (big(q) ? "glass2" : "glass1") : "glass1";
    d.w ??= { glass2: 2.2, wood2: 2.0, glass1: 1.1, wood1: 1.1, steel: 1.0, revolving: 3.0, glass4: 4.2 }[d.kind] ?? 2;
  });
  doors.set(id, good);
}

const kids = [...doors.keys()].sort((a, c) => (byId.get(a).b.name ?? "~").localeCompare(byId.get(c).b.name ?? "~"));
let n = 0;
const r1 = (v) => Math.round(v * 10) / 10 + 0;
const skipped = Object.entries(HAND).filter(([, h]) => h.skip).map(([id]) => `  ${JSON.stringify(id)}: [], // ${byId.get(id)?.b.name ?? ""} (nothing to walk into)`);
const rows = kids.map((id) => {
  const l = doors.get(id);
  n += l.length;
  const cells = l.map((d) => {
    const deg = Math.round((Math.atan2(d.nx, -d.nz) * 180) / Math.PI); // compass bearing it faces (0 = -z = north)
    const k = KINDS.indexOf(d.kind);
    if (k < 0) throw new Error("unknown door kind " + d.kind);
    const fl = (d.acc ? 1 : 0) | (d.exit ? 2 : 0) | (d.free ? 4 : 0);
    return `[${r1(d.x)},${r1(d.z)},${(deg + 360) % 360},${r1(d.w)},${k},${fl}${d.rise ? "," + d.rise : ""}]`;
  });
  const b = byId.get(id).b;
  return `  ${JSON.stringify(id)}: [${cells.join(",")}],${b.name ? ` // ${b.name} (${[...new Set(l.map((d) => d.src))].join(", ")})` : ""}`;
});
writeFileSync(
  OUT,
  `// GENERATED by scripts/build-doors.mjs. Do not edit by hand: fix scripts/campus-doors.mjs and rerun.
// Every real entrance we know of, per building id; the first one is the main door. Sources: hand-checked photos and
// Street View (memory/cwru-doors.md), CWRU's campus map (accessible entrances), © OpenStreetMap contributors (ODbL).
// [x, z, compass bearing the door faces (0 = north = -z, 90 = east = +x), width m, index into DOOR_KINDS,
//  flags (1 accessible, 2 exit only, 4 not on the footprint wall), floor height above the ground in front (m)?]

export const DOOR_KINDS = ${JSON.stringify(KINDS)} as const;
export type DoorKind = (typeof DOOR_KINDS)[number];
export type DoorRow = readonly number[];

export const DOORS: Record<string, readonly DoorRow[]> = {
${[...skipped, ...rows].join("\n")}
};
`.replace(/\r?\n/g, "\r\n"),
);
console.log(`${n} doors on ${kids.length} buildings; campus-map points with no building: ${strays.join(", ") || "none"}`);
console.log(`OSM entrances not on a building: ${ents.filter((e) => !e.q).length}`);
const list = { doors: [...doors].flatMap(([id, l]) => l.map((d) => ({ id, name: byId.get(id).b.name ?? "", x: d.x, z: d.z, nx: d.nx, nz: d.nz, main: d.first, acc: !!d.acc, src: d.src, kind: d.kind, mapName: d.name ?? "" }))) };
writeFileSync(join(HERE, ".cache", "doors-debug.json"), JSON.stringify(list));
