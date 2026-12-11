// The walks as one surface. Each walk is buffered to its width, all walks of one material are united, and what may not
// be paved (carriageways, buildings, stair flights, model terraces) is cut off, all with Clipper (scripts/vendor/
// clipper.cjs: Angus Johnson's polygon library, JavaScript port 6.4.2, Boost licence). So the joint of two ways, however
// wide and at whatever angle, has no notch, no overlap and no seam. "Closing" (grow, then shrink by the same amount)
// also paves the slivers of grass up to 2 x CLOSE wide between a walk and the walk, street, drive, plaza or stair it meets.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const C = createRequire(import.meta.url)("./vendor/clipper.cjs");

const K = 1000; // Clipper works in whole millimetres
const CLOSE = 0.5, HOLE = 1.5, TILE = 64, BLOCK = 128, RIM = 8, WALL = 0.35, CURB = 0.33;
const { jtMiter, jtRound } = C.JoinType, { etOpenButt, etClosedPolygon } = C.EndType;
const NZ = C.PolyFillType.pftNonZero;
const pt = ([x, z]) => ({ X: Math.round(x * K), Y: Math.round(z * K) });
const ring = (r) => r.map(pt);

const area = (p) => Math.abs(C.Clipper.Area(p)) / K / K;
function op(type, subj, clip = []) {
  const c = new C.Clipper(), out = [];
  if (!subj.length) return [];
  c.AddPaths(subj, C.PolyType.ptSubject, true);
  if (clip.length) c.AddPaths(clip, C.PolyType.ptClip, true);
  c.Execute(type, out, NZ, NZ);
  return out;
}
const union = (a) => op(C.ClipType.ctUnion, a);
const minus = (a, b) => op(C.ClipType.ctDifference, a, b);
const grow = (a, d, jt = jtRound) => { const o = new C.ClipperOffset(2, 0.05 * K), s = []; o.AddPaths(a, jt, etClosedPolygon); o.Execute(s, d * K); return s; };
/** A polygon with its holes, wound the way a non-zero fill needs. */
const withHoles = (p, holes) => { const turn = (r, up) => (C.Clipper.Orientation(r) === up ? r : r.slice().reverse()); return [turn(ring(p), true), ...(holes || []).map((h) => turn(ring(h), false))]; };

/** The strip a path covers. pts with half-widths w = [left, right, ...] (Path.sides), or one width. */
function strip(pts, width, w) {
  if (!w) { const o = new C.ClipperOffset(2, 0.02 * K), s = []; o.AddPath(ring(pts), jtMiter, pts.length > 3 && pts[0][0] === pts.at(-1)[0] && pts[0][1] === pts.at(-1)[1] ? C.EndType.etClosedLine : etOpenButt); o.Execute(s, (width / 2) * K); return s; }
  const L = [], R = [];
  pts.forEach((p, i) => {
    const a = pts[Math.max(0, i - 1)], c = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, nx = -(c[1] - a[1]) / l, nz = (c[0] - a[0]) / l;
    const m = Math.hypot(p[0] - a[0], p[1] - a[1]), k = i && i < pts.length - 1 && m ? 1 / Math.max(0.6, Math.abs((-(p[1] - a[1]) * nx + (p[0] - a[0]) * nz) / m)) : 1;
    L.push([p[0] - nx * w[i * 2] * k, p[1] - nz * w[i * 2] * k]);
    R.push([p[0] + nx * w[i * 2 + 1] * k, p[1] + nz * w[i * 2 + 1] * k]);
  });
  // one quad per step, so a strip that folds over itself still fills
  const out = [];
  for (let i = 1; i < pts.length; i++) { const q = ring([L[i - 1], L[i], R[i], R[i - 1]]); out.push(C.Clipper.Orientation(q) ? q : q.reverse()); }
  return out;
}
const disc = ([x, z], r) => ring(Array.from({ length: 16 }, (_, i) => [x + Math.cos((i * Math.PI) / 8) * r, z + Math.sin((i * Math.PI) / 8) * r]));

/** Ways of one width that meet end to end are buffered as one line, so their joint is mitred. */
function chains(list) {
  const key = (q) => q[0].toFixed(1) + "," + q[1].toFixed(1), at = new Map(), gone = new Set(), out = [];
  for (const p of list) for (const e of [p.pts[0], p.pts.at(-1)]) (at.get(key(e)) || at.set(key(e), []).get(key(e))).push(p);
  for (const p of list) {
    if (gone.has(p)) continue;
    gone.add(p);
    let pts = p.pts.slice();
    for (const _ of [0, 1]) {
      for (;;) {
        const e = pts.at(-1), n = at.get(key(e)) || [], o = n.length === 2 ? n.find((q) => !gone.has(q)) : null;
        if (!o || o.width !== p.width) break;
        gone.add(o);
        pts.push(...(key(o.pts[0]) === key(e) ? o.pts.slice(1) : o.pts.slice(0, -1).reverse()));
      }
      pts.reverse();
    }
    out.push({ pts, width: p.width });
  }
  return out;
}

const isStreet = (p) => p.kind === "major" || p.kind === "road", isWalk = (p) => p.kind === "footway" || p.kind === "cycleway";
/** Laid on baked deck heights (a real bridge), or inside a skywalk: not part of the ground surface. */
const off = (p) => !!(p._f & 64) || (!!(p._f & 4) && !!p._y);
export const walkMaterial = (p) => (p._f & 1 ? "brick" : p.kind === "cycleway" && /^asphalt/.test(p._t?.surface || "") ? "asphalt" : "concrete");

/** paths, buildings, areas: the generator's. Returns { concrete, brick, asphalt, pavers } as lists of [outer, ...holes], in metres, cut into TILE squares. doors: [x, z, bearing it faces, width]. */
export function walkSurface({ paths, buildings, areas, bounds, solids, doors = [] }) {
  const walks = paths.filter((p) => isWalk(p) && !(p._f & 2) && !off(p)), M = { concrete: [], brick: [], asphalt: [], pavers: [] };
  // ---- buffer
  const ends = new Map();
  for (const p of walks) {
    if (p._f & 32) continue;
    const h = p.w ? (i) => Math.min(p.w[i * 2], p.w[i * 2 + 1]) : () => p.width / 2;
    for (const i of [0, p.pts.length - 1]) { const k = p.pts[i].map((v) => v.toFixed(1)).join(); (ends.get(k) || ends.set(k, []).get(k)).push([h(i), p.pts[i], walkMaterial(p)]); }
  }
  for (const m in M) {
    const mine = m === "pavers" ? [] : walks.filter((p) => walkMaterial(p) === m && !(p._f & 32));
    for (const c of chains(mine.filter((p) => !p.w))) M[m].push(...strip(c.pts, c.width));
    for (const p of mine) if (p.w) M[m].push(...strip(p.pts, 0, p.w));
  }
  for (const l of ends.values()) if (l.length > 1) { l.sort((a, b) => b[0] - a[0]); if (l[1][0] > 0.2) M[l[1][2]].push(disc(l[1][1], l[1][0])); }
  // ---- a walk that ends just short of a door reaches its sill
  const reach = (x, z) => walks.some((p) => Math.abs(p.pts[0][0] - x) < 250 && Math.abs(p.pts[0][1] - z) < 250 && p.pts.some((b, i) => {
    if (!i) return false;
    const a = p.pts[i - 1], dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
    return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) < (p.w ? Math.min(p.w[i * 2 - 2] + p.w[i * 2 - 1], p.w[i * 2] + p.w[i * 2 + 1]) / 2 : p.width / 2);
  }));
  for (const [x, z, b, w] of doors) {
    const nx = Math.sin((b * Math.PI) / 180), nz = -Math.cos((b * Math.PI) / 180);
    for (let d = 0.3; d <= 2.5; d += 0.2) if (reach(x + nx * d, z + nz * d)) { M.concrete.push(...strip([[x - nx * 0.3, z - nz * 0.3], [x + nx * (d + 0.2), z + nz * (d + 0.2)]], Math.max(1.4, (w || 1) + 0.4))); break; }
  }
  // ---- what is around them
  const carriage = union(paths.filter((p) => isStreet(p) && !off(p)).flatMap((p) => strip(p.pts, p.width, p.w)));
  const curbs = grow(carriage, CURB);
  const drives = paths.filter((p) => (p.kind === "service" || (isWalk(p) && p._f & 2)) && !off(p)).flatMap((p) => strip(p.pts, p.width, p.w));
  const flights = [], treads = [];
  for (const p of paths) if (p.kind === "steps") {
    flights.push(...strip(p.pts, p.width));
    const cut = trimEnds(p.pts, 0.5);
    if (cut) treads.push(...strip(cut, p.width - 0.2));
  }
  const of = (re) => areas.filter((a) => re.test(a.kind)).flatMap((a) => withHoles(a.poly, a.holes));
  // plazas, less the lawns and beds inside them (the ground is painted largest area first): the named ones and those
  // tagged so are laid in pavers, the rest is poured concrete (as on the 2026 aerial) and joins the walks
  const size = new Map(areas.map((a) => [a, ringArea(a.poly)]));
  for (const a of areas) if (a.kind === "plaza") {
    const inside = areas.filter((b) => b !== a && b.kind !== "plaza" && size.get(b) < size.get(a) && Math.abs(b.poly[0][0] - a.poly[0][0]) < 300 && Math.abs(b.poly[0][1] - a.poly[0][1]) < 300);
    M[a.name || /^(paving_stones|sett|cobblestone|bricks?)$/.test(a._t?.surface || "") ? "pavers" : "concrete"].push(...minus(withHoles(a.poly, a.holes), inside.flatMap((b) => withHoles(b.poly, b.holes))));
  }
  const lots = union(of(/^parking$/));
  const solid = union(buildings.filter((b) => !(b.minHeight >= 2.5)).flatMap((b) => withHoles(b.poly, b.holes)));
  const extra = solids.map((s) => ring(s)).map((r) => (C.Clipper.Orientation(r) ? r : r.reverse()));
  // ---- unite, close, cut, in blocks of BLOCK m (with RIM m of the neighbours, so the blocks agree along their edges)
  const out = { concrete: [], brick: [], asphalt: [], pavers: [] }, stat = { concrete: 0, brick: 0, asphalt: 0, pavers: 0 };
  const indoor = {};
  for (const m in M) indoor[m] = walks.filter((p) => p._f & 32 && walkMaterial(p) === m).flatMap((p) => strip(p.pts, p.width, p.w));
  const set = boxed({ ...Object.fromEntries(Object.entries(M).map(([m, l]) => [m, union(l)])), ...Object.fromEntries(Object.entries(indoor).map(([m, l]) => ["in-" + m, l])), carriage, curbs, drives: union(drives), flights, treads, lots, solid, walls: grow(solid, WALL), extra: union(extra), water: of(/^water$/) });
  for (let bx = bounds.minX; bx < bounds.maxX; bx += BLOCK) for (let bz = bounds.minZ; bz < bounds.maxZ; bz += BLOCK) {
    const r = block(set(bx - RIM, bz - RIM, bx + BLOCK + RIM, bz + BLOCK + RIM));
    for (const m in out) {
      const t = tiles(r[m], bx, bz, Math.min(bx + BLOCK, bounds.maxX), Math.min(bz + BLOCK, bounds.maxZ));
      out[m].push(...t);
      for (const p of t) for (const q of p) stat[m] += ringArea(q) * (q === p[0] ? 1 : -1);
    }
  }
  out.log = `walk surface: ${Object.entries(stat).map(([m, a]) => m + " " + Math.round(a) + " m2").join(", ")}; ${Object.values(out).flat().length} pieces, ${Object.values(out).flat(2).reduce((a, r) => a + r.length, 0)} points`;
  return out;
}
const ringArea = (r) => Math.abs(r.reduce((s, p, i) => s + p[0] * r[(i + 1) % r.length][1] - r[(i + 1) % r.length][0] * p[1], 0)) / 2;

/** Named polygon sets, with a function that gives each clipped to a box. */
function boxed(sets) {
  const cols = new Map(), clip = (l, x0, z0, x1, z1) => op(C.ClipType.ctIntersection, l, [ring([[x0, z0], [x1, z0], [x1, z1], [x0, z1]])]);
  return (x0, z0, x1, z1) => {
    const k = x0;
    if (!cols.has(k)) { cols.clear(); cols.set(k, Object.fromEntries(Object.entries(sets).map(([n, l]) => [n, clip(l, x0, -1e5, x1, 1e5)]))); }
    return Object.fromEntries(Object.entries(cols.get(k)).map(([n, l]) => [n, clip(l, x0, z0, x1, z1)]));
  };
}

function block(S) {
  const { carriage, curbs, drives, flights, treads, lots, solid, walls, extra, water } = S, M = { concrete: S.concrete, brick: S.brick, asphalt: S.asphalt, pavers: S.pavers };
  const all = union(Object.values(M).flat());
  // (a lawn strip along a curb may be narrow: only up to half as wide)
  const around = union([...all, ...drives, ...flights, ...lots]), edge = union([...all, ...curbs, ...drives]);
  let fill = minus(union([...grow(grow(around, CLOSE), -CLOSE), ...grow(grow(edge, CLOSE / 2), -CLOSE / 2)]), grow(union([...around, ...edge]), 0.01));
  fill = minus(fill, [...curbs, ...grow(solid, WALL), ...extra, ...treads, ...water]);
  fill = fill.filter((p) => area(p) > 0.02);
  // only the fills that touch a walk, in the material of the walk they touch
  const touch = (m) => { const near = grow(union(M[m]), 0.05), t = fill.filter((f) => C.Clipper.Orientation(f) && op(C.ClipType.ctIntersection, [f], near).length); fill = fill.filter((f) => !t.includes(f)); return t.flatMap((f) => grow([f], 0.03)); };
  for (const m of ["concrete", "brick", "pavers", "asphalt"]) M[m].push(...touch(m));
  const no = [...carriage, ...solid, ...extra, ...treads];
  const out = {};
  let over = [];
  for (const m of ["brick", "pavers", "concrete", "asphalt"]) {
    let s = minus(union(M[m]), [...no, ...grow(over, -0.03)]);
    // covered walks run under a roof, between walls: kept whole
    s = union([...s, ...S["in-" + m]]);
    // specks, and pinholes of grass
    s = union(s.filter((p) => area(p) > (C.Clipper.Orientation(p) ? 0.25 : HOLE)));
    s = s.map((p) => simplify(p, 0.03 * K)).filter((p) => p.length > 2);
    s = union(s);
    over = union([...over, ...s]);
    out[m] = s;
  }
  return out;
}

function trimEnds(pts, d) {
  let p = pts.slice();
  for (const _ of [0, 1]) {
    let left = d;
    while (p.length > 1) {
      const [a, b] = p, l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (l > left) { p[0] = [a[0] + ((b[0] - a[0]) * left) / l, a[1] + ((b[1] - a[1]) * left) / l]; break; }
      left -= l;
      p.shift();
    }
    if (p.length < 2) return null;
    p.reverse();
  }
  return p;
}
/** Douglas-Peucker on a ring. */
function simplify(r, tol) {
  if (r.length < 5) return r;
  let far = 0, fd = -1;
  r.forEach((p, i) => { const d = (p.X - r[0].X) ** 2 + (p.Y - r[0].Y) ** 2; if (d > fd) (fd = d), (far = i); });
  const run = (l) => {
    if (l.length < 3) return l;
    const a = l[0], b = l.at(-1), dx = b.X - a.X, dy = b.Y - a.Y, L = Math.hypot(dx, dy) || 1;
    let k = 0, m = tol;
    for (let i = 1; i < l.length - 1; i++) { const d = Math.abs((l[i].X - a.X) * dy - (l[i].Y - a.Y) * dx) / L; if (d > m) (m = d), (k = i); }
    return k ? [...run(l.slice(0, k + 1)).slice(0, -1), ...run(l.slice(k))] : [a, b];
  };
  return [...run(r.slice(0, far + 1)).slice(0, -1), ...run([...r.slice(far), r[0]]).slice(0, -1)];
}
/** Cut into squares (columns first, then rows), as [outer, ...holes] in metres. */
function tiles(s, x0, z0, x1, z1) {
  const out = [], back = (r) => r.map((p) => [p.X / K, p.Y / K]);
  const rect = (x0, z0, x1, z1) => [ring([[x0, z0], [x1, z0], [x1, z1], [x0, z1]])];
  for (let x = x0; x < x1; x += TILE) {
    const col = op(C.ClipType.ctIntersection, s, rect(x, z0, Math.min(x + TILE, x1), z1));
    if (col.length) for (let z = z0; z < z1; z += TILE) {
      const c = new C.Clipper(), t = new C.PolyTree();
      c.AddPaths(col, C.PolyType.ptSubject, true);
      c.AddPaths(rect(x, z, Math.min(x + TILE, x1), Math.min(z + TILE, z1)), C.PolyType.ptClip, true);
      c.Execute(C.ClipType.ctIntersection, t, NZ, NZ);
      for (const e of C.JS.PolyTreeToExPolygons(t)) if (area(e.outer) > 0.01) out.push([back(e.outer), ...e.holes.filter((h) => area(h) > 0.01).map(back)]);
    }
  }
  return out;
}

/** The source of src/game/data/walks.ts: rings in centimetres, first point then steps. */
export function packWalks(o) {
  const c = (v) => Math.round(v * 100), flat = (r) => r.flatMap(([x, z], i) => (i ? [c(x) - c(r[i - 1][0]), c(z) - c(r[i - 1][1])] : [c(x), c(z)]));
  const raw = JSON.stringify(Object.fromEntries(["concrete", "brick", "asphalt", "pavers"].map((m) => [m, o[m].map((p) => p.map(flat))])));
  return `// GENERATED by scripts/build-campus.mjs (campus-walks.mjs) from OpenStreetMap (© OpenStreetMap contributors, ODbL). Do not edit.
// The walks and plazas as drawn, per material: pieces of [outer ring, ...holes], in steps of 1 cm.

import type { XZ } from "../contracts";

export type WalkSurface = Record<"concrete" | "brick" | "asphalt" | "pavers", XZ[][][]>;

const RAW = ${JSON.stringify(raw)};

export function walkSurface(): WalkSurface {
  const o = JSON.parse(RAW) as Record<keyof WalkSurface, number[][][]>;
  const ring = (f: number[]) => {
    const r: XZ[] = [];
    for (let i = 0, x = 0, z = 0; i < f.length; i += 2) r.push([(x += f[i]) / 100, (z += f[i + 1]) / 100]);
    return r;
  };
  const all = (l: number[][][]) => l.map((p) => p.map(ring));
  return { concrete: all(o.concrete), brick: all(o.brick), asphalt: all(o.asphalt), pavers: all(o.pavers) };
}
`;
}

const LINKS = join(dirname(fileURLToPath(import.meta.url)), "campus-links.json");
/**
 * Walks that stop short: an end up to 6 m from the next walk, or up to 15 m from anything paved straight ahead, is
 * joined to it where the 2017 county land cover shows paving between them (a crossing always reaches its walk). Kept
 * in campus-links.json; measured again with MEASURE=1. Returns the links as paths.
 */
// By hand: past a terrace a model builds across the walk (Noyes Commons; a block by Wade Park)
const HAND = [
  { pts: [[442, 277.6], [442.9, 280.6], [450, 283], [453, 282]], width: 1.8 },
  { pts: [[-384.5, -304.8], [-382, -306], [-379.5, -304.6], [-377.6, -301.6]], width: 1.8 }, // a fountain on the lagoon's ring walk
  { pts: [[957.4, -360], [954.5, -358.8], [953.3, -357], [953.9, -354.8]], width: 1.4 }, // a stoop
  { pts: [[-488.9, -762.8], [-491, -761.5], [-491, -756.5], [-488.3, -754], [-486.5, -753.6]], width: 1.4 },
];
export async function linkWalks(paths, { buildings, areas, bounds, ll, doors = [], solids = [] }) {
  if (!process.env.MEASURE && existsSync(LINKS)) return JSON.parse(readFileSync(LINKS, "utf8")).concat(HAND).map((l) => ({ ...l, kind: "footway", _f: 0, _t: {} }));
  const { readLandcover, ensureLandcover, LC } = await import("./placement-ref.mjs"), { walkNetwork } = await import("./walk-network.mjs");
  await ensureLandcover();
  const lc = await readLandcover(), PAVED = new Set([LC.paved, LC.treePaved, LC.road, LC.treeRoad]), out = [];
  const paved = (x, z) => PAVED.has(lc.at(...ll(x, z)));
  const net = walkNetwork({ paths: paths.map((p) => ({ ...p, sides: p.w })), areas, buildings, bounds }, paths.map((p) => p._f), doors);
  // (round, not through, a terrace or porch that a model builds beyond its outline)
  const at = (x, z, r) => r.reduce((c, p, i) => { const q = r[(i + r.length - 1) % r.length]; return p[1] > z !== q[1] > z && x < ((q[0] - p[0]) * (z - p[1])) / (q[1] - p[1]) + p[0] ? !c : c; }, false);
  const open = (pts, hw) => pts.every((b, i) => { // (its two ends may start against one)
    if (!i) return true;
    const a = pts[i - 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l;
    for (let d = i === 1 ? 0.8 : 0; d <= l - (i === pts.length - 1 ? 0.8 : 0); d += 0.2) for (const o of [-hw, 0, hw]) if (solids.some((s) => at(a[0] + ux * d - uz * o, a[1] + uz * d + ux * o, s.poly))) return false;
    return true;
  });
  for (const g of [...net.gaps, ...net.dead]) {
    let best = null, bs = Infinity;
    for (let a = 0; a <= 8; a++) {
      const th = (a % 2 ? 1 : -1) * Math.ceil(a / 2) * 0.35, cx = g.u[0] * Math.cos(th) - g.u[1] * Math.sin(th), cz = g.u[0] * Math.sin(th) + g.u[1] * Math.cos(th);
      let n = 0, ok = 0;
      for (let d = 0.4; d <= (a || g.cross ? 6 : 15); d += 0.2) {
        const x = g.x + cx * d, z = g.z + cz * d;
        if (net.wall(x, z, 0.1)) break;
        const k = net.what(x, z, g.i, 0) || (doors.some((q) => Math.hypot(q[0] - x, q[1] - z) < 0.6) ? "door" : "");
        if (k && !(g.cross && k === "street")) {
          if ((g.cross || d <= 1.2 || ok >= n * 0.6) && d + Math.abs(th) * 3 < bs) (bs = d + Math.abs(th) * 3), (best = [x + (k === "street" ? 0 : cx * 0.6), z + (k === "street" ? 0 : cz * 0.6)]);
          break;
        }
        n++;
        if (paved(x, z)) ok++;
      }
    }
    if (!best) continue;
    const r = (v) => Math.round(v * 10) / 10, p = paths[g.i], w = p.w ? p.w[g.end ? p.w.length - 2 : 0] + p.w[g.end ? p.w.length - 1 : 1] : p.width;
    const from = [r(g.x - g.u[0] * 0.3), r(g.z - g.u[1] * 0.3)], to = best.map(r), width = r(Math.max(1.2, Math.min(2.4, w)));
    // (the two ends of one gap give one link)
    if (out.some((l) => Math.hypot(l.pts[0][0] - to[0], l.pts[0][1] - to[1]) < 1.5 && Math.hypot(l.pts.at(-1)[0] - from[0], l.pts.at(-1)[1] - from[1]) < 1.5)) continue;
    const L = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1, side = (o) => [0.3, 0.7].map((t) => [r(from[0] + (to[0] - from[0]) * t - ((to[1] - from[1]) / L) * o), r(from[1] + (to[1] - from[1]) * t + ((to[0] - from[0]) / L) * o)]);
    const ways = [{ pts: [from, to], width }, ...[0.6, -0.6, 1, -1, 1.5, -1.5, 2, -2, 2.6, -2.6, 3.2, -3.2].map((o) => ({ pts: [from, ...side(o), to], width: Math.min(width, 1.4) }))];
    const l = ways.find((q) => open(q.pts, q.width / 2) && (q.pts.length === 2 || q.pts.slice(1, -1).every(([x, z]) => !net.wall(x, z, 0.8) && net.what(x, z, g.i, 0) !== "street")));
    if (l) out.push(l);
  }
  writeFileSync(LINKS, "[\n" + out.map((l) => JSON.stringify(l)).join(",\n") + "\n]\n");
  return out.concat(HAND).map((l) => ({ ...l, kind: "footway", _f: 0, _t: {} }));
}
