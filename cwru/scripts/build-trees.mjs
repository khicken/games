// Step 2 of 2 of the tree map: real trees (trees-lidar.json) + the game's map -> src/game/data/trees.ts.
// Rerun after campus.ts or doors.ts changes (a second or ten): node scripts/build-trees.mjs && node scripts/tree-audit.mjs
//
// Every tree comes from a crown measured by LiDAR and / or a trunk mapped in OpenStreetMap. This step only
// (a) joins duplicates, (b) keeps trunks off buildings, pavement, steps, doorways, courts, water and rail: a trunk that
// lands on one moves to the nearest real ground (a street tree ends up in its tree lawn) or is left out, (c) trims
// crowns that would poke through a wall, (d) names the species. Same input, same output: no random numbers.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { at, BLD, buildMask, CAMPUS, COURT, crownRoom, doorCount, DOOR, PARKING, RAIL, ROAD, SPECIES, STEPS, WALK, wallAt, WATER } from "./trees-lib.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const read = (n) => JSON.parse(readFileSync(join(HERE, n), "utf8"));
const hash = (x, z, k) => { const s = Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453; return s - Math.floor(s); };
const stats = {};
const count = (k) => (stats[k] = (stats[k] ?? 0) + 1);

// low LiDAR-only bumps are bushes, fences, poles and stray branches, not trees
const bush = (t) => t.src === 0 && (t.r < 1.6 || t.h < 4 || (t.h < 5.5 && t.r < 1.9));
let trees = read("trees-lidar.json").map(([x, z, h, r, src, ev, name]) => ({ x: x / 10, z: z / 10, h: h / 10, r: r / 10, src, ev: ev.replace("E", ""), ever: ev[0] === "E", name })).filter((t) => !bush(t) || (count("left out: bush or pole"), false));
// cleared for the Susi Building (bare soil in the county's fall 2026 aerial; its switchback walk runs through it)
const SUSI = [[-101, 7], [-92, 8], [-84, 20], [-122, 50], [-77, 102], [-91, 102], [-131, 56], [-128, 25], [-117, 20]];
const inSusi = (x, z) => SUSI.reduce((on, [ax, az], i) => { const [bx, bz] = SUSI[(i + 1) % SUSI.length]; return (az > z) !== (bz > z) && x < ((bx - ax) * (z - az)) / (bz - az) + ax ? !on : on; }, false);
trees = trees.filter((t) => !inSusi(t.x, t.z));
// mapped in OSM but not a crown in 2019: planted since, so still young
for (const t of trees) if (t.src === 2) { t.h = 3.6 + hash(t.x, t.z, 1) * 1.6; t.r = t.h * 0.32; }

// ---- (a) one trunk per tree: mapped trunks first, then the biggest crowns
const G = 12, cells = new Map();
const near = function* (x, z) { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) yield* cells.get((Math.floor(x / G) + i) * 4096 + Math.floor(z / G) + j) ?? []; };
const put = (t) => { const k = Math.floor(t.x / G) * 4096 + Math.floor(t.z / G); (cells.get(k) ?? cells.set(k, []).get(k)).push(t); };
trees.sort((a, b) => (a.src === 0) - (b.src === 0) || b.r - a.r || a.x - b.x || a.z - b.z);
const ZONE = CAMPUS.zones ?? [];
const free = buildMask({ wall: 0.9, road: 0.55, walk: 0.45 }), strict = buildMask({ wall: 0.6, road: 0.15, walk: 0.15 });
const HARD = BLD | ROAD | WALK | STEPS | COURT | WATER | RAIL | DOOR;
const ok = (m, x, z, park) => !(at(m, x, z) & (park ? HARD : HARD | PARKING));
const kerb = buildMask({ wall: 0, road: 2.5, walk: 0 });
const out = [];
for (const t of trees) {
  // (b) trunk on real ground. A LiDAR peak is the crown's top, not its foot, so it may move a little further.
  const reach = t.src ? 2.4 : Math.min(3.2, 1.2 + t.r * 0.45);
  let best = null;
  const park = t.src > 0; // a trunk somebody mapped inside a car park stands on a planting island
  search: for (const m of [free, strict])
    for (let d = 0; d <= reach; d += 0.25) {
      const n = d ? Math.max(8, Math.round(d * 20)) : 1;
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2, x = t.x + Math.cos(a) * d, z = t.z + Math.sin(a) * d;
        if (!ok(m, x, z, park)) continue;
        // of the spots at this distance, the one with most room for the crown
        const room = Math.min(crownRoom(x, z), t.r);
        if (!best || room > best.room + 0.2) best = { x, z, d, room };
      }
      if (best) break search;
    }
  if (!best) { const b = at(strict, t.x, t.z); count("left out: on " + (b & BLD ? "a building" : b & (ROAD | PARKING) ? "a road or car park" : b & RAIL ? "the railway" : b & WATER ? "water" : b & COURT ? "a court or field" : "a path")); continue; }
  // (c) crown against the walls. Step back (up to 2 m) if the wall leaves too little, then trim, then leave out.
  let { x, z } = best;
  const minR = Math.max(1, t.h * 0.17);
  for (let s = 0; s < 8 && crownRoom(x, z) < Math.min(t.r, minR * 1.5); s++) {
    const w = wallAt(x, z), nx = x + w.nx * 0.25, nz = z + w.nz * 0.25;
    if (!ok(strict, nx, nz, park)) break;
    x = nx; z = nz;
  }
  const room = crownRoom(x, z);
  let r = Math.min(t.r, room, 9), h = t.h;
  if (r < minR) { h = Math.max(h * 0.75, 3); if (r < h * 0.15 || r < 0.9) { count("left out: no room beside a wall"); continue; } }
  let dup = false;
  for (const o of near(x, z)) {
    const d = Math.hypot(o.x - x, o.z - z);
    if (d < 1.5 || (t.src === 0 && d < (o.src ? Math.max(1.8, 0.8 * o.r0) : Math.max(1.8, 0.62 * o.r0)))) { dup = true; break; }
  }
  if (dup) { count(t.src ? "left out: two mapped trunks in one spot" : "left out: piece of a tree already placed"); continue; }
  if (best.d > 0.3) count("moved off pavement or walls");
  const o = { ...t, x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10, h, r, r0: t.r };
  put(o); out.push(o);
}
// rounding to 10 cm must not push one back over the line
trees = out.filter((t) => ok(strict, t.x, t.z, t.src > 0) || (count("left out: rounding"), false));

// ---- (d) species. Known trees first (OSM names, iNaturalist research records near a trunk), then what the aerials saw.
const taken = new Set();
for (const [x, z, acc, sp] of read("trees-species.json")) {
  let b = null, bd = Math.min(6, 2.5 + acc * 0.4);
  for (const t of near(x, z)) { const d = Math.hypot(t.x - x, t.z - z); if (d < bd && !taken.has(t)) { bd = d; b = t; } }
  if (b) { taken.add(b); b.known = { willow: "elm", beech: "oak", jmaple: "crabapple", birch: "elm", metasequoia: "linden" }[sp] ?? sp; }
}
const NAMED = [[/magnolia/i, "magnolia"], [/apple/i, "crabapple"], [/japanese maple/i, "crabapple"], [/maple/i, "maple"], [/coffee/i, "honeylocust"], [/needle/i, "pine"], [/oak/i, "oak"], [/cherry/i, "cherry"], [/pine/i, "pine"], [/spruce/i, "spruce"], [/ginkgo/i, "ginkgo"]];
const pick = (u, o) => { let s = 0; for (const k in o) s += o[k]; u *= s; for (const k in o) if ((u -= o[k]) < 0) return k; return Object.keys(o)[0]; };
const inZone = (t, id, r) => { const q = ZONE.find((q) => q.id === id || q.name?.toLowerCase() === id); return q ? Math.hypot(t.x - (q.x ?? q.center?.x), t.z - (q.z ?? q.center?.z)) < r : false; };
function species(t) {
  const nm = t.name && NAMED.find(([re]) => re.test(t.name));
  if (nm) return nm[1];
  if (t.known && !(t.ever && !["spruce", "pine"].includes(t.known))) return t.known;
  const u = hash(t.x, t.z, 7), slim = t.r0 / t.h;
  if (t.ever) return slim < 0.2 || u < 0.5 ? "spruce" : "pine";
  const d = [...t.ev].map((c) => (c === "-" ? NaN : +c)), [rO, yO, rN, yN, , gS] = d;
  // Wade Lagoon: the low trees round the water are the museum's flowering cherries
  if (Math.hypot(t.x + 235, t.z + 225) < 105 && t.h < 9.5) return u < 0.85 ? "cherry" : "crabapple";
  if (t.h < 7.5 || (t.h < 9.5 && slim > 0.36)) {
    if (rN >= 6 && slim < 0.42) return "pear"; // still red in mid-November: callery pear
    return pick(u, gS >= 6 ? { crabapple: 6, cherry: 2 } : { crabapple: 4, cherry: 2, redbud: 1.3, magnolia: 1.2, pear: 1.2, honeylocust: 0.6, maple: 1 });
  }
  if (yN >= 8 && rN < 6) return slim < 0.26 ? "ginkgo" : "norway"; // gold in mid-November
  if (rN >= 7) return t.h < 11.5 && u < 0.5 ? "pear" : "oak"; // russet leaves still on in mid-November
  if (rO >= 7) return u < 0.85 ? "maple" : "oak"; // red by mid-October
  if (yO >= 8 && rO <= 5) return pick(u, { honeylocust: 5, elm: 2, tulip: 1.5, linden: 1.5 }); // yellow early
  if (gS >= 6) return pick(u, { norway: 5, maple: 3, elm: 1.5 }); // green in April
  if (t.h > 19 && t.r0 > 6) return pick(u, { oak: 5, plane: 2.5, tulip: 1, elm: 1 });
  if (Math.hypot(t.x, t.z) < 140) return pick(u, { honeylocust: 6, oak: 2.5, maple: 2, linden: 1 }); // Case Quad
  if (rO >= 5) return pick(u, { maple: 4, oak: 3, linden: 0.6 });
  return pick(u, { oak: 3, honeylocust: 2.4, linden: 1.8, norway: 1.6, elm: 1.4, plane: 1.4, maple: 1, tulip: 0.5, ginkgo: 0.3 });
}
// seen to be wrong on the street: small trees in front of shops
const SMALL = [[836, -521.2]];
// an "evergreen" in a tree lawn is a bad reading of the aerial: cities plant small street trees at the kerb
for (const t of trees) if ((t.ever && !t.name && at(kerb, t.x, t.z) & ROAD) || (SMALL.some(([x, z]) => Math.hypot(t.x - x, t.z - z) < 2) && !(t.name = t.known = undefined))) { t.ever = false; t.r = t.r0 = Math.min(t.r, 2.4); t.h = Math.min(t.h, 7); count("kerbside evergreen made a street tree"); }
for (const t of trees) t.sp = species(t);
// a row or grove of one size was planted as one kind: take the neighbours' commonest (known and evergreen trees stay)
const fixed = (t) => taken.has(t) || t.ever || t.name;
const vote = trees.map((t) => {
  if (fixed(t)) return t.sp;
  const n = { [t.sp]: 1.01 }; let k = 0;
  for (const o of near(t.x, t.z)) if (o !== t && o.sp && Math.hypot(o.x - t.x, o.z - t.z) < 12 && Math.abs(o.h - t.h) < t.h * 0.22 && Math.abs(o.r0 - t.r0) < t.r0 * 0.4) { k++; n[o.sp] = (n[o.sp] ?? 0) + (taken.has(o) ? 2 : 1); }
  return k < 2 ? t.sp : Object.keys(n).sort((a, b) => n[b] - n[a] || (a < b ? -1 : 1))[0];
});
trees.forEach((t, i) => { if (!fixed(t) && !["spruce", "pine"].includes(vote[i])) t.sp = vote[i]; });

// ---- write: 9 characters a tree (x, z in dm from the map corner, h in 0.4 m, r in 0.1 m, species)
const A = Array.from({ length: 92 }, (_, i) => String.fromCharCode(35 + i)).filter((c) => c !== "\\").join("");
const n3 = (v) => A[Math.floor(v / 8281)] + A[Math.floor(v / 91) % 91] + A[v % 91];
const B = CAMPUS.bounds;
trees.sort((a, b) => a.z - b.z || a.x - b.x);
const rows = trees.map((t) => n3(Math.round((t.x - B.minX) * 10)) + n3(Math.round((t.z - B.minZ) * 10)) + A[Math.min(90, Math.max(5, Math.round(t.h / 0.4)))] + A[Math.min(90, Math.round(t.r * 10))] + A[SPECIES.indexOf(t.sp)]);
const lines = [];
for (let i = 0; i < rows.length; i += 14) lines.push('  "' + rows.slice(i, i + 14).join("") + '"');
const bySrc = [0, 0, 0]; for (const t of trees) bySrc[t.src]++;
const src = `// GENERATED by scripts/build-trees.mjs. Do not edit by hand: rerun it (seconds) when campus.ts or doors.ts changes.
// ${trees.length} real trees: ${bySrc[1]} mapped trunks with a LiDAR-measured crown, ${bySrc[0]} LiDAR crowns, ${bySrc[2]} young trees mapped since.
// LiDAR: USGS 3DEP (Nov 2019); checked against Cuyahoga County aerials to fall 2026; trunks © OpenStreetMap (ODbL).
import type { Tree, TreeSpecies } from "../contracts";

const SP: TreeSpecies[] = ${JSON.stringify(SPECIES)};
const A = ${JSON.stringify(A)};
const D = [
${lines.join(",\n")},
].join("");

function unpack(): Tree[] {
  const lut = new Uint8Array(128), out: Tree[] = [];
  for (let i = 0; i < A.length; i++) lut[A.charCodeAt(i)] = i;
  const at = (i: number) => lut[D.charCodeAt(i)], n3 = (i: number) => at(i) * 8281 + at(i + 1) * 91 + at(i + 2);
  for (let i = 0; i < D.length; i += 9) {
    const sp = SP[at(i + 8)];
    out.push({ x: ${B.minX} + n3(i) / 10, z: ${B.minZ} + n3(i + 3) / 10, kind: sp === "spruce" || sp === "pine" ? "conifer" : "deciduous", h: at(i + 6) * 0.4, r: at(i + 7) / 10, sp });
  }
  return out;
}

export const TREES: Tree[] = unpack();
`;
writeFileSync(join(HERE, "../src/game/data/trees.ts"), src.replace(/\n/g, "\r\n"));
const bySp = {}; for (const t of trees) bySp[t.sp] = (bySp[t.sp] ?? 0) + 1;
console.log(`${trees.length} trees written (${bySrc[1]} mapped + LiDAR, ${bySrc[0]} LiDAR, ${bySrc[2]} mapped young); ${doorCount} doors kept clear`);
console.log(bySp); console.log(stats);
