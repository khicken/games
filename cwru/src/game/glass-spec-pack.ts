// A building's GlassSpec as numbers for the shaders. One packing serves both sides: the outside reads it from a data
// texture (one column per building, by its room-book index, no new materials or draw calls), the inside from the
// interior window uniforms (interiors-view.ts). window-audit compares the two.
import * as THREE from "three";
import type { GlassKind, GlassSpec } from "./glass-spec";

export const KINDS: GlassKind[] = ["curtain", "ribbon", "punched", "storefront", "arched", "leaded", "glassblock"];
export const PATTERNS = ["", "frit", "frosted", "stained"] as const;
export const BEHINDS = ["", "lobby", "blinds", "offices", "classrooms", "dorm", "dark", "stair"] as const;
/** Texels per building: tint+reflect, frame+mullion, pane+clarity+pattern, spandrel+behind, kind+window, ground part. */
export const SPEC_ROWS = 6;
const COLS = 1024;

const lin = (hex: number) => {
  const c = new THREE.Color(hex); // three converts the sRGB hex to linear working colour
  return [c.r, c.g, c.b];
};

type Flat = Omit<GlassSpec, "parts" | "src">;
/** The spec with one of its parts laid over it. */
export const withPart = (s: GlassSpec, p?: Partial<Flat>): GlassSpec => (p ? { ...s, ...p, pane: { ...s.pane, ...p.pane } } : s);

/** The 6 x 4 numbers of one spec (ground part slot filled in by the texture). */
export function packSpec(s: GlassSpec): number[] {
  const w = s.window;
  return [
    ...lin(s.tint), s.reflect,
    ...lin(s.frame), s.mullion,
    s.pane.w, s.pane.h, s.clarity, s.pattern ? PATTERNS.indexOf(s.pattern) : 0,
    ...(s.spandrel !== undefined ? lin(s.spandrel) : [-1, -1, -1]), s.behind ? BEHINDS.indexOf(s.behind) : 0,
    KINDS.indexOf(s.kind), w?.w ?? 0, w?.sill ?? 0, w?.head ?? 0,
    -1, 0, rhythmOf(s)?.spacing ?? 0, 0,
  ];
}

/** The window rhythm a spec sets on a printed wall (punched, arched or leaded with a window size): the shader
 *  (buildings-glass.ts, REMAP) and glass-openings.ts draw spec windows in place of the painted bays. */
export function rhythmOf(s: GlassSpec) {
  const w = s.window;
  // only from photos: the type defaults (data/glass-specs.ts) keep each facade's own painted bays
  if (/^default by building type/.test(s.src)) return null;
  if (!w || !(s.kind === "punched" || s.kind === "arched" || s.kind === "leaded")) return null;
  if (!(w.w > 0.1 && w.spacing > w.w + 0.1 && w.head > w.sill + 0.3)) return null;
  return w;
}
// ---- where a part sits, from its free-text `where` (data/glass-specs-*.ts) ----
const FACE = /\b(north|south|east|west)\b/i;
const GROUND = /\b(ground|storefronts?|street|lobby|base|podium|basement|cellar)\b/i;
const UPPER = /\bupper[- ](floors?|storeys?|stories|levels?)\b/i;
/** Which band of the building a part covers: every face looking one way, the ground storey (below 4.2 m), the
 *  storeys over it, or none the game can place (a named bay, stair, wing or street side: drawn with the main spec). */
export function partPlace(where: string): "face" | "ground" | "upper" | null {
  if (FACE.test(where)) return "face";
  if (UPPER.test(where)) return "upper";
  if (GROUND.test(where)) return "ground";
  return null;
}
/** A part that covers a band of storeys from the ground ("ground floor", "storefront", "base", "lobby"). */
export const groundPart = (s: GlassSpec) => s.parts?.find((p) => partPlace(p.where) === "ground");
/** A part that covers the storeys over the ground one ("upper floors", "upper storey"). */
export const upperPart = (s: GlassSpec) => s.parts?.find((p) => partPlace(p.where) === "upper");
/** A spec over the ground storey, and in it (the two bands the outside's table holds per slot). */
export const aboveGround = (s: GlassSpec) => withPart(s, upperPart(s)?.spec);
export function inGround(s: GlassSpec): GlassSpec | null {
  const g = groundPart(s);
  return g ? withPart(s, g.spec) : upperPart(s) ? s : null;
}
/** A landmark's own mullion geometry: the spec's frame colour (#rrggbb) and bar width (m), in the ground storey or over it. */
export function mullOf(s: GlassSpec, ground: boolean) {
  const t = ground ? (inGround(s) ?? s) : aboveGround(s);
  return { col: "#" + t.frame.toString(16).padStart(6, "0"), w: t.mullion };
}
/** A part that covers the faces looking one way ("north face", "south side", ...). */
export function facePart(s: GlassSpec, nx: number, nz: number) {
  for (const p of s.parts ?? []) {
    const m = FACE.exec(p.where);
    if (!m) continue;
    const [dx, dz] = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] }[m[1].toLowerCase() as "north"]!;
    if (nx * dx + nz * dz > 0.7) return p;
  }
  return undefined;
}

// ---- the outside's table: specs by room-book index; slot 0 = no building (door leaves, lobby glass of a landmark) ----
const slots: GlassSpec[] = [];
const faceSlots = new Map<string, number>(); // "index:part" -> slot
let base = 0;
const N0: GlassSpec = { src: "neutral", kind: "storefront", tint: 0x4c5c62, reflect: 0.25, clarity: 0.9, frame: 0xa9adb0, mullion: 0.05, pane: { w: 1.6, h: 3 } };

/** Every building's spec in order of its room-book index; parts get slots after the buildings. */
export function resetSpecs() {
  slots.length = 0;
  slots.push(N0);
  faceSlots.clear();
  base = 0;
  tex = null;
}
export function noteSpec(i: number, s: GlassSpec) {
  slots[i] = s;
  base = Math.max(base, i + 1);
  tex = null;
}
/** The spec a building's room-book index stands for (slot 0 = neutral). */
export const specAt = (i: number) => slots[i] ?? N0;
/** A building's spec as seen on a face looking (nx, nz): its face part laid over it. */
export function specOf(i: number, nx: number, nz: number): GlassSpec {
  const s = specAt(i), p = facePart(s, nx, nz);
  return aboveGround(p ? withPart(s, p.spec) : s);
}
/** A room's glass on each of its walls (dir as interiors/kit.ts, the room turned by yaw): the wall's face part, then
 *  the ground storey's part, the order the outside's table lays them (specTable). */
export function roomGlass(s: GlassSpec, yaw: number): (dir: 0 | 1 | 2 | 3) => GlassSpec {
  const co = Math.cos(yaw), si = Math.sin(yaw);
  const V = (lx: number, lz: number): [number, number] => [lx * co + lz * si, -lx * si + lz * co];
  return (dir) => {
    const [nx, nz] = dir === 0 ? V(0, -1) : dir === 1 ? V(0, 1) : dir === 2 ? V(-1, 0) : V(1, 0);
    const p = facePart(s, nx, nz), f = p ? withPart(s, p.spec) : s;
    return inGround(f) ?? f; // the rooms are on the ground storey
  };
}
/** The slot a vertex reads: the building's own, or one of its face parts. */
export function slotFor(i: number, nx: number, nz: number) {
  const s = slots[i];
  const p = s && facePart(s, nx, nz);
  if (!p) return i;
  const key = i + ":" + p.where;
  let k = faceSlots.get(key);
  if (k === undefined) {
    k = Math.max(slots.length, base);
    slots[k] = withPart(s, p.spec);
    faceSlots.set(key, k);
    tex = null;
  }
  return k;
}

let tex: THREE.DataTexture | null = null;
const holder = { value: null as THREE.DataTexture | null };
/** The uniform the glass shaders read (filled by specTexture once the buildings are in). */
export const SPEC_UNIFORM = holder;
/** Floats of the table: column i % 1024, rows (i / 1024) * 6 .. + 5. */
export function specTable(): { data: Float32Array; w: number; h: number } {
  const n = Math.max(1, slots.length), w = Math.min(COLS, n), h = Math.ceil(n / COLS) * SPEC_ROWS;
  const data = new Float32Array(w * h * 4);
  const put = (k: number, v: number[]) => {
    const x = k % COLS, y0 = Math.floor(k / COLS) * SPEC_ROWS;
    for (let r = 0; r < SPEC_ROWS; r++) data.set(v.slice(r * 4, r * 4 + 4), ((y0 + r) * w + x) * 4);
  };
  const extra: [number, GlassSpec][] = [];
  for (let k = 0; k < slots.length; k++) {
    const s = slots[k] ?? N0, v = packSpec(aboveGround(s)), g = inGround(s);
    if (g) {
      const j = slots.length + extra.length;
      extra.push([j, g]);
      v[20] = j;
      v[21] = 4.2; // the ground storey
    }
    put(k, v);
  }
  if (extra.length) {
    // ground parts sit past the end: grow the table and write them
    const all = slots.length + extra.length, w2 = Math.min(COLS, all), h2 = Math.ceil(all / COLS) * SPEC_ROWS;
    const d2 = new Float32Array(w2 * h2 * 4);
    for (let k = 0; k < slots.length; k++) {
      const x = k % COLS, y0 = Math.floor(k / COLS) * SPEC_ROWS;
      for (let r = 0; r < SPEC_ROWS; r++) {
        const from = ((y0 + r) * w + x) * 4, to = ((y0 + r) * w2 + x) * 4;
        d2.set(data.subarray(from, from + 4), to);
      }
    }
    for (const [j, s] of extra) {
      const x = j % COLS, y0 = Math.floor(j / COLS) * SPEC_ROWS, v = packSpec(s);
      for (let r = 0; r < SPEC_ROWS; r++) d2.set(v.slice(r * 4, r * 4 + 4), ((y0 + r) * w2 + x) * 4);
    }
    return { data: d2, w: w2, h: h2 };
  }
  return { data, w, h };
}
export function specTexture(): THREE.DataTexture {
  if (tex) return tex;
  const { data, w, h } = specTable();
  tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.FloatType);
  tex.minFilter = tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  holder.value?.dispose();
  holder.value = tex;
  return tex;
}
resetSpecs();
specTexture(); // slot 0 only, until the buildings are in
