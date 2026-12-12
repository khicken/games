// Front yards of the houses off campus (Street View, May 2026, of Coltman, East 120th, Wade Park Avenue, East 103rd,
// Murray Hill, Fairview, Harcourt): a concrete walk from the porch steps to the sidewalk, a driveway to the garage
// behind, a hedge or a picket, chain-link or iron fence along the sidewalk with a gap for the walk, evergreen shrubs
// along the porch, trash carts at the side, a chair or two on the porch. Which house has what: invented, by id.
// Everything goes into the near kit (nearKit: drawn close up only) except colliders and hedges to wade through.

import * as THREE from "three";
import type { Building, XZ } from "./contracts";
import { type Kit, type KitDoor } from "./buildings-kit";
import type { Geo } from "./buildings-geo";
import { obb } from "./buildings-shape";
import { ball, hedgeBlock } from "./details-garden";
import { pavementOf } from "./pavement";
import { seasonAt } from "./season";
import { addHedge } from "./world-brush";
import { pointInPoly } from "./world-geom";

const WALK = "#b8b3a9", DRIVE = ["#77746f", "#a9a49a"], PICKET = "#f2f0ea", CHAIN = "#9a9c9a", IRON = "#1f2021";
const CARTS = ["#2a5d9a", "#2b2e2c", "#3d5a3a"]; // Cleveland: blue recycling, black or green trash
const CHAIRS = ["#f3f1ea", "#2f3a33", "#7a5a3e", "#3a4a6a"];

let shapes: { hedge: THREE.BufferGeometry; shrub: THREE.BufferGeometry[] } | null = null;
const garages = new Map<string, Building[]>(); // 30 m squares
const used = new Set<string>(); // garages that already have a driveway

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
    g.quad(at(t0, 1), at(t0, -1), at(t1, -1), at(t1, 1), [0, 0, w, 0, w, t1 - t0, 0, t1 - t0]);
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
  if (!garages.size)
    for (const o of k.world.data.buildings) {
      if (o.kind !== "garage" || o.name) continue;
      const id = Math.floor(o.poly[0][0] / 30) + "," + Math.floor(o.poly[0][1] / 30);
      garages.set(id, [...(garages.get(id) ?? []), o]);
    }
  const nx = door.nx, nz = door.nz, tx = -nz, tz = nx; // out from the front wall, and along it
  const ob = obb(b.poly), W = Math.min(ob.L, ob.W) + 1.5; // the front is the narrow end (front gables)
  const wall: XZ = [door.x - nx * 0.5, door.z - nz * 0.5];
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
  if (side) strip(k, g.setCol(WALK), P(porchD > 0 ? 0.6 : 0.9, 0), P(side + 0.1, 0), 1.1);

  // along the sidewalk: hedge, fence or nothing, with a gap for the walk
  const lot = side - 0.55, kind = side < 3.5 ? 0 : heights ? [0, 1, 1, 1, 4, 0][Math.floor(r(3) * 6)] : [0, 0, 1, 2, 2, 3, 4][Math.floor(r(3) * 7)];
  const spans: [number, number][] = [];
  if (kind) {
    let run: number | null = null;
    for (let s = -W / 2; s <= W / 2 + 0.01; s += 0.5) {
      const [x, z] = P(lot, s), ok = Math.abs(s) > 0.9 && pav.clear(x, z, 0.45) && !inAny(x, z, others) && !pointInPoly(x, z, b.poly);
      if (ok && run === null) run = s;
      if (!ok && run !== null) {
        if (s - 0.5 - run > 0.9) spans.push([run, s - 0.5]);
        run = null;
      }
    }
    if (run !== null && W / 2 - run > 0.9) spans.push([run, W / 2]);
  }
  const yaw = Math.atan2(-tz, tx); // Geo.box and a y rotation: local x along the front
  for (const [s0, s1] of spans) {
    const L = s1 - s0, m = (s0 + s1) / 2, [cx, cz] = P(lot, m), y = H(cx, cz);
    if (kind === 1) {
      // clipped privet or yew, one block (world-brush: you push through it)
      const n0 = g.count;
      g.setCol("#ffffff").add(shapes.hedge, new THREE.Matrix4().compose(new THREE.Vector3(cx, y - 0.05, cz), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(L, 1, 1)), "geo");
      tint(g, n0, seasonAt().hedge);
      limpFrom(g, n0);
      addHedge({ x: cx, z: cz, tx, tz, hl: L / 2, hw: 0.4, y, top: 0.9 });
      continue;
    }
    const col = kind === 2 ? PICKET : kind === 3 ? CHAIN : IRON, top = kind === 2 ? 0.95 : kind === 3 ? 1.15 : 1.1;
    g.setCol(col);
    for (let s = s0; s <= s1 + 0.01; s += Math.max(0.6, L / Math.ceil(L / 2.4))) {
      const [x, z] = P(lot, s);
      g.box(x, H(x, z) - 0.05, z, kind === 2 ? 0.09 : 0.06, top + 0.1, kind === 2 ? 0.09 : 0.06, yaw);
      k.colliders.push({ minX: x - 0.15, maxX: x + 0.15, minZ: z - 0.15, maxZ: z + 0.15, minY: H(x, z) - 0.1, maxY: H(x, z) + top });
    }
    const [ax, az] = P(lot, s0), [bx, bz] = P(lot, s1), ya = H(ax, az), yb = H(bx, bz);
    const rail = (dy: number, th: number) => g.quadOut([ax, ya + dy, az], [bx, yb + dy, bz], [bx, yb + dy + th, bz], [ax, ya + dy + th, az], nx, 0, nz);
    if (kind === 2) {
      // pickets: one slat every 0.16 m, pointed tops
      rail(0.22, 0.07), rail(0.7, 0.07);
      for (let s = s0 + 0.08; s < s1; s += 0.16) {
        const [x, z] = P(lot + 0.04, s), y0 = H(x, z) + 0.06, a: XZ = [x - tx * 0.04, z - tz * 0.04], c: XZ = [x + tx * 0.04, z + tz * 0.04];
        g.quadOut([a[0], y0, a[1]], [c[0], y0, c[1]], [c[0], y0 + top - 0.12, c[1]], [a[0], y0 + top - 0.12, a[1]], nx, 0, nz);
        g.triOut([a[0], y0 + top - 0.12, a[1]], [c[0], y0 + top - 0.12, c[1]], [x, y0 + top, z], nx, 0, nz);
        g.quadOut([c[0], y0, c[1]], [a[0], y0, a[1]], [a[0], y0 + top - 0.12, a[1]], [c[0], y0 + top - 0.12, c[1]], -nx, 0, -nz);
      }
    } else if (kind === 3) {
      // chain-link: top rail and a grey mesh (a see-through texture would need its own material; read as a dim panel)
      rail(top - 0.05, 0.05);
      g.setCol("#7f8483", 0.9);
      rail(0.05, top - 0.12);
      g.quadOut([bx, yb + 0.05, bz], [ax, ya + 0.05, az], [ax, ya + top - 0.07, az], [bx, yb + top - 0.07, bz], -nx, 0, -nz);
    } else {
      // iron: rails and square bars every 0.14 m
      rail(0.12, 0.04), rail(top - 0.1, 0.04);
      for (let s = s0 + 0.07; s < s1; s += 0.14) {
        const [x, z] = P(lot, s);
        g.box(x, H(x, z), z, 0.025, top - 0.02, 0.025, yaw);
      }
    }
  }

  // evergreen shrubs either side of the porch steps
  const shrubs = heights ? 4 : Math.floor(r(9) * 4);
  for (let i = 0; i < shrubs; i++) {
    const s = (i % 2 ? 1 : -1) * (1.5 + Math.floor(i / 2) * 1.3 + r(11 + i) * 0.4), [x, z] = P(porchD + 0.55, s);
    if (Math.abs(s) > W / 2 - 0.6 || !pav.clear(x, z, 0.6) || inAny(x, z, others) || (side && porchD + 0.55 > side - 0.8)) continue;
    const n0 = g.count, sh = shapes.shrub[(h >>> (13 + i)) % 3], y = H(x, z) - 0.05;
    g.setCol("#ffffff").add(sh, new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), i * 1.7), new THREE.Vector3(1, 1, 1)), "geo");
    tint(g, n0, seasonAt().hedge.clone().lerp(new THREE.Color(i % 3 ? 0x4c6a3a : 0x35503a), 0.4));
    limpFrom(g, n0);
    addHedge({ x, z, tx, tz, hl: 0.5, hw: 0.5, y, top: 0.9, k: 1 });
  }

  // a driveway to the garage behind, past the side of the house
  const cell = (x: number, z: number) => garages.get(Math.floor(x / 30) + "," + Math.floor(z / 30)) ?? [];
  let gar: Building | null = null, gd = 30;
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++)
      for (const o of cell(wall[0] + i * 30, wall[1] + j * 30)) {
        const d = Math.hypot(o.poly[0][0] - wall[0], o.poly[0][1] - wall[1]);
        if (!used.has(o.id) && d < gd) (gd = d), (gar = o);
      }
  if (gar && side) {
    let cx = 0, cz = 0;
    for (const p of gar.poly) (cx += p[0] / gar.poly.length), (cz += p[1] / gar.poly.length);
    // where the garage stands across the front, and how far behind
    const s = (cx - wall[0]) * tx + (cz - wall[1]) * tz, back = -((cx - wall[0]) * nx + (cz - wall[1]) * nz);
    const a = P(-back, s), e = P(side + 0.1, s);
    let clear = back > 2 && Math.abs(s) < 14;
    for (let t = 0; clear && t <= 1; t += 0.05) {
      const x = a[0] + (e[0] - a[0]) * t, z = a[1] + (e[1] - a[1]) * t;
      for (const q of [-1.6, 1.6]) if (pointInPoly(x + tx * q, z + tz * q, b.poly) || others.some((o) => o !== gar && pointInPoly(x + tx * q, z + tz * q, o.poly))) clear = false;
    }
    if (clear) {
      used.add(gar.id);
      strip(k, g.setCol(DRIVE[(h >>> 7) % 2]), a, e, 2.7);
      // trash carts at the end of the drive, beside it on the grass
      if (r(17) < 0.55)
        for (let i = 0; i < 2; i++) {
          const [x, z] = P(side - 1.0 - i * 0.75, s + (s > 0 ? 1.85 : -1.85));
          if (!pav.clear(x, z, 0.5) || inAny(x, z, others) || pointInPoly(x, z, b.poly)) continue;
          const y = H(x, z);
          g.setCol(CARTS[(h >>> (19 + i)) % 3]).box(x, y, z, 0.6, 1.0, 0.7, yaw);
          g.box(x, y + 1.0, z, 0.64, 0.05, 0.74, yaw);
          k.colliders.push({ minX: x - 0.35, maxX: x + 0.35, minZ: z - 0.35, maxZ: z + 0.35, minY: y, maxY: y + 1.05 });
        }
    }
  }

  // a chair or two on the porch
  // (only where the porch was not cut short for the sidewalk: building-from-spec.ts room())
  const whole = [-W / 2 + 0.6, 0, W / 2 - 0.6].every((s) => [0.5, porchD, porchD + 1.3].every((t) => pav.clear(...P(t, s), 0.3)));
  if (porchD > 1.5 && whole && r(23) < 0.5)
    for (let i = 0; i < 1 + (h % 2); i++) {
      const t = porchD * 0.5, s = (i ? -1 : 1) * (1.7 + r(25) * 0.6), y = door.y, [x, z] = P(t, s);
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
