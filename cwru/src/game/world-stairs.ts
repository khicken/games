// Stairs: OSM highway=steps as real 3D staircases. Each flight follows its own terrain profile: the ground under the
// tread footprint (max across the width, made monotone uphill) is quantised into equal risers (OSM step_count when it
// fits, else ~16 cm), with a minimum tread depth, so long gentle stretches become landings and every tread sits on or
// above the ground (the stringer walls close the gap down to it). Sharp turns (switchbacks) get a level landing.
// Cheek walls, handrails, and for covered stairs (the Elephant Stairs at the South Residential Village) a timber roof
// on posts. Everything merges into a few meshes.
// The tread tops are walkable ground: world.heightAt reads at() (nearest flight centre line, so the arms of a
// switchback never mix), and riders are stopped by on().

import { face } from "./type";
import * as THREE from "three";
import type { CampusData, Collider, XZ } from "./contracts";
import { addSnow } from "./render-env";
import { pathTexture } from "./textures";
import type { Terrain } from "./world-geom";

export interface StairInfo {
  path: number;
  steps: number;
  bits: number;
  /** A level landing along the way: from, to (m from the bottom). */
  flat?: [number, number];
}

export interface Stairs {
  group: THREE.Group;
  /** Tread top under (x, z), or NaN off the stairs. */
  at(x: number, z: number): number;
  /** Top of the paved pad at a flight's end under (x, z), or NaN off the pads. */
  pad(x: number, z: number): number;
  /** On a flight of steps (where wheels cannot go). */
  on(x: number, z: number): boolean;
  /** Debug / tests: the built flights, bottom to top. */
  flights: { path: number; name?: string; n: number; rise: number; pts: XZ[]; y0: number; y1: number }[];
  /** The cheek walls as boxes (world.addColliders): from the ground beside them up to their top. */
  colliders: Collider[];
  dispose(): void;
}

const DS = 0.1; // profile sample spacing along the flight (m)
const MIN_TREAD = 0.28; // m
const WALL_T = 0.22; // cheek wall thickness
const CELL = 4;
const SHARP = 0.35; // rad: turns sharper than this get a level landing
const LANDING_R = 3.3; // covered stairs: octagonal landing pavilion at sharp turns (OSM maps them as small shelters)

// colours (vertex colours on a shared concrete texture)
const C_CONCRETE = new THREE.Color(0xc4beb4);
const C_CONCRETE_RISER = new THREE.Color(0xa29c92);
const C_STONE = new THREE.Color(0xb3a48c); // sandstone / granite pavers
const C_STONE_RISER = new THREE.Color(0x938771);
const C_WALL = new THREE.Color(0xa29a8e);
const C_WOOD = new THREE.Color(0xdcae7c);
const C_WOOD_RISER = new THREE.Color(0xa47a4e);
const C_TIMBER = new THREE.Color(0x94693f);
const C_RAIL = new THREE.Color(0x3c3c3a);
const C_ROOF = new THREE.Color(0x5e6062);
const C_ROOF_UNDER = new THREE.Color(0xc89a6a);

class Geo {
  pos: number[] = [];
  nrm: number[] = [];
  col: number[] = [];
  uv: number[] = [];
  /** Quad a-b-c-d, flat shaded. `up` forces the normal upward (the material is double sided, so the winding follows). */
  quad(a: number[], b: number[], c: number[], d: number[], color: THREE.Color, up?: boolean) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz);
    if (l < 1e-9) return;
    nx /= l; ny /= l; nz /= l;
    const flip = !!up && ny < 0;
    if (flip) { nx = -nx; ny = -ny; nz = -nz; }
    const horiz = Math.abs(ny) > 0.7;
    for (const p of flip ? [a, c, b, a, d, c] : [a, b, c, a, c, d]) {
      this.pos.push(p[0], p[1], p[2]);
      this.nrm.push(nx, ny, nz);
      this.col.push(color.r, color.g, color.b);
      if (horiz) this.uv.push(p[0] / 2.5, p[2] / 2.5);
      else this.uv.push((Math.abs(nx) > Math.abs(nz) ? p[2] : p[0]) / 2.5, p[1] / 2.5);
    }
  }
  tri(a: number[], b: number[], c: number[], color: THREE.Color, up?: boolean) {
    this.quad(a, b, c, c, color, up);
  }
  /** Box along a -> b on the ground plane, width w, bottom / top per end. */
  beam(ax: number, az: number, ay0: number, ay1: number, bx: number, bz: number, by0: number, by1: number, w: number, color: THREE.Color, caps = true) {
    const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz) || 1, nx = (-dz / L) * w * 0.5, nz = (dx / L) * w * 0.5;
    const A0 = [ax - nx, ay0, az - nz], A1 = [ax + nx, ay0, az + nz], B0 = [bx - nx, by0, bz - nz], B1 = [bx + nx, by0, bz + nz];
    const A0t = [ax - nx, ay1, az - nz], A1t = [ax + nx, ay1, az + nz], B0t = [bx - nx, by1, bz - nz], B1t = [bx + nx, by1, bz + nz];
    this.quad(A0t, B0t, B1t, A1t, color, true);
    this.quad(A0, B0, B0t, A0t, color);
    this.quad(A1, B1, B1t, A1t, color);
    if (caps) {
      this.quad(A0, A1, A1t, A0t, color);
      this.quad(B0, B1, B1t, B0t, color);
    }
  }
  post(x: number, z: number, y0: number, y1: number, w: number, color: THREE.Color) {
    this.beam(x - w / 2, z, y0, y1, x + w / 2, z, y0, y1, w, color);
  }
  build(): THREE.BufferGeometry | null {
    if (!this.pos.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nrm, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    g.computeBoundingSphere();
    return g;
  }
}

interface Seg { ax: number; az: number; bx: number; bz: number; s0: number; len: number; ux: number; uz: number }
interface Corner { s: number; x: number; z: number; cross: number; theta: number; zone: number; wallZone: number; i: number }

/** Polyline: segments with arc length, point / tangent / left normal at s, and the corners between segments. */
function polyline(pts: XZ[], hw: number) {
  const segs: Seg[] = [];
  let s = 0;
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i], len = Math.hypot(bx - ax, bz - az);
    if (len < 1e-3) continue;
    segs.push({ ax, az, bx, bz, s0: s, len, ux: (bx - ax) / len, uz: (bz - az) / len });
    s += len;
  }
  const L = s;
  const segAt = (s: number) => {
    let i = 0;
    while (i < segs.length - 1 && segs[i].s0 + segs[i].len < s) i++;
    return segs[i];
  };
  const at = (s: number) => {
    s = Math.max(0, Math.min(L, s));
    const g = segAt(s), t = s - g.s0;
    return { x: g.ax + g.ux * t, z: g.az + g.uz * t, tx: g.ux, tz: g.uz, nx: -g.uz, nz: g.ux };
  };
  const corners: Corner[] = [];
  for (let i = 1; i < segs.length; i++) {
    const a = segs[i - 1], b = segs[i];
    const cross = a.ux * b.uz - a.uz * b.ux, dot = a.ux * b.ux + a.uz * b.uz, theta = Math.abs(Math.atan2(cross, dot));
    // the two strips overlap until they are a full width apart: hw / sin(phi / 2), phi = interior angle
    const half = Math.max(0.05, Math.cos(theta / 2));
    corners.push({ s: b.s0, x: b.ax, z: b.az, cross, theta, zone: theta > SHARP ? Math.min(8, hw / half + 0.15) : 0, wallZone: theta > SHARP ? Math.min(8, (hw + WALL_T) / half + 0.1) : 0, i });
  }
  return { L, segs, at, corners };
}
type Poly = ReturnType<typeof polyline>;

interface Flight { segs: Seg[]; hw: number; sR: Float64Array; N: number; y0: number; r: number; fromS: number; toS: number; L: number }

/** Paving between a flight's end and the walk: a strip hw wide to each side, running PAD_L out along (ux, uz); heights 3 across. */
interface Pad { x: number; z: number; ux: number; uz: number; hw: number; L: number; h: number[] }
const PAD_L = 1.3, PAD_MAX = 4, PAD_N = 5, PAD_LIFT = 0.072; // a hair above the walk's ribbon (world-paths.ts); the last row dips into the ground

const lengthOf = (pts: XZ[]) => pts.reduce((l, p, i) => (i ? l + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0);
/** The steps ways built as 3D stairs (the flat ribbon skips them). */
export function stairPaths(data: CampusData, info: StairInfo[]): Set<number> {
  return new Set(info.filter((s) => data.paths[s.path]?.kind === "steps" && lengthOf(data.paths[s.path].pts) >= 0.6).map((s) => s.path));
}

/** paving: the top of the walks as drawn, so a flight starts and ends level with them (NaN off them). */
export function createStairs(data: CampusData, terrain: Terrain, info: StairInfo[], pavingAt: (x: number, z: number) => number): Stairs {
  const paving = (x: number, z: number) => { const p = pavingAt(x, z); return Number.isNaN(p) ? -Infinity : p; };
  const group = new THREE.Group();
  group.name = "stairs";
  const body = new Geo(), metal = new Geo();
  const runtime: Flight[] = [];
  const grid = new Map<number, number[]>(); // flight * 4096 + segment
  const key = (i: number, j: number) => (i + 32768) * 65536 + (j + 32768);
  const build = stairPaths(data, info);
  const walkAt = (x: number, z: number, lift: number) => { const t = terrain.at(x, z) + lift, p = paving(x, z); return p > t ? p : t; };
  const flights: Stairs["flights"] = [];
  const signs: { x: number; z: number; y: number; yaw: number; text: string; sub: string }[] = [];
  const pads: Pad[] = [], padGrid = new Map<number, Pad[]>();
  const discs: { x: number; z: number; r: number; y: number }[] = [];
  const colliders: Collider[] = [];
  /** A wall from (ax, az) to (bx, bz), centre line, WALL_T thick, as boxes: one when it runs along x or z, else short
   *  pieces so no box pokes more than a few cm past the wall's faces onto the treads. */
  const wallBoxes = (ax: number, az: number, bx: number, bz: number, y0: number, y1: number) => {
    const L = Math.hypot(bx - ax, bz - az);
    if (L < 1e-3) return;
    const ux = (bx - ax) / L, uz = (bz - az) / L;
    const c = Math.min(L, Math.max(WALL_T, 0.04 / Math.max(1e-4, Math.abs(ux * uz))));
    const n = Math.ceil(L / c - 1e-6), ex = (Math.abs(ux) * (L / n) + Math.abs(uz) * WALL_T) / 2, ez = (Math.abs(uz) * (L / n) + Math.abs(ux) * WALL_T) / 2;
    for (let i = 0; i < n; i++) {
      const t = ((i + 0.5) / n) * L, x = ax + ux * t, z = az + uz * t;
      colliders.push({ minX: x - ex, maxX: x + ex, minZ: z - ez, maxZ: z + ez, minY: y0, maxY: y1 });
    }
  };

  // where two flights meet end to end (a landing between them) each end's tread height: the highest ground across
  // the width, made monotone from the low end (and up to the walk at the top), read at that end (so a flight whose top meets another's top or foot
  // stops at that flight's level rather than at the ground's)
  const meets: { path: number; x: number; z: number; hw: number; y: number; top: boolean }[] = [];
  for (const st of info) {
    const p = data.paths[st.path];
    if (!p || !build.has(st.path)) continue;
    const hw = p.width / 2, pl = polyline(p.pts, hw), n = Math.max(2, Math.ceil(pl.L / DS) + 1), g: number[] = [];
    for (let i = 0; i < n; i++) { const c = pl.at((pl.L * i) / (n - 1)); let m = -Infinity; for (const o of [-1, -0.5, 0, 0.5, 1]) m = Math.max(m, terrain.at(c.x + c.nx * hw * o, c.z + c.nz * hw * o)); g.push(m); }
    const dh = g[n - 1] - g[0], up = !(dh < -0.05 || (Math.abs(dh) <= 0.05 && st.bits & 32)), lo = up ? g[0] : g[n - 1], e = up ? p.pts.at(-1)! : p.pts[0], t = walkAt(e[0], e[1], 0.055) - 0.02, hi = Math.max(...g, t - Math.max(...g) < 0.5 ? t : -Infinity);
    meets.push({ path: st.path, x: p.pts[0][0], z: p.pts[0][1], hw, y: up ? lo : hi, top: !up }, { path: st.path, x: p.pts.at(-1)![0], z: p.pts.at(-1)![1], hw, y: up ? hi : lo, top: up });
  }

  for (const st of info) {
    const path = data.paths[st.path];
    if (!path || !build.has(st.path)) continue;
    const hw = path.width / 2;
    let pts = path.pts.slice();
    let pl = polyline(pts, hw);
    // ground profile: highest ground across the tread width
    const profile = (p: Poly) => {
      const n = Math.max(2, Math.ceil(p.L / DS) + 1), f = new Float64Array(n);
      for (let i = 0; i < n; i++) {
        const c = p.at((p.L * i) / (n - 1));
        let m = -Infinity;
        for (const o of [-1, -0.5, 0, 0.5, 1]) m = Math.max(m, terrain.at(c.x + c.nx * hw * o, c.z + c.nz * hw * o));
        f[i] = m;
      }
      return f;
    };
    let f = profile(pl);
    // orient bottom -> top (terrain decides; the incline tag only when the ground is flat)
    const dh = f[f.length - 1] - f[0];
    if (dh < -0.05 || (Math.abs(dh) <= 0.05 && st.bits & 32)) {
      pts = pts.reverse();
      pl = polyline(pts, hw);
      f = profile(pl);
    }
    const n = f.length, ds = pl.L / (n - 1);
    // the foot starts at the walk's own level (its middle), not at the high side of a cross slope
    for (let i = 0; i < n && i * ds < 0.6; i++) {
      const c = pl.at(i * ds), k = (i * ds) / 0.6;
      f[i] = Math.min(Math.max(f[i], paving(c.x, c.z)), (walkAt(c.x, c.z, 0.055) - 0.02) * (1 - k) + f[i] * k);
    }
    { const c = pl.at(pl.L), top = walkAt(c.x, c.z, 0.055) - 0.02; if (top - f[n - 1] < 0.5) f[n - 1] = Math.max(f[n - 1], top); } // and the top reaches the walk up there
    { const c = pl.at(pl.L); for (const m of meets) if (m.path !== st.path && Math.hypot(m.x - c.x, m.z - c.z) < hw + m.hw && m.y > f[n - 1] && m.y - f[n - 1] < 0.5) f[n - 1] = m.y; } // or the flight it meets
    for (let i = 1; i < n; i++) f[i] = Math.max(f[i], f[i - 1]); // monotone uphill
    const y0 = f[0], R = f[n - 1] - y0;
    const flat = R < 0.1; // the terrain lost these few steps: one slab at the walk's level
    let N: number;
    if (flat) N = 1;
    else if (st.steps > 0 && R / st.steps >= 0.09 && R / st.steps <= 0.24) N = st.steps;
    else N = Math.max(1, Math.round(R / (st.steps > 0 && R / st.steps < 0.09 ? 0.1 : 0.165)));
    const r = R / N;
    // riser k (1..N) at the first sample whose ground needs tread k (treads never below the ground)
    const sR = new Float64Array(N + 2);
    sR[N + 1] = pl.L;
    {
      let k = 1;
      for (let i = 0; i < n && k <= N; i++) while (k <= N && f[i] - y0 > (k - 1) * r + 1e-4) sR[k++] = Math.max(0, (i - 1) * ds);
      for (; k <= N; k++) sR[k] = pl.L;
    }
    // landings at sharp turns: no riser inside a corner zone (moved to its downhill edge); then the minimum tread
    // depth pulls risers downhill (treads rise above the ground, never sink into it)
    if (st.bits & 4) for (const c of pl.corners) if (c.zone) c.zone = Math.max(c.zone, LANDING_R); // the whole deck is level
    for (let pass = 0; pass < 3; pass++) {
      if (st.flat) for (let k = 1; k <= N; k++) if (sR[k] > st.flat[0] && sR[k] < st.flat[1]) sR[k] = st.flat[0];
      for (const c of pl.corners) if (c.zone) for (let k = 1; k <= N; k++) if (sR[k] > c.s - c.zone && sR[k] < c.s + c.zone) sR[k] = c.s - c.zone;
      sR[N] = Math.min(sR[N], pl.L - MIN_TREAD * 0.5);
      for (let k = N - 1; k >= 1; k--) sR[k] = Math.min(sR[k], sR[k + 1] - MIN_TREAD);
    }
    if (sR[1] < 0.05) {
      // not enough run for the rise: spread them evenly (rare; short steep OSM stubs)
      const d = (pl.L - 0.1) / N;
      for (let k = 1; k <= N; k++) sR[k] = 0.05 + d * (k - 0.5);
    }
    const wood = !!(st.bits & 8), stone = !!(st.bits & 16), covered = !!(st.bits & 4);
    const cT = wood ? C_WOOD : stone ? C_STONE : C_CONCRETE, cR = wood ? C_WOOD_RISER : stone ? C_STONE_RISER : C_CONCRETE_RISER;
    const cW = wood ? C_TIMBER : C_WALL;
    const yT = (k: number) => y0 + k * r + 0.03;
    const treadK = (s: number) => {
      let lo = 0, hi = N;
      while (lo < hi) { const m = (lo + hi + 1) >> 1; if (sR[m] <= s) lo = m; else hi = m - 1; }
      return lo;
    };
    const tread = (s: number) => yT(treadK(s));
    const wallH = flat ? 0 : wood ? 0.12 : 0.28; // cheek wall above the tread
    const rails = flat ? 0 : st.bits & 3 ? st.bits & 3 : N >= 5 && !wood ? 3 : 0;
    const groundUnder = (x: number, z: number) => terrain.at(x, z) - 0.25;
    // inner side of a sharp corner: the other arm is there (skip walls / rails / posts)
    // (covered stairs: both sides inside the octagonal landing deck, which has its own posts and rail)
    const inLanding = (s: number, pad = 0) => covered && pl.corners.some((c) => c.zone && Math.abs(s - c.s) < LANDING_R - 0.15 + pad);
    const innerSkip = (s: number, side: number, pad = 0) => {
      if (inLanding(s, pad)) return true;
      for (const c of pl.corners) if (c.wallZone && Math.abs(s - c.s) < c.wallZone + pad && Math.sign(c.cross) === side) return true;
      return false;
    };

    // treads and cheek walls, per tread interval and segment (segment normals; corners get wedges below)
    const wall = (ax: number, az: number, bx: number, bz: number, nx: number, nz: number, side: number, y: number) => {
      const ip = [ax + nx * hw * side, az + nz * hw * side], iq = [bx + nx * hw * side, bz + nz * hw * side];
      const op = [ax + nx * (hw + WALL_T) * side, az + nz * (hw + WALL_T) * side], oq = [bx + nx * (hw + WALL_T) * side, bz + nz * (hw + WALL_T) * side];
      const top = y + wallH;
      body.quad([ip[0], y, ip[1]], [iq[0], y, iq[1]], [iq[0], top, iq[1]], [ip[0], top, ip[1]], cW);
      body.quad([ip[0], top, ip[1]], [iq[0], top, iq[1]], [oq[0], top, oq[1]], [op[0], top, op[1]], cW, true);
      body.quad([op[0], groundUnder(op[0], op[1]), op[1]], [oq[0], groundUnder(oq[0], oq[1]), oq[1]], [oq[0], top, oq[1]], [op[0], top, op[1]], cW);
      const m = hw + WALL_T / 2;
      wallBoxes(ax + nx * m * side, az + nz * m * side, bx + nx * m * side, bz + nz * m * side, Math.min(y, groundUnder(op[0], op[1]), groundUnder(oq[0], oq[1])), top);
    };
    for (let k = 0; k <= N; k++) {
      const a = sR[k], b = sR[k + 1];
      if (b - a < 1e-3) continue;
      const y = yT(k);
      for (const g of pl.segs) {
        const s0 = Math.max(a, g.s0), s1 = Math.min(b, g.s0 + g.len);
        if (s1 - s0 < 1e-4) continue;
        const ax = g.ax + g.ux * (s0 - g.s0), az = g.az + g.uz * (s0 - g.s0), bx = g.ax + g.ux * (s1 - g.s0), bz = g.az + g.uz * (s1 - g.s0);
        const nx = -g.uz, nz = g.ux;
        body.quad([ax + nx * hw, y, az + nz * hw], [bx + nx * hw, y, bz + nz * hw], [bx - nx * hw, y, bz - nz * hw], [ax - nx * hw, y, az - nz * hw], cT, true);
        for (const side of [1, -1]) {
          // split the wall around inner corner zones (0.25 m pieces there)
          const step = 0.25;
          let p0 = s0;
          while (p0 < s1 - 1e-4) {
            const p1 = innerSkip(p0, side) || innerSkip(Math.min(s1, p0 + step), side) ? Math.min(s1, p0 + step) : s1;
            const mid = (p0 + p1) / 2;
            if (!innerSkip(mid, side)) {
              const cx0 = g.ax + g.ux * (p0 - g.s0), cz0 = g.az + g.uz * (p0 - g.s0), cx1 = g.ax + g.ux * (p1 - g.s0), cz1 = g.az + g.uz * (p1 - g.s0);
              wall(cx0, cz0, cx1, cz1, nx, nz, side, y);
            }
            p0 = p1;
          }
        }
      }
      // riser at the start of this tread (front face, full width, plus the wall step)
      const c0 = pl.at(a);
      const span = (o: number) => [c0.x + c0.nx * o, c0.z + c0.nz * o];
      const yb = k === 0 ? Math.min(groundUnder(...(span(-hw) as [number, number])), groundUnder(...(span(hw) as [number, number])), y - 0.2) : yT(k - 1);
      {
        const l = span(hw), rr = span(-hw);
        body.quad([l[0], yb, l[1]], [rr[0], yb, rr[1]], [rr[0], y, rr[1]], [l[0], y, l[1]], cR);
        for (const side of [1, -1]) {
          if (innerSkip(a, side)) continue;
          const i0 = span(hw * side), o0 = span((hw + WALL_T) * side);
          const wb = k === 0 ? Math.min(groundUnder(i0[0], i0[1]), groundUnder(o0[0], o0[1])) : yT(k - 1) + wallH;
          body.quad([i0[0], wb, i0[1]], [o0[0], wb, o0[1]], [o0[0], y + wallH, o0[1]], [i0[0], y + wallH, i0[1]], cW);
        }
      }
      if (k === N) {
        // back face at the very top
        const e = pl.at(b);
        const at = (o: number) => [e.x + e.nx * o, e.z + e.nz * o], l = at(hw), rr = at(-hw);
        body.quad([l[0], Math.min(groundUnder(l[0], l[1]), y - 0.2), l[1]], [rr[0], Math.min(groundUnder(rr[0], rr[1]), y - 0.2), rr[1]], [rr[0], y, rr[1]], [l[0], y, l[1]], cR);
        for (const side of [1, -1]) {
          if (innerSkip(b, side)) continue;
          const i = at(hw * side), o = at((hw + WALL_T) * side);
          body.quad([i[0], Math.min(groundUnder(i[0], i[1]), y - 0.2), i[1]], [o[0], Math.min(groundUnder(o[0], o[1]), y - 0.2), o[1]], [o[0], y + wallH, o[1]], [i[0], y + wallH, i[1]], cW);
        }
      }
      // covered: a pitched timber roof stepping up with the treads
      if (covered) {
        const eave = y + 2.45, ridge = eave + 0.55, ov = hw + WALL_T + 0.35, ceil = eave - 0.18;
        // the roof stops at the landing pavilions
        let parts: [number, number][] = [[a, b]];
        for (const c of pl.corners) {
          if (!c.zone) continue;
          const l0 = c.s - LANDING_R + 0.4, l1 = c.s + LANDING_R - 0.4;
          parts = parts.flatMap(([p, q]): [number, number][] => (q <= l0 || p >= l1 ? [[p, q]] : ([[p, Math.min(q, l0)], [Math.max(p, l1), q]] as [number, number][]).filter(([u, v]) => v - u > 1e-3)));
        }
        const ends: number[] = [];
        for (const [pa, pb] of parts) ends.push(pa, pb);
        for (const g of pl.segs) for (const [pa, pb] of parts) {
          const s0 = Math.max(pa, g.s0), s1 = Math.min(pb, g.s0 + g.len);
          if (s1 - s0 < 1e-4) continue;
          const px = g.ax + g.ux * (s0 - g.s0), pz = g.az + g.uz * (s0 - g.s0), qx = g.ax + g.ux * (s1 - g.s0), qz = g.az + g.uz * (s1 - g.s0), nx = -g.uz, nz = g.ux;
          for (const side of [1, -1]) {
            const ep = [px + nx * ov * side, eave, pz + nz * ov * side], eq = [qx + nx * ov * side, eave, qz + nz * ov * side];
            body.quad(ep, eq, [qx, ridge, qz], [px, ridge, pz], C_ROOF, true);
            body.quad([ep[0], ceil, ep[2]], [eq[0], ceil, eq[2]], eq, ep, C_TIMBER); // fascia
          }
          body.quad([px + nx * ov, ceil, pz + nz * ov], [qx + nx * ov, ceil, qz + nz * ov], [qx - nx * ov, ceil, qz - nz * ov], [px - nx * ov, ceil, pz - nz * ov], C_ROOF_UNDER);
        }
        // gables where the roof steps (and at both ends)
        for (const s of ends) {
          const c = pl.at(s), lx = c.x + c.nx * ov, lz = c.z + c.nz * ov, rx = c.x - c.nx * ov, rz = c.z - c.nz * ov;
          body.tri([lx, eave, lz], [rx, eave, rz], [c.x, ridge, c.z], C_TIMBER);
          body.quad([lx, ceil, lz], [rx, ceil, rz], [rx, eave, rz], [lx, eave, lz], C_TIMBER);
        }
      }
    }
    // corner wedges on the outer side: tread fan and the wall around it
    for (const c of pl.corners) {
      if (c.theta < 0.03 || (covered && c.zone)) continue; // (covered: the landing deck)
      const a = pl.segs[c.i - 1], b = pl.segs[c.i], outer = c.cross > 0 ? -1 : 1, y = tread(c.s);
      const a0 = Math.atan2(-a.uz * outer, a.ux * outer), a1 = Math.atan2(-b.uz * outer, b.ux * outer); // outer normals as angles (x = cos, z = sin)
      let da = a1 - a0;
      while (da > Math.PI) da -= 2 * Math.PI;
      while (da < -Math.PI) da += 2 * Math.PI;
      const nSteps = Math.max(1, Math.ceil(Math.abs(da) / 0.3));
      for (let i = 0; i < nSteps; i++) {
        const t0 = a0 + (da * i) / nSteps, t1 = a0 + (da * (i + 1)) / nSteps;
        const p0 = [c.x + Math.cos(t0) * hw, c.z + Math.sin(t0) * hw], p1 = [c.x + Math.cos(t1) * hw, c.z + Math.sin(t1) * hw];
        body.tri([c.x, y, c.z], [p0[0], y, p0[1]], [p1[0], y, p1[1]], cT, true);
        const o0 = [c.x + Math.cos(t0) * (hw + WALL_T), c.z + Math.sin(t0) * (hw + WALL_T)], o1 = [c.x + Math.cos(t1) * (hw + WALL_T), c.z + Math.sin(t1) * (hw + WALL_T)];
        const top = y + wallH;
        body.quad([p0[0], y, p0[1]], [p1[0], y, p1[1]], [p1[0], top, p1[1]], [p0[0], top, p0[1]], cW);
        body.quad([p0[0], top, p0[1]], [p1[0], top, p1[1]], [o1[0], top, o1[1]], [o0[0], top, o0[1]], cW, true);
        body.quad([o0[0], groundUnder(o0[0], o0[1]), o0[1]], [o1[0], groundUnder(o1[0], o1[1]), o1[1]], [o1[0], top, o1[1]], [o0[0], top, o0[1]], cW);
        wallBoxes((p0[0] + o0[0]) / 2, (p0[1] + o0[1]) / 2, (p1[0] + o1[0]) / 2, (p1[1] + o1[1]) / 2, Math.min(y, groundUnder(o0[0], o0[1]), groundUnder(o1[0], o1[1])), top);
      }
    }
    // covered stairs: an octagonal roofed landing deck at each sharp turn (the Elephant Stairs' shelters)
    if (covered)
      for (const c of pl.corners) {
        if (!c.zone) continue;
        const y = tread(c.s), a = pl.segs[c.i - 1], b = pl.segs[c.i];
        const ang = (k: number) => (k / 8) * Math.PI * 2 + Math.PI / 8;
        const P = (k: number, rad: number) => [c.x + Math.cos(ang(k)) * rad, c.z + Math.sin(ang(k)) * rad];
        for (let k = 0; k < 8; k++) {
          const p0 = P(k, LANDING_R), p1 = P(k + 1, LANDING_R);
          body.tri([c.x, y, c.z], [p0[0], y, p0[1]], [p1[0], y, p1[1]], cT, true);
          body.quad([p0[0], Math.min(groundUnder(p0[0], p0[1]), y - 0.3), p0[1]], [p1[0], Math.min(groundUnder(p1[0], p1[1]), y - 0.3), p1[1]], [p1[0], y, p1[1]], [p0[0], y, p0[1]], C_TIMBER);
          // pyramid roof
          const e0 = P(k, LANDING_R + 0.45), e1 = P(k + 1, LANDING_R + 0.45), eave = y + 2.7, apex = eave + 1.5;
          body.tri([e0[0], eave, e0[1]], [e1[0], eave, e1[1]], [c.x, apex, c.z], C_ROOF, true);
          body.quad([e0[0], eave - 0.2, e0[1]], [e1[0], eave - 0.2, e1[1]], [e1[0], eave, e1[1]], [e0[0], eave, e0[1]], C_TIMBER);
          body.tri([e0[0], eave - 0.2, e0[1]], [e1[0], eave - 0.2, e1[1]], [c.x, eave + 0.4, c.z], C_ROOF_UNDER);
          // posts and a low rail, except where the two flights come in
          const mid = ang(k + 0.5), dx = Math.cos(mid), dz = Math.sin(mid);
          const open = (-a.ux * dx - a.uz * dz > 0.8) || (b.ux * dx + b.uz * dz > 0.8);
          const v = P(k, LANDING_R - 0.12);
          body.post(v[0], v[1], y, eave - 0.2, 0.18, C_TIMBER);
          if (!open) {
            const q0 = P(k, LANDING_R - 0.12), q1 = P(k + 1, LANDING_R - 0.12);
            body.beam(q0[0], q0[1], y + 0.95, y + 1.05, q1[0], q1[1], y + 0.95, y + 1.05, 0.1, C_TIMBER);
            body.beam(q0[0], q0[1], y + 0.45, y + 0.52, q1[0], q1[1], y + 0.45, y + 0.52, 0.06, C_TIMBER);
          }
        }
        discs.push({ x: c.x, z: c.z, r: LANDING_R * 0.92, y });
      }
    // handrails: posts on the cheek walls, a rail following the nosing line 0.92 m up
    const nose = (s: number) => {
      const s1 = Math.max(0, sR[1] - 0.3);
      if (s <= s1) return yT(0);
      if (s <= sR[1]) return yT(0) + ((s - s1) / Math.max(1e-3, sR[1] - s1)) * r;
      const k = treadK(s);
      if (k >= N) return yT(N);
      return yT(k) + ((s - sR[k]) / Math.max(1e-3, sR[k + 1] - sR[k])) * r;
    };
    const railFrom = Math.max(0.05, sR[1] - 0.6), railTo = Math.min(pl.L - 0.05, sR[N] + 0.6);
    if (rails && railTo - railFrom > 0.8) {
      for (const side of [1, -1]) {
        if (!(rails & (side === 1 ? 1 : 2))) continue;
        const off = (hw + WALL_T * 0.5) * side;
        const nSeg = Math.max(1, Math.ceil((railTo - railFrom) / 0.8));
        let prev: number[] | null = null;
        for (let i = 0; i <= nSeg; i++) {
          const s = railFrom + ((railTo - railFrom) * i) / nSeg;
          if (innerSkip(s, side, 0.2)) { prev = null; continue; }
          const c = pl.at(s), cur = [c.x + c.nx * off, nose(s) + 0.92, c.z + c.nz * off];
          if (prev) metal.beam(prev[0], prev[2], prev[1] - 0.05, prev[1], cur[0], cur[2], cur[1] - 0.05, cur[1], 0.05, C_RAIL, false);
          prev = cur;
        }
        const nPost = Math.max(2, Math.ceil((railTo - railFrom) / 1.8) + 1);
        for (let i = 0; i < nPost; i++) {
          const s = railFrom + ((railTo - railFrom) * i) / (nPost - 1);
          if (innerSkip(s, side, 0.2)) continue;
          const c = pl.at(s);
          metal.post(c.x + c.nx * off, c.z + c.nz * off, tread(s) + wallH, nose(s) + 0.92, 0.045, C_RAIL);
        }
      }
    }
    // roof posts (timber, both sides) for covered stairs
    if (covered) {
      const nPost = Math.max(2, Math.ceil(pl.L / 2.6) + 1);
      for (let i = 0; i < nPost; i++) {
        const s = Math.min(pl.L - 0.08, Math.max(0.08, (pl.L * i) / (nPost - 1))), c = pl.at(s), y = tread(s);
        for (const side of [1, -1]) {
          if (innerSkip(s, side, 0.2)) continue;
          const off = (hw + WALL_T * 0.5) * side;
          body.post(c.x + c.nx * off, c.z + c.nz * off, y + wallH, y + 2.3, 0.16, C_TIMBER);
        }
      }
    }
    // landing pads: from each end the paving eases from the tread down (or up) to the walk it meets
    for (const top of [false, true]) {
      if (st.flat && !top) continue; // broad steps on a sloping walk: the first riser stands on the paving
      const e = pl.at(top ? pl.L : 0), d = top ? 1 : -1, y = yT(top ? N : 0), ux = e.tx * d, uz = e.tz * d;
      let drop = 0; // a long way down to the walk takes a longer ramp (about 1 in 2)
      for (const b of [-1, 0, 1]) drop = Math.max(drop, y - terrain.at(e.x + ux * PAD_L - uz * hw * b, e.z + uz * PAD_L + ux * hw * b));
      const padL = Math.min(PAD_MAX, Math.max(PAD_L, drop * 3));
      const joined = top && meets.some((m) => m.top && m.path !== st.path && Math.hypot(m.x - e.x, m.z - e.z) < hw + m.hw && Math.abs(m.y - y) < 0.1); // two tops on one landing: it stays level
      const p: Pad = { x: e.x, z: e.z, ux, uz, hw, L: padL, h: [] };
      for (let a = 0; a <= PAD_N; a++) for (let b = -1; b <= 1; b++) {
        const s = (a / PAD_N) * padL, gx = e.x + ux * s - uz * hw * b, gz = e.z + uz * s + ux * hw * b, g = a === PAD_N ? terrain.at(gx, gz) - 0.02 : Math.max(terrain.at(gx, gz) + PAD_LIFT, paving(gx, gz) + 0.03), k = a / PAD_N;
        p.h.push(a === 0 || joined ? Math.max(y, g) : Math.max(g, y + (g - y) * k * k * (3 - 2 * k)));
      }
      // first row: level with the tread unless the ground pokes out of it
      pads.push(p);
      const P = (a: number, b: number) => { const s = (a / PAD_N) * padL; return [e.x + ux * s - uz * hw * b, p.h[a * 3 + b + 1], e.z + uz * s + ux * hw * b]; };
      for (let a = 0; a < PAD_N; a++) {
        for (let b = -1; b < 1; b++) body.quad(P(a, b), P(a + 1, b), P(a + 1, b + 1), P(a, b + 1), cT, true);
        for (const b of [-1, 1]) { const u = P(a, b), v = P(a + 1, b); body.quad([u[0], u[1] - 0.45, u[2]], [v[0], v[1] - 0.45, v[2]], v, u, cR); }
      }
      const u = P(PAD_N, -1), v = P(PAD_N, 1);
      body.quad([u[0], u[1] - 0.4, u[2]], [v[0], v[1] - 0.4, v[2]], v, u, cR);
      const R = hw + padL;
      for (let i = Math.floor((e.x - R) / CELL); i <= Math.floor((e.x + R) / CELL); i++) for (let j = Math.floor((e.z - R) / CELL); j <= Math.floor((e.z + R) / CELL); j++) {
        const kk = key(i, j), l = padGrid.get(kk);
        if (l) l.push(p);
        else padGrid.set(kk, [p]);
      }
    }
    // runtime lookup
    const fi = runtime.length;
    runtime.push({ segs: pl.segs, hw, sR, N, y0, r, fromS: N >= 3 ? sR[1] - 0.4 : Infinity, toS: N >= 3 ? sR[N] + 0.4 : -Infinity, L: pl.L });
    pl.segs.forEach((g, si) => {
      const x0 = Math.min(g.ax, g.bx) - hw, x1 = Math.max(g.ax, g.bx) + hw, z0 = Math.min(g.az, g.bz) - hw, z1 = Math.max(g.az, g.bz) + hw;
      for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++)
        for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) {
          const kk = key(i, j), l = grid.get(kk);
          if (l) l.push(fi * 4096 + si);
          else grid.set(kk, [fi * 4096 + si]);
        }
    });
    flights.push({ path: st.path, name: path.name, n: N, rise: R, pts, y0: yT(0), y1: yT(N) });
    if (path.name) {
      const b0 = pl.at(0), off = hw + WALL_T + 0.9;
      const elephant = /^Elephant/.test(path.name);
      signs.push({ x: b0.x - b0.tx * 0.6 + b0.nx * off, z: b0.z - b0.tz * 0.6 + b0.nz * off, y: terrain.at(b0.x + b0.nx * off, b0.z + b0.nz * off), yaw: Math.atan2(-b0.tx, -b0.tz), text: elephant ? "Elephant Stairs" : path.name, sub: elephant ? "South Residential Village · 1968" : "" });
    }
  }

  const tex = pathTexture();
  let signTex: THREE.Texture | null = null;
  const mats: THREE.Material[] = [];
  const geos: THREE.BufferGeometry[] = [];
  const bodyGeo = body.build();
  if (bodyGeo) {
    const mat = addSnow(new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.88, map: tex, side: THREE.DoubleSide }), 0.6, "stairs");
    const m = new THREE.Mesh(bodyGeo, mat);
    m.castShadow = m.receiveShadow = true;
    m.matrixAutoUpdate = false;
    m.name = "stairs-body";
    group.add(m);
    mats.push(mat);
    geos.push(bodyGeo);
  }
  const railGeo = metal.build();
  if (railGeo) {
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.4, metalness: 0.7 });
    const m = new THREE.Mesh(railGeo, mat);
    m.castShadow = true;
    m.matrixAutoUpdate = false;
    m.name = "stairs-rails";
    group.add(m);
    mats.push(mat);
    geos.push(railGeo);
  }
  // name boards at the foot of named stairs (one canvas atlas, one mesh)
  if (signs.length && typeof document !== "undefined") {
    const cv = document.createElement("canvas");
    cv.width = 512;
    cv.height = 128 * signs.length;
    const g = cv.getContext("2d")!;
    const sg = new Geo();
    const uvs: number[] = [];
    signs.forEach((s, i) => {
      const y0 = i * 128;
      g.fillStyle = "#0a304e"; // CWRU blue
      g.fillRect(0, y0, 512, 128);
      g.strokeStyle = "#e8e2d4";
      g.lineWidth = 6;
      g.strokeRect(8, y0 + 8, 496, 112);
      g.fillStyle = "#ffffff";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.font = `bold 50px ${face("head")}`;
      g.fillText(s.text, 256, y0 + (s.sub ? 52 : 64), 470);
      if (s.sub) {
        g.font = `24px ${face("head")}`;
        g.fillStyle = "#c8d6e2";
        g.fillText(s.sub, 256, y0 + 96, 470);
      }
      g.fillStyle = "#ffffff";
      g.fillRect(0, y0, 4, 4); // plain texel for the posts (vertex colour gives the timber)
      const cx = Math.cos(s.yaw), cz = -Math.sin(s.yaw), W = 1.3, H0 = s.y + 0.9, H1 = s.y + 1.55;
      const v0 = 1 - (y0 + 126) / cv.height, v1 = 1 - (y0 + 2) / cv.height, plain = 1 - (y0 + 2) / cv.height;
      for (const side of [-0.5, 0.5]) {
        const n0 = sg.pos.length / 3;
        sg.post(s.x + cx * W * side, s.z + cz * W * side, s.y - 0.2, H0, 0.08, C_TIMBER);
        for (let k = n0; k < sg.pos.length / 3; k++) uvs.push(0.004, plain);
      }
      // front and back faces of the board (the back mirrored so it reads from behind too)
      for (const [o, us] of [[0, [0, 1, 1, 0, 1, 0]], [0.03, [1, 0, 0, 1, 0, 1]]] as const) {
        const bx = cz * o, bz = -cx * o;
        sg.quad([s.x - cx * W * 0.62 + bx, H0, s.z - cz * W * 0.62 + bz], [s.x + cx * W * 0.62 + bx, H0, s.z + cz * W * 0.62 + bz], [s.x + cx * W * 0.62 + bx, H1, s.z + cz * W * 0.62 + bz], [s.x - cx * W * 0.62 + bx, H1, s.z - cz * W * 0.62 + bz], new THREE.Color(0xffffff));
        const vs = [v0, v0, v1, v0, v1, v1];
        for (let k = 0; k < 6; k++) uvs.push(us[k], vs[k]);
      }
    });
    const geo = sg.build()!;
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    const ct = new THREE.CanvasTexture(cv);
    ct.colorSpace = THREE.SRGBColorSpace;
    ct.anisotropy = 4;
    const mat = new THREE.MeshStandardMaterial({ map: ct, vertexColors: true, roughness: 0.7, side: THREE.DoubleSide });
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true;
    m.matrixAutoUpdate = false;
    m.name = "stairs-signs";
    group.add(m);
    mats.push(mat);
    geos.push(geo);
    signTex = ct;
  }

  // queries: the nearest centre line point of each nearby flight (scratch arrays, no allocation per call)
  const bestD = new Float64Array(runtime.length).fill(Infinity), bestS = new Float64Array(runtime.length), seen = new Uint32Array(runtime.length);
  const touched: number[] = [];
  let stamp = 0;
  const nearest = (x: number, z: number) => {
    touched.length = 0;
    const l = grid.get(key(Math.floor(x / CELL), Math.floor(z / CELL)));
    if (!l) return;
    stamp++;
    for (const v of l) {
      const fi = Math.floor(v / 4096), fl = runtime[fi], g = fl.segs[v % 4096];
      let t = (x - g.ax) * g.ux + (z - g.az) * g.uz;
      const first = g.s0 === 0, last = g.s0 + g.len >= fl.L - 1e-6;
      if ((first && t < -0.02) || (last && t > g.len + 0.02)) continue; // no round caps at the two ends
      t = Math.max(0, Math.min(g.len, t));
      // nor may a piece near an end reach past it, round a bend
      if (!first && g.s0 + t < 2 * fl.hw) { const e = fl.segs[0]; if ((x - e.ax) * e.ux + (z - e.az) * e.uz < -0.02) continue; }
      if (!last && fl.L - g.s0 - t < 2 * fl.hw) { const e = fl.segs[fl.segs.length - 1]; if ((x - e.bx) * e.ux + (z - e.bz) * e.uz > 0.02) continue; }
      const d = Math.hypot(x - g.ax - g.ux * t, z - g.az - g.uz * t);
      if (seen[fi] !== stamp) { seen[fi] = stamp; bestD[fi] = Infinity; touched.push(fi); }
      if (d < bestD[fi]) { bestD[fi] = d; bestS[fi] = g.s0 + t; }
    }
  };
  const treadY = (fl: Flight, s: number) => {
    let lo = 0, hi = fl.N;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (fl.sR[m] <= s) lo = m; else hi = m - 1; }
    return fl.y0 + lo * fl.r + 0.03;
  };

  const api: Stairs = {
    group,
    flights,
    colliders: [],
    at(x, z) {
      nearest(x, z);
      let y = NaN;
      for (const fi of touched) {
        const fl = runtime[fi];
        if (bestD[fi] > fl.hw) continue;
        const h = treadY(fl, bestS[fi]);
        if (!(h <= y)) y = h;
      }
      // landing decks (only off the flights' own strips)
      if (Number.isNaN(y)) for (const d of discs) if (Math.abs(x - d.x) < d.r && Math.abs(z - d.z) < d.r && Math.hypot(x - d.x, z - d.z) < d.r) return d.y;
      return y;
    },
    pad(x, z) {
      let y = NaN;
      const l = padGrid.get(key(Math.floor(x / CELL), Math.floor(z / CELL)));
      if (l) for (const p of l) {
        const dx = x - p.x, dz = z - p.z, s = dx * p.ux + dz * p.uz, o = (-dx * p.uz + dz * p.ux) / p.hw;
        if (s < -0.03 || s > p.L || o < -1 || o > 1) continue;
        const u = Math.max(0, (s / p.L) * PAD_N), a = Math.min(PAD_N - 1, Math.floor(u)), fa = u - a, b = o < 0 ? 0 : 1, fb = o + 1 - b, i = a * 3 + b;
        const h = (p.h[i] * (1 - fb) + p.h[i + 1] * fb) * (1 - fa) + (p.h[i + 3] * (1 - fb) + p.h[i + 4] * fb) * fa;
        if (!(h <= y)) y = h;
      }
      return y;
    },
    on(x, z) {
      nearest(x, z);
      for (const fi of touched) {
        const fl = runtime[fi];
        if (bestD[fi] <= fl.hw + 0.1 && bestS[fi] >= fl.fromS && bestS[fi] <= fl.toS) return true;
      }
      return false;
    },
    dispose() {
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
      tex.dispose();
      signTex?.dispose();
    },
  };
  // no wall box on a tread or pad: where flights meet or a switchback folds, a wall of one stands on the other's walk
  api.colliders = colliders.filter((c) => {
    const x = (c.minX + c.maxX) / 2, z = (c.minZ + c.maxZ) / 2;
    return Number.isNaN(api.at(x, z)) && Number.isNaN(api.pad(x, z));
  });
  return api;
}
