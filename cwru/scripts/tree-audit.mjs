// Fails if any tree in src/game/data/trees.ts stands where none can: on a building, road, sidewalk, path, steps,
// doorway, court, water or rail; on top of another tree; or with its crown through a wall.
// Run: node scripts/tree-audit.mjs
import { at, BLD, buildMask, CAMPUS, COURT, crownRoom, DOOR, NAMES, RAIL, ROAD, STEPS, WALK, WATER } from "./trees-lib.mjs";
const { TREES } = await import("../src/game/data/trees.ts");
const m = buildMask({ wall: 0, road: 0, walk: 0 }), bad = {}, ex = {};
const fail = (k, t) => { bad[k] = (bad[k] ?? 0) + 1; (ex[k] ??= []).push(`${t.x.toFixed(1)},${t.z.toFixed(1)}`); };
// the map itself must be there: an empty mask would pass everything
{ const n = {}; for (const v of m) for (const bit of [BLD, ROAD, WALK, STEPS, COURT, WATER, RAIL]) if (v & bit) n[bit] = (n[bit] ?? 0) + 1;
  for (const bit of [BLD, ROAD, WALK, STEPS, COURT, WATER, RAIL]) if (!(n[bit] > 2000)) { console.log("FAIL: the map has no " + NAMES[bit] + " (audit is blind)"); process.exit(1); } }
const cells = new Map();
for (const t of TREES) {
  const b = at(m, t.x, t.z);
  for (const bit of [BLD, ROAD, WALK, STEPS, COURT, WATER, RAIL, DOOR]) if (b & bit) fail("trunk on " + NAMES[bit], t);
  if (t.r > crownRoom(t.x, t.z) + 0.15) fail("crown through a wall", t);
  if (!(t.h >= 2 && t.h <= 45) || !(t.r >= 0.7 && t.r <= 9.1)) fail("impossible size", t);
  const gx = Math.floor(t.x / 4), gz = Math.floor(t.z / 4);
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const o of cells.get((gx + i) * 4096 + gz + j) ?? []) if (Math.hypot(o.x - t.x, o.z - t.z) < 1.3) fail("two trunks in one spot", t);
  const k = gx * 4096 + gz; (cells.get(k) ?? cells.set(k, []).get(k)).push(t);
}
if (TREES.some((t) => t.x < CAMPUS.bounds.minX || t.x > CAMPUS.bounds.maxX || t.z < CAMPUS.bounds.minZ || t.z > CAMPUS.bounds.maxZ)) fail("outside the map", TREES[0]);
console.log(`${TREES.length} trees checked`);
for (const k in bad) console.log(`FAIL ${k}: ${bad[k]} (${ex[k].slice(0, 6).join("  ")})`);
if (Object.keys(bad).length) process.exit(1);
console.log("OK: every trunk on open ground, no doubles, no crown through a wall");
