// Shared kit for building interiors: types, the Builder that merges geometry per material and bakes its light, and
// the parts bespoke rooms are made of. See interiors-build.ts for how a room is placed and which way it faces.
// HANDEDNESS: you come in at (0, 0) looking toward +z, so your RIGHT is -x and your LEFT is +x.
import * as THREE from "three";
import { Geo, type V3 } from "../buildings-geo";
import { artUV, interiorMat, panelUV, signAtlas, type IMat, IMATS, type SignSpec } from "../interiors-tex";
import type { Glaze } from "../glass-openings";
import type { GlassSpec } from "../glass-spec";
import * as P from "./props";

export type Theme = "library" | "student" | "concert" | "gallery" | "lecture" | "chapel" | "dining" | "maker" | "gym" | "dorm" | "academic" | "office" | "clinic" | "music" | "shop" | "home" | "garage";

/** Local axis-aligned box (y relative to the floor). A ramp's top runs from a (low x/z edge) to b (high edge). */
export interface LBox { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number; ramp?: { axis: "x" | "z"; a: number; b: number } }
export function boxTop(c: LBox, x: number, z: number) {
  const r = c.ramp;
  if (!r) return c.y1;
  const t = r.axis === "x" ? (x - c.x0) / (c.x1 - c.x0) : (z - c.z0) / (c.z1 - c.z0);
  return r.a + (r.b - r.a) * Math.max(0, Math.min(1, t));
}

/** A real outside door in the room's local frame (index 0 = the main door, at the origin). n points outward. */
export interface OutDoor { x: number; z: number; nx: number; nz: number; kind?: string }
/** Where a room lets you out: `door` indexes the OutDoor list, n points into the room. exits[0] is the main one. */
export interface RoomExit { door: number; x: number; z: number; nx: number; nz: number; y: number; w: number }

export type StationKind = "coffee" | "use" | "sit" | "toast" | "say";
export interface Station {
  kind: StationKind;
  x: number; // local point the player must be near
  z: number;
  y: number; // floor height at that point
  r: number;
  label: string;
  place?: string; // life quest place for "use"
  text?: string; // toast
  icon?: string;
  yaw?: number; // sit: local facing yaw
  npc?: number; // say: index into npcs
  lines?: string[];
  door?: boolean; // it is a locked door's note
}

export interface NpcSpec { x: number; z: number; y: number; yaw: number; sit: boolean; seed: number; name: string }

/** What was drawn where, for scripts/interior-audit.mjs: doors and lifts, doorways, and things worth walking to. */
export interface Mark { k: "door" | "lift" | "glass" | "gap" | "see" | "off"; x: number; z: number; y: number; w: number; dir: Dir }

export interface Interior {
  marks: Mark[];
  own: boolean; // has a plan of its own
  group: THREE.Group; // local geometry (interiors.ts positions and rotates it)
  boxes: LBox[];
  /** Pools you can swim in (Builder.water). */
  water: { x0: number; x1: number; z0: number; z1: number; y: number; bed: number }[];
  stations: Station[];
  npcs: NpcSpec[];
  exits: RoomExit[];
  x0: number;
  x1: number;
  d: number;
  H: number;
  /** Depth of a level below the entrance floor (ISEB's MLK café), so the pocket does not send you back out. */
  below?: number;
  theme: Theme;
  title: string;
  sub: string;
  /** For scripts/window-audit.mjs: the building's windows on each outer wall, which walls they rule, and every
   *  picture, board and pane hung on a wall. */
  glass?: Builder["glass"];
  /** The building's glass as the room's windows show it (data/glass-specs.ts): interiors-view.ts sets it on entering. */
  glassSpec?: GlassSpec;
  /** Every glass wall drawn: its frame colour, mullion width and grid (window-audit compares them with the outside). */
  glassLog?: Builder["glassLog"];
  rule?: Builder["rule"];
  bits?: Builder["bits"];
  dispose(): void;
}

// ------------------------------------------------------------------------------------------------
// Builder

export type Dir = 0 | 1 | 2 | 3; // a vertical panel faces +z, -z, +x, -x
export const FACE_YAW: Record<Dir, number> = { 0: Math.PI, 1: 0, 2: -Math.PI / 2, 3: Math.PI / 2 }; // sitter facing that way
interface Light { x: number; z: number; y: number; r: number; k: number; t?: Tint; sky?: boolean }
type Tint = [number, number, number];
/** Fixture colour by building: warm 2700 K lamps in homes and halls, cool 4000 K tubes in labs and offices. */
export const TONES: Record<"warm" | "neutral" | "cool", Tint> = { warm: [1.1, 0.97, 0.8], neutral: [1.03, 1, 0.95], cool: [0.95, 1, 1.06] };
const SKY: Tint = [0.84, 0.96, 1.16];
const RAW = new Set<IMat>(["light", "window", "view", "glass", "decal"]);

// mean colour (linear) of the tinted textures
const TEX_MEAN: Partial<Record<IMat, [number, number, number]>> = {
  wood: [0.5, 0.29, 0.14], fabric: [0.55, 0.55, 0.55], carpet: [0.5, 0.5, 0.5], furn: [0.68, 0.63, 0.55], concrete: [0.6, 0.59, 0.56], slat: [0.6, 0.6, 0.6], brick: [0.55, 0.55, 0.55], terrazzo: [0.75, 0.73, 0.7],
};

/** Arch profile, 0 at both ends and 1 at the crown. */
function arcY(t: number, pointed: boolean) {
  const u = Math.abs(t * 2 - 1);
  return pointed ? Math.sqrt(Math.max(0, 1 - ((u + 0.35) / 1.35) ** 2)) / Math.sqrt(1 - (0.35 / 1.35) ** 2) : Math.sqrt(Math.max(0, 1 - u * u));
}

export function rnd(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hashStr(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Boxes above your head need their undersides: door headers, beams, shelves. */
class RoomGeo extends Geo {
  box(x: number, y: number, z: number, w: number, h: number, d: number, yaw = 0, bottom = y > 1.3) {
    super.box(x, y, z, w, h, d, yaw, bottom);
  }
}

export class Builder {
  g = {} as Record<IMat, Geo>;
  sg = new Geo();
  boxes: LBox[] = [];
  stations: Station[] = [];
  npcs: NpcSpec[] = [];
  marks: Mark[] = [];
  mark(k: Mark["k"], a: number, c: number, dir: Dir, w: number, y = 0) {
    this.marks.push(dir < 2 ? { k, x: a, z: c, y, w, dir } : { k, x: c, z: a, y, w, dir });
  }
  /** A place people look at and never go, for the audit (r metres round it). */
  offLimits(x: number, z: number, y: number, r: number) {
    this.marks.push({ k: "off", x, z, y, w: r, dir: 0 });
  }
  exits: RoomExit[] = [{ door: 0, x: 0, z: 0, nx: 0, nz: 1, y: 0, w: 2.6 }];
  signs: SignSpec[] = [];
  signQ: { i: number; cx: number; y: number; cz: number; w: number; dir: Dir }[] = [];
  lights: Light[] = [];
  /** Swimming pools (interiors/pool.ts): the water surface y and the bottom under it, local rects. */
  water: { x0: number; x1: number; z0: number; z1: number; y: number; bed: number }[] = [];
  /** Optional two-tone wall: a darker band from the floor up to `h`, topped by a chair rail. */
  base = 0.5; // ambient light
  /** Colour of the fixtures (TONES); lights without their own tint take it. */
  tone: Tint = TONES.neutral;
  /** What partitions are made of unless a plan says: plaster (drywall), or painted concrete block. */
  wallK: IMat = "plaster";
  /** A level below the entrance floor goes this far down (0: none). */
  below = 0;
  /** Holes in the entrance floor (a pit down to the level below): no side door is put where you would step into one. */
  holes: { x0: number; x1: number; z0: number; z1: number }[] = [];
  wain: { k: IMat; col: string; h: number } | null = null;
  r: () => number;
  constructor(public x0: number, public x1: number, public d: number, public H: number, seed: number) {
    for (const k of IMATS) this.g[k] = new RoomGeo();
    this.r = rnd(seed);
    this.rc = rnd(seed ^ 0x5bd1e995);
  }
  /** A second random stream for clutter and wall dressing, so dressing a room never moves its furniture. */
  rc: () => number;
  /** Ceiling faces drawn so far, and ceiling decals waiting for one (placed in finish, so none float under a high atrium). */
  private ceils: [number, number, number, number, number][] = [];
  private pend: [number, number, number, number, number, number, number][] = [];
  /** Floor faces drawn so far, and floor decals (wear) waiting for one, so none hang over a stair well or a drop. */
  private floors: [number, number, number, number, number][] = [];
  private pendF: [number, number, number, number, number, number][] = [];
  get W() {
    return this.x1 - this.x0;
  }
  get cx() {
    return (this.x0 + this.x1) / 2;
  }
  /** Bespoke rooms give the colour they want to see; this takes the texture's own colour back out. */
  trueColor = false;
  m(k: IMat, col: string, mul = 1) {
    const g = this.g[k].setCol(col, mul);
    const t = this.trueColor ? TEX_MEAN[k] : undefined;
    if (t) g.col.setRGB(g.col.r / t[0], g.col.g / t[1], g.col.b / t[2]);
    return g;
  }
  collide(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) {
    this.boxes.push({ x0: Math.min(x0, x1), x1: Math.max(x0, x1), y0, y1, z0: Math.min(z0, z1), z1: Math.max(z0, z1) });
  }
  /** Axis-aligned box centered at (x, z), bottom y; `solid` adds a collider. */
  box(k: IMat, col: string, x: number, y: number, z: number, w: number, h: number, d: number, solid = true) {
    this.m(k, col).box(x, y, z, w, h, d);
    if (solid) this.collide(x - w / 2, x + w / 2, y, y + h, z - d / 2, z + d / 2);
  }
  /** Vertical rectangle on the plane z = c (dir 0/1) or x = c (dir 2/3), centered at `a` along it. */
  rectV(k: IMat, col: string, a: number, y: number, c: number, w: number, h: number, dir: Dir, uv?: [number, number, number, number]) {
    // the building's own glass decides what an outer wall shows (glaze): a plan's window there would be a second one
    if (!this.glazing && (k === "window" || k === "view" || k === "glass") && (this.ruled(c, dir) || this.onGlass(a, y, c, dir, w, h))) return;
    if (k === "window" || k === "view" || k === "panel" || k === "art" || k === "glass") this.bits.push({ k, dir, c, a, y, w, h });
    const g = this.m(k, col);
    const A = a - w / 2, B = a + w / 2;
    if (k === "window" || k === "view" || k === "panel" || k === "art") this.mark("see", a, c, dir, w, y);
    const t = uv ?? (dir === 0 ? [A, y, B, y + h] : dir === 1 ? [-B, y, -A, y + h] : dir === 2 ? [-B, y, -A, y + h] : [A, y, B, y + h]);
    const q = [t[0], t[1], t[2], t[1], t[2], t[3], t[0], t[3]];
    if (dir === 0) g.quad([A, y, c], [B, y, c], [B, y + h, c], [A, y + h, c], q);
    else if (dir === 1) g.quad([B, y, c], [A, y, c], [A, y + h, c], [B, y + h, c], q);
    else if (dir === 2) g.quad([c, y, B], [c, y, A], [c, y + h, A], [c, y + h, B], q);
    else g.quad([c, y, A], [c, y, B], [c, y + h, B], [c, y + h, A], q);
  }
  /** Same, subdivided into ~1.5 m cells so the baked light has vertices to land on. */
  wallV(k: IMat, col: string, a0: number, a1: number, y0: number, y1: number, c: number, dir: Dir) {
    const nx = Math.max(1, Math.ceil((a1 - a0) / 1.5)), ny = Math.max(1, Math.ceil((y1 - y0) / 1.5));
    const ys = [y0];
    if (y1 - y0 > 1) ys.push(y0 + 0.35);
    for (let j = 1; j < ny; j++) if (y0 + ((y1 - y0) * j) / ny > y0 + 0.6) ys.push(y0 + ((y1 - y0) * j) / ny);
    ys.push(y1);
    for (let i = 0; i < nx; i++) {
      const a = a0 + ((a1 - a0) * i) / nx, b = a0 + ((a1 - a0) * (i + 1)) / nx;
      for (let j = 0; j + 1 < ys.length; j++) this.rectV(k, col, (a + b) / 2, ys[j], c, b - a, ys[j + 1] - ys[j], dir);
    }
  }
  /** Wainscot band in front of a wall face (same plane convention as wallV). */
  band(a0: number, a1: number, c: number, dir: Dir) {
    const w = this.wain;
    if (!w || a1 - a0 < 0.1) return;
    const s = dir === 0 || dir === 2 ? 1 : -1;
    this.wallV(w.k, w.col, a0, a1, 0, w.h, c + s * 0.008, dir);
    const m = (a0 + a1) / 2, L = a1 - a0;
    if (dir < 2) this.m("furn", "#5a4636").box(m, w.h, c + s * 0.02, L, 0.06, 0.04);
    else this.m("furn", "#5a4636").box(c + s * 0.02, w.h, m, 0.04, 0.06, L);
  }
  /** Dark frame (jambs + head) around a doorway in a partition at plane c. */
  frame(a: number, w: number, c: number, alongX: boolean, h = 2.4) {
    const g = this.m("furn", "#4a3a2c");
    for (const e of [a - w / 2, a + w / 2]) {
      if (alongX) g.box(e, 0, c, 0.1, h, 0.26);
      else g.box(c, 0, e, 0.26, h, 0.1);
    }
    if (alongX) g.box(a, h - 0.08, c, w + 0.1, 0.1, 0.26);
    else g.box(c, h - 0.08, a, 0.26, 0.1, w + 0.1);
  }
  /** Horizontal rectangle at height y, facing up (or down), subdivided. */
  rectH(k: IMat, col: string, x0: number, z0: number, x1: number, z1: number, y: number, up = true, cell = 1.5) {
    const g = this.m(k, col);
    (up ? this.floors : this.ceils).push([Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1), y]);
    const nx = Math.max(1, Math.ceil((x1 - x0) / cell)), nz = Math.max(1, Math.ceil((z1 - z0) / cell));
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < nz; j++) {
        const a = x0 + ((x1 - x0) * i) / nx, b = x0 + ((x1 - x0) * (i + 1)) / nx;
        const e = z0 + ((z1 - z0) * j) / nz, f = z0 + ((z1 - z0) * (j + 1)) / nz;
        if (up) g.quad([a, y, e], [a, y, f], [b, y, f], [b, y, e], [a, e, a, f, b, f, b, e]);
        else g.quad([a, y, e], [b, y, e], [b, y, f], [a, y, f], [a, e, b, e, b, f, a, f]);
      }
  }
  /** A ceiling light: a glowing panel plus a pool of baked light. */
  light(x: number, z: number, r = 5, k = 0.45, fixture = true, y = this.H) {
    this.lights.push({ x, z, y, r, k });
    if (fixture) {
      this.m("light", "#fff8e6").quad([x - 0.6, y - 0.03, z - 0.3], [x + 0.6, y - 0.03, z - 0.3], [x + 0.6, y - 0.03, z + 0.3], [x - 0.6, y - 0.03, z + 0.3]);
      this.box("metal", "#9aa0a6", x, y - 0.06, z, 1.3, 0.04, 0.7, false);
    }
  }
  lightGrid(sp: number, r: number, k: number, z0 = 0, z1 = this.d, x0 = this.x0, x1 = this.x1, y = this.H) {
    const nx = Math.max(1, Math.round((x1 - x0) / sp)), nz = Math.max(1, Math.round((z1 - z0) / sp));
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) this.light(x0 + ((i + 0.5) * (x1 - x0)) / nx, z0 + ((j + 0.5) * (z1 - z0)) / nz, r, k, true, y);
    this.ceilingKit(x0, z0, x1, z1, y, (x1 - x0) / nx, (z1 - z0) / nz);
  }
  /** What a drop ceiling has besides lights: air diffusers and return grilles between them, smoke detectors, sprinkler heads, the odd stain. */
  ceilingKit(x0: number, z0: number, x1: number, z1: number, y = this.H, sx = 4, sz = 4) {
    const r = this.rc, cy = y - 0.012, h = this.pend;
    for (let x = x0 + sx; x < x1 - 0.5; x += sx)
      for (let z = z0 + sz / 2; z < z1; z += sz) {
        const cell = r() < 0.7 ? 2 : 3;
        h.push([cell, x - 0.3, z - 0.3, x + 0.3, z + 0.3, cy, 0]);
      }
    for (let x = x0 + 1.5; x < x1 - 0.5; x += 3)
      for (let z = z0 + 1.5; z < z1 - 0.5; z += 3) {
        h.push([13, x - 0.06, z - 0.06, x + 0.06, z + 0.06, cy, 0]);
        if (r() < 0.04) h.push([12, x - 0.5 + 0.6, z - 0.4, x + 0.5 + 0.6, z + 0.6, cy, Math.floor(r() * 4)]);
      }
    for (let x = x0 + sx * 0.75; x < x1; x += sx * 2.5) h.push([10, x - 0.09, (z0 + z1) / 2 - 0.09, x + 0.09, (z0 + z1) / 2 + 0.09, cy, 0]);
  }
  /** Hang the waiting ceiling decals that sit wholly under a ceiling face at their height and clear of any wall box. */
  private hangCeiling() {
    for (const [cell, a, b, c, e, y, rot] of this.pend) {
      const under = this.ceils.some(([x0, z0, x1, z1, cy]) => Math.abs(cy - 0.012 - y) < 0.03 && a >= x0 - 0.01 && c <= x1 + 0.01 && b >= z0 - 0.01 && e <= z1 + 0.01);
      const inWall = this.boxes.some((o) => o.y0 < y && o.y1 > y - 0.05 && o.x0 < c && o.x1 > a && o.z0 < e && o.z1 > b);
      if (under && !inWall) this.decalH(cell, a, b, c, e, y, rot, true);
    }
    this.pend = [];
    for (const [cell, a, b, c, e, y] of this.pendF) {
      const on = this.floors.some(([x0, z0, x1, z1, fy]) => Math.abs(fy - y) < 0.03 && a >= x0 - 0.01 && c <= x1 + 0.01 && b >= z0 - 0.01 && e <= z1 + 0.01);
      const hole = this.boxes.some((o) => o.ramp && o.x0 < c && o.x1 > a && o.z0 < e && o.z1 > b);
      if (on && !hole) this.decalH(cell, a, b, c, e, y + 0.016, Math.floor(this.rc() * 4));
    }
    this.pendF = [];
  }
  /** Worn floor along a walking line (the long axis of the rect): soft darker patches, more where people turn in. */
  wearPath(x0: number, z0: number, x1: number, z1: number, y = 0) {
    const r = this.rc, alongX = x1 - x0 > z1 - z0, L = alongX ? x1 - x0 : z1 - z0, W = Math.min(1.6, alongX ? z1 - z0 : x1 - x0);
    const m = alongX ? (z0 + z1) / 2 : (x0 + x1) / 2;
    for (let t = 0.6 + r() * 1.5; t < L - 0.6; t += 2.2 + r() * 2.2) {
      const len = Math.min(L - t, 1.6 + r() * 1.6), w = W * (0.6 + r() * 0.35), o = (r() - 0.5) * (W - w) * 0.6;
      if (alongX) this.pendF.push([8, x0 + t, m + o - w / 2, x0 + t + len, m + o + w / 2, y]);
      else this.pendF.push([8, m + o - w / 2, z0 + t, m + o + w / 2, z0 + t + len, y]);
    }
  }
  /** A lit EXIT sign (the shared one) at (a, y) on the plane c, facing dir. */
  exitAt(a: number, y: number, c: number, dir: Dir) {
    if (this.exitSign < 0) {
      this.exitSign = this.signs.length;
      this.signs.push({ text: "EXIT", fg: "#ffffff", bg: "#b3261e" });
    }
    this.signQ.push({ i: this.exitSign, cx: a, y, cz: c, w: 0.9, dir });
  }
  /** A pair of fire doors held open on magnets against the side walls of a passage w wide, its mouth on z = c, opening toward s. */
  fireDoors(a: number, c: number, w: number, s: 1 | -1, lw = Math.min(1.0, w / 2 - 0.05), col = "#9a7a55") {
    // (leaf width lw: keep it clear of the first doorway along the walls)
    for (const k of [-1, 1]) {
      const x = a + k * (w / 2 - 0.05);
      this.m("wood", col).box(x, 0.02, c + s * (lw / 2 + 0.08), 0.05, 2.1, lw);
      this.m("glass", "#dfeaf0").box(x - k * 0.03, 1.2, c + s * (lw / 2 + 0.08), 0.01, 0.7, 0.14); // the wired-glass vision panel
      this.m("metal", "#c9ccd0").box(x - k * 0.035, 1.0, c + s * (lw / 2 + 0.08), 0.02, 0.03, lw * 0.6); // push bar
      this.m("metal", "#8a8f95").box(a + k * (w / 2 - 0.02), 1.95, c + s * (lw + 0.06), 0.04, 0.08, 0.08); // the magnet
    }
    this.m("metal", "#6b6f75").box(a, 2.12, c, w, 0.1, 0.12); // the frame head
    this.exitAt(a, 2.3, c + s * 0.08, s > 0 ? 0 : 1); // seen from down the corridor, over the way back out
  }
  /** A decal from the decal atlas on a wall plane (same convention as rectV), a hair off the wall. */
  decalV(cell: number, a: number, y: number, c: number, w: number, h: number, dir: Dir) {
    const s = dir === 0 || dir === 2 ? 1 : -1;
    this.rectV("decal", "#ffffff", a, y, c + s * 0.008, w, h, dir, panelUV(cell));
  }
  /** A decal lying on a floor (or under a ceiling); rot turns which edge the cell's bottom (v = 0) is on: 0 low z, 1 high x, 2 high z, 3 low x. */
  decalH(cell: number, x0: number, z0: number, x1: number, z1: number, y: number, rot = 0, down = false) {
    const t = panelUV(cell);
    const uv: [number, number][] = [[t[0], t[1]], [t[0], t[3]], [t[2], t[3]], [t[2], t[1]]];
    const q = [0, 1, 2, 3].flatMap((i) => uv[(i + rot) % 4]);
    const g = this.m("decal", "#ffffff");
    const P: V3[] = [[x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0]];
    if (down) g.quad(P[0], P[3], P[2], P[1], [q[0], q[1], q[6], q[7], q[4], q[5], q[2], q[3]]);
    else g.quad(P[0], P[1], P[2], P[3], q);
  }
  /** Shadow where a wall face meets the floor: a dark strip on the floor and a little up the wall. dir is the way the face looks. */
  aoFoot(a0: number, a1: number, c: number, dir: Dir, y = 0) {
    if (a1 - a0 < 0.2) return;
    const s = dir === 0 || dir === 2 ? 1 : -1, W = 0.42;
    if (dir < 2) this.decalH(1, a0, Math.min(c, c + s * W), a1, Math.max(c, c + s * W), y + 0.015, dir === 0 ? 0 : 2);
    else this.decalH(1, Math.min(c, c + s * W), a0, Math.max(c, c + s * W), a1, y + 0.015, dir === 2 ? 3 : 1);
    this.decalV(1, (a0 + a1) / 2, y, c, a1 - a0, 0.3, dir);
  }
  /** Corridor wall between a0 and a1: flyers, a fire extinguisher cabinet, a pull station, switches by the doors, scuffs. */
  dressWall(a0: number, a1: number, c: number, dir: Dir, gaps: [number, number][] = [], y = 0) {
    const r = this.rc, v = dir < 2, s = dir === 0 || dir === 2 ? 1 : -1;
    const busy = (a: number, w: number) =>
      gaps.some(([g, gw]) => Math.abs(a - g) < gw / 2 + w / 2 + 0.35) ||
      this.marks.some((m) => m.k !== "off" && Math.abs((v ? m.z : m.x) - c) < 0.3 && Math.abs((v ? m.x : m.z) - a) < m.w / 2 + w / 2 + 0.2 && m.y < y + 2.4) ||
      this.boxes.some((o) => !o.ramp && o.y1 > y + 0.75 && o.y0 < y + 2 && (v ? o.x1 > a - w / 2 && o.x0 < a + w / 2 && Math.min(Math.abs(o.z0 - c), Math.abs(o.z1 - c)) < 0.7 && (o.z1 - o.z0) < 3 : o.z1 > a - w / 2 && o.z0 < a + w / 2 && Math.min(Math.abs(o.x0 - c), Math.abs(o.x1 - c)) < 0.7 && (o.x1 - o.x0) < 3));
    let ext = a0 + 2 + r() * 3, pull = a0 + 0.9;
    for (let a = a0 + 1 + r() * 1.5; a < a1 - 0.8; a += 2.6 + r() * 2.4) {
      if (Math.abs(a - ext) < 1.6 && !busy(a, 0.55)) {
        this.decalV(6, a, y + 0.85, c, 0.55, 0.85, dir);
        if (v) this.m("metal", "#d9dadb").box(a, y + 0.82, c + s * 0.02, 0.62, 0.9, 0.04);
        else this.m("metal", "#d9dadb").box(c + s * 0.02, y + 0.82, a, 0.04, 0.9, 0.62);
        ext = a + 14;
        continue;
      }
      const w = 0.8 + r() * 0.5;
      if (r() < 0.62 && !busy(a, w)) this.decalV(r() < 0.5 ? 4 : 5, a, y + 1.15 + r() * 0.2, c + s * 0.003, w, w * 0.9, dir);
    }
    if (!busy(pull, 0.3)) this.decalV(7, pull, y + 1.05, c, 0.3, 0.55, dir);
    for (const [g, gw] of gaps) {
      const a = g + gw / 2 + 0.3;
      if (a < a1 - 0.2 && !this.marks.some((m) => Math.abs((v ? m.x : m.z) - a) < 0.4 && Math.abs((v ? m.z : m.x) - c) < 0.3 && m.y < y + 1.6 && m.k !== "off")) this.decalV(11, a + 0.15, y + 1.0, c + s * 0.004, 0.42, 0.42, dir);
    }
    let p = a0;
    for (const [g, gw] of [...gaps].sort((q, w) => q[0] - w[0])) {
      if (g - gw / 2 > p + 0.3) this.decalV(15, (p + g - gw / 2) / 2, y + 0.02, c + s * 0.002, g - gw / 2 - p, 0.3, dir);
      p = g + gw / 2;
    }
    if (a1 > p + 0.3) this.decalV(15, (p + a1) / 2, y + 0.02, c + s * 0.002, a1 - p, 0.3, dir);
  }
  /** A trash can and a recycling bin, side by side, along x from (x, z). */
  bins(x: number, z: number, y = 0, face: 0 | 1 = 1) {
    this.cyl("metal", "#5d6166", x - 0.25, y, z, 0.2, 0.72, 0.22, 12);
    this.cyl("metal", "#1f6fb5", x + 0.25, y, z, 0.2, 0.72, 0.22, 12);
    this.cyl("metal", "#2a2d31", x - 0.25, y + 0.72, z, 0.22, 0.04, 0.22, 12, false);
    this.cyl("metal", "#17508a", x + 0.25, y + 0.72, z, 0.22, 0.04, 0.22, 12, false);
    this.decalV(14, x + 0.25, y + 0.45, z + (face ? -0.215 : 0.215), 0.3, 0.3, face);
  }
  /** Floor, ceiling, four walls (inward faces) and their colliders. */
  shell(floor: IMat, fcol: string, wall: IMat, wcol: string, ceil: IMat = "ceiling", ccol = "#ffffff") {
    const { x0, x1, d, H } = this;
    this.rectH(floor, fcol, x0, 0, x1, d, 0);
    this.rectH(ceil, ccol, x0, 0, x1, d, H, false);
    this.wallV(wall, wcol, x0, x1, 0, H, 0, 0);
    this.wallV(wall, wcol, x0, x1, 0, H, d, 1);
    this.wallV(wall, wcol, 0, d, 0, H, x0, 2);
    this.wallV(wall, wcol, 0, d, 0, H, x1, 3);
    if (this.wain) {
      this.band(x0, -1.5, 0, 0); // leave the entrance doors clear
      this.band(1.5, x1, 0, 0);
      this.band(x0, x1, d, 1);
      this.band(0, d, x0, 2);
      this.band(0, d, x1, 3);
    }
    // baseboards
    const bb = "#6b5a48";
    this.m("furn", bb).box(this.cx, 0, 0.03, x1 - x0, 0.14, 0.06);
    this.m("furn", bb).box(this.cx, 0, d - 0.03, x1 - x0, 0.14, 0.06);
    this.m("furn", bb).box(x0 + 0.03, 0, d / 2, 0.06, 0.14, d);
    this.m("furn", bb).box(x1 - 0.03, 0, d / 2, 0.06, 0.14, d);
    // colliders: thick slabs all round so nothing leaks out of the pocket
    const T = 1.5;
    this.collide(x0 - T, x1 + T, -T, 0, -T, d + T);
    this.collide(x0 - T, x1 + T, H, H + T, -T, d + T);
    this.collide(x0 - T, x0, -T, H + T, -T, d + T);
    this.collide(x1, x1 + T, -T, H + T, -T, d + T);
    this.collide(x0 - T, x1 + T, -T, H + T, -T, 0);
    this.collide(x0 - T, x1 + T, -T, H + T, d, d + T);
  }
  /** Entrance on the front wall: glass doors, an EXIT sign, a mat. */
  entrance(title: string, sub: string, fg = "#ffffff", bg = "#0a304e", signZ = Math.min(7, this.d * 0.35)) {
    this.doors(0, 0, 0);
    // welcome sign facing the door, hung from the ceiling
    const z = signZ;
    const w = Math.min(7, this.W * 0.5);
    const y = Math.min(this.H - 0.9, 3.4);
    this.sign(title, sub, fg, bg, 0, y, z, w, 1);
    this.sign(title, sub, fg, bg, 0, y, z + 0.06, w, 0);
    this.m("metal", bg).box(0, y, z + 0.03, w, w / 8, 0.12);
    this.box("metal", "#2a2a2a", -w * 0.4, y + w / 8, z + 0.03, 0.03, this.H - y - w / 8, 0.03, false);
    this.box("metal", "#2a2a2a", w * 0.4, y + w / 8, z + 0.03, 0.03, this.H - y - w / 8, 0.03, false);
  }
  sign(text: string, sub: string, fg: string, bg: string, a: number, y: number, c: number, w: number, dir: Dir) {
    const i = this.signs.length;
    this.signs.push({ text, sub: sub || undefined, fg, bg });
    if (!this.onGlass(a, y, c, dir, w, w * 0.3)) this.signQ.push({ i, cx: a, y, cz: c, w, dir });
  }
  /** Picture / board from the panel atlas on a wall plane. */
  panel(cell: number, a: number, y: number, c: number, w: number, h: number, dir: Dir, frame = "#2a2a2a") {
    if (this.onGlass(a, y, c, dir, w, h)) return;
    const off = dir === 0 || dir === 2 ? 0.03 : -0.03;
    if (frame) {
      const fw = w + 0.12, fh = h + 0.12;
      if (dir < 2) this.m("furn", frame).box(a, y - 0.06, c + off / 2, fw, fh, 0.04);
      else this.m("furn", frame).box(c + off / 2, y - 0.06, a, 0.04, fh, fw);
    }
    this.rectV("panel", "#ffffff", a, y, c + off * 1.3, w, h, dir, panelUV(cell));
  }
  /** Windows along a wall, from a0 to a1 (sky + campus), spaced sp. */
  windows(a0: number, a1: number, c: number, dir: Dir, y: number, h: number, w: number, sp: number, cell = 0) {
    if (this.ruled(c, dir)) return; // the building's own windows are there already (glaze)
    const n = Math.max(1, Math.floor((a1 - a0) / sp));
    const off = dir === 0 || dir === 2 ? 0.02 : -0.02;
    for (let i = 0; i < n; i++) {
      const a = a0 + ((i + 0.5) * (a1 - a0)) / n;
      this.rectV("window", "#ffffff", a, y, c + off, w, h, dir, cell ? [0.502, 0, 1, 1] : [0, 0, 0.498, 1]);
      // sill
      if (dir < 2) this.m("plaster", "#e4e0d8").box(a, y - 0.08, c + off * 4, w + 0.2, 0.08, 0.16);
      else this.m("plaster", "#e4e0d8").box(c + off * 4, y - 0.08, a, 0.16, 0.08, w + 0.2);
      this.daylight(a, c, dir, y, h, w);
    }
  }
  /** Daylight from a window w wide, sill y, h tall: a soft pool on the floor in front and a little light round it. */
  daylight(a: number, c: number, dir: Dir, y: number, h: number, w: number) {
    if (y > 1.6) return;
    const s = dir === 0 || dir === 2 ? 1 : -1, deep = Math.min(2.4, 0.8 + h * 0.6), u = w / 2 + 0.15;
    const n0 = Math.min(c, c + s * deep), n1 = Math.max(c, c + s * deep);
    this.decalH(9, dir < 2 ? a - u : n0, dir < 2 ? n0 : a - u, dir < 2 ? a + u : n1, dir < 2 ? n1 : a + u, 0.017, dir === 0 ? 0 : dir === 1 ? 2 : dir === 2 ? 3 : 1);
    // daylight: a cool wash that reaches across the floor and up the side walls, strongest by the glass
    const r = Math.min(4.2, 2.4 + h * 0.8);
    this.lights.push(dir < 2 ? { x: a, z: c + s * 1.0, y: y + h / 2, r, k: 0.3, sky: true } : { x: c + s * 1.0, z: a, y: y + h / 2, r, k: 0.3, sky: true });
  }
  /** Windows cut by the building's glass (glass-openings.ts), one list per outer wall; ruled walls take no others. */
  glass: { dir: Dir; c: number; a0: number; a1: number; y0: number; y1: number; big?: boolean }[] = [];
  rule: [boolean, boolean, boolean, boolean] = [false, false, false, false];
  bits: { k: IMat; dir: Dir; c: number; a: number; y: number; w: number; h: number }[] = [];
  /** The building's glass on each wall (glass-spec-pack roomGlass): curtains take its frame, mullions and grid. */
  glassOf: ((dir: Dir) => GlassSpec) | null = null;
  glassLog: { dir: Dir; frame: string; mullion: number; step: number; rowH: number }[] = [];
  private glazing = false;
  private wallC(dir: Dir) {
    return dir === 0 ? 0 : dir === 1 ? this.d : dir === 2 ? this.x0 : this.x1;
  }
  /** Is this plane one of the outer walls the building's glass decides? */
  ruled(c: number, dir: Dir) {
    return this.rule[dir] && Math.abs(c - this.wallC(dir)) < 0.2;
  }
  /** Would a w x h thing at (a, y) on this plane cover one of the glazed windows? */
  onGlass(a: number, y: number, c: number, dir: Dir, w: number, h: number) {
    return this.glass.some((g) => g.dir === dir && Math.abs(g.c - c) < 0.2 && g.a0 < a + w / 2 - 0.02 && a - w / 2 < g.a1 - 0.02 && g.y0 < y + h - 0.02 && y < g.y1 - 0.02);
  }
  /** Put the building's own windows on the outer walls, before the plan furnishes the room. Skips the doors. */
  glaze(fn: Glaze, out: OutDoor[]) {
    if (fn.spec) this.glassOf = fn.spec;
    const walls: [Dir, number, number, number][] = [[0, 0, this.x0, this.x1], [1, this.d, this.x0, this.x1], [2, this.x0, 0, this.d], [3, this.x1, 0, this.d]];
    for (const [dir, c, lo, hi] of walls) {
      const got = fn(dir, c, lo, hi, this.H);
      if (!got) continue;
      this.rule[dir] = true;
      const doors = out.filter((o) => Math.abs((dir < 2 ? o.z : o.x) - c) < 0.9).map((o) => (dir < 2 ? o.x : o.z));
      for (const g of got) if (!(g.y0 < 2.4 && doors.some((d) => d > g.a0 - 1.5 && d < g.a1 + 1.5))) this.glass.push({ dir, c, ...g });
    }
    // drawn once the plan's own doors stand, so that a door the plan put on this wall keeps its glass and its frame
    this.late.unshift(() => {
      this.glazing = true;
      this.glass = this.glass.filter((g) => {
        const { dir, c } = g, s = dir === 0 || dir === 2 ? 1 : -1;
        const over = (b: Builder["bits"][number], m: number) => b.dir === dir && Math.abs(b.c - c) < 0.3 && b.a - b.w / 2 - m < g.a1 && g.a0 < b.a + b.w / 2 + m && b.y - m < g.y1 && g.y0 < b.y + b.h + m;
        // a door the plan put here, or stained glass it hung on the wall itself (rectV "art"): theirs wins
        if (this.bits.some((b) => (b.k === "view" && b.y < 0.1 && over(b, 0.3)) || (b.k === "art" && over(b, -0.02)))) return false;
        const a = (g.a0 + g.a1) / 2, w = g.a1 - g.a0, h = g.y1 - g.y0;
        if (g.big) this.curtain(g.a0, g.a1, c, dir, g.y0, g.y1, 1.6, "#d9dcdf", 2.6, 0);
        else {
          this.rectV("window", "#ffffff", a, g.y0, c + s * 0.05, w, h, dir, [0, 0, 0.498, 1]); // in front of a chair rail
          this.daylight(a, c, dir, g.y0, h, w);
          if (dir < 2) this.m("plaster", "#e4e0d8").box(a, g.y0 - 0.08, c + s * 0.08, w + 0.2, 0.08, 0.16);
          else this.m("plaster", "#e4e0d8").box(c + s * 0.08, g.y0 - 0.08, a, 0.16, 0.08, w + 0.2);
        }
        return true;
      });
      this.glazing = false;
    });
  }
  /** A seat (cushion + back) for someone facing `face`, bottom at y. Adds a sit station. */
  seat(x: number, z: number, face: Dir, y = 0, col = "#9b2335", k: IMat = "fabric", station = true, solid = true) {
    const fx = face === 2 ? 1 : face === 3 ? -1 : 0, fz = face === 0 ? 1 : face === 1 ? -1 : 0;
    this.box(k, col, x, y, z, 0.5, 0.45, 0.48, solid);
    const bx = x - fx * 0.24, bz = z - fz * 0.24;
    this.m(k, col, 0.85).box(bx, y + 0.45, bz, fz ? 0.5 : 0.08, 0.5, fz ? 0.08 : 0.5);
    if (station) this.stations.push({ kind: "sit", x: x + fx * 0.36, z: z + fz * 0.36, y, r: 0.75, label: "Sit", yaw: FACE_YAW[face] });
  }
  /** Table with four legs; top at h. */
  table(x: number, z: number, w: number, d: number, h = 0.75, col = "#b08a5a", k: IMat = "furn") {
    P.table(this, x, z, w, d, h, col, k);
    this.collide(x - w / 2, x + w / 2, 0, h, z - d / 2, z + d / 2);
    if (h > 0.68 && h < 0.8 && w >= 0.6 && d >= 0.5 && w * d < 4) this.clutter(x, h, z, w, d);
  }
  /** A few things left on a desk: papers, a laptop, a cup, books. Different on every desk. */
  clutter(x: number, y: number, z: number, w: number, d: number) {
    const r = this.rc, n = Math.floor(r() * 3.2);
    for (let i = 0; i < n; i++) {
      const px = x + (r() - 0.5) * Math.max(0, w - 0.45), pz = z + (r() - 0.5) * Math.max(0, d - 0.35), k = r();
      if (k < 0.35) this.m("plaster", r() < 0.7 ? "#f7f6f1" : "#fff2a8").box(px, y, pz, 0.22, 0.006, 0.29);
      else if (k < 0.55) {
        const c = ["#2b2e33", "#9ea3a8", "#c9ccd0"][Math.floor(r() * 3)];
        this.m("metal", c).box(px, y, pz, 0.33, 0.018, 0.23);
        this.m("metal", c).box(px, y + 0.018, pz - 0.11, 0.33, 0.21, 0.012);
        this.m("light", "#cfe3f5").box(px, y + 0.035, pz - 0.103, 0.29, 0.17, 0.002);
      } else if (k < 0.75) {
        this.cyl("plaster", r() < 0.5 ? "#f4f2ec" : "#1f3d2c", px, y, pz, 0.04, 0.11, 0.045, 8, false);
      } else {
        let hy = y;
        for (let j = 0, m = 1 + Math.floor(r() * 3); j < m; j++) {
          const t = 0.03 + r() * 0.03;
          this.m("fabric", ["#7a2531", "#24335c", "#2f6b4a", "#c8a23a", "#e4e1d8"][Math.floor(r() * 5)]).box(px, hy, pz, 0.2, t, 0.27);
          hy += t;
        }
      }
    }
  }
  /** Bookshelf run along x (books on both faces), centered at (x, z). */
  shelfX(x: number, z: number, len: number, h = 2.2, two = true) {
    P.bookcase(this, x, z, len, h, true, two ? [1, -1] : [1]);
  }
  shelfZ(x: number, z: number, len: number, h: number, dir: 2 | 3) {
    P.bookcase(this, x, z, len, h, false, [dir === 2 ? 1 : -1]);
  }
  sofa(x: number, z: number, len: number, face: Dir, col = "#3d5a80") {
    const along = face < 2;
    const fx = face === 2 ? 1 : face === 3 ? -1 : 0, fz = face === 0 ? 1 : face === 1 ? -1 : 0;
    this.box("fabric", col, x, 0, z, along ? len : 0.85, 0.42, along ? 0.85 : len);
    this.m("fabric", col, 0.85).box(x - fx * 0.35, 0.42, z - fz * 0.35, along ? len : 0.16, 0.45, along ? 0.16 : len);
    this.collide(x - fx * 0.35 - (along ? len / 2 : 0.08), x - fx * 0.35 + (along ? len / 2 : 0.08), 0, 0.87, z - fz * 0.35 - (along ? 0.08 : len / 2), z - fz * 0.35 + (along ? 0.08 : len / 2));
    const n = Math.max(1, Math.floor(len / 0.8));
    for (let i = 0; i < n; i++) {
      const o = -len / 2 + ((i + 0.5) * len) / n;
      const sx = x + (along ? o : 0) + fx * 0.25, sz = z + (along ? 0 : o) + fz * 0.25;
      this.stations.push({ kind: "sit", x: sx + fx * 0.36, z: sz + fz * 0.36, y: 0, r: 0.7, label: "Sit", yaw: FACE_YAW[face] });
    }
  }
  /** Standing lamp with a fabric shade, and the warm pool it throws. */
  floorLamp(x: number, z: number, y = 0, shade = "#fbe9c6") {
    this.cyl("metal", "#2d3136", x, y, z, 0.16, 0.03, 0.16, 10, false);
    this.cyl("metal", "#2d3136", x, y + 0.03, z, 0.015, 1.42, 0.015, 6, false);
    this.cyl("light", shade, x, y + 1.42, z, 0.2, 0.26, 0.14, 12, false);
    this.lights.push({ x, z, y: y + 1.5, r: 2.4, k: 0.16 });
  }
  /** Wall sconce on the plane c facing dir: a brass back plate, an arm and a lit glass shade. */
  sconce(a: number, y: number, c: number, dir: Dir, glow = "#fff0cc") {
    const s = dir === 0 || dir === 2 ? 1 : -1, X = (o: number) => (dir < 2 ? a : c + s * o), Z = (o: number) => (dir < 2 ? c + s * o : a);
    this.box("metal", "#b08d4a", X(0.02), y - 0.12, Z(0.02), dir < 2 ? 0.12 : 0.04, 0.24, dir < 2 ? 0.04 : 0.12, false);
    this.box("metal", "#b08d4a", X(0.12), y - 0.02, Z(0.12), dir < 2 ? 0.03 : 0.2, 0.03, dir < 2 ? 0.2 : 0.03, false);
    this.cyl("light", glow, X(0.22), y, Z(0.22), 0.07, 0.2, 0.1, 10, false);
    this.lights.push({ x: X(0.4), z: Z(0.4), y: y + 0.1, r: 2.2, k: 0.14 });
  }
  plant(x: number, z: number, s = 1, y = 0) {
    this.potted(x, z, s, ["#5a5048", "#d9d6d0", "#2b2e33", "#b06a46"][Math.floor(this.rc() * 4)], y);
  }
  /** Partition along x at z, from xa to xb, both faces, with doorway gaps [center, width]. */
  partX(z: number, xa: number, xb: number, gaps: [number, number][], col = "#ecebe6", k: IMat = this.wallK, h = this.H) {
    const cuts = [xa];
    for (const [c, w] of gaps.slice().sort((p, q) => p[0] - q[0])) cuts.push(c - w / 2, c + w / 2);
    cuts.push(xb);
    for (let i = 0; i < cuts.length; i += 2) {
      const a = cuts[i], b = cuts[i + 1];
      if (b - a < 0.05) continue;
      this.wallV(k, col, a, b, 0, h, z + 0.1, 0);
      this.wallV(k, col, a, b, 0, h, z - 0.1, 1);
      if (h > 2.5) {
        this.band(a, b, z + 0.1, 0);
        this.band(a, b, z - 0.1, 1);
      }
      this.collide(a, b, 0, h, z - 0.1, z + 0.1);
      this.m(k, col).box(a, 0, z, 0.02, h, 0.2);
      this.m(k, col).box(b, 0, z, 0.02, h, 0.2);
    }
    for (const [c, w] of gaps) this.mark("gap", c, z, 0, w);
    for (const [c, w] of gaps) if (h > 2.5) this.m(k, col).box(c, 2.4, z, w, h - 2.4, 0.2); // header over the doorway
    for (const [c, w] of gaps) if (h > 2.5) this.collide(c - w / 2, c + w / 2, 2.4, h, z - 0.1, z + 0.1);
    if (this.wain) for (const [c, w] of gaps) if (h > 2.5 && w < 3.2) this.frame(c, w, z, true);
  }
  partZ(x: number, za: number, zb: number, gaps: [number, number][], col = "#ecebe6", k: IMat = this.wallK, h = this.H) {
    const cuts = [za];
    for (const [c, w] of gaps.slice().sort((p, q) => p[0] - q[0])) cuts.push(c - w / 2, c + w / 2);
    cuts.push(zb);
    for (let i = 0; i < cuts.length; i += 2) {
      const a = cuts[i], b = cuts[i + 1];
      if (b - a < 0.05) continue;
      this.wallV(k, col, a, b, 0, h, x + 0.1, 2);
      this.wallV(k, col, a, b, 0, h, x - 0.1, 3);
      if (h > 2.5) {
        this.band(a, b, x + 0.1, 2);
        this.band(a, b, x - 0.1, 3);
      }
      this.collide(x - 0.1, x + 0.1, 0, h, a, b);
      this.m(k, col).box(x, 0, a, 0.2, h, 0.02);
      this.m(k, col).box(x, 0, b, 0.2, h, 0.02);
    }
    for (const [c, w] of gaps) this.mark("gap", c, x, 2, w);
    for (const [c, w] of gaps) if (h > 2.5) this.m(k, col).box(x, 2.4, c, 0.2, h - 2.4, w);
    for (const [c, w] of gaps) if (h > 2.5) this.collide(x - 0.1, x + 0.1, 2.4, h, c - w / 2, c + w / 2);
    if (this.wain) for (const [c, w] of gaps) if (h > 2.5 && w < 3.2) this.frame(c, w, x, false);
  }
  npc(x: number, z: number, face: Dir, name: string, sit = false, y = 0, lines?: string[]) {
    const i = this.npcs.length;
    this.npcs.push({ x, z, y, yaw: FACE_YAW[face], sit, seed: Math.floor(this.r() * 1e6), name });
    if (lines) this.stations.push({ kind: "say", x, z, y, r: 2.2, label: "Talk", npc: i, lines });
    return i;
  }

  // ---- parts for bespoke rooms ----
  /** Upright cylinder, or a cone when the top radius rt differs. */
  cyl(k: IMat, col: string, x: number, y: number, z: number, r: number, h: number, rt = r, seg = 14, solid = true) {
    const g = this.m(k, col);
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2, b = ((i + 1) / seg) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
      const ua = a * r, ub = b * r;
      g.quad([x + cb * r, y, z + sb * r], [x + ca * r, y, z + sa * r], [x + ca * rt, y + h, z + sa * rt], [x + cb * rt, y + h, z + sb * rt], [ub, 0, ua, 0, ua, h, ub, h]);
      if (rt > 0.02) g.tri([x, y + h, z], [x + cb * rt, y + h, z + sb * rt], [x + ca * rt, y + h, z + sa * rt], [0, 0, cb * rt, sb * rt, ca * rt, sa * rt]);
      if (y > 0.5 && r > 0.02) g.tri([x, y, z], [x + ca * r, y, z + sa * r], [x + cb * r, y, z + sb * r], [0, 0, ca * r, sa * r, cb * r, sb * r]);
    }
    const q = r * 0.86;
    if (solid) this.collide(x - q, x + q, y, y + h, z - q, z + q);
  }
  ball(k: IMat, col: string, x: number, y: number, z: number, rx: number, ry = rx, rz = rx, seg = 10) {
    const g = this.m(k, col), m = Math.max(4, seg >> 1);
    const P = (i: number, j: number): V3 => {
      const a = (i / seg) * Math.PI * 2, t = (j / m) * Math.PI;
      return [x + Math.cos(a) * Math.sin(t) * rx, y - Math.cos(t) * ry, z + Math.sin(a) * Math.sin(t) * rz];
    };
    for (let i = 0; i < seg; i++) for (let j = 0; j < m; j++) g.quad(P(i + 1, j), P(i, j), P(i, j + 1), P(i + 1, j + 1));
  }
  /** Curved wall of thickness t about (cx, cz), from angle a0 to a1 (point = cx + cos a * r, cz + sin a * r). */
  arc(k: IMat, col: string, cx: number, cz: number, r: number, a0: number, a1: number, y0: number, y1: number, t = 0.2, solid = true, seg = 0) {
    const g = this.m(k, col);
    const n = seg || Math.max(3, Math.ceil((Math.abs(a1 - a0) * r) / 0.9));
    const ny = Math.max(1, Math.ceil((y1 - y0) / 2.5));
    for (let i = 0; i < n; i++) {
      const a = a0 + ((a1 - a0) * i) / n, b = a0 + ((a1 - a0) * (i + 1)) / n, m = (a + b) / 2;
      const P = (q: number, rr: number, y: number): V3 => [cx + Math.cos(q) * rr, y, cz + Math.sin(q) * rr];
      const ri = r - t / 2, ro = r + t / 2, c = Math.cos(m), s = Math.sin(m);
      for (let j = 0; j < ny; j++) {
        const ya = y0 + ((y1 - y0) * j) / ny, yb = y0 + ((y1 - y0) * (j + 1)) / ny;
        const uv = [a * r, ya, b * r, ya, b * r, yb, a * r, yb];
        g.quadOut(P(a, ro, ya), P(b, ro, ya), P(b, ro, yb), P(a, ro, yb), c, 0, s, uv);
        g.quadOut(P(a, ri, ya), P(b, ri, ya), P(b, ri, yb), P(a, ri, yb), -c, 0, -s, uv);
      }
      g.quadOut(P(a, ri, y1), P(b, ri, y1), P(b, ro, y1), P(a, ro, y1), 0, 1, 0, [a * r, 0, b * r, 0, b * r, t, a * r, t]);
      if (y0 > 0.3) g.quadOut(P(a, ri, y0), P(b, ri, y0), P(b, ro, y0), P(a, ro, y0), 0, -1, 0, [a * r, 0, b * r, 0, b * r, t, a * r, t]);
      if (i === 0) g.quadOut(P(a, ri, y0), P(a, ro, y0), P(a, ro, y1), P(a, ri, y1), Math.sin(a) * Math.sign(a1 - a0), 0, -Math.cos(a) * Math.sign(a1 - a0));
      if (i === n - 1) g.quadOut(P(b, ri, y0), P(b, ro, y0), P(b, ro, y1), P(b, ri, y1), -Math.sin(b) * Math.sign(a1 - a0), 0, Math.cos(b) * Math.sign(a1 - a0));
      if (solid) {
        const pa = P(a, r, 0), pb = P(b, r, 0), e = t / 2;
        this.collide(Math.min(pa[0], pb[0]) - e, Math.max(pa[0], pb[0]) + e, y0, y1, Math.min(pa[2], pb[2]) - e, Math.max(pa[2], pb[2]) + e);
      }
    }
  }
  /** Flat disc (floor inlay), or a ring when ri > 0. */
  disc(k: IMat, col: string, cx: number, cz: number, r: number, y: number, ri = 0, up = true, seg = 28) {
    const g = this.m(k, col);
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2, b = ((i + 1) / seg) * Math.PI * 2;
      const P = (q: number, rr: number): V3 => [cx + Math.cos(q) * rr, y, cz + Math.sin(q) * rr];
      const A = P(a, ri), B = P(b, ri), C = P(b, r), D = P(a, r);
      const u = [A[0], A[2], B[0], B[2], C[0], C[2], D[0], D[2]];
      if (ri > 0) g.quadOut(A, B, C, D, 0, up ? 1 : -1, 0, u);
      else g.triOut(A, C, D, 0, up ? 1 : -1, 0, [A[0], A[2], C[0], C[2], D[0], D[2]]);
    }
  }
  /** A straight member from A to B, w wide and h deep. */
  beam(k: IMat, col: string, A: V3, B: V3, w: number, h = w) {
    const g = this.m(k, col);
    const d = [B[0] - A[0], B[1] - A[1], B[2] - A[2]];
    const L = Math.hypot(d[0], d[1], d[2]) || 1;
    for (let i = 0; i < 3; i++) d[i] /= L;
    let s = [d[2], 0, -d[0]]; // horizontal side
    const sl = Math.hypot(s[0], s[2]);
    s = sl < 1e-3 ? [1, 0, 0] : [s[0] / sl, 0, s[2] / sl];
    const u = [s[1] * d[2] - s[2] * d[1], s[2] * d[0] - s[0] * d[2], s[0] * d[1] - s[1] * d[0]];
    const P = (E: V3, p: number, q: number): V3 => [E[0] + s[0] * p * w * 0.5 + u[0] * q * h * 0.5, E[1] + s[1] * p * w * 0.5 + u[1] * q * h * 0.5, E[2] + s[2] * p * w * 0.5 + u[2] * q * h * 0.5];
    for (const [p, q, p2, q2, o, sg] of [[1, -1, 1, 1, s, 1], [-1, -1, -1, 1, s, -1], [-1, 1, 1, 1, u, 1], [-1, -1, 1, -1, u, -1]] as [number, number, number, number, number[], number][])
      g.quadOut(P(A, p, q), P(B, p, q), P(B, p2, q2), P(A, p2, q2), o[0] * sg, o[1] * sg, o[2] * sg, [0, 0, L, 0, L, h, 0, h]);
  }
  /** An arch rib across x from xa to xb at z: springs at ys, rises `rise`; pointed (Gothic) or round. */
  archX(k: IMat, col: string, xa: number, xb: number, z: number, ys: number, rise: number, t: number, pointed = false, n = 10) {
    let prev: V3 | null = null;
    for (let i = 0; i <= n; i++) {
      const p: V3 = [xa + ((xb - xa) * i) / n, ys + rise * arcY(i / n, pointed), z];
      if (prev) this.beam(k, col, prev, p, t, t);
      prev = p;
    }
  }
  archZ(k: IMat, col: string, za: number, zb: number, x: number, ys: number, rise: number, t: number, pointed = false, n = 8) {
    let prev: V3 | null = null;
    for (let i = 0; i <= n; i++) {
      const p: V3 = [x, ys + rise * arcY(i / n, pointed), za + ((zb - za) * i) / n];
      if (prev) this.beam(k, col, prev, p, t, t);
      prev = p;
    }
  }
  /** Curved ceiling spanning x (seen from below), extruded along z. */
  vault(k: IMat, col: string, xa: number, xb: number, z0: number, z1: number, ys: number, rise: number, pointed = false, n = 12, cell = 2.5) {
    const g = this.m(k, col);
    const nz = Math.max(1, Math.ceil((z1 - z0) / cell));
    for (let i = 0; i < n; i++) {
      const xA = xa + ((xb - xa) * i) / n, xB = xa + ((xb - xa) * (i + 1)) / n;
      const yA = ys + rise * arcY(i / n, pointed), yB = ys + rise * arcY((i + 1) / n, pointed);
      for (let j = 0; j < nz; j++) {
        const a = z0 + ((z1 - z0) * j) / nz, b = z0 + ((z1 - z0) * (j + 1)) / nz;
        g.quadOut([xA, yA, a], [xB, yB, a], [xB, yB, b], [xA, yA, b], 0, -1, 0, [xA, a, xB, a, xB, b, xA, b]);
      }
    }
  }
  /** The wall above a springing line under a vault/arch (a lunette), on plane z, facing dir. */
  lunette(k: IMat, col: string, xa: number, xb: number, z: number, dir: 0 | 1, ys: number, rise: number, pointed = false, n = 12) {
    const g = this.m(k, col);
    for (let i = 0; i < n; i++) {
      const a = xa + ((xb - xa) * i) / n, b = xa + ((xb - xa) * (i + 1)) / n;
      const ya = ys + rise * arcY(i / n, pointed), yb = ys + rise * arcY((i + 1) / n, pointed);
      g.quadOut([a, ys, z], [b, ys, z], [b, yb, z], [a, ya, z], 0, 0, dir === 0 ? 1 : -1, [a, ys, b, ys, b, yb, a, ya]);
    }
  }
  /** A floor plate you can walk on and under. */
  slab(k: IMat, col: string, x0: number, z0: number, x1: number, z1: number, y: number, th = 0.35, edge = "#efeeea", under = edge) {
    this.rectH(k, col, x0, z0, x1, z1, y);
    this.rectH("plaster", under, x0, z0, x1, z1, y - th, false);
    this.wallV("plaster", edge, x0, x1, y - th, y, z1, 0);
    this.wallV("plaster", edge, x0, x1, y - th, y, z0, 1);
    this.wallV("plaster", edge, z0, z1, y - th, y, x1, 2);
    this.wallV("plaster", edge, z0, z1, y - th, y, x0, 3);
    this.collide(x0, x1, y - th, y, z0, z1);
  }
  /** Railing along an axis-aligned line. */
  rail(xa: number, za: number, xb: number, zb: number, y: number, kind: "glass" | "bars" | "wall" = "glass", col = "#c8ccd0", h = 1.05) {
    const ax = Math.abs(xb - xa) > Math.abs(zb - za);
    const a0 = ax ? Math.min(xa, xb) : Math.min(za, zb), a1 = ax ? Math.max(xa, xb) : Math.max(za, zb);
    const c = ax ? za : xa, L = a1 - a0, m = (a0 + a1) / 2;
    const put = (k: IMat, cl: string, at: number, y0: number, w: number, hh: number, t: number) => (ax ? this.m(k, cl).box(at, y0, c, w, hh, t) : this.m(k, cl).box(c, y0, at, t, hh, w));
    if (kind === "wall") put("plaster", col, m, y, L, h, 0.14);
    else {
      put("metal", col, m, y + h - 0.05, L, 0.05, 0.07);
      if (kind === "glass") {
        if (ax) this.rectV("glass", "#cfe4ea", m, y + 0.06, c, L, h - 0.12, 0);
        else this.rectV("glass", "#cfe4ea", m, y + 0.06, c, L, h - 0.12, 2);
      } else put("metal", col, m, y + 0.1, L, 0.03, 0.04);
      const n = Math.max(1, Math.round(L / (kind === "bars" ? 0.35 : 1.6)));
      for (let i = 0; i <= n; i++) put("metal", col, a0 + (L * i) / n, y, kind === "bars" ? 0.025 : 0.05, h - 0.05, kind === "bars" ? 0.025 : 0.05);
    }
    if (ax) this.collide(a0, a1, y, y + h + 0.2, c - 0.06, c + 0.06);
    else this.collide(c - 0.06, c + 0.06, y, y + h + 0.2, a0, a1);
  }
  /** Straight stairs in the rectangle, climbing toward dir (0 +z, 1 -z, 2 +x, 3 -x). Walkable (a ramp collider). */
  stairs(x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, dir: Dir, k: IMat = "tile", col = "#d9d6d0", sides: "" | "wall" | "bars" | "glass" = "bars", sideCol = "#c8ccd0", thin = false) {
    const n = Math.max(2, Math.round((y1 - y0) / 0.17)), rise = (y1 - y0) / n;
    const alongX = dir >= 2;
    const L0 = alongX ? x0 : z0, L1 = alongX ? x1 : z1, run = (L1 - L0) / n;
    const up = dir === 0 || dir === 2;
    for (let i = 0; i < n; i++) {
      const a = up ? L0 + i * run : L1 - (i + 1) * run; // low edge of tread i
      const h = (i + 1) * rise, t = thin ? Math.min(h, 0.45) : h; // thin: open underneath
      const m = a + run / 2;
      if (alongX) this.m(k, col).box(m, y0 + h - t, (z0 + z1) / 2, run, t, z1 - z0);
      else this.m(k, col).box((x0 + x1) / 2, y0 + h - t, m, x1 - x0, t, run);
      // nosing
      const e = up ? a : a + run;
      if (alongX) this.m("furn", "#77716a").box(e, y0 + h - 0.03, (z0 + z1) / 2, 0.05, 0.035, z1 - z0);
      else this.m("furn", "#77716a").box((x0 + x1) / 2, y0 + h - 0.03, e, x1 - x0, 0.035, 0.05);
    }
    const lo = y0 + rise * 0.6, hi = y1;
    this.boxes.push({ x0, x1, y0, y1: hi, z0, z1, ramp: { axis: alongX ? "x" : "z", a: up ? lo : hi, b: up ? hi : lo } });
    if (sides)
      for (const s of [0, 1]) {
        const c = alongX ? (s ? z1 : z0) : s ? x1 : x0;
        const pa: V3 = alongX ? [up ? x0 : x1, y0 + rise, c] : [c, y0 + rise, up ? z0 : z1];
        const pb: V3 = alongX ? [up ? x1 : x0, y1, c] : [c, y1, up ? z1 : z0];
        const lift = (p: V3, q: number): V3 => [p[0], p[1] + q, p[2]];
        if (sides === "wall") this.beam("plaster", sideCol, lift(pa, 0.35), lift(pb, 0.35), 0.12, 1.1);
        else {
          this.beam("metal", sideCol, lift(pa, 0.95), lift(pb, 0.95), 0.06, 0.06);
          const pn = Math.max(2, Math.round((L1 - L0) / (sides === "bars" ? 0.5 : 1.2)));
          for (let i = 0; i <= pn; i++) {
            const t = i / pn;
            const p: V3 = [pa[0] + (pb[0] - pa[0]) * t, pa[1] + (pb[1] - pa[1]) * t - 0.1, pa[2] + (pb[2] - pa[2]) * t];
            this.m("metal", sideCol).box(p[0], p[1], p[2], 0.04, 1.03, 0.04);
          }
          if (sides === "glass") this.g.glass.setCol("#cfe4ea").quad(lift(pa, 0.05), lift(pb, 0.05), lift(pb, 0.9), lift(pa, 0.9));
        }
        // the side is a wall up to the handrail so you cannot step off half way
        const N = 4;
        for (let i = 0; i < N; i++) {
          const t0 = i / N, t1 = (i + 1) / N;
          const ya = pa[1] + (pb[1] - pa[1]) * t1 + 0.9;
          if (alongX) this.collide(pa[0] + (pb[0] - pa[0]) * t0, pa[0] + (pb[0] - pa[0]) * t1, y0, ya, c - 0.04, c + 0.04);
          else this.collide(c - 0.04, c + 0.04, y0, ya, pa[2] + (pb[2] - pa[2]) * t0, pa[2] + (pb[2] - pa[2]) * t1);
        }
      }
  }
  /** A sign hung from the ceiling, readable from both sides. axis "x": it runs along x. */
  hang(text: string, sub: string, x: number, y: number, z: number, w: number, axis: "x" | "z" = "x", fg = "#ffffff", bg = "#0a304e", top = this.H) {
    const a = axis === "x" ? x : z, c = axis === "x" ? z : x;
    this.sign(text, sub, fg, bg, a, y, c, w, axis === "x" ? 0 : 2);
    this.reSign(a, y, c, w, axis === "x" ? 1 : 3);
    const h = y + w / 8;
    this.m("metal", bg).box(x, y, z, axis === "x" ? w : 0.06, w / 8, axis === "x" ? 0.06 : w);
    for (const o of [-w * 0.42, w * 0.42]) this.m("metal", "#3a3d40").box(axis === "x" ? x + o : x, h, axis === "x" ? z : z + o, 0.025, Math.max(0.05, top - h), 0.025);
  }
  /** Put the sign made by the last sign() call up again somewhere else (one texture row). */
  reSign(a: number, y: number, c: number, w: number, dir: Dir, i = this.signs.length - 1) {
    this.signQ.push({ i, cx: a, y, cz: c, w, dir });
  }
  /** A picture from the art atlas on a wall plane. */
  art(cell: number, a: number, y: number, c: number, w: number, h: number, dir: Dir, frame = "") {
    if (this.onGlass(a, y, c, dir, w, h)) return;
    const s = dir === 0 || dir === 2 ? 1 : -1;
    if (frame) {
      if (dir < 2) this.m("furn", frame).box(a, y - 0.05, c + s * 0.015, w + 0.1, h + 0.1, 0.03);
      else this.m("furn", frame).box(c + s * 0.015, y - 0.05, a, 0.03, h + 0.1, w + 0.1);
    }
    this.rectV("art", "#ffffff", a, y, c + s * 0.04, w, h, dir, artUV(cell));
  }
  /** Daylight through a wall of glass, with mullions. `eye` is the floor you look from. */
  curtain(a0: number, a1: number, c: number, dir: Dir, y0: number, y1: number, step = 1.6, mull = "#e4e7e9", rowH = 2.6, eye = 0) {
    if (!this.glazing && this.ruled(c, dir)) return;
    const s = dir === 0 || dir === 2 ? 1 : -1;
    // the building's own glass: its frame colour, mullions and pane grid
    const gs = this.glassOf?.(dir);
    let mw = 0.07;
    if (gs) {
      mull = "#" + gs.frame.toString(16).padStart(6, "0");
      mw = gs.mullion;
      // the same lights the outside draws in this opening (buildings-glass.ts: the spec's grid in every opening)
      step = gs.pane.w;
      rowH = gs.pane.h;
      this.glassLog.push({ dir, frame: mull, mullion: mw, step, rowH });
    }
    const n = Math.max(1, Math.round((a1 - a0) / step));
    const vv = (y: number) => Math.max(0.004, Math.min(0.996, ((y - eye) * 0.3) / 1.75));
    for (let i = 0; i < n; i++) {
      const a = a0 + ((a1 - a0) * i) / n, b = a0 + ((a1 - a0) * (i + 1)) / n;
      for (const [p, q] of [[y0, Math.min(y1, eye + 5.8)], [Math.max(y0, eye + 5.8), y1]]) if (q - p > 0.05) this.rectV("view", "#ffffff", (a + b) / 2, p, c + s * 0.02, b - a, q - p, dir, [a / 22, vv(p), b / 22, vv(q)]);
    }
    const bar = (at: number, y: number, w: number, h: number) => (dir < 2 ? this.m("metal", mull).box(at, y, c + s * 0.06, w, h, 0.1) : this.m("metal", mull).box(c + s * 0.06, y, at, 0.1, h, w));
    for (let i = 0; i <= n; i++) bar(a0 + ((a1 - a0) * i) / n, y0, mw, y1 - y0);
    const m = Math.max(1, Math.round((y1 - y0) / rowH));
    for (let j = 0; j <= m; j++) bar((a0 + a1) / 2, Math.min(y1 - mw + 0.01, y0 + ((y1 - y0) * j) / m), a1 - a0, mw);
    // daylight on the floor beside it
    for (let a = a0 + 2; a < a1; a += 4) this.lights.push(dir < 2 ? { x: a, z: c + s * 2, y: eye + 4, r: 4.5, k: 0.22 } : { x: c + s * 2, z: a, y: eye + 4, r: 4.5, k: 0.22 });
  }
  /** Glass entrance doors with daylight behind, an EXIT sign above and a mat inside. */
  doors(a: number, c: number, dir: Dir, w = 2.6, h = 2.5, frame = "#3c4248", matCol = "#44484e") {
    const s = dir === 0 || dir === 2 ? 1 : -1;
    const gs = this.glassOf?.(dir);
    if (gs && frame === "#3c4248") frame = "#" + gs.frame.toString(16).padStart(6, "0"); // the building's own frames
    const put = (k: IMat, col: string, at: number, y: number, off: number, ww: number, hh: number, t: number) => (dir < 2 ? this.m(k, col).box(at, y, c + s * off, ww, hh, t) : this.m(k, col).box(c + s * off, y, at, t, hh, ww));
    const n = Math.max(2, Math.round(w / 1.2)), lw = w / n;
    this.mark("glass", a, c, dir, w);
    this.glazing = true; // a real way out, whatever the wall's glass
    this.rectV("view", "#ffffff", a, 0, c + s * 0.05, w, h, dir, [a / 22, 0.004, (a + w) / 22, (h * 0.3) / 1.75]);
    this.glazing = false;
    for (let i = 0; i <= n; i++) put("metal", frame, a - w / 2 + i * lw, 0, 0.09, i === 0 || i === n ? 0.14 : 0.09, h, 0.12);
    put("metal", frame, a, h - 0.02, 0.09, w + 0.14, 0.16, 0.14);
    put("metal", frame, a, 0, 0.085, w, 0.14, 0.09);
    for (let i = 0; i < n; i++) put("metal", "#d4d8dc", a - w / 2 + (i + 0.5) * lw, 1.0, 0.16, lw * 0.72, 0.05, 0.05); // push bars
    if (this.exitSign < 0) {
      this.exitSign = this.signs.length;
      this.signs.push({ text: "EXIT", fg: "#ffffff", bg: "#b3261e" });
    }
    this.signQ.push({ i: this.exitSign, cx: a, y: h + 0.3, cz: c + s * 0.02, w: 1.2, dir });
    if (dir < 2) this.m("carpet", matCol).box(a, 0, c + s * 1.1, w, 0.012, 1.8);
    else this.m("carpet", matCol).box(c + s * 1.1, 0, a, 1.8, 0.012, w);
    // the floor past the mat is worn where everyone walks in
    const n0 = Math.min(c + s * 2.1, c + s * 4.4), n1 = Math.max(c + s * 2.1, c + s * 4.4);
    if (dir < 2) this.pendF.push([8, a - w / 2, n0, a + w / 2, n1, 0]);
    else this.pendF.push([8, n0, a - w / 2, n1, a + w / 2, 0]);
  }
  exitSign = -1;
  /** Drawn once the room's other doors are known, so that nothing lands on top of one. */
  late: (() => void)[] = [];
  finishWalls() {
    for (const f of this.late) f();
    this.late = [];
  }
  /** Where a corridor stops: a window with a bench under it, unless the building has a real door there. */
  corridorEnd(a: number, c: number, dir: Dir, w: number) {
    this.late.push(() => {
      if (this.doorNear(a, c, dir, Math.min(w - 0.5, 2.2) / 2 + 1.25)) return;
      const s = dir === 0 || dir === 2 ? 1 : -1, v = dir < 2, ww = Math.min(w - 0.5, 2.2);
      // on an outer wall the building's glass decides: its window if it has one here, a notice board if not
      if (!this.ruled(c, dir)) this.rectV("window", "#ffffff", a, 0.95, c + s * 0.02, ww, Math.min(1.9, this.H - 1.5), dir, [0, 0, 0.498, 1]);
      else if (!this.onGlass(a, 0.95, c, dir, ww, 1.5)) this.panel(0, a, 1.1, c, Math.min(ww, 1.6), 1.0, dir);
      const put = (k: IMat, col: string, y: number, off: number, len: number, h: number, t: number, solid = false) => this.box(k, col, v ? a : c + s * off, y, v ? c + s * off : a, v ? len : t, h, v ? t : len, solid);
      put("plaster", "#e4e0d8", 0.87, 0.1, ww + 0.2, 0.08, 0.2);
      put("wood", "#a5713f", 0.39, 0.4, Math.min(w - 0.7, 1.8), 0.06, 0.45);
      put("furn", "#4a3a2c", 0, 0.4, Math.min(w - 0.9, 1.5), 0.39, 0.36);
      const bw = Math.min(w - 0.7, 1.8) / 2;
      if (v) this.collide(a - bw, a + bw, 0, 0.45, c + s * 0.15, c + s * 0.62);
      else this.collide(c + s * 0.15, c + s * 0.62, 0, 0.45, a - bw, a + bw);
      this.stations.push({ kind: "sit", x: v ? a : c + s * 0.8, z: v ? c + s * 0.8 : a, y: 0, r: 0.9, label: "Sit", yaw: FACE_YAW[dir] });
      this.lights.push({ x: v ? a : c + s * 1.4, z: v ? c + s * 1.4 : a, y: 2.6, r: 3.4, k: 0.35 });
    });
  }
  /** Is there a real way out on this wall within `r` of a? */
  doorNear(a: number, c: number, dir: Dir, r: number) {
    return this.exits.some((e) => Math.abs((dir < 2 ? e.z : e.x) - c) < 0.5 && Math.abs((dir < 2 ? e.x : e.z) - a) < r);
  }
  /** Doors (and exits) for the building's other real entrances, on the wall each one faces. */
  otherExits(out: OutDoor[]) {
    const { x0, x1, d } = this;
    const free = (ax: number, bx: number, az: number, bz: number) => !this.boxes.some((o) => !o.ramp && o.y1 > 0.3 && o.y0 < 2.2 && o.x1 > ax && o.x0 < bx && o.z1 > az && o.z0 < bz);
    const near = (x: number, z: number) => this.exits.some((e) => Math.hypot(e.x - x, e.z - z) < 4.2);
    // a side door only goes where you can walk to from the front door, never into a closed-off back room
    const C = 0.4, nx = Math.ceil((x1 - x0) / C), nz = Math.ceil(d / C), seen = new Uint8Array(nx * nz);
    const solid = (i: number, j: number) => { const ax = x0 + i * C - 0.2, az = j * C - 0.2; return this.holes.some((o) => o.x1 > ax && o.x0 < ax + C + 0.4 && o.z1 > az && o.z0 < az + C + 0.4) || this.boxes.some((o) => !o.ramp && o.y1 > 0.45 && o.y0 < 1.7 && o.x1 > ax && o.x0 < ax + C + 0.4 && o.z1 > az && o.z0 < az + C + 0.4); };
    const q = [Math.floor(-x0 / C) + 3 * nx];
    seen[q[0]] = 1;
    for (let n = 0; n < q.length; n++) {
      const i = q[n] % nx, j = (q[n] - i) / nx;
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const I = i + a, J = j + b, k = I + J * nx;
        if (I < 0 || J < 0 || I >= nx || J >= nz || seen[k]) continue;
        seen[k] = 1;
        if (!solid(I, J)) q.push(k); else seen[k] = 2;
      }
    }
    const reach = (x: number, z: number) => { const i = Math.floor((x - x0) / C), j = Math.floor(z / C); return i >= 0 && j >= 0 && i < nx && j < nz && seen[i + j * nx] === 1; };
    for (let i = 1; i < out.length && this.exits.length < 8; i++) {
      const o = out[i];
      const alongX = Math.abs(o.nz) >= Math.abs(o.nx);
      const c = alongX ? (o.nz > 0 ? d : 0) : o.nx > 0 ? x1 : x0;
      const dir: Dir = alongX ? (o.nz > 0 ? 1 : 0) : o.nx > 0 ? 3 : 2;
      const lo = (alongX ? x0 : 0) + 1.8, hi = (alongX ? x1 : d) - 1.8;
      const want = Math.max(lo, Math.min(hi, alongX ? o.x : o.z));
      for (let k = 0; k < 60; k++) {
        const a = want + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.5;
        if (a < lo || a > hi) continue;
        const x = alongX ? a : c, z = alongX ? c : a;
        const s = dir === 0 || dir === 2 ? 1 : -1;
        const ok = alongX ? free(a - 1.2, a + 1.2, Math.min(c + s * 0.1, c + s * 2.2), Math.max(c + s * 0.1, c + s * 2.2)) : free(Math.min(c + s * 0.1, c + s * 2.2), Math.max(c + s * 0.1, c + s * 2.2), a - 1.2, a + 1.2);
        if (!ok || near(x, z) || !reach(x + (dir === 2 ? 1.2 : dir === 3 ? -1.2 : 0), z + (dir === 0 ? 1.2 : dir === 1 ? -1.2 : 0))) continue;
        this.doors(a, c, dir, 2.2);
        this.exits.push({ door: i, x, z, nx: dir === 2 ? 1 : dir === 3 ? -1 : 0, nz: dir === 0 ? 1 : dir === 1 ? -1 : 0, y: 0, w: 2.2 });
        break;
      }
    }
  }
  /** A shut door has a card reader by it and says why it won't open, so it is never a door that just does nothing. */
  private shut(a: number, c: number, dir: Dir, w: number, y: number, label: string, text: string, icon: string) {
    const s = dir === 0 || dir === 2 ? 1 : -1, v = dir < 2;
    const x = v ? a : c + s * 0.8, z = v ? c + s * 0.8 : a;
    if (this.stations.some((q) => q.door && Math.abs(q.y - y) < 1 && Math.hypot(q.x - x, q.z - z) < 1.3)) return;
    const at = a + w / 2 + 0.22;
    if (v) this.m("metal", "#22262b").box(at, y + 1.1, c + s * 0.03, 0.1, 0.16, 0.05);
    else this.m("metal", "#22262b").box(c + s * 0.03, y + 1.1, at, 0.05, 0.16, 0.1);
    this.rectV("light", "#e8503a", at, y + 1.2, c + s * 0.06, 0.04, 0.03, dir);
    this.stations.push({ kind: "toast", x, z, y, r: 1, label, text, icon, door: true });
  }
  /** Wooden door with a lite, or lift doors, on a wall. It is locked; `why` is what trying it tells you. */
  woodDoor(a: number, c: number, dir: Dir, w = 1, h = 2.15, y = 0, why = "Locked. You need a key card for this one.") {
    this.shut(a, c, dir, w, y, "Try the door", why, "🔒");
    this.art(9, a, y, c, w, h, dir);
    this.mark("door", a, c, dir, w, y);
  }
  lift(a: number, c: number, dir: Dir, y = 0, why = "Card access only. The floor you're on is the one for visitors.") {
    this.shut(a, c, dir, 1.3, y, "Call the elevator", why, "🛗");
    this.mark("lift", a, c, dir, 1.3, y);
    this.art(10, a, y, c, 1.3, 2.2, dir, "#4a4e53");
  }
  /** A light chair on legs. */
  chair(x: number, z: number, face: Dir, col = "#2b4a8b", y = 0, station = true, leg = "#8a9096", solid = true) {
    const fx = face === 2 ? 1 : face === 3 ? -1 : 0, fz = face === 0 ? 1 : face === 1 ? -1 : 0;
    P.chair(this, x, z, face, col, y, leg);
    if (solid) this.collide(x - 0.22, x + 0.22, y, y + 0.46, z - 0.22, z + 0.22);
    if (station) this.stations.push({ kind: "sit", x: x + fx * 0.3, z: z + fz * 0.3, y, r: 0.75, label: "Sit", yaw: FACE_YAW[face] });
  }
  /** Round table on a pedestal. */
  rtable(x: number, z: number, r = 0.55, h = 0.74, col = "#f2f0ea", y = 0) {
    this.cyl("plaster", col, x, y + h - 0.05, z, r, 0.05, r, 16, false);
    this.cyl("metal", "#5a5f66", x, y, z, 0.05, h - 0.05, 0.05, 6, false);
    this.cyl("metal", "#5a5f66", x, y, z, r * 0.55, 0.03, r * 0.55, 12, false);
    this.collide(x - r * 0.8, x + r * 0.8, y, y + h, z - r * 0.8, z + r * 0.8);
  }
  /** Cafe set: a round or square table with n chairs around it. */
  cafe(x: number, z: number, chairCol: string, top = "#f2f0ea", n = 4, sq = false) {
    if (sq) this.table(x, z, 0.95, 0.95, 0.74, top, "plaster");
    else this.rtable(x, z, 0.55, 0.74, top);
    const at: [number, number, Dir][] = [[-0.85, 0, 2], [0.85, 0, 3], [0, -0.85, 0], [0, 0.85, 1]];
    for (let i = 0; i < n; i++) this.chair(x + at[i][0], z + at[i][1], at[i][2], chairCol);
  }
  /** Upholstered lounge chair. */
  easy(x: number, z: number, face: Dir, col: string) {
    this.sofa(x, z, 0.85, face, col);
  }
  potted(x: number, z: number, s = 1, pot = "#d9d6d0", y = 0) {
    P.potted(this, x, z, s, pot, y);
  }
  /** Theatre seat row along x (seats face dir 0 or 1) or z (2 or 3), with one collider per run. */
  row(a0: number, a1: number, c: number, face: Dir, y: number, col: string, sp = 0.58, every = 1) {
    const n = Math.floor((a1 - a0) / sp);
    if (n < 1) return;
    const fx = face === 2 ? 1 : face === 3 ? -1 : 0, fz = face === 0 ? 1 : face === 1 ? -1 : 0;
    for (let i = 0; i < n; i++) {
      const a = a0 + ((i + 0.5) * (a1 - a0)) / n;
      const x = fz ? a : c, z = fz ? c : a;
      this.m("fabric", col).box(x, y + 0.34, z, fz ? sp * 0.84 : 0.46, 0.12, fz ? 0.46 : sp * 0.84);
      this.m("fabric", col, 0.82).box(x - fx * 0.24, y + 0.4, z - fz * 0.24, fz ? sp * 0.88 : 0.09, 0.52, fz ? 0.09 : sp * 0.88);
      this.m("metal", "#3a3d42").box(x + (fz ? sp * 0.46 : 0), y, z + (fz ? 0 : sp * 0.46), fz ? 0.05 : 0.4, 0.6, fz ? 0.4 : 0.05);
      if (i % every === 0) this.stations.push({ kind: "sit", x: x + fx * 0.34, z: z + fz * 0.34, y, r: 0.7, label: "Sit", yaw: FACE_YAW[face] });
    }
    if (fz) this.collide(a0, a1, y, y + 0.46, c - 0.22, c + 0.22);
    else this.collide(c - 0.22, c + 0.22, y, y + 0.46, a0, a1);
  }
  /** A small plaque by the door with a sentence or two about the building. */
  about(text: string, x = this.x0 < -4.5 ? -2.9 : 2.9, z = 0) {
    this.sign("About this place", "", "#ffffff", "#51606b", x, 1.45, z + 0.02, 0.95, 0);
    this.stations.push({ kind: "toast", x, z: z + 0.9, y: 0, r: 1.15, label: "About this place", text, icon: "🏛️" });
  }

  // ---- finish: bake light into vertex colors, merge per material ----
  /** Contact shadows under everything that stands on a floor, and along the foot of every wall. */
  private shadows() {
    const { x0, x1, d } = this;
    const solid = this.boxes.filter((o) => !o.ramp && o.y1 - o.y0 > 0.25 && o.x0 > x0 - 0.05 && o.x1 < x1 + 0.05 && o.z0 > -0.05 && o.z1 < d + 0.05);
    for (const o of solid) {
      const h = o.y1 - o.y0, w = o.x1 - o.x0, dd = o.z1 - o.z0, y = o.y0;
      // off the floor only on a top wide enough to hold the whole shadow (no shadow hanging in the air past a slab or wall top)
      const P = 0.42;
      if (y > 0.05 && !this.boxes.some((q) => q !== o && Math.abs(q.y1 - y) < 0.06 && q.x0 <= o.x0 - P && q.x1 >= o.x1 + P && q.z0 <= o.z0 - P && q.z1 >= o.z1 + P)) continue;
      if (h >= 1.9 && Math.min(w, dd) <= 0.6) {
        if (w >= dd) {
          this.aoFoot(o.x0, o.x1, o.z0, 1, y);
          this.aoFoot(o.x0, o.x1, o.z1, 0, y);
        } else {
          this.aoFoot(o.z0, o.z1, o.x0, 3, y);
          this.aoFoot(o.z0, o.z1, o.x1, 2, y);
        }
        continue;
      }
      if (w * dd > 30) continue;
      const m = Math.min(0.4, 0.15 + h * 0.15);
      this.decalH(0, o.x0 - m, o.z0 - m, o.x1 + m, o.z1 + m, y + 0.015);
    }
    // the outer walls of the ground floor
    this.aoFoot(x0, x1, 0, 0);
    this.aoFoot(x0, x1, d, 1);
    this.aoFoot(0, d, x0, 2);
    this.aoFoot(0, d, x1, 3);
  }
  finish(): THREE.Group {
    this.hangCeiling();
    this.shadows();
    const group = new THREE.Group();
    const { x0, x1, d, H, lights } = this;
    // lights by 4 m cell, so a big room with many lamps still bakes quickly
    const bins = new Map<number, Light[]>();
    const ck = (i: number, j: number) => i * 1000 + j;
    for (const L of lights)
      for (let i = Math.floor((L.x - L.r) / 4); i <= Math.floor((L.x + L.r) / 4); i++)
        for (let j = Math.floor((L.z - L.r) / 4); j <= Math.floor((L.z + L.r) / 4); j++) {
          const b = bins.get(ck(i, j));
          if (b) b.push(L);
          else bins.set(ck(i, j), [L]);
        }
    const none: Light[] = [];
    // boxes by 2 m cell for the occlusion pass
    const ob = new Map<number, LBox[]>();
    for (const o of this.boxes) {
      if (o.ramp || o.x1 - o.x0 > 40 || o.z1 - o.z0 > 40) continue;
      for (let i = Math.floor((o.x0 - 0.6) / 2); i <= Math.floor((o.x1 + 0.6) / 2); i++)
        for (let j = Math.floor((o.z0 - 0.6) / 2); j <= Math.floor((o.z1 + 0.6) / 2); j++) {
          const b = ob.get(ck(i, j));
          if (b) b.push(o);
          else ob.set(ck(i, j), [o]);
        }
    }
    const noBox: LBox[] = [];
    const out: Tint = [0, 0, 0];
    const shade = (x: number, y: number, z: number, nx: number, ny: number, nz: number) => {
      // unlit materials go through the same ACES/exposure as outdoors: keep the ambient base and the cap low enough
      // that pale floors and walls stay below white (0.6 base / 1.3 cap washed rooms out to a flat cream)
      // the ambient is a little lower than the lamps' pools so rooms have light and shade rather than one flat level
      const fy = y < -0.01 ? y + this.below : y; // height above the floor this point stands on
      let k = this.base * 0.9 + 0.1 * Math.max(0, Math.min(1, y / H));
      if (ny < -0.5) k = this.base * 0.9 + 0.1; // ceilings: evenly lit
      let r = k, g = k, b = k;
      for (const L of bins.get(ck(Math.floor(x / 4), Math.floor(z / 4))) ?? none) {
        const dx = x - L.x, dz = z - L.z, dy = Math.max(0, L.y - y);
        if (dx > L.r || dx < -L.r || dz > L.r || dz < -L.r) continue;
        const q = (dx * dx + dz * dz + dy * dy * 0.25) / (L.r * L.r);
        if (q >= 1) continue;
        let f = (1 - q) * (1 - q) * L.k * 1.2;
        if (L.sky) {
          // window light falls on what faces the window: floors, and walls turned toward it
          const len = Math.hypot(dx, dz) || 1, face = -(nx * dx + nz * dz) / len;
          f *= ny > 0.5 ? 1 : ny < -0.5 ? 0.1 : Math.max(0.15, face);
        } else f *= ny > 0.5 ? 1 : ny < -0.5 ? 0.15 : 0.7;
        const t = L.sky ? SKY : (L.t ?? this.tone);
        r += f * t[0];
        g += f * t[1];
        b += f * t[2];
      }
      // occlusion 1: toward the outer walls near the floor, and in the room corners
      const e = Math.min(x - x0, x1 - x, z, d - z);
      const low = 1 - Math.max(0, Math.min(1, fy / 2.2));
      let ao = 0.28 * Math.exp(-e / 0.8) * (0.4 + 0.6 * low);
      // occlusion 2: whatever stands close in front of this face (furniture on a floor, the floor under a cabinet
      // side, the wall behind a shelf, the corner where two partitions meet)
      const px = x + nx * 0.03, py = y + ny * 0.03, pz = z + nz * 0.03;
      let occ = 0;
      for (const o of ob.get(ck(Math.floor(x / 2), Math.floor(z / 2))) ?? noBox) {
        const cx = px < o.x0 ? o.x0 : px > o.x1 ? o.x1 : px, cy = py < o.y0 ? o.y0 : py > o.y1 ? o.y1 : py, cz = pz < o.z0 ? o.z0 : pz > o.z1 ? o.z1 : pz;
        const vx = cx - px, vy = cy - py, vz = cz - pz, dist = Math.hypot(vx, vy, vz);
        if (dist < 0.005 || dist > 0.55) continue;
        if ((vx * nx + vy * ny + vz * nz) / dist < -0.05) continue; // behind the face
        const w = 1 - dist / 0.55;
        occ += w * w * 0.6;
      }
      ao = 1 - (1 - ao) * (1 - Math.min(0.6, occ));
      // walls: a soft dark line along the floor and under the ceiling
      if (ny > -0.5 && ny < 0.5) ao = 1 - (1 - ao) * (1 - 0.24 * Math.exp(-Math.max(0, fy) / 0.3)) * (1 - 0.1 * Math.exp(-Math.max(0, H - y) / 0.3));
      if (ny > 0.5 && fy < 0.05) ao = 1 - (1 - ao) * 0.97;
      const m = 1 - ao;
      out[0] = Math.max(0.24, Math.min(1.15, r * m));
      out[1] = Math.max(0.24, Math.min(1.15, g * m));
      out[2] = Math.max(0.24, Math.min(1.15, b * m));
      return out;
    };
    for (const key of IMATS) {
      const g = this.g[key];
      if (!g.count) continue;
      if (!RAW.has(key)) {
        for (let i = 0; i < g.count; i++) {
          const k = shade(g.p[i * 3], g.p[i * 3 + 1], g.p[i * 3 + 2], g.n[i * 3], g.n[i * 3 + 1], g.n[i * 3 + 2]);
          g.c[i * 3] *= k[0];
          g.c[i * 3 + 1] *= k[1];
          g.c[i * 3 + 2] *= k[2];
        }
      }
      const mesh = new THREE.Mesh(g.build(), interiorMat(key));
      mesh.name = "int-" + key;
      mesh.matrixAutoUpdate = false;
      group.add(mesh);
    }
    if (this.signs.length) {
      const at = signAtlas(this.signs);
      const g = this.sg;
      g.groundFn = null;
      for (const q of this.signQ) {
        const h = q.w / at.aspect;
        const off = q.dir === 0 || q.dir === 2 ? 0.035 : -0.035;
        const t = at.uv(q.i);
        g.setCol("#ffffff");
        const A = q.cx - q.w / 2, B = q.cx + q.w / 2, y = q.y, c = q.cz + off;
        const uv = [t[0], t[1], t[2], t[1], t[2], t[3], t[0], t[3]];
        if (q.dir === 0) g.quad([A, y, c], [B, y, c], [B, y + h, c], [A, y + h, c], uv);
        else if (q.dir === 1) g.quad([B, y, c], [A, y, c], [A, y + h, c], [B, y + h, c], uv);
        else if (q.dir === 2) g.quad([c, y, B], [c, y, A], [c, y + h, A], [c, y + h, B], uv);
        else g.quad([c, y, A], [c, y, B], [c, y + h, B], [c, y + h, A], uv);
      }
      const mesh = new THREE.Mesh(g.build(), at.mat);
      mesh.name = "int-signs";
      mesh.matrixAutoUpdate = false;
      mesh.userData.ownMat = true;
      group.add(mesh);
    }
    return group;
  }
}

const STUDENTS = ["Priya", "Marcus", "Aisha", "Tom", "Lena", "Diego", "Mei", "Sam", "Noor", "Jake", "Ana", "Kofi", "Hana", "Ravi", "Zoe"];
const MAJORS = ["BME", "CS", "Nursing", "MechE", "Econ", "Biology", "Music", "Chemistry", "Physics", "Art History"];

export function student(b: Builder) {
  return `${STUDENTS[Math.floor(b.r() * STUDENTS.length)]} · ${MAJORS[Math.floor(b.r() * MAJORS.length)]}`;
}

