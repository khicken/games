// World: campus ground, paths, water, trees and props, plus collision and spatial queries.
// Buildings are added separately by buildings.ts, which registers its boxes through addColliders().

import * as THREE from "three";
import type { CampusData, Collider, Quality, World, Zone } from "./contracts";
import { CAMPUS, CAMPUS_EXTRA, type CampusExtra } from "./data/campus";
import { walkSurface } from "./data/walks";
import { TREES } from "./data/trees";
import { SPORT_STANDS } from "./sports-data";
import { ENV } from "./render-env";
import { QUALITY } from "./render";
import { createGround, SURF } from "./world-ground";
import { createGrass } from "./world-grass";
import { createHorizon } from "./world-horizon";
import { createBridges } from "./world-bridges";
import { createPaths } from "./world-paths";
import { createRail } from "./world-rail";
import { createDetails } from "./details";
import { createProps } from "./world-props";
import { createStairs, stairPaths } from "./world-stairs";
import { createTerrain, pointInPoly } from "./world-geom";
import { type Brush, createBrush, resetHedges } from "./world-brush";
import { createTrees } from "./world-trees";
import { createSteam } from "./world-steam";
import { createWater } from "./world-water";

const CELL = 8; // spatial hash cell (m)
const STEP_UP = 0.45; // boxes whose top is within this of the feet are stepped onto, not pushed against
const EDGE = 12; // soft boundary inset from the data bounds (m)

export interface WorldExtra {
  /** Trunks, low branches and hedges: what bends and what stops you. */
  brush: Brush;
  /** Water surface y at a point or NaN. */
  waterAt(x: number, z: number): number;
  /** Number of registered colliders (debug). */
  colliderCount(): number;
  /** Drop colliders registered after the first n (a finished game session's props), keeping the campus itself. */
  trimColliders(n: number): void;
  /** No more grass within r of (x, z): something was built there. */
  mow(x: number, z: number, r: number): void;
  /** Extra collision geometry outside the static hash (building interiors, interiors.ts), or null. */
  setCollisionExt(ext: CollisionExt | null): void;
  /** Things that move and stop you like walls (drivable cars, life-cars.ts): pushes pos out, true if it touched. */
  setMovers(collide: ((pos: THREE.Vector3, radius: number, height: number) => boolean) | null): void;
  /** Swimmer i (0..3) ripples on the water: position, velocity m/s, strength 0..1; wakes(n) draws the first n. */
  wake(i: number, x: number, z: number, vx: number, vz: number, k: number): void;
  wakes(n: number): void;
  /** Indoor pool water: the lagoon's shader (ripples, wakes) in pool blue. Shared material. */
  poolMaterial(): THREE.Material;
}

/** A swappable collision provider consulted after the static boxes by collide / floorAt / raycast. */
export interface CollisionExt {
  collide(pos: THREE.Vector3, radius: number, height: number): boolean;
  /** Highest walkable top under (x, z) at most STEP_UP above y, or `f` if none is higher. */
  floorAt(x: number, z: number, y: number, radius: number, f: number): number;
  /** Distance along unit d to the first hit within maxDist, or -1. */
  raycast(o: THREE.Vector3, d: THREE.Vector3, maxDist: number): number;
  /** A pool inside (the Veale Natatorium): like World.swimAt. */
  swimAt?(x: number, z: number, y: number, out: { level: number; bed: number }): boolean;
}

/** Builds the world in steps (drive it with runSteps / drain from loading.ts); yields each finished group. */
export function* createWorld(scene: THREE.Scene, data: CampusData, quality: Quality): Generator<THREE.Object3D | void, World & WorldExtra, void> {
  const group = new THREE.Group();
  group.name = "world";
  resetHedges();
  if (data === CAMPUS) {
    data.trees = TREES; // the surveyed trees (scripts/build-trees.mjs), not campus.ts's
    data.buildings = data.buildings.filter((b) => !SPORT_STANDS.has(b.id)); // bleachers, dugouts: details-sports.ts
  }
  // The data grid is 5 m: mesh it 1:1 (10 m on low), the same triangle counts as the old 10 m grid at 2x / 1x.
  const terrain = createTerrain(data, data.terrain.step <= 5 ? (quality === "low" ? 0.5 : 1) : quality === "low" ? 1 : 2);
  const extra: WorldDataExtra = data === CAMPUS ? CAMPUS_EXTRA : synthExtra(data);

  const ground = yield* createGround(data, terrain, quality, extra.far);
  yield ground.group;
  const paths = yield* createPaths(data, terrain, extra.pathFlags, stairPaths(data, extra.stairs), extra.pathY, data === CAMPUS ? CAMPUS_EXTRA.lanes : undefined, data === CAMPUS ? walkSurface() : undefined);
  yield paths.group;
  const stairs = createStairs(data, terrain, extra.stairs, paths.paving.at);
  yield stairs.group;
  const rail = createRail(data, extra, terrain);
  yield rail.group;
  const bridges = createBridges(data, extra, terrain);
  yield bridges.group;
  const water = createWater(data, extra.waterY, (x, z, i) => pointInPoly(x, z, data.areas[i].poly, data.areas[i].holes), extra.streams);
  yield water.group;
  const trees = createTrees(data.trees, terrain, quality);
  yield trees.group;
  const props = yield* createProps(data.props, terrain, quality, paths.paving.at);
  yield props.group;
  const details = data === CAMPUS ? yield* createDetails(data, terrain) : null; // signs and small things
  yield details?.group;
  const qq = QUALITY[quality];
  const grass = createGrass(data, terrain, ground, qq.grass, qq.grassSpacing);
  yield grass.mesh ?? undefined;
  const steam = data === CAMPUS ? createSteam(data, (x, z) => terrain.at(x, z), qq.steam) : null; // winter roof vents
  const horizon = createHorizon(terrain, extra.far, ground.farAt, quality);
  yield horizon.group;
  group.add(ground.group, paths.group, stairs.group, rail.group, bridges.group, water.group, trees.group, props.group, horizon.group);
  if (grass.mesh) group.add(grass.mesh);
  if (details) group.add(details.group);
  if (steam) group.add(steam.group);
  scene.add(group);

  // ---------------------------------------------------------------------------------------------
  // Colliders: spatial hash of AABB indices
  const boxes: Collider[] = [];
  const cells = new Map<number, number[]>();
  const key = (i: number, j: number) => (i + 32768) * 65536 + (j + 32768);
  let stamp = 1;
  let seenCap = 1 << 16;
  let seenArr = new Uint32Array(seenCap);
  const addColliders = (list: Collider[]) => {
    if (boxes.length + list.length > seenCap) {
      seenCap = (boxes.length + list.length) * 2;
      seenArr = new Uint32Array(seenCap);
    }
    for (const c of list) {
      const id = boxes.length;
      boxes.push(c);
      const i0 = Math.floor(c.minX / CELL), i1 = Math.floor(c.maxX / CELL), j0 = Math.floor(c.minZ / CELL), j1 = Math.floor(c.maxZ / CELL);
      for (let i = i0; i <= i1; i++)
        for (let j = j0; j <= j1; j++) {
          const k = key(i, j);
          const a = cells.get(k);
          if (a) a.push(id);
          else cells.set(k, [id]);
        }
    }
  };
  // query scratch (no allocation per frame)
  const found: number[] = [];
  const query = (x0: number, z0: number, x1: number, z1: number): number[] => {
    found.length = 0;
    stamp++;
    const i0 = Math.floor(x0 / CELL), i1 = Math.floor(x1 / CELL), j0 = Math.floor(z0 / CELL), j1 = Math.floor(z1 / CELL);
    for (let i = i0; i <= i1; i++)
      for (let j = j0; j <= j1; j++) {
        const a = cells.get(key(i, j));
        if (!a) continue;
        for (const id of a) {
          if (seenArr[id] === stamp) continue;
          seenArr[id] = stamp;
          found.push(id);
        }
      }
    return found;
  };

  addColliders(props.colliders);
  if (details) addColliders(details.colliders);
  addColliders(rail.colliders);
  addColliders(bridges.colliders);
  addColliders(stairs.colliders); // cheek walls
  // trunks and hedges (round, and soft): world-brush.ts
  const brush = createBrush(trees.bodies, (x, z) => terrain.at(x, z), quality);
  group.add(brush.group);
  // soft world edge: tall thin walls just inside the mapped area
  {
    const b = data.bounds, Hh = 400;
    addColliders([
      { minX: b.minX, minY: -100, minZ: b.minZ, maxX: b.minX + EDGE, maxY: Hh, maxZ: b.maxZ },
      { minX: b.maxX - EDGE, minY: -100, minZ: b.minZ, maxX: b.maxX, maxY: Hh, maxZ: b.maxZ },
      { minX: b.minX, minY: -100, minZ: b.minZ, maxX: b.maxX, maxY: Hh, maxZ: b.minZ + EDGE },
      { minX: b.minX, minY: -100, minZ: b.maxZ - EDGE, maxX: b.maxX, maxY: Hh, maxZ: b.maxZ },
    ]);
  }

  yield;

  // ---------------------------------------------------------------------------------------------
  const groundAt = (x: number, z: number) => {
    // the ground as it looks: the terrain, the paving laid over it, or a stair tread (walkable ground too)
    const s = stairs.at(x, z), t = terrain.at(x, z), pad = stairs.pad(x, z);
    let g = t;
    if (s > g) g = s;
    else if (Number.isNaN(s)) {
      const p = paths.paving.at(x, z);
      if (p > g) g = p;
    }
    if (pad > g) g = pad;
    return g;
  };
  const heightAt = (x: number, z: number) => {
    const g = groundAt(x, z);
    const w = water.levelAt(x, z);
    // wading: the lagoon is shallow at the edges and frozen when the snow is deep
    return Number.isNaN(w) ? g : Math.max(g, w - (ENV.snow.value > 0.6 ? 0 : 0.3));
  };

  const pathGrid = new Map<number, number[]>();
  {
    const PC = 12;
    data.paths.forEach((p, idx) => {
      for (let i = 1; i < p.pts.length; i++) {
        const [ax, az] = p.pts[i - 1], [bx, bz] = p.pts[i], hw = p.width / 2;
        const i0 = Math.floor((Math.min(ax, bx) - hw) / PC), i1 = Math.floor((Math.max(ax, bx) + hw) / PC);
        const j0 = Math.floor((Math.min(az, bz) - hw) / PC), j1 = Math.floor((Math.max(az, bz) + hw) / PC);
        for (let a = i0; a <= i1; a++)
          for (let b = j0; b <= j1; b++) {
            const k = key(a, b);
            const l = pathGrid.get(k);
            const v = idx * 4096 + i;
            if (l) l.push(v);
            else pathGrid.set(k, [v]);
          }
      }
    });
  }
  const pathKindAt = (x: number, z: number): string | null => {
    const l = pathGrid.get(key(Math.floor(x / 12), Math.floor(z / 12)));
    if (!l) return null;
    let best: string | null = null;
    for (const v of l) {
      const p = data.paths[Math.floor(v / 4096)], i = v % 4096;
      const [ax, az] = p.pts[i - 1], [bx, bz] = p.pts[i];
      const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz;
      const t = L ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L)) : 0;
      const d = Math.hypot(x - ax - dx * t, z - az - dz * t);
      if (d <= p.width / 2) {
        if (p.kind === "footway" || p.kind === "steps" || p.kind === "cycleway") return "path";
        best = "road";
      }
    }
    return best;
  };

  // fountain basins (world-props.ts: rim to 0.55 m, floor 0.12, water 0.47) are wading pools
  const fountains = data.props.filter((p) => p.kind === "fountain" && !(data === CAMPUS && Math.hypot(p.x + 51.7, p.z - 21.3) < 1)).map((p) => ({ x: p.x, z: p.z, y: terrain.at(p.x, p.z) }));

  const zoneById = new Map(data.zones.map((z) => [z.id, z]));
  let ext: CollisionExt | null = null;
  let movers: ((pos: THREE.Vector3, radius: number, height: number) => boolean) | null = null;
  const _ro = new THREE.Vector3();

  const world: World & WorldExtra = {
    data,
    group,
    heightAt,
    mow: grass.mow,
    surfaceAt(x, z) {
      if (!Number.isNaN(water.levelAt(x, z))) return ENV.snow.value > 0.6 ? "snow" : "water";
      const pk = pathKindAt(x, z);
      if (ENV.snow.value > 0.5 && pk !== "road") return "snow";
      if (pk) return pk as "path" | "road";
      const s = ground.surf(x, z);
      if (s === SURF.plaza || s === SURF.brick) return "stone";
      if (s === SURF.parking) return "road";
      if (s === SURF.track || s === SURF.dirt) return "path";
      return "grass";
    },
    addColliders,
    collide(pos, radius, height) {
      const ids = query(pos.x - radius, pos.z - radius, pos.x + radius, pos.z + radius);
      let hit = false;
      for (let pass = 0; pass < 2; pass++) {
        for (const id of ids) {
          const c = boxes[id];
          if (pos.y + height <= c.minY || pos.y >= c.maxY - STEP_UP) continue;
          const cx = Math.max(c.minX, Math.min(pos.x, c.maxX)), cz = Math.max(c.minZ, Math.min(pos.z, c.maxZ));
          let dx = pos.x - cx, dz = pos.z - cz;
          const d2 = dx * dx + dz * dz;
          if (d2 >= radius * radius) continue;
          hit = true;
          if (d2 > 1e-10) {
            const d = Math.sqrt(d2), push = radius - d;
            pos.x += (dx / d) * push;
            pos.z += (dz / d) * push;
          } else {
            // centre inside the box: leave along the shortest axis
            const l = pos.x - c.minX, r = c.maxX - pos.x, n = pos.z - c.minZ, s = c.maxZ - pos.z;
            const m = Math.min(l, r, n, s);
            if (m === l) pos.x = c.minX - radius;
            else if (m === r) pos.x = c.maxX + radius;
            else if (m === n) pos.z = c.minZ - radius;
            else pos.z = c.maxZ + radius;
            dx = dz = 0;
          }
        }
      }
      if (brush.collide(pos, radius, height)) hit = true;
      if (ext && ext.collide(pos, radius, height)) hit = true;
      if (movers && movers(pos, radius, height)) hit = true;
      return hit;
    },
    floorAt(x, z, y, radius) {
      let f = heightAt(x, z);
      const ids = query(x - radius, z - radius, x + radius, z + radius);
      for (const id of ids) {
        const c = boxes[id];
        if (c.maxY > y + STEP_UP || c.maxY <= f) continue;
        if (c.maxY - c.minY > 60) continue; // boundary walls are not floors
        const cx = Math.max(c.minX, Math.min(x, c.maxX)), cz = Math.max(c.minZ, Math.min(z, c.maxZ));
        if ((x - cx) ** 2 + (z - cz) ** 2 > radius * radius * 0.25) continue;
        f = c.maxY;
      }
      return ext ? ext.floorAt(x, z, y, radius, f) : f;
    },
    raycast(o, d, maxDist, soft = false) {
      let best = maxDist + 1;
      {
        const t = brush.raycast(o, d, maxDist, soft);
        if (t >= 0) best = t;
      }
      // boxes: walk the ray through hash cells in CELL/2 steps, slab test each new box
      const steps = Math.ceil(maxDist / (CELL * 0.5));
      stamp++;
      for (let s = 0; s <= steps; s++) {
        const t = Math.min(maxDist, s * CELL * 0.5);
        if (t > best) break;
        const px = o.x + d.x * t, pz = o.z + d.z * t;
        const a = cells.get(key(Math.floor(px / CELL), Math.floor(pz / CELL)));
        // also neighbours, because steps can skip a corner
        for (let di = -1; di <= 1; di++)
          for (let dj = -1; dj <= 1; dj++) {
            const l = di || dj ? cells.get(key(Math.floor(px / CELL) + di, Math.floor(pz / CELL) + dj)) : a;
            if (!l) continue;
            for (const id of l) {
              if (seenArr[id] === stamp) continue;
              seenArr[id] = stamp;
              const c = boxes[id];
              let t0 = 0, t1 = maxDist;
              let ok = true;
              for (let ax = 0; ax < 3 && ok; ax++) {
                const oo = ax === 0 ? o.x : ax === 1 ? o.y : o.z, dd = ax === 0 ? d.x : ax === 1 ? d.y : d.z;
                const mn = ax === 0 ? c.minX : ax === 1 ? c.minY : c.minZ, mx = ax === 0 ? c.maxX : ax === 1 ? c.maxY : c.maxZ;
                if (Math.abs(dd) < 1e-9) {
                  if (oo < mn || oo > mx) ok = false;
                } else {
                  let ta = (mn - oo) / dd, tb = (mx - oo) / dd;
                  if (ta > tb) { const q = ta; ta = tb; tb = q; }
                  if (ta > t0) t0 = ta;
                  if (tb < t1) t1 = tb;
                  if (t0 > t1) ok = false;
                }
              }
              if (ok && t0 < best && t1 >= 0) best = t0;
            }
          }
      }
      if (ext) {
        const t = ext.raycast(o, d, Math.min(maxDist, best));
        if (t >= 0 && t < best) best = t;
      }
      // ground: march then bisect
      const gStep = 1.5;
      let prevT = 0;
      for (let t = 0; t <= Math.min(maxDist, best); t += gStep) {
        _ro.copy(o).addScaledVector(d, t);
        if (_ro.y < heightAt(_ro.x, _ro.z)) {
          let lo = prevT, hi = t;
          for (let k = 0; k < 8; k++) {
            const m = (lo + hi) / 2;
            _ro.copy(o).addScaledVector(d, m);
            if (_ro.y < heightAt(_ro.x, _ro.z)) hi = m;
            else lo = m;
          }
          if (lo < best) best = lo;
          break;
        }
        prevT = t;
      }
      return best <= maxDist ? best : -1;
    },
    zoneAt(x, z) {
      let best: Zone | null = null, bd = Infinity;
      for (const zn of data.zones) {
        const d = Math.hypot(zn.x - x, zn.z - z);
        if (d > zn.r) continue;
        // prefer the zone whose centre is nearest relative to its size, so buildings win inside quads
        const score = d / zn.r + zn.r / 400;
        if (score < bd) { bd = score; best = zn; }
      }
      return best;
    },
    zone(id) {
      return zoneById.get(id);
    },
    update(_dt, focus) {
      trees.update(focus);
      props.update(focus);
      details?.update();
      grass.update(focus);
    },
    dispose() {
      scene.remove(group);
      ground.dispose();
      paths.dispose();
      steam?.dispose();
      stairs.dispose();
      rail.dispose();
      bridges.dispose();
      water.dispose();
      trees.dispose();
      brush.dispose();
      props.dispose();
      details?.dispose();
      grass.dispose();
      horizon.dispose();
    },
    brush,
    brushAt: brush.density,
    waterAt: (x, z) => water.levelAt(x, z),
    swimAt(x, z, y, out) {
      if (ext?.swimAt) {
        if (ext.swimAt(x, z, y, out)) return true;
        if (y > terrain.at(x, z) + 30) return false; // inside (the room pockets float high above the campus)
      }
      if (ENV.snow.value > 0.6) return false; // frozen: heightAt walks you over the ice
      let w = water.levelAt(x, z);
      if (Number.isNaN(w)) w = water.streamAt(x, z);
      if (!Number.isNaN(w)) {
        if (y > w + 1.5) return false;
        out.level = w;
        out.bed = groundAt(x, z);
        return out.bed < w;
      }
      for (const f of fountains)
        if (Math.abs(x - f.x) < 2.6 && Math.abs(z - f.z) < 2.6 && Math.hypot(x - f.x, z - f.z) < 2.55 && y < f.y + 1.5) {
          out.level = f.y + 0.47;
          out.bed = f.y + 0.12;
          return true;
        }
      return false;
    },
    wake: (i, x, z, vx, vz, k) => water.wake(i, x, z, vx, vz, k),
    wakes: (n) => water.wakes(n),
    poolMaterial: () => water.poolMaterial(),
    onStairs: (x, z) => stairs.on(x, z),
    colliderCount: () => boxes.length,
    trimColliders(n) {
      if (boxes.length <= n) return;
      boxes.length = n;
      for (const [k, l] of cells) {
        const keep = l.filter((id) => id < n);
        if (!keep.length) cells.delete(k);
        else if (keep.length < l.length) cells.set(k, keep);
      }
    },
    setCollisionExt(e) {
      ext = e;
    },
    setMovers(m) {
      movers = m;
    },
  };
  return world;
}

type WorldDataExtra = Pick<CampusExtra, "pathFlags" | "waterY" | "streams" | "stairs" | "pathY" | "ground"> & { far: CampusExtra["far"] | null };

// The baked extras (path flags, water levels, streams, far field) belong to the CAMPUS export. Other data (tests,
// mocks) gets neutral defaults: no flags or streams, a flat far apron, water level from the lowest shore sample.
function synthExtra(data: CampusData): WorldDataExtra {
  const t = createTerrain(data, 1);
  const waterY = new Float32Array(data.areas.length).fill(NaN);
  data.areas.forEach((a, i) => {
    if (a.kind !== "water") return;
    let m = Infinity;
    for (const [x, z] of a.poly) m = Math.min(m, t.at(x, z));
    waterY[i] = m - 0.3;
  });
  const stairs = data.paths.flatMap((p, i) => (p.kind === "steps" ? [{ path: i, steps: 0, bits: 0 }] : []));
  return { pathFlags: new Uint8Array(data.paths.length), waterY, streams: [], far: null, stairs, pathY: data.paths.map(() => null), ground: { platforms: [], canopies: [], skywalks: [], walls: [] } };
}
