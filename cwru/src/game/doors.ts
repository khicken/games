// Doors: where each building's entrances are, and building them (leaves, frame, landing, steps, night light, and the
// KitDoor that interiors.ts walks you through). Positions come from data/doors.ts (real entrances); a building with
// none there gets the spot on its walls that best faces a nearby path.
//
// For anyone modelling a building by hand:
//   doorsOf(world, b)                        the building's real entrances on its wall line, main first
//   buildingDoors(k, b, { look: false })     registers them all, with steps, but draws no door leaves (you draw them)
//   buildingDoors(k, b)                      same, drawn
import type { Building, World, XZ } from "./contracts";
import { DOOR_KINDS, DOORS, type DoorKind } from "./data/doors";
import { Frame } from "./buildings-geo";
import type { Kit, KitDoor } from "./buildings-kit";
import { clean, negative, pointIn, polyColliders, positive, signedArea } from "./buildings-shape";
import type { DoorSpot } from "./buildings-features";
import type { FacadeKind } from "./buildings-tex";

export interface DoorSpec {
  x: number; z: number; // on the wall line
  nx: number; nz: number; // outward
  w: number;
  kind: DoorKind;
  main: boolean;
  accessible: boolean;
  exitOnly: boolean;
  /** Not on the footprint wall (a projecting portico or pavilion the model draws). */
  free: boolean;
  /** Height of the floor above the ground in front, when known. */
  rise?: number;
  /** From data/doors.ts (false: our guess from the paths around). */
  known: boolean;
}

const SILL = 0.08; // m: door sill above the highest ground across its front
const SNAP = 4; // m: how far a mapped door may sit from the wall line it belongs to

// ---- other buildings, for "is there something in front of this door" ----
const grids = new WeakMap<object, (x: number, z: number) => Building | null>();
/** The building whose footprint covers (x, z), if any. */
export function buildingAt(world: World): (x: number, z: number) => Building | null {
  const list = world.data.buildings;
  let f = grids.get(list);
  if (!f) {
    const C = 32, m = new Map<number, Building[]>(), key = (i: number, j: number) => (i + 500) * 1000 + j + 500;
    for (const b of list) {
      if (b.minHeight) continue;
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (const p of b.poly) (x0 = Math.min(x0, p[0])), (x1 = Math.max(x1, p[0])), (z0 = Math.min(z0, p[1])), (z1 = Math.max(z1, p[1]));
      for (let i = Math.floor(x0 / C); i <= Math.floor(x1 / C); i++)
        for (let j = Math.floor(z0 / C); j <= Math.floor(z1 / C); j++) {
          const a = m.get(key(i, j));
          if (a) a.push(b);
          else m.set(key(i, j), [b]);
        }
    }
    f = (x, z) => {
      for (const b of m.get(key(Math.floor(x / C), Math.floor(z / C))) ?? []) if (pointIn(b.poly, b.holes, x, z)) return b;
      return null;
    };
    grids.set(list, f);
  }
  return f;
}

interface Edge { a: XZ; dx: number; dz: number; l: number }
function edgesOf(b: Building): Edge[] {
  const out: Edge[] = [];
  const outer = clean(b.poly);
  if (outer.length < 3) return out;
  for (const r of [positive(outer), ...(b.holes ?? []).map((h) => negative(clean(h)))])
    for (let i = 0; i < r.length; i++) {
      const p = r[i], q = r[(i + 1) % r.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (l > 0.6) out.push({ a: p, dx: (q[0] - p[0]) / l, dz: (q[1] - p[1]) / l, l });
    }
  return out;
}

/** A building's real entrances, on its wall line as the footprint stands now; the main one first. [] = none known. */
export function doorsOf(world: World, b: Building): DoorSpec[] {
  const rows = DOORS[b.id];
  if (!rows?.length) return [];
  const edges = edgesOf(b);
  const at = buildingAt(world);
  const out: DoorSpec[] = [];
  for (const [x, z, deg, w, kind, fl, rise] of rows) {
    let nx = Math.sin((deg * Math.PI) / 180), nz = -Math.cos((deg * Math.PI) / 180);
    let px = x, pz = z, wide = w;
    const free = (fl & 4) !== 0;
    if (!free) {
      let bd = SNAP, hit: Edge | null = null;
      for (const e of edges) {
        const ex = e.dz, ez = -e.dx; // outward
        if (ex * nx + ez * nz < 0.6) continue;
        const pad = Math.min(w / 2 + 0.2, e.l / 2);
        const t = Math.max(pad, Math.min(e.l - pad, (x - e.a[0]) * e.dx + (z - e.a[1]) * e.dz));
        const qx = e.a[0] + e.dx * t, qz = e.a[1] + e.dz * t;
        const d = Math.hypot(qx - x, qz - z);
        if (d < bd) (bd = d), (hit = e), (px = qx), (pz = qz);
      }
      if (!hit) continue; // the footprint moved away from it
      nx = hit.dz;
      nz = -hit.dx;
      wide = Math.min(w, Math.max(0.9, hit.l - 0.3));
      const o = at(px + nx * 1.2, pz + nz * 1.2);
      if (o && o.id !== b.id) continue; // a newer neighbour stands in front of it
    }
    out.push({ x: px, z: pz, nx, nz, w: wide, kind: DOOR_KINDS[kind], main: out.length === 0, accessible: (fl & 1) !== 0, exitOnly: (fl & 2) !== 0, free, rise, known: true });
  }
  return out;
}

const NO_ROOM = /\b(shed|gate|gateway|shelter|parking|garage|lot [sn]?-?\d+|shuttle|titanic|dugout|pavilion)\b/i;
/** Is this a building you would expect to walk into (not a garage, canopy, garden shed...)? */
export function hasInside(b: Building): boolean {
  if (b.minHeight || b.kind === "garage" || (b.height || 10) < 2.4) return false;
  if (DOORS[b.id]) return DOORS[b.id].length > 0;
  if (b.name && NO_ROOM.test(b.name)) return false;
  return Math.abs(signedArea(b.poly)) > (b.name ? 20 : 28);
}

/** No entrance known: the wall spot that best faces a nearby path, street or plaza with open, level ground in front. */
function guess(world: World, b: Building): DoorSpec | null {
  const edges = edgesOf(b);
  if (!edges.length) return null;
  const at = buildingAt(world);
  const maxL = Math.max(...edges.map((e) => e.l));
  let best: { x: number; z: number; e: Edge } | null = null, bs = -Infinity;
  for (const e of edges) {
    if (e.l < Math.min(2, maxL)) continue;
    const nx = e.dz, nz = -e.dx;
    const n = Math.min(5, Math.max(1, Math.round(e.l / 4)));
    for (let i = 0; i < n; i++) {
      const t = ((i + 0.5) / n) * e.l, x = e.a[0] + e.dx * t, z = e.a[1] + e.dz * t;
      let clear = 0;
      for (const o of [0.7, 1.4, 2.2, 3.2, 4.5]) {
        if (at(x + nx * o, z + nz * o) || world.surfaceAt(x + nx * o, z + nz * o) === "water") break;
        clear = o;
      }
      if (clear < 1.4) continue;
      let top = -Infinity, low = Infinity;
      for (const s of [-0.9, 0, 0.9])
        for (const o of [0.3, 1.1]) {
          const h = world.heightAt(x + e.dx * s + nx * o, z + e.dz * s + nz * o);
          top = Math.max(top, h);
          low = Math.min(low, h);
        }
      const out = world.heightAt(x + nx * 3, z + nz * 3);
      let path = 30;
      for (const o of [1.5, 3, 5, 8, 12, 17, 24]) {
        const px = x + nx * o, pz = z + nz * o;
        if (at(px, pz)) break;
        const s = world.surfaceAt(px, pz);
        if (s === "path" || s === "road" || s === "stone") {
          path = o;
          break;
        }
      }
      const sc = -path * 0.22 - (top - low) * 2 - Math.max(0, out - top) * 1.5 - Math.max(0, top - out - 0.3) * 0.6 - (4.5 - clear) * 0.9 + (Math.min(e.l, 14) / Math.min(14, maxL)) * 1.4 - Math.abs(t / e.l - 0.5) * 0.8;
      if (sc > bs) (bs = sc), (best = { x, z, e });
    }
  }
  if (!best) return null;
  const { x, z, e } = best;
  const big = Math.abs(signedArea(b.poly)) > 350;
  const house = b.kind === "house" || (b.height < 9 && !big && b.kind !== "modern");
  const wood = house || b.kind === "church" || b.kind === "stone";
  const kind: DoorKind = wood ? (big ? "wood2" : "wood1") : big ? "glass2" : "glass1";
  return { x, z, nx: e.dz, nz: -e.dx, w: Math.min(big ? 2 : 1.1, Math.max(0.9, e.l - 0.3)), kind, main: true, accessible: false, exitOnly: false, free: false, known: false };
}

// ------------------------------------------------------------------------------------------------
// Building them

const WOODS = ["#5a3a25", "#4a3226", "#6b4a2e", "#3c4a3e", "#4b2a26"];

/** The door itself, on a frame at the wall (local +x along the wall, -z outward), floor at local y = 0. */
export function drawDoor(k: Kit, F: Frame, d: { kind: DoorKind; w: number; main?: boolean }, o: { trim?: string; seed?: number } = {}) {
  const G = k.g, w = d.w;
  if (d.kind === "model") return;
  if (d.kind === "wood1" || d.kind === "wood2") {
    const trim = o.trim ?? "#d8cfbd", n = d.kind === "wood2" ? 2 : 1, lw = w / n;
    const col = WOODS[(o.seed ?? 0) % (d.main ? 3 : WOODS.length)];
    // stone surround and lintel
    for (const s of [-1, 1]) F.box(G.plain.setCol(trim), (s * (w + 0.34)) / 2, 0, -0.14, 0.34, 2.86, 0.28);
    F.box(G.plain.setCol(trim), 0, 2.86, -0.16, w + 0.8, 0.3, 0.32);
    F.box(G.plain.setCol("#2c2420"), 0, 0, -0.06, w, 2.86, 0.12);
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * lw;
      F.box(G.plain.setCol(col), x, 0.02, -0.11, lw - 0.05, 2.16, 0.12);
      for (const [y, h] of [[0.16, 0.72], [1.06, 0.92]]) F.box(G.plain.setCol(col, 0.72), x, y, -0.17, lw * 0.62, h, 0.03);
      F.box(G.steel.setCol("#c9a95c"), n === 2 ? x - (i ? 1 : -1) * (lw / 2 - 0.12) : lw / 2 - 0.14, 0.95, -0.2, 0.06, 0.2, 0.08);
    }
    F.box(G.dark.setCol("#22303c"), 0, 2.24, -0.09, w - 0.14, 0.54, 0.1); // transom light
    F.box(G.plain.setCol(col), 0, 2.18, -0.11, w, 0.07, 0.12);
    return;
  }
  if (d.kind === "steel") {
    F.box(G.plain.setCol("#3d4247"), 0, 0, -0.08, w + 0.2, 2.3, 0.16);
    F.box(G.plain.setCol("#6d7378"), 0, 0.02, -0.12, w, 2.16, 0.14);
    F.box(G.steel.setCol("#c9ced3"), 0, 1.0, -0.21, w * 0.8, 0.06, 0.05);
    return;
  }
  // glass and aluminum
  const H = 2.85, frame = "#43494f", n = Math.max(1, Math.round(w / 1.05)), lw = w / n;
  F.box(G.dark.setCol("#1c2c3a"), 0, 0, -0.13, w, H, 0.26);
  const bar = (x: number, y: number, bw: number, bh: number, dep = 0.32) => F.box(G.plain.setCol(frame), x, y, -dep / 2, bw, bh, dep);
  for (const s of [-1, 1]) bar((s * (w + 0.12)) / 2, 0, 0.16, H + 0.12, 0.36);
  bar(0, H, w + 0.28, 0.14, 0.36);
  bar(0, 2.14, w, 0.09);
  bar(0, 0, w, 0.16);
  for (let i = 1; i < n; i++) bar(-w / 2 + i * lw, 0, 0.09, H);
  const steel = G.steel.setCol("#d4d8dc");
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + (i + 0.5) * lw;
    const side = n === 1 ? 1 : i % 2 === 0 ? 1 : -1;
    F.box(steel, x + side * (lw / 2 - 0.16), 0.85, -0.37, 0.05, 0.6, 0.06); // pulls
  }
}

/** One entrance: landing and steps, door, light, and the KitDoor. Returns the spot other features hang off. */
export function buildDoor(k: Kit, b: Building, d: DoorSpec, o: { look?: boolean; fk?: FacadeKind; canopy?: boolean; steps?: boolean } = {}): DoorSpot {
  const W = k.world;
  const { nx, nz, x: mx, z: mz } = d;
  const dx = -nz, dz = nx; // along the wall
  const yaw = Math.atan2(-dz, dx); // box frame: local +x along the wall, local -z outward
  let top = -Infinity;
  for (const s of [-d.w / 2, 0, d.w / 2]) for (const t of [0.25, 1.0]) top = Math.max(top, W.heightAt(mx + dx * s + nx * t, mz + dz * s + nz * t));
  const y = top + (d.rise ?? SILL);
  const fk = o.fk;
  let steps = 0;
  if (o.steps !== false) {
    // landing (always: a threshold slab) and steps down while the ground keeps falling away
    const stone = k.g.ashlar.setCol(fk === "stone" ? "#cbbd9f" : "#d2cdc2");
    const slab = (o0: number, o1: number, w: number, topY: number) => {
      let gl = Infinity;
      for (const s of [-w / 2, 0, w / 2]) for (const t of [o0, o1]) gl = Math.min(gl, W.heightAt(mx + dx * s + nx * t, mz + dz * s + nz * t));
      const bot = Math.min(gl, topY) - 0.3;
      const cx = mx + (nx * (o0 + o1)) / 2, cz = mz + (nz * (o0 + o1)) / 2;
      stone.box(cx, bot, cz, w, topY - bot, o1 - o0, yaw);
      if (topY - gl > 0.12) {
        const c = (s: number, t: number): XZ => [mx + dx * s + nx * t, mz + dz * s + nz * t];
        for (const q of polyColliders(positive([c(-w / 2, o0), c(w / 2, o0), c(w / 2, o1), c(-w / 2, o1)]), undefined, bot, topY, 0.4)) k.colliders.push(q);
      }
      return gl;
    };
    let t = 1.3;
    const w = Math.max(1.8, d.w + 1);
    let gl = slab(0, t, w, y);
    let stepTop = y;
    for (; steps < 14 && stepTop - gl > 0.3; steps++) {
      stepTop -= Math.min(0.17, (stepTop - gl) / 2);
      gl = slab(t, t + 0.32, w - 0.3, stepTop);
      t += 0.32;
    }
  }
  if (o.look !== false) {
    const F = new Frame(mx, y, mz, yaw);
    let seed = 0;
    for (let i = 0; i < b.id.length; i++) seed = (seed * 31 + b.id.charCodeAt(i)) >>> 0;
    drawDoor(k, F, d, { trim: b.trim, seed });
    if (o.canopy ?? (d.main && d.kind.startsWith("glass"))) F.box(k.g.plain.setCol("#3a3f45"), 0, 3.2, -0.85, d.w + 1.1, 0.2, 1.7);
    if (d.main || d.known) k.lights.push({ x: mx + nx * 0.9, y: y + 2.9, z: mz + nz * 0.9, r: d.main ? 2.4 : 1.5, color: "#ffd59a" });
  }
  k.doors.push({ x: mx + nx * 0.5, z: mz + nz * 0.5, y, ground: W.heightAt(mx + nx * 0.5, mz + nz * 0.5), nx, nz, name: b.name, steps, bid: b.id, main: d.main, w: d.w, kind: d.kind });
  return { mx, mz, nx, nz, dx, dz, y, yaw };
}

/** All of a building's entrances. Returns the main door's spot (none: a building you can't go into). */
export function buildingDoors(k: Kit, b: Building, o: { look?: boolean; fk?: FacadeKind; steps?: boolean } = {}): DoorSpot | undefined {
  if (!hasInside(b)) return;
  let specs = doorsOf(k.world, b);
  if (!specs.length) {
    const g = guess(k.world, b);
    if (!g) return;
    specs = [g];
  }
  let main: DoorSpot | undefined;
  for (const d of specs) {
    const s = buildDoor(k, b, d, o);
    main ??= s;
  }
  return main;
}

/** After a hand-built landmark drew itself (its own doors are in k.doors from index i0): add the real entrances it
 *  lacks, and let data/doors.ts say which one is the main door. */
export function landmarkDoors(k: Kit, b: Building, i0: number) {
  const own: KitDoor[] = k.doors.slice(i0).filter((d) => d.bid === b.id);
  const specs = doorsOf(k.world, b);
  if (!specs.length) {
    if (!own.length) buildingDoors(k, b);
    return;
  }
  let main: KitDoor | null = null;
  for (const s of specs) {
    let hit = own.find((d) => Math.hypot(d.x - s.x, d.z - s.z) < Math.max(3.5, s.w) && d.nx * s.nx + d.nz * s.nz > 0.3);
    if (hit) hit.w = Math.max(hit.w ?? 0, s.w);
    // the model's own front door stands in for a mapped main one farther out (a portico in front of the wall)
    else if (s.main && (hit = own.find((d) => d.main && Math.hypot(d.x - s.x, d.z - s.z) < 14 && d.nx * s.nx + d.nz * s.nz > 0.7))) hit.w = Math.max(hit.w ?? 0, s.w);
    else {
      buildDoor(k, b, { ...s, main: s.main });
      hit = k.doors[k.doors.length - 1];
    }
    if (s.main) main = hit;
  }
  if (main) for (const d of k.doors.slice(i0)) if (d.bid === b.id) d.main = d === main;
}
