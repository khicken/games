// Built ground structures from the baked ground data: rail and road bridges as real structures (deck slab, girders or
// parapets/railings, abutments where the deck leaves its embankment, piers clear of the streets below), retaining
// walls, the enclosed skywalks, and canopies over covered walkways. Deck colliders are thin tiles, so players walk
// over a bridge and also under it (the world's collide() ignores boxes entirely above the head).

import * as THREE from "three";
import type { CampusData, Collider, Path, XZ } from "./contracts";
import type { CampusExtra } from "./data/campus";
import { glassSpecFor } from "./data/glass-specs";
import { addSnow } from "./render-env";
import { Mesher } from "./world-kit";
import { pointInRing, triangulate, type Terrain } from "./world-geom";
import { pathIndex, samplePath, tilePoly, tileRect, type Sample } from "./world-struct";

export interface Bridges {
  group: THREE.Group;
  colliders: Collider[];
  /** Deck spans built (debug / tests): path index, kind, top at the middle, clearance under the middle. */
  decks: { path: number; rail: boolean; x: number; z: number; top: number; under: number }[];
  dispose(): void;
}

const CONCRETE = 0xb3aea4, STEEL = 0x555b62, RED = 0xa3342c, RAILING = 0x2f3a35, STONE = 0x8f8579, WALL = 0xa8a398;

interface Spec {
  halfW: number;
  thick: number;
  /** Rail over the deck edge: height above the deck top. */
  rail: number;
}

function spec(p: Path): Spec {
  if (p.kind === "rail") return { halfW: 2.45, thick: 0.95, rail: 2.1 };
  if (p.kind === "major" || p.kind === "road" || p.kind === "service") return { halfW: p.width / 2 + 0.45, thick: 1.0, rail: 0.95 };
  return { halfW: p.width / 2 + 0.3, thick: 0.45, rail: 1.1 };
}

export function createBridges(data: CampusData, extra: Pick<CampusExtra, "pathFlags" | "pathY" | "ground">, terrain: Terrain): Bridges {
  const group = new THREE.Group();
  group.name = "bridges";
  const colliders: Collider[] = [];
  const decks: Bridges["decks"] = [];
  const struct = new Mesher(), metal = new Mesher(), glass = new Mesher();
  const at = (x: number, z: number) => terrain.at(x, z);
  const F = extra.pathFlags;
  const isDeck = (i: number) => !!((F[i] || 0) & 4) && !!extra.pathY[i];

  // what a pier or abutment must not stand on: streets and walks below (and the track under a road bridge)
  const below = pathIndex(data.paths, (p, i) => !isDeck(i) && p.kind !== "rail" && !((F[i] || 0) & 64));
  const belowRail = pathIndex(data.paths, (p, i) => !isDeck(i) && p.kind === "rail");
  // deck ends shared by two bridge ways are joints, not abutments
  const ends = new Map<string, number>();
  const ekey = (x: number, z: number) => `${Math.round(x * 2)},${Math.round(z * 2)}`;
  data.paths.forEach((p, i) => {
    if (!isDeck(i)) return;
    for (const q of [p.pts[0], p.pts[p.pts.length - 1]]) ends.set(ekey(q[0], q[1]), (ends.get(ekey(q[0], q[1])) || 0) + 1);
  });

  data.paths.forEach((p, i) => {
    if (!isDeck(i)) return;
    const rail = p.kind === "rail", sp = spec(p), hw = sp.halfW;
    const S0 = samplePath(p.pts, extra.pathY[i], at, 2);
    // deck top: the road surface, or the ballast deck under a track
    const S: Sample[] = S0.map((s) => ({ ...s, y: rail ? s.y - 0.42 : s.y }));
    if (S.length < 2) return;
    // OSM bridge ways stop short of the real abutments, and the underpass carve below has shoulders: carry a free end
    // on, level, until it meets ground at deck height (at most 10 m), so the track or road never dips into the cut
    const free = [ends.get(ekey(p.pts[0][0], p.pts[0][1])) === 1, ends.get(ekey(p.pts[p.pts.length - 1][0], p.pts[p.pts.length - 1][1])) === 1];
    for (const end of [0, 1]) {
      if (!free[end]) continue;
      const e = end === 0 ? S[0] : S[S.length - 1], q = end === 0 ? S[1] : S[S.length - 2];
      const L = Math.hypot(e.x - q.x, e.z - q.z) || 1, ux = (e.x - q.x) / L, uz = (e.z - q.z) / L;
      const add: Sample[] = [];
      // (the last sample overlaps the ground it lands on, so there is no lip to climb)
      for (let d = 1; d <= 12; d++) {
        const x = e.x + ux * d, z = e.z + uz * d, landed = at(x, z) >= e.y - 0.25;
        if (landed && !add.length) break;
        add.push({ x, y: e.y, z, nx: e.nx, nz: e.nz, s: 0 });
        if (landed) break;
      }
      if (end === 0) S.unshift(...add.reverse());
      else S.push(...add);
    }
    for (let k = 1; k < S.length; k++) S[k].s = S[k - 1].s + Math.hypot(S[k].x - S[k - 1].x, S[k].z - S[k - 1].z);
    S[0].s = 0;
    const n = S.length;
    const blocked = (x: number, z: number, r: number) => below.clear(x, z) < r || (!rail && belowRail.clear(x, z) < r + 1.5);
    const under = (s: Sample) => s.y - sp.thick - Math.max(at(s.x, s.z), at(s.x + s.nx * hw, s.z + s.nz * hw), at(s.x - s.nx * hw, s.z - s.nz * hw));
    const mid = S[Math.floor(n / 2)];
    decks.push({ path: i, rail, x: mid.x, z: mid.z, top: mid.y, under: under(mid) });

    // deck slab
    struct.extrude(S, [[hw, 0], [-hw, 0], [-hw, -sp.thick], [hw, -sp.thick], [hw, 0]], rail ? STEEL : CONCRETE);
    for (const k of [0, n - 1]) {
      const s = S[k];
      struct.quad([s.x + s.nx * hw, s.y, s.z + s.nz * hw], [s.x - s.nx * hw, s.y, s.z - s.nz * hw], [s.x - s.nx * hw, s.y - sp.thick, s.z - s.nz * hw], [s.x + s.nx * hw, s.y - sp.thick, s.z + s.nz * hw], rail ? STEEL : CONCRETE, 0.8);
    }
    // walkable top: the road surface, or the ballast between the rails
    const ct = rail ? 0.12 : 0;
    for (let k = 1; k < n; k++) tileRect(colliders, S[k - 1].x, S[k - 1].z, S[k].x, S[k].z, hw, S[k - 1].y + ct, S[k].y + ct, sp.thick + ct, 1.5);

    // sides: through-girders + red pipe railing (rail), concrete parapets (roads), steel railings (walks)
    for (const sd of [1, -1]) {
      const o = sd * hw;
      if (rail) {
        struct.extrude(S, [[o + 0.18 * sd, -sp.thick - 0.35], [o + 0.18 * sd, 1.2], [o - 0.18 * sd, 1.2], [o - 0.18 * sd, -sp.thick - 0.35]], STEEL);
        metal.extrude(S, [[o + 0.04, sp.rail - 0.04], [o + 0.04, sp.rail + 0.04], [o - 0.04, sp.rail + 0.04], [o - 0.04, sp.rail - 0.04]], RED);
        metal.extrude(S, [[o + 0.03, 1.62], [o + 0.03, 1.68], [o - 0.03, 1.68], [o - 0.03, 1.62]], RED);
      } else if (p.kind === "major" || p.kind === "road" || p.kind === "service") {
        struct.extrude(S, [[o + 0.02 * sd, -0.25], [o + 0.02 * sd, sp.rail], [o - 0.35 * sd, sp.rail], [o - 0.35 * sd, 0]], CONCRETE);
      } else {
        metal.extrude(S, [[o + 0.03, sp.rail - 0.05], [o + 0.03, sp.rail], [o - 0.03, sp.rail], [o - 0.03, sp.rail - 0.05]], RAILING);
        metal.extrude(S, [[o + 0.02, 0.5], [o + 0.02, 0.54], [o - 0.02, 0.54], [o - 0.02, 0.5]], RAILING);
      }
      // posts (rail railing and walk railings)
      if (rail || !(p.kind === "major" || p.kind === "road" || p.kind === "service")) {
        const step = rail ? 2.4 : 1.6, y0 = rail ? 1.2 : 0;
        for (let s = 0.4, k = 1; s < S[n - 1].s; s += step) {
          while (k < n - 1 && S[k].s < s) k++;
          const a = S[k - 1], b = S[k], f = b.s > a.s ? (s - a.s) / (b.s - a.s) : 0;
          const x = a.x + (b.x - a.x) * f + a.nx * o, z = a.z + (b.z - a.z) * f + a.nz * o, y = a.y + (b.y - a.y) * f;
          metal.column(x, z, y + y0, y + sp.rail, rail ? 0.07 : 0.05, rail ? RED : RAILING);
        }
      }
      // side colliders (parapet / railing / girder), from the deck bottom up
      for (let k = 1; k < n; k++) {
        const a = S[k - 1], b = S[k], io = o - sd * 0.15;
        tileRect(colliders, a.x + a.nx * io, a.z + a.nz * io, b.x + b.nx * io, b.z + b.nz * io, 0.15, a.y + sp.rail, b.y + sp.rail, sp.rail + sp.thick);
      }
    }
    // girders under road decks
    if (!rail && hw > 3) {
      const offs = hw > 6 ? [-hw + 1.5, 0, hw - 1.5] : [-hw + 1.2, hw - 1.2];
      for (const o of offs) struct.extrude(S, [[o + 0.3, -sp.thick], [o + 0.3, -sp.thick - 0.75], [o - 0.3, -sp.thick - 0.75], [o - 0.3, -sp.thick]], 0x9d988e);
    }
    const girderD = rail ? 0.35 : hw > 3 ? 0.75 : 0;

    // supports: abutments where the deck leaves the ground at a free end, piers between
    const bottom = (s: Sample) => s.y - sp.thick - girderD;
    const gap = (s: Sample) => bottom(s) - Math.min(at(s.x, s.z), at(s.x + s.nx * hw, s.z + s.nz * hw), at(s.x - s.nx * hw, s.z - s.nz * hw));
    let kA = 0, kB = n - 1;
    const wall = (s: Sample, alongW: number) => {
      let g = Infinity;
      for (const o of [-hw, 0, hw]) g = Math.min(g, at(s.x + s.nx * o, s.z + s.nz * o));
      const ax = s.x + s.nx * hw, az = s.z + s.nz * hw, bx = s.x - s.nx * hw, bz = s.z - s.nz * hw;
      struct.prism(ax, az, bx, bz, alongW, bottom(s), bottom(s), g - 0.5, g - 0.5, CONCRETE, true);
      tileRect(colliders, ax, az, bx, bz, alongW / 2, bottom(s), bottom(s), bottom(s) - g + 0.5);
    };
    for (const end of [0, 1]) {
      if (!free[end]) continue;
      const dir = end === 0 ? 1 : -1;
      let k = end === 0 ? 0 : n - 1, found = -1;
      for (let m = 0; m < n / 2; m++, k += dir) {
        if (gap(S[k]) > 1.0) break;
        found = k;
      }
      if (found < 0) continue;
      // keep the wall off the street below: slide toward the end
      let w = found;
      while (w !== (end === 0 ? 0 : n - 1) && [-hw, 0, hw].some((o) => blocked(S[w].x + S[w].nx * o, S[w].z + S[w].nz * o, 0.4))) w -= dir;
      if ([-hw, 0, hw].some((o) => blocked(S[w].x + S[w].nx * o, S[w].z + S[w].nz * o, 0.4))) continue;
      wall(S[w], 1.4);
      // earth fill between the end and the abutment: side skirts down to the ground
      for (let m = end === 0 ? 1 : n - 1; end === 0 ? m <= w : m >= w + 1; m += end === 0 ? 1 : -1) {
        const a = S[m - 1], b = S[m];
        for (const sd of [1, -1]) {
          const o = sd * (hw - 0.2);
          struct.prism(a.x + a.nx * o, a.z + a.nz * o, b.x + b.nx * o, b.z + b.nz * o, 0.4, bottom(a), bottom(b), at(a.x + a.nx * o, a.z + a.nz * o) - 0.3, at(b.x + b.nx * o, b.z + b.nz * o) - 0.3, CONCRETE, false);
        }
      }
      if (end === 0) kA = w;
      else kB = w;
    }
    // piers at most ~16 m apart where the ground below is clear
    let last = S[kA].s;
    for (let k = kA + 1; k < kB; k++) {
      const s = S[k];
      if (s.s - last < 16 || S[kB].s - s.s < 8 || gap(s) < 1.2) continue;
      const cols = rail ? [-hw, hw] : hw > 3 ? [-hw + 1.2, hw - 1.2] : [0];
      const cs = rail ? 0.5 : hw > 3 ? 0.95 : 0.4;
      if (cols.some((o) => blocked(s.x + s.nx * o, s.z + s.nz * o, cs))) continue;
      for (const o of cols) {
        const x = s.x + s.nx * o, z = s.z + s.nz * o, g = at(x, z) - 0.4;
        (rail ? metal : struct).column(x, z, g, bottom(s), cs, rail ? STEEL : CONCRETE);
        colliders.push({ minX: x - cs / 2, maxX: x + cs / 2, minZ: z - cs / 2, maxZ: z + cs / 2, minY: g, maxY: bottom(s) });
      }
      // cap beam across under the deck
      struct.prism(s.x + s.nx * hw, s.z + s.nz * hw, s.x - s.nx * hw, s.z - s.nz * hw, 0.8, bottom(s), bottom(s), bottom(s) - 0.6, bottom(s) - 0.6, rail ? STEEL : CONCRETE);
      last = s.s;
    }
  });

  // ---------------------------------------------------------------------------------------------
  // Retaining walls: a wall along the line from below the low side to just above the high side, with a coping.
  for (const w of extra.ground.walls) {
    const c = w.stone ? STONE : WALL;
    for (let k = 1; k < w.pts.length; k++) {
      const [ax, az] = w.pts[k - 1], [bx, bz] = w.pts[k];
      struct.prism(ax, az, bx, bz, 0.4, w.top[k - 1], w.top[k], w.bot[k - 1], w.bot[k], c, k === 1 || k === w.pts.length - 1);
      struct.prism(ax, az, bx, bz, 0.52, w.top[k - 1] + 0.1, w.top[k] + 0.1, w.top[k - 1] - 0.02, w.top[k] - 0.02, 0xc2bdb2, false);
      tileRect(colliders, ax, az, bx, bz, 0.22, w.top[k - 1] + 0.1, w.top[k] + 0.1, Math.max(w.top[k - 1], w.top[k]) - Math.min(w.bot[k - 1], w.bot[k]) + 0.1);
    }
  }

  // ---------------------------------------------------------------------------------------------
  // Skywalks: enclosed bridges between buildings: floor slab, glazed sides between spandrel bands, roof.
  // a skywalk's glass is the spec's of the building it leaves from (the nearest wall to its ends): tint, and how much
  // shows through (a dark tint or a low clarity hides the walkway)
  const skySpec = (poly: XZ[]) => {
    let best = Infinity, bb: (typeof data.buildings)[number] | null = null;
    for (const b of data.buildings)
      for (let i = 0; i < b.poly.length; i++) {
        const [ax, az] = b.poly[i], [bx, bz] = b.poly[(i + 1) % b.poly.length], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
        for (const [px, pz] of poly) {
          const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2)), d = (ax + dx * t - px) ** 2 + (az + dz * t - pz) ** 2;
          if (d < best) (best = d), (bb = b);
        }
      }
    return bb ? glassSpecFor(bb) : null;
  };
  let skyOp = 0, skyN = 0;
  for (const sk of extra.ground.skywalks) {
    const gs = skySpec(sk.poly), skyTint = gs?.tint ?? 0x9fc0cf;
    const lu = new THREE.Color(skyTint), lum = 0.2126 * lu.r + 0.7152 * lu.g + 0.0722 * lu.b;
    skyOp += Math.min(0.9, THREE.MathUtils.lerp(0.85, 0.3, THREE.MathUtils.smoothstep(lum, 0.004, 0.2)) + 0.3 * (1 - (gs?.clarity ?? 0.9)));
    skyN++;
    const tri = triangulate(sk.poly);
    const fl = sk.y0 - 0.5, top = sk.y1, skin = sk.y0 === 6.5 ? 0x3f5f60 : 0xc9c4b8; // the one over Cornell Road is dark teal steel
    struct.poly(tri.pts, tri.idx, fl, 0x8f8a82, 0.7);
    struct.poly(tri.pts, tri.idx, top + 0.25, 0x7d8085);
    for (let i = 0; i < sk.poly.length; i++) {
      const a = sk.poly[i], b = sk.poly[(i + 1) % sk.poly.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L < 0.05) continue;
      const band = (y0: number, y1: number, col: number) => struct.quad([a[0], y1, a[1]], [b[0], y1, b[1]], [b[0], y0, b[1]], [a[0], y0, a[1]], col);
      band(fl, sk.y0 + 0.9, skin);
      band(top - 0.35, top + 0.25, skin);
      glass.quad([a[0], top - 0.35, a[1]], [b[0], top - 0.35, b[1]], [b[0], sk.y0 + 0.9, b[1]], [a[0], sk.y0 + 0.9, a[1]], skyTint);
      // mullions
      const m = Math.floor(L / 1.8);
      for (let k = 1; k <= m; k++) {
        const f = k / (m + 1);
        metal.column(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, sk.y0 + 0.9, top - 0.35, 0.07, 0x3d4247);
      }
    }
    tilePoly(colliders, sk.poly, (x, z) => pointInRing(x, z, sk.poly), top + 0.25, fl);
  }

  // ---------------------------------------------------------------------------------------------
  // Covered walkways (OSM covered=yes footways): a light canopy on posts over the draped path.
  data.paths.forEach((p, i) => {
    if (!((F[i] || 0) & 32)) return;
    const S = samplePath(p.pts, null, at, 2);
    const hw = p.width / 2 + 0.5;
    const roof = S.map((s) => ({ ...s, y: Math.max(at(s.x + s.nx * hw, s.z + s.nz * hw), at(s.x - s.nx * hw, s.z - s.nz * hw)) + 2.9 }));
    struct.extrude(roof, [[hw + 0.2, -0.05], [hw, 0.12], [-hw, 0.12], [-hw - 0.2, -0.05], [hw + 0.2, -0.05]], 0x6d7378);
    for (let s = 0.5, k = 1; s <= S[S.length - 1].s; s += 4.5) {
      while (k < S.length - 1 && S[k].s < s) k++;
      const a = roof[k];
      for (const sd of [1, -1]) {
        const x = a.x + a.nx * (hw - 0.1) * sd, z = a.z + a.nz * (hw - 0.1) * sd, g = at(x, z);
        metal.column(x, z, g - 0.1, a.y, 0.1, 0x3d4247);
        colliders.push({ minX: x - 0.08, maxX: x + 0.08, minZ: z - 0.08, maxZ: z + 0.08, minY: g - 0.1, maxY: a.y });
      }
    }
  });

  // ---------------------------------------------------------------------------------------------
  const mats: THREE.Material[] = [];
  const geos: THREE.BufferGeometry[] = [];
  const mesh = (g: THREE.BufferGeometry | null, mat: THREE.Material, name: string, cast = true) => {
    mats.push(mat);
    if (!g) return;
    geos.push(g);
    const m = new THREE.Mesh(g, mat);
    m.name = name;
    m.castShadow = cast;
    m.receiveShadow = true;
    m.matrixAutoUpdate = false;
    group.add(m);
  };
  group.userData.decks = decks; // read by scripts/ground-test.mjs
  group.userData.colliders = colliders.length;
  mesh(struct.build(), addSnow(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }), 0.8, "bridge"), "bridge-struct");
  mesh(metal.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.6, side: THREE.DoubleSide }), "bridge-metal");
  mesh(glass.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.08, metalness: 0.3, transparent: true, opacity: skyN ? skyOp / skyN : 0.4, depthWrite: false, side: THREE.DoubleSide }), "bridge-glass", false);
  return {
    group,
    colliders,
    decks,
    dispose() {
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
    },
  };
}
