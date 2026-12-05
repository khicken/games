// Railway: track (ballast bed, sleepers, two rails) on the baked rail-top profile, overhead catenary on the RTA Red
// Line, and the two Red Line station platforms (Cedar-University, Little Italy-University Circle) with their canopy,
// shelters, tactile edges and end stairs. Everything merges into a handful of meshes; colliders for platforms, end
// stairs and catenary poles are returned for the world's hash.

import * as THREE from "three";
import type { CampusData, Collider } from "./contracts";
import type { CampusExtra } from "./data/campus";
import { addSnow } from "./render-env";
import { Mesher } from "./world-kit";
import { pointInRing, triangulate, type Terrain } from "./world-geom";
import { pathIndex, samplePath, tilePoly, tileRect, type Sample } from "./world-struct";

export interface Rail {
  group: THREE.Group;
  colliders: Collider[];
  dispose(): void;
}

const GAUGE = 1.435;
const RAIL_H = 0.16; // rail height above the sleeper
const TIE_STEP = 0.62; // sleeper spacing (m)
const POLE_STEP = 55; // catenary pole spacing (m)
const WIRE = 5.6; // contact wire above rail top (m)
const MESSENGER = 6.7;

export function createRail(data: CampusData, extra: Pick<CampusExtra, "pathFlags" | "pathY" | "ground">, terrain: Terrain): Rail {
  const group = new THREE.Group();
  group.name = "rail";
  const colliders: Collider[] = [];
  const struct = new Mesher(), steel = new Mesher(), glass = new Mesher();
  const wires: number[] = [];
  const ties: { x: number; y: number; z: number; yaw: number }[] = [];
  const at = (x: number, z: number) => terrain.at(x, z);

  // ---------------------------------------------------------------------------------------------
  // Track
  const tracks: { S: Sample[]; flags: number }[] = [];
  data.paths.forEach((p, i) => {
    if (p.kind !== "rail") return;
    const ys = extra.pathY[i];
    const S = samplePath(p.pts, ys, (x, z) => at(x, z) + 0.55, 2.5);
    tracks.push({ S, flags: extra.pathFlags[i] || 0 });
  });
  const railSamples = new Map<number, Sample[]>();
  const rkey = (x: number, z: number) => (Math.floor(x / 10) + 4096) * 8192 + Math.floor(z / 10) + 4096;
  for (const t of tracks)
    for (const s of t.S) {
      const k = rkey(s.x, s.z), l = railSamples.get(k);
      if (l) l.push(s);
      else railSamples.set(k, [s]);
    }
  const nearRail = (x: number, z: number, r: number, skip?: Sample[]) => {
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) {
        const l = railSamples.get(rkey(x + i * 10, z + j * 10));
        if (l) for (const s of l) if ((!skip || !skip.includes(s)) && Math.hypot(s.x - x, s.z - z) < r) return s;
      }
    return null;
  };

  for (const { S, flags } of tracks) {
    const onBridge = !!(flags & 4);
    // ballast: a trapezoid bed whose slopes run into the ground (on a bridge deck only a shallow kerb)
    struct.extrude(S, onBridge ? [[2.15, -0.42], [1.65, -0.3], [-1.65, -0.3], [-2.15, -0.42]] : [[2.7, -0.95], [1.65, -0.3], [-1.65, -0.3], [-2.7, -0.95]], 0x857a6c);
    // two rails: head + web as one box section
    for (const side of [1, -1]) {
      const o = (side * GAUGE) / 2;
      steel.extrude(S, [[o + 0.036, -RAIL_H], [o + 0.036, 0], [o - 0.036, 0], [o - 0.036, -RAIL_H]], 0x7a6656);
    }
    // sleepers
    let next = 0.3;
    for (let i = 1; i < S.length; i++) {
      const a = S[i - 1], b = S[i], L = b.s - a.s;
      while (next <= b.s) {
        const f = L > 0 ? (next - a.s) / L : 0;
        ties.push({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f, yaw: Math.atan2(b.x - a.x, b.z - a.z) });
        next += TIE_STEP;
      }
    }
  }

  // ---------------------------------------------------------------------------------------------
  // Catenary: poles beside each electrified track (on the side away from its neighbour), a cantilever arm to the
  // track centre, contact and messenger wires with droppers. No poles on bridges (the wire spans them).
  for (const { S, flags } of tracks) {
    if (!(flags & 16) || S.length < 2) continue;
    const total = S[S.length - 1].s;
    const poleAt: { x: number; y: number; z: number; ok: boolean }[] = [];
    const nPoles = Math.max(1, Math.round(total / POLE_STEP));
    for (let k = 0; k <= nPoles; k++) {
      const s = (total * k) / nPoles;
      let i = 1;
      while (i < S.length - 1 && S[i].s < s) i++;
      const a = S[i - 1], b = S[i], f = b.s > a.s ? (s - a.s) / (b.s - a.s) : 0;
      const x = a.x + (b.x - a.x) * f, y = a.y + (b.y - a.y) * f, z = a.z + (b.z - a.z) * f, nx = a.nx, nz = a.nz;
      poleAt.push({ x, y, z, ok: true });
      if (flags & 4) continue;
      let side = 0;
      for (const sd of [1, -1]) {
        const px = x + nx * 3 * sd, pz = z + nz * 3 * sd;
        if (!nearRail(px, pz, 2.6, S) && at(px, pz) > y - 2.5) { side = sd; break; }
      }
      if (!side) continue;
      const px = x + nx * 3 * side, pz = z + nz * 3 * side, g = at(px, pz);
      steel.column(px, pz, g - 0.4, y + MESSENGER + 0.6, 0.26, 0x70757a);
      steel.prism(px, pz, x, z, 0.1, y + MESSENGER + 0.05, y + MESSENGER + 0.05, y + MESSENGER - 0.07, y + MESSENGER - 0.07, 0x70757a);
      steel.prism(px, pz, x, z, 0.07, y + WIRE + 0.5, y + WIRE + 0.12, y + WIRE + 0.42, y + WIRE + 0.04, 0x70757a);
      steel.column(x, z, y + WIRE + 0.05, y + MESSENGER, 0.06, 0x70757a);
      colliders.push({ minX: px - 0.2, maxX: px + 0.2, minZ: pz - 0.2, maxZ: pz + 0.2, minY: g - 0.4, maxY: y + MESSENGER + 0.6 });
    }
    // contact wire follows the track; messenger sags between poles with droppers every ~9 m
    for (let i = 1; i < S.length; i++) wires.push(S[i - 1].x, S[i - 1].y + WIRE, S[i - 1].z, S[i].x, S[i].y + WIRE, S[i].z);
    for (let k = 1; k < poleAt.length; k++) {
      const a = poleAt[k - 1], b = poleAt[k], n = Math.max(2, Math.round(Math.hypot(b.x - a.x, b.z - a.z) / 9));
      let px = a.x, py = a.y + MESSENGER, pz = a.z;
      for (let j = 1; j <= n; j++) {
        const f = j / n, sag = 0.55 * Math.sin(Math.PI * f);
        const x = a.x + (b.x - a.x) * f, z = a.z + (b.z - a.z) * f, y0 = a.y + (b.y - a.y) * f;
        wires.push(px, py, pz, x, y0 + MESSENGER - sag, z);
        if (j < n) wires.push(x, y0 + MESSENGER - sag, z, x, y0 + WIRE, z);
        px = x;
        py = y0 + MESSENGER - sag;
        pz = z;
      }
    }
  }

  // ---------------------------------------------------------------------------------------------
  // Platforms: concrete slabs at their baked height, tactile strip on track edges, stairs at the ends where the
  // ground is within a short flight (the station buildings own the other entrances).
  const { platforms, canopies } = extra.ground;
  const walks = pathIndex(data.paths, (p, i) => p.kind !== "rail" && !((extra.pathFlags[i] || 0) & 64));
  const railBridges = pathIndex(data.paths, (p, i) => p.kind === "rail" && !!((extra.pathFlags[i] || 0) & 4));
  const platformAt = (x: number, z: number) => {
    for (const p of platforms) if (pointInRing(x, z, p.poly)) return p.y;
    return NaN;
  };
  for (const pf of platforms) {
    const poly = pf.poly;
    let base = Infinity;
    for (const [x, z] of poly) base = Math.min(base, at(x, z));
    base -= 0.6;
    const tri = triangulate(poly);
    struct.poly(tri.pts, tri.idx, pf.y, 0xb8b2a6);
    // long axis from the longest edge
    let ux = 1, uz = 0, best = 0, cx = 0, cz = 0;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      cx += a[0] / poly.length;
      cz += a[1] / poly.length;
      if (L > best) { best = L; ux = (b[0] - a[0]) / L; uz = (b[1] - a[1]) / L; }
      struct.quad([a[0], pf.y, a[1]], [b[0], pf.y, b[1]], [b[0], base, b[1]], [a[0], base, a[1]], 0x9e998f);
      // track-side edge: yellow tactile strip 0.6 m in from the edge
      const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
      if (L > 6 && nearRail(mx, mz, 3.4)) {
        let nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L;
        if (!pointInRing(mx + nx * 0.5, mz + nz * 0.5, poly)) { nx = -nx; nz = -nz; }
        const y = pf.y + 0.012;
        struct.quad([a[0] + nx * 0.1, y, a[1] + nz * 0.1], [b[0] + nx * 0.1, y, b[1] + nz * 0.1], [b[0] + nx * 0.7, y, b[1] + nz * 0.7], [a[0] + nx * 0.7, y, a[1] + nz * 0.7], 0xd9b02a);
      }
    }
    tilePoly(colliders, poly, (x, z) => pointInRing(x, z, poly), pf.y, base);
    // extent along / across the axis
    let s0 = Infinity, s1 = -Infinity, w = Infinity;
    for (const [x, z] of poly) {
      const s = (x - cx) * ux + (z - cz) * uz;
      s0 = Math.min(s0, s);
      s1 = Math.max(s1, s);
    }
    for (const [x, z] of poly) w = Math.min(w, Math.max(Math.abs(-(x - cx) * uz + (z - cz) * ux), 1));
    const stairW = Math.min(2.4, Math.max(1.2, 2 * w - 0.6));
    for (const [s, d] of [[s0, -1], [s1, 1]] as const) {
      const ex = cx + ux * (s + 0.15 * d), ez = cz + uz * (s + 0.15 * d), dx = ux * d, dz = uz * d;
      let g = at(ex + dx * 2, ez + dz * 2), n = 0;
      for (let it = 0; it < 3; it++) {
        n = Math.ceil((pf.y - g) / 0.17);
        g = at(ex + dx * n * 0.3, ez + dz * n * 0.3);
      }
      n = Math.ceil((pf.y - g) / 0.17);
      if (pf.y - g < 0.45 || pf.y - g > 3.2) continue;
      const fx = ex + dx * n * 0.3, fz = ez + dz * n * 0.3;
      if (walks.clear(fx, fz) < 0 || walks.clear((ex + fx) / 2, (ez + fz) / 2) < 0 || railBridges.clear(fx, fz) < 2) continue;
      const rise = (pf.y - g) / n;
      for (let k = 0; k < n - 1; k++) {
        const ax = ex + dx * k * 0.3, az = ez + dz * k * 0.3, bx = ax + dx * 0.3, bz = az + dz * 0.3, top = pf.y - (k + 1) * rise;
        struct.prism(ax, az, bx, bz, stairW, top, top, g - 0.4, g - 0.4, k % 2 ? 0xaaa497 : 0xb3ada0);
        tileRect(colliders, ax, az, bx, bz, stairW / 2, top, top, top - g + 0.4);
      }
      // handrails
      for (const sd of [1, -1]) {
        const ox = -uz * d * sd * (stairW / 2 + 0.04), oz = ux * d * sd * (stairW / 2 + 0.04);
        steel.prism(ex + ox, ez + oz, fx + ox, fz + oz, 0.05, pf.y + 0.95, g + 0.95, pf.y + 0.9, g + 0.9, 0x5c6166);
        for (let k = 0; k <= n; k += Math.max(1, Math.floor(n / 3))) {
          const x = ex + dx * k * 0.3 + ox, z = ez + dz * k * 0.3 + oz, top = pf.y - k * rise;
          steel.column(x, z, top - 0.05, top + 0.95, 0.05, 0x5c6166);
        }
      }
    }
    // shelters on platforms that are only tagged shelter=yes and have no canopy building over them
    if (pf.covered === 1 && !canopies.some((c) => c.poly.some(([x, z]) => pointInRing(x, z, poly)))) {
      for (const f of [0.3, 0.7]) {
        const s = s0 + (s1 - s0) * f, x = cx + ux * s, z = cz + uz * s, hl = 2, hw = 0.8;
        struct.prism(x - ux * hl, z - uz * hl, x + ux * hl, z + uz * hl, hw * 2 + 0.3, pf.y + 2.65, pf.y + 2.65, pf.y + 2.5, pf.y + 2.5, 0x3a4048);
        for (const a of [-hl + 0.1, hl - 0.1])
          for (const b of [-hw, hw]) {
            const px = x + ux * a - uz * b, pz = z + uz * a + ux * b;
            steel.column(px, pz, pf.y, pf.y + 2.5, 0.08, 0x3a4048);
            colliders.push({ minX: px - 0.1, maxX: px + 0.1, minZ: pz - 0.1, maxZ: pz + 0.1, minY: pf.y, maxY: pf.y + 2.5 });
          }
        // glass back panel and a bench
        glass.prism(x - ux * hl - uz * hw, z - uz * hl + ux * hw, x + ux * hl - uz * hw, z + uz * hl + ux * hw, 0.03, pf.y + 2.45, pf.y + 2.45, pf.y + 0.1, pf.y + 0.1, 0xb8d0da);
        struct.prism(x - ux * 1.3 - uz * (hw - 0.35), z - uz * 1.3 + ux * (hw - 0.35), x + ux * 1.3 - uz * (hw - 0.35), z + uz * 1.3 + ux * (hw - 0.35), 0.45, pf.y + 0.46, pf.y + 0.46, pf.y, pf.y, 0x6d5a48);
        tileRect(colliders, x - ux * hl - uz * hw, z - uz * hl + ux * hw, x + ux * hl - uz * hw, z + uz * hl + ux * hw, 0.08, pf.y + 2.45, pf.y + 2.45, 2.45);
      }
    }
  }

  // Station canopies (the "Rapid Station" roofs over the platforms): a slab on posts down to the platform.
  for (const cn of canopies) {
    const tri = triangulate(cn.poly);
    struct.poly(tri.pts, tri.idx, cn.y + 0.3, 0x8c8f93);
    struct.poly(tri.pts, tri.idx, cn.y, 0xd8d6d0, 0.8);
    let cx = 0, cz = 0;
    for (const [x, z] of cn.poly) {
      cx += x / cn.poly.length;
      cz += z / cn.poly.length;
    }
    for (let i = 0; i < cn.poly.length; i++) {
      const a = cn.poly[i], b = cn.poly[(i + 1) % cn.poly.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      struct.quad([a[0], cn.y + 0.3, a[1]], [b[0], cn.y + 0.3, b[1]], [b[0], cn.y, b[1]], [a[0], cn.y, a[1]], 0x6f7378);
      const n = Math.max(1, Math.round(L / 9));
      for (let k = 0; k < n; k++) {
        const f = (k + 0.5) / n;
        let x = a[0] + (b[0] - a[0]) * f, z = a[1] + (b[1] - a[1]) * f;
        const d = Math.hypot(cx - x, cz - z) || 1;
        x += ((cx - x) / d) * 0.6;
        z += ((cz - z) / d) * 0.6;
        const py = platformAt(x, z), y0 = Number.isNaN(py) ? at(x, z) : py;
        if (cn.y - y0 < 2.2 || cn.y - y0 > 8 || nearRail(x, z, 1.9)) continue;
        steel.column(x, z, y0 - 0.1, cn.y, 0.22, 0x50565c);
        colliders.push({ minX: x - 0.14, maxX: x + 0.14, minZ: z - 0.14, maxZ: z + 0.14, minY: y0 - 0.1, maxY: cn.y });
      }
    }
  }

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
  group.userData.platforms = platforms; // read by scripts/ground-test.mjs
  group.userData.colliders = colliders.length;
  mesh(struct.build(), addSnow(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }), 0.85, "railbed"), "rail-bed");
  mesh(steel.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.5, side: THREE.DoubleSide }), "rail-steel");
  mesh(glass.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.1, metalness: 0.2, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide }), "rail-glass", false);
  if (ties.length) {
    const tg = new THREE.BoxGeometry(2.6, 0.16, 0.24);
    const tm = addSnow(new THREE.MeshStandardMaterial({ color: 0x4d3f33, roughness: 0.95 }), 0.7, "ties");
    const im = new THREE.InstancedMesh(tg, tm, ties.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
    ties.forEach((t, i) => {
      q.setFromEuler(e.set(0, t.yaw, 0));
      m4.compose(p.set(t.x, t.y - RAIL_H - 0.08, t.z), q, one);
      im.setMatrixAt(i, m4);
    });
    im.name = "rail-ties";
    im.receiveShadow = true;
    im.computeBoundingSphere();
    group.add(im);
    geos.push(tg);
    mats.push(tm);
  }
  if (wires.length) {
    const wg = new THREE.BufferGeometry();
    wg.setAttribute("position", new THREE.Float32BufferAttribute(wires, 3));
    const wm = new THREE.LineBasicMaterial({ color: 0x2b2b2b });
    const ls = new THREE.LineSegments(wg, wm);
    ls.name = "rail-wires";
    ls.matrixAutoUpdate = false;
    group.add(ls);
    geos.push(wg);
    mats.push(wm);
  }
  return {
    group,
    colliders,
    dispose() {
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
    },
  };
}

