// Interior models for interiors.ts. Each interior is a "pocket": a room built in its own local frame (floor at y 0,
// front wall at z 0 with the entrance at x 0, the room running toward +z) that interiors.ts places at the building's
// own x, z but POCKET_Y up, so remote players inside share the building's footprint. Geometry is merged per material
// with baked light (ceiling light pools, wall AO), so a whole interior is ~10-14 draw calls of MeshBasicMaterial.
import * as THREE from "three";
import type { Building, XZ } from "./contracts";
import { Geo } from "./buildings-geo";
import { pointIn } from "./buildings-shape";
import { interiorMats, panelUV, signAtlas, type IMat, IMATS, type SignSpec } from "./interiors-tex";

export const POCKET_Y = 420; // under the net wire's y cap (500) so remote players inside sync too

export type Theme = "library" | "student" | "concert" | "gallery" | "lecture" | "chapel" | "dining" | "maker" | "gym" | "dorm" | "academic";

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
}

export interface NpcSpec { x: number; z: number; y: number; yaw: number; sit: boolean; seed: number; name: string }

export interface Interior {
  group: THREE.Group; // local geometry (interiors.ts positions and rotates it)
  boxes: LBox[];
  stations: Station[];
  npcs: NpcSpec[];
  exits: RoomExit[];
  x0: number;
  x1: number;
  d: number;
  H: number;
  theme: Theme;
  title: string;
  sub: string;
  dispose(): void;
}

interface Spec { H: number; maxW: number; maxD: number; minW: number; minD: number }
const SPEC: Record<Theme, Spec> = {
  library: { H: 6.5, maxW: 54, maxD: 44, minW: 22, minD: 24 },
  student: { H: 7, maxW: 48, maxD: 38, minW: 24, minD: 20 },
  concert: { H: 13, maxW: 38, maxD: 58, minW: 28, minD: 42 },
  gallery: { H: 9, maxW: 46, maxD: 38, minW: 20, minD: 18 },
  lecture: { H: 6.5, maxW: 26, maxD: 26, minW: 16, minD: 18 },
  chapel: { H: 11, maxW: 16, maxD: 32, minW: 12, minD: 22 },
  dining: { H: 5, maxW: 40, maxD: 30, minW: 18, minD: 16 },
  maker: { H: 5.5, maxW: 36, maxD: 28, minW: 16, minD: 14 },
  gym: { H: 9, maxW: 40, maxD: 30, minW: 26, minD: 20 },
  dorm: { H: 3.6, maxW: 24, maxD: 22, minW: 12, minD: 11 },
  academic: { H: 4.2, maxW: 42, maxD: 34, minW: 12, minD: 11 },
};

export function themeFor(b: Building): Theme {
  const n = (b.name ?? "").toLowerCase();
  switch (b.landmark) {
    case "ksl":
    case "allen":
      return "library";
    case "tink":
    case "thwing":
      return "student";
    case "severance":
      return "concert";
    case "pbl":
    case "cma":
      return "gallery";
    case "amasa":
      return "chapel";
    case "strosacker":
      return "lecture";
    case "leutner":
    case "fribley":
    case "wade":
      return "dining";
    case "sears":
      return "maker";
    case "veale":
      return "gym";
  }
  if (/library/.test(n)) return "library";
  if (/chapel|church/.test(n) || b.kind === "church") return "chapel";
  if (/auditorium|lecture|theater|theatre/.test(n)) return "lecture";
  if (/commons|dining|cafe|café/.test(n)) return "dining";
  if (/think|maker|machine shop/.test(n)) return "maker";
  if (/gym|athletic|recreation|fieldhouse|natatorium/.test(n)) return "gym";
  if (/museum|gallery|art/.test(n)) return "gallery";
  if (/student center|university center/.test(n)) return "student";
  if (b.kind === "dorm" || b.kind === "house" || /house|residence|village|dorm/.test(n)) return "dorm";
  return "academic";
}

// ------------------------------------------------------------------------------------------------
// Rect fitting: grow a rectangle from just inside the door until its edges leave the footprint.

export function fitRect(b: Building, ox: number, oz: number, yaw: number, theme: Theme): { x0: number; x1: number; d: number } {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const inside = (lx: number, lz: number) => pointIn(b.poly as XZ[], b.holes as XZ[][] | undefined, ox + lx * c + lz * s, oz - lx * s + lz * c);
  const frac = (ax: number, az: number, bx: number, bz: number) => {
    const n = Math.max(2, Math.ceil(Math.hypot(bx - ax, bz - az)));
    let k = 0;
    for (let i = 0; i <= n; i++) if (inside(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n)) k++;
    return k / (n + 1);
  };
  const S = SPEC[theme];
  let x0 = -1.5, x1 = 1.5, d = 2;
  const M = 0.6; // keep the room a little inside the outer walls
  for (let it = 0; it < 200; it++) {
    let grew = false;
    if (x1 - x0 < S.maxW && frac(x0 - 0.5 - M, 0.5, x0 - 0.5 - M, d) > 0.85) { x0 -= 0.5; grew = true; }
    if (x1 - x0 < S.maxW && frac(x1 + 0.5 + M, 0.5, x1 + 0.5 + M, d) > 0.85) { x1 += 0.5; grew = true; }
    if (d < S.maxD && frac(x0, d + 0.5 + M, x1, d + 0.5 + M) > 0.85) { d += 0.5; grew = true; }
    if (!grew) break;
  }
  // the pocket floats above the world, so small or odd footprints just get a roomy minimum
  let w = x1 - x0;
  if (w < S.minW) {
    const e = (S.minW - w) / 2;
    x0 -= e;
    x1 += e;
    w = S.minW;
  }
  if (d < S.minD) d = S.minD;
  // keep the door off the side walls
  if (x0 > -3) { x1 += -3 - x0; x0 = -3; }
  if (x1 < 3) { x0 -= 3 - x1; x1 = 3; }
  return { x0: Math.round(x0 * 2) / 2, x1: Math.round(x1 * 2) / 2, d: Math.round(d * 2) / 2 };
}

/** The room rectangle for a building: its own plan when it has one, else fitted to the footprint. */
export function rectFor(b: Building, ox: number, oz: number, yaw: number, theme: Theme) {
  return fitRect(b, ox, oz, yaw, theme);
}

// ------------------------------------------------------------------------------------------------
// Builder

type Dir = 0 | 1 | 2 | 3; // a vertical panel faces +z, -z, +x, -x
const FACE_YAW: Record<Dir, number> = { 0: Math.PI, 1: 0, 2: -Math.PI / 2, 3: Math.PI / 2 }; // sitter facing that way
interface Light { x: number; z: number; y: number; r: number; k: number }
const RAW = new Set<IMat>(["light", "window"]);

function rnd(seed: number) {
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

class Builder {
  g = {} as Record<IMat, Geo>;
  sg = new Geo();
  boxes: LBox[] = [];
  stations: Station[] = [];
  npcs: NpcSpec[] = [];
  exits: RoomExit[] = [{ door: 0, x: 0, z: 0, nx: 0, nz: 1, y: 0, w: 2.6 }];
  signs: SignSpec[] = [];
  signQ: { i: number; cx: number; y: number; cz: number; w: number; dir: Dir }[] = [];
  lights: Light[] = [];
  /** Optional two-tone wall: a darker band from the floor up to `h`, topped by a chair rail. */
  wain: { k: IMat; col: string; h: number } | null = null;
  r: () => number;
  constructor(public x0: number, public x1: number, public d: number, public H: number, seed: number) {
    for (const k of IMATS) this.g[k] = new Geo();
    this.r = rnd(seed);
  }
  get W() {
    return this.x1 - this.x0;
  }
  get cx() {
    return (this.x0 + this.x1) / 2;
  }
  m(k: IMat, col: string, mul = 1) {
    return this.g[k].setCol(col, mul);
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
    const g = this.m(k, col);
    const A = a - w / 2, B = a + w / 2;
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
    this.rectV("panel", "#ffffff", 0, 0, 0.02, 2.6, 2.8, 0, panelUV(15));
    this.box("metal", "#6d7680", 0, 2.8, 0.06, 2.9, 0.18, 0.12, false);
    this.sign("EXIT", "", "#ffffff", "#2e7d32", 0, 3.15, 0.03, 1.4, 0);
    this.m("carpet", "#4a4f57").box(0, 0, 1.0, 2.6, 0.015, 1.6);
    // welcome sign facing the door, hung from the ceiling
    const z = signZ;
    const w = Math.min(7, this.W * 0.5);
    const y = Math.min(this.H - 0.9, 3.4);
    this.sign(title, sub, fg, bg, 0, y, z, w, 1);
    this.sign(title, sub, fg, bg, 0, y, z + 0.06, w, 0);
    this.box("metal", "#2a2a2a", -w * 0.4, y + w / 8, z + 0.03, 0.03, this.H - y - w / 8, 0.03, false);
    this.box("metal", "#2a2a2a", w * 0.4, y + w / 8, z + 0.03, 0.03, this.H - y - w / 8, 0.03, false);
  }
  sign(text: string, sub: string, fg: string, bg: string, a: number, y: number, c: number, w: number, dir: Dir) {
    const i = this.signs.length;
    this.signs.push({ text, sub: sub || undefined, fg, bg });
    this.signQ.push({ i, cx: a, y, cz: c, w, dir });
  }
  /** Picture / board from the panel atlas on a wall plane. */
  panel(cell: number, a: number, y: number, c: number, w: number, h: number, dir: Dir, frame = "#2a2a2a") {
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
    const n = Math.max(1, Math.floor((a1 - a0) / sp));
    const off = dir === 0 || dir === 2 ? 0.02 : -0.02;
    for (let i = 0; i < n; i++) {
      const a = a0 + ((i + 0.5) * (a1 - a0)) / n;
      this.rectV("window", "#ffffff", a, y, c + off, w, h, dir, cell ? [0.502, 0, 1, 1] : [0, 0, 0.498, 1]);
      // sill
      if (dir < 2) this.m("plaster", "#e4e0d8").box(a, y - 0.08, c + off * 4, w + 0.2, 0.08, 0.16);
      else this.m("plaster", "#e4e0d8").box(c + off * 4, y - 0.08, a, 0.16, 0.08, w + 0.2);
    }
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
    this.m(k, col).box(x, h - 0.05, z, w, 0.05, d);
    const lx = w / 2 - 0.06, lz = d / 2 - 0.06;
    for (const [a, b] of [[-lx, -lz], [lx, -lz], [-lx, lz], [lx, lz]]) this.m("metal", "#5a5f66").box(x + a, 0, z + b, 0.05, h - 0.05, 0.05);
    this.collide(x - w / 2, x + w / 2, 0, h, z - d / 2, z + d / 2);
  }
  /** Bookshelf run along x (books on both faces), centered at (x, z). */
  shelfX(x: number, z: number, len: number, h = 2.2, two = true) {
    this.box("furn", "#6b4a32", x, 0, z, len, h, 0.6);
    this.rectV("books", "#ffffff", x, 0.05, z + 0.305, len - 0.1, h - 0.15, 0, [0, 0, len, 1]);
    if (two) this.rectV("books", "#ffffff", x, 0.05, z - 0.305, len - 0.1, h - 0.15, 1, [0, 0, len, 1]);
  }
  shelfZ(x: number, z: number, len: number, h: number, dir: 2 | 3) {
    this.box("furn", "#6b4a32", x, 0, z, 0.6, h, len);
    this.rectV("books", "#ffffff", z, 0.05, x + (dir === 2 ? 0.305 : -0.305), len - 0.1, h - 0.15, dir, [0, 0, len, 1]);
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
  plant(x: number, z: number, s = 1) {
    this.box("plaster", "#8a6a4a", x, 0, z, 0.5 * s, 0.5 * s, 0.5 * s);
    this.m("fabric", "#3f7a3a").box(x, 0.5 * s, z, 0.7 * s, 0.6 * s, 0.7 * s);
    this.m("fabric", "#4f8f45").box(x, 1.1 * s, z, 0.45 * s, 0.4 * s, 0.45 * s);
  }
  /** Partition along x at z, from xa to xb, both faces, with doorway gaps [center, width]. */
  partX(z: number, xa: number, xb: number, gaps: [number, number][], col = "#ecebe6", k: IMat = "plaster", h = this.H) {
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
    for (const [c, w] of gaps) if (h > 2.5) this.m(k, col).box(c, 2.4, z, w, h - 2.4, 0.2); // header over the doorway
    for (const [c, w] of gaps) if (h > 2.5) this.collide(c - w / 2, c + w / 2, 2.4, h, z - 0.1, z + 0.1);
    if (this.wain) for (const [c, w] of gaps) if (h > 2.5 && w < 3.2) this.frame(c, w, z, true);
  }
  partZ(x: number, za: number, zb: number, gaps: [number, number][], col = "#ecebe6", k: IMat = "plaster", h = this.H) {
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

  // ---- finish: bake light into vertex colors, merge per material ----
  finish(): THREE.Group {
    const mats = interiorMats();
    const group = new THREE.Group();
    const { x0, x1, d, H, lights } = this;
    const shade = (x: number, y: number, z: number, ny: number) => {
      // unlit materials go through the same ACES/exposure as outdoors: keep the ambient base and the cap low enough
      // that pale floors and walls stay below white (0.6 base / 1.3 cap washed rooms out to a flat cream)
      let k = 0.5 + 0.08 * Math.min(1, y / H);
      if (ny < -0.5) k = 0.6; // ceilings: evenly lit
      for (const L of lights) {
        const dx = x - L.x, dz = z - L.z, dy = Math.max(0, L.y - y);
        if (dx > L.r || dx < -L.r || dz > L.r || dz < -L.r) continue;
        const r2 = L.r * L.r;
        const q = (dx * dx + dz * dz + dy * dy * 0.25) / r2;
        if (q >= 1) continue;
        const f = (1 - q) * (1 - q);
        k += L.k * f * (ny > 0.5 ? 1 : ny < -0.5 ? 0.15 : 0.7);
      }
      // ambient occlusion: darker toward the outer walls near the floor, and in corners
      const e = Math.min(x - x0, x1 - x, z, d - z);
      const low = 1 - Math.min(1, y / 2.2);
      k *= 1 - 0.28 * Math.exp(-e / 0.8) * (0.4 + 0.6 * low);
      if (ny > 0.5 && y < 0.05) k *= 0.97;
      return Math.max(0.26, Math.min(1.1, k));
    };
    for (const key of IMATS) {
      const g = this.g[key];
      if (!g.count) continue;
      if (!RAW.has(key)) {
        for (let i = 0; i < g.count; i++) {
          const k = shade(g.p[i * 3], g.p[i * 3 + 1], g.p[i * 3 + 2], g.n[i * 3 + 1]);
          g.c[i * 3] *= k;
          g.c[i * 3 + 1] *= k;
          g.c[i * 3 + 2] *= k;
        }
      }
      const mesh = new THREE.Mesh(g.build(), mats[key]);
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

// ------------------------------------------------------------------------------------------------
// Themes. Entrance at (0, 0) facing +z (the room); the player arrives at (0, 1.6).

const STUDENTS = ["Priya", "Marcus", "Aisha", "Tom", "Lena", "Diego", "Mei", "Sam", "Noor", "Jake", "Ana", "Kofi", "Hana", "Ravi", "Zoe"];
const MAJORS = ["BME", "CS", "Nursing", "MechE", "Econ", "Biology", "Music", "Chemistry", "Physics", "Art History"];

function student(b: Builder) {
  return `${STUDENTS[Math.floor(b.r() * STUDENTS.length)]} · ${MAJORS[Math.floor(b.r() * MAJORS.length)]}`;
}

function library(b: Builder, name: string, ksl: boolean) {
  const { x0, x1, d } = b;
  b.shell("carpet", "#7d8aa0", "plaster", "#efe9df");
  b.rectH("wood", "#c89a66", -4, 0, 4, 6.5, 0.003); // wood entry floor
  b.lightGrid(4.5, 5.5, 0.5);
  b.entrance(name, ksl ? "Kelvin Smith Library · Case Western Reserve" : "Library", "#ffffff", "#0a304e");
  b.windows(2, d - 2, x0, 2, 1.0, 3.6, 2.2, 4);
  b.windows(2, d - 2, x1, 3, 1.0, 3.6, 2.2, 4);
  // coffee counter (left of the door) with barista and menu board
  const cx = Math.max(x0 + 3.5, -6.5);
  b.box("furn", "#5b3a26", cx, 0, 3.6, 4.4, 1.05, 0.8);
  b.box("marble", "#ffffff", cx, 1.05, 3.6, 4.6, 0.06, 0.95, false);
  b.box("metal", "#c0c4c8", cx - 1.2, 1.11, 3.45, 0.7, 0.55, 0.5, false); // espresso machine
  b.box("metal", "#30343a", cx + 0.9, 1.11, 3.45, 0.35, 0.4, 0.35, false);
  b.box("light", "#ffd9a0", cx + 1.6, 1.11, 3.5, 0.5, 0.35, 0.4, false); // pastry case
  b.panel(12, cx, 1.6, 0, 2.2, 2.2, 0, "#1d1d1f");
  b.sign(ksl ? "Kelvin's Coffee" : "Library Café", "", "#f2c14e", "#1d1d1f", cx, 3.9, 0.03, 3.2, 0);
  b.npc(cx, 2.6, 0, "Barista · Kelvin's Coffee", false, 0);
  b.stations.push({ kind: "coffee", x: cx, z: 4.6, y: 0, r: 1.9, label: "Order coffee" });
  b.light(cx, 3.6, 4, 0.35, false);
  // circulation desk (right of the door)
  const dx = Math.min(x1 - 3.5, 6.5);
  b.box("furn", "#7a5236", dx, 0, 3.6, 4.4, 1.05, 0.8);
  b.box("wood", "#d8b07a", dx, 1.05, 3.6, 4.6, 0.06, 0.95, false);
  b.box("metal", "#202326", dx - 0.8, 1.11, 3.5, 0.5, 0.35, 0.05, false); // monitor
  b.box("metal", "#202326", dx + 0.9, 1.11, 3.5, 0.5, 0.35, 0.05, false);
  b.sign("Circulation · Ask Us", "", "#ffffff", "#0a304e", dx, 2.6, 0.03, 3.2, 0);
  b.npc(dx, 2.6, 0, "Librarian", false, 0, ["Shh... just kidding. Finals week is loud.", "The 2nd floor quiet zone is actually quiet.", "Need a study room? Book it online!", "Return your books before break!"]);
  // study tables with green lamps
  const tz0 = 7, tz1 = Math.max(tz0 + 4, Math.min(d * 0.45, 16));
  for (let z = tz0 + 1.4; z < tz1 - 0.8; z += 3.2)
    for (let x = x0 + 3; x < x1 - 2.5; x += 4.2) {
      if (Math.abs(x) < 1.8) continue;
      b.table(x, z, 2.6, 1.2, 0.76, "#a0703f", "wood");
      b.box("metal", "#2f6b3a", x - 0.6, 0.76, z, 0.32, 0.18, 0.18, false);
      b.box("light", "#fff2c4", x - 0.6, 0.94, z, 0.34, 0.05, 0.2, false);
      b.box("metal", "#2f6b3a", x + 0.6, 0.76, z, 0.32, 0.18, 0.18, false);
      b.box("light", "#fff2c4", x + 0.6, 0.94, z, 0.34, 0.05, 0.2, false);
      b.light(x, z, 2.2, 0.25, false, 1.2);
      for (const ox of [-0.7, 0.7]) {
        b.seat(x + ox, z - 0.95, 0, 0, "#6b4a32", "furn");
        b.seat(x + ox, z + 0.95, 1, 0, "#6b4a32", "furn");
      }
      if (b.r() < 0.35) b.npc(x + (b.r() < 0.5 ? -0.7 : 0.7), z - 0.95 + 0.36, 0, student(b), true, 0, ["Three exams this week. Send help.", "Have you tried the 3rd floor? Best views.", "I've been here since 9 AM..."]);
      if (b.r() < 0.4) b.box("plaster", ["#c03030", "#2a5ab8", "#f2c14e"][Math.floor(b.r() * 3)], x + 0.3, 0.76, z + 0.2, 0.3, 0.05, 0.22, false); // a book
    }
  // stacks: rows of shelves left and right of a central aisle
  for (let z = tz1 + 1; z < d - 1.5; z += 2.6) {
    const la = x0 + 1.2, lb = -1.8, ra = 1.8, rb = x1 - 1.2;
    if (lb - la > 1.5) b.shelfX((la + lb) / 2, z, lb - la);
    if (rb - ra > 1.5) b.shelfX((ra + rb) / 2, z, rb - ra);
  }
  b.sign("Stacks · A–Z", "", "#ffffff", "#5a3d28", 0, 2.9, tz1 + 0.2, 2.8, 1);
  b.plant(x0 + 1, 1, 1.2);
  b.plant(x1 - 1, 1, 1.2);
  // reading banners
  b.panel(14, 9, 1.2, x0, 1.6, 1.6, 2);
}

function studentCenter(b: Builder, name: string) {
  const { x0, x1, d, H } = b;
  b.shell("marble", "#efe8dc", "plaster", "#f4f1ea");
  b.lightGrid(5, 6.5, 0.45);
  b.entrance(name, "Student center · Food court · Lounge", "#ffffff", "#7a1f2f");
  b.windows(1.5, d - 1.5, x0, 2, 0.6, H - 1.6, 2.6, 3.2);
  b.windows(1.5, d - 1.5, x1, 3, 0.6, H - 1.6, 2.6, 3.2);
  // food court along the back wall
  const stalls = [
    { n: "Grill", c: "#b84a2a" },
    { n: "Bowls", c: "#2f8a4a" },
    { n: "Melt", c: "#e6b422" },
    { n: "Global", c: "#1f4fa8" },
  ];
  const sw = Math.min(8, (b.W - 2) / stalls.length);
  stalls.forEach((s, i) => {
    const x = b.cx + (i - (stalls.length - 1) / 2) * sw;
    b.box("furn", s.c, x, 0, d - 2.6, sw - 1.2, 1.0, 0.8);
    b.box("marble", "#ffffff", x, 1.0, d - 2.6, sw - 1.0, 0.06, 0.95, false);
    b.box("light", "#ffe7b8", x, 1.06, d - 2.55, sw - 2, 0.3, 0.5, false); // food glass
    b.panel(12, x, 2.3, d, Math.min(2.6, sw - 2), Math.min(2.6, sw - 2), 1, "#111");
    b.sign(s.n, "", "#ffffff", s.c, x, 4.4, d - 0.03, sw - 1.6, 1);
    b.npc(x, d - 1.6, 1, `Cook · ${s.n}`, false, 0);
    b.light(x, d - 3, 3.5, 0.3, false);
    b.stations.push({ kind: "toast", x, z: d - 3.6, y: 0, r: 1.6, label: "Order food", text: s.n === "Melt" ? "Grilled cheese acquired. Worth it." : s.n === "Bowls" ? "A rice bowl, extra sauce." : s.n === "Grill" ? "Burger and fries. Classic." : "Pad thai, the good stuff.", icon: "🍽️" });
  });
  // seating: tables with chairs in the middle
  for (let z = 7; z < d - 5; z += 3.2)
    for (let x = b.cx - b.W / 2 + 7; x < x1 - 2.5; x += 3.6) {
      if (Math.abs(x) < 1.6) continue;
      b.table(x, z, 1.2, 1.2, 0.75, "#e8e2d6", "plaster");
      b.seat(x - 0.9, z, 2, 0, "#2b4a8b", "plaster");
      b.seat(x + 0.9, z, 3, 0, "#2b4a8b", "plaster");
      if (b.r() < 0.22) b.npc(x - 0.9 + 0.36, z, 2, student(b), true, 0, ["Tink at noon is chaos.", "The Melt line is worth it.", "I'm meeting my lab group here.", "Have you been to the rooftop?"]);
    }
  // lounge on the left: rug, sofas, TV
  const lx = x0 + 3.5;
  b.m("carpet", "#8c5a7a").box(lx, 0, d * 0.4, 5, 0.015, 7);
  b.sofa(lx - 1.6, d * 0.4, 5, 2, "#3d5a80");
  b.sofa(lx + 1.6, d * 0.4 + 2.6, 2.4, 3, "#c06040");
  b.table(lx, d * 0.4, 1.2, 2, 0.4, "#5a3d28", "wood");
  b.panel(3, d * 0.4, 1.6, x0, 2.6, 1.6, 2, "#111");
  b.stations.push({ kind: "toast", x: lx, z: d * 0.4 - 2.6, y: 0, r: 1.5, label: "Watch TV", text: "Spartans up by 7 in the 4th!", icon: "📺" });
  b.plant(x1 - 1, 1, 1.3);
  b.plant(x0 + 1, 1, 1.3);
  b.plant(x1 - 1, d - 4.5, 1.3);
}

function concert(b: Builder, name: string) {
  const { x0, x1, d, H } = b;
  const fz = 8; // foyer depth
  b.shell("wood", "#b07a48", "plaster", "#efe2c8", "ceiling", "#f3e6c8");
  b.rectH("marble", "#f4eee2", x0, 0, x1, fz, 0.004);
  b.entrance(name, "Home of The Cleveland Orchestra", "#f2d488", "#3a1020");
  // foyer: columns, chandeliers, usher
  for (const x of [x0 + 3, x0 + 7, x1 - 7, x1 - 3]) {
    b.box("marble", "#f6f0e2", x, 0, fz / 2, 0.9, H, 0.9);
    b.box("marble", "#e4d6b8", x, 0, fz / 2, 1.2, 0.4, 1.2, false);
    b.box("marble", "#e4d6b8", x, H - 0.5, fz / 2, 1.2, 0.5, 1.2, false);
  }
  const chand = (x: number, z: number, y: number, s: number) => {
    b.box("metal", "#c9a227", x, y, z, 0.05, H - y, 0.05, false);
    b.box("metal", "#c9a227", x, y - 0.25 * s, z, 1.6 * s, 0.25 * s, 1.6 * s, false);
    b.box("light", "#fff1c8", x, y - 0.7 * s, z, 1.2 * s, 0.45 * s, 1.2 * s, false);
    b.box("light", "#fff1c8", x, y - 1.0 * s, z, 0.6 * s, 0.3 * s, 0.6 * s, false);
    b.light(x, z, 7 * s, 0.5, false, y - 0.8 * s);
  };
  chand(0, fz / 2, Math.min(H - 1, 6), 0.9);
  b.m("carpet", "#7a1f2f").box(0, 0, fz / 2, 3, 0.015, fz - 1);
  b.npc(2.4, 4.6, 3, "Usher", false, 0, ["Programs are on the table. Enjoy the show!", "Tonight: Beethoven's Ninth.", "Please silence your phones.", "The organ has 6,025 pipes."]);
  // partition into the hall, two doorways
  const g1 = Math.max(x0 + 2, -b.W / 4), g2 = Math.min(x1 - 2, b.W / 4);
  b.partX(fz, x0, x1, [[g1, 2.4], [g2, 2.4], [0, 2.4]], "#e8d8b8", "plaster");
  b.sign(name, "", "#f2d488", "#3a1020", 0, 3.0, fz - 0.1, 5, 1);
  // stage at the back
  const sz = d - 9;
  b.box("wood", "#8a5a30", b.cx, 0, (sz + d) / 2, b.W - 2, 1.1, d - sz);
  b.m("wood", "#6a4020").box(b.cx, 0, sz + 0.02, b.W - 2, 1.1, 0.04);
  b.stations.push({ kind: "toast", x: 0, z: sz - 1, y: 0, r: 2, label: "Applaud", text: "Bravo! The orchestra takes a bow.", icon: "👏" });
  // organ pipes and back wall panels
  for (let i = 0; i < 31; i++) {
    const x = b.cx + (i - 15) * 0.55;
    const h = 3 + (15 - Math.abs(i - 15)) * 0.35;
    b.box("metal", "#e6d9a6", x, 4.5, d - 0.5, 0.36, h, 0.36, false);
  }
  b.box("wood", "#5a3418", b.cx, 4.2, d - 0.35, 18, 0.3, 0.6, false);
  // musicians on stage (chairs + stands + piano)
  for (let row = 0; row < 3; row++)
    for (let i = -4; i <= 4; i++) {
      const x = i * 1.6 + (row % 2) * 0.8, z = sz + 2 + row * 1.9;
      if (Math.abs(x) > b.W / 2 - 2) continue;
      b.seat(x, z, 1, 1.1, "#222", "furn", false, false);
      b.box("metal", "#333", x, 1.1, z - 0.7, 0.04, 1.1, 0.04, false);
      b.box("metal", "#222", x, 2.15, z - 0.7, 0.5, 0.35, 0.03, false);
      if ((i + row) % 3 === 0) b.npc(x, z - 0.36, 1, "Musician", true, 1.1);
    }
  b.box("furn", "#111", b.cx - 6, 1.1, sz + 1.6, 1.5, 1.0, 2.0, false);
  b.light(b.cx, sz + 4, 9, 0.6, false, H);
  // audience: flat orchestra rows near the stage, then the back rows on tiers rising toward the foyer; steps up
  // from the foyer doorways reach the top tier, and the tiers step back down toward the stage.
  const rows: { z: number; y: number }[] = [];
  for (let z = sz - 2.2; z > fz + 3.4; z -= 1.05) rows.push({ z, y: 0 });
  const nT = Math.min(5, Math.max(0, rows.length - 6));
  for (let k = 1; k <= nT; k++) {
    const r = rows[rows.length - nT + k - 1];
    r.y = Math.round(0.3 * k * 100) / 100;
    const zs = fz + 0.1 + (k - 1) * 0.45, ze = r.z + 0.6;
    b.box("wood", "#9a6838", b.cx, r.y - 0.3, (zs + ze) / 2, b.W, 0.3, ze - zs);
    b.m("carpet", "#5a1622").box(b.cx, r.y - 0.3, ze, b.W, 0.3, 0.02);
  }
  for (const r of rows) {
    for (let x = x0 + 2.4; x < x1 - 2.2; x += 0.6) {
      if (Math.abs(x) < 0.9) continue; // center aisle
      b.seat(x, r.z, 0, r.y, "#9b2335", "fabric", true, false);
    }
    // one collider per row half (seat height) so the rows are steppable
    b.collide(x0 + 2.1, -0.9, r.y, r.y + 0.45, r.z - 0.25, r.z + 0.25);
    b.collide(0.9, x1 - 2.1, r.y, r.y + 0.45, r.z - 0.25, r.z + 0.25);
    if (b.r() < 0.5) {
      const x = x0 + 2.4 + Math.floor(b.r() * ((b.W - 5) / 0.6)) * 0.6;
      if (Math.abs(x) >= 0.9) b.npc(x, r.z + 0.36, 0, "Concertgoer", true, r.y);
    }
  }
  // side walls: boxes / panels and sconces
  b.windows(fz + 3, sz - 1, x0, 2, 5, 4.5, 1.6, 5, 1);
  b.windows(fz + 3, sz - 1, x1, 3, 5, 4.5, 1.6, 5, 1);
  chand(0, (fz + sz) / 2, H - 2.5, 1.4);
  chand(-b.W / 4, (fz + sz) / 2 - 6, H - 2.5, 1);
  chand(b.W / 4, (fz + sz) / 2 - 6, H - 2.5, 1);
  for (let zz = fz + 3; zz < d - 2; zz += 6) {
    b.light(x0 + 0.6, zz, 3.5, 0.35, false, 3.5);
    b.light(x1 - 0.6, zz, 3.5, 0.35, false, 3.5);
    b.box("light", "#ffe2a0", x0 + 0.15, 3.3, zz, 0.2, 0.4, 0.3, false);
    b.box("light", "#ffe2a0", x1 - 0.15, 3.3, zz, 0.2, 0.4, 0.3, false);
  }
}

function gallery(b: Builder, name: string, pbl: boolean) {
  const { x0, x1, d, H } = b;
  b.shell(pbl ? "wood" : "marble", pbl ? "#d0a070" : "#f2eee6", "plaster", "#fbfbf8");
  b.lightGrid(6, 7, 0.4);
  b.entrance(name, pbl ? "Weatherhead School of Management · Frank Gehry" : "Free and open to all", "#ffffff", pbl ? "#2a2a2a" : "#1a1a1a");
  // art on the walls
  let cell = 4;
  const hang = (a0: number, a1: number, c: number, dir: 0 | 1 | 2 | 3) => {
    for (let a = a0 + 2.5; a < a1 - 1.5; a += 4.2) {
      const s = 1.6 + b.r() * 0.8;
      b.panel(cell, a, 1.5, c, s, s, dir, b.r() < 0.5 ? "#b8913a" : "#202020");
      cell = cell === 11 ? 4 : cell + 1;
      b.light(dir < 2 ? a : c + (dir === 2 ? 1.5 : -1.5), dir < 2 ? c + (dir === 0 ? 1.5 : -1.5) : a, 2.6, 0.35, false, 3.2);
    }
  };
  hang(1, d - 1, x0, 2);
  hang(1, d - 1, x1, 3);
  hang(x0 + 1, x1 - 1, d, 1);
  // free-standing walls with more art
  if (b.W > 22) {
    for (const x of [b.cx - b.W / 4, b.cx + b.W / 4]) {
      b.box("plaster", "#f4f4f0", x, 0, d * 0.6, 5, 3.6, 0.3);
      b.panel(cell, x, 1.3, d * 0.6 - 0.15, 2, 2, 1);
      cell = cell === 11 ? 4 : cell + 1;
      b.panel(cell, x, 1.3, d * 0.6 + 0.15, 2, 2, 0);
      cell = cell === 11 ? 4 : cell + 1;
    }
  }
  // sculptures on pedestals
  for (let i = 0; i < 5; i++) {
    const x = b.cx + (b.r() - 0.5) * (b.W - 8), z = 7 + b.r() * (d - 12);
    if (Math.abs(x) < 2) continue;
    b.box("plaster", "#ffffff", x, 0, z, 0.9, 1.0, 0.9);
    const col = ["#c9a227", "#3a3a3a", "#b04a2a", "#8aa0b0"][i % 4];
    b.m("metal", col).box(x, 1.0, z, 0.35, 0.9, 0.35, b.r());
    b.m("metal", col).box(x, 1.6, z, 0.6, 0.25, 0.2, b.r() * 3);
    b.light(x, z, 2, 0.3, false, 3);
  }
  // benches
  for (let z = 6; z < d - 4; z += 7) {
    b.box("wood", "#6b4a32", b.cx, 0, z, 3, 0.45, 0.7);
    for (const o of [-1, 0, 1]) b.stations.push({ kind: "sit", x: b.cx + o, z: z - 0.7, y: 0, r: 0.8, label: "Sit", yaw: FACE_YAW[1] });
  }
  if (pbl) {
    // Gehry steel ribbons sweeping under the skylight
    for (let i = 0; i < 9; i++) {
      const z = 3 + (i * (d - 6)) / 8;
      const g = b.m("metal", i % 2 ? "#d8dde2" : "#c4cad0");
      const m = new THREE.Matrix4().compose(new THREE.Vector3(b.cx + Math.sin(i * 0.9) * 3, H - 1.6 - Math.cos(i * 0.7) * 0.8, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.5 * Math.sin(i), 0.3 * i, 0.4 * Math.cos(i * 1.3))), new THREE.Vector3(b.W * 0.7, 0.08, 2.6));
      g.add(new THREE.BoxGeometry(1, 1, 1), m);
    }
    b.stations.push({ kind: "toast", x: 0, z: d / 2, y: 0, r: 3, label: "Look up", text: "Gehry's steel ribbons ripple overhead.", icon: "🏛️" });
    b.npc(x1 - 3, 5, 3, "Weatherhead student", false, 0, ["Case study due at 9. Again.", "Gehry designed this. The roof is wild.", "The atrium echoes. Whisper!"]);
  } else {
    b.stations.push({ kind: "use", x: 0, z: d * 0.45, y: 0, r: 4, label: "Take photo", place: "cma" });
    b.npc(x1 - 3, 5, 3, "Docent", false, 0, ["Admission is free. Always has been.", "The armor court is to your left.", "No flash photography, please!"]);
  }
}

function lecture(b: Builder, name: string) {
  const { x0, x1, d, H } = b;
  b.wain = { k: "wood", col: "#8a6a4a", h: 1.0 };
  b.shell("carpet", "#6a4a52", "plaster", "#ece6dc");
  b.lightGrid(4.5, 5, 0.45);
  // front: screen above the door, boards either side, lectern
  b.rectV("panel", "#ffffff", 0, 3.0, 0.03, 5.6, 3.15, 0, panelUV(2));
  b.box("metal", "#202020", 0, 2.92, 0.05, 5.8, 0.08, 0.1, false);
  b.rectV("panel", "#ffffff", 0, 0, 0.02, 2.6, 2.8, 0, panelUV(15));
  b.sign("EXIT", "", "#ffffff", "#2e7d32", 0, 2.82, 0.03, 0.9, 0);
  for (const s of [-1, 1]) b.panel(s < 0 ? 1 : 0, s * Math.min(6.5, b.W / 2 - 3), 1.0, 0, 4, 2.2, 0, "#7a5a3a");
  b.box("wood", "#6b4a32", 3.4, 0, 3.0, 0.9, 1.15, 0.7);
  b.box("metal", "#111", 3.4, 1.15, 3.0, 0.4, 0.02, 0.3, false);
  b.npc(3.4, 2.4, 0, "Professor", false, 0, ["...and that's why entropy always wins.", "Office hours are Tuesday at 4.", "This will be on the exam. Probably.", "Any questions? No? Great."]);
  b.sign(name, "Lecture hall", "#ffffff", "#0a304e", -Math.min(6.5, b.W / 2 - 3), 3.6, 0.03, 4, 0);
  b.m("carpet", "#4a4f57").box(0, 0, 1.0, 2.6, 0.015, 1.6);
  // tiers rising toward the back, seats face the front (-z)
  let y = 0;
  const nr = Math.max(1, Math.floor((d - 1 - 5.2) / 1.1) + 1);
  const rise = Math.min(0.3, Math.round(((H - 3.6) / nr) * 20) / 20);
  for (let z = 5.2, i = 0; z < d - 1; z += 1.1, i++) {
    y = Math.round(i * rise * 100) / 100;
    if (y > 0) {
      b.box("carpet", "#5a3e46", b.cx, 0, (z - 0.55 + d) / 2, b.W, y, d - (z - 0.55));
      b.m("wood", "#8a6a4a").box(b.cx, y - 0.02, z - 0.55, b.W, 0.02, 0.05);
    }
    // long desk in front of the seats
    b.box("wood", "#a07a52", -b.W / 4 - 0.6, y, z - 0.42, b.W / 2 - 3, 0.75, 0.32);
    b.box("wood", "#a07a52", b.W / 4 + 0.6, y, z - 0.42, b.W / 2 - 3, 0.75, 0.32);
    for (let x = x0 + 1.6; x < x1 - 1.5; x += 0.65) {
      if (Math.abs(x) < 1.2) continue;
      b.seat(x, z, 1, y, "#2b4a8b", "fabric", true, false);
    }
    b.collide(x0 + 1.3, -1.2, y, y + 0.45, z - 0.25, z + 0.25);
    b.collide(1.2, x1 - 1.3, y, y + 0.45, z - 0.25, z + 0.25);
    if (b.r() < 0.55) {
      const x = x0 + 1.6 + Math.floor(b.r() * ((b.W - 3.2) / 0.65)) * 0.65;
      if (Math.abs(x) >= 1.2) b.npc(x, z - 0.36, 1, student(b), true, y, ["Is this seat taken?", "Did you do the reading?", "I can't believe it's only week 3."]);
    }
  }
  b.windows(4, d - 1.5, x0, 2, 1.6 + y, Math.max(1.2, H - y - 2.4), 1.6, 3.5);
  b.windows(4, d - 1.5, x1, 3, 1.6 + y, Math.max(1.2, H - y - 2.4), 1.6, 3.5);
}

function chapel(b: Builder, name: string) {
  const { x0, x1, d, H } = b;
  b.shell("marble", "#d8cfc0", "plaster", "#e8dcc8", "ceiling", "#d8c6a8");
  b.entrance(name, "Amasa Stone Chapel · 1911", "#f2d488", "#3a2a18");
  b.windows(3, d - 3, x0, 2, 2.2, H - 4, 1.4, 3.4, 1);
  b.windows(3, d - 3, x1, 3, 2.2, H - 4, 1.4, 3.4, 1);
  b.rectV("window", "#ffffff", 0, 3, d - 0.02, 3.2, H - 4.5, 1, [0.502, 0, 1, 1]);
  // ribs
  for (let z = 2; z < d; z += 3.4) {
    b.box("wood", "#5a3a20", b.cx, H - 0.5, z, b.W, 0.5, 0.35, false);
    b.box("wood", "#5a3a20", x0 + 0.2, 0, z, 0.4, H, 0.4, false);
    b.box("wood", "#5a3a20", x1 - 0.2, 0, z, 0.4, H, 0.4, false);
    b.light(b.cx, z, 5, 0.3, false, H - 3);
    b.box("light", "#ffe2a0", b.cx, H - 3.4, z, 0.5, 0.6, 0.5, false);
    b.box("metal", "#2a2a2a", b.cx, H - 2.8, z, 0.03, 2.3, 0.03, false);
  }
  b.m("carpet", "#7a1f2f").box(0, 0, d / 2, 1.8, 0.015, d - 2);
  // pews facing the altar (+z)
  for (let z = 4; z < d - 6; z += 1.3)
    for (const s of [-1, 1]) {
      const len = b.W / 2 - 2.2, x = s * (1.3 + len / 2);
      b.box("wood", "#6b4528", x, 0, z, len, 0.45, 0.5);
      b.m("wood", "#5b3a20").box(x, 0.45, z - 0.25, len, 0.55, 0.08);
      for (let o = -len / 2 + 0.4; o < len / 2; o += 0.7) b.stations.push({ kind: "sit", x: x + o, z: z + 0.36, y: 0, r: 0.6, label: "Sit", yaw: Math.PI });
    }
  // altar
  b.box("marble", "#efe6d6", b.cx, 0, d - 3, b.W - 2, 0.45, 6);
  b.box("marble", "#ffffff", 0, 0.45, d - 3, 2.4, 1.0, 1);
  b.box("light", "#fff1c8", -1, 1.45, d - 3, 0.06, 0.4, 0.06, false);
  b.box("light", "#fff1c8", 1, 1.45, d - 3, 0.06, 0.4, 0.06, false);
  b.light(0, d - 3, 4, 0.5, false, 2);
  b.stations.push({ kind: "toast", x: 0, z: d - 7, y: 0, r: 2, label: "Reflect", text: "A quiet moment. The stained glass glows.", icon: "🕯️" });
}

function dining(b: Builder, name: string, leutner: boolean) {
  const { x0, x1, d } = b;
  b.wain = { k: "tile", col: "#7f9a8c", h: 1.2 };
  b.shell("tile", "#e8e2d8", "plaster", "#f2ede2");
  b.lightGrid(4, 5, 0.45);
  b.entrance(name, "Dining · All you care to eat", "#ffffff", "#2f6b3a");
  b.windows(2, d - 2, x0, 2, 0.9, 2.6, 2.2, 3.5);
  b.windows(2, d - 2, x1, 3, 0.9, 2.6, 2.2, 3.5);
  // serving line along the back
  const len = Math.min(b.W - 4, 18);
  b.box("metal", "#c8ccd2", b.cx, 0, d - 2.4, len, 0.95, 0.9);
  b.box("light", "#ffe0a8", b.cx, 0.95, d - 2.3, len - 1, 0.25, 0.6, false);
  b.box("metal", "#8a9098", b.cx, 1.5, d - 2.4, len, 0.05, 0.9, false);
  for (let i = 0; i < 3; i++) {
    const x = b.cx + (i - 1) * (len / 3);
    b.panel(12, x, 2.0, d, 1.8, 1.8, 1, "#111");
    b.npc(x, d - 1.4, 1, "Dining staff", false, 0, ["Stir fry station is open!", "Grab a tray, hon.", "Soup of the day: tomato basil."]);
  }
  b.sign(leutner ? "Leutner Stir Fry" : "Serving Line", "", "#ffffff", "#2f6b3a", b.cx, 3.3, d - 0.03, 5, 1);
  b.stations.push(
    leutner
      ? { kind: "use", x: b.cx, z: d - 3.6, y: 0, r: 2.5, label: "Eat lunch", place: "leutner" }
      : { kind: "toast", x: b.cx, z: d - 3.6, y: 0, r: 2.5, label: "Grab a plate", text: "Chicken tenders. A Case classic.", icon: "🍗" },
  );
  // long tables
  for (let z = 6; z < d - 5; z += 3.4)
    for (let x = x0 + 4; x < x1 - 3; x += 7) {
      if (Math.abs(x) < 2) continue;
      b.table(x, z, 4.2, 1.1, 0.75, "#c89a66", "wood");
      for (let o = -1.5; o <= 1.5; o += 1) {
        b.seat(x + o, z - 0.85, 0, 0, "#3d5a80", "plaster");
        b.seat(x + o, z + 0.85, 1, 0, "#3d5a80", "plaster");
      }
      if (b.r() < 0.4) b.npc(x - 0.5, z - 0.85 + 0.36, 0, student(b), true, 0, ["Leutner > Fribley. Fight me.", "Swipe or meal dollars?", "The waffle maker is back!"]);
    }
}

function maker(b: Builder, name: string, sears: boolean) {
  const { x0, x1, d } = b;
  b.shell("tile", "#b8bcc0", "plaster", "#e8ecef", "ceiling", "#dfe3e6");
  b.lightGrid(4, 5, 0.5);
  b.entrance(sears ? "think[box]" : name, sears ? "Sears think[box] · Invention center" : "Makerspace", "#ffffff", "#e06a20");
  // pegboards on the walls
  for (let z = 3; z < d - 2; z += 4) {
    b.panel(13, z, 1.2, x0, 3, 1.6, 2, "#555");
    b.panel(13, z, 1.2, x1, 3, 1.6, 3, "#555");
  }
  // workbenches and 3D printers
  for (let z = 5; z < d - 2; z += 3.6)
    for (let x = x0 + 3.5; x < x1 - 3; x += 5) {
      if (Math.abs(x) < 2) continue;
      b.table(x, z, 3, 1.2, 0.9, "#c89a66", "wood");
      if (b.r() < 0.6) {
        b.box("metal", "#2a2d31", x - 0.8, 0.9, z, 0.55, 0.6, 0.55, false);
        b.box("light", "#ffd080", x - 0.8, 1.0, z + 0.28, 0.4, 0.3, 0.01, false);
      }
      b.box("metal", "#d84a2a", x + 0.7, 0.9, z, 0.4, 0.25, 0.3, false);
      b.seat(x, z - 0.9, 0, 0, "#30343a", "metal");
    }
  b.panel(14, 4, 1.2, 0, 2.2, 1.6, 0, "#555");
  b.stations.push(
    sears
      ? { kind: "use", x: 0, z: d / 2, y: 0, r: 4, label: "Look around", place: "sears" }
      : { kind: "toast", x: 0, z: d / 2, y: 0, r: 4, label: "Tinker", text: "You soldered your first LED!", icon: "🔧" },
  );
  b.npc(x1 - 3, 4, 3, "Shop staff", false, 0, ["Safety glasses on!", "Laser cutter is booked until 5.", "Want to learn the 3D printers?"]);
}

function gym(b: Builder, name: string) {
  const { x0, x1, d, H } = b;
  b.shell("court", "#ffffff", "plaster", "#e2e4e8", "metal", "#b0b6bc");
  b.lightGrid(6, 8, 0.45);
  b.entrance(name, "Go Spartans!", "#f2c14e", "#0a304e");
  // court lines
  const cw = Math.min(b.W - 6, 28), cd = Math.min(d - 10, 15), cz = 4 + cd / 2 + 2;
  const line = (x: number, z: number, w: number, dd: number) => b.m("plaster", "#ffffff").box(x, 0, z, w, 0.012, dd);
  line(b.cx, cz - cd / 2, cw, 0.08);
  line(b.cx, cz + cd / 2, cw, 0.08);
  line(b.cx - cw / 2, cz, 0.08, cd);
  line(b.cx + cw / 2, cz, 0.08, cd);
  line(b.cx, cz, 0.08, cd);
  b.m("carpet", "#0a304e").box(b.cx, 0, cz, 3, 0.011, 3);
  // hoops at both ends
  for (const s of [-1, 1]) {
    const x = b.cx + s * (cw / 2 - 0.6);
    b.box("metal", "#ffffff", x, 2.9, cz, 0.06, 1.05, 1.8, false);
    b.box("metal", "#e06a20", x - s * 0.35, 3.05, cz, 0.45, 0.03, 0.45, false);
  }
  // bleachers along the back
  for (let i = 0; i < 5; i++) {
    const z = d - 1 - i * 0.9, y = (4 - i) * 0.4;
    b.box("wood", "#b08a5a", b.cx, 0, z, b.W - 4, y + 0.4, 0.9);
    for (let x = x0 + 3; x < x1 - 3; x += 1.5) b.stations.push({ kind: "sit", x, z: z - 0.55, y, r: 0.7, label: "Sit", yaw: 0 });
  }
  b.sign("SPARTANS", "", "#f2c14e", "#0a304e", b.cx, H - 3, d - 0.03, 8, 1);
  b.stations.push({ kind: "toast", x: b.cx, z: cz, y: 0, r: 2, label: "Shoot hoops", text: "Swish! Nothing but net.", icon: "🏀" });
  b.npc(x0 + 3, cz, 2, "Coach", false, 0, ["Hustle! Two more laps!", "Intramurals sign-up is open.", "Hydrate, people!"]);
}

function dorm(b: Builder, name: string) {
  const { x0, x1, d } = b;
  b.wain = { k: "plaster", col: "#b9a88e", h: 0.95 };
  b.shell("carpet", "#8a7a6a", "plaster", "#efe6d6");
  b.lightGrid(4, 4.5, 0.45);
  b.entrance(name, "Residence hall", "#ffffff", "#5b3a7a");
  // mailboxes, notice board, lounge
  for (let i = 0; i < 4; i++) b.box("metal", "#b8913a", x1 - 0.3, 0.8 + i * 0.4, 3 + i * 0.01, 0.4, 0.38, 3, false);
  b.collide(x1 - 0.5, x1, 0, 2.4, 1.5, 4.5);
  b.panel(14, 4, 1.1, x0, 2, 1.5, 2, "#555");
  const lz = Math.min(d - 3, 7);
  b.m("carpet", "#3d6f8f").box(b.cx - 2, 0, lz, 5, 0.015, 4);
  b.sofa(b.cx - 2, lz + 1.6, 4, 1, "#a0522d");
  b.sofa(b.cx - 4.2, lz, 2.4, 2, "#40403a");
  b.table(b.cx - 2, lz, 1.6, 0.8, 0.4, "#5a3d28", "wood");
  b.panel(3, b.cx - 2, 1.2, d, 2, 1.2, 1, "#111");
  b.table(b.cx + 3.5, lz, 1.2, 1.2, 0.75);
  b.seat(b.cx + 2.6, lz, 2, 0, "#30343a", "plaster");
  b.seat(b.cx + 4.4, lz, 3, 0, "#30343a", "plaster");
  b.npc(b.cx + 2.6 + 0.36, lz, 2, "RA", true, 0, ["Quiet hours start at 11!", "Floor meeting tonight, free pizza.", "Don't microwave fish. Please."]);
  b.stations.push({ kind: "toast", x: b.cx - 2, z: lz - 1, y: 0, r: 1.5, label: "Play Smash", text: "You lost to the RA again.", icon: "🎮" });
  b.plant(x0 + 1, d - 1, 1);
}

/** Generic academic building: lobby, then a corridor with classrooms, labs, offices and a lounge. */
function academic(b: Builder, name: string) {
  const { x0, x1, d } = b;
  const lob = Math.min(6.5, d * 0.45);
  b.wain = { k: "wood", col: "#7a5c40", h: 1.05 };
  b.shell("tile", "#cfc6b8", "plaster", "#e9e2d4");
  b.rectH("carpet", "#7a6a5a", x0, lob, x1, d, 0.004);
  b.lightGrid(4, 4.5, 0.45);
  b.entrance(name, "Case Western Reserve University", "#ffffff", "#0a304e", lob * 0.55);
  b.panel(14, Math.max(x0 + 2, -5), 1.1, 0, 2, 1.5, 0, "#555");
  b.plant(x0 + 1, 1, 1);
  b.plant(x1 - 1, 1, 1);
  b.sofa(x1 - 2.5, lob / 2 + 0.6, 3, 3, "#2b4a8b");
  b.windows(1, lob, x0, 2, 1, 2, 1.6, 3);
  b.npc(x1 - 2.5 - 0.6, lob / 2 + 0.2, 3, student(b), true, 0, ["Do you know where room 201 is?", "This building has the best vending machine.", "My lab is down the hall."]);
  if (d - lob < 5) return;
  // corridor down the middle (or along one side when narrow)
  const narrow = b.W < 13;
  const ca = narrow ? x0 + 1 : -1.4, cb = narrow ? x0 + 3.6 : 1.4;
  const rooms: [number, number][] = [];
  if (!narrow) rooms.push([x0, ca]);
  rooms.push([cb, x1]);
  b.partX(lob, x0, x1, [[(ca + cb) / 2, cb - ca]]);
  // lobby face of that partition: wayfinding sign, a TV with a bench, a notice board
  const fz = lob - 0.12;
  b.sign("Classrooms · Labs", "", "#ffffff", "#0a304e", (ca + cb) / 2, 2.6, fz, Math.min(3.2, cb - ca + 0.6), 1);
  if (x1 - cb > 3) {
    const mR = (cb + x1) / 2;
    b.panel(3, mR, 1.35, fz, 1.8, 1.05, 1, "#222");
    if (lob >= 6.4) b.box("furn", "#5a4636", mR, 0, lob - 0.75, 1.8, 0.45, 0.5); // clear of the sofa
  }
  if (!narrow && ca - x0 > 3) b.panel(14, (x0 + ca) / 2, 1.1, fz, 2, 1.4, 1, "#555");
  // big generic buildings get a lecture room at the back
  let back = d;
  if (b.W >= 24 && d - lob >= 22) {
    back = d - 11;
    b.partX(back, x0, x1, [[(ca + cb) / 2, 2]]);
    b.sign("Lecture Hall", "", "#ffffff", "#0a304e", (ca + cb) / 2, 2.6, back - 0.12, 2.6, 1);
    for (let z = back + 2.5, i = 0; z < d - 1; z += 1.1, i++) {
      const y = Math.round(i * 0.2 * 100) / 100;
      if (y > 0) b.box("carpet", "#5a3e46", b.cx, 0, (z - 0.55 + d) / 2, b.W, y, d - (z - 0.55));
      for (let x = x0 + 1.5; x < x1 - 1.4; x += 0.65) if (Math.abs(x - (ca + cb) / 2) > 1) b.seat(x, z, 1, y, "#2b4a8b", "fabric", true, false);
      b.collide(x0 + 1.2, x1 - 1.2, y, y + 0.45, z - 0.25, z + 0.25);
      b.box("wood", "#a07a52", b.cx, y, z - 0.42, b.W - 3, 0.75, 0.3, false);
    }
    b.rectV("panel", "#ffffff", b.cx, 1.0, back + 0.13, 4.6, 2.6, 0, panelUV(2));
  }
  const kinds = ["classroom", "lab", "lounge", "office", "classroom", "lab"];
  let ki = Math.floor(b.r() * 3);
  let num = 101 + Math.floor(b.r() * 3) * 100;
  for (const [ra, rb] of rooms) {
    const side = ra < 0 ? -1 : 1; // which wall of the room faces the corridor
    const wallX = side < 0 ? rb : ra;
    const len = back - lob;
    const n = Math.max(1, Math.round(len / 7));
    const doors: [number, number][] = [];
    for (let i = 0; i < n; i++) {
      const z0 = lob + (i * len) / n, z1 = lob + ((i + 1) * len) / n;
      doors.push([z0 + 1.6, 1.3]);
      if (i > 0) b.partX(z0, ra, rb, []);
      const kind = kinds[ki++ % kinds.length];
      const mx = (ra + rb) / 2, mz = (z0 + z1) / 2, w = rb - ra - 1, dd = z1 - z0 - 1;
      if (b.signs.length < 14) b.sign(`${num}`, "", "#ffffff", "#30343a", z0 + 1.6, 2.5, wallX - side * 0.12, 0.6, side < 0 ? 2 : 3);
      num++;
      b.light(mx, mz, 4, 0.2, false);
      if (kind === "classroom") {
        const far = side < 0 ? ra : rb;
        b.panel(b.r() < 0.5 ? 0 : 1, mz, 0.9, far, Math.min(3.5, dd - 1), 1.6, side < 0 ? 2 : 3, "#9aa");
        for (let zz = z0 + 1.5; zz < z1 - 1; zz += 1.4)
          for (let xx = mx - w / 2 + 1.2; xx < mx + w / 2 - 1.5; xx += 1.5) {
            if (Math.abs(xx - far) < 2) continue;
            b.table(xx, zz, 0.9, 0.6, 0.72, "#c8b8a0", "furn");
            b.seat(xx - side * 0.6, zz, side < 0 ? 3 : 2, 0, "#3d5a80", "plaster");
          }
      } else if (kind === "lab") {
        for (let zz = z0 + 1.8; zz < z1 - 1; zz += 2.4) {
          b.box("furn", "#30343a", mx, 0, zz, Math.max(1, w - 2), 0.92, 1);
          b.box("tile", "#ffffff", mx - w / 4, 0.92, zz, 0.2, 0.3, 0.2, false);
          b.box("light", "#a8e6ff", mx + w / 5, 0.92, zz, 0.12, 0.22, 0.12, false);
        }
        b.panel(13, mz, 1.2, side < 0 ? ra : rb, 2, 1.4, side < 0 ? 2 : 3, "#555");
      } else if (kind === "lounge") {
        b.sofa(mx, z1 - 1.1, Math.min(3.5, w - 1), 1, "#7a2c4a");
        b.table(mx, mz, 1.4, 0.8, 0.4, "#5a3d28", "wood");
        b.plant(side < 0 ? ra + 0.8 : rb - 0.8, z0 + 1, 1);
      } else {
        b.table(mx, mz, 1.6, 0.8, 0.75, "#8a6040", "wood");
        b.seat(mx, mz + 0.8, 1, 0, "#202020", "fabric");
        b.shelfZ(side < 0 ? ra + 0.35 : rb - 0.35, mz, Math.min(3, dd), 2, side < 0 ? 2 : 3);
        if (b.r() < 0.6) b.npc(mx, mz + 0.8 - 0.36, 1, "Professor", true, 0, ["My door is always open. Except now.", "Have you considered grad school?", "Read chapter 4 for Thursday."]);
      }
    }
    b.partZ(wallX, lob, back, doors);
  }
}

/** Build the interior of building b (rect from fitRect) in its local frame. */
export function buildInterior(b: Building, theme: Theme, rect: { x0: number; x1: number; d: number }, outDoors: OutDoor[] = []): Interior {
  const H = SPEC[theme].H;
  const B = new Builder(rect.x0, rect.x1, rect.d, H, hashStr(b.id));
  const name = b.name ?? (theme === "dorm" ? "Residence Hall" : theme === "library" ? "Library" : "Campus Building");
  switch (theme) {
    case "library": library(B, name, b.landmark === "ksl"); break;
    case "student": studentCenter(B, name); break;
    case "concert": concert(B, name); break;
    case "gallery": gallery(B, name, b.landmark === "pbl"); break;
    case "lecture": lecture(B, name); break;
    case "chapel": chapel(B, name); break;
    case "dining": dining(B, name, b.landmark === "leutner" || /leutner/i.test(name)); break;
    case "maker": maker(B, name, b.landmark === "sears" || /think|sears/i.test(name)); break;
    case "gym": gym(B, name); break;
    case "dorm": dorm(B, name); break;
    default: academic(B, name);
  }
  const group = B.finish();
  const SUB: Record<Theme, string> = {
    library: "Library", student: "Student center", concert: "Concert hall", gallery: "Gallery", lecture: "Lecture hall", chapel: "Chapel",
    dining: "Dining hall", maker: "Makerspace", gym: "Gym", dorm: "Residence hall", academic: "Inside",
  };
  return {
    group,
    boxes: B.boxes,
    stations: B.stations,
    npcs: B.npcs,
    exits: B.exits,
    x0: rect.x0,
    x1: rect.x1,
    d: rect.d,
    H,
    theme,
    title: name,
    sub: SUB[theme],
    dispose() {
      group.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        m.geometry.dispose();
        if (m.userData.ownMat) {
          const mat = m.material as THREE.MeshBasicMaterial;
          mat.map?.dispose();
          mat.dispose();
        }
      });
    },
  };
}
