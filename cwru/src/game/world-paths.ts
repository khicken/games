// Paths: streets and drives as ribbons, walks and plazas as one united surface per material (data/walks.ts, made by
// scripts/campus-walks.mjs), all laid exactly on the terrain mesh (world-drape.ts). Roads get lane markings,
// crossings get zebra stripes. Bridge ways follow their baked deck heights instead of the ground; railway track is
// built by world-rail.ts. Draw order between overlapping ribbons comes from a small lift plus a depth offset per
// layer, so sidewalks sit on roads and markings on both. Street paint (lanes, arrows, stop bars, parking stalls) is laid
// out by world-markings.ts from the OSM lane tags baked by build-campus.mjs.

import * as THREE from "three";
import { groundLayer } from "./ground-layers";
import type { CampusData, XZ } from "./contracts";
import type { WalkSurface } from "./data/walks";
import { addSnow, ENV, NOISE_GLSL, WET_EMIT, WET_ROUGH } from "./render-env";
import { createDrape, type Drape } from "./world-drape";
import { asphaltTexture, brickPathTexture, pathTexture, plazaTexture } from "./textures";
import { pointInPoly, type Terrain } from "./world-geom";
import { createPaving, type Paving } from "./world-paving";
import { cobbleEdges, plazaBands } from "./world-pavers";
import { heightAlong } from "./world-struct";
import { inJunctionFill, JUNCTION_FILLS } from "./world-junctions";
import { clipQuad, DecalBuilder, decalMaterial, HATCHED, type LinePaint, paintClip, paintSection, parkingStalls, parseSection, stopBars } from "./world-markings";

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

function resample(pts: XZ[], step = MAX_SEG): XZ[] {
  const out: XZ[] = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i];
    const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / step));
    for (let k = 1; k <= n; k++) out.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
  }
  return out;
}

/** The point before a path's start and after its end on the street piece that carries on from it, if any. */
type Ends = readonly [XZ | null, XZ | null];

/**
 * Street pieces that carry on from one another (two ends on one node, heading on, nothing else ending there): each
 * end is cut square to the bend between both pieces, not to its own last segment, so the joint shows no wedge of
 * grass on one side and no overlap on the other (MLK Dr at -506,-761 had a 6 degree bend: a 1.2 m wedge).
 */
function carryOn(paths: CampusData["paths"]): Ends[] {
  const at = new Map<number, [number, 0 | 1][]>();
  paths.forEach((p, i) => {
    if ((p.kind !== "major" && p.kind !== "road" && p.kind !== "service") || p.pts.length < 2) return;
    for (const e of [0, 1] as const) {
      const q = p.pts[e ? p.pts.length - 1 : 0], k = Math.round(q[0] * 20) * 1e6 + Math.round(q[1] * 20);
      const l = at.get(k);
      if (l) l.push([i, e]);
      else at.set(k, [[i, e]]);
    }
  });
  const out = paths.map((): [XZ | null, XZ | null] => [null, null]);
  for (const l of at.values()) {
    if (l.length !== 2 || l[0][0] === l[1][0]) continue;
    const [[i, ei], [j, ej]] = l, P = paths[i].pts, Q = paths[j].pts;
    const node = ei ? P[P.length - 1] : P[0], pin = ei ? P[P.length - 2] : P[1], qin = ej ? Q[Q.length - 2] : Q[1];
    const ax = pin[0] - node[0], az = pin[1] - node[1], bx = qin[0] - node[0], bz = qin[1] - node[1];
    if (ax * bx + az * bz > -0.7 * Math.hypot(ax, az) * Math.hypot(bx, bz)) continue;
    out[i][ei] = qin;
    out[j][ej] = pin;
  }
  return out;
}

/**
 * A crossing's points, run on to the walk beyond where it ends out on the asphalt: the walks keep their place when the
 * build widens or moves a street, so the zebra can stop short of the kerb.
 */
function toKerb(paths: CampusData["paths"], flags: Uint8Array, own: number): XZ[] {
  const walk = (i: number) => i !== own && (paths[i].kind === "footway" || paths[i].kind === "cycleway");
  const onStreet = ([x, z]: XZ) => paths.some((p) => (p.kind === "major" || p.kind === "road") && p.pts.some((b, k) => {
    if (!k) return false;
    const a = p.pts[k - 1], dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
    return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) < p.width / 2 - 0.6;
  }));
  let out = paths[own].pts;
  for (const last of [false, true]) {
    const e = out[last ? out.length - 1 : 0], b = out[last ? out.length - 2 : 1], l = Math.hypot(e[0] - b[0], e[1] - b[1]) || 1;
    if (paths.some((p, i) => walk(i) && p.pts.some((q) => Math.hypot(q[0] - e[0], q[1] - e[1]) < 0.6))) continue;
    let next: XZ | undefined;
    paths.forEach((p, i) => {
      if (next || !walk(i) || flags[i] & 2) return;
      next = [p.pts[0], p.pts[p.pts.length - 1]].find((q) => {
        const d = Math.hypot(q[0] - e[0], q[1] - e[1]);
        return d < 3 && (q[0] - e[0]) * (e[0] - b[0]) + (q[1] - e[1]) * (e[1] - b[1]) > 0.9 * d * l;
      });
    });
    if (next && onStreet(e)) out = last ? [...out, next] : [next, ...out];
  }
  return out;
}

/** Kerb top over the street surface (m): a kerb face about 13 cm tall. */
const KERB = 0.13;

/** Builds a ribbon (triangle strip as indexed tris) along pts. uv = world xz / meters. */
class RibbonBuilder {
  pos: number[] = [];
  uv: number[] = [];
  idx: number[] = [];
  /** The triangles (a subset of idx) that lie on the ground: what paving.at() reads. */
  laid: number[] = [];
  private drape: Drape;
  constructor(public terrain: Ground, private meters: number, base: Terrain) {
    this.drape = createDrape(base, this.pos, this.uv, this.idx, meters);
  }
  /** Lays a ribbon on the ground: mitred at the bends, every piece flat on its terrain triangle. */
  private lay(pts: XZ[], halfW: number, lift: number, offset: number, sides?: Float32Array, ext?: Ends) {
    const n = pts.length, loop = n > 3 && pts[0][0] === pts[n - 1][0] && pts[0][1] === pts[n - 1][1], i0 = this.idx.length;
    let lx = 0, lz = 0, rx = 0, rz = 0;
    for (let i = 0; i < n; i++) {
      const p = pts[i], a = i ? pts[i - 1] : loop ? pts[n - 2] : (ext?.[0] ?? null), c = i < n - 1 ? pts[i + 1] : loop ? pts[1] : (ext?.[1] ?? null);
      const u = a && Math.hypot(p[0] - a[0], p[1] - a[1]) > 1e-4 ? a : null, v = c && Math.hypot(c[0] - p[0], c[1] - p[1]) > 1e-4 ? c : null;
      const l1 = u ? Math.hypot(p[0] - u[0], p[1] - u[1]) : 1, l2 = v ? Math.hypot(v[0] - p[0], v[1] - p[1]) : 1;
      const d1x = u ? (p[0] - u[0]) / l1 : 0, d1z = u ? (p[1] - u[1]) / l1 : 0, d2x = v ? (v[0] - p[0]) / l2 : 0, d2z = v ? (v[1] - p[1]) / l2 : 0;
      const tx = d1x + d2x, tz = d1z + d2z, tl = Math.hypot(tx, tz);
      const nx = tl > 1e-3 ? -tz / tl : -d1z, nz = tl > 1e-3 ? tx / tl : d1x;
      const scale = u && v ? 1 / Math.max(0.5, -nx * d1z + nz * d1x) : 1;
      const left = sides ? sides[i * 2] : halfW, right = sides ? sides[i * 2 + 1] : halfW;
      const ax = p[0] + nx * (offset - left) * scale, az = p[1] + nz * (offset - left) * scale, bx = p[0] + nx * (offset + right) * scale, bz = p[1] + nz * (offset + right) * scale;
      if (i) {
        this.drape.add([lx, lz, rx, rz, ax, az], lift);
        this.drape.add([rx, rz, bx, bz, ax, az], lift);
      }
      lx = ax; lz = az; rx = bx; rz = bz;
    }
    for (let k = i0; k < this.idx.length; k++) this.laid.push(this.idx[k]);
  }
  /** Lays a flat shape (outer ring, then holes) on the ground. */
  fill(rings: XZ[][], lift: number) {
    const v = rings.map((r) => r.map(([x, z]) => new THREE.Vector2(x, z))), all = rings.flat(), i0 = this.idx.length;
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(v[0], v.slice(1))) this.drape.add([all[a][0], all[a][1], all[b][0], all[b][1], all[c][0], all[c][1]], lift);
    for (let k = i0; k < this.idx.length; k++) this.laid.push(this.idx[k]);
  }
  /** sides: half-widths left, right at each point of pts0 (Path.sides), instead of halfW. */
  add(pts0: XZ[], halfW: number, lift: number, offset = 0, onGround = true, sides?: Float32Array, ext?: Ends) {
    if (pts0.length < 2) return;
    if (onGround) return this.lay(pts0, halfW, lift, offset, sides, ext);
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
      }
      if (i > 0) {
        const k0 = base + (i - 1) * cols, k1 = base + i * cols;
        // (k0+c, k0+c+1) previous row, (k1+c, k1+c+1) this row
        for (let c = 0; c < cols - 1; c++) this.idx.push(k0 + c, k0 + c + 1, k1 + c, k0 + c + 1, k1 + c + 1, k1 + c);
      }
    }
    this.clearCrests(base, idxStart, lift);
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
  quad(a: XZ, b: XZ, c: XZ, d: XZ, lift: number, onGround: boolean) {
    const i0 = this.idx.length;
    if (onGround) {
      this.drape.add([a[0], a[1], b[0], b[1], c[0], c[1], d[0], d[1]], lift);
      // (paint is part of what wheels and feet stand on: world.heightAt)
      for (let k = i0; k < this.idx.length; k++) this.laid.push(this.idx[k]);
      return;
    }
    const base = this.pos.length / 3, idxStart = this.idx.length;
    for (const p of [a, b, c, d]) {
      this.pos.push(p[0], this.terrain.at(p[0], p[1]) + lift, p[1]);
      this.uv.push(p[0] / this.meters, p[1] / this.meters);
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
 * The kerb's faces: the face the gutter runs along and the back, from just under the surfaces beside them up to the
 * kerb top (the draped curb strip on top is part of the paving, so feet and wheels feel the step), and a cap where a
 * run ends at a drive or a crossing. Points every metre, on the same ground as the strip.
 */
class KerbFaces {
  pos: number[] = [];
  idx: number[] = [];
  /** run: the kerb's centre line; road = +1 when the carriageway lies to the run's left, -1 to its right. */
  add(run: XZ[], ground: Ground, half: number, road: number, bottom: number, top: number, back: number) {
    const pts = resample(run, 1);
    if (pts.length < 2) return;
    const N = pts.length;
    const F: number[][] = [], B: number[][] = [];
    for (let k = 0; k < N; k++) {
      const a = pts[Math.max(0, k - 1)], c = pts[Math.min(N - 1, k + 1)], L = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
      // toward the road: left of travel is (tz, -tx)
      const nx = ((c[1] - a[1]) / L) * road, nz = (-(c[0] - a[0]) / L) * road;
      const fx = pts[k][0] + nx * half, fz = pts[k][1] + nz * half, bx = pts[k][0] - nx * half, bz = pts[k][1] - nz * half;
      const gf = ground.at(fx, fz), gb = ground.at(bx, bz);
      F.push([fx, gf + bottom, fz, fx, gf + top, fz]);
      B.push([bx, gb + top, bz, bx, gb + back, bz]);
    }
    // front strip, back strip (own vertices each, so the edges stay sharp), then the two end caps
    for (const S of [F, B]) {
      const b0 = this.pos.length / 3;
      for (const s of S) this.pos.push(...s);
      for (let k = 1; k < N; k++) {
        const p = b0 + (k - 1) * 2, q = b0 + k * 2;
        this.idx.push(p, p + 1, q, p + 1, q + 1, q);
      }
    }
    for (const k of [0, N - 1]) {
      const c0 = this.pos.length / 3;
      this.pos.push(...F[k], ...B[k]);
      this.idx.push(c0, c0 + 1, c0 + 2, c0, c0 + 2, c0 + 3);
    }
  }
  build(): THREE.BufferGeometry | null {
    if (!this.idx.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setIndex(this.idx);
    g.computeVertexNormals();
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
    // walks and bike paths too: where one runs across the kerb line the kerb drops to a ramp (a raised kerb would be a
    // 13 cm step on the way)
    if (f & 68 || !(p.kind === "major" || p.kind === "road" || p.kind === "service" || p.kind === "footway" || p.kind === "cycleway")) return;
    const hw = p.width / 2 + 0.6;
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
  const covered = (own: number, x: number, z: number, ux: number, uz: number) => {
    // inside a junction paved as one (world-junctions.ts) the kerbs between its carriageways go; its islands keep theirs
    if (inJunctionFill(x, z, 0.4)) return true;
    for (const v of grid.get(Math.floor(x / CS) * 8192 + Math.floor(z / CS)) || []) {
      const i = Math.floor(v / 4096);
      if (i === own) continue;
      const p = data.paths[i], a = p.pts[(v % 4096) - 1], b = p.pts[v % 4096];
      const dx = b[0] - a[0], dz = b[1] - a[1], L = dx * dx + dz * dz, t = L ? ((x - a[0]) * dx + (z - a[1]) * dz) / L : 0;
      // (a walk that stops at the kerb: its ramp reaches 0.6 m past the end of its line)
      const walk = p.kind === "footway" || p.kind === "cycleway", j = v % 4096, ext = walk && L ? 0.6 / Math.sqrt(L) : 0;
      if (t < (j === 1 ? -ext : 0) || t > (j === p.pts.length - 1 ? 1 + ext : 1)) continue;
      // a walk cuts the kerb only where it runs across it, not where a sidewalk runs along it: a slanting one counts
      // when its ends lie on both sides of the kerb line (a stub out to the street at 40 degrees; a sidewalk keeps to one)
      // (or where its own line jogs onto the kerb: an OSM kink the walk's trimmed sides hide, sides 0.9/0, and a
      // person walking it would trip on the kerb top)
      const onLine = walk && t >= 0 && t <= 1 && Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) < 0.25;
      if (walk && !onLine && !((flags[i] || 0) & 2) && Math.abs(dx * ux + dz * uz) > 0.6 * Math.sqrt(L)) {
        const l = Math.sqrt(L), e0 = j === 1 ? 0.6 / l : 0, e1 = j === p.pts.length - 1 ? 0.6 / l : 0;
        const s0 = (a[0] - dx * e0 - x) * uz - (a[1] - dz * e0 - z) * ux, s1 = (b[0] + dx * e1 - x) * uz - (b[1] + dz * e1 - z) * ux;
        if (s0 * s1 >= 0) continue;
      }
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
        const ul = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        if (!covered(own, q[0], q[1], (b[0] - a[0]) / ul, (b[1] - a[1]) / ul)) {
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

function offsetLine(pts: XZ[], off: number, ext?: Ends): XZ[] {
  const out: XZ[] = [];
  for (let i = 0; i < pts.length; i++) {
    // mitred as the ribbons are (lay): the bisector of the two pieces, pushed out 1/cos of the half angle (at most 2x);
    // a chord normal alone pulls the line in along both pieces at a bend (Wade Park's kerb 0.5 m into the lane)
    const p = pts[i], a = (!i && ext?.[0]) || pts[Math.max(0, i - 1)], c = (i === pts.length - 1 && ext?.[1]) || pts[Math.min(pts.length - 1, i + 1)];
    const l1 = Math.hypot(p[0] - a[0], p[1] - a[1]), l2 = Math.hypot(c[0] - p[0], c[1] - p[1]);
    const d1x = l1 > 1e-4 ? (p[0] - a[0]) / l1 : 0, d1z = l1 > 1e-4 ? (p[1] - a[1]) / l1 : 0, d2x = l2 > 1e-4 ? (c[0] - p[0]) / l2 : 0, d2z = l2 > 1e-4 ? (c[1] - p[1]) / l2 : 0;
    let tx = d1x + d2x, tz = d1z + d2z;
    const l = Math.hypot(tx, tz);
    if (l < 1e-3) (tx = d1x || d2x), (tz = d1z || d2z);
    else (tx /= l), (tz /= l);
    const sc = l1 > 1e-4 && l2 > 1e-4 ? 1 / Math.max(0.5, tx * d1x + tz * d1z) : 1;
    out.push([p[0] - tz * off * sc, p[1] + tx * off * sc]);
  }
  return out;
}

/** Dash quads along a polyline (dash/gap in m). */
function dashes(rb: { quad: RibbonBuilder["quad"] }, pts0: XZ[], w: number, dash: number, gap: number, lift: number, onGround: boolean) {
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
        rb.quad([x0 - nx, z0 - nz], [x1 - nx, z1 - nz], [x1 + nx, z1 + nz], [x0 + nx, z0 + nz], lift, onGround);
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
export function* createPaths(data: CampusData, terrain: Terrain, flags: Uint8Array, solid?: Set<number>, pathY?: (Float32Array | null)[], lanes?: (string | null)[], walks?: WalkSurface): Generator<void, Paths, void> {
  const group = new THREE.Group();
  group.name = "paths";
  group.userData.terrain = terrain; // for scripts/street-test.mjs (with userData.paving, below)

  const builder = (meters: number) => new RibbonBuilder(terrain, meters, terrain);
  const asphaltRB = builder(6), concreteRB = builder(3), brickRB = builder(2), stepsRB = builder(3), cycleRB = builder(6);
  const plazaRB = builder(4), whiteRB = builder(1), yellowRB = builder(1), curbRB = builder(3);
  let grounded = true; // the current path lies on the terrain, not on a deck
  const all = [asphaltRB, plazaRB, concreteRB, brickRB, stepsRB, cycleRB, whiteRB, yellowRB, curbRB];
  const decals = new DecalBuilder(terrain);
  const kerbs = new KerbFaces();
  // a street's paint stays on its own carriageway and out of junction boxes (paintClip)
  const clipFor = paintClip(data.paths, flags);
  let clip: ((x: number, z: number) => boolean) | null = null;
  const clipped = (put: LinePaint["white"]): LinePaint["white"] => (a, b, c, d, l) => (clip ? clipQuad(a, b, c, d, l, clip, put) : put(a, b, c, d, l));
  const paint: LinePaint = { white: clipped((a, b, c, d, l) => whiteRB.quad(a, b, c, d, l, grounded)), yellow: clipped((a, b, c, d, l) => yellowRB.quad(a, b, c, d, l, grounded)) };
  const whiteQ = { quad: (a: XZ, b: XZ, c: XZ, d: XZ, l: number) => paint.white(a, b, c, d, l) }, yellowQ = { quad: (a: XZ, b: XZ, c: XZ, d: XZ, l: number) => paint.yellow(a, b, c, d, l) };
  const cutCurb = curbCutter(data, flags);
  const ext = carryOn(data.paths);
  const sections = data.paths.map((p, i) => (lanes?.[i] && (p.kind === "major" || p.kind === "road") ? parseSection(HATCHED.test(p.name || "") ? lanes[i]!.replace(/(^| )y( |$)/, "$1h$2") : lanes[i]!, p.width / 2) : null));

  for (let i = 0; i < data.paths.length; i++) {
    const p = data.paths[i];
    const f = flags[i] || 0;
    const hw = p.width / 2;
    if (f & 64 || p.kind === "rail") continue;
    yield;
    const ys = f & 4 ? pathY?.[i] : null;
    const ground: Ground = ys && ys.length === p.pts.length ? { at: heightAlong(p.pts, ys) } : terrain;
    grounded = ground === terrain;
    for (const rb of all) rb.terrain = ground;
    decals.ground = ground;
    switch (p.kind) {
      case "major":
      case "road":
      case "service": {
        const lift = p.kind === "service" ? 0.025 : 0.03;
        (f & 1 ? brickRB : asphaltRB).add(p.pts, hw, lift, 0, ground === terrain, p.sides, ext[i]); // Murray Hill Road and a few alleys are brick
        // concrete curb strip on the edges of real streets
        if (p.kind !== "service" && !(f & 8)) {
          for (const sg of [1, -1]) {
            const edge = p.sides ? p.pts.map((_, k) => p.sides![k * 2 + (sg > 0 ? 1 : 0)]) : null;
            // along a trimmed or blended edge
            const line = edge ? offsetLine(p.pts, 1, ext[i]).map((q, k): XZ => [p.pts[k][0] + (q[0] - p.pts[k][0]) * sg * (edge[k] + 0.15), p.pts[k][1] + (q[1] - p.pts[k][1]) * sg * (edge[k] + 0.15)]) : offsetLine(p.pts, sg * (hw + 0.15), ext[i]);
            for (const run of cutCurb(i, line)) {
              // a raised kerb: the strip on top 13 cm over the asphalt, faces down to the gutter and the verge
              curbRB.add(run, 0.18, lift + KERB, 0, ground === terrain);
              kerbs.add(run, ground, 0.18, sg, lift - 0.05, lift + KERB, -0.02);
            }
          }
        }
        clip = decals.clip = p.kind === "service" ? null : clipFor(i);
        if (lanes?.[i]) {
          // real cross-section from OSM (unmarked streets: "|", no paint)
          const toks = sections[i];
          if (toks) paintSection(toks, p.pts, lift, paint, decals);
        } else if (p.kind === "major" || p.width >= 9) {
          // double yellow centre + white edge lines
          if (!(f & 8)) {
            dashes(yellowQ, offsetLine(p.pts, 0.12), 0.11, 1e9, 1, lift + 0.012, grounded);
            dashes(yellowQ, offsetLine(p.pts, -0.12), 0.11, 1e9, 1, lift + 0.012, grounded);
          } else {
            dashes(whiteQ, p.pts, 0.12, 3, 6, lift + 0.012, grounded);
          }
          if (hw > 4) {
            dashes(whiteQ, offsetLine(p.pts, hw - 0.5), 0.12, 1e9, 1, lift + 0.012, grounded);
            dashes(whiteQ, offsetLine(p.pts, -hw + 0.5), 0.12, 1e9, 1, lift + 0.012, grounded);
          }
          if (hw > 6.5) {
            // lane dividers on wide avenues (Euclid, MLK)
            dashes(whiteQ, offsetLine(p.pts, hw / 2), 0.12, 3, 9, lift + 0.012, grounded);
            dashes(whiteQ, offsetLine(p.pts, -hw / 2), 0.12, 3, 9, lift + 0.012, grounded);
          }
        } else if (p.kind === "road" && p.width >= 6.5) {
          dashes(yellowQ, p.pts, 0.11, 3, 6, lift + 0.012, grounded);
        }
        clip = decals.clip = null;
        break;
      }
      case "footway": {
        if (f & 2) {
          // crossing: asphalt underlay + zebra bars across the walking direction
          const line = toKerb(data.paths, flags, i);
          asphaltRB.add(line, hw, 0.035, 0, ground === terrain);
          const pts = resample(line);
          let acc = 0.3;
          for (let k = 1; k < pts.length; k++) {
            const [ax, az] = pts[k - 1], [bx, bz] = pts[k], L = Math.hypot(bx - ax, bz - az);
            if (L < 1e-3) continue;
            const ux = (bx - ax) / L, uz = (bz - az) / L, nx = -uz * hw, nz = ux * hw;
            for (let s = acc; s < L; s += 1.1) {
              const x0 = ax + ux * s, z0 = az + uz * s, x1 = x0 + ux * 0.55, z1 = z0 + uz * 0.55;
              whiteRB.quad([x0 - nx, z0 - nz], [x1 - nx, z1 - nz], [x1 + nx, z1 + nz], [x0 + nx, z0 + nz], 0.047, grounded);
              acc = s + 1.1 - L;
            }
            if (acc < 0) acc = 0;
          }
        } else if (walks && grounded) break; // part of the united surface, below
        else if (f & 1) brickRB.add(p.pts, hw, 0.04, 0, ground === terrain, p.sides); // brick / pavers only where OSM says so: the Case Quad walks are concrete
        else concreteRB.add(p.pts, hw, 0.045, 0, ground === terrain, p.sides);
        break;
      }
      case "steps":
        if (!solid?.has(i)) stepsRB.add(p.pts, hw, 0.07, 0, ground === terrain);
        break;
      case "cycleway":
        if (walks && grounded && !(f & 2)) break;
        cycleRB.add(p.pts, hw, 0.035, 0, ground === terrain, p.sides);
        break;
    }
  }
  for (const rb of all) rb.terrain = terrain;
  decals.ground = terrain;
  grounded = true;
  // junctions paved as one: asphalt between the carriageways (1 cm under their ribbons), kerbed brick islands
  for (const J of JUNCTION_FILLS) {
    asphaltRB.fill([J.ring, ...J.islands], 0.02);
    for (const isl of J.islands) {
      const ring: XZ[] = [...isl, isl[0]], [a, b] = ring, L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      // the road lies outside the ring: on the run's left (tz, -tx) or its right
      const lx = (a[0] + b[0]) / 2 + ((b[1] - a[1]) / L) * 0.3, lz = (a[1] + b[1]) / 2 - ((b[0] - a[0]) / L) * 0.3;
      // a kerb round it, cut where a crossing walks over (the pavers inside lie at walk height, a cut-through)
      for (const run of cutCurb(-1, ring)) {
        curbRB.add(run, 0.18, 0.03 + KERB, 0, true);
        kerbs.add(run, terrain, 0.18, pointInPoly(lx, lz, isl) ? -1 : 1, -0.02, 0.03 + KERB, 0.05);
      }
      brickRB.fill([isl], 0.05);
    }
  }
  if (walks)
    for (const [rb, list, lift] of [[concreteRB, walks.concrete, 0.045], [brickRB, walks.brick, 0.04], [cycleRB, walks.asphalt, 0.035], [plazaRB, walks.pavers, 0.04]] as const) {
      let n = 0;
      for (const s of list) {
        rb.fill(s, lift);
        if (!(++n % 200)) yield;
      }
    }
  clip = clipFor.any; // stop bars stop at the kerb
  stopBars(data.paths, flags, sections, paint, (i) => !!((flags[i] || 0) & 4));
  clip = null;
  yield;
  yield* parkingStalls(data.paths, flags, data.areas, data.buildings, paint);

  yield;
  // laid patterns: cobbles round the Case Quad lawns, the bands of Toby's Plaza
  const paversRB = builder(0.9);
  for (const l of [...cobbleEdges(data), ...plazaBands(data)]) paversRB.add(l.pts, l.half, 0.049, l.offset);
  yield;
  const paving = createPaving([paversRB, asphaltRB, curbRB, plazaRB, concreteRB, brickRB, stepsRB, cycleRB, whiteRB, yellowRB].map((rb) => ({ pos: rb.pos, idx: rb.laid })));
  group.userData.paving = paving;
  yield;

  const mats: THREE.Material[] = [];
  const geos: THREE.BufferGeometry[] = [];
  const add = (rb: RibbonBuilder, mat: THREE.MeshStandardMaterial, layer: number, shadow = true, name = "") => {
    const g = rb.build();
    if (!g) return;
    groundLayer(mat, layer);
    const m = new THREE.Mesh(g, mat);
    m.name = name;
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
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\n  diffuseColor.rgb *= 0.82 + 0.22 * facNoise(vSnowWP.xz * 0.11) + 0.14 * facNoise(vSnowWP.xz * 0.55 + 7.0);\n" + WET_ROUGH("vSnowWP"))
        .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n" + WET_EMIT("vSnowWP"));
    };
    return mat;
  };
  const asphalt = asphaltTexture(), concrete = pathTexture(), brick = brickPathTexture();
  yield;
  const tiles = plazaTexture();
  add(plazaRB, wetPatch(addSnow(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, map: tiles }), 0.5, "plaza")), 2);
  add(paversRB, wetPatch(addSnow(new THREE.MeshStandardMaterial({ color: 0xa8a5a1, roughness: 0.9, map: tiles }), 0.5, "pavers")), 4);
  add(asphaltRB, wetPatch(addSnow(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, map: asphalt }), 0.35, "asphalt")), 1);
  add(curbRB, addSnow(new THREE.MeshStandardMaterial({ color: 0xc9c4ba, roughness: 0.9 }), 0.8, "curb"), 2);
  {
    const g = kerbs.build();
    if (g) {
      const mat = new THREE.MeshStandardMaterial({ color: 0xb4afa5, roughness: 0.9, side: THREE.DoubleSide });
      const m = new THREE.Mesh(g, mat);
      m.name = "kerb-faces";
      m.receiveShadow = true;
      m.matrixAutoUpdate = false;
      group.add(m);
      mats.push(mat);
      geos.push(g);
    }
  }
  yield;
  add(cycleRB, wetPatch(addSnow(new THREE.MeshStandardMaterial({ color: 0xd0c6bd, roughness: 0.9, map: asphalt }), 0.5, "cycle")), 2);
  add(concreteRB, wetPatch(addSnow(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, map: concrete }), 0.5, "concrete")), 3);
  yield;
  add(brickRB, wetPatch(addSnow(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, map: brick }), 0.5, "brick")), 3);
  add(stepsRB, addSnow(new THREE.MeshStandardMaterial({ color: 0xb0aaa0, roughness: 0.9, map: concrete }), 0.6, "steps"), 4);
  yield;
  add(yellowRB, addSnow(new THREE.MeshStandardMaterial({ color: 0xd8a920, roughness: 0.6 }), 0.35, "yellow"), 5, true, "paint-yellow");
  add(whiteRB, addSnow(new THREE.MeshStandardMaterial({ color: 0xe8e8e2, roughness: 0.6 }), 0.35, "white"), 5, true, "paint-white");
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
