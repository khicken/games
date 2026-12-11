// Shared by build-trees.mjs and tree-audit.mjs: where a trunk may stand, from the game's own map.
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url)), DATA = join(HERE, "../src/game/data");
const load = (n) => import(pathToFileURL(join(DATA, n)).href);
const XZ = (pts) => pts.map(([x, z]) => ({ x, z }));
const raw = await load("campus.ts");
export const CAMPUS_EXTRA = raw.CAMPUS_EXTRA;
export const CAMPUS = {
  bounds: raw.CAMPUS.bounds,
  zones: raw.CAMPUS.zones,
  buildings: raw.CAMPUS.buildings.map((b) => ({ ...b, poly: XZ(b.poly), holes: b.holes?.map(XZ) })),
  paths: raw.CAMPUS.paths.map((p) => ({ ...p, pts: XZ(p.pts) })),
  areas: raw.CAMPUS.areas.map((a) => ({ ...a, poly: XZ(a.poly) })),
};
const DOORS = existsSync(join(DATA, "doors.ts")) ? (await load("doors.ts")).DOORS : {};
export const doorCount = Object.values(DOORS).reduce((n, d) => n + d.length, 0);

/** Built walls beyond the footprints and spots under built roofs (scripts/trees-built.mjs), in decimetres. */
export const BUILT = existsSync(join(HERE, "trees-built.json")) ? JSON.parse(readFileSync(join(HERE, "trees-built.json"), "utf8")) : { walls: [], roof: [] };

const B = CAMPUS.bounds, C = 0.25;
export const W = Math.ceil((B.maxX - B.minX) / C), H = Math.ceil((B.maxZ - B.minZ) / C);
const cx = (x) => Math.floor((x - B.minX) / C), cz = (z) => Math.floor((z - B.minZ) / C);
/** Bits of a mask cell. */
export const BLD = 1, ROAD = 2, WALK = 4, STEPS = 8, COURT = 16, WATER = 32, RAIL = 64, DOOR = 128, PARKING = 256;
export const NAMES = { [BLD]: "building", [ROAD]: "road", [WALK]: "path or sidewalk", [STEPS]: "steps", [COURT]: "court or field", [WATER]: "water", [RAIL]: "rail", [DOOR]: "doorway", [PARKING]: "parking" };

function polyFill(m, rings, bit) {
  let z0 = Infinity, z1 = -Infinity;
  for (const r of rings) for (const p of r) { z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
  for (let j = Math.max(0, cz(z0)); j <= Math.min(H - 1, cz(z1)); j++) {
    const z = B.minZ + (j + 0.5) * C, xs = [];
    for (const r of rings) for (let i = 0, k = r.length - 1; i < r.length; k = i++) if (r[k].z > z !== r[i].z > z) xs.push(r[k].x + ((r[i].x - r[k].x) * (z - r[k].z)) / (r[i].z - r[k].z));
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) for (let c = Math.max(0, Math.ceil((xs[k] - B.minX) / C - 0.5)); c <= Math.min(W - 1, Math.floor((xs[k + 1] - B.minX) / C - 0.5)); c++) m[j * W + c] |= bit;
  }
}
function capsule(m, a, b, r, bit) {
  const dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz || 1e-9, r2 = r * r;
  for (let j = Math.max(0, cz(Math.min(a.z, b.z) - r)); j <= Math.min(H - 1, cz(Math.max(a.z, b.z) + r)); j++)
    for (let c = Math.max(0, cx(Math.min(a.x, b.x) - r)); c <= Math.min(W - 1, cx(Math.max(a.x, b.x) + r)); c++) {
      const x = B.minX + (c + 0.5) * C, z = B.minZ + (j + 0.5) * C, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / L2));
      if ((x - a.x - t * dx) ** 2 + (z - a.z - t * dz) ** 2 <= r2) m[j * W + c] |= bit;
    }
}
const line = (m, pts, r, bit) => { for (let i = 0; i + 1 < pts.length; i++) capsule(m, pts[i], pts[i + 1], r, bit); };

/** What is underfoot, everything grown by `wall` (buildings), `road` and `walk` metres. */
export function buildMask({ wall, road, walk }) {
  const m = new Uint16Array(W * H), X = CAMPUS_EXTRA;
  CAMPUS.paths.forEach((p, i) => {
    if (X.pathFlags?.[i] & 64) return; // inside a skywalk
    const hw = Math.max(p.width / 2, ...(p.sides ?? []));
    if (p.kind === "rail") line(m, p.pts, hw + 1.6, RAIL);
    else if (p.kind === "road" || p.kind === "major" || p.kind === "service") line(m, p.pts, hw + road, ROAD);
    else line(m, p.pts, hw + walk, p.kind === "steps" ? STEPS | WALK : WALK);
  });
  for (const a of CAMPUS.areas) {
    const bit = a.kind === "water" ? WATER : a.kind === "sports" ? COURT : a.kind === "parking" ? PARKING : 0;
    if (!bit) continue;
    polyFill(m, [a.poly], bit);
    if (bit === WATER && walk) line(m, [...a.poly, a.poly[0]], 0.5, bit);
  }
  for (const s of X.streams ?? []) {
    const pts = [];
    for (let i = 0; i + 2 < s.pts.length; i += 3) pts.push({ x: s.pts[i], z: s.pts[i + 2] });
    line(m, pts, s.w / 2 + walk, WATER);
  }
  for (const p of X.ground?.platforms ?? []) polyFill(m, [XZ(p.poly)], RAIL);
  for (const b of CAMPUS.buildings) {
    polyFill(m, [b.poly, ...(b.holes ?? [])], BLD);
    if (wall) line(m, [...b.poly, b.poly[0]], wall, BLD);
  }
  if (wall) for (const [ax, az, bx, bz] of BUILT.walls) capsule(m, { x: ax / 10, z: az / 10 }, { x: bx / 10, z: bz / 10 }, wall, BLD);
  for (const [x, z] of BUILT.roof) capsule(m, { x: x / 10, z: z / 10 }, { x: x / 10, z: z / 10 }, 0.5, BLD);
  // 3.5 m straight out from every door, as wide as the door plus a shoulder each side
  for (const rows of Object.values(DOORS)) for (const [x, z, brg, w] of rows) {
    const a = (brg * Math.PI) / 180, dx = Math.sin(a), dz = -Math.cos(a), hw = w / 2 + 0.3 + walk;
    capsule(m, { x, z }, { x: x + dx * (3.5 - hw * 0.5), z: z + dz * (3.5 - hw * 0.5) }, hw, DOOR);
  }
  return m;
}
export const at = (m, x, z) => { const c = cx(x), r = cz(z); return c < 0 || r < 0 || c >= W || r >= H ? BLD : m[r * W + c]; };

// ---- distance to the nearest wall
const CELL = 16, grid = new Map();
const WALLS = [...CAMPUS.buildings.map((b) => b.poly), ...BUILT.walls.map(([ax, az, bx, bz]) => [{ x: ax / 10, z: az / 10 }, { x: bx / 10, z: bz / 10 }])];
WALLS.forEach((poly, bi) => {
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length];
    for (let gx = Math.floor((Math.min(p.x, q.x) - 12) / CELL); gx <= Math.floor((Math.max(p.x, q.x) + 12) / CELL); gx++)
      for (let gz = Math.floor((Math.min(p.z, q.z) - 12) / CELL); gz <= Math.floor((Math.max(p.z, q.z) + 12) / CELL); gz++) {
        const k = gx * 4096 + gz;
        (grid.get(k) ?? grid.set(k, []).get(k)).push([p.x, p.z, q.x, q.z, bi]);
      }
  }
});
/** Distance to the nearest wall (12 m at most), unit vector away from it, and the building. */
export function wallAt(x, z) {
  let best = { d: 12, nx: 0, nz: 0, b: -1 };
  for (const [ax, az, bx, bz, bi] of grid.get(Math.floor(x / CELL) * 4096 + Math.floor(z / CELL)) ?? []) {
    const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1e-9)));
    const ex = x - ax - t * dx, ez = z - az - t * dz, d = Math.hypot(ex, ez);
    if (d < best.d) best = { d, nx: ex / (d || 1), nz: ez / (d || 1), b: bi };
  }
  return best;
}
/** Widest crown (m) a trunk here may carry: it may brush 0.5 m into a wall line, no more. */
export const crownRoom = (x, z) => { const w = wallAt(x, z); return w.b < 0 ? Infinity : w.d + 0.5; };

/** data/trees.ts columns. */
export const SPECIES = ["maple", "norway", "oak", "honeylocust", "plane", "elm", "linden", "ginkgo", "tulip", "cherry", "crabapple", "magnolia", "redbud", "pear", "spruce", "pine"];
