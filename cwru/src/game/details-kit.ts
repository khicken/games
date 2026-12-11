// Building blocks for the small outdoor details (details*.ts): stamping prototypes into one merged mesh, a sign atlas
// with two-sided boards, ground decals from one alpha atlas, and a raster map of what stands where, so thousands of
// small things can be placed beside paths and kerbs without landing in a wall, a road or a doorway.

import * as THREE from "three";
import type { Building, CampusData, Collider, XZ } from "./contracts";
import { DOOR_KINDS, DOORS } from "./data/doors";
import { pavementOf, standing, type Pavement } from "./pavement";
import { ATLAS_W, freeCanvas, packSigns } from "./sign-pack";
import { pointInPoly, ringBox, type Terrain } from "./world-geom";
import { rot, rotBoxes } from "./world-art";

/** Merged vertex-coloured mesh, filled by stamping prototypes (Kit geometry: non-indexed, colour per vertex). */
export class Stamps {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  /** Every put(): first float in pos, and its anchor (x, y, z). */
  private starts: number[] = [];
  get tris() {
    return this.pos.length / 9;
  }
  get pieces(): { x: number; y: number; z: number; from: number; to: number }[] {
    const s = this.starts, out = [];
    for (let i = 0; i < s.length; i += 5) out.push({ x: s[i + 2], y: s[i + 3], z: s[i + 4], from: s[i], to: s[i + 1] });
    return out;
  }
  standing = (q: { from: number; to: number }, y: number) => standing(this.pos, q.from, q.to, y);
  /** Moves a run of vertices; a null move takes them out. */
  move(q: { from: number; to: number }, d: [number, number, number] | null) {
    for (let i = q.from; i < q.to; i++) this.pos[i] = d ? this.pos[i] + d[(i - q.from) % 3] : 0;
  }
  put(g: THREE.BufferGeometry, x: number, y: number, z: number, yaw: number, sx = 1, sy = 1, sz = 1, tint?: THREE.Color) {
    this.starts.push(this.pos.length, this.pos.length + g.attributes.position.array.length, x, y, z);
    const P = g.attributes.position.array, N = g.attributes.normal.array, C = g.attributes.color.array;
    const c = Math.cos(yaw), s = Math.sin(yaw), tr = tint ? tint.r : 1, tg = tint ? tint.g : 1, tb = tint ? tint.b : 1;
    for (let i = 0; i < P.length; i += 3) {
      const px = P[i] * sx, pz = P[i + 2] * sz;
      this.pos.push(x + px * c + pz * s, y + P[i + 1] * sy, z - px * s + pz * c);
      this.nor.push(N[i] * c + N[i + 2] * s, N[i + 1], -N[i] * s + N[i + 2] * c);
      this.col.push(C[i] * tr, C[i + 1] * tg, C[i + 2] * tb);
    }
  }
  /** A thin round-ish wire from a to b (three sides), for cables and chains. */
  wire(a: number[], b: number[], r: number, color: number) {
    const A = new THREE.Vector3(...(a as [number, number, number])), B = new THREE.Vector3(...(b as [number, number, number]));
    const d = B.clone().sub(A).normalize(), u = new THREE.Vector3(0, 1, 0).cross(d);
    if (u.lengthSq() < 1e-6) u.set(1, 0, 0);
    u.normalize();
    const v = d.clone().cross(u), k = new THREE.Color(color), ring: THREE.Vector3[] = [0, 1, 2].map((i) => u.clone().multiplyScalar(Math.cos((i / 3) * 6.283)).addScaledVector(v, Math.sin((i / 3) * 6.283)));
    for (let i = 0; i < 3; i++) {
      const n0 = ring[i], n1 = ring[(i + 1) % 3];
      const tri = [[A, n0], [B, n0], [B, n1], [A, n0], [B, n1], [A, n1]] as const;
      for (const [q, n] of tri) {
        this.pos.push(q.x + n.x * r, q.y + n.y * r, q.z + n.z * r);
        this.nor.push(n.x, n.y, n.z);
        this.col.push(k.r, k.g, k.b);
      }
    }
  }
  build(): THREE.BufferGeometry | null {
    if (!this.pos.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.computeBoundingSphere();
    this.pos = this.nor = this.col = [];
    this.starts = [];
    return g;
  }
}

type Draw = (g: CanvasRenderingContext2D, w: number, h: number) => void;
export interface Board {
  w: number;
  h: number;
  px: number;
  draw: Draw;
  uv?: [number, number, number, number];
}

/** Sign faces on one canvas: each board is drawn once, at `res` pixels a metre, and can be shown many times. */
export class Boards {
  private list: Board[] = [];
  private pos: number[] = [];
  private nor: number[] = [];
  private quads: Board[] = [];
  private byKey = new Map<string, Board>();
  private at: number[] = []; // anchor x, z of each face
  /** Moves every face that belongs to the thing standing at (x, z); a null move takes them out. */
  move(x: number, z: number, d: [number, number, number] | null) {
    this.quads.forEach((_, i) => {
      if (Math.hypot(this.at[i * 2] - x, this.at[i * 2 + 1] - z) > 0.3) return;
      for (let k = 0; k < 18; k++) this.pos[i * 18 + k] = d ? this.pos[i * 18 + k] + d[k % 3] : 0;
    });
  }
  /** A board w x h metres; same key = same board. */
  board(key: string, w: number, h: number, draw: Draw, res = 140): Board {
    let b = this.byKey.get(key);
    if (!b) this.byKey.set(key, (b = { w, h, px: res, draw })), this.list.push(b);
    return b;
  }
  /** One face centred at local (lx, ly, lz) of a thing at (x, y, z) turned by yaw. side -1 faces local -z, 1 faces +z, 2 = -x, 3 = +x. */
  face(b: Board, x: number, y: number, z: number, yaw: number, lx: number, ly: number, lz: number, side: -1 | 1 | 2 | 3 = -1) {
    const [ox, oz] = rot(lx, lz, yaw);
    const ny = yaw + (side === 1 ? Math.PI : side === 2 ? Math.PI / 2 : side === 3 ? -Math.PI / 2 : 0);
    const rx = -Math.cos(ny), rz = Math.sin(ny), nx = -Math.sin(ny), nz = -Math.cos(ny);
    const cx = x + ox, cy = y + ly, cz = z + oz, hx = (rx * b.w) / 2, hz = (rz * b.w) / 2, hh = b.h / 2;
    this.pos.push(cx - hx, cy - hh, cz - hz, cx + hx, cy - hh, cz + hz, cx + hx, cy + hh, cz + hz, cx - hx, cy - hh, cz - hz, cx + hx, cy + hh, cz + hz, cx - hx, cy + hh, cz - hz);
    for (let i = 0; i < 6; i++) this.nor.push(nx, 0, nz);
    this.quads.push(b);
    this.at.push(x, z);
  }
  build(): { geo: THREE.BufferGeometry; tex: THREE.CanvasTexture } | null {
    if (!this.quads.length) return null;
    const size = this.list.map((b) => ({ w: Math.max(8, Math.round(b.w * b.px)), h: Math.max(8, Math.round((b.h * b.px) / 8) * 8) }));
    const { at, height } = packSigns(size);
    const c = document.createElement("canvas");
    c.width = ATLAS_W;
    c.height = height;
    const g = c.getContext("2d")!;
    this.list.forEach((b, i) => {
      const [x, y] = at[i], { w, h } = size[i];
      g.save();
      g.beginPath();
      g.rect(x, y, w, h);
      g.clip();
      g.translate(x, y);
      g.scale(w / (b.w * 100), h / (b.h * 100)); // drawn in centimetres
      g.textBaseline = "alphabetic";
      b.draw(g, b.w * 100, b.h * 100);
      g.restore();
      b.uv = [(x + 0.5) / ATLAS_W, 1 - (y + h - 0.5) / height, (x + w - 0.5) / ATLAS_W, 1 - (y + 0.5) / height];
    });
    const uv: number[] = [];
    for (const b of this.quads) {
      const [a, e, f, d] = b.uv!;
      uv.push(a, e, f, e, f, d, a, e, f, d, a, d);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geo.computeBoundingSphere();
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    freeCanvas(tex);
    this.pos = this.nor = this.at = [];
    return { geo, tex };
  }
}

/** Flat decals draped on the ground: cells of an 8 x 8 alpha atlas (`draw` paints each 128 px cell). */
export class Decals {
  private pos: number[] = [];
  private uv: number[] = [];
  private col: number[] = [];
  constructor(private terrain: Terrain) {}
  get tris() {
    return this.pos.length / 9;
  }
  /** Cell i, centred at (x, z), w along local x and l along local z, turned by yaw. */
  put(i: number, x: number, z: number, yaw: number, w: number, l = w, lift = 0.05, shade = 1) {
    const n = Math.max(1, Math.min(4, Math.ceil(Math.max(w, l) / 1.6))), c = Math.cos(yaw), s = Math.sin(yaw);
    const cu = (i % 8) / 8, cv = Math.floor(i / 8) / 8, e = 1.5 / 1024, sp = 0.125 - 2 * e;
    const P: number[][] = [];
    for (let b = 0; b <= n; b++)
      for (let a = 0; a <= n; a++) {
        const px = (a / n - 0.5) * w, pz = (b / n - 0.5) * l, wx = x + px * c + pz * s, wz = z - px * s + pz * c;
        P.push([wx, this.terrain.at(wx, wz) + lift, wz, cu + e + (a / n) * sp, 1 - (cv + e + (b / n) * sp)]);
      }
    for (let b = 0; b < n; b++)
      for (let a = 0; a < n; a++) {
        const q = b * (n + 1) + a;
        for (const k of [q, q + n + 1, q + n + 2, q, q + n + 2, q + 1]) {
          const v = P[k];
          this.pos.push(v[0], v[1], v[2]);
          this.uv.push(v[3], v[4]);
          this.col.push(shade, shade, shade);
        }
      }
  }
  /**
   * Flat paint inside an outline, cut along the terrain's own triangles so it lies exactly on the ground. (u, v) is
   * one spot of the atlas: white of some opacity. `convex` skips the general triangulation.
   */
  paint(poly: XZ[], col: THREE.Color, u: number, v: number, convex: boolean, lift = 0.045) {
    const t = this.terrain, S = t.step, [a, b, c, d] = ringBox(poly);
    const clip = (p: XZ[], f: (q: XZ) => number): XZ[] => {
      const out: XZ[] = [];
      for (let i = 0; i < p.length; i++) {
        const q = p[i], r = p[(i + 1) % p.length], fq = f(q), fr = f(r);
        if (fq >= 0) out.push(q);
        if (fq * fr < 0) out.push([q[0] + ((r[0] - q[0]) * fq) / (fq - fr), q[1] + ((r[1] - q[1]) * fq) / (fq - fr)]);
      }
      return out;
    };
    for (let i = Math.floor((a - t.minX) / S); i <= Math.floor((c - t.minX) / S); i++) {
      const x0 = t.minX + i * S, col0 = clip(clip(poly, (q) => q[0] - x0), (q) => x0 + S - q[0]);
      if (col0.length < 3) continue;
      for (let j = Math.floor((b - t.minZ) / S); j <= Math.floor((d - t.minZ) / S); j++) {
        const z0 = t.minZ + j * S, cell = clip(clip(col0, (q) => q[1] - z0), (q) => z0 + S - q[1]);
        if (cell.length < 3) continue;
        for (const side of [1, -1]) {
          const p = clip(cell, (q) => side * (q[0] - x0 - (q[1] - z0)));
          if (p.length < 3) continue;
          const tri = convex ? p.slice(2).map((_, k) => [0, k + 1, k + 2]) : THREE.ShapeUtils.triangulateShape(p.map((q) => new THREE.Vector2(q[0], q[1])), []);
          for (const [e, f, g] of tri) {
            const A = p[e], B = p[f], C = p[g], cr = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]);
            if (Math.abs(cr) < 1e-5) continue;
            for (const q of cr > 0 ? [A, C, B] : [A, B, C]) {
              this.pos.push(q[0], t.at(q[0], q[1]) + lift, q[1]);
              this.uv.push(u, v);
              this.col.push(col.r, col.g, col.b);
            }
          }
        }
      }
    }
  }
  /** A picture from a block of cells (cw x ch cells from column cu, row cv), w x l metres. */
  picture(cu: number, cv: number, cw: number, ch: number, x: number, z: number, yaw: number, w: number, l: number, col: THREE.Color, lift = 0.06) {
    const nx = Math.max(1, Math.ceil(w / 2.5)), nz = Math.max(1, Math.ceil(l / 2.5)), c = Math.cos(yaw), s = Math.sin(yaw), e = 1.5 / 1024;
    const at = (a: number, b: number) => {
      const px = (a / nx - 0.5) * w, pz = (b / nz - 0.5) * l, wx = x + px * c + pz * s, wz = z - px * s + pz * c;
      this.pos.push(wx, this.terrain.at(wx, wz) + lift, wz);
      this.uv.push(cu / 8 + e + (a / nx) * (cw / 8 - 2 * e), 1 - (cv / 8 + e + (b / nz) * (ch / 8 - 2 * e)));
      this.col.push(col.r, col.g, col.b);
    };
    for (let b = 0; b < nz; b++)
      for (let a = 0; a < nx; a++) for (const [i, j] of [[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]]) at(a + i, b + j);
  }
  build(): THREE.BufferGeometry | null {
    if (!this.pos.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    const nor = new Float32Array(this.pos.length);
    for (let i = 1; i < nor.length; i += 3) nor[i] = 1;
    g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.computeBoundingSphere();
    this.pos = this.uv = this.col = [];
    return g;
  }
}

// ---------------------------------------------------------------------------------------------
// What stands where, on a 0.75 m raster of the whole map
export const B_BUILD = 1, B_ROAD = 2, B_PATH = 4, B_WATER = 8, B_THING = 16, B_PARK = 32, B_WOOD = 64, B_SPORT = 128;
/** Nothing solid, no pavement: lawn or planting bed. */
export const M_LAWN = B_BUILD | B_ROAD | B_PATH | B_WATER | B_THING | B_PARK | B_SPORT;

export class SiteMap {
  readonly paving: Pavement;
  private bits: Uint8Array;
  private w: number;
  private h: number;
  private x0: number;
  private z0: number;
  static readonly S = 0.75;
  constructor(public data: CampusData) {
    const S = SiteMap.S, b = data.bounds;
    this.paving = pavementOf(data);
    this.x0 = b.minX;
    this.z0 = b.minZ;
    this.w = Math.ceil((b.maxX - b.minX) / S);
    this.h = Math.ceil((b.maxZ - b.minZ) / S);
    this.bits = new Uint8Array(this.w * this.h);
    for (const q of data.buildings) this.poly(q.poly, q.holes, B_BUILD);
    for (const a of data.areas) {
      const bit = a.kind === "water" ? B_WATER : a.kind === "parking" ? B_PARK : a.kind === "wood" ? B_WOOD : a.kind === "sports" ? B_SPORT : a.kind === "plaza" ? B_PATH : 0;
      if (bit) this.poly(a.poly, a.holes, bit);
    }
    for (const p of data.paths) this.line(p.pts, p.sides ? Math.max(...p.sides) : p.width / 2, p.kind === "road" || p.kind === "major" || p.kind === "service" || p.kind === "rail" ? B_ROAD : B_PATH);
    for (const t of data.trees) this.disc(t.x, t.z, 0.6, B_THING);
    for (const p of data.props) this.disc(p.x, p.z, p.kind === "lamp" || p.kind === "bin" ? 0.4 : p.kind === "busstop" ? 4 : 1.2, B_THING);
  }
  private poly(ring: XZ[], holes: XZ[][] | undefined, bit: number) {
    const S = SiteMap.S, [a, b, c, d] = ringBox(ring);
    for (let j = Math.max(0, Math.floor((b - this.z0) / S)); j <= Math.min(this.h - 1, Math.ceil((d - this.z0) / S)); j++)
      for (let i = Math.max(0, Math.floor((a - this.x0) / S)); i <= Math.min(this.w - 1, Math.ceil((c - this.x0) / S)); i++)
        if (pointInPoly(this.x0 + (i + 0.5) * S, this.z0 + (j + 0.5) * S, ring, holes)) this.bits[j * this.w + i] |= bit;
  }
  line(pts: XZ[], half: number, bit: number) {
    for (let k = 0; k + 1 < pts.length; k++) {
      const [ax, az] = pts[k], [bx, bz] = pts[k + 1], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / Math.max(0.75, half * 0.6)));
      for (let i = 0; i <= n; i++) this.disc(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n, half, bit);
    }
  }
  disc(x: number, z: number, r: number, bit: number) {
    const S = SiteMap.S, i0 = Math.max(0, Math.floor((x - r - this.x0) / S)), i1 = Math.min(this.w - 1, Math.floor((x + r - this.x0) / S)), j0 = Math.max(0, Math.floor((z - r - this.z0) / S)), j1 = Math.min(this.h - 1, Math.floor((z + r - this.z0) / S));
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const dx = this.x0 + (i + 0.5) * S - x, dz = this.z0 + (j + 0.5) * S - z;
        if (dx * dx + dz * dz <= (r + 0.3) * (r + 0.3)) this.bits[j * this.w + i] |= bit;
      }
  }
  at(x: number, z: number): number {
    const i = Math.floor((x - this.x0) / SiteMap.S), j = Math.floor((z - this.z0) / SiteMap.S);
    return i < 0 || j < 0 || i >= this.w || j >= this.h ? 255 : this.bits[j * this.w + i];
  }
  /** Is a disc of radius r free of every kind in mask? */
  free(x: number, z: number, r: number, mask: number): boolean {
    if (mask & B_ROAD && mask & B_PATH && !this.paving.clear(x, z, Math.min(3, r + 0.05))) return false; // the raster is too coarse for kerbs
    const S = SiteMap.S, n = Math.ceil(r / S);
    for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) if ((i * i + j * j) * S * S <= r * r + 0.1 && this.at(x + i * S, z + j * S) & mask) return false;
    return true;
  }
  /** Distance to the first cell with a bit of mask, looking out to max (Infinity when none). */
  near(x: number, z: number, max: number, mask: number): number {
    for (let r = 0; r <= max; r += 0.75) {
      const n = Math.max(1, Math.ceil(r * 5));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.283;
        if (this.at(x + Math.cos(a) * r, z + Math.sin(a) * r) & mask) return r;
      }
    }
    return Infinity;
  }
  /** Nearest free spot to (x, z) within max metres. */
  spot(x: number, z: number, r: number, mask: number, max: number): XZ | null {
    for (let d = 0; d <= max; d += 0.75) {
      const n = d === 0 ? 1 : Math.ceil(d * 8);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.283, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
        if (this.free(px, pz, r, mask)) return [px, pz];
      }
    }
    return null;
  }
}

/** Nearest point on any path that passes `want`, with the path's direction there. */
export function nearPath(data: CampusData, x: number, z: number, want: (p: CampusData["paths"][number]) => boolean): { d: number; x: number; z: number; tx: number; tz: number; w: number; name?: string } | null {
  let best: ReturnType<typeof nearPath> = null, bd = Infinity;
  for (const p of data.paths) {
    if (!want(p)) continue;
    for (let i = 0; i + 1 < p.pts.length; i++) {
      const [ax, az] = p.pts[i], [bx, bz] = p.pts[i + 1], ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez || 1e-6;
      const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / l2)), px = ax + ex * t, pz = az + ez * t, d = Math.hypot(px - x, pz - z);
      if (d < bd) {
        const l = Math.sqrt(l2);
        bd = d;
        best = { d, x: px, z: pz, tx: ex / l, tz: ez / l, w: p.width, name: p.name };
      }
    }
  }
  return best;
}

/** Everything the detail builders share. */
export interface Site {
  data: CampusData;
  terrain: Terrain;
  map: SiteMap;
  /** solid things seen from afar, with shadows */
  solid: Stamps;
  /** small things, drawn close up only, no shadow */
  near: Stamps;
  boards: Boards;
  decals: Decals;
  colliders: Collider[];
  doors: DoorAt[];
  /** things that really stand in the way: gate arms over a lane */
  keep: XZ[];
  counts: Record<string, number>;
}

/** The map's real entrances (data/doors.ts), snapped to the wall: outward normal (nx, nz), main door first. */
export interface DoorAt {
  b: Building;
  x: number;
  z: number;
  nx: number;
  nz: number;
  w: number;
  kind: string;
  main: boolean;
  accessible: boolean;
  exitOnly: boolean;
  rise: number;
}
export function doorsAt(data: CampusData): DoorAt[] {
  const out: DoorAt[] = [];
  for (const b of data.buildings)
    (DOORS[b.id] ?? []).forEach((r, i) => {
      if (r[5] & 4) return; // not on the wall: the model draws it
      const a = (r[2] * Math.PI) / 180, fx = Math.sin(a), fz = -Math.cos(a);
      let best: DoorAt | null = null, bd = 4;
      for (let j = 0; j < b.poly.length; j++) {
        const [ax, az] = b.poly[j], [bx, bz] = b.poly[(j + 1) % b.poly.length], ex = bx - ax, ez = bz - az, L = Math.hypot(ex, ez);
        if (L < 0.5) continue;
        const t = Math.max(0, Math.min(1, ((r[0] - ax) * ex + (r[1] - az) * ez) / (L * L))), x = ax + ex * t, z = az + ez * t, d = Math.hypot(x - r[0], z - r[1]);
        let nx = ez / L, nz = -ex / L;
        if (nx * fx + nz * fz < 0) (nx = -nx), (nz = -nz);
        if (nx * fx + nz * fz < 0.7 || d >= bd) continue;
        bd = d;
        best = { b, x, z, nx, nz, w: r[3], kind: DOOR_KINDS[r[4]], main: i === 0, accessible: !!(r[5] & 1), exitOnly: !!(r[5] & 2), rise: r[6] ?? 0 };
      }
      if (best) out.push(best);
    });
  return out;
}

/** Register a solid footprint (half sizes hx, hz; height h) and mark the ground as taken. */
export function block(s: Site, x: number, z: number, yaw: number, hx: number, hz: number, h: number, collide = true) {
  if (collide) s.colliders.push(...rotBoxes(x, z, yaw, hx, hz, s.terrain.at(x, z), h));
  s.map.disc(x, z, Math.max(hx, hz), B_THING);
}
/**
 * The last word on placement: whatever a person would walk into on a street, drive or walk is moved to the nearest
 * clear spot within 3 m, with its signs and collider, or left out. `s.keep` = things that belong there.
 */
export function clearPavement(s: Site) {
  const pave = s.map.paving;
  let moved = 0, gone = 0;
  const all = [s.solid, s.near].flatMap((st) => st.pieces.map((q) => ({ st, q, done: false })));
  const byAnchor = new Map<string, typeof all>();
  const key = (x: number, z: number) => x.toFixed(1) + "," + z.toFixed(1);
  for (const a of all) (byAnchor.get(key(a.q.x, a.q.z)) ?? byAnchor.set(key(a.q.x, a.q.z), []).get(key(a.q.x, a.q.z))!).push(a);
  for (const a of all) {
    if (a.done || s.keep.some((k) => Math.hypot(k[0] - a.q.x, k[1] - a.q.z) < 0.3)) continue;
    const mates = byAnchor.get(key(a.q.x, a.q.z))!, g = s.terrain.at(a.q.x, a.q.z);
    for (const m of mates) m.done = true;
    const pts = mates.flatMap((m) => m.st.standing(m.q, g));
    let deep = 0;
    for (let k = 0; k < pts.length; k += 2) deep = Math.max(deep, pave.depth(pts[k], pts[k + 1]));
    if (deep < 0.1) continue;
    const to = pave.shift(pts, 3, (dx, dz) => !(s.map.at(a.q.x + dx, a.q.z + dz) & (B_BUILD | B_WATER)));
    const d: [number, number, number] | null = to && [to[0], s.terrain.at(a.q.x + to[0], a.q.z + to[1]) - g, to[1]];
    d ? moved++ : gone++;
    for (const m of mates) m.st.move(m.q, d);
    s.boards.move(a.q.x, a.q.z, d);
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let k = 0; k < pts.length; k += 2) (x0 = Math.min(x0, pts[k])), (x1 = Math.max(x1, pts[k])), (z0 = Math.min(z0, pts[k + 1])), (z1 = Math.max(z1, pts[k + 1]));
    for (let k = s.colliders.length - 1; k >= 0; k--) {
      const c = s.colliders[k];
      if (c.minX < x0 - 0.35 || c.maxX > x1 + 0.35 || c.minZ < z0 - 0.35 || c.maxZ > z1 + 0.35) continue;
      if (!d) s.colliders.splice(k, 1);
      else (c.minX += d[0]), (c.maxX += d[0]), (c.minZ += d[2]), (c.maxZ += d[2]), (c.minY += d[1]), (c.maxY += d[1]);
    }
  }
  s.counts.offPavement = moved;
  s.counts.droppedOnPavement = gone;
}

/** Yaw that turns local -z towards direction (dx, dz). */
export const yawTo = (dx: number, dz: number) => Math.atan2(-dx, -dz);
