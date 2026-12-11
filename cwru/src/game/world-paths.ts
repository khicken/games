// Paths: OSM ways as ribbons draped on the terrain, merged per material. Roads get lane markings,
// crossings get zebra stripes. Bridge ways follow their baked deck heights instead of the ground; railway track is
// built by world-rail.ts. Draw order between overlapping ribbons comes from a small lift plus a depth offset per
// layer, so sidewalks sit on roads and markings on both. Street paint (lanes, arrows, stop bars, parking stalls) is laid
// out by world-markings.ts from the OSM lane tags baked by build-campus.mjs.

import * as THREE from "three";
import { groundLayer } from "./ground-layers";
import type { CampusData, Path, XZ } from "./contracts";
import { addSnow, ENV, NOISE_GLSL } from "./render-env";
import { asphaltTexture, brickPathTexture, pathTexture, plazaTexture } from "./textures";
import type { Terrain } from "./world-geom";
import { createPaving, type Paving } from "./world-paving";
import { cobbleEdges, plazaBands } from "./world-pavers";
import { heightAlong } from "./world-struct";
import { DecalBuilder, decalMaterial, type LinePaint, paintSection, parkingStalls, parseSection, stopBars } from "./world-markings";

/** Anything a ribbon can be draped on: the terrain, or a bridge deck's height along its path. */
type Ground = Pick<Terrain, "at">;

export interface Paths {
  group: THREE.Group;
  /** The top of the paving as drawn (roads, walks, curbs; not bridge decks, which are colliders). */
  paving: Paving;
  dispose(): void;
}

const MAX_SEG = 3; // m between resampled ribbon vertices so they follow the terrain
const MAX_ACROSS = 2.5; // m between ribbon vertices across the width

/**
 * resample, then bisect pieces where the ground under the centre line or either edge (halfW to the side) bends by
 * more than a few cm between vertices, so the ribbon follows terrain creases instead of bridging or digging in.
 */
function resampleDraped(pts0: XZ[], terrain: Ground, halfW: number, offset: number): XZ[] {
  const pts = resample(pts0);
  const out: XZ[] = [pts[0]];
  const bend = (a: XZ, b: XZ) => {
    const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1, nx = -dz / L, nz = dx / L;
    let d = 0;
    for (const o of [offset - halfW, offset, offset + halfW]) {
      const ax = a[0] + nx * o, az = a[1] + nz * o, bx = b[0] + nx * o, bz = b[1] + nz * o;
      const ha = terrain.at(ax, az), hb = terrain.at(bx, bz);
      for (const k of [0.25, 0.5, 0.75]) d = Math.max(d, Math.abs(terrain.at(ax + (bx - ax) * k, az + (bz - az) * k) - (ha + (hb - ha) * k)));
    }
    return d;
  };
  const push = (a: XZ, b: XZ, depth: number) => {
    if (depth < 3 && Math.hypot(b[0] - a[0], b[1] - a[1]) > 0.7 && bend(a, b) > 0.04) {
      const m: XZ = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      push(a, m, depth + 1);
      push(m, b, depth + 1);
    } else out.push(b);
  };
  for (let i = 1; i < pts.length; i++) push(pts[i - 1], pts[i], 0);
  return out;
}

function resample(pts: XZ[]): XZ[] {
  const out: XZ[] = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i];
    const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / MAX_SEG));
    for (let k = 1; k <= n; k++) out.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
  }
  return out;
}

/** Builds a ribbon (triangle strip as indexed tris) along pts. uv = world xz / meters, uv1.x = distance along. */
class RibbonBuilder {
  pos: number[] = [];
  uv: number[] = [];
  along: number[] = [];
  idx: number[] = [];
  /** The triangles (a subset of idx) that lie on the ground: what paving.at() reads. */
  laid: number[] = [];
  constructor(public terrain: Ground, private meters: number) {}
  /** sides: half-widths left, right at each point of pts0 (Path.sides), instead of halfW. */
  add(pts0: XZ[], halfW: number, lift: number, offset = 0, onGround = true, sides?: Float32Array) {
    if (pts0.length < 2) return;
    if (sides) for (let i = 0; i < sides.length; i++) halfW = Math.max(halfW, sides[i]);
    let seg = 1, segS = 0; // the piece of pts0 the current point is on, and the distance to its start
    const pts = resampleDraped(pts0, this.terrain, halfW, offset);
    const n = pts.length, base = this.pos.length / 3, idxStart = this.idx.length;
    // columns across: every vertex is draped on its own ground, so wide roads need a few across to follow a
    // cross-slope instead of bridging it (a straight edge-to-edge span would float or dig in)
    const cols = Math.max(2, Math.ceil((2 * halfW) / MAX_ACROSS) + 1);
    let s = 0;
    for (let i = 0; i < n; i++) {
      // averaged tangent with miter limited to 2x
      const p = pts[i], a = pts[Math.max(0, i - 1)], c = pts[Math.min(n - 1, i + 1)];
      let tx = c[0] - a[0], tz = c[1] - a[1];
      const tl = Math.hypot(tx, tz) || 1;
      tx /= tl;
      tz /= tl;
      let nx = -tz, nz = tx, scale = 1;
      if (i > 0 && i < n - 1) {
        const d1x = p[0] - a[0], d1z = p[1] - a[1], l1 = Math.hypot(d1x, d1z) || 1;
        const px = -d1z / l1, pz = d1x / l1;
        const dot = nx * px + nz * pz;
        scale = 1 / Math.max(0.5, dot);
      }
      if (i > 0) s += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]);
      let left = halfW, right = halfW;
      if (sides) {
        let L = Math.hypot(pts0[seg][0] - pts0[seg - 1][0], pts0[seg][1] - pts0[seg - 1][1]);
        while (seg < pts0.length - 1 && s > segS + L + 1e-4) {
          segS += L;
          seg++;
          L = Math.hypot(pts0[seg][0] - pts0[seg - 1][0], pts0[seg][1] - pts0[seg - 1][1]);
        }
        const k = L ? Math.min(1, Math.max(0, (s - segS) / L)) : 0;
        left = sides[seg * 2 - 2] * (1 - k) + sides[seg * 2] * k;
        right = sides[seg * 2 - 1] * (1 - k) + sides[seg * 2 + 1] * k;
        scale = 1; // trimmed to a wall: no mitre past it
      }
      for (let c = 0; c < cols; c++) {
        const f = c / (cols - 1); // 0 = left edge, 1 = right edge
        const o = offset + (f * (left + right) - left) * scale;
        const x = p[0] + nx * o, z = p[1] + nz * o;
        const y = this.terrain.at(x, z) + lift;
        this.pos.push(x, y, z);
        this.uv.push(x / this.meters, z / this.meters);
        this.along.push(s, f);
      }
      if (i > 0) {
        const k0 = base + (i - 1) * cols, k1 = base + i * cols;
        // (k0+c, k0+c+1) previous row, (k1+c, k1+c+1) this row
        for (let c = 0; c < cols - 1; c++) this.idx.push(k0 + c, k0 + c + 1, k1 + c, k0 + c + 1, k1 + c + 1, k1 + c);
      }
    }
    this.clearCrests(base, idxStart, lift);
    if (onGround) for (let k = idxStart; k < this.idx.length; k++) this.laid.push(this.idx[k]);
  }
  /**
   * Vertices sit on the ground, but a triangle spanning a terrain crease (a crest between its vertices) would let
   * the grass poke through. Lift the vertices of such triangles by the excess found at edge and centre samples
   * (capped, so nothing floats visibly).
   */
  private clearCrests(v0: number, i0: number, lift: number) {
    const P = this.pos, T = this.terrain, n = P.length / 3 - v0;
    if (n <= 0) return;
    const raise = new Float32Array(n);
    const ex = (ax: number, ay: number, az: number, bx: number, by: number, bz: number, k: number) => T.at(ax + (bx - ax) * k, az + (bz - az) * k) - (ay + (by - ay) * k);
    for (let t = i0; t < this.idx.length; t += 3) {
      const a = this.idx[t], b = this.idx[t + 1], c = this.idx[t + 2];
      const ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2];
      const bx = P[b * 3], by = P[b * 3 + 1], bz = P[b * 3 + 2];
      const cx = P[c * 3], cy = P[c * 3 + 1], cz = P[c * 3 + 2];
      let e = T.at((ax + bx + cx) / 3, (az + bz + cz) / 3) - (ay + by + cy) / 3;
      for (const k of [0.25, 0.5, 0.75]) e = Math.max(e, ex(ax, ay, az, bx, by, bz, k), ex(bx, by, bz, cx, cy, cz, k), ex(cx, cy, cz, ax, ay, az, k));
      if (e <= -0.02) continue;
      // the ribbon's own lift already clears 0.02 below it; raise the rest, plus that margin
      const r = Math.min(Math.max(0, 0.27 - lift), e + 0.02);
      for (const v of [a, b, c]) raise[v - v0] = Math.max(raise[v - v0], r);
    }
    for (let i = 0; i < n; i++) P[(v0 + i) * 3 + 1] += raise[i];
  }
  /** Flat quad strip pieces (dashes, stripes): explicit corners, draped. */
  quad(a: XZ, b: XZ, c: XZ, d: XZ, lift: number) {
    const base = this.pos.length / 3, idxStart = this.idx.length;
    for (const p of [a, b, c, d]) {
      this.pos.push(p[0], this.terrain.at(p[0], p[1]) + lift, p[1]);
      this.uv.push(p[0] / this.meters, p[1] / this.meters);
      this.along.push(0, 0);
    }
    this.idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
    this.clearCrests(base, idxStart, lift);
    // (over a crest paint is up to 5 cm above the asphalt)
    for (let k = idxStart; k < this.idx.length; k++) this.laid.push(this.idx[k]);
  }
  build(): THREE.BufferGeometry | null {
    if (!this.idx.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute("uv1", new THREE.Float32BufferAttribute(this.along, 2));
    g.setIndex(this.idx);
    g.computeVertexNormals();
    // ribbons are wound consistently; force normals up if a strip came out flipped
    const nrm = g.getAttribute("normal") as THREE.BufferAttribute;
    for (let i = 0; i < nrm.count; i++) if (nrm.getY(i) < 0) nrm.setXYZ(i, -nrm.getX(i), -nrm.getY(i), -nrm.getZ(i));
    g.computeBoundingSphere();
    return g;
  }
}

/**
 * Where a curb runs: not across the mouth of another street, a drive or a crossing (flush there). Returns a cutter
 * that splits an edge line of path `own` into the pieces that have a curb.
 */
function curbCutter(data: CampusData, flags: Uint8Array): (own: number, line: XZ[]) => XZ[][] {
  const CS = 16, grid = new Map<number, number[]>();
  data.paths.forEach((p, i) => {
    const f = flags[i] || 0;
    if (f & 68 || !(p.kind === "major" || p.kind === "road" || p.kind === "service" || (p.kind === "footway" && f & 2))) return;
    const hw = p.width / 2;
    for (let j = 1; j < p.pts.length; j++) {
      const a = p.pts[j - 1], b = p.pts[j];
      for (let x = Math.floor((Math.min(a[0], b[0]) - hw) / CS); x <= Math.floor((Math.max(a[0], b[0]) + hw) / CS); x++)
        for (let z = Math.floor((Math.min(a[1], b[1]) - hw) / CS); z <= Math.floor((Math.max(a[1], b[1]) + hw) / CS); z++) {
          const k = x * 8192 + z, l = grid.get(k);
          if (l) l.push(i * 4096 + j);
          else grid.set(k, [i * 4096 + j]);
        }
    }
  });
  const covered = (own: number, x: number, z: number) => {
    for (const v of grid.get(Math.floor(x / CS) * 8192 + Math.floor(z / CS)) || []) {
      const i = Math.floor(v / 4096);
      if (i === own) continue;
      const p = data.paths[i], a = p.pts[(v % 4096) - 1], b = p.pts[v % 4096];
      const dx = b[0] - a[0], dz = b[1] - a[1], L = dx * dx + dz * dz, t = L ? ((x - a[0]) * dx + (z - a[1]) * dz) / L : 0;
      if (t < 0 || t > 1) continue;
      if (Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) < p.width / 2 - 0.02) return true;
    }
    return false;
  };
  return (own, line) => {
    const out: XZ[][] = [];
    let run: XZ[] = [];
    for (let i = 0; i < line.length; i++) {
      const a = line[Math.max(0, i - 1)], b = line[i], n = i ? Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.75)) : 1;
      for (let k = 1; k <= n; k++) {
        const q: XZ = [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n];
        if (!covered(own, q[0], q[1])) {
          // keep only the corners of a straight run
          if (run.length > 1 && k > 1) run[run.length - 1] = q;
          else run.push(q);
          if (k === n) run.push(q);
        } else if (run.length) {
          out.push(run);
          run = [];
        }
      }
    }
    if (run.length) out.push(run);
    return out.map((r) => r.filter((q, i) => !i || Math.hypot(q[0] - r[i - 1][0], q[1] - r[i - 1][1]) > 0.05)).filter((r) => r.length > 1);
  };
}

function offsetLine(pts: XZ[], off: number): XZ[] {
  const out: XZ[] = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], c = pts[Math.min(pts.length - 1, i + 1)];
    let tx = c[0] - a[0], tz = c[1] - a[1];
    const l = Math.hypot(tx, tz) || 1;
    tx /= l;
    tz /= l;
    out.push([pts[i][0] - tz * off, pts[i][1] + tx * off]);
  }
  return out;
}

/** Dash quads along a polyline (dash/gap in m). */
function dashes(rb: RibbonBuilder, pts0: XZ[], w: number, dash: number, gap: number, lift: number) {
  const pts = resample(pts0);
  let t = 0, on = true, rem = dash;
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i], L = Math.hypot(bx - ax, bz - az);
    if (L < 1e-3) continue;
    const ux = (bx - ax) / L, uz = (bz - az) / L, nx = -uz * w * 0.5, nz = ux * w * 0.5;
    let s = 0;
    while (s < L) {
      const step = Math.min(rem, L - s);
      if (on) {
        const x0 = ax + ux * s, z0 = az + uz * s, x1 = ax + ux * (s + step), z1 = az + uz * (s + step);
        rb.quad([x0 - nx, z0 - nz], [x1 - nx, z1 - nz], [x1 + nx, z1 + nz], [x0 + nx, z0 + nz], lift);
      }
      s += step;
      rem -= step;
      if (rem <= 1e-6) {
        on = !on;
        rem = on ? dash : gap;
      }
    }
    t += L;
  }
  return t;
}

/**
 * `lanes`: street cross-section per path (world-markings.ts); without it roads get generic paint.
 * `solid`: steps paths drawn as 3D stairs by world-stairs.ts (skipped here). `pathY`: baked heights per path vertex;
 * bridge ways (flag 4) are laid on them instead of the ground, ways inside a skywalk (flag 64) are not drawn.
 */
export function* createPaths(data: CampusData, terrain: Terrain, flags: Uint8Array, solid?: Set<number>, pathY?: (Float32Array | null)[], lanes?: (string | null)[]): Generator<void, Paths, void> {
  const group = new THREE.Group();
  group.name = "paths";

  const asphaltRB = new RibbonBuilder(terrain, 6);
  const concreteRB = new RibbonBuilder(terrain, 3);
  const brickRB = new RibbonBuilder(terrain, 2);
  const stepsRB = new RibbonBuilder(terrain, 3);
  const cycleRB = new RibbonBuilder(terrain, 6);
  const whiteRB = new RibbonBuilder(terrain, 1);
  const yellowRB = new RibbonBuilder(terrain, 1);
  const curbRB = new RibbonBuilder(terrain, 3);
  const all = [asphaltRB, concreteRB, brickRB, stepsRB, cycleRB, whiteRB, yellowRB, curbRB];
  const decals = new DecalBuilder(terrain);
  const paint: LinePaint = { white: (a, b, c, d, l) => whiteRB.quad(a, b, c, d, l), yellow: (a, b, c, d, l) => yellowRB.quad(a, b, c, d, l) };
  const cutCurb = curbCutter(data, flags);
  const sections = data.paths.map((p, i) => (lanes?.[i] && (p.kind === "major" || p.kind === "road") ? parseSection(lanes[i]!, p.width / 2) : null));

  for (let i = 0; i < data.paths.length; i++) {
    const p = data.paths[i];
    const f = flags[i] || 0;
    const hw = p.width / 2;
    if (f & 64 || p.kind === "rail") continue;
    yield;
    const ys = f & 4 ? pathY?.[i] : null;
    const ground: Ground = ys && ys.length === p.pts.length ? { at: heightAlong(p.pts, ys) } : terrain;
    for (const rb of all) rb.terrain = ground;
    decals.ground = ground;
    switch (p.kind) {
      case "major":
      case "road":
      case "service": {
        const lift = p.kind === "service" ? 0.03 : 0.04;
        (f & 1 ? brickRB : asphaltRB).add(p.pts, hw, lift, 0, ground === terrain, p.sides); // Murray Hill Road and a few alleys are brick
        // concrete curb strip on the edges of real streets
        if (p.kind !== "service" && !(f & 8)) {
          for (const sg of [1, -1]) {
            const edge = p.sides ? p.pts.map((_, k) => p.sides![k * 2 + (sg > 0 ? 1 : 0)]) : null;
            // along a trimmed or blended edge
            const line = edge ? offsetLine(p.pts, 1).map((q, k): XZ => [p.pts[k][0] + (q[0] - p.pts[k][0]) * sg * (edge[k] + 0.15), p.pts[k][1] + (q[1] - p.pts[k][1]) * sg * (edge[k] + 0.15)]) : offsetLine(p.pts, sg * (hw + 0.15));
            for (const run of cutCurb(i, line)) curbRB.add(run, 0.18, lift + 0.01, 0, ground === terrain);
          }
        }
        if (lanes?.[i]) {
          // real cross-section from OSM (unmarked streets: "|", no paint)
          const toks = sections[i];
          if (toks) paintSection(toks, p.pts, lift, paint, decals);
        } else if (p.kind === "major" || p.width >= 9) {
          // double yellow centre + white edge lines
          if (!(f & 8)) {
            dashes(yellowRB, offsetLine(p.pts, 0.12), 0.11, 1e9, 1, lift + 0.012);
            dashes(yellowRB, offsetLine(p.pts, -0.12), 0.11, 1e9, 1, lift + 0.012);
          } else {
            dashes(whiteRB, p.pts, 0.12, 3, 6, lift + 0.012);
          }
          if (hw > 4) {
            dashes(whiteRB, offsetLine(p.pts, hw - 0.5), 0.12, 1e9, 1, lift + 0.012);
            dashes(whiteRB, offsetLine(p.pts, -hw + 0.5), 0.12, 1e9, 1, lift + 0.012);
          }
          if (hw > 6.5) {
            // lane dividers on wide avenues (Euclid, MLK)
            dashes(whiteRB, offsetLine(p.pts, hw / 2), 0.12, 3, 9, lift + 0.012);
            dashes(whiteRB, offsetLine(p.pts, -hw / 2), 0.12, 3, 9, lift + 0.012);
          }
        } else if (p.kind === "road" && p.width >= 6.5) {
          dashes(yellowRB, p.pts, 0.11, 3, 6, lift + 0.012);
        }
        break;
      }
      case "footway": {
        if (f & 2) {
          // crossing: asphalt underlay + zebra bars across the walking direction
          asphaltRB.add(p.pts, hw, 0.045, 0, ground === terrain);
          const pts = resample(p.pts);
          let acc = 0.3;
          for (let k = 1; k < pts.length; k++) {
            const [ax, az] = pts[k - 1], [bx, bz] = pts[k], L = Math.hypot(bx - ax, bz - az);
            if (L < 1e-3) continue;
            const ux = (bx - ax) / L, uz = (bz - az) / L, nx = -uz * hw, nz = ux * hw;
            for (let s = acc; s < L; s += 1.1) {
              const x0 = ax + ux * s, z0 = az + uz * s, x1 = x0 + ux * 0.55, z1 = z0 + uz * 0.55;
              whiteRB.quad([x0 - nx, z0 - nz], [x1 - nx, z1 - nz], [x1 + nx, z1 + nz], [x0 + nx, z0 + nz], 0.06);
              acc = s + 1.1 - L;
            }
            if (acc < 0) acc = 0;
          }
        } else if (f & 1) brickRB.add(p.pts, hw, 0.06, 0, ground === terrain, p.sides); // brick / pavers only where OSM says so: the Case Quad walks are concrete
        else concreteRB.add(p.pts, hw, 0.065, 0, ground === terrain, p.sides);
        break;
      }
      case "steps":
        if (!solid?.has(i)) stepsRB.add(p.pts, hw, 0.07, 0, ground === terrain);
        break;
      case "cycleway":
        cycleRB.add(p.pts, hw, 0.055, 0, ground === terrain, p.sides);
        break;
    }
  }
  for (const rb of all) rb.terrain = terrain;
  decals.ground = terrain;
  stopBars(data.paths, flags, sections, paint, (i) => !!((flags[i] || 0) & 4));
  yield;
  yield* parkingStalls(data.paths, flags, data.areas, data.buildings, paint);

  yield;
  // laid patterns: cobbles round the Case Quad lawns, the bands of Toby's Plaza
  const paversRB = new RibbonBuilder(terrain, 0.9);
  for (const l of [...cobbleEdges(data), ...plazaBands(data)]) paversRB.add(l.pts, l.half, 0.035, l.offset);
  yield;
  const paving = createPaving([paversRB, asphaltRB, curbRB, concreteRB, brickRB, stepsRB, cycleRB, whiteRB, yellowRB].map((rb) => ({ pos: rb.pos, idx: rb.laid })));
  yield;

  const mats: THREE.Material[] = [];
  const geos: THREE.BufferGeometry[] = [];
  const add = (rb: RibbonBuilder, mat: THREE.MeshStandardMaterial, layer: number, shadow = true) => {
    const g = rb.build();
    if (!g) return;
    groundLayer(mat, layer);
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = shadow;
    m.renderOrder = layer;
    m.matrixAutoUpdate = false;
    group.add(m);
    mats.push(mat);
    geos.push(g);
  };
  const wetPatch = (mat: THREE.MeshStandardMaterial) => {
    const prev = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh, r) => {
      prev?.call(mat, sh, r);
      sh.uniforms.uWet = ENV.wet;
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform float uWet;\n" + NOISE_GLSL)
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor, 0.25, uWet);\n  diffuseColor.rgb *= 0.82 + 0.22 * facNoise(vSnowWP.xz * 0.11) + 0.14 * facNoise(vSnowWP.xz * 0.55 + 7.0);\n  diffuseColor.rgb *= mix(1.0, 0.7, uWet);");
    };
    return mat;
  };
  const asphalt = asphaltTexture(), concrete = pathTexture(), brick = brickPathTexture();
  yield;
  add(paversRB, wetPatch(addSnow(new THREE.MeshStandardMaterial({ color: 0xa8a5a1, roughness: 0.9, map: plazaTexture() }), 0.5, "pavers")), 1);
  add(asphaltRB, wetPatch(addSnow(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, map: asphalt }), 0.35, "asphalt")), 1);
  add(curbRB, addSnow(new THREE.MeshStandardMaterial({ color: 0xc9c4ba, roughness: 0.9 }), 0.8, "curb"), 2);
  yield;
  add(cycleRB, wetPatch(addSnow(new THREE.MeshStandardMaterial({ color: 0xd0c6bd, roughness: 0.9, map: asphalt }), 0.5, "cycle")), 2);
  add(concreteRB, wetPatch(addSnow(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, map: concrete }), 0.5, "concrete")), 3);
  yield;
  add(brickRB, wetPatch(addSnow(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, map: brick }), 0.5, "brick")), 3);
  add(stepsRB, addSnow(new THREE.MeshStandardMaterial({ color: 0xb0aaa0, roughness: 0.9, map: concrete }), 0.6, "steps"), 4);
  yield;
  add(yellowRB, addSnow(new THREE.MeshStandardMaterial({ color: 0xd8a920, roughness: 0.6 }), 0.35, "yellow"), 5, true);
  add(whiteRB, addSnow(new THREE.MeshStandardMaterial({ color: 0xe8e8e2, roughness: 0.6 }), 0.35, "white"), 5, true);
  yield;
  const dg = decals.build();
  let symbolTex: THREE.Texture | null = null;
  if (dg) {
    const dm = addSnow(decalMaterial(), 0.35, "decal");
    symbolTex = dm.map;
    groundLayer(dm, 5);
    const m = new THREE.Mesh(dg, dm);
    m.name = "street-symbols";
    m.receiveShadow = true;
    m.renderOrder = 5;
    m.matrixAutoUpdate = false;
    group.add(m);
    mats.push(dm);
    geos.push(dg);
  }


  return {
    group,
    paving,
    dispose() {
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
      symbolTex?.dispose();
    },
  };
}
