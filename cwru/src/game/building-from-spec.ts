// One builder for buildings described as data (building-specs.ts): a row says what the building really is, this turns it
// into walls, windows, shopfronts, porches, roofs and signs. Nothing here knows about any particular building.
//
// What it promises whatever the footprint: windows only where they fit (never off the wall, on top of each other, over a
// door, under the ground, or facing a neighbour's wall), floors follow the main door's sill, and everything goes into
// the shared per-material meshes (no draw calls).
import type * as THREE from "three";
import type { Building, XZ } from "./contracts";
import { Frame, type V3 } from "./buildings-geo";
import { cap, groundRange, walls, type Kit, type KitDoor, type MatKey } from "./buildings-kit";
import { clean, negative, obb, offset, pointIn, polyColliders, positive, signedArea, wings } from "./buildings-shape";
import { facadeTex, rng, wallTrue, type FacadeKind } from "./buildings-tex";
import { buildingAt, buildingDoors, doorsOf, drawDoor, mainDoor } from "./doors";
import { pavementOf } from "./pavement";
import { along, chimney, course, dormer, face, groundAt, isFac, letters, nameAt, parapetRoof, post, roofAB, sides, slab, solid, win, type Wall, type WinOpt } from "./building-kit";
import { column, windowQ } from "./landmarks-kit";

// ------------------------------------------------------------------------------------------------ what a row can say

/** Which walls: every one, the one the main door is on, those facing the same way ("front"), a compass side, or the one
 *  nearest a point. */
export type On = "all" | "door" | "front" | "back" | "N" | "NE" | "E" | "SE" | "S" | "SW" | "W" | "NW" | XZ | On[];

/** A window and how often it repeats. Give a preset name, or a preset with changes: { as: "sash", every: 3 }. */
export interface Win {
  as?: WinName;
  w?: number; h?: number;
  sill?: number; // above the floor line
  every?: number; // metres between window centres (made to fit the wall)
  strip?: boolean; // one continuous band along the wall instead of separate windows
  full?: boolean; // floor-to-floor glass (with strip)
  edge?: number; // bare wall kept at each end
  o?: WinOpt; // frame, sill, lintel, arch... (building-kit.ts)
}
export type WinName = "sash" | "sash6" | "pair" | "triple" | "slider" | "big" | "ribbon" | "curtain" | "slot" | "steel" | "arch" | "lancet" | "small" | "hotel";
export type WinSay = WinName | Win | null;

export interface Shop { h?: number; frame?: string; kick?: string; awning?: string; band?: string; bandH?: number; step?: number; max?: number }
export interface Porch {
  as: "porch" | "portico" | "hood" | "canopy" | "awning";
  w?: number; d?: number; h?: number; posts?: number; col?: string; roof?: string; floors?: number; rail?: boolean;
  at?: XZ; // not at the main door
  fill?: boolean; // a house's front porch: the door's whole wall, on a solid skirt, with a solid knee wall upstairs
}
/** y: metres above the main floor; x: 0..1 along the wall (default: over the door). */
export interface Sign { text?: string; as?: "letters" | "board" | "blade"; on?: On; x?: number; y?: number; h?: number; w?: number; col?: string; bg?: string; serif?: boolean }
export interface Roof { as: "flat" | "gable" | "hip" | "mansard" | "cope"; rise?: number; col?: string; mat?: "slate" | "seam"; ph?: number; ov?: number; fascia?: string }

/** How one side differs from the rest. */
export interface Side { on: On; win?: WinSay; ground?: WinSay; top?: WinSay; shop?: Shop; blank?: boolean; mat?: MatKey; col?: string }

export interface Look {
  wall?: MatKey; col?: string; // a facade material here draws as plain masonry of that kind; col tints it
  print?: FacadeKind; // big or far buildings: windows printed on the wall instead of drawn one by one
  trueCol?: boolean; // col and upper.col are the wall's own colour: a brick facade takes it at the source (buff or grey, not tinted red)
  base?: { h?: number; col: string; mat?: MatKey; out?: number }; // plinth or rusticated ground floor (h: metres above the floor)
  upper?: { from: number; wall: MatKey; col?: string }; // another wall from this storey up (1 = the first floor above ground)
  belts?: { at: number[]; col: string; h?: number; out?: number }; // string courses at these storeys' floor lines
  quoin?: string; // corner stones
  /** Upright coloured panels, spaced like windows of the same `every`. from/to: storeys. chance: one storey tall, scattered. */
  strips?: { on?: On; every: number; w: number; col: string; mat?: MatKey; shift?: number; from?: number; to?: number; chance?: number; balc?: string }[]; // balc: no windows on it, a French door and a shallow balcony (this rail colour) each storey
  floors?: number; fh?: number; gh?: number; h?: number; // storeys, storey height, ground storey height, wall height
  win?: WinSay; ground?: WinSay; top?: WinSay; // every storey; the ground storey; the top one
  cornice?: { col: string; h?: number; out?: number };
  cope?: string; // coping colour of a flat roof
  trim?: string; // door surround
  roof?: Roof;
  dormers?: { n?: number; every?: number; on?: "front" | "both"; w?: number; h?: number; rise?: number; col?: string; roof?: string; hip?: boolean; z?: number; win?: WinOpt & { w?: number; h?: number } }; // n on each long side, or one every so many metres
  chimneys?: number;
  units?: number; // machines on a flat roof
  penthouse?: { h: number; inset: number; col?: string; mat?: MatKey };
}

export interface Spec extends Look {
  is: string; // what it really is, plainly
  kind?: Preset; // everything a row doesn't say comes from here
  year?: number | string;
  src: string; // where this was read or seen
  sure: "photo" | "written" | "guess";
  sides?: Side[];
  shop?: Shop & { on?: On };
  porch?: Porch | Porch[];
  balconies?: { on?: On; every?: number; w?: number; d?: number; col?: string; from?: number; rail?: string };
  bays?: { on?: On; n?: number; every?: number; min?: number; w?: number; d?: number; from?: number; to?: number; col?: string; mat?: MatKey; win?: WinSay };
  sign?: Sign | Sign[];
  canopy?: boolean; // the plain slab over a glass main door
  parts?: (Look & { poly: XZ[]; h: number; from?: number; sides?: Side[] })[]; // wings and towers; h above the main floor
  extra?: (c: Ctx) => void; // anything else
}

// ------------------------------------------------------------------------------------------------ presets

type FullWin = Required<Pick<Win, "w" | "h" | "sill" | "every">> & Win;
const WIN: Record<WinName, FullWin> = {
  sash: { w: 1, h: 1.65, sill: 0.85, every: 2.7, o: { frame: "#ece8dd", rows: 2, sill: "#cfc7b6", lintel: "#cfc7b6" } },
  sash6: { w: 1.05, h: 1.8, sill: 0.8, every: 2.9, o: { frame: "#f1eee6", rows: 4, cols: 3, sill: "#d8d0c0", lintel: "#d8d0c0" } },
  pair: { w: 1.9, h: 1.6, sill: 0.85, every: 3.6, o: { frame: "#ece8dd", cols: 2, rows: 2, sill: "#cfc7b6" } },
  triple: { w: 2.7, h: 1.6, sill: 0.85, every: 4.4, o: { frame: "#ece8dd", cols: 3, rows: 2, sill: "#cfc7b6" } },
  slider: { w: 1.8, h: 1.35, sill: 0.95, every: 3.6, o: { frame: "#5a5f64", cols: 2, sill: "#b9b2a4" } },
  big: { w: 2, h: 2.1, sill: 0.5, every: 3.4, o: { frame: "#2f343a", cols: 2 } },
  ribbon: { w: 3, h: 1.5, sill: 0.9, every: 1.6, strip: true, edge: 0.6, o: { frame: "#6b7177" } },
  curtain: { w: 3, h: 2.8, sill: 0.3, every: 1.5, strip: true, full: true, edge: 0.25, o: { frame: "#3d444a" } },
  slot: { w: 0.7, h: 2, sill: 0.6, every: 2.6, o: { frame: "#3a3f44" } },
  steel: { w: 2.4, h: 2.1, sill: 0.8, every: 3.6, o: { frame: "#3a4038", cols: 4, rows: 4, sill: "#b9b2a4" } },
  arch: { w: 1.3, h: 1.9, sill: 0.7, every: 3.2, o: { arch: "round", frame: "#ece8dd", cols: 2, rows: 2, trim: "#d8d0c0", sill: "#d8d0c0" } },
  lancet: { w: 1, h: 2.4, sill: 0.8, every: 3, o: { arch: "pointed", frame: "#4a4238", trim: "#d5c9ae", sill: "#d5c9ae" } },
  small: { w: 0.9, h: 0.9, sill: 1.3, every: 3.6, o: { frame: "#5a5f64", sill: "#b9b2a4" } },
  hotel: { w: 1.7, h: 1.6, sill: 0.7, every: 4, o: { frame: "#4a4f54", cols: 2, sill: "#bdb6a8" } },
};

export type Preset = "house" | "brickhouse" | "apartment" | "walkup" | "slab" | "tower" | "modern" | "office" | "shop" | "hotel" | "church" | "school" | "hospital" | "industrial" | "garage" | "dorm";
const PRESET: Record<Preset, Look> = {
  house: { wall: "house", fh: 2.9, gh: 3, win: "sash", roof: { as: "gable" }, chimneys: 1, trim: "#f2efe8", base: { h: 0, col: "#a39a8c" } },
  brickhouse: { wall: "brick", fh: 3, gh: 3.2, win: "sash", roof: { as: "hip" }, chimneys: 1, trim: "#ece6d8", base: { h: 0, col: "#b9ae9c" } },
  apartment: { wall: "brick", fh: 3.1, win: "pair", cornice: { col: "#d6cbb6" }, base: { h: 0.4, col: "#cfc6b4" }, trim: "#ddd3c0" }, // 1910s to 1920s
  walkup: { wall: "midcentury", fh: 2.9, win: "slider", cope: "#d8d0c0", base: { h: 0, col: "#b5ada0" } }, // 1950s to 1970s
  slab: { wall: "buff", fh: 2.9, win: "ribbon", cope: "#cfc6b6" },
  tower: { wall: "concrete", fh: 3, win: "slider", cope: "#c9c4ba", penthouse: { h: 4, inset: 5 } },
  modern: { wall: "modbrick", fh: 3.3, gh: 4.2, win: "big", cope: "#4a5056" }, // 2000s on
  office: { wall: "buff", fh: 3.7, win: "ribbon", cope: "#cfc6b6" },
  shop: { wall: "brick", fh: 3.2, gh: 4, win: "sash", cope: "#d6cbb6" },
  hotel: { wall: "buff", fh: 2.9, gh: 4, win: "hotel", cope: "#d8d0c0" },
  church: { wall: "greystone", fh: 6, win: "lancet", roof: { as: "cope" }, trim: "#d5c9ae" },
  school: { wall: "modbrick", fh: 3.8, win: "triple", cope: "#c9c0b0" },
  hospital: { wall: "concrete", fh: 4, win: "ribbon", cope: "#c9c4ba", units: 4 },
  industrial: { wall: "brick", fh: 4, win: "steel", cope: "#b9b0a2", units: 2 },
  garage: { wall: "concrete", print: "garage" },
  dorm: { wall: "brick", fh: 3.1, win: "pair", cope: "#d4cbb9" },
};

/** Nothing said at all: what a building of this kind, age and size most likely is. */
export function presetFor(b: Building, year?: number): Preset {
  const area = Math.abs(signedArea(b.poly)), h = b.height || 10;
  if (b.kind === "garage") return "garage";
  if (b.kind === "church") return "church";
  if (b.kind === "house" || (area < 260 && h < 11 && b.roof !== "flat")) return b.kind === "house" ? "house" : "brickhouse";
  if (b.kind === "dorm") return year && year > 1995 ? "modern" : "dorm";
  if (h > 34) return "tower";
  if (b.kind === "glass" || b.kind === "modern" || (year && year > 1995)) return "modern";
  if (year && year > 1945) return area > 1200 ? "slab" : "walkup";
  return h < 7 ? "shop" : "apartment";
}

const pick = (w: WinSay | undefined): FullWin | null => {
  if (!w) return null;
  if (typeof w === "string") return WIN[w];
  const p = WIN[w.as ?? "sash"];
  return { ...p, ...w, o: { ...p.o, ...w.o } };
};

// ------------------------------------------------------------------------------------------------ the builder

interface Rect { x0: number; x1: number; y0: number; y1: number }
export interface SWall extends Wall { taken: Rect[]; nx: number; nz: number }
export interface Ctx {
  k: Kit; b: Building; s: Spec;
  ring: XZ[]; holes: XZ[][]; walls: SWall[];
  lo: number; hi: number; g0: number; top: number; // lowest and highest ground, main floor, top of the walls
  main?: KitDoor; doorWall?: SWall; doorX: number;
  r: () => number;
}

/** Dev audit (scripts/building-audit.mjs): what was placed on each wall, per building. */
export const specLog: { id: string; L: number; top: number; taken: Rect[] }[] = [];

/** The slate texture is dark and blue: the vertex colour that makes it come out as the colour a row asks for. */
const slateCol = (hex: string) => {
  const n = parseInt(hex.slice(1), 16), up = (v: number, k: number) => Math.min(255, Math.round(v * k));
  return "#" + [up(n >> 16, 2), up((n >> 8) & 255, 1.8), up(n & 255, 1.55)].map((v) => v.toString(16).padStart(2, "0")).join("");
};
const flatXZ = (p: V3): XZ => [p[0], p[2]];
const SOLID = () => 1e4;
const toWalls = (ring: XZ[]): SWall[] => sides(ring).filter((w) => w.L > 0.05).map((w) => ({ ...w, taken: [], nx: -w.F.s, nz: -w.F.c }));

const HEAD: Record<string, XZ> = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0], NE: [0.707, -0.707], NW: [-0.707, -0.707], SE: [0.707, 0.707], SW: [-0.707, 0.707] };
/** The walls a row means. */
export function pickWalls(c: Pick<Ctx, "walls" | "doorWall">, on: On = "all"): SWall[] {
  if (Array.isArray(on)) {
    if (typeof on[0] !== "number") return [...new Set((on as On[]).flatMap((o) => pickWalls(c, o)))];
    const [x, z] = on as XZ;
    let best: SWall | null = null, bd = Infinity;
    for (const w of c.walls) {
      const t = Math.max(0, Math.min(w.L, along(w, x, z))), p = w.F.p(t, 0, 0), d = Math.hypot(p[0] - x, p[2] - z);
      if (d < bd) (bd = d), (best = w);
    }
    return best ? [best] : [];
  }
  if (on === "all") return c.walls;
  const dw = c.doorWall ?? c.walls.reduce((m, w) => (w.L > m.L ? w : m));
  if (on === "door") return [dw];
  const turn = on === "front" ? 1 : on === "back" ? -1 : 0, [hx, hz] = turn ? [dw.nx * turn, dw.nz * turn] : HEAD[on as string];
  return c.walls.filter((w) => w.nx * hx + w.nz * hz > (turn ? 0.87 : 0.7));
}

/** Claim a rectangle of wall; false if it hangs off the wall, or something is there. */
function claim(w: SWall, q: Rect, top: number, pad = 0.12): boolean {
  if (q.x0 < 0.12 || q.x1 > w.L - 0.12 || q.y1 > top - 0.05 || q.x1 - q.x0 < 0.2 || q.y1 - q.y0 < 0.2) return false;
  for (const t of w.taken) if (q.x0 < t.x1 + pad && q.x1 > t.x0 - pad && q.y0 < t.y1 + pad && q.y1 > t.y0 - pad) return false;
  w.taken.push(q);
  return true;
}
/** The free stretches of a wall between x0 and x1 over the heights y0..y1. */
function free(w: SWall, x0: number, x1: number, y0: number, y1: number, pad = 0.15): XZ[] {
  let out: XZ[] = [[Math.max(0.15, x0), Math.min(w.L - 0.15, x1)]];
  for (const t of w.taken) {
    if (y0 >= t.y1 + pad || y1 <= t.y0 - pad) continue;
    out = out.flatMap(([a, b]): XZ[] => (t.x1 + pad <= a || t.x0 - pad >= b ? [[a, b]] : [[a, t.x0 - pad], [t.x1 + pad, b]]));
  }
  return out.filter(([a, b]) => b - a > 0.5);
}
const feet = new WeakMap<Building, number>();
const footOf = (k: Kit, b: Building) => {
  let v = feet.get(b);
  if (v === undefined) feet.set(b, (v = groundRange(k.world, b.poly).lo));
  return v;
};
/** How far out from a wall (local x0..x1) the ground stays off streets, drives and walks, up to max m: whatever
 *  stands in front of a wall at head height (porch, bay, sill, awning) keeps within it (placement-test section 4). */
function room(k: Kit, F: Frame, x0: number, x1: number, max: number): number {
  const P = pavementOf(k.world.data), n = Math.max(1, Math.ceil((x1 - x0) / 0.4));
  for (let d = 0.05; d < max + 0.05; d += 0.05)
    for (let i = 0; i <= n; i++) {
      const p = F.p(x0 + ((x1 - x0) * i) / n, 0, -d);
      if (P.depth(p[0], p[2]) > 0.08) return Math.max(0, d - 0.05);
    }
  return max;
}
/** Is the open air in front of this bit of wall (no higher neighbour)? */
function open(c: Pick<Ctx, "k" | "b">, w: SWall, x: number, y: number): boolean {
  const p = w.F.p(x, 0, -0.9), o = buildingAt(c.k.world)(p[0], p[2]);
  return !o || o.id === c.b.id || footOf(c.k, o) + (o.height || 8) < y;
}

/** One storey of one wall. */
function windowRow(c: Ctx, w: SWall, say: WinSay | undefined, floorY: number, storey: number, top: number) {
  const q = pick(say);
  if (!q || w.L < 0.8) return;
  const { k } = c;
  const h = q.full ? Math.max(1, storey - q.sill - 0.25) : Math.min(q.h, storey - q.sill - 0.25), y0 = floorY + q.sill, y1 = y0 + h;
  const a = q.o?.arch, ah = a ? q.o!.rise ?? q.w * (a === "pointed" ? 0.87 : a === "round" ? 0.5 : 0.18) : 0;
  if (h < 0.5 || y1 + ah > top - 0.15) return;
  if (q.strip) {
    const edge = q.edge ?? 0.6, f = k.g.plain;
    for (const [a0, a1] of free(w, edge, w.L - edge, y0, y1)) {
      const n = Math.max(1, Math.round((a1 - a0) / q.every)), st = (a1 - a0) / n;
      let from = -1;
      for (let i = 0; i <= n; i++) {
        const x0 = a0 + st * i, ok = i < n && groundAt(k, w.F, x0, x0 + st).hi + 0.35 <= y0 && open(c, w, x0 + st / 2, y0);
        if (ok) {
          if (from < 0) from = i;
          continue;
        }
        if (from < 0) continue;
        const r0 = a0 + st * from, r1 = x0, m = i - from;
        from = -1;
        if (!claim(w, { x0: r0, x1: r1, y0, y1 }, top, 0)) continue;
        for (let j = 0; j < m; j++) windowQ(k, w.F, r0 + st * j, r0 + st * (j + 1), y0, y1, -0.03);
        f.setCol(q.o?.frame ?? "#6b7177");
        for (let j = 0; j <= m; j++) face(f, w.F, Math.max(r0, r0 + st * j - 0.04), Math.min(r1, r0 + st * j + 0.04), y0, y1, -0.06);
        slab(f, w.F, r0, r1, y0 - 0.08, y0, 0.1);
        slab(f, w.F, r0, r1, y1, y1 + 0.08, 0.1);
      }
    }
    return;
  }
  const edge = q.edge ?? 0, n = Math.max(1, Math.round((w.L - 2 * edge) / q.every)), gap = (w.L - 2 * edge) / n;
  if (gap < q.w + 0.35) return;
  const tw = q.o?.trim ? q.o.tw ?? 0.22 : 0;
  for (let i = 0; i < n; i++) {
    const x = edge + gap * (i + 0.5);
    if (groundAt(k, w.F, x - q.w / 2, x + q.w / 2).hi + 0.35 > y0 || !open(c, w, x, y0)) continue;
    if (!claim(w, { x0: x - q.w / 2 - tw, x1: x + q.w / 2 + tw, y0, y1: y1 + ah }, top)) continue;
    // a sill or hood at head height over a walk that runs along the wall stays off: the trim alone reaches out less
    const low = q.o && (q.o.sill || q.o.hood) && y0 - groundAt(k, w.F, x - q.w / 2, x + q.w / 2, -0.3).lo < 2.3 && room(k, w.F, x - q.w / 2 - 0.4, x + q.w / 2 + 0.4, 0.3) < 0.3;
    const o = low ? { ...q.o, sill: undefined, hood: undefined } : q.o;
    win(k, w.F, x, y0, q.w, h, k.quality === "low" ? { arch: a, rise: q.o?.rise } : y0 - c.g0 > 24 && !a ? { tint: q.o?.tint } : y0 - c.g0 > 13 && !a ? { ...q.o, sill: undefined, lintel: undefined, rows: 1 } : o); // high up, only the frame shows; higher still, only the glass
  }
}

/** Walls of a body between two heights, in one material, without printed windows. */
function wallBand(k: Kit, ring: XZ[], holes: XZ[][], y0: number, y1: number, mat: MatKey, col: string | THREE.Color) {
  if (y1 - y0 < 0.02) return;
  solid(k, () => {
    const g = k.g[mat].setCol(col), f = isFac(mat) ? facadeTex(mat) : null;
    walls(g, ring, y0, y1, 0, f);
    for (const h of holes) walls(g, h, y0, y1, 0, f);
  });
}

/** Storeys between the main floor and the top of the walls, lowest first: floor height and storey height. */
function storeys(l: Look, b: Building, g0: number, top: number): { y: number; h: number }[] {
  const H = top - g0, f0 = l.fh ?? 3.3;
  const n = Math.max(1, l.floors ?? b.levels ?? Math.round((H - (l.gh ?? f0)) / f0) + 1);
  const gh = n === 1 ? H : Math.min(H * 0.7, l.gh ?? H / n), fh = n > 1 ? (H - gh) / (n - 1) : H;
  return Array.from({ length: n }, (_, i) => (i ? { y: g0 + gh + (i - 1) * fh, h: fh } : { y: g0, h: gh }));
}

/** Walls, openings and roof of one body (the main block, a wing or a tower). from: draw from this height up.
 *  Returns the height of the highest thing on its roof. */
function body(c: Ctx, l: Look, ring: XZ[], holes: XZ[][], ws: SWall[], top: number, sd: Side[] = [], from?: number): number {
  const { k, b, g0, lo } = c;
  const mat = l.wall ?? "brick", col = l.col ?? "#ffffff", y0 = from ?? lo - 1.2;
  const fl = storeys(l, b, g0, top), at = (n: number) => fl[Math.min(n, fl.length - 1)].y;
  const here = { walls: ws, doorWall: c.doorWall };
  const yu = l.upper ? Math.min(top, Math.max(y0, at(l.upper.from))) : top;
  const own = (m: MatKey, c: string) => (l.trueCol && isFac(m) ? wallTrue(m, c) : c);
  wallBand(k, ring, holes, y0, yu, mat, own(mat, col));
  if (l.upper) {
    wallBand(k, ring, holes, yu, top, l.upper.wall, own(l.upper.wall, l.upper.col ?? "#ffffff"));
    if (from === undefined) course(k, ring, yu - 0.1, yu + 0.08, 0.07, l.cope ?? "#cfc8ba", "plain");
  }
  if (l.base && from === undefined) course(k, ring, y0, Math.min(top - 0.5, Math.max(g0 + (l.base.h ?? 0.4), c.hi + 0.2)), l.base.out ?? 0.06, l.base.col, l.base.mat ?? "ashlar");
  for (const n of l.belts?.at ?? []) if (n < fl.length && at(n) > y0) course(k, ring, at(n) - (l.belts!.h ?? 0.22), at(n), l.belts!.out ?? 0.09, l.belts!.col);
  // a side in another material: a thin skin over the wall
  for (const s of sd)
    if (s.mat)
      for (const w of pickWalls(here, s.on)) {
        const g = k.g[s.mat].setCol(s.col ?? "#ffffff");
        g.groundFn = isFac(s.mat) ? SOLID : null;
        face(g, w.F, 0, w.L, y0, top, -0.015);
        g.groundFn = null;
      }
  l.strips?.forEach((t, ti) => {
    const g = k.g[t.mat ?? "plain"];
    for (const w of pickWalls(here, t.on)) {
      const n = Math.max(1, Math.round(w.L / t.every)), gap = w.L / n;
      for (let i = 0; i < n; i++) {
        const x = gap * (i + 0.5) + (t.shift ?? 0), x0 = Math.max(0.05, x - t.w / 2), x1 = Math.min(w.L - 0.05, x + t.w / 2), z = -0.012 - 0.004 * ti;
        if (x1 - x0 < 0.15) continue;
        const a = t.from ? at(t.from) : y0, e = t.to !== undefined && t.to < fl.length ? at(t.to) : top;
        g.setCol(t.col).groundFn = t.mat && isFac(t.mat) ? SOLID : null;
        if (t.chance === undefined) face(g, w.F, x0, x1, Math.max(a, y0), e, z);
        else for (const v of fl) if (v.y >= a - 0.1 && v.y < e - 1 && c.r() < t.chance) face(g, w.F, x0, x1, v.y, Math.min(e, v.y + v.h), z);
        g.groundFn = null;
        // a band of balconies: claimed, so the windows keep off it
        if (t.balc)
          for (const v of fl) {
            if (v.y < a - 0.1 || v.y > e - 1.5) continue;
            const W = Math.min(1.6, x1 - x0 - 0.4), h = Math.min(2.3, v.h - 0.45);
            if (W < 0.8 || !open(c, w, x, v.y) || !claim(w, { x0, x1, y0: v.y, y1: Math.min(e, v.y + v.h) - 0.06 }, top, 0)) continue;
            windowQ(k, w.F, x - W / 2 + 0.25, x + W / 2 - 0.25, v.y + 0.05, v.y + h - 0.1, -0.03);
            const rl = k.g.plain.setCol(t.balc);
            w.F.box(rl, x, v.y - 0.1, -0.3, W, 0.12, 0.6);
            w.F.box(rl, x, v.y + 0.02, -0.58, W, 1.0, 0.03);
          }
      }
    }
  });
  // windows
  const said = sd.map((s) => ({ s, ws: pickWalls(here, s.on) }));
  const up = fl[Math.min(1, fl.length - 1)].h;
  for (const w of ws) {
    let win = l.win, ground = l.ground, tp = l.top, blank = false;
    for (const { s, ws: q } of said) {
      if (!q.includes(w)) continue;
      if (s.win !== undefined) (win = s.win), (ground = undefined), (tp = undefined);
      if (s.ground !== undefined) ground = s.ground;
      if (s.top !== undefined) tp = s.top;
      if (s.blank) blank = true;
    }
    if (blank) continue;
    // storeys dug into the slope show where the ground falls away
    if (from === undefined) for (let y = g0 - up, n = 0; y > lo - 1 && n < 3; y -= up, n++) windowRow(c, w, win, y, up, top);
    fl.forEach((f, i) => {
      if (from !== undefined && f.y < from - 0.3) return;
      windowRow(c, w, i === 0 && ground !== undefined ? ground : i === fl.length - 1 && i > 0 && tp !== undefined ? tp : win, f.y, f.h, top);
    });
  }
  if (l.quoin) {
    const g = k.g.ashlar.setCol(l.quoin);
    for (const w of ws)
      if (w.L > 3)
        for (let y = g0, i = 0; y < top - 0.5; y += 0.5, i++) {
          const t = i % 2 ? 0.3 : 0.5;
          slab(g, w.F, 0, t, y + 0.02, y + 0.48, 0.06);
          slab(g, w.F, w.L - t, w.L, y + 0.02, y + 0.48, 0.06);
        }
  }
  // roof
  const R = l.roof ?? { as: b.roof === "gable" || b.roof === "hip" ? b.roof : "flat" };
  const um = l.upper?.wall ?? mat, uc = l.upper ? l.upper.col ?? "#ffffff" : col;
  if (R.as !== "flat") return top + pitched(c, l, R, ring, holes, top, um, uc);
  const ph = R.ph ?? 0.7;
  parapetRoof(k, ring, top, ph, { cope: l.cope ?? "#cfc8ba", roof: R.col ?? "#dcd8d0", mat: "plain", hi: ph + 0.05, lo: ph - 0.2, out: 0.1, wall: { g: k.g[um], col: uc }, holes });
  if (holes.length) wallBand(k, holes[0], holes.slice(1), top, top + ph, um, uc);
  if (l.cornice) {
    const ch = l.cornice.h ?? 0.7, co = l.cornice.out ?? 0.45;
    course(k, ring, top - ch * 0.45, top + ch * 0.25, co * 0.45, l.cornice.col, "plain");
    course(k, ring, top + ch * 0.25, top + ch * 0.55, co, l.cornice.col, "plain");
  }
  roofThings(c, l, ring, holes, top);
  return top + ph;
}

/** Machines and penthouse on a flat roof, kept inside its edge. */
function roofThings(c: Ctx, l: Look, ring: XZ[], holes: XZ[][], top: number) {
  const { k, r } = c, ob = obb(ring), area = signedArea(ring), P = l.penthouse;
  let y = top;
  if (P) {
    const inn = offset(ring, -P.inset), ia = signedArea(inn);
    if (ia > area * 0.06 && ia < area && inn.every((p) => pointIn(ring, holes, p[0], p[1]))) {
      wallBand(k, inn, [], top, top + P.h, P.mat ?? "plain", P.col ?? "#a9a59c");
      parapetRoof(k, inn, top + P.h, 0.3, { cope: P.col ?? "#a9a59c", mat: "plain" });
      y = top + P.h;
    }
  }
  if (y > top) return;
  const n = l.units ?? (area > 260 ? Math.min(4, 1 + Math.floor(area / 500)) : 0), F = new Frame(ob.cx, 0, ob.cz, ob.yaw);
  for (let i = 0, tries = 0; i < n && tries < 30; tries++) {
    const x = (r() - 0.5) * (ob.L - 6), z = (r() - 0.5) * (ob.W - 6), w = 1.6 + r() * 2.2, d = 1.4 + r() * 1.4;
    const fits = [[-1, -1], [1, -1], [1, 1], [-1, 1]].every(([a, e]) => pointIn(ring, holes, ...flatXZ(F.p(x + a * (w / 2 + 1), 0, z + e * (d / 2 + 1)))));
    if (!fits) continue;
    F.box(k.g.seam.setCol(i % 2 ? "#a9adb0" : "#c2c4c4"), x, top, z, w, 0.9 + r() * 0.8, d);
    i++;
  }
}

/** A pitched roof over any footprint: one ridge per wing, or a mansard where it doesn't split into wings. Returns its rise. */
function pitched(c: Ctx, l: Look, R: Roof, ring: XZ[], holes: XZ[][], top: number, mat: MatKey, col: string): number {
  const { k, b } = c, ob = obb(ring), area = signedArea(ring), fill = area / Math.max(1, ob.L * ob.W);
  cap(k.g.plain.setCol("#3a3a3a"), ring, holes, top - 0.05);
  const roofCol = R.mat && R.mat !== "slate" ? R.col ?? "#8d8a86" : slateCol(R.col ?? "#8d8a86");
  const one = fill > 0.8 && ring.length <= 12 && !holes.length, sp = R.as === "mansard" || one ? null : wings(ring, holes);
  const split = R.as === "mansard" ? [] : one ? [{ ...ob, wallA: true, wallB: true }] : sp && sp.cover > 0.75 ? sp.wings : [];
  if (!split.length) {
    // steep slates up to a flat top, as deep as the footprint allows
    const rise = R.rise ?? b.roofHeight ?? 2.6;
    for (const d of [R.as === "mansard" ? 1.1 : Math.min(3.2, ob.W * 0.28), 0.8, 0.4]) {
      const inn = offset(ring, -d);
      if (signedArea(inn) < area * 0.15) continue;
      const g = k.g[R.mat ?? "slate"].setCol(roofCol), sl = Math.hypot(d, rise);
      ring.forEach((a, i) => {
        const j = (i + 1) % ring.length, q = ring[j], ia = inn[i], ib = inn[j], L = Math.hypot(q[0] - a[0], q[1] - a[1]);
        g.quadOut([a[0], top, a[1]], [q[0], top, q[1]], [ib[0], top + rise, ib[1]], [ia[0], top + rise, ia[1]], q[1] - a[1], 0.3, a[0] - q[0], [0, 0, L, 0, L, sl, 0, sl]);
      });
      cap(k.g.roofFlat.setCol("#8f8c86"), inn, undefined, top + rise);
      course(k, ring, top - 0.3, top + 0.08, R.ov ?? 0.3, R.fascia ?? "#e6dfd0", "plain");
      return rise;
    }
    parapetRoof(k, ring, top, 0.6, { cope: l.cope ?? "#cfc8ba", mat: "plain" });
    return 0.6;
  }
  const wMax = Math.max(...split.map((w) => w.W)), rise = R.rise ?? b.roofHeight ?? Math.min(wMax * 0.42, 8);
  const end = R.as === "hip" ? "hip" : R.as === "cope" ? "cope" : "gable";
  for (const w of split) {
    const F = new Frame(w.cx, 0, w.cz, w.yaw);
    roofAB(k, flatXZ(F.p(-w.L / 2, 0, 0)), flatXZ(F.p(w.L / 2, 0, 0)), w.W / 2, top, (rise * w.W) / wMax, {
      col: roofCol, mat: R.mat, ov: R.ov, fascia: R.fascia ?? "#e6dfd0", e0: w.wallB ? end : "open", e1: w.wallA ? end : "open", hipRun: Math.min(w.W / 2, w.L / 2), wall: mat, wallCol: col, cope: l.cope,
    });
  }
  const w = split[0], rs = (rise * w.W) / wMax, F = new Frame(w.cx, 0, w.cz, w.yaw), D = l.dormers;
  if (D)
    for (const v of split) {
      const V = new Frame(v.cx, 0, v.cz, v.yaw), n = D.n ?? Math.max(1, Math.floor((v.L - 2) / (D.every ?? 5)));
      const dw = D.w ?? 1.7, dh = D.h ?? 1.5, dr = D.rise ?? dw * 0.4, slope = ((rise * v.W) / wMax) / (v.W / 2), z0 = D.z ?? 0.5, depth = Math.min(v.W / 2 - z0, (dh + dr - 0.1) / slope);
      if (v.L < 5 || depth < 0.6) continue;
      for (const q of [1, -1]) {
        // the long side whose outside is local +z (q = 1) or -z
        const o = V.p((q * v.L) / 2, 0, (q * v.W) / 2), E = new Frame(o[0], 0, o[2], v.yaw + (q > 0 ? Math.PI : 0));
        if (D.on !== "both" && c.doorWall && -E.s * c.doorWall.nx - E.c * c.doorWall.nz < 0.6) continue;
        for (let i = 0; i < n; i++) {
          const x = (v.L * (i + 0.5)) / n, eave = E.p(x, 0, -0.8), back = E.p(x, 0, z0 + depth);
          if (pointIn(ring, holes, eave[0], eave[2]) || !pointIn(ring, holes, back[0], back[2])) continue; // another wing's roof is there
          dormer(k, E, x, z0, top + z0 * slope - 0.1, dw, dh, dr, depth, { wall: "plain", col: D.col ?? "#e8e2d4", roof: slateCol(D.roof ?? R.col ?? "#8d8a86"), trim: D.col ?? "#efeae0", hip: D.hip, win: { w: dw * 0.62, h: dh * 0.7, frame: "#f1eee6", rows: 2, ...D.win } });
        }
      }
    }
  const brick = isFac(mat) && mat !== "house", hip = R.as === "hip" ? Math.min(w.W / 2, w.L / 2) : 1.2;
  for (let i = 0; i < (l.chimneys ?? 0); i++) {
    const p = F.p((i % 2 ? -1 : 1) * Math.max(0, w.L / 2 - hip - Math.floor(i / 2) * 3), 0, w.W * 0.12);
    chimney(k, p[0], p[2], top + rs * 0.4, top + rs + 1.1, 1, 0.7, w.yaw + Math.PI / 2, brick ? mat : "brick", brick ? col : "#b98a78");
  }
  return rise;
}

/** Shop windows along a wall, round the doors. */
function shopfront(c: Ctx, w: SWall, s: Shop, storeyH: number) {
  const { k, g0 } = c, h = s.h ?? Math.max(2, Math.min(3, storeyH - 0.9)), fr = k.g.plain, frame = s.frame ?? "#2c3136";
  if (w.L < 2) return;
  let drew = false;
  for (const [a, b] of free(w, 0.4, w.L - 0.4, g0 + 0.2, g0 + h)) {
    if (b - a < 1.2) continue;
    const n = Math.max(1, Math.ceil((b - a) / (s.max ?? 5)));
    for (let i = 0; i < n; i++) {
      const x0 = a + ((b - a) * i) / n + (i ? 0.25 : 0), x1 = a + ((b - a) * (i + 1)) / n - (i < n - 1 ? 0.25 : 0), gr = groundAt(k, w.F, x0, x1);
      if (gr.hi > g0 + 0.9 || !open(c, w, (x0 + x1) / 2, g0 + 1)) continue;
      const y0 = Math.max(g0 + 0.35, gr.hi + 0.3);
      if (!claim(w, { x0, x1, y0, y1: g0 + h }, c.top, 0.02)) continue;
      drew = true;
      face(k.g.dark.setCol("#33434f"), w.F, x0, x1, gr.lo - 2.8, g0 + h, -0.04);
      slab(fr.setCol(s.kick ?? frame), w.F, x0, x1, gr.lo - 0.4, y0, 0.1);
      fr.setCol(frame);
      const m = Math.max(1, Math.round((x1 - x0) / (s.step ?? 1.7)));
      for (let j = 0; j <= m; j++) slab(fr, w.F, x0 + ((x1 - x0) * j) / m - 0.04, x0 + ((x1 - x0) * j) / m + 0.04, y0, g0 + h, 0.09);
      slab(fr, w.F, x0, x1, g0 + h - 0.08, g0 + h + 0.06, 0.1);
      slab(fr, w.F, x0, x1, g0 + h - 0.75, g0 + h - 0.69, 0.08);
      if (s.awning) awning(k, w, x0 - 0.1, x1 + 0.1, g0 + h + 0.35, 1.1, s.awning);
    }
  }
  if (!drew) return;
  if (s.band) slab(k.g.plain.setCol(s.band), w.F, 0.1, w.L - 0.1, g0 + h + 0.12, g0 + h + (s.bandH ?? 0.75), 0.07);
  const p = w.F.p(w.L / 2, g0 + h, -0.8);
  k.lights.push({ x: p[0], y: p[1], z: p[2], r: 3, color: "#ffe6bd" });
}

function awning(k: Kit, w: Wall, x0: number, x1: number, y0: number, d: number, col: string) {
  const g = k.g.plain.setCol(col), F = w.F;
  // its hem clears a head walking underneath: on a slope the awning goes up the wall rather than down to the walk
  const y = Math.max(y0, groundAt(k, F, x0, x1, -d).hi + 2.15 + 0.95);
  const q: [V3, V3, V3, V3] = [F.p(x0, y, -0.02), F.p(x1, y, -0.02), F.p(x1, y - 0.7, -d), F.p(x0, y - 0.7, -d)];
  g.quadOut(...q, -F.s, 1, -F.c);
  g.quadOut(...q, F.s, -1, F.c);
  face(g.setCol(col, 0.85), F, x0, x1, y - 0.95, y - 0.7, -d);
  for (const [x, s] of [[x0, -1], [x1, 1]] as const) g.triOut(F.p(x, y, -0.02), F.p(x, y - 0.7, -0.02), F.p(x, y - 0.7, -d), F.c * s, 0, -F.s * s);
}

/** What stands in front of a door: wooden porch, columned portico, hood, flat canopy, awning. The floor of a porch is
 *  the door's own landing, which buildFromSpec asks doors.ts to make that big. */
function porch(c: Ctx, w: SWall, x: number, sill: number, dw: number, p: Porch, door = x) {
  const { k } = c, F = w.F, H = p.h ?? 2.9;
  let small = p.as === "hood" || p.as === "awning" || p.as === "canopy", W = p.w ?? (p.fill ? w.L - 0.2 : small ? dw + 1.4 : p.as === "porch" ? Math.min(w.L, 5) : dw + 2.4), D = p.d ?? (small ? 1.3 : 2);
  // a walk or drive close in front: the porch comes in to meet it, and where there is no room for posts it is a hood
  const need = p.fill ? 1.1 : 0.1, fit = room(k, F, x - W / 2 - 0.1, x + W / 2 + 0.1, D + need + 0.2) - need + 0.1;
  if (fit < D && p.as !== "awning") {
    if (!small && fit < 1) {
      p = { ...p, as: "hood", posts: undefined, floors: undefined, rail: undefined };
      (small = true), (W = dw + 1.4), (D = Math.max(0.6, Math.min(1.3, fit)));
    } else D = Math.max(0.6, fit);
    if (fit < 0.75) p = { ...p, posts: undefined };
  }
  const col = p.col ?? "#f1eee6", roof = slateCol(p.roof ?? "#6f6b66"), g = k.g.plain, n = p.as === "porch" ? p.floors ?? 1 : 1, fh = 2.9;
  const y = sill + H + (n - 1) * fh, yS = sill + H;
  w.taken.push({ x0: Math.max(0.12, x - W / 2), x1: Math.min(w.L - 0.12, x + W / 2), y0: yS - 0.4, y1: y + (p.as === "portico" ? W * 0.2 + 0.7 : small ? 0.6 : 1.2) });
  if (p.as === "awning") return awning(k, w, x - W / 2, x + W / 2, yS + 0.6, D, p.col ?? "#2f3a44");
  if (p.as === "canopy") F.box(g.setCol(col), x, yS + 0.35, -D / 2, W, 0.28, D);
  if (p.as === "hood") {
    const s = k.g.slate.setCol(roof), rise = W * 0.35, yb = yS + 0.35;
    for (const q of [-1, 1]) {
      s.quadOut(F.p(x + q * (W / 2 + 0.1), yb, -D), F.p(x + q * (W / 2 + 0.1), yb, 0), F.p(x, yb + rise, 0), F.p(x, yb + rise, -D), F.c * q, 1, -F.s * q);
      F.box(g.setCol(col), x + q * (W / 2 - 0.1), yb - 0.7, -D / 2, 0.1, 0.7, D);
    }
    g.setCol(col).triOut(F.p(x - W / 2, yb, -D + 0.06), F.p(x + W / 2, yb, -D + 0.06), F.p(x, yb + rise - 0.05, -D + 0.06), -F.s, 0, -F.c);
  }
  if (small) {
    if (p.posts) for (const q of [-1, 1]) postAt(k, F, x + q * (W / 2 - 0.15), -D + 0.15, yS + 0.36, 0.14, col);
    return;
  }
  if (p.fill) {
    // the floor on a painted skirt down to the ground; the door's landing and steps come out of it
    let gy = sill;
    for (const [u, v] of [[x - W / 2, -D], [x + W / 2, -D], [x - W / 2, 0], [x + W / 2, 0]]) {
      const e = F.p(u, 0, v);
      gy = Math.min(gy, k.world.heightAt(e[0], e[2]));
    }
    F.box(g.setCol("#8f877d"), x, gy - 0.3, -D / 2, W, sill - gy + 0.27, D);
  }
  const np = Math.max(2, p.posts ?? (W > (p.fill ? 6.5 : 5) ? (p.fill ? 3 : 4) : 2)), z = -D + 0.22;
  for (let i = 0; i < np; i++) {
    const q = x - W / 2 + 0.2 + ((W - 0.4) * i) / (np - 1);
    if (Math.abs(q - door) < dw / 2 + 0.25) continue;
    if (p.as === "portico") {
      const e = F.p(q, 0, z), gy = Math.min(sill, k.world.heightAt(e[0], e[2])) - 0.2;
      column(k, F, q, z, gy, y - gy, 0.22, col);
    } else postAt(k, F, q, z, y, 0.16, col);
  }
  const bt = p.as === "portico" ? 0.55 : p.fill ? 0.42 : 0.3;
  F.box(g.setCol(col), x, y, -D / 2 - 0.05, W, bt, D + 0.1);
  for (let i = 1; i < n; i++) {
    const yd = yS + (i - 1) * fh;
    F.box(g.setCol(col), x, yd, -D / 2, W, 0.28, D);
    if (p.fill) F.box(g, x, yd + 0.28, -D + 0.1, W, 0.85, 0.12);
    else rail(k, F, x, W, D, yd + 0.28, col);
  }
  if (p.rail)
    for (const q of [-1, 1]) {
      const a = q < 0 ? x - W / 2 : x + dw / 2 + 0.6, e = q < 0 ? x - dw / 2 - 0.6 : x + W / 2;
      if (e - a < 0.5) continue;
      F.box(g.setCol(col), (a + e) / 2, sill + 0.8, z, e - a, 0.08, 0.08);
      for (let t = a; t < e; t += 0.25) F.box(g, t, sill, z, 0.04, 0.8, 0.04);
    }
  const yr = y + bt, o = 0.25, A = (sx: number, sz: number, yy: number) => F.p(x + sx, yy, sz), s = k.g.slate.setCol(roof);
  if (p.as === "portico") {
    const rise = W * 0.2;
    g.setCol(col).triOut(A(-W / 2, -D, yr), A(W / 2, -D, yr), A(0, -D, yr + rise), -F.s, 0, -F.c);
    for (const q of [-1, 1]) s.quadOut(A(q * (W / 2 + o), -D - 0.15, yr - 0.05), A(q * (W / 2 + o), 0.1, yr - 0.05), A(0, 0.1, yr + rise + 0.06), A(0, -D - 0.15, yr + rise + 0.06), F.c * q, 1, -F.s * q);
    return;
  }
  // low hipped roof leaning on the wall
  const hx = Math.min(W / 2, D) * 0.55, rise = 0.8;
  s.quadOut(A(-W / 2 - o, -D - o, yr), A(W / 2 + o, -D - o, yr), A(W / 2 - hx, 0.05, yr + rise), A(-W / 2 + hx, 0.05, yr + rise), -F.s, 1, -F.c);
  for (const q of [-1, 1]) s.triOut(A(q * (W / 2 + o), -D - o, yr), A(q * (W / 2 + o), 0.05, yr), A(q * (W / 2 - hx), 0.05, yr + rise), F.c * q, 0.6, -F.s * q);
}
function postAt(k: Kit, F: Frame, x: number, z: number, y1: number, s: number, col: string) {
  const p = F.p(x, 0, z);
  post(k, F, x, z, k.world.heightAt(p[0], p[2]) - 0.15, y1, s, col);
}
function rail(k: Kit, F: Frame, x: number, W: number, D: number, y: number, col: string, step = 0.28) {
  const g = k.g.plain.setCol(col);
  F.box(g, x, y + 0.95, -D + 0.06, W, 0.07, 0.07);
  for (const q of [-1, 1]) F.box(g, x + q * (W / 2 - 0.04), y + 0.95, -D / 2, 0.07, 0.07, D);
  for (let t = -W / 2; t <= W / 2; t += step) F.box(g, x + t, y, -D + 0.06, 0.04, 0.95, 0.04);
}

function balconies(c: Ctx, s: NonNullable<Spec["balconies"]>) {
  const { k, b, g0, top } = c, W = s.w ?? 2.6, D = s.d ?? 1.4, every = s.every ?? 7, col = s.col ?? "#c9c4ba", fl = storeys(c.s, b, g0, top);
  for (const w of pickWalls(c, s.on ?? "front")) {
    const n = Math.floor((w.L - 1) / every);
    for (let i = 0; i < n; i++)
      for (let f = s.from ?? 1; f < fl.length; f++) {
        const x = (w.L * (i + 0.5)) / n, y = fl[f].y, h = Math.min(2.3, fl[f].h - 0.45);
        if (!open(c, w, x, y) || !claim(w, { x0: x - W / 2, x1: x + W / 2, y0: y, y1: y + h }, top)) continue;
        windowQ(k, w.F, x - W / 2 + 0.3, x + W / 2 - 0.3, y + 0.05, y + h - 0.1, -0.03);
        w.F.box(k.g.plain.setCol(col), x, y - 0.18, -D / 2, W, 0.2, D);
        if (s.rail) rail(k, w.F, x, W, D, y, s.rail, y - g0 > 10 ? 1.2 : 0.28);
        else w.F.box(k.g.plain.setCol(col), x, y, -D + 0.04, W, 1, 0.08);
      }
  }
}

/** Projecting window bays running up the front. */
function bays(c: Ctx, s: NonNullable<Spec["bays"]>) {
  const { k, b, g0, top } = c, W = s.w ?? 2.8, D = s.d ?? 0.7, from = s.from ?? 1, fl = storeys(c.s, b, g0, top), m = s.mat ?? c.s.wall ?? "brick", q = pick(s.win ?? "pair")!;
  for (const w of pickWalls(c, s.on ?? "front")) {
    if (w.L < Math.max(W + 1, s.min ?? 0)) continue;
    const n = s.n ?? Math.max(1, Math.floor(w.L / (s.every ?? 6)));
    for (let i = 0; i < n; i++) {
      const x = (w.L * (i + 0.5)) / n, y1 = s.to !== undefined && s.to < fl.length ? fl[s.to].y : top - 0.3;
      let yb = from === 0 ? c.lo - 1 : fl[Math.min(from, fl.length - 1)].y - 0.2;
      // over a walk along the wall the bay starts a floor up, out of the way (an oriel), or not at all
      const gr = groundAt(k, w.F, x - W / 2, x + W / 2, -D - 0.1).lo, oriel = yb - gr < 2.3 && room(k, w.F, x - W / 2 - 0.1, x + W / 2 + 0.1, D + 0.2) < D + 0.15;
      if (oriel) yb = (fl.find((f) => f.y - 0.2 - gr >= 2.3)?.y ?? Infinity) - 0.2;
      if (y1 - yb < 2.4) continue;
      if (!open(c, w, x, c.hi + 1) || !claim(w, { x0: x - W / 2, x1: x + W / 2, y0: yb, y1 }, top)) continue;
      const g = k.g[m].setCol(s.col ?? c.s.col ?? "#ffffff");
      g.groundFn = isFac(m) ? SOLID : null;
      slab(g, w.F, x - W / 2, x + W / 2, yb, y1, D);
      g.groundFn = null;
      slab(k.g.plain.setCol(c.s.cope ?? "#d8d0c0"), w.F, x - W / 2 - 0.08, x + W / 2 + 0.08, y1, y1 + 0.15, D + 0.08);
      fl.forEach((f, j) => {
        const y = f.y + q.sill, h = Math.min(q.h, f.h - q.sill - 0.3);
        if (j < from || y + h > y1 - 0.1 || y < c.hi + 0.3 || y < yb + 0.2) return;
        win(k, w.F, x, y, Math.min(q.w, W - 0.5), h, { ...q.o, z: -D });
      });
      if (from === 0 && !oriel) for (const e of polyColliders(positive([[-1, 0], [1, 0], [1, 1], [-1, 1]].map(([a, d]) => flatXZ(w.F.p(x + (a * W) / 2, 0, -d * D)))), undefined, c.lo - 1, y1)) k.colliders.push(e);
    }
  }
}

function sign(c: Ctx, g: Sign) {
  const { k, b, g0 } = c, text = g.text ?? b.name ?? "", W = pickWalls(c, g.on ?? "door")[0];
  if (!W || !text) return;
  const h = g.h ?? (g.as === "letters" ? 0.4 : 0.7), w = g.w ?? Math.min(W.L - 0.4, Math.max(1.2, text.length * h * (g.as === "letters" ? 0.95 : 0.62)));
  const x = g.x !== undefined ? g.x * W.L : W === c.doorWall ? Math.max(w / 2 + 0.15, Math.min(W.L - w / 2 - 0.15, c.doorX)) : W.L / 2;
  const y = g0 + (g.y ?? 3.75);
  if (g.as === "blade") {
    const o = W.F.p(x, 0, -0.55);
    new Frame(o[0], 0, o[2], W.F.yaw + Math.PI / 2).box(k.g.plain.setCol(g.bg ?? "#2f3439"), 0, y - h / 2, 0, 0.95, h, 0.1);
    for (const q of [0.5, -0.5]) nameAt(k, new Frame(o[0], 0, o[2], W.F.yaw + q * Math.PI), text, 0, y, -0.06, 0.9, h * 0.95, g.col ?? "#ffffff", g.bg ?? "#2f3439", g.serif ?? false);
    return;
  }
  W.taken.push({ x0: Math.max(0.12, x - w / 2), x1: Math.min(W.L - 0.12, x + w / 2), y0: y - h * 0.6, y1: y + h * 0.6 });
  if (g.as === "letters") letters(k, W.F, text.toUpperCase(), x, y - h / 2, -0.02, h, g.col ?? "#e9e6de");
  else nameAt(k, W.F, text, x, y, -0.13, w, h, g.col ?? "#ffffff", g.bg ?? "#2f3439", g.serif ?? false);
}

const list = <T>(v: T | T[] | undefined): T[] => (v === undefined ? [] : Array.isArray(v) ? v : [v]);

/** A roof (or any body) whose corners stand at different heights, with walls down to y0: folded and shed roofs. */
export function wedge(k: Kit, pts: V3[], y0: number, roof: { mat: MatKey; col: string }, wall: { mat: MatKey; col: string }) {
  const n = pts.length, cx = pts.reduce((a, p) => a + p[0], 0) / n, cz = pts.reduce((a, p) => a + p[2], 0) / n;
  const r = k.g[roof.mat].setCol(roof.col), g = k.g[wall.mat].setCol(wall.col);
  for (let i = 1; i + 1 < n; i++) r.triOut(pts[0], pts[i], pts[i + 1], 0, 1, 0);
  g.groundFn = isFac(wall.mat) ? SOLID : null;
  pts.forEach((a, i) => {
    const b = pts[(i + 1) % n], mx = (a[0] + b[0]) / 2 - cx, mz = (a[2] + b[2]) / 2 - cz, L = Math.hypot(b[0] - a[0], b[2] - a[2]);
    g.quadOut([a[0], y0, a[2]], [b[0], y0, b[2]], b, a, mx, 0, mz, [0, 0, L, 0, L, b[1] - y0, 0, a[1] - y0]);
  });
  g.groundFn = null;
}

/** Build a footprint from its row. generic: buildGeneric, for rows with printed windows. */
export function buildFromSpec(k: Kit, b: Building, row: Spec, generic?: (k: Kit, b: Building, fk: FacadeKind, o?: { landing?: { w: number; d: number } }) => void) {
  const s: Spec = { ...PRESET[row.kind ?? presetFor(b, typeof row.year === "number" ? row.year : undefined)], ...row };
  const ring = positive(clean(b.poly));
  if (ring.length < 3 || signedArea(ring) < 4) return;
  const holes = (b.holes ?? []).map((h) => negative(clean(h))).filter((h) => h.length >= 3);
  const { lo, hi } = groundRange(k.world, ring), i0 = k.doors.length, H = Math.max(2.6, s.h ?? b.height ?? 9), top = Math.max(lo + H, hi + Math.min(H, 2.8));
  let seed = 7;
  for (let i = 0; i < b.id.length; i++) seed = (seed * 31 + b.id.charCodeAt(i)) >>> 0;
  const porches = list(s.porch), own = porches.find((p) => !p.at);
  let deck = own && (own.as === "porch" || own.as === "portico") ? { w: own.fill ? 2 : own.w ?? 5, d: own.d ?? 2 } : undefined;
  const m = deck && mainDoor(k.world, b);
  if (deck && m) {
    // the porch floor stops where a walk or drive begins, as the porch itself does
    // (a house porch leaves room for its steps)
    const need = own?.fill ? 1.1 : 0.1, fit = room(k, new Frame(m.x, 0, m.z, Math.atan2(-m.nx, -m.nz)), -deck.w / 2 - 0.1, deck.w / 2 + 0.1, deck.d + need + 0.2) - need + 0.1;
    if (fit < deck.d) deck = fit < 1 ? undefined : { w: deck.w, d: fit };
  }
  if (s.print && generic) generic(k, { ...b, style: undefined, height: H, tint: s.col, trim: s.cope, levels: s.floors ?? b.levels, roof: s.roof ? (s.roof.as === "flat" ? "flat" : s.roof.as === "hip" ? "hip" : "gable") : b.roof, roofHeight: s.roof?.rise ?? b.roofHeight }, s.print, { landing: deck });
  else {
    // doors.ts lays the landings and steps; the doors themselves are drawn here, so that one with a walk running
    // along its wall sits back in its opening instead of standing out on the walk
    buildingDoors(k, { ...b, trim: s.trim ?? b.trim }, { look: false, main: { landing: deck } });
    const known = doorsOf(k.world, b).length > 0;
    let seed = 0;
    for (let i = 0; i < b.id.length; i++) seed = (seed * 31 + b.id.charCodeAt(i)) >>> 0;
    for (const d of k.doors.slice(i0)) {
      const kind = (d.kind ?? "glass1") as Parameters<typeof drawDoor>[2]["kind"], w = d.w ?? 1.2, mx = d.x - d.nx * 0.5, mz = d.z - d.nz * 0.5;
      const F0 = new Frame(mx, d.y, mz, Math.atan2(-d.nx, -d.nz)), tight = room(k, F0, -w / 2 - 0.4, w / 2 + 0.4, 0.45) < 0.45;
      const sink = tight ? (kind.startsWith("glass") ? 0.24 : 0.15) : 0, F = sink ? new Frame(mx - d.nx * sink, d.y, mz - d.nz * sink, F0.yaw) : F0;
      drawDoor(k, F, { kind, w, main: d.main }, { trim: s.trim ?? b.trim, seed });
      if ((own ? false : s.canopy) ?? (d.main && kind.startsWith("glass") && !b.features?.includes("granite"))) F0.box(k.g.plain.setCol("#3a3f45"), 0, 3.2, -0.85, w + 1.1, 0.2, 1.7);
      if (d.main || known) k.lights.push({ x: mx + d.nx * 0.9, y: d.y + 2.9, z: mz + d.nz * 0.9, r: d.main ? 2.4 : 1.5, color: "#ffd59a" });
    }
  }
  const ws = toWalls(ring), doors = k.doors.slice(i0);
  const c: Ctx = { k, b, s, ring, holes, walls: ws, lo, hi, g0: hi + 0.1, top, doorX: 0, r: rng(seed) };
  for (const d of doors) {
    const x = d.x - d.nx * 0.5, z = d.z - d.nz * 0.5, w = pickWalls({ walls: ws }, [x, z])[0];
    if (!w) continue;
    const t = along(w, x, z), p = w.F.p(t, 0, 0);
    if (Math.hypot(p[0] - x, p[2] - z) > 1.2) continue;
    const hw = (d.w ?? 1.2) / 2 + 0.5;
    w.taken.push({ x0: Math.max(0.12, t - hw), x1: Math.min(w.L - 0.12, t + hw), y0: d.y - 1.5, y1: d.y + 3.3 });
    if (d.main || !c.main) (c.main = d), (c.doorWall = w), (c.doorX = t);
  }
  // the main floor is at the main door's sill; with a door at the foot of a slope, count storeys from there
  if (c.main) c.g0 = c.main.y;
  const fl = storeys(s, b, c.g0, top);
  for (const p of porches) {
    const w = p.at ? pickWalls(c, p.at)[0] : c.doorWall, d = p.at ? doors.find((q) => Math.hypot(q.x - p.at![0], q.z - p.at![1]) < 4) : c.main;
    if (w && (d || p.at)) porch(c, w, p.at ? along(w, p.at[0], p.at[1]) : p.fill ? w.L / 2 : c.doorX, d?.y ?? c.g0, d?.w ?? 1.2, p, p.at ? undefined : c.doorX);
  }
  for (const g of list(s.sign)) sign(c, g);
  if (s.shop) for (const w of pickWalls(c, s.shop.on ?? "front")) shopfront(c, w, s.shop, fl[0].h);
  for (const q of s.sides ?? []) if (q.shop) for (const w of pickWalls(c, q.on)) shopfront(c, w, q.shop, fl[0].h);
  if (!s.print) {
    if (s.bays) bays(c, s.bays);
    if (s.balconies) balconies(c, s.balconies);
    const rt = body(c, s, ring, holes, ws, top, s.sides);
    for (const q of polyColliders(ring, holes, lo - 1.2, (rt + top) / 2 + 0.3, 0.9)) k.colliders.push(q);
    // wings and towers: the row's, or the ones measured from the air (Building.parts)
    const measured = (b.parts ?? []).map((p): NonNullable<Spec["parts"]>[0] => ({ poly: p.poly, h: p.height + lo - c.g0, roof: { as: p.roof === "gable" || p.roof === "hip" ? p.roof : "flat", rise: p.roofHeight, col: s.roof?.col } }));
    for (const p of s.parts ?? measured) {
      const r2 = positive(clean(p.poly)), t2 = c.g0 + p.h, up = p.from !== undefined ? c.g0 + p.from : top - 0.05;
      if (r2.length < 3 || t2 < up + 0.4) continue;
      const w2 = toWalls(r2), { wall, col, upper, gh, win, cornice, cope } = s, fh = fl[fl.length - 1].h;
      body({ ...c, walls: w2, b: { ...b, levels: undefined } }, { wall, col, upper, gh: gh ?? fl[0].h, win, cornice, cope, floors: Math.max(1, Math.round((p.h - fl[0].h) / fh) + 1), units: 0, ...p }, r2, [], w2, t2, p.sides ?? s.sides, up);
      for (const q of polyColliders(r2, undefined, up, t2 + 0.4, 0.9)) k.colliders.push(q);
      for (const w of w2) specLog.push({ id: b.id, L: w.L, top: t2, taken: w.taken });
    }
  }
  s.extra?.(c);
  for (const w of ws) specLog.push({ id: b.id, L: w.L, top, taken: w.taken });
}
