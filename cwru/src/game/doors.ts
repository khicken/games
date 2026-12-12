// Doors: where each building's entrances are, and building them (leaves, frame, landing, steps, night light, and the
// KitDoor that interiors.ts walks you through). Positions come from data/doors.ts (real entrances); a building with
// none there gets the spot on its walls that best faces a nearby path.
//
// For anyone modelling a building by hand:
//   doorsOf(world, b)                        the building's real entrances on its wall line, main first
//   buildingDoors(k, b, { look: false })     registers them all, with steps, but draws no door leaves (you draw them)
//   buildingDoors(k, b)                      same, drawn
import type { Building, Collider, World, XZ } from "./contracts";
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
  const B = world.data.bounds;
  for (const [x, z, deg, w, kind, fl, rise] of rows) {
    if (x < B.minX + 16 || x > B.maxX - 16 || z < B.minZ + 16 || z > B.maxZ - 16) continue; // past the edge of the map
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
/** The main entrance: the listed one, or the one buildingDoors would guess. */
export function mainDoor(world: World, b: Building): DoorSpec | null {
  return doorsOf(world, b).find((d) => d.main) ?? guess(world, b);
}

/** Is this a building you would expect to walk into (not a garage, canopy, garden shed...)? */
export function hasInside(b: Building): boolean {
  if (b.minHeight || b.kind === "garage" || (b.height || 10) < 2.4) return false;
  if (DOORS[b.id]) return DOORS[b.id].length > 0;
  if (b.name && NO_ROOM.test(b.name)) return false;
  return Math.abs(signedArea(b.poly)) > (b.name ? 20 : 28);
}

const probe = { x: 0, y: 0, z: 0 };
/** A tree trunk, parked car, fence... on this spot? (asked before the buildings are up) */
function inTheWay(world: World, x: number, z: number) {
  probe.x = x;
  probe.z = z;
  probe.y = world.heightAt(x, z) + 0.02;
  return world.collide(probe as Parameters<World["collide"]>[0], 0.45, 1.6);
}

/** No entrance known: the wall spot that best faces a nearby path, street or plaza with open, level ground in front. */
function guess(world: World, b: Building): DoorSpec | null {
  const edges = edgesOf(b);
  if (!edges.length) return null;
  const at = buildingAt(world);
  const maxL = Math.max(...edges.map((e) => e.l));
  const B = world.data.bounds;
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
      // past the edge of the map, or behind a tree, parked car or fence
      if (x + nx * 3 < B.minX + 30 || x + nx * 3 > B.maxX - 30 || z + nz * 3 < B.minZ + 30 || z + nz * 3 > B.maxZ - 30) continue;
      const blocked = inTheWay(world, x + nx * 1.1, z + nz * 1.1) || inTheWay(world, x + nx * 2.2, z + nz * 2.2);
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
      const sc = -path * 0.22 - (top - low) * 2 - Math.max(0, out - top) * 1.5 - Math.max(0, top - out - 0.3) * 0.6 - (4.5 - clear) * 0.9 + (Math.min(e.l, 14) / Math.min(14, maxL)) * 1.4 - Math.abs(t / e.l - 0.5) * 0.8 - (blocked ? 6 : 0);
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
export function drawDoor(k: Kit, F: Frame, d: { kind: DoorKind; w: number; main?: boolean }, o: { trim?: string; frame?: string; seed?: number } = {}) {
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
  const H = 2.85, frame = o.frame ?? "#43494f", n = Math.max(1, Math.round(w / 1.05)), lw = w / n;
  F.box(G.dark.setCol("#1c2c3a"), 0, 0, -0.13, w, H, 0.26);
  const bar = (x: number, y: number, bw: number, bh: number, dep = 0.32) => F.box(G.plain.setCol(frame), x, y, -dep / 2, bw, bh, dep);
  for (const s of [-1, 1]) bar((s * (w + 0.12)) / 2, 0, 0.16, H + 0.12, 0.36);
  bar(0, H, w + 0.28, 0.14, 0.36);
  bar(0, 2.14, w, 0.09);
  bar(0, 0, w, 0.16);
  for (let i = 1; i < n; i++) bar(-w / 2 + i * lw, 0, 0.09, H);
  const steel = G.steel.setCol(o.frame ? "#3a3f44" : "#d4d8dc");
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + (i + 0.5) * lw;
    const side = n === 1 ? 1 : i % 2 === 0 ? 1 : -1;
    F.box(steel, x + side * (lw / 2 - 0.16), 0.85, -0.37, 0.05, 0.6, 0.06); // pulls
  }
}

/** landing: a porch floor instead of the plain 1.3 m landing (w wide, d deep). */
export interface DoorLook { look?: boolean; fk?: FacadeKind; canopy?: boolean; steps?: boolean; landing?: { w: number; d: number } }

/** One entrance: landing and steps, door, light, and the KitDoor. Returns the spot other features hang off. */
export function buildDoor(k: Kit, b: Building, d: DoorSpec, o: DoorLook = {}): DoorSpot {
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
    let t = o.landing?.d ?? 1.3;
    let w = Math.max(1.8, d.w + 1);
    let gl = slab(0, t, o.landing?.w ?? w, y);
    if (o.landing) w = Math.max(w, Math.min(o.landing.w, 2.4));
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
    if (o.canopy ?? (d.main && d.kind.startsWith("glass") && !b.features?.includes("granite"))) F.box(k.g.plain.setCol("#3a3f45"), 0, 3.2, -0.85, d.w + 1.1, 0.2, 1.7);
    if (d.main || d.known) k.lights.push({ x: mx + nx * 0.9, y: y + 2.9, z: mz + nz * 0.9, r: d.main ? 2.4 : 1.5, color: "#ffd59a" });
  }
  k.doors.push({ x: mx + nx * 0.5, z: mz + nz * 0.5, y, ground: W.heightAt(mx + nx * 0.5, mz + nz * 0.5), nx, nz, name: b.name, steps, bid: b.id, main: d.main, w: d.w, kind: d.kind });
  return { mx, mz, nx, nz, dx, dz, y, yaw };
}

/** All of a building's entrances. Returns the main door's spot (none: a building you can't go into). */
export function buildingDoors(k: Kit, b: Building, o: DoorLook & { main?: DoorLook } = {}): DoorSpot | undefined {
  if (!hasInside(b)) return;
  let specs = doorsOf(k.world, b);
  if (!specs.length) {
    // a landmark's own part (its building's id + letters) that a known door of the building already opens gets no
    // made-up second door (Noyes' commons got a wood house door, transom and all, on its curtain wall)
    const own = /[a-z]$/.test(b.id) ? DOORS[b.id.replace(/[a-z]+$/, "")] : undefined;
    if (own?.some(([x, z, , , , f = 0]) => !(f & 2) && edgesOf(b).some((e) => {
      const t = Math.max(0, Math.min(e.l, (x - e.a[0]) * e.dx + (z - e.a[1]) * e.dz));
      return Math.hypot(x - e.a[0] - e.dx * t, z - e.a[1] - e.dz * t) < 2.5;
    }))) return;
    const g = guess(k.world, b);
    if (!g) return;
    specs = [g];
  }
  let main: DoorSpot | undefined;
  for (const d of specs) {
    const s = buildDoor(k, b, d, d.main ? { ...o, ...o.main } : o);
    if (d.kind !== "model") main ??= s; // a door the model draws brings its own sign
  }
  return main;
}

/** After a hand-built landmark drew itself (its own doors are in k.doors from index i0): add the real entrances it
 *  lacks, and let data/doors.ts say which one is the main door. */
/** A real door drawn on a landmark's wall: local x, wall plane z (facing -z), floor y. */
export function heroDoor(k: Kit, F: Frame, x: number, y: number, z: number, kind: DoorKind, w: number, trim?: string) {
  const p = F.p(x, y, z);
  drawDoor(k, new Frame(p[0], p[1], p[2], F.yaw), { kind, w, main: true }, { trim, frame: trim });
}

export function landmarkDoors(k: Kit, b: Building, i0: number) {
  const own: KitDoor[] = k.doors.slice(i0).filter((d) => d.bid === b.id);
  const specs = doorsOf(k.world, b);
  if (!specs.length) {
    if (!own.length) buildingDoors(k, b);
    return;
  }
  // a model that fills in with buildGeneric has the real doors already: the portico or tower it then builds in front
  // of one (landmarkDoor: no kind) takes over that door
  const gone = new Set<KitDoor>();
  for (const m of own) {
    if (m.kind) continue;
    for (const d of own) {
      if (d === m || !d.kind || m.nx * d.nx + m.nz * d.nz < 0.8) continue;
      const rx = m.x - d.x, rz = m.z - d.z;
      const out = rx * d.nx + rz * d.nz, side = Math.abs(rx * d.nz - rz * d.nx);
      if (out < -2 || out > 12 || side > 5) continue;
      gone.add(d);
      m.kind = "model";
      m.w = Math.max(m.w ?? 0, d.w ?? 0);
    }
    // a monument sign or the like, well below the ground
    if (!m.kind && m.y < m.ground - 1.1) gone.add(m);
  }
  let main: KitDoor | null = null;
  for (const s of specs) {
    const near = (d: KitDoor) => !gone.has(d) && d.nx * s.nx + d.nz * s.nz > 0.3;
    let hit = own.find((d) => near(d) && Math.hypot(d.x - s.x, d.z - s.z) < Math.max(3.5, s.w));
    // the model's own front door stands in for a mapped one behind it
    hit ??= own.find((d) => near(d) && (!d.kind || d.kind === "model") && Math.hypot(d.x - s.x, d.z - s.z) < 14);
    if (hit) hit.w = Math.max(hit.w ?? 0, s.w);
    else {
      buildDoor(k, b, s);
      hit = k.doors[k.doors.length - 1];
    }
    if (s.main) main = hit;
  }
  if (gone.size) k.doors.splice(i0, k.doors.length - i0, ...k.doors.slice(i0).filter((d) => !gone.has(d)));
  if (main) for (const d of k.doors.slice(i0)) if (d.bid === b.id) d.main = d === main;
}

/** Once every building stands: a door whose spot ended up inside something solid (a portico's piers, a thicker model
 *  wall) is used from the first free spot in front of it; one with no free spot at all is given up. */
export function settleDoors(k: Kit) {
  const C = 8, grid = new Map<number, Collider[]>(), key = (i: number, j: number) => (i + 2000) * 5000 + j + 2000;
  const want = new Set<number>();
  for (const d of k.doors) for (const a of [-1, 0, 1]) for (const c of [-1, 0, 1]) want.add(key(Math.floor(d.x / C) + a, Math.floor(d.z / C) + c));
  for (const c of k.colliders)
    for (let i = Math.floor(c.minX / C); i <= Math.floor(c.maxX / C); i++)
      for (let j = Math.floor(c.minZ / C); j <= Math.floor(c.maxZ / C); j++) {
        const q = key(i, j);
        if (!want.has(q)) continue;
        const l = grid.get(q);
        if (l) l.push(c);
        else grid.set(q, [c]);
      }
  const R = 0.32;
  const at = (x: number, z: number, y: number) => {
    let floor = k.world.heightAt(x, z), hit = false;
    const l = grid.get(key(Math.floor(x / C), Math.floor(z / C))) ?? [];
    const on = (c: Collider) => x > c.minX - R && x < c.maxX + R && z > c.minZ - R && z < c.maxZ + R;
    for (const c of l) if (c.maxY <= y + 0.45 && c.maxY > floor && on(c)) floor = c.maxY;
    const base = Math.max(y, floor);
    for (const c of l) if (c.maxY > base + 0.45 && c.minY < base + 1.6 && on(c)) hit = true;
    return hit ? NaN : floor;
  };
  const bad = new Set<KitDoor>();
  for (const d of k.doors) {
    if (!d.bid) continue;
    d.y = Math.max(d.y, d.ground);
    let first = -1, y = d.y;
    // (the second look is for a deck built over the ground in front)
    for (const up of [0, 0.9]) {
      for (let o = 0.2; o < 6 && first < 0; o += 0.2) {
        const f = at(d.x + d.nx * o, d.z + d.nz * o, d.y + up);
        if (Number.isNaN(f) || Math.abs(f - d.y) > 1.3) continue;
        first = o;
        y = f;
      }
      if (first >= 0) {
        if (up) d.y = y;
        break;
      }
    }
    if (first < 0) bad.add(d);
    else if (first > 1) {
      const out = first - 0.32; // from the old door to the face of what stands in front
      d.x += d.nx * out;
      d.z += d.nz * out;
      d.y = Math.max(y, k.world.heightAt(d.x, d.z));
      if (d.kind && d.kind !== "model") drawDoor(k, new Frame(d.x - d.nx * 0.5, d.y, d.z - d.nz * 0.5, Math.atan2(-d.nx, -d.nz)), { kind: d.kind as DoorKind, w: d.w ?? 1.1, main: d.main });
    }
  }
  if (!bad.size) return;
  if (process.env.NODE_ENV !== "production") for (const d of bad) console.info("door blocked:", d.name ?? d.bid, d.x.toFixed(1), d.z.toFixed(1));
  const keep = k.doors.filter((d) => !bad.has(d));
  k.doors.length = 0;
  k.doors.push(...keep);
}

/** Dev check (doors-test): door-sized dark panels standing on the ground that no entrance belongs to. */
export function drawnDoors(k: Kit): { x: number; z: number }[] {
  const p = k.g.dark.p, n = k.g.dark.n, out: { x: number; z: number }[] = [];
  for (let i = 0; i + 18 <= p.length; i += 18) {
    if (Math.abs(n[i + 1]) > 0.1 || n[i] !== n[i + 9]) continue;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let q = i; q < i + 18; q += 3) (x0 = Math.min(x0, p[q])), (x1 = Math.max(x1, p[q])), (y0 = Math.min(y0, p[q + 1])), (y1 = Math.max(y1, p[q + 1])), (z0 = Math.min(z0, p[q + 2])), (z1 = Math.max(z1, p[q + 2]));
    const w = Math.hypot(x1 - x0, z1 - z0), h = y1 - y0, x = (x0 + x1) / 2, z = (z0 + z1) / 2;
    if (w < 0.8 || w > 5.5 || h < 2 || h > 6.5 || h < w * 0.6 || Math.abs(y0 - k.world.heightAt(x + n[i] * 0.6, z + n[i + 2] * 0.6)) > 1.4) continue;
    if (k.doors.some((d) => d.bid && Math.hypot(d.x - x, d.z - z) < 2 + (d.w ?? 2) / 2)) continue;
    if (w > 1.6 && h < 2.6) continue;
    if (!out.some((d) => Math.hypot(d.x - x, d.z - z) < 1.5)) out.push({ x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10 });
  }
  // a row of them is glazing
  return out.filter((a) => out.filter((c) => Math.hypot(c.x - a.x, c.z - a.z) < 4.5).length < 3);
}
