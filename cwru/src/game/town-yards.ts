// Front yards of the houses off campus (Street View, May 2026, of Coltman, East 120th, Wade Park Avenue, East 103rd,
// Murray Hill, Fairview, Harcourt): a concrete walk from the porch steps to the sidewalk, a driveway to the garage
// behind, a hedge or a picket, chain-link or iron fence along the sidewalk with a gap for the walk, evergreen shrubs
// along the porch, trash carts at the side or out by the kerb, a chair or two on the porch, a fence or hedge down one
// side lot line (the front fence carried back, or chain-link or boards behind the house), and a driveway apron over the
// grass strip to the kerb. Which house has what: invented, by id.
// Everything goes into the near kit (nearKit: drawn close up only) except colliders and hedges to wade through.

import * as THREE from "three";
import type { Building, XZ } from "./contracts";
import { type Kit, type KitDoor } from "./buildings-kit";
import type { Geo, V3 } from "./buildings-geo";
import { obb } from "./buildings-shape";
import { ball, hedgeBlock } from "./details-garden";
import { pavementOf } from "./pavement";
import { seasonAt } from "./season";
import { addHedge } from "./world-brush";
import { pointInPoly } from "./world-geom";

const WALK = "#b8b3a9", DRIVE = ["#77746f", "#a9a49a"], PICKET = "#f2f0ea", CHAIN = "#9a9c9a", IRON = "#1f2021", BOARD = ["#8a7560", "#9a9488"];
const CARTS = ["#2a5d9a", "#2b2e2c", "#3d5a3a"]; // Cleveland: blue recycling, black or green trash
const CHAIRS = ["#f3f1ea", "#2f3a33", "#7a5a3e", "#3a4a6a"];

let shapes: { hedge: THREE.BufferGeometry; shrub: THREE.BufferGeometry[] } | null = null;

/** A piece of driveway: centre line a to b, w wide. */
interface Lane { a: XZ; b: XZ; w: number }
interface Route { m: XZ; n: XZ; u: XZ; w: number; lanes: Lane[]; o: number; d: number }
const routes = new Map<string, Route | null>();
// Every walk the yards lay, and the pieces that stand up (fences, hedges, carts, shrubs), held back until every house
// is built: yardsFlush() then keeps each piece off every walk and out of the way in front of every door, a
// neighbour's included (a cart on the walk between two houses shut a side door in: doors-test w546927021)
let walks: Lane[] = [], later: (() => void)[] = [], keep: Map<string, Lane[]> | null = null;
const KC = 16;
/** Is (x, z) within pad of a walk or of the way out of a door (yardsFlush builds the index)? */
function kept(x: number, z: number, pad: number) {
  return !!keep && onLane(x, z, keep.get(Math.floor(x / KC) + "," + Math.floor(z / KC)) ?? [], pad);
}
/** Run the held-back yard pieces (buildings.ts, after every building and door is in). */
export function yardsFlush(k: Kit) {
  keep = new Map();
  const put = (l: Lane) => {
    const r = l.w / 2 + 2, x0 = Math.floor((Math.min(l.a[0], l.b[0]) - r) / KC), x1 = Math.floor((Math.max(l.a[0], l.b[0]) + r) / KC);
    const z0 = Math.floor((Math.min(l.a[1], l.b[1]) - r) / KC), z1 = Math.floor((Math.max(l.a[1], l.b[1]) + r) / KC);
    for (let i = x0; i <= x1; i++)
      for (let j = z0; j <= z1; j++) {
        const key = i + "," + j, list = keep!.get(key) ?? [];
        list.push(l);
        keep!.set(key, list);
      }
  };
  for (const l of walks) put(l);
  // straight out of every door: 3 m, 2 m wide
  for (const d of k.doors) put({ a: [d.x - d.nx * 0.5, d.z - d.nz * 0.5], b: [d.x + d.nx * 2.5, d.z + d.nz * 2.5], w: 2 });
  for (const f of later) f();
  (walks = []), (later = []), (keep = null);
}
let laneGrid: Map<string, Lane[]> | null = null; // 30 m squares

/** The small detached garages behind the houses (landmarks-south3 garage() draws them). */
export function isDetachedGarage(b: Building) {
  if (b.kind !== "garage" || b.name || b.style || b.minHeight || b.poly.length < 4) return false;
  let A = 0;
  b.poly.forEach((p, i) => { const q = b.poly[(i + 1) % b.poly.length]; A += (p[0] * q[1] - q[0] * p[1]) / 2; });
  return Math.abs(A) <= 95 && (b.height || 3) <= 5.5;
}

/**
 * A garage's overhead door (the side whose outlook reaches pavement soonest; m its middle, n out, u along) and its
 * drive: straight out to the first paving, or when a house stands in the way a pad in front of the doors, a jog
 * sideways and a lane past the house.
 */
export function garageRoute(k: Kit, o: Building): Route | null {
  if (routes.has(o.id)) return routes.get(o.id)!;
  const pav = pavementOf(k.world.data), poly = o.poly;
  let cx = 0, cz = 0;
  for (const p of poly) (cx += p[0] / poly.length), (cz += p[1] / poly.length);
  let best: { m: XZ; n: XZ; u: XZ; L: number } | null = null, bd = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (L < 2.7) continue;
    const u: XZ = [(q[0] - p[0]) / L, (q[1] - p[1]) / L], m: XZ = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    let n: XZ = [u[1], -u[0]];
    if ((m[0] - cx) * n[0] + (m[1] - cz) * n[1] < 0) n = [-n[0], -n[1]];
    let d = 40;
    for (let t = 0.5; t < 40; t += 0.5)
      if (pav.depth(m[0] + n[0] * t, m[1] + n[1] * t) > 0) {
        d = t;
        break;
      }
    if (d - L * 0.2 < bd) (bd = d - L * 0.2), (best = { m, n, u, L });
  }
  if (!best) {
    routes.set(o.id, null);
    return null;
  }
  const { m, n, u, L } = best, w = L > 6.4 ? Math.min(4.9, L - 0.8) : Math.min(2.5, L - 0.6), lw = Math.max(3, w + 0.4);
  const near = k.world.data.buildings.filter((b) => b !== o && Math.abs(b.poly[0][0] - m[0]) < 60 && Math.abs(b.poly[0][1] - m[1]) < 60);
  const at = (s: number, t: number): XZ => [m[0] + n[0] * t + u[0] * s, m[1] + n[1] * t + u[1] * s];
  const blocked = (p: XZ) => near.some((b) => pointInPoly(p[0], p[1], b.poly));
  // from t0 at offset s straight out to the first paving: how far, or 0 when something stands in the way (or it is
  // over 26 m: building-audit keeps a building's geometry within 30 m of it)
  const reach = (s: number, t0: number, hw: number) => {
    for (let t = t0; t < 26; t += 0.5) {
      if (pav.depth(...at(s, t)) > 0) return t;
      if ([-hw, 0, hw].some((q) => blocked(at(s + q, t)))) return 0;
    }
    return 0;
  };
  const r: Route = { m, n, u, w, lanes: [], o: 0, d: 0 };
  const d0 = reach(0, 0.3, lw / 2);
  if (d0) (r.lanes = [{ a: at(0, -0.2), b: at(0, d0 + 0.1), w: lw }]), (r.d = d0);
  else
    for (const s of [2, -2, 3, -3, 4, -4, 5, -5, 6, -6, 7, -7, 8, -8, 9, -9, 10, -10]) {
      const d1 = reach(s, 3.6, 1.35);
      let ok = d1 > 0;
      for (let q = 0; ok && Math.abs(q) <= Math.abs(s); q += Math.sign(s) * 0.5) if ([0.4, 1.8, 3.2].some((t) => blocked(at(q, t)))) ok = false;
      if (!ok) continue;
      r.lanes = [{ a: at(0, -0.2), b: at(0, 3.4), w: lw }, { a: at(0, 1.8), b: at(s, 1.8), w: 3.2 }, { a: at(s, 0.2), b: at(s, d1 + 0.1), w: 2.7 }];
      (r.o = s), (r.d = d1);
      break;
    }
  if (!r.lanes.length) r.lanes = [{ a: at(0, -0.2), b: at(0, 3.4), w: lw }];
  routes.set(o.id, r);
  return r;
}

/** Every garage's drive, by 30 m square (made once, so a yard drawn before its garage still knows the drive). */
function lanesNear(k: Kit, x: number, z: number): Lane[] {
  if (!laneGrid) {
    laneGrid = new Map();
    for (const o of k.world.data.buildings) {
      if (!isDetachedGarage(o)) continue;
      const r = garageRoute(k, o);
      if (r)
        for (const l of r.lanes)
          for (const p of [l.a, l.b]) {
            const key = Math.floor(p[0] / 30) + "," + Math.floor(p[1] / 30), list = laneGrid.get(key) ?? [];
            if (!list.includes(l)) list.push(l);
            laneGrid.set(key, list);
          }
    }
  }
  const out: Lane[] = [];
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++) for (const l of laneGrid.get(Math.floor(x / 30 + i) + "," + Math.floor(z / 30 + j)) ?? []) if (!out.includes(l)) out.push(l);
  return out;
}
function onLane(x: number, z: number, lanes: Lane[], pad: number) {
  return lanes.some((l) => {
    const dx = l.b[0] - l.a[0], dz = l.b[1] - l.a[1], L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - l.a[0]) * dx + (z - l.a[1]) * dz) / L2));
    return Math.hypot(x - l.a[0] - dx * t, z - l.a[1] - dz * t) < l.w / 2 + pad;
  });
}

/** A garage's drive, near the camera only (called from landmarks-south3 garage()). */
export function garageDrive(k: Kit, near: Kit, o: Building) {
  const r = garageRoute(k, o);
  if (!r) return;
  let h = 0;
  for (let i = 0; i < o.id.length; i++) h = Math.imul(h ^ o.id.charCodeAt(i), 0x2c1b3c6d) >>> 0;
  const g = near.g.plain.setCol(DRIVE[(h >>> 9) % 2]);
  for (const l of r.lanes) strip(k, g, l.a, l.b, l.w);
  if (r.d) kerbApron(k, g, pavementOf(k.world.data), (t, s) => [r.m[0] + r.n[0] * t + r.u[0] * (r.o + s), r.m[1] + r.n[1] * t + r.u[1] * (r.o + s)], r.d, true);
}

/**
 * Past a sidewalk that starts at t = side along F(t, 0): an apron over the grass strip, and up and over the kerb onto the
 * street (a drive cut: these kerbs are 13 cm). Only past a sidewalk (paving under 3.5 m wide); returns where the grass
 * strip starts and ends (t2, t3), or zeros.
 */
function kerbApron(k: Kit, g: Geo, pav: ReturnType<typeof pavementOf>, F: (t: number, s: number) => XZ, side: number, draw: boolean) {
  let t2 = 0, t3 = 0;
  for (let t = side; t < side + 3.5; t += 0.1) if (pav.depth(...F(t, 0)) <= 0) { t2 = t; break; }
  if (t2) for (let t = t2; t < t2 + 4; t += 0.1) if (pav.depth(...F(t, 0)) > 0) { t3 = t; break; }
  if (t3 < t2 + 0.3) return { t2: 0, t3: 0 };
  if (draw) {
    const H = k.world.heightAt;
    if (t3 - 0.55 > t2) strip(k, g, F(t2 - 0.05, 0), F(t3 - 0.55, 0), 3.0);
    const prof: [number, number][] = [[-0.6, 0.035], [-0.3, 0.18], [0.02, 0.18], [0.5, 0.04]];
    for (let i = 1; i < prof.length; i++) {
      const [ta, ya] = prof[i - 1], [tb, yb] = prof[i], A = F(t3 + ta, -1.5), B = F(t3 + ta, 1.5), C = F(t3 + tb, 1.5), D = F(t3 + tb, -1.5);
      g.quadOut([A[0], H(...A) + ya, A[1]], [B[0], H(...B) + ya, B[1]], [C[0], H(...C) + yb, C[1]], [D[0], H(...D) + yb, D[1]], 0, 1, 0);
    }
  }
  return { t2, t3 };
}

/** Greenery: vertices with a negative red bend away from a body (world-brush.ts bendMarked; the near plain material). */
function limpFrom(g: Geo, from: number) {
  for (let i = from * 3; i < g.c.length; i += 3) g.c[i] = -Math.max(0.004, g.c[i]);
}

/** A strip lying on the ground from a to b, w wide (walks and drives), in pieces that follow the slope. */
function strip(k: Kit, g: Geo, a: XZ, b: XZ, w: number) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (L < 0.3) return;
  const tx = (b[0] - a[0]) / L, tz = (b[1] - a[1]) / L, nx = -tz * (w / 2), nz = tx * (w / 2), n = Math.ceil(L / 2.5);
  const at = (t: number, s: number): [number, number, number] => {
    const x = a[0] + tx * t + nx * s, z = a[1] + tz * t + nz * s;
    return [x, k.world.heightAt(x, z) + 0.035, z];
  };
  for (let i = 0; i < n; i++) {
    const t0 = (L * i) / n, t1 = (L * (i + 1)) / n;
    g.quadOut(at(t0, 1), at(t0, -1), at(t1, -1), at(t1, 1), 0, 1, 0, [0, 0, w, 0, w, t1 - t0, 0, t1 - t0]);
  }
}

function inAny(x: number, z: number, near: Building[]) {
  return near.some((o) => pointInPoly(x, z, o.poly));
}

export function yard(k: Kit, near: Kit, b: Building, porchD: number, heights: boolean) {

  const door = k.doors.filter((d: KitDoor) => d.bid === b.id).sort((p, q) => Number(!!q.main) - Number(!!p.main))[0];
  if (!door) return;
  const pav = pavementOf(k.world.data), H = k.world.heightAt;
  let h = 0;
  for (let i = 0; i < b.id.length; i++) h = Math.imul(h ^ b.id.charCodeAt(i), 0x2c1b3c6d) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x297a2d39) >>> 0;
  const r = (s: number) => ((h >>> s) % 100) / 100;
  if (!shapes) {
    const look = seasonAt(), green = look.hedge.clone();
    shapes = { hedge: hedgeBlock(0.9, 0.75, green), shrub: [0, 1, 2].map((i) => ball(0.45 + i * 0.1, 0.42 + i * 0.08, green, i * 13)) };
  }
  let nx = door.nx, nz = door.nz, tx = -nz, tz = nx; // out from the front wall, and along it
  const ob = obb(b.poly);
  let W = Math.min(ob.L, ob.W) + 1.5; // the front is the narrow end (front gables)
  let wall: XZ = [door.x - nx * 0.5, door.z - nz * 0.5];
  const P = (t: number, s: number): XZ => [wall[0] + nx * t + tx * s, wall[1] + nz * t + tz * s];
  const others = k.world.data.buildings.filter((o) => o !== b && Math.abs(o.poly[0][0] - wall[0]) < 40 && Math.abs(o.poly[0][1] - wall[1]) < 40);
  const g = near.g.plain;

  // the sidewalk: straight out from the door
  let side = 0;
  for (let t = porchD + 0.8; t < 26; t += 0.4) {
    const [x, z] = P(t, 0);
    if (pav.depth(x, z) > 0) {
      side = t;
      break;
    }
    if (inAny(x, z, others)) break;
  }
  let walkS = 0, porch = porchD;
  const walk = (a: XZ, c: XZ) => {
    strip(k, g.setCol(WALK), a, c, 1.1);
    walks.push({ a, b: c, w: 1.1 });
  };
  if (side) walk(P(porchD > 0 ? 0.6 : 0.9, 0), P(side + 0.1, 0));
  else {
    // the door is on the side of the house (or faces the neighbours): the yard is on whichever other face looks onto a
    // sidewalk, and the walk comes round from the door
    let cx = 0, cz = 0;
    for (const p of b.poly) (cx += p[0] / b.poly.length), (cz += p[1] / b.poly.length);
    let best = 26, pick: { d: XZ; o: XZ } | null = null;
    for (const d of [[tx, tz], [-tx, -tz], [-nx, -nz]] as XZ[]) {
      let m = -1e9;
      for (const p of b.poly) m = Math.max(m, (p[0] - cx) * d[0] + (p[1] - cz) * d[1]);
      const o: XZ = [cx + d[0] * m, cz + d[1] * m];
      for (let t = 0.8; t < best; t += 0.4) {
        const x = o[0] + d[0] * t, z = o[1] + d[1] * t;
        if (inAny(x, z, others)) break;
        if (pav.depth(x, z) > 0) {
          (best = t), (pick = { d, o });
          break;
        }
      }
    }
    if (pick) {
      const D: XZ = [door.x + door.nx * 0.9, door.z + door.nz * 0.9];
      (nx = pick.d[0]), (nz = pick.d[1]), (tx = -nz), (tz = nx), (wall = pick.o), (side = best), (porch = 0);
      let s0 = 1e9, s1 = -1e9;
      for (const p of b.poly) {
        const s = (p[0] - wall[0]) * tx + (p[1] - wall[1]) * tz;
        (s0 = Math.min(s0, s)), (s1 = Math.max(s1, s));
      }
      W = Math.max(Math.abs(s0), Math.abs(s1)) * 2 + 1.5;
      walkS = (D[0] - wall[0]) * tx + (D[1] - wall[1]) * tz;
      const tD = (D[0] - wall[0]) * nx + (D[1] - wall[1]) * nz;
      let ok = true;
      for (let t = tD; ok && t < side; t += 0.5) {
        const [x, z] = P(t, walkS);
        if (pointInPoly(x, z, b.poly) || inAny(x, z, others) || (t < side - 0.6 && pav.depth(x, z) > 0)) ok = false;
      }
      if (ok) {
        walk([door.x, door.z], D);
        walk(P(tD - 0.55, walkS), P(side + 0.1, walkS));
      } else walkS = 1e3;
    }
  }

  // along the sidewalk: hedge, fence or nothing, with a gap for the walk
  const lot = side - 0.55, kind = side < 3.5 ? 0 : heights ? [0, 1, 1, 1, 4, 0][Math.floor(r(3) * 6)] : [0, 0, 1, 2, 2, 3, 4][Math.floor(r(3) * 7)];
  const yaw = Math.atan2(-tz, tx); // Geo.box and a y rotation: local x along the front
  const drives = lanesNear(k, wall[0], wall[1]);
  const free = (x: number, z: number) => pav.clear(x, z, 0.45) && !inAny(x, z, others) && !pointInPoly(x, z, b.poly) && !onLane(x, z, drives, 0.3) && !kept(x, z, 0.45);

  // how far the house reaches back from its front wall
  let depth = 0;
  for (const p of b.poly) depth = Math.max(depth, -((p[0] - wall[0]) * nx + (p[1] - wall[1]) * nz));
  // is a 2.7 m lane at s, from t0 to t1, clear of every house and garage (but skip) and of paving short of the sidewalk
  const lane = (s: number, t0: number, t1: number) => {
    for (let t = t0; t <= t1; t += 0.5)
      for (const q of [-1.45, 0, 1.45]) {
        const [x, z] = P(t, s + q);
        if (pointInPoly(x, z, b.poly) || inAny(x, z, others) || onLane(x, z, drives, 1) || (t < side - 0.6 && pav.depth(x, z) > 0)) return false;
      }
    return true;
  };

  // the driveway: back to the garage when one stands behind within 30 m, else down the clearer side of the house into
  // the back yard (most houses here have one; the garage behind is often not mapped). It runs past the side of the house.
  let driveS: number | null = null;
  const col = DRIVE[(h >>> 7) % 2], hw = W / 2 - 0.75;
  // a garage's drive (garageRoute) that comes out across this front
  if (side)
    for (const l of drives) {
      const t = (l.b[0] - wall[0]) * nx + (l.b[1] - wall[1]) * nz, s = (l.b[0] - wall[0]) * tx + (l.b[1] - wall[1]) * tz;
      if (Math.abs(t - side) < 1.5 && Math.abs(s) < W / 2 + 4) driveS = s;
    }
  const own = driveS === null;
  if (side && driveS === null && !heights && r(25) < 0.75) {
    const first = r(26) < 0.5 ? 1 : -1;
    for (const sg of [first, -first]) {
      const sD = sg * (hw + 1.65);
      for (const t0 of [-depth - 3, -2]) if (driveS === null && lane(sD, t0, side - 0.1)) {
        driveS = sD;
        strip(k, g.setCol(col), P(t0, sD), P(side + 0.1, sD), 2.7);
      }
      if (driveS !== null) break;
    }
  }
  if (driveS !== null) {
    const s = driveS;
    const { t2, t3 } = kerbApron(k, g.setCol(col), pav, (t, q) => P(t, s + q), side, own), kerb = t3 > 0;
    // trash carts: out on the grass strip by the kerb (collection day), or at the end of the drive
    const atKerb = kerb && t3 - t2 > 1.2 && r(15) < 0.55;
    if (r(17) < 0.7)
      for (let i = 0; i < 1 + (h % 2); i++) {
        const out = s > 0 ? 1 : -1, [x, z] = atKerb ? P((t2 + t3) / 2 - 0.15, s - out * (2.1 + i * 0.75)) : P(side - 1.0 - i * 0.75, s + out * 1.85);
        if (!pav.clear(x, z, atKerb ? 0.38 : 0.5) || inAny(x, z, others) || pointInPoly(x, z, b.poly)) continue;
        later.push(() => cartAt(k, g, x, z, yaw, CARTS[(h >>> (19 + i)) % 3], [...others, b]));
      }
  } else if (r(21) < 0.55)
    // no drive: the carts stand beside the house, just behind its front
    for (let i = 0; i < 2; i++) {
      const sg = r(22) < 0.5 ? 1 : -1, [x, z] = P(-0.8 - i * 0.75, sg * (W / 2 + 0.15));
      if (!pav.clear(x, z, 0.5) || inAny(x, z, others) || pointInPoly(x, z, b.poly) || pointInPoly(x + nx * 0.4, z + nz * 0.4, b.poly)) continue;
      later.push(() => cartAt(k, g, x, z, yaw, CARTS[(h >>> (19 + i)) % 3], [...others, b]));
    }

  // the front fence or hedge, with gaps for the walk and the drive
  // (none when no walk reaches the sidewalk: it would shut the yard)
  if (kind && walkS !== 1e3) later.push(() => fence(k, g, kind, P(lot, -W / 2 - 1.2), P(lot, W / 2 + 1.2), (x, z, t) => Math.abs(t - W / 2 - 1.2 - walkS) > 0.9 && (driveS === null || Math.abs(t - W / 2 - 1.2 - driveS) > 1.75) && free(x, z)));

  // one side lot line per house (its right-hand side, so a line is drawn once): the front fence carried back, or a
  // chain-link or board fence from beside the house to the back
  const sideKind = kind >= 2 ? 3 : kind === 1 ? (r(29) < 0.6 ? 1 : 3) : [0, 0, 3, 3, 5][Math.floor(r(29) * 5)];
  const sS = driveS === null ? (r(30) < 0.5 ? 1 : -1) * (hw + 1.4) : driveS + (driveS > 0 ? 1.75 : -1.75);
  if (sideKind) {
    const t0 = kind && side ? lot : -1.2, t1 = -depth - 4;
    later.push(() => fence(k, g, sideKind, P(t0, sS), P(t1, sS), (x, z) => free(x, z)));
  }

  // evergreen shrubs either side of the porch steps
  const shrubs = heights ? 4 : Math.floor(r(9) * 4);
  for (let i = 0; i < shrubs; i++) later.push(() => {
    const s = (i % 2 ? 1 : -1) * (1.5 + Math.floor(i / 2) * 1.2 + r(11 + i) * 0.4), [x, z] = P((porch > 0 ? porch : 0.2) + 0.55, s);
    if (Math.abs(s) > W / 2 - 0.6 || !pav.clear(x, z, 0.8) || inAny(x, z, others) || (side && porch + 0.55 > side - 0.8) || kept(x, z, 0.7)) return;
    const n0 = g.count, sh = shapes!.shrub[(h >>> (13 + i)) % 3], y = H(x, z) - 0.05;
    g.setCol("#ffffff").add(sh, new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), i * 1.7), new THREE.Vector3(1, 1, 1)), "geo");
    tint(g, n0, seasonAt().hedge.clone().lerp(new THREE.Color(i % 3 ? 0x4c6a3a : 0x35503a), 0.4));
    limpFrom(g, n0);
    addHedge({ x, z, tx, tz, hl: 0.5, hw: 0.5, y, top: 0.9, k: 1 });
  });

  // a chair or two on the porch
  // (only where the porch was not cut short for the sidewalk: building-from-spec.ts room())
  const whole = [-W / 2 + 0.6, 0, W / 2 - 0.6].every((s) => [0.5, porch, porch + 1.3].every((t) => pav.clear(...P(t, s), 0.3)));
  if (porch > 1.5 && whole && r(23) < 0.5)
    for (let i = 0; i < 1 + (h % 2); i++) {
      const t = porch * 0.5, s = (i ? -1 : 1) * (1.7 + r(25) * 0.6), y = door.y, [x, z] = P(t, s);
      g.setCol(CHAIRS[(h >>> (27 + i)) % 4]);
      g.box(x, y + 0.4, z, 0.55, 0.06, 0.55, yaw);
      const [bx, bz] = P(t - 0.25, s);
      g.box(bx, y + 0.4, bz, 0.55, 0.5, 0.06, yaw);
      for (const [a, c] of [[-0.24, -0.22], [0.24, -0.22], [-0.24, 0.22], [0.24, 0.22]]) {
        const [lx, lz] = P(t + c, s + a);
        g.box(lx, y, lz, 0.05, 0.4, 0.05, yaw);
      }
    }
}

/**
 * A fence or hedge from A to B along a lot line, in runs where ok(x, z, distance from A) holds: 1 clipped hedge (soft:
 * world-brush addHedge), 2 white picket, 3 chain-link, 4 iron bars, 5 board fence (backyards). Posts get colliders.
 */
function fence(k: Kit, g: Geo, kind: number, A: XZ, B: XZ, ok: (x: number, z: number, t: number) => boolean) {
  const L = Math.hypot(B[0] - A[0], B[1] - A[1]);
  if (L < 1) return;
  const ux = (B[0] - A[0]) / L, uz = (B[1] - A[1]) / L, nx = uz, nz = -ux, H = k.world.heightAt, yaw = Math.atan2(-uz, ux);
  const at = (t: number): XZ => [A[0] + ux * t, A[1] + uz * t];
  const spans: [number, number][] = [];
  let run: number | null = null;
  for (let t = 0; t <= L + 0.01; t += 0.5) {
    const [x, z] = at(t), good = ok(x, z, t);
    if (good && run === null) run = t;
    if ((!good || t + 0.5 > L + 0.01) && run !== null) {
      const end = good ? t : t - 0.5;
      if (end - run > 1.9) spans.push([run, end]);
      run = null;
    }
  }
  for (const [s0, s1] of spans) {
    const S = s1 - s0;
    if (kind === 1) {
      // clipped privet or yew in blocks of up to 4 m, each on its own ground (world-brush: you push through it). The
      // block is 1.04 m long per metre: scaled down so it ends where the span does
      const n = Math.ceil(S / 4), Lb = S / n;
      for (let i = 0; i < n; i++) {
        const [bx, bz] = at(s0 + Lb * (i + 0.5)), by = Math.min(H(...at(s0 + Lb * i)), H(bx, bz), H(...at(s0 + Lb * (i + 1))));
        const n0 = g.count;
        g.setCol("#ffffff").add(shapes!.hedge, new THREE.Matrix4().compose(new THREE.Vector3(bx, by - 0.05, bz), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(Lb / 1.04 + 0.02, 1, 1)), "geo");
        tint(g, n0, seasonAt().hedge);
        limpFrom(g, n0);
        addHedge({ x: bx, z: bz, tx: ux, tz: uz, hl: Lb / 2, hw: 0.4, y: by, top: 0.9 });
      }
      continue;
    }
    const col = kind === 2 ? PICKET : kind === 3 ? CHAIN : kind === 4 ? IRON : BOARD[Math.round(A[0] * 7 + A[1] * 3) & 1];
    const top = kind === 2 ? 0.95 : kind === 3 ? 1.15 : kind === 4 ? 1.1 : 1.8;
    g.setCol(kind === 5 ? "#6d5a48" : col);
    for (let t = s0; t <= s1 + 0.01; t += Math.max(0.6, S / Math.ceil(S / 2.4))) {
      const [x, z] = at(t);
      g.box(x, H(x, z) - 0.05, z, kind === 2 || kind === 5 ? 0.09 : 0.06, top + 0.1, kind === 2 || kind === 5 ? 0.09 : 0.06, yaw);
      k.colliders.push({ minX: x - 0.15, maxX: x + 0.15, minZ: z - 0.15, maxZ: z + 0.15, minY: H(x, z) - 0.1, maxY: H(x, z) + top });
    }
    g.setCol(col);
    // rails in pieces of up to 2.4 m (post to post), each following the ground
    const np = Math.ceil(S / 2.4);
    const rail = (dy: number, th: number, both = false) => {
      for (let i = 0; i < np; i++) {
        const [ax, az] = at(s0 + (S * i) / np), [bx, bz] = at(s0 + (S * (i + 1)) / np), ya = H(ax, az), yb = H(bx, bz);
        g.quadOut([ax, ya + dy, az], [bx, yb + dy, bz], [bx, yb + dy + th, bz], [ax, ya + dy + th, az], nx, 0, nz);
        if (both) g.quadOut([bx, yb + dy, bz], [ax, ya + dy, az], [ax, ya + dy + th, az], [bx, yb + dy + th, bz], -nx, 0, -nz);
      }
    };
    if (kind === 2) {
      // pickets: one slat every 0.16 m, pointed tops
      rail(0.22, 0.07, true), rail(0.7, 0.07, true);
      for (let t = s0 + 0.08; t < s1; t += 0.16) {
        const [x, z] = at(t), y0 = H(x, z) + 0.06, a: XZ = [x - ux * 0.04, z - uz * 0.04], c: XZ = [x + ux * 0.04, z + uz * 0.04];
        g.quadOut([a[0], y0, a[1]], [c[0], y0, c[1]], [c[0], y0 + top - 0.12, c[1]], [a[0], y0 + top - 0.12, a[1]], nx, 0, nz);
        g.triOut([a[0], y0 + top - 0.12, a[1]], [c[0], y0 + top - 0.12, c[1]], [x, y0 + top, z], nx, 0, nz);
        g.quadOut([c[0], y0, c[1]], [a[0], y0, a[1]], [a[0], y0 + top - 0.12, a[1]], [c[0], y0 + top - 0.12, c[1]], -nx, 0, -nz);
      }
    } else if (kind === 3) {
      // chain-link: top rail and a grey mesh (a see-through texture would need its own material; read as a dim panel)
      rail(top - 0.05, 0.05, true);
      g.setCol("#7f8483", 0.9);
      rail(0.05, top - 0.12, true);
    } else if (kind === 4) {
      // iron: rails and square bars every 0.14 m
      rail(0.12, 0.04, true), rail(top - 0.1, 0.04, true);
      for (let t = s0 + 0.07; t < s1; t += 0.14) {
        const [x, z] = at(t);
        const y0 = H(x, z), p: V3 = [x - ux * 0.012, y0, z - uz * 0.012], q: V3 = [x + ux * 0.012, y0, z + uz * 0.012];
        g.quadOut(p, q, [q[0], y0 + top - 0.02, q[2]], [p[0], y0 + top - 0.02, p[2]], nx, 0, nz);
        g.quadOut(q, p, [p[0], y0 + top - 0.02, p[2]], [q[0], y0 + top - 0.02, q[2]], -nx, 0, -nz);
      }
    } else rail(0.05, top - 0.05, true); // boards
  }
}

/** A cart where it keeps off every walk and door way and leaves 1.2 m to pass a house beside it. */
function cartAt(k: Kit, g: Geo, x: number, z: number, yaw: number, col: string, near: Building[]) {
  if (kept(x, z, 0.6)) return;
  for (let a = 0; a < 8; a++) {
    const c = Math.cos((a * Math.PI) / 4) * 1.55, s = Math.sin((a * Math.PI) / 4) * 1.55;
    if (inAny(x + c, z + s, near) && inAny(x - c, z - s, near)) return;
  }
  cart(k, g, x, k.world.heightAt(x, z), z, yaw, col);
}

/** A wheeled trash cart, lid shut. */
function cart(k: Kit, g: Geo, x: number, y: number, z: number, yaw: number, col: string) {
  g.setCol(col).box(x, y, z, 0.6, 1.0, 0.7, yaw);
  g.box(x, y + 1.0, z, 0.64, 0.05, 0.74, yaw);
  k.colliders.push({ minX: x - 0.35, maxX: x + 0.35, minZ: z - 0.35, maxZ: z + 0.35, minY: y, maxY: y + 1.05 });
}

/** Colours a piece added with a white col: its own shading (src colours are not kept by Geo.add) from height. */
function tint(g: Geo, from: number, c: THREE.Color) {
  let lo = Infinity, hi = -Infinity;
  for (let i = from; i < g.count; i++) (lo = Math.min(lo, g.p[i * 3 + 1])), (hi = Math.max(hi, g.p[i * 3 + 1]));
  for (let i = from; i < g.count; i++) {
    const f = 0.6 + 0.45 * ((g.p[i * 3 + 1] - lo) / Math.max(0.1, hi - lo)) + (((i * 7919) % 13) / 13 - 0.5) * 0.12;
    g.c[i * 3] = c.r * f;
    g.c[i * 3 + 1] = c.g * f;
    g.c[i * 3 + 2] = c.b * f;
  }
}
