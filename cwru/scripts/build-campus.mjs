// Builds src/game/data/campus.ts from OpenStreetMap (Overpass) + Terrarium DEM tiles.
// Run: node scripts/build-campus.mjs   (network results are cached in scripts/.cache, gitignored)
// Output: CampusData per src/game/contracts.ts, packed (decimeter ints, flat rings) and decoded at load.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { overpass } from "./campus-net.mjs";
import { areaOf, benchNodes, fineBase, flattenFine, gradeLimit, roadTerms, smoothWalkSteps, clipRect, createDem, fitTerrain, metersPerDeg, simplify, smoothTerrain } from "./campus-geo.mjs";
import { buildingZones, FEATURES, STYLES, styleBuilding } from "./campus-buildings.mjs";
import { groundStructures } from "./campus-ground.mjs";
import { BOX as DEM_REF_BOX, ensureDem, ensureFootprints, FOOTPRINTS, readDem } from "./spatial-ref.mjs";
import { lidarMassing } from "./campus-lidar.mjs";
import { linkWalks, packWalks, walkSurface } from "./campus-walks.mjs";
import { clearProps, fitPavement, fitWidths, trimSides } from "./campus-pavement.mjs";
import { closeDriveGaps, fitCarriageways, fitLanePlans, joinStreetEnds, STREET_FIX, taperSteps } from "./campus-streets.mjs"; // (street grades: part of the ground fit, campus-geo.mjs roadTerms)

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, "..", "src", "game", "data", "campus.ts");

// University Circle: Case Quad, Mather Quad, KSL, Severance, Wade Lagoon, CMA, Uptown, NRV, Cedar Hill up to SRV.
const BOX = { s: 41.4962, n: 41.5168, w: -81.6165, e: -81.5958 };
const FETCH = `${BOX.s - 0.001},${BOX.w - 0.001},${BOX.n + 0.001},${BOX.e + 0.001}`;
const QUERY = `[out:json][timeout:180];(way(${FETCH});relation["type"="multipolygon"](${FETCH});node["natural"="tree"](${FETCH});node["amenity"~"bench|bicycle_parking|waste_basket|fountain|cafe|restaurant"](${FETCH});node["highway"~"street_lamp|bus_stop"](${FETCH});node["public_transport"](${FETCH});node["tourism"~"artwork|museum"](${FETCH});node["historic"](${FETCH}););out body;>;out skel qt;`;

// ---------------------------------------------------------------------------------------------
// Deterministic RNG + hashing
function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hash01 = (n) => mulberry(n * 2654435761)();
const rand = mulberry(20261203);

// ---------------------------------------------------------------------------------------------
console.log("overpass...");
const osm = await overpass(QUERY);
const nodes = new Map(), ways = new Map(), rels = [];
for (const e of osm.elements) {
  // "out skel" repeats members without tags after the tagged copy: keep the tagged one.
  const m = e.type === "node" ? nodes : e.type === "way" ? ways : null;
  if (m) { if (!m.get(e.id)?.tags) m.set(e.id, e); }
  else if (!rels.some((r) => r.id === e.id)) rels.push(e);
}
console.log(`  ${nodes.size} nodes, ${ways.size} ways, ${rels.length} relations`);

const wayLL = (w) => w.nodes.map((id) => nodes.get(id)).filter(Boolean).map((n) => [n.lat, n.lon]);
const closed = (w) => w.nodes.length > 3 && w.nodes[0] === w.nodes[w.nodes.length - 1];

function joinRings(parts) {
  const rings = [], same = (a, b) => a[0] === b[0] && a[1] === b[1];
  parts = parts.slice();
  while (parts.length) {
    let r = parts.shift();
    for (let grew = true; grew && !same(r[0], r.at(-1)); ) {
      grew = false;
      for (let i = 0; i < parts.length; i++) {
        const q = parts[i];
        if (same(r.at(-1), q[0])) r = [...r, ...q.slice(1)];
        else if (same(r.at(-1), q.at(-1))) r = [...r, ...q.slice(0, -1).reverse()];
        else continue;
        parts.splice(i, 1);
        grew = true;
        break;
      }
    }
    if (r.length > 3 && same(r[0], r.at(-1))) rings.push(r);
  }
  return rings;
}
function relRings(rel) {
  const outer = [], inner = [];
  for (const m of rel.members || []) {
    if (m.type !== "way") continue;
    const w = ways.get(m.ref);
    if (!w) continue;
    (m.role === "inner" ? inner : outer).push(wayLL(w));
  }
  return { outer: joinRings(outer), inner: joinRings(inner) };
}
function centroidLL(ring) {
  let a = 0, b = 0;
  for (const p of ring) { a += p[0]; b += p[1]; }
  return [a / ring.length, b / ring.length];
}

// ---------------------------------------------------------------------------------------------
// Origin = centre of the Case Quad lawn (between Adelbert Hall, Strosacker, Nord and the Michelson-Morley fountain).
const ORIGIN = { lat: 41.50402, lon: -81.60813 };
console.log("origin", ORIGIN);
// WGS84 meters per degree at the origin latitude (equirectangular about the origin: < 2 cm error across the map).
const { lon: MX, lat: MZ } = metersPerDeg(ORIGIN.lat);
console.log(`  m/deg lon ${MX.toFixed(2)}, lat ${MZ.toFixed(2)}`);
const xz = (lat, lon) => [(lon - ORIGIN.lon) * MX, -(lat - ORIGIN.lat) * MZ];
const ll = (x, z) => [ORIGIN.lat - z / MZ, ORIGIN.lon + x / MX];
const [bx0, bz1] = xz(BOX.s, BOX.w), [bx1, bz0] = xz(BOX.n, BOX.e);
const BOUNDS = { minX: Math.round(bx0), maxX: Math.round(bx1), minZ: Math.round(bz0), maxZ: Math.round(bz1) };
console.log("bounds", BOUNDS, `${BOUNDS.maxX - BOUNDS.minX} x ${BOUNDS.maxZ - BOUNDS.minZ} m`);
const inB = (x, z, m = 0) => x >= BOUNDS.minX - m && x <= BOUNDS.maxX + m && z >= BOUNDS.minZ - m && z <= BOUNDS.maxZ + m;
const toXZ = (ring) => ring.map(([la, lo]) => xz(la, lo));

// Polygon helpers in x/z
function openRing(r) {
  const o = r.slice();
  if (o.length > 1 && o[0][0] === o.at(-1)[0] && o[0][1] === o.at(-1)[1]) o.pop();
  return o;
}
function orient(r, ccw) { // ccw = negative signed area (counter-clockwise seen from above, north up)
  const a = areaOf(r);
  return (a < 0) === ccw ? r : r.slice().reverse();
}
function pip(x, z, r) {
  let ins = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, zi] = r[i], [xj, zj] = r[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) ins = !ins;
  }
  return ins;
}
function bbox(r) {
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
  for (const [x, z] of r) { a = Math.min(a, x); b = Math.min(b, z); c = Math.max(c, x); d = Math.max(d, z); }
  return [a, b, c, d];
}
function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz;
  let t = L ? ((px - ax) * dx + (pz - az) * dz) / L : 0;
  t = Math.max(0, Math.min(1, t));
  const qx = ax + dx * t, qz = az + dz * t;
  return [Math.hypot(px - qx, pz - qz), qx, qz];
}
function ringDist(x, z, r) {
  let d = Infinity;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) d = Math.min(d, segDist(x, z, r[j][0], r[j][1], r[i][0], r[i][1])[0]);
  return d;
}
function clipLine(pts) { // split polyline at the bounds rectangle (Liang-Barsky per segment)
  const out = [];
  let cur = [];
  const x0 = BOUNDS.minX, x1 = BOUNDS.maxX, z0 = BOUNDS.minZ, z1 = BOUNDS.maxZ;
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i], dx = bx - ax, dz = bz - az;
    let t0 = 0, t1 = 1, ok = true;
    for (const [p, q] of [[-dx, ax - x0], [dx, x1 - ax], [-dz, az - z0], [dz, z1 - az]]) {
      if (p === 0) { if (q < 0) { ok = false; break; } continue; }
      const t = q / p;
      if (p < 0) { if (t > t1) { ok = false; break; } if (t > t0) t0 = t; }
      else { if (t < t0) { ok = false; break; } if (t < t1) t1 = t; }
    }
    if (!ok) { if (cur.length > 1) out.push(cur); cur = []; continue; }
    const A = [ax + dx * t0, az + dz * t0], B = [ax + dx * t1, az + dz * t1];
    if (!cur.length) cur.push(A);
    cur.push(B);
    if (t1 < 1) { if (cur.length > 1) out.push(cur); cur = []; }
  }
  if (cur.length > 1) out.push(cur);
  return out;
}
function polyLen(p) { let L = 0; for (let i = 1; i < p.length; i++) L += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return L; }

// Uniform grid index of arbitrary items by bbox
function grid(cell) {
  const m = new Map(), key = (i, j) => i * 73856093 ^ j * 19349663;
  return {
    add(it, b) {
      for (let i = Math.floor(b[0] / cell); i <= Math.floor(b[2] / cell); i++)
        for (let j = Math.floor(b[1] / cell); j <= Math.floor(b[3] / cell); j++) {
          const k = key(i, j);
          (m.get(k) || m.set(k, []).get(k)).push(it);
        }
    },
    near(x, z, r = 0) {
      const res = new Set();
      for (let i = Math.floor((x - r) / cell); i <= Math.floor((x + r) / cell); i++)
        for (let j = Math.floor((z - r) / cell); j <= Math.floor((z + r) / cell); j++) for (const it of m.get(key(i, j)) || []) res.add(it);
      return res;
    },
  };
}

// ---------------------------------------------------------------------------------------------
// Tag parsing
function meters(v) {
  if (v == null) return NaN;
  const s = String(v).trim();
  const ft = s.match(/^(\d+(?:\.\d+)?)\s*'\s*(?:(\d+(?:\.\d+)?)\s*")?$/);
  if (ft) return (+ft[1] + (+ft[2] || 0) / 12) * 0.3048;
  const m = s.match(/^(-?\d+(?:\.\d+)?)\s*(m|ft|feet)?$/);
  if (!m) return NaN;
  return m[2] === "ft" || m[2] === "feet" ? +m[1] * 0.3048 : +m[1];
}

const LANDMARKS = [
  ["ksl", /^Kelvin Smith Library/],
  ["tink", /^Tinkham Veale/],
  ["adelbert", /^Adelbert Hall/],
  ["pbl", /^Peter B\. Lewis/],
  ["severance", /^Severance/],
  ["amasa", /^Amasa Stone Chapel/],
  ["thwing", /^Thwing/],
  ["strosacker", /^Strosacker/],
  ["nord", /^Nord Hall/],
  ["glennan", /^Glennan/],
  ["sears", /^Sears think/],
  ["veale", /^Veale Convocation/],
  ["harcourt", /^Harcourt House/],
  ["guilford", /^Guilford/],
  ["clark", /^Clark Hall/],
  ["mather", /^Mather Memorial/],
  ["wade", /^Wade Commons/],
  ["leutner", /^Leutner Dining/],
  ["fribley", /^Fribley/],
  ["cma", /^Cleveland Museum of Art$/],
  ["allen", /^Allen Memorial/],
  ["uptown", /^Uptown (Apartments|- North)/],
  ["moca", /^Museum of Contemporary Art/],
  ["cmnh", /^Cleveland Museum of Natural History$/],
  ["cbg", /^Cleveland Botanical Gardens?$/],
  ["iseb", /^(Roger E\. )?Susi Interdisciplinary|^Interdisciplinary Science and Engineering Building$/],
];
// Finished buildings OSM still tags as under construction. ISEB opened October 2026 as the Roger E. Susi Interdisciplinary
// Research Building (case.edu/news, "Where problems are solved"); 5 floors above the Case Quad, the hill falls to MLK Dr.
const COMPLETED = [[/^Interdisciplinary Science and Engineering Building$/, { building: "university", name: "Roger E. Susi Interdisciplinary Research Building", "building:levels": "5", height: "24" }]];
function completed(t) {
  if (t.building !== "construction" || !t.name) return t;
  const fix = COMPLETED.find(([re]) => re.test(t.name));
  return fix ? { ...t, ...fix[1] } : t;
}
const LM_IDS = ["ksl", "tink", "adelbert", "pbl", "severance", "amasa", "thwing", "strosacker", "nord", "glennan", "sears", "veale", "harcourt", "guilford", "clark", "mather", "wade", "leutner", "fribley", "cma", "allen", "uptown", "iseb", "other", "moca", "cmnh", "cbg"];
const KINDS = ["brick", "stone", "modern", "glass", "dorm", "house", "church", "garage", "other"];
const ROOFS = ["flat", "gable", "hip", "dome", "spire"];

function buildingOf(tags, ring, holes, id) {
  const b = tags.building || "yes";
  if (/^(construction|no|ruins|demolished|proposed)$/.test(b)) return null;
  const name = tags.name;
  const area = Math.abs(areaOf(ring));
  if (area < 6) return null;
  const lm = name ? LANDMARKS.find(([, re]) => re.test(name))?.[0] : undefined;
  const levels = Number.parseFloat(tags["building:levels"]) || undefined;
  const mat = (tags["building:material"] || tags["building:facade:material"] || "").toLowerCase();
  // height
  let h = meters(tags.height);
  if (!(h > 0) && levels) h = levels * 3.6 + 1;
  if (!(h > 0)) {
    const D = { house: 8.5, detached: 8.5, semidetached_house: 8.5, residential: 10, apartments: 13, dormitory: 14, university: 15, college: 15, school: 11, hospital: 24, office: 14, commercial: 9, retail: 8, church: 14, chapel: 12, public: 14, garage: area > 500 ? 12 : 3, garages: 3, parking: 12, shed: 3, kiosk: 3.5, roof: 4.5, hut: 3, greenhouse: 4, service: 4, industrial: 8 };
    h = D[b] ?? (area < 60 ? 4 : area < 250 ? 8 : area < 1500 ? 11 : 15);
  }
  let minH = meters(tags.min_height);
  if (!(minH > 0) && tags["building:min_level"]) minH = +tags["building:min_level"] * 3.6;
  if (b === "roof") minH = Math.max(minH || 0, 3);
  if (b === "bridge" || /sky ?(way|walk)/i.test(name || "")) { minH = Math.max(minH || 0, 6); h = Math.max(h, minH + 4); }
  // kind
  let kind = "brick";
  const isChurch = /^(church|chapel|cathedral|temple|mosque|synagogue)$/.test(b) || tags.amenity === "place_of_worship" || /\b(Chapel|Church)\b/.test(name || "");
  if (isChurch) kind = "church";
  else if (/^(garage|garages|parking|carport)$/.test(b) || tags.amenity === "parking") kind = "garage";
  else if (b === "dormitory") kind = "dorm";
  else if (/^(house|detached|semidetached_house|terrace|bungalow)$/.test(b) || (b === "residential" && area < 400)) kind = "house";
  else if (/glass/.test(mat)) kind = "glass";
  else if (/lime|stone|sand|marble|granite/.test(mat)) kind = "stone";
  else if (/^(hospital)$/.test(b) || (levels && levels >= 10 && /^(apartments|office|commercial|yes|hospital)$/.test(b))) kind = "modern";
  else if (/^(shed|kiosk|roof|hut|greenhouse|service|industrial|bridge)$/.test(b)) kind = "other";
  else if (/^(apartments|residential)$/.test(b) && /House$/.test(name || "")) kind = "dorm";
  const LK = { ksl: "brick", tink: "modern", adelbert: "stone", pbl: "modern", severance: "stone", amasa: "church", thwing: "brick", sears: "glass", cma: "stone", mather: "stone", allen: "stone", guilford: "brick", clark: "brick", harcourt: "brick", veale: "modern", leutner: "modern", wade: "brick", fribley: "brick", glennan: "brick", nord: "brick", strosacker: "brick", uptown: "modern", iseb: "glass" };
  if (lm && LK[lm]) kind = LK[lm];
  if (/^(Crawford Hall|Wolstein|Research Tower|The Artisan|Wade Park Main)/.test(name || "")) kind = /Crawford/.test(name) ? "modern" : "glass";
  // roof
  const RS = { flat: "flat", gabled: "gable", gambrel: "gable", saltbox: "gable", hipped: "hip", half_hipped: "hip", pyramidal: "hip", mansard: "hip", quadruple_saltbox: "hip", dome: "dome", onion: "dome", round: "dome", cone: "spire", skillion: "flat" };
  let roof = RS[tags["roof:shape"]] || (kind === "house" ? (hash01(id) < 0.35 ? "hip" : "gable") : kind === "church" ? "gable" : "flat");
  const LR = { amasa: "spire", adelbert: "hip", mather: "gable", guilford: "hip", clark: "hip", harcourt: "gable" };
  if (lm && LR[lm]) roof = LR[lm];
  if (/^Harkness Chapel/.test(name || "")) roof = "gable";
  if (lm === "severance") h = Math.max(h, 24);
  if (lm === "amasa") h = Math.max(h, 14);
  if (lm === "adelbert") h = Math.max(h, 15);
  if (lm === "pbl") h = Math.max(h, 20);
  if (lm === "ksl") h = Math.max(h, 15);
  if (lm === "cma") h = Math.max(h, 18);
  let roofH;
  if (roof !== "flat") {
    const [a, c, d, e] = bbox(ring), short = Math.min(d - a, e - c);
    roofH = roof === "spire" ? 22 : roof === "dome" ? Math.min(8, short * 0.3) : Math.min(7, Math.max(1.5, short * 0.32));
  }
  return { id, name, poly: ring, holes, height: h, minHeight: minH > 0 ? minH : undefined, levels, kind, roof, roofHeight: roofH, landmark: lm, color: tags["building:colour"] };
}

// ---------------------------------------------------------------------------------------------
// Collect features
let buildings = [], areas = [], paths = [], trees = [], props = [];
const tagged = []; // [tags, outerRings(xz), innerRings(xz), id]
// OSM fixes checked against the Cuyahoga County 2025 spring orthophoto and 2023 building footprints (spatial-check.mjs).
// undefined deletes a tag. See docs/map-audit2-spatial.md.
const OSM_FIX = {
  // Dental Research Building (Cornell Rd): demolished; a lawn in the 2025 ortho and absent from the 2023 county footprints.
  w988373176: { building: "demolished" },
  // Park Lane Villa "Underground and Surface Parking": the deck is a surface lot at street level, not a 12 m garage box.
  w986920675: { building: undefined, parking: "surface" },
  // --- December 2026 check (memory/cwru-newest.md; Cuyahoga County 2026 spring and fall aerials) ---
  // Cleveland Clinic "Building X", Carnegie at E 105th: demolished (neo-trans.blog 2026-12-08).
  w979819778: { building: "demolished" },
  // Built after the 2019 LiDAR, so their height is storeys or a published height, not a measurement.
  r18786186: { height: "81.4", "building:levels": "24" }, // The Artisan: 267 ft
  w1345173966: { height: "38", "building:levels": "11" }, // Library Lofts + MLK library: 2 library floors, 9 of flats
  w1359186935: { height: "22.5", "building:levels": "7", name: "Skyline on Stokes" },
  w1359186941: { height: "10.5", "building:levels": "3" }, // its townhouses on Cedar
  w1359186934: { height: "10.5", "building:levels": "3" },
  w1240504165: { height: "20", "building:levels": "6" }, // Medley / Fairfax Market
  w1197734091: { height: "32", "building:levels": "10", name: "The Ascent" }, // Top of the Hill, corner tower
  w1197734092: { height: "17.5", "building:levels": "5", name: "The Ascent" },
  w1232818621: { height: "10.7", "building:levels": "3" }, // Flats on Ford, Hessler side: about 35 ft
  // The Monroe: OSM outlines the whole lot; the building comes from the county footprint below.
  w1088263271: { building: undefined },
  // Walkways in the air that OSM tags as plain buildings: the VA's bridges over Magnolia Dr / E 105th; the Cedar station shelter roof.
  w1419440680: { building: "bridge" },
  w1419440458: { building: "bridge" },
  w1069390958: { building: "roof" },
  // Severance: the walk and steps up to its porch are the model's own flight (landmarks-south.ts).
  w981463056: { highway: undefined },
  w981463057: { highway: undefined },
  // E 105th and Wilbur Ave under the Cleveland Clinic skywalk: tagged tunnel / layer -1 against the skywalk, but at grade.
  w1194870392: { tunnel: undefined, layer: undefined },
  w1194870398: { tunnel: undefined, layer: undefined },
};
Object.assign(OSM_FIX, STREET_FIX); // street lanes and widths (campus-streets.mjs)
// Roads OSM marks as under construction that are still there, just closed (Stokes Blvd, Chester to Reserve Ct, 2026-28).
const closedRoad = (t) => (t.highway === "construction" && /^Stokes Boulevard$/.test(t.name || "") ? { ...t, highway: "secondary", lanes: "4", lane_markings: "no", "turn:lanes": undefined, _closed: true } : t);
const osmFix = (t, id) => {
  const f = OSM_FIX[id];
  if (!f) return t;
  const o = { ...t, ...f };
  for (const k of Object.keys(f)) if (f[k] === undefined) delete o[k];
  return o;
};
// Outlines OSM has wrong (x, z metres), checked against the Cuyahoga County 2025 spring orthophoto.
const OUTLINE_FIX = {
  // Veale Natatorium: OSM draws a 34 x 21 m box inside the pool wing; the roof runs 42.8 x 23.9 m from the gym's wall
  // to the glass strip on the south-east (the wing the Veale model massed from the 2019 LiDAR, landmarks-quad-veale.ts).
  w1389656150: [[94.5, 280.7], [62.1, 308.6], [78.1, 326.4], [112, 301.4]],
};
const outlineOf = (id, ring) => (OUTLINE_FIX[id] ? [...OUTLINE_FIX[id], OUTLINE_FIX[id][0]] : ring);
for (const w of ways.values()) if (w.tags && closed(w)) tagged.push([osmFix(completed(w.tags), "w" + w.id), [outlineOf("w" + w.id, toXZ(wayLL(w)))], [], "w" + w.id]);
for (const r of rels) if (r.tags && r.tags.type === "multipolygon") {
  const { outer, inner } = relRings(r);
  tagged.push([osmFix(r.tags, "r" + r.id), outer.map(toXZ), inner.map(toXZ), "r" + r.id]);
}

function areaKind(t) {
  if (t.natural === "water" || /^(reservoir|basin|pond)$/.test(t.landuse) || t.water || t.leisure === "swimming_pool" && t.indoor !== "yes" && !t.building) return t.leisure === "swimming_pool" ? null : "water";
  if (t.building) return null;
  if ((t.highway === "pedestrian" && (t.area === "yes" || true)) || t.man_made === "courtyard" || t.place === "square" || t["area:highway"] === "pedestrian" || t.amenity === "marketplace") return "plaza";
  if (t.amenity === "parking" && t.parking !== "underground" && t.parking !== "multi-storey") return "parking";
  if (t.natural === "wood" || t.landuse === "forest") return "wood";
  if (/^(pitch|track|stadium)$/.test(t.leisure)) return "sports";
  if (t.landuse === "flowerbed" || t.leisure === "garden") return "garden";
  if (/^(grass|meadow|village_green|recreation_ground|cemetery)$/.test(t.landuse) || /^(park|common|recreation_ground|dog_park|playground)$/.test(t.leisure) || /^(grassland|scrub|heath)$/.test(t.natural)) return "grass";
  return null;
}

for (const [t, outers, inners, id] of tagged) {
  for (const raw of outers) {
    if (raw.length < 4) continue;
    if (t.building && !t["building:part"]) {
      let ring = openRing(raw);
      const [a, b, c, d] = bbox(ring);
      const cx = (a + c) / 2, cz = (b + d) / 2;
      if (!inB(cx, cz)) continue;
      ring = orient(simplify(ring, 0.3, true), true);
      if (ring.length < 3) continue;
      const holes = inners.map(openRing).filter((h) => h.length > 2 && pip(h[0][0], h[0][1], ring)).map((h) => orient(simplify(h, 0.3, true), false));
      const bl = buildingOf(t, ring, holes.length ? holes : undefined, id);
      if (bl) buildings.push(styleBuilding(bl, t)); // real names / storeys / style family (campus-buildings.mjs)
    }
    const ak = areaKind(t);
    if (ak) {
      let ring = clipRect(openRing(raw), BOUNDS.minX, BOUNDS.minZ, BOUNDS.maxX, BOUNDS.maxZ);
      if (ring.length < 3 || Math.abs(areaOf(ring)) < 8) continue;
      ring = orient(simplify(ring, 0.4, true), true);
      if (ring.length < 3) continue;
      const holes = inners.map(openRing).filter((h) => h.length > 2 && pip(h[0][0], h[0][1], ring)).map((h) => orient(simplify(h, 0.4, true), false));
      areas.push({ poly: ring, holes: holes.length ? holes : undefined, kind: ak, name: t.name, _t: t });
    }
  }
}
// Nord's terrace is a model (landmarks-quad-nord.ts); the mapped polygon lay draped down the lawn behind it.
// Toby's Plaza is mapped as a park, but it is paved from wall to wall round MOCA (county aerial, spring 2026); its lawns are mapped
for (const a of areas) if (a.name === "Toby's Plaza") a.kind = "plaza";
areas = areas.filter((a) => !(a.kind === "plaza" && Math.abs(areaOf(a.poly)) < 250 && pip(17, 187, a.poly)));
// Severance's fore-court, traced from the 2026 county aerial.
areas.push({ poly: orient([[-132, -219.5], [-128, -225.3], [-109.4, -220.7], [-107.1, -216.6], [-115.2, -209.7], [-118.7, -205.6], [-124.5, -205], [-130.3, -209.1], [-133.4, -214.9]], true), kind: "plaza", _t: {} });
// Rainbow's drop-off on Adelbert: paved from the drive to the lobby doors under the canopy (landmarks-south3.ts).
areas.push({ poly: orient([[175.4, -12.4], [168.3, -4.6], [166.8, -2.8], [175.6, 5.6], [177.3, 3.9], [182.5, -1.3], [182.5, -5.6]], true), kind: "plaza", _t: {} });
console.log(`  ${buildings.length} buildings, ${areas.length} areas`);
// Real heights, roof shapes, taller parts and courtyards from USGS 3DEP LiDAR (campus-lidar.mjs)
for (const l of lidarMassing(buildings, { orient })) console.log("  " + l);

// Street cross-section, left to right looking along the way, as space-separated tokens for world-markings.ts:
//   f / r      travel lane with / against the way direction, then optional ":" + turn ("l", "t", "r", "tl", "tr", "lr")
//              and "B" for a bus-only lane (bus:lanes=designated), "S" for a shared-lane bike marking (sharrow)
//   y          double yellow centre line (no width)       c   two-way centre turn lane (lanes:both_ways)
//   b          bike lane (cycleway:*=lane)                 p   parallel parking lane (parking:*=street_side|lane)
//   |          the carriageway has no lane paint (lane_markings=no, or an unmarked residential street)
// Widths: lanes 3.3 m (primary / secondary) or 3.1 m, centre turn lane 3.3, bike lane 1.6, parking 2.4, plus 0.3 m of
// gutter pan each side. NACTO / ODOT L&D Vol. 1 typical urban values; lanes:width overrides the lane width.
function laneSection(t, kind) {
  if (kind !== "major" && kind !== "road") return null;
  const hw = t.highway;
  const ow = t.oneway === "yes" || t.oneway === "1" || t.oneway === "-1" || /_link$/.test(hw) && t.oneway !== "no";
  const lw = meters(t["lanes:width"]) > 2.5 ? meters(t["lanes:width"]) : kind === "major" ? 3.3 : 3.1;
  const both = Math.min(1, +t["lanes:both_ways"] || 0);
  let n = +t.lanes || 0, fw = +t["lanes:forward"] || 0, bw = +t["lanes:backward"] || 0;
  if (ow) { fw = n || (/_link$/.test(hw) ? 1 : kind === "major" ? 2 : 1); bw = 0; }
  else {
    if (!n) n = fw + bw + both || 2;
    if (!fw && !bw) { fw = Math.ceil((n - both) / 2); bw = n - both - fw; }
    else if (!fw) fw = Math.max(1, n - both - bw);
    else if (!bw) bw = Math.max(1, n - both - fw);
  }
  const side = (k, s) => t[`${k}:${s}`] ?? t[`${k}:both`] ?? (s === "right" || !ow ? t[k] : undefined);
  const bikeL = side("cycleway", "left") === "lane", bikeR = side("cycleway", "right") === "lane";
  const sharrow = /shared_lane/.test([t.cycleway, t["cycleway:right"], t["cycleway:both"]].join(" "));
  const park = (s) => /^(street_side|lane|on_street|parallel|half_on_kerb)$/.test(t[`parking:${s}`] || t["parking:both"] || t[`parking:lane:${s}`] || t["parking:lane:both"] || "");
  const parkL = park("left"), parkR = park("right");
  // turn lanes per direction, left to right as the driver sees them
  const turnOf = (v) => {
    if (!v) return "";
    const l = /left/.test(v), th = /through/.test(v), r = /right/.test(v);
    return l && th ? "tl" : r && th ? "tr" : l && r ? "lr" : l ? "l" : r ? "r" : th ? "t" : "";
  };
  const fwT = (ow ? t["turn:lanes"] : t["turn:lanes:forward"])?.split("|") || [];
  const bwT = t["turn:lanes:backward"]?.split("|") || [];
  const bus = (ow ? t["bus:lanes"] : t["bus:lanes:forward"])?.split("|") || [];
  const busway = hw === "busway";
  const lane = (d, turn, isBus, s) => d + (turn ? ":" + turn : "") + (isBus ? "B" : "") + (s ? "S" : "");
  const toks = [];
  if (parkL) toks.push("p");
  if (bikeL) toks.push("b");
  // backward lanes: the driver's left-to-right order is our right-to-left
  for (let k = bw - 1; k >= 0; k--) toks.push(lane("r", turnOf(bwT[k]), false, sharrow && k === bw - 1 && !bikeL));
  if (!ow) toks.push(both ? "c" : "y");
  for (let k = 0; k < fw; k++) toks.push(lane("f", turnOf(fwT[k]), busway || bus[k] === "designated", sharrow && k === fw - 1 && !bikeR));
  if (bikeR) toks.push("b");
  if (parkR) toks.push("p");
  const W = { p: 2.4, b: 1.6, c: 3.3, y: 0 };
  const width = toks.reduce((s, k) => s + (W[k] ?? lw), 0) + 0.6;
  // unmarked streets: residential / unclassified without lane tags, or lane_markings=no
  const plain = t.lane_markings === "no" || (/^(residential|unclassified|living_street|road)$/.test(hw) && t.lane_markings !== "yes" && !t.lanes);
  return { width, spec: plain ? "|" : toks.join(" ") };
}

// Paths
const BRICK =/^(brick|bricks|paving_stones|sett|cobblestone)$/;
for (const w of ways.values()) {
  if (!w.tags) continue;
  const t = closedRoad(osmFix(w.tags, "w" + w.id));
  const hw = t.highway, rw = t.railway;
  if (!hw && !/^(rail|subway|light_rail|tram)$/.test(rw || "")) continue;
  if (t.area === "yes" || t.tunnel === "yes" || t.tunnel === "building_passage" && false || t.indoor === "yes" || (+t.layer || 0) < 0 && t.tunnel) continue;
  if (/^(construction|proposed|corridor|platform|elevator|bus_stop|services|raceway|abandoned)$/.test(hw || "")) continue;
  if (hw === "pedestrian" && closed(w)) continue; // plaza outline
  let kind, width;
  const lanes = +t.lanes || 0;
  if (rw) { kind = "rail"; width = 3.2; }
  else if (/^(motorway|trunk|primary|secondary)(_link)?$/.test(hw)) { kind = "major"; width = lanes ? lanes * 3.3 + 1 : hw.startsWith("primary") ? 15 : 11; if (hw.endsWith("_link")) width = 6; }
  else if (/^(tertiary|tertiary_link|residential|unclassified|living_street|busway|road)$/.test(hw)) { kind = "road"; width = lanes ? lanes * 3.2 + 1 : hw === "busway" ? 7.5 : 7.5; }
  else if (hw === "service") { kind = "service"; width = t.service === "parking_aisle" ? 6.5 : t.service === "driveway" ? 3.5 : t.service === "alley" ? 4 : 5; }
  else if (hw === "steps") { kind = "steps"; width = 2.6; }
  else if (hw === "cycleway") { kind = "cycleway"; width = 2.4; }
  else if (/^(footway|path|pedestrian|track|bridleway)$/.test(hw)) { kind = "footway"; width = hw === "pedestrian" ? 4.5 : t.footway === "sidewalk" ? 1.9 : t.footway === "crossing" ? 3 : hw === "path" ? 1.6 : 2.4; }
  else continue;
  // street cross-section from the OSM lane tags (lanes, turn lanes, bike / bus lanes, street parking): sets the
  // carriageway width and the paint drawn by world-markings.ts
  const section = laneSection(t, kind);
  if (section) width = section.width;
  const wt = meters(t.width);
  if (wt > 0.8 && wt < 40) width = kind === "major" || kind === "road" ? Math.max(wt, width * 0.7) : wt;
  let flags = 0;
  if (BRICK.test(t.surface || "")) flags |= 1;
  if (t.footway === "crossing" || t.crossing) flags |= 2;
  if (t.bridge === "yes") flags |= 4;
  if (hw === "busway" || /HealthLine/i.test(t.name || "")) flags |= 8;
  if (rw && /contact_line/.test(t.electrified || "")) flags |= 16; // Red Line overhead wire
  if (kind === "footway" && t.covered === "yes") flags |= 32; // covered walkway (canopy)
  if (kind === "service" && t.service === "parking_aisle") flags |= 128; // parking aisle: stalls painted both sides
  const pts = toXZ(wayLL(w));
  if (t.oneway === "-1") pts.reverse();
  let part_ = 0;
  for (const part of clipLine(pts)) {
    // a closed loop (the Wade Oval ring walk, fountain circles, loop drives) would collapse to its end point in an
    // open simplify (both ends are the same point): simplify it as a ring and close it again
    const loop = part.length > 3 && part[0][0] === part[part.length - 1][0] && part[0][1] === part[part.length - 1][1];
    let s = simplify(loop ? part.slice(0, -1) : part, kind === "footway" ? 0.2 : 0.3, loop);
    if (loop) s = [...s, s[0]];
    if (s.length < 2 || polyLen(s) < 0.8) continue;
    paths.push({ pts: s, width: Math.round(width * 10) / 10, kind, name: t.name, _f: flags, _t: t, _ln: section?.spec, _k: w.id + (part_ ? ":" + part_ : "") });
    part_++;
  }
}
console.log(`  ${paths.length} paths`);

// Buildings OSM is missing: Cuyahoga County 2023 footprints (photogrammetric, heights in US feet) that no OSM building covers.
// A county footprint now under an OSM parking lot, pitch, pond or road was demolished since 2023 (e.g. Lot 54 east of
// Mather Quad), so it is skipped. Ids are "c<objectid>".
{
  await ensureFootprints();
  const { readFileSync } = await import("node:fs");
  const feats = JSON.parse(readFileSync(FOOTPRINTS, "utf8")).features;
  const bG = grid(24);
  for (const b of buildings) bG.add(b, bbox(b.poly));
  const aG = grid(32);
  for (const a of areas) if (/^(parking|sports|water|plaza)$/.test(a.kind)) aG.add(a, bbox(a.poly));
  const roadSegs = grid(16);
  for (const p of paths) if (p.kind !== "footway" && p.kind !== "steps" && p.kind !== "cycleway") for (let i = 1; i < p.pts.length; i++) {
    const [ax, az] = p.pts[i - 1], [bx, bz] = p.pts[i], hw = p.width / 2;
    roadSegs.add({ ax, az, bx, bz, hw }, [Math.min(ax, bx) - hw, Math.min(az, bz) - hw, Math.max(ax, bx) + hw, Math.max(az, bz) + hw]);
  }
  // footprints checked by eye against the 2025 ortho (spatial-check.mjs CROP): gone since 2023
  // (cleared lots: north of Hessler Rd, the wooded block along the south edge, East Blvd / Wade Park Ave yards; slivers
  // that are platform canopies, fences or car rows)
  const GONE = new Set([574311, 551418, 584117, 548100, 548311, 548391, 548531, 548596, 548604, 548619, 548623, 548629, 548633, 548696, 549415, 554803, 556353, 557074, 560623, 561965, 562883, 570313, 574965, 580516, 581595, 581709, 582590, 582712, 582891, 583132,
    562296]); // 562296: old MLK Jr. branch library, 1962 Stokes, demolished 2026
  // County outlines that also cover a neighbour or yards: keep only the part inside this box [x0, z0, x1, z1].
  const CLIP = {
    557218: [-70, 402.5, 0, 470], // 11000 block Cedar, the clinic office block OSM lacks (joined to its neighbour in the data)
  };
  // under construction when the county measured it, finished since
  const NEW_H = { 576884: 14.5 }; // The Monroe, 1862 E 123rd (4 storeys)
  let added = 0, skipped = 0;
  for (const f of feats) {
    const h = NEW_H[f.properties.objectid] ?? +f.properties.height * 0.3048; // US feet (Village House 1: 52.8 ft for 5 storeys)
    const polys = f.geometry?.type === "Polygon" ? [f.geometry.coordinates] : f.geometry?.type === "MultiPolygon" ? f.geometry.coordinates : [];
    for (const p of polys) {
      let ring = openRing(p[0].map(([lo, la]) => xz(la, lo)));
      const cl = CLIP[f.properties.objectid];
      if (cl) ring = clipRect(ring, ...cl);
      // >= 100 m2: backyard garages and sheds are too uncertain against the photo (many are gone) and add little
      if (ring.length < 3 || Math.abs(areaOf(ring)) < 100 || !(h >= 2.5 && h < 120)) continue;
      const [x0, z0, x1, z1] = bbox(ring);
      if (!inB(x0, z0, -2) || !inB(x1, z1, -2)) continue; // whole footprint inside the map
      if (GONE.has(f.properties.objectid)) continue;
      let n = 0, inOsm = 0, blocked = 0;
      for (let z = z0 + 0.75; z < z1; z += 1.5) for (let x = x0 + 0.75; x < x1; x += 1.5) {
        if (!pip(x, z, ring)) continue;
        n++;
        if ([...bG.near(x, z)].some((b) => pip(x, z, b.poly))) inOsm++;
        else if ([...aG.near(x, z)].some((a) => pip(x, z, a.poly)) || [...roadSegs.near(x, z, 15)].some((s) => segDist(x, z, s.ax, s.az, s.bx, s.bz)[0] < s.hw)) blocked++;
      }
      if (n < 10 || inOsm > n * 0.1) continue;
      // thin slivers (< 4 m wide: trailers, car rows) are not buildings either
      const wide = (2 * Math.abs(areaOf(ring))) / ring.reduce((s, p, i) => s + Math.hypot(p[0] - ring[(i + 1) % ring.length][0], p[1] - ring[(i + 1) % ring.length][1]), 0);
      if (blocked > n * 0.3 || wide < 2.6) { skipped++; if (process.env.SKIPLOG) console.log("  skip c" + f.properties.objectid, Math.round((x0 + x1) / 2), Math.round((z0 + z1) / 2), { blocked: +(blocked / n).toFixed(2), wide: +wide.toFixed(1), h }); continue; }
      ring = orient(simplify(ring, 0.3, true), true);
      if (ring.length < 3) continue;
      const id = "c" + f.properties.objectid;
      const bl = buildingOf({ building: "yes", height: String(Math.round(h * 10) / 10) }, ring, undefined, id);
      if (bl) { buildings.push(styleBuilding(bl, { building: "yes" })); added++; }
    }
  }
  console.log(`  county footprints: ${added} buildings OSM is missing added, ${skipped} skipped (now parking / road / pitch / water)`);
}

// ---------------------------------------------------------------------------------------------
// Pavement: real widths, then trimmed so no street, walk or drive runs through a wall (campus-pavement.mjs)
for (const l of joinStreetEnds(paths, BOUNDS)) console.log("  " + l); // street ends onto the road they meet (campus-streets.mjs)
for (const l of await fitWidths(paths, { ll: (x, z) => [ORIGIN.lat - z / MZ, ORIGIN.lon + x / MX] })) console.log("  " + l);
for (const l of fitPavement(paths, buildings, { pip, bbox, areas })) console.log("  " + l);
for (const l of fitCarriageways(paths)) console.log("  " + l); // side-by-side carriageways meet, not overlap (campus-streets.mjs)
for (const l of [...closeDriveGaps(paths), ...fitLanePlans(paths), ...taperSteps(paths)]) console.log("  " + l); // lanes fit, kerbs taper (campus-streets.mjs)
// (the doors of the last build-doors.mjs run)
const DOORS = [...readFileSync(join(dirname(OUT), "doors.ts"), "utf8").matchAll(/\[(-?[\d.]+),\s*(-?[\d.]+),\s*(-?[\d.]+),\s*([\d.]+)/g)].map((m) => m.slice(1).map(Number));
{
  // a link that climbs more than 1:2 on the lidar crosses a wall or bank (an unmapped flight at most): as a walk it was
  // eased into a ramp that dragged the walk above it 1.4 m down (898,-32: a 3 m wall between the two walks)
  await ensureDem();
  const dem = await readDem(), steep = [];
  for (const l of await linkWalks(paths, { doors: DOORS, solids: JSON.parse(readFileSync(join(HERE, "campus-solids.json"), "utf8")), buildings, areas, bounds: BOUNDS, ll: (x, z) => [ORIGIN.lat - z / MZ, ORIGIN.lon + x / MX] })) {
    const ys = l.pts.map(([x, z]) => (dem.inside(...ll(x, z)) ? dem.at(...ll(x, z)) : NaN)), L = l.pts.reduce((s, q, i) => s + (i ? Math.hypot(q[0] - l.pts[i - 1][0], q[1] - l.pts[i - 1][1]) : 0), 0);
    if (Math.abs(ys.at(-1) - ys[0]) > L * 0.5 + 0.3) {
      steep.push(l.pts[0].map(Math.round).join(","));
      // and the walk it left from stops 0.8 m shorter, at the wall's foot: its last 2.5 m cell climbed the wall (a 12 cm
      // step in its last 30 cm)
      for (const p of paths) if (p.kind !== "rail" && p.kind !== "steps" && p.pts.length > 1) for (const end of [0, 1]) {
        const i = end ? p.pts.length - 1 : 0, e = p.pts[i], b = p.pts[end ? i - 1 : 1], d = Math.hypot(e[0] - b[0], e[1] - b[1]);
        if (Math.hypot(e[0] - l.pts[0][0], e[1] - l.pts[0][1]) < 0.6 && d > 2) p.pts[i] = [e[0] + ((b[0] - e[0]) * 0.8) / d, e[1] + ((b[1] - e[1]) * 0.8) / d];
      }
      continue;
    }
    trimSides(l);
    paths.push(l);
  }
  if (steep.length) console.log(`  ${steep.length} walk links left out, steeper than 1:2 on the lidar: ${steep.join(" ")}`);
}

// ---------------------------------------------------------------------------------------------
// Spatial indexes for placement checks
const pathSegs = grid(16);
for (const p of paths) for (let i = 1; i < p.pts.length; i++) {
  const [ax, az] = p.pts[i - 1], [bx, bz] = p.pts[i], hw = p.width / 2;
  pathSegs.add({ ax, az, bx, bz, hw, p }, [Math.min(ax, bx) - hw, Math.min(az, bz) - hw, Math.max(ax, bx) + hw, Math.max(az, bz) + hw]);
}
function pathClear(x, z, margin, skip) {
  for (const s of pathSegs.near(x, z, margin + 15)) {
    if (s.p === skip) continue;
    if (segDist(x, z, s.ax, s.az, s.bx, s.bz)[0] < s.hw + margin) return false;
  }
  return true;
}
function nearestPath(x, z, maxR, filter) {
  let best = null, bd = maxR;
  for (const s of pathSegs.near(x, z, maxR)) {
    if (filter && !filter(s.p)) continue;
    const [d, qx, qz] = segDist(x, z, s.ax, s.az, s.bx, s.bz);
    if (d < bd) { bd = d; best = { d, qx, qz, p: s.p, dx: s.bx - s.ax, dz: s.bz - s.az }; }
  }
  return best;
}
const bGrid = grid(24);
for (const b of buildings) if (!b.minHeight) bGrid.add(b, bbox(b.poly));
function inBuilding(x, z, margin) {
  for (const b of bGrid.near(x, z, margin + 2)) {
    if (pip(x, z, b.poly)) return true;
    if (margin > 0 && ringDist(x, z, b.poly) < margin) return true;
  }
  return false;
}
const aGrid = grid(32);
for (const a of areas) aGrid.add(a, bbox(a.poly));
function areaAt(x, z, kinds) {
  for (const a of aGrid.near(x, z)) if (kinds.includes(a.kind) && pip(x, z, a.poly) && !(a.holes || []).some((h) => pip(x, z, h))) return a;
  return null;
}

// ---------------------------------------------------------------------------------------------
// Terrain
console.log("terrain...");
// 2.5 m: the 3DEP lidar is 1 m, and on a 5 m grid every bank not square to the grid (the rail beds, the lagoon,
// Wade Park's ravine, Euclid and Chester) became a sawtooth of 5 m triangles.
const STEP = 2.5;
const TERRAIN_U = 20; // heights stored in 5 cm steps (packTerrain; campus-geo.mjs flattenFine rounds to them)
const cols = Math.floor((BOUNDS.maxX - BOUNDS.minX) / STEP) + 2, rows = Math.floor((BOUNDS.maxZ - BOUNDS.minZ) / STEP) + 2;
const dem = createDem(15);
await dem.load(BOX.s - 0.003, BOX.w - 0.003, BOX.n + 0.003, BOX.e + 0.003);
let H = new Float64Array(cols * rows);
for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) H[j * cols + i] = dem.at(...ll(BOUNDS.minX + i * STEP, BOUNDS.minZ + j * STEP));
// The Terrarium z15 tiles are a resampled ~10 m product: they round off the Doan Brook ravine, the Cedar Hill bank,
// the Wade Lagoon basin and the Elephant Steps, and read ~0.2 m low on average. Where the USGS 3DEP 1 m lidar
// bare-earth DEM is available (fetched once by spatial-ref.mjs into scripts/.cache), each grid node takes the mean of
// the lidar cells within +-2.5 m (one grid cell, so kerbs and lidar noise average out). Terrarium stays for the far field.
if (["s", "n", "w", "e"].some((k) => DEM_REF_BOX[k] !== BOX[k])) throw new Error("spatial-ref.mjs BOX differs from build-campus.mjs BOX");
{
  await ensureDem();
  const lidar = await readDem();
  let nl = 0;
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const [la, lo] = ll(BOUNDS.minX + i * STEP, BOUNDS.minZ + j * STEP);
    if (lidar.inside(la, lo)) { H[j * cols + i] = lidar.mean(la, lo, STEP / 2 / MZ, STEP / 2 / MX); nl++; }
  }
  console.log(`  3DEP 1 m lidar on ${nl} of ${cols * rows} grid nodes`);
}
// Light blur on gentle ground only (a few decimetres of lidar noise remain), raw heights on and next to real banks
// (Doan Brook, Cedar Hill escarpment, rail embankments).
H = smoothTerrain(H, cols, rows, STEP, { sigma: 1, s0: 0.18, s1: 0.3, dilate: 1 });
// Then a least-squares fit of the grid to the lidar itself, sampled 4 x 4 in every cell through the same two triangles
// the game draws, with a light membrane between neighbours (ground-error.mjs: the node means plus blur were 18 cm rms
// off the lidar on a 2 m sample, and steepened or flattened every bank; the fit is 11 cm). Walks and streets count four
// times: they are where the ground is seen and walked, and a bank beside them should take the slope rather than the
// walk (centre lines every metre, and 0.6 m to each side; not bridges, tunnels or covered ways).
// within 3.4 m of a rail line's centre (the flat bed, campus-ground.mjs): the bed is the rail's, walks do not reshape it
const railLines = (only = () => true) => {
  const segs = [];
  for (const p of paths) if (p.kind === "rail" && only(p)) for (let i = 1; i < p.pts.length; i++) segs.push([...p.pts[i - 1], ...p.pts[i]]);
  const g = new Map();
  for (const sg of segs) for (let x = Math.floor(Math.min(sg[0], sg[2]) / 8) - 1; x <= Math.floor(Math.max(sg[0], sg[2]) / 8) + 1; x++) for (let z = Math.floor(Math.min(sg[1], sg[3]) / 8) - 1; z <= Math.floor(Math.max(sg[1], sg[3]) / 8) + 1; z++) (g.get(x + "," + z) || g.set(x + "," + z, []).get(x + "," + z)).push(sg);
  return (x, z, r = 3.4) => (g.get(Math.floor(x / 8) + "," + Math.floor(z / 8)) || []).some((sg) => segDist(x, z, ...sg)[0] < r);
};
const railNear = railLines();
// under a rail bridge (and 4 m either side of it) the lidar keeps the deck and the abutments: a walk passing under took
// their 4 m (592,-904: the walk climbed 1.8 m in its last 3 m to meet the one under the Short Line). Its level there
// comes from the walk either side; the underpass carve (campus-ground.mjs) then gives it its clearance.
const underRail = railLines((p) => !!p._t?.bridge);
let held = null; // grid nodes held at their walk's level (water, streams and rail beds leave them be)
{
  const lidar = await readDem(), extra = [];
  const level = (p) => !(p.kind === "steps" || p.kind === "rail" || (p._t && (p._t.bridge || p._t.tunnel || p._t.covered === "yes" || +p._t.layer > 0)));
  for (const p of paths) {
    if (!level(p)) continue;
    for (let i = 1; i < p.pts.length; i++) {
      const [ax, az] = p.pts[i - 1], [bx, bz] = p.pts[i], l = Math.hypot(bx - ax, bz - az) || 1, nx = -(bz - az) / l, nz = (bx - ax) / l;
      for (let d = 0; d < l; d += 1) for (const o of [-0.6, 0, 0.6]) extra.push([ax + ((bx - ax) * d) / l + nx * o, az + ((bz - az) * d) / l + nz * o, 4]);
    }
  }
  // and the ground just beyond each end of a flight: a flight's rise is read from the ground at its two ends
  for (const p of paths) if (p.kind === "steps" && p.pts.length > 1) for (const [e, b] of [[p.pts[0], p.pts[1]], [p.pts.at(-1), p.pts.at(-2)]]) {
    const l = Math.hypot(e[0] - b[0], e[1] - b[1]) || 1, ux = (e[0] - b[0]) / l, uz = (e[1] - b[1]) / l;
    for (const s of [0.5, 1.5, 3]) for (const o of [-0.5, 0, 0.5]) extra.push([e[0] + ux * s - uz * o * p.width, e[1] + uz * s + ux * o * p.width, 10]);
  }
  // no lidar under a building or within 1 m of its walls: bare-earth there is the classifier's interpolation across
  // the footprint (long sloping fans that left dark pits on the Nord hillside); the membrane carries the ground across
  const W1 = Math.ceil(BOUNDS.maxX - BOUNDS.minX), roofed = new Uint8Array(W1 * Math.ceil(BOUNDS.maxZ - BOUNDS.minZ));
  for (const b of buildings) {
    const [bx0, bz0, bx1, bz1] = bbox(b.poly);
    for (let z = Math.floor(bz0 - 1); z <= bz1 + 1; z++) for (let x = Math.floor(bx0 - 1); x <= bx1 + 1; x++) {
      const i = x - Math.floor(BOUNDS.minX), j = z - Math.floor(BOUNDS.minZ);
      if (i < 0 || j < 0 || i >= W1 || roofed[j * W1 + i]) continue;
      if (pip(x + 0.5, z + 0.5, b.poly) || ringDist(x + 0.5, z + 0.5, b.poly) < 1) roofed[j * W1 + i] = 1;
    }
  }
  const isRoofed = (x, z) => roofed[(Math.floor(z) - Math.floor(BOUNDS.minZ)) * W1 + Math.floor(x) - Math.floor(BOUNDS.minX)] === 1;
  const sample = (x, z) => { const [la, lo] = ll(x, z); return lidar.inside(la, lo) && !isRoofed(x, z) ? lidar.at(la, lo) : NaN; };
  // Walks and streets keep their own level across the cells they lie in: the nodes of every cell a walk or street
  // touches are fitted first to the lidar on the walks alone (a bench, as walks are built across a slope), then held
  // while the rest of the ground is fitted to all of it. A wall or bank beside a walk then rises in the next cell
  // instead of tilting the walk (placement-test section 6: on a free fit the 2.5 m grid put 27 walks on a 1:1 slope).
  const fixed = benchNodes(paths.filter(level), BOUNDS, STEP, cols, rows);
  held = fixed.nodes;
  // a walk under a rail bridge: its lidar there is the deck and abutments, so it takes a straight line between its
  // lidar levels either side (on a 0.5 m raster: 592,-904 climbed 1.8 m in 3 m into the Short Line's abutment)
  const under = new Map(), uk = (x, z) => Math.floor(x * 2) * 65536 + Math.floor(z * 2);
  for (const p of paths) if (level(p) && !/^(major|road|service)$/.test(p.kind)) {
    const P = [];
    for (let k = 1; k < p.pts.length; k++) {
      const [ax, az] = p.pts[k - 1], [bx, bz] = p.pts[k], l = Math.hypot(bx - ax, bz - az) || 1, m = Math.ceil(l / 0.25);
      for (let i = k === 1 ? 0 : 1; i <= m; i++) { const x = ax + ((bx - ax) * i) / m, z = az + ((bz - az) * i) / m; P.push([x, z, -(bz - az) / l, (bx - ax) / l, underRail(x, z, 5.6)]); }
    }
    for (let i = 0; i < P.length; i++) {
      if (!P[i][4]) continue;
      let j = i;
      while (j < P.length && P[j][4]) j++;
      // (a walk that ends under the bridge: the ground straight on past its end, where it meets the next walk)
      const past = (e, sg) => { for (let d = 0.25; d <= 8; d += 0.25) { const x = e[0] + e[3] * sg * d, z = e[1] - e[2] * sg * d; if (!underRail(x, z, 5.6)) return sample(x, z); } return NaN; };
      const y0 = i > 0 ? sample(P[i - 1][0], P[i - 1][1]) : past(P[0], -1), y1 = j < P.length ? sample(P[j][0], P[j][1]) : past(P.at(-1), 1);
      for (let q = i; q < j; q++) {
        const y = Number.isNaN(y0) ? y1 : Number.isNaN(y1) ? y0 : y0 + ((y1 - y0) * (q - i + 1)) / (j - i + 1);
        if (Number.isNaN(y)) continue;
        for (let o = -p.width / 2; o <= p.width / 2 + 1e-6; o += 0.25) under.set(uk(P[q][0] + P[q][2] * o, P[q][1] + P[q][3] * o), y);
      }
      i = j;
    }
  }
  const onWalk = (x, z) => fixed.band(x, z);
  // the streets are smooth in the same solve: a car feels no kink along a lane, and a street lies flat kerb to kerb
  // with at most a 2.5 % fall (campus-geo.mjs roadTerms; before, a pass after the fit dragged the ground to a smoothed
  // street profile and tipped the walks beside it)
  const terms = roadTerms(paths, sample);
  const walkFit = (more = []) => fitTerrain(H, cols, rows, STEP, BOUNDS.minX, BOUNDS.minZ, (x, z) => (!onWalk(x, z) ? NaN : underRail(x, z, 5.6) ? (under.get(uk(x, z)) ?? NaN) : sample(x, z)), { lambda: 0.4, iters: 150, extra: extra.concat(more), own: true, terms });
  // and no walk steeper than 1:2.5 along its line: where the lidar has a wall or an unmapped flight across a walk, or a
  // walk runs straight down a bank, its climb is spread into a ramp (the walk samples there take the ramp's heights)
  const H1 = walkFit(), ramps = gradeLimit(paths.filter((p) => level(p) && !/^(major|road|service|rail)$/.test(p.kind)), (x, z) => triAt(H1, x, z), 0.4, 40, false, railNear);
  H = walkFit(ramps.samples);
  H = fitTerrain(H, cols, rows, STEP, BOUNDS.minX, BOUNDS.minZ, sample, { lambda: 0.4, iters: 150, extra, fixed: fixed.nodes });
  console.log(`  ${terms.length} street terms; ${fixed.count} of ${cols * rows} nodes held at their walk's level; ${ramps.ramps} walks eased into ramps (${ramps.steep} too steep to ease)`);
}
// the grid's own triangles (as world-geom.ts draws them) over a height array A
function triAt(A, x, z) {
  const fx = Math.min(cols - 1.0001, Math.max(0, (x - BOUNDS.minX) / STEP)), fz = Math.min(rows - 1.0001, Math.max(0, (z - BOUNDS.minZ) / STEP));
  const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * cols + i;
  const h00 = A[k], h10 = A[k + 1], h01 = A[k + cols], h11 = A[k + cols + 1];
  return u >= v ? h00 + (h10 - h00) * u + (h11 - h10) * v : h00 + (h11 - h01) * u + (h01 - h00) * v;
}
const gridH = (x, z) => {
  const fx = Math.min(cols - 1.001, Math.max(0, (x - BOUNDS.minX) / STEP)), fz = Math.min(rows - 1.001, Math.max(0, (z - BOUNDS.minZ) / STEP));
  const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
  return (H[j * cols + i] * (1 - u) + H[j * cols + i + 1] * u) * (1 - v) + (H[(j + 1) * cols + i] * (1 - u) + H[(j + 1) * cols + i + 1] * u) * v;
};
const base = gridH(0, 0);
for (let k = 0; k < H.length; k++) H[k] -= base;
// Water: a flat level just under the lowest bank, and a basin carved under it.
for (const a of areas) {
  if (a.kind !== "water") continue;
  const bank = [];
  for (const [x, z] of a.poly) bank.push(gridH(x, z));
  bank.sort((p, q) => p - q);
  // lidar returns off open water are the surface itself: take the median 3+ m in from the bank, never above the
  // low bank (the old rule, bank p15 - 0.35 m, sat 1 m under the lidar surface on the Rockefeller Park pond).
  const [x0, z0, x1, z1] = bbox(a.poly), mid = [];
  const shore = [];
  for (const p of paths) if (p.kind !== "rail" && p.kind !== "steps" && !p._t?.bridge) for (let k = 1; k < p.pts.length; k++) {
    const P = p.pts[k - 1], Q = p.pts[k];
    if (Math.max(P[0], Q[0]) > x0 - 10 && Math.min(P[0], Q[0]) < x1 + 10 && Math.max(P[1], Q[1]) > z0 - 10 && Math.min(P[1], Q[1]) < z1 + 10) shore.push([P, Q, p.width / 2]);
  }
  for (let z = z0; z <= z1; z += 2.5) for (let x = x0; x <= x1; x += 2.5) if (pip(x, z, a.poly) && ringDist(x, z, a.poly) > 3) mid.push(gridH(x, z));
  mid.sort((p, q) => p - q);
  const low = bank[Math.floor(bank.length * 0.15)];
  const level = mid.length >= 4 ? Math.min(mid[mid.length >> 1], low - 0.1) : low - 0.35;
  a._y = Math.round(level * 10) / 10;
  for (let j = Math.max(0, Math.floor((z0 - BOUNDS.minZ) / STEP)); j <= Math.min(rows - 1, Math.ceil((z1 - BOUNDS.minZ) / STEP)); j++)
    for (let i = Math.max(0, Math.floor((x0 - BOUNDS.minX) / STEP)); i <= Math.min(cols - 1, Math.ceil((x1 - BOUNDS.minX) / STEP)); i++) {
      const x = BOUNDS.minX + i * STEP, z = BOUNDS.minZ + j * STEP;
      if (pip(x, z, a.poly) && !held[j * cols + i]) {
        // (a node held at a walk's level stays: the walk's edge is the bank) (within a cell of a walk or street on the bank only just under the water: the lagoon's edges are walls, and
        // a deep node there tipped the walk beside it 2 m down into the water)
        const d = ringDist(x, z, a.poly), wall = shore.some(([p, q, w]) => segDist(x, z, p[0], p[1], q[0], q[1]) < w + STEP);
        H[j * cols + i] = Math.min(H[j * cols + i], level - (wall ? 0.1 : Math.min(1.6, 0.4 + d * 0.12)));
      }
    }
}
// Open streams (Doan Brook through Ambler Park): OSM waterway lines minus culverts and tunnels. Each is resampled
// every 2.5 m with a bed level (local ground minimum, never rising downstream: OSM waterways point downstream).
// A shallow channel is carved around it (flat floor, then a bank ramp), except under roads and bridges, and the
// water ribbon height is baked per sample.
const streams = []; // { w, pts: [x, z, y][] }
{
  const resample = (pl, d) => {
    const out = [pl[0]];
    let carry = d;
    for (let i = 1; i < pl.length; i++) {
      const [ax, az] = pl[i - 1], [bx, bz] = pl[i], L = Math.hypot(bx - ax, bz - az);
      for (let s = carry; s < L; s += d) out.push([ax + ((bx - ax) * s) / L, az + ((bz - az) * s) / L]);
      carry = (carry - L) % d;
      if (carry <= 0) carry += d;
    }
    out.push(pl.at(-1));
    return out;
  };
  const H0 = H.slice();
  const lowAround = (x, z, r) => {
    let m = Infinity;
    for (let j = Math.max(0, Math.floor((z - r - BOUNDS.minZ) / STEP)); j <= Math.min(rows - 1, Math.ceil((z + r - BOUNDS.minZ) / STEP)); j++)
      for (let i = Math.max(0, Math.floor((x - r - BOUNDS.minX) / STEP)); i <= Math.min(cols - 1, Math.ceil((x + r - BOUNDS.minX) / STEP)); i++)
        if ((BOUNDS.minX + i * STEP - x) ** 2 + (BOUNDS.minZ + j * STEP - z) ** 2 <= r * r) m = Math.min(m, H0[j * cols + i]);
    return m === Infinity ? gridH(x, z) : m;
  };
  // roads, rail and bridges keep their ground (the stream passes under them)
  const roadish = (p) => (p._f & 4) || /^(major|road|service|rail)$/.test(p.kind);
  const noCarve = (x, z, r) => { const np = nearestPath(x, z, r + 15, roadish); return !!np && np.d < np.p.width / 2 + r; };
  let culverts = 0, carved = 0;
  for (const w of ways.values()) {
    const t = w.tags;
    if (!t || !/^(stream|river|brook|canal)$/.test(t.waterway || "")) continue;
    if (t.tunnel || t.culvert === "yes" || t.location === "underground" || t.man_made === "pipeline" || (+t.layer || 0) < 0) { culverts++; continue; }
    const width = Math.min(12, Math.max(2, meters(t.width) || (t.waterway === "river" ? 8 : 3)));
    for (const part of clipLine(toXZ(wayLL(w)))) {
      if (polyLen(part) < 4) continue;
      let run = [];
      const flush = () => { if (run.length > 1) streams.push({ w: width, pts: run }); run = []; };
      let bedPrev = Infinity;
      for (const [x, z] of resample(part, 2.5)) {
        if (areaAt(x, z, ["water"])) { flush(); continue; } // flows into a mapped pond: that surface takes over
        const bed = Math.min(bedPrev + 0.02, lowAround(x, z, width / 2 + 3) - 0.45);
        bedPrev = bed;
        run.push([x, z, bed]);
      }
      flush();
    }
  }
  // carve
  for (const s of streams) {
    const flat = s.w / 2 + 2.5, edge = s.w / 2 + 6;
    for (const [x, z, bed] of s.pts) {
      if (noCarve(x, z, edge)) continue;
      for (let j = Math.max(0, Math.floor((z - edge - BOUNDS.minZ) / STEP)); j <= Math.min(rows - 1, Math.ceil((z + edge - BOUNDS.minZ) / STEP)); j++)
        for (let i = Math.max(0, Math.floor((x - edge - BOUNDS.minX) / STEP)); i <= Math.min(cols - 1, Math.ceil((x + edge - BOUNDS.minX) / STEP)); i++) {
          const r = Math.hypot(BOUNDS.minX + i * STEP - x, BOUNDS.minZ + j * STEP - z);
          if (r >= edge) continue;
          const k = j * cols + i, tt = Math.min(1, Math.max(0, (r - flat) / (edge - flat))), sm = tt * tt * (3 - 2 * tt);
          const target = bed + Math.max(0, H0[k] - bed) * sm;
          if (target < H[k] && !held[k]) { H[k] = target; carved++; } // (a walk across it: a culvert)
        }
    }
  }
  // water surface: a little above the bed, and never above the (possibly uncarved) ground at the centre line
  for (const s of streams) for (const p of s.pts) p[2] = Math.min(p[2] + 0.3, gridH(p[0], p[1]) + 0.3);
  const L = streams.reduce((a, s) => a + (s.pts.length - 1) * 2.5, 0);
  console.log(`  streams: ${streams.length} open runs, ${L.toFixed(0)} m (${culverts} culvert/tunnel ways skipped), ${carved} grid cells carved`);
}
const streamGrid = grid(16);
for (const s of streams) for (const [x, z] of s.pts) streamGrid.add({ x, z, r: s.w / 2 }, [x, z, x, z]);
const nearStream = (x, z, m) => { for (const p of streamGrid.near(x, z, m + 8)) if (Math.hypot(p.x - x, p.z - z) < p.r + m) return true; return false; };
// Rail beds, bridge decks, underpasses, platforms, skywalks, retaining walls (campus-ground.mjs): edits H in place
// and bakes per-vertex heights (path._y) for rail and bridge paths.
console.log("ground structures...");
const ground = groundStructures({ paths, ways, wayLL, toXZ, closed, H, cols, rows, STEP, BOUNDS, gridH, buildings, streams, inB, held });
// the rail beds, underpasses and fills just made can tip a walk beside them again: ease what is left, cutting only
{
  // (by the flags the game uses: a boardwalk on the ground is a walk like any other now)
  const walks = paths.filter((p) => /^(footway|path|cycleway|pedestrian|track|steps_link)$/.test(p.kind) && !(p._f & (4 | 32 | 64)));
  const r = gradeLimit(walks, (x, z) => triAt(H, x, z), 0.4, 40, true, railNear);
  if (r.ramps) H.set(fitTerrain(H, cols, rows, STEP, BOUNDS.minX, BOUNDS.minZ, () => NaN, { lambda: 0.4, iters: 300, extra: r.samples, own: true }));
  console.log(`  ${r.ramps} walks eased again beside rail beds and fills (${r.steep} too steep to ease)`);
  // and what a walker would still trip on: a triangle under the walk with one corner down a bank (rail tracks and stair
  // flights keep theirs; near them the test does not look either; under a rail bridge the abutment beside the walk is a
  // wall, and levelling it lifted the walk 1 m onto it at 592,-904)
  const flights = paths.filter((p) => p.kind === "steps" || p.kind === "rail");
  const near = (x, z, d0) => flights.some((p) => p.pts.some((b, i) => i && segDist(x, z, p.pts[i - 1][0], p.pts[i - 1][1], b[0], b[1])[0] < p.width / 2 + d0));
  const nodeXZ = (k) => [BOUNDS.minX + (k % cols) * STEP, BOUNDS.minZ + Math.floor(k / cols) * STEP];
  const keep = (k) => railNear(...nodeXZ(k), 2); // (the track, and the nodes of the triangles under it)
  const left = smoothWalkSteps(walks.filter((p) => /^(footway|path|cycleway)$/.test(p.kind)), H, cols, rows, STEP, BOUNDS.minX, BOUNDS.minZ, (x, z) => near(x, z, 1) || underRail(x, z, 5.6), keep);
  // the ground just beyond each stair end, where a flight meets its walk (placement-test section 5): straight out 1.2 m
  // from the end, at the centre and half way to each side
  const approach = [];
  for (const p of paths) if (p.kind === "steps" && p.pts.length > 1) for (const [e, b] of [[p.pts[0], p.pts[1]], [p.pts.at(-1), p.pts.at(-2)]]) {
    const l = Math.hypot(e[0] - b[0], e[1] - b[1]) || 1, ux = (e[0] - b[0]) / l, uz = (e[1] - b[1]) / l;
    for (const o of [-0.5, 0, 0.5]) { const ox = -uz * o * p.width / 2, oz = ux * o * p.width / 2; approach.push({ pts: [[e[0] + ox + ux * 0.05, e[1] + oz + uz * 0.05], [e[0] + ox + ux * 1.3, e[1] + oz + uz * 1.3]], width: 1 }); }
  }
  const lips = smoothWalkSteps(approach, H, cols, rows, STEP, BOUNDS.minX, BOUNDS.minZ, () => false, keep, 0.08);
  console.log(`  ${lips.length} stair ends still with ground over 1:2 beyond them`);
  console.log(`  ${left.length} walks still with a step over 6 cm: ${left.map(([x, z, d]) => `${x.toFixed(0)},${z.toFixed(0)} ${(d * 100).toFixed(0)} cm`).join(", ")}`);
}
for (const l of ground.log) console.log("  " + l);
// 2.5 m detail only where it shows: in-between nodes within 15 cm of the 5 m triangles (5 cm under walks) go onto them (campus-geo.mjs
// flattenFine), except by stair ends, rail beds and bridge ends, whose steps and decks are measured to the centimetre.
{
  const spots = [];
  for (const p of paths) if ((p.kind === "steps" || p._t?.bridge) && p.pts.length > 1) for (const e of [p.pts[0], p.pts.at(-1)]) spots.push([e[0], e[1], p.kind === "steps" ? 3 + p.width / 2 : 4 + p.width / 2]);
  const sg = new Map();
  for (const sp of spots) for (let gx = Math.floor((sp[0] - sp[2]) / 8); gx <= Math.floor((sp[0] + sp[2]) / 8); gx++) for (let gz = Math.floor((sp[1] - sp[2]) / 8); gz <= Math.floor((sp[1] + sp[2]) / 8); gz++) { const k = gx + "," + gz; if (!sg.has(k)) sg.set(k, []); sg.get(k).push(sp); }
  const keep = (i, j) => {
    const x = BOUNDS.minX + i * STEP, z = BOUNDS.minZ + j * STEP;
    return railNear(x, z, 6) || (sg.get(Math.floor(x / 8) + "," + Math.floor(z / 8)) || []).some(([sx, sz, r]) => Math.hypot(x - sx, z - sz) < r);
  };
  const r = flattenFine(H, cols, rows, (k) => (held?.[k] ? 0.05 : 0.15), keep, 1 / TERRAIN_U);
  console.log(`  2.5 m detail: ${r.kept} in-between nodes kept, ${r.moved} put on the 5 m triangles (rms ${(r.rms * 100).toFixed(1)} cm)`);
}
for (const p of paths) if (p._plain) trimSides(p); // bridges that lie on the ground are walks like any other

let hmin = Infinity, hmax = -Infinity;
for (const v of H) { hmin = Math.min(hmin, v); hmax = Math.max(hmax, v); }
console.log(`  grid ${cols}x${rows} step ${STEP}, base ${base.toFixed(2)} m, range ${hmin.toFixed(1)}..${hmax.toFixed(1)}`);
const hAt = gridH; // after normalisation (shares H)

// ---------------------------------------------------------------------------------------------
// Far field: coarse DEM out to 5 km past the map edge (Cleveland Heights escarpment, Lake View Cemetery, the lake
// shore), so the horizon past the playable area is real ground. Terrarium z12 (~29 m px), box-averaged into 100 m
// cells, heights relative to the same base. Lake Erie bathymetry is clamped to the lake surface.
console.log("far field...");
const FAR = 5000, FSTEP = 100, LAKE = 174.2; // Lake Erie long-term mean surface, m (IGLD85 ~ NAVD88 here)
const far = {
  step: FSTEP,
  x0: Math.floor((BOUNDS.minX - FAR) / FSTEP) * FSTEP,
  z0: Math.floor((BOUNDS.minZ - FAR) / FSTEP) * FSTEP,
};
far.cols = Math.round((Math.ceil((BOUNDS.maxX + FAR) / FSTEP) * FSTEP - far.x0) / FSTEP) + 1;
far.rows = Math.round((Math.ceil((BOUNDS.maxZ + FAR) / FSTEP) * FSTEP - far.z0) / FSTEP) + 1;
const farH = new Float64Array(far.cols * far.rows);
{
  const farDem = createDem(12);
  const [laS, loW] = ll(far.x0 - FSTEP, far.z0 + far.rows * FSTEP), [laN, loE] = ll(far.x0 + far.cols * FSTEP, far.z0 - FSTEP);
  await farDem.load(laS, loW, laN, loE);
  for (let j = 0; j < far.rows; j++) for (let i = 0; i < far.cols; i++) {
    const cx = far.x0 + i * FSTEP, cz = far.z0 + j * FSTEP;
    let s = 0;
    for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) s += farDem.at(...ll(cx + (a - 1.5) * 25, cz + (b - 1.5) * 25));
    farH[j * far.cols + i] = Math.max(LAKE, s / 16) - base;
  }
  far.lake = LAKE - base;
  // agreement with the detailed grid where they overlap (sanity check of alignment and datum)
  let d2 = 0, n = 0;
  for (let j = 0; j < far.rows; j++) for (let i = 0; i < far.cols; i++) {
    const x = far.x0 + i * FSTEP, z = far.z0 + j * FSTEP;
    if (!inB(x, z, -60)) continue;
    const e = farH[j * far.cols + i] - gridH(x, z);
    d2 += e * e; n++;
  }
  let lake = 0;
  for (const v of farH) if (v <= far.lake + 0.01) lake++;
  console.log(`  far grid ${far.cols}x${far.rows} step ${FSTEP} from (${far.x0}, ${far.z0}); vs detailed grid RMS ${Math.sqrt(d2 / n).toFixed(2)} m over ${n} cells; ${lake} lake cells`);
}

// ---------------------------------------------------------------------------------------------
// Trees
// Positions: OSM natural=tree nodes and tree rows (real, mapped), then crowns fitted to a real canopy mask:
//   - Cuyahoga County Planning Commission Urban Tree Canopy, 2017 land cover from LiDAR + imagery (UVM SAL), canopy
//     classes "No Change" + "Gain" of the 2011-2017 change layer (free public service, as-is; gis.cuyahogacounty.gov)
//   - USDA NAIP 2023-05-26 4-band orthoimagery (public domain), strict NDVI + dark-crown test, for canopy grown since 2017.
// Each OSM tree is sized from the canopy around it (no canopy = young planting). The rest of the canopy is filled with
// trunks greedily at the deepest uncovered canopy point (distance transform = crown radius). No canopy, no tree: so no
// trees in plazas, on lawns that are open in the aerials, or in front of entrances. Species are not mapped anywhere
// public for University Circle: they come from setting (street tree lawn, woods / ravine, campus lawn) using Cleveland's
// street tree mix (Cleveland Tree Plan 2015) and the native beech-maple / oak woods of Wade and Rockefeller Parks.
// If the imagery services are unreachable and not cached, falls back to the old density scatter.
console.log("trees...");
const tGrid = new Map(), TC = 4;
const tk = (x, z) => Math.floor(x / TC) * 100003 + Math.floor(z / TC);
function treeNear(x, z, r) {
  const ci = Math.floor(x / TC), cj = Math.floor(z / TC), n = Math.ceil(r / TC);
  for (let i = ci - n; i <= ci + n; i++) for (let j = cj - n; j <= cj + n; j++) for (const t of tGrid.get(i * 100003 + j) || []) if ((t.x - x) ** 2 + (t.z - z) ** 2 < r * r) return true;
  return false;
}
function addTree(x, z, kind, h, extra) {
  const t = { x, z, kind, h, ...extra };
  trees.push(t);
  const k = tk(x, z);
  (tGrid.get(k) || tGrid.set(k, []).get(k)).push(t);
  return t;
}
// Canopy mask on a ~1 m grid aligned with the map (equirectangular, same projection as xz()).
const canopy = await (async () => {
  const { existsSync, readFileSync } = await import("node:fs");
  const { decodePng } = await import("./campus-geo.mjs");
  const CDIR = join(HERE, ".cache");
  mkdirSync(CDIR, { recursive: true });
  // ArcGIS widens the box to keep pixels square in degrees: ask for exactly the box aspect in degrees (1 m rows, ~0.75 m columns)
  const H = Math.round((BOX.n - BOX.s) * MZ), W = Math.round((H * (BOX.e - BOX.w)) / (BOX.n - BOX.s));
  const bb = `${BOX.w},${BOX.s},${BOX.e},${BOX.n}`;
  const get = async (name, url) => {
    const f = join(CDIR, name);
    if (existsSync(f)) return decodePng(readFileSync(f));
    for (let k = 0; k < 3; k++) {
      try {
        const r = await fetch(url, { headers: { "User-Agent": "campus-game-map-builder/1.0 (one-off build, cached)" } });
        const b = Buffer.from(await r.arrayBuffer());
        if (r.ok && b[0] === 0x89) { writeFileSync(f, b); return decodePng(b); }
      } catch {}
      await new Promise((ok) => setTimeout(ok, 2000 * (k + 1)));
    }
    return null;
  };
  const NAIP = "https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer/exportImage";
  const naip = (bands) => `${NAIP}?bbox=${bb}&bboxSR=4326&imageSR=4326&size=${W},${H}&format=png&pixelType=U8&bandIds=${bands}&renderingRule=%7B%22rasterFunction%22%3A%22None%22%7D&interpolation=RSP_BilinearInterpolation&f=image`;
  const ccpc = await get(`ccpc-canopy-${W}x${H}.png`, `https://gis.cuyahogacounty.gov/server/rest/services/CCPC/Tree_Canopy_Change/MapServer/export?bbox=${bb}&bboxSR=4326&imageSR=4326&size=${W},${H}&format=png32&transparent=true&dpi=96&f=image`);
  const rgb = await get(`naip-rgb-${W}x${H}.png`, naip("0,1,2"));
  const cir = await get(`naip-cir-${W}x${H}.png`, naip("3,0,1"));
  if (!ccpc && !(rgb && cir)) return null;
  const n = W * H, m = new Uint8Array(n), loose = new Uint8Array(n);
  let nc = 0, nn = 0;
  if (ccpc) for (let i = 0; i < n; i++) { const p = i * ccpc.bpp; if (ccpc.data[p + 3] === 255 && ccpc.data[p + 1] > ccpc.data[p]) { m[i] = 1; nc++; } } // green = canopy (red = lost 2011-17)
  if (rgb && cir) {
    // strict NAIP crown test on 5x5 / 7x7 means: vegetated (NDVI), dark in the visible (lawns are brighter), bright in NIR (not shade)
    const box = (A, r) => {
      const T = new Float32Array(n), O = new Float32Array(n);
      for (let y = 0; y < H; y++) { let s = 0; for (let x = -r; x <= r; x++) s += A[y * W + Math.min(W - 1, Math.max(0, x))]; for (let x = 0; x < W; x++) { T[y * W + x] = s / (2 * r + 1); s += A[y * W + Math.min(W - 1, x + r + 1)] - A[y * W + Math.max(0, x - r)]; } }
      for (let x = 0; x < W; x++) { let s = 0; for (let y = -r; y <= r; y++) s += T[Math.min(H - 1, Math.max(0, y)) * W + x]; for (let y = 0; y < H; y++) { O[y * W + x] = s / (2 * r + 1); s += T[Math.min(H - 1, y + r + 1) * W + x] - T[Math.max(0, y - r) * W + x]; } }
      return O;
    };
    const V = new Float32Array(n), ND = new Float32Array(n), NI = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const a = i * rgb.bpp, b = i * cir.bpp, N = cir.data[b], R = cir.data[b + 1];
      V[i] = rgb.data[a] + rgb.data[a + 1] + rgb.data[a + 2]; ND[i] = (N - R) / (N + R + 1); NI[i] = N;
    }
    const vm = box(V, 3), ndm = box(ND, 2), nm = box(NI, 2), s = new Uint8Array(n);
    for (let i = 0; i < n; i++) s[i] = ndm[i] > 0.5 && vm[i] < 200 && nm[i] > 150 ? 1 : 0;
    // loose test (more crowns, some lawn edges): only used to size mapped OSM trees, whose trunks are known
    for (let i = 0; i < n; i++) loose[i] = ndm[i] > 0.4 && vm[i] < 240 && nm[i] > 100 ? 1 : 0;
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { // 3x3 erosion drops speckle
      const i = y * W + x;
      if (s[i] && s[i - 1] && s[i + 1] && s[i - W] && s[i + W] && !m[i]) { m[i] = 1; nn++; }
    }
  }
  const x0 = (BOX.w - ORIGIN.lon) * MX, z0 = -(BOX.n - ORIGIN.lat) * MZ, dx = ((BOX.e - BOX.w) * MX) / W, dz = ((BOX.n - BOX.s) * MZ) / H;
  console.log(`  canopy mask ${W}x${H}: ${((nc / n) * 100).toFixed(1)}% CCPC 2017 + ${((nn / n) * 100).toFixed(1)}% NAIP 2023${ccpc ? "" : " (CCPC missing)"}`);
  for (let i = 0; i < n; i++) loose[i] |= m[i];
  // chamfer distance (m) from each canopy cell to the nearest open cell = largest crown that fits there
  const ax = dx, az = dz, d2 = Math.hypot(dx, dz);
  const dist = (M) => {
  const D = new Float32Array(n);
  for (let i = 0; i < n; i++) D[i] = M[i] ? 1e9 : 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (!D[i]) continue; let v = D[i]; if (x) v = Math.min(v, D[i - 1] + ax); if (y) { v = Math.min(v, D[i - W] + az); if (x) v = Math.min(v, D[i - W - 1] + d2); if (x < W - 1) v = Math.min(v, D[i - W + 1] + d2); } D[i] = x === 0 || y === 0 || x === W - 1 || y === H - 1 ? Math.min(v, Math.min(ax, az)) : v; }
  for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) { const i = y * W + x; if (!D[i]) continue; let v = D[i]; if (x < W - 1) v = Math.min(v, D[i + 1] + ax); if (y < H - 1) { v = Math.min(v, D[i + W] + az); if (x < W - 1) v = Math.min(v, D[i + W + 1] + d2); if (x) v = Math.min(v, D[i + W - 1] + d2); } D[i] = v; }
  return D;
  };
  const D = dist(m), DL = dist(loose);
  const cell = (x, z) => { const c = Math.floor((x - x0) / dx), r = Math.floor((z - z0) / dz); return c < 0 || r < 0 || c >= W || r >= H ? -1 : r * W + c; };
  return { W, H, m, D, DL, x0, z0, dx, dz, cell, at: (x, z) => { const i = cell(x, z); return i < 0 ? 0 : m[i]; } };
})();
// Crown radius available at (x, z): the deepest (loose) canopy within 3 m (a trunk is rarely at the exact crown centre).
const crownAt = (x, z) => {
  let best = 0;
  for (let oz = -3; oz <= 3; oz += 1.5) for (let ox = -3; ox <= 3; ox += 1.5) {
    const i = canopy.cell(x + ox, z + oz);
    if (i >= 0) best = Math.max(best, canopy.DL[i] - Math.hypot(ox, oz) * 0.5);
  }
  return best;
};
const COVER = 0.95, DMIN = 2.6; // fill: a new trunk needs >= DMIN m of canopy around it, outside 0.95 x existing crowns
const RMAX = 8.5; // one crown spans at most ~17 m; bigger canopy blobs (woods) take several trees
// height from crown radius: open-grown NE Ohio shade trees run ~2x crown radius + clear trunk
const hOf = (r, rnd, con) => Math.min(con ? 24 : 27, Math.max(4.5, con ? 3.0 * r + 2 + rnd * 3 : 1.9 * r + 3 + rnd * 3));
const CONIFER = /pinus|picea|abies|thuja|taxus|juniper|tsuga|pine|spruce|fir|cedar|hemlock|yew|arborvitae/i;
const SPECIES_RE = [["maple", /acer|maple/i], ["oak", /quercus|oak/i], ["honeylocust", /gleditsia|locust/i], ["plane", /platanus|sycamore|plane/i], ["elm", /ulmus|elm|zelkova/i], ["linden", /tilia|linden|basswood/i], ["ginkgo", /ginkgo/i], ["ornamental", /malus|pyrus|prunus|cercis|magnolia|cornus|amelanchier|crab|cherry|pear|redbud|dogwood|serviceberry/i], ["pine", /pinus|pine/i], ["spruce", /picea|abies|tsuga|thuja|spruce|fir|hemlock|arborvitae/i]];
const osmSp = (tags) => {
  const s = `${tags.genus || ""} ${tags.species || ""} ${tags.taxon || ""} ${tags["species:en"] || ""}`;
  for (const [sp, re] of SPECIES_RE) if (re.test(s)) return sp;
  return null;
};
for (const n of nodes.values()) {
  if (n.tags?.natural !== "tree") continue;
  const [x, z] = xz(n.lat, n.lon);
  if (!inB(x, z) || inBuilding(x, z, 0.5)) continue;
  const sp = `${n.tags.genus || ""} ${n.tags.species || ""} ${n.tags.taxon || ""} ${n.tags["species:en"] || ""}`;
  const r = hash01(n.id % 1e9);
  const kind = n.tags.leaf_type === "needleleaved" || CONIFER.test(sp) ? "conifer" : n.tags.leaf_type === "broadleaved" || sp.trim() ? "deciduous" : r < 0.05 ? "conifer" : "deciduous";
  let h = meters(n.tags.height), cr = 0;
  if (canopy) {
    const c = crownAt(x, z);
    cr = c >= 1.5 ? Math.min(RMAX, Math.max(2.2, c)) : 1.6 + r * 1.2; // no canopy over a mapped tree = young planting
    if (!(h > 2 && h < 40)) h = c >= 1.5 ? hOf(cr, hash01((n.id % 1e9) + 7), kind === "conifer") : 4.5 + r * 2.5;
  } else if (!(h > 2 && h < 40)) h = 7 + hash01((n.id % 1e9) + 7) * 9;
  addTree(x, z, kind, h, { _r: cr, _sp: osmSp(n.tags), _osm: 1 });
}
const osmTrees = trees.length;
// tree rows
for (const w of ways.values()) {
  if (w.tags?.natural !== "tree_row") continue;
  for (const part of clipLine(toXZ(wayLL(w)))) {
    let carry = 0;
    for (let i = 1; i < part.length; i++) {
      const [ax, az] = part[i - 1], [bx, bz] = part[i], L = Math.hypot(bx - ax, bz - az);
      for (let s = carry; s < L; s += 8) {
        const x = ax + ((bx - ax) * s) / L, z = az + ((bz - az) * s) / L;
        if (treeNear(x, z, 4) || inBuilding(x, z, 1.5) || !pathClear(x, z, 0.8)) continue;
        const con = rand() < 0.1, c = canopy ? crownAt(x, z) : 0, cr = c >= 1.5 ? Math.min(RMAX, Math.max(2.2, c)) : 3;
        addTree(x, z, con ? "conifer" : "deciduous", canopy ? hOf(cr, rand(), con) : 7 + rand() * 7, { _r: cr, _osm: 1 });
      }
      carry = (carry - L) % 8;
      if (carry < 0) carry += 8;
    }
  }
}
// Neighbouring mapped trunks bound each other's crowns (a grove of 6 m spacing is not 17 m crowns on a lawn edge).
if (canopy) for (const t of trees) {
  let nn = 99;
  const ci = Math.floor(t.x / TC), cj = Math.floor(t.z / TC);
  for (let i = ci - 3; i <= ci + 3; i++) for (let j = cj - 3; j <= cj + 3; j++) for (const o of tGrid.get(i * 100003 + j) || []) if (o !== t) nn = Math.min(nn, Math.hypot(o.x - t.x, o.z - t.z));
  const cap = Math.max(2.5, nn * 0.75);
  if (t._r > cap) { t._r = cap; t.h = Math.min(t.h, hOf(cap, 0.5, t.kind === "conifer") + 2); }
}
// A trunk may stand under canopy only on soil: not in a footprint, on any path or road, in water, on a pitch or a car park.
const trunkOk = (x, z) => {
  if (!inB(x, z, -3) || inBuilding(x, z, 1.2) || areaAt(x, z, ["water", "sports", "parking"]) || nearStream(x, z, 1.5)) return false;
  for (const s of pathSegs.near(x, z, 16)) {
    const road = s.p.kind === "road" || s.p.kind === "major" || s.p.kind === "rail" || s.p.kind === "service";
    if (segDist(x, z, s.ax, s.az, s.bx, s.bz)[0] < s.hw + (road ? 1.3 : 0.7)) return false;
  }
  return true;
};
let scattered = 0, street = 0;
if (canopy) {
  // Covered = inside 0.8 x an existing crown. Then repeatedly take the deepest uncovered canopy cell as a new trunk.
  const { W, H, D, x0, z0, dx, dz } = canopy;
  const cov = new Uint8Array(W * H);
  const cover = (x, z, r) => {
    const rr = r * COVER, c0 = Math.floor((x - rr - x0) / dx), c1 = Math.ceil((x + rr - x0) / dx), r0 = Math.floor((z - rr - z0) / dz), r1 = Math.ceil((z + rr - z0) / dz);
    for (let rw = Math.max(0, r0); rw <= Math.min(H - 1, r1); rw++) for (let c = Math.max(0, c0); c <= Math.min(W - 1, c1); c++) {
      const px = x0 + (c + 0.5) * dx, pz = z0 + (rw + 0.5) * dz;
      if ((px - x) ** 2 + (pz - z) ** 2 <= rr * rr) cov[rw * W + c] = 1;
    }
  };
  for (const t of trees) cover(t.x, t.z, Math.max(t._r, 2));
  const cand = [];
  for (let i = 0; i < W * H; i++) if (D[i] >= DMIN) cand.push(i);
  cand.sort((p, q) => D[q] - D[p] || p - q);
  for (const i of cand) {
    if (cov[i]) continue;
    const c = i % W, rw = (i - c) / W;
    const x = x0 + (c + 0.5) * dx, z = z0 + (rw + 0.5) * dz;
    if (!trunkOk(x, z)) { cov[i] = 1; continue; }
    const cr = Math.min(RMAX, D[i]), con = false;
    addTree(x, z, con ? "conifer" : "deciduous", hOf(cr, rand(), con), { _r: cr });
    cover(x, z, cr);
    scattered++;
  }
} else {
  // Fallback (no imagery): jittered scatter in woods, parks and lawns, plus street trees.
  const noTree = ["water", "parking", "sports", "plaza"];
  const treeOk = (x, z, spacing) => inB(x, z, -4) && !treeNear(x, z, spacing) && !inBuilding(x, z, 3) && pathClear(x, z, 1.6) && !areaAt(x, z, noTree) && !nearStream(x, z, 1.5);
  for (const a of areas) {
    const dens = a.kind === "wood" ? 6 : a.kind === "grass" ? (/^(park)$/.test(a._t.leisure) ? 20 : 26) : a.kind === "garden" ? 14 : 0;
    if (!dens) continue;
    const prob = a.kind === "wood" ? 0.85 : a.kind === "grass" ? (a._t.leisure === "park" ? 0.42 : 0.22) : 0.3;
    const [ax0, az0, ax1, az1] = bbox(a.poly);
    for (let x = Math.floor(ax0 / dens) * dens; x < ax1; x += dens)
      for (let z = Math.floor(az0 / dens) * dens; z < az1; z += dens) {
        if (rand() > prob) continue;
        const px = x + rand() * dens, pz = z + rand() * dens;
        if (!pip(px, pz, a.poly) || (a.holes || []).some((h) => pip(px, pz, h)) || ringDist(px, pz, a.poly) < 1.5) continue;
        if (!treeOk(px, pz, a.kind === "wood" ? 3.5 : 7)) continue;
        addTree(px, pz, "deciduous", 7 + rand() * 9, { _r: 0 });
        scattered++;
      }
  }
  for (const p of paths) {
    if ((p.kind !== "road" && p.kind !== "major") || p._f & 4) continue;
    const off = p.width / 2 + 2.2;
    for (let i = 1; i < p.pts.length; i++) {
      const [ax, az] = p.pts[i - 1], [bx, bz] = p.pts[i], L = Math.hypot(bx - ax, bz - az);
      if (L < 6) continue;
      const nx = -(bz - az) / L, nz = (bx - ax) / L;
      for (let s = 6 + rand() * 6; s < L - 4; s += 11 + rand() * 6)
        for (const side of [-1, 1]) {
          if (rand() > 0.6) continue;
          const x = ax + ((bx - ax) * s) / L + nx * off * side, z = az + ((bz - az) * s) / L + nz * off * side;
          if (!treeOk(x, z, 7) || !pathClear(x, z, 0.9)) continue;
          addTree(x, z, "deciduous", 7 + rand() * 7, { _r: 0 });
          street++;
        }
    }
  }
}
// Species by setting. Street tree lawns: Cleveland's planted mix (honeylocust, London plane, Norway / red maple, linden,
// callery pear and crabapple, ginkgo, zelkova / elm). Woods, ravines and park groves: native sugar / red maple, red /
// white oak, sycamore along Doan Brook, with hemlock and white pine. Campus lawns and quads: big oaks and maples,
// lindens, elms, a few spruces, magnolias and crabapples near buildings.
const SP = ["maple", "oak", "honeylocust", "plane", "elm", "linden", "ginkgo", "ornamental", "spruce", "pine"];
const MIX = {
  street: [["honeylocust", 26], ["maple", 20], ["plane", 15], ["linden", 14], ["ornamental", 10], ["ginkgo", 6], ["elm", 6], ["oak", 3]],
  wood: [["maple", 36], ["oak", 30], ["plane", 8], ["linden", 6], ["elm", 6], ["spruce", 6], ["pine", 5], ["ornamental", 3]],
  lawn: [["maple", 30], ["oak", 24], ["linden", 10], ["elm", 8], ["honeylocust", 7], ["ornamental", 8], ["plane", 4], ["ginkgo", 3], ["spruce", 4], ["pine", 2]],
  small: [["ornamental", 32], ["maple", 26], ["honeylocust", 12], ["linden", 10], ["spruce", 8], ["ginkgo", 5], ["pine", 4]],
};
const pick = (mix, u) => { let s = 0; for (const [, w] of mix) s += w; let t = u * s; for (const [sp, w] of mix) if ((t -= w) < 0) return sp; return mix[0][0]; };
const nearRoad = (x, z) => { for (const s of pathSegs.near(x, z, 14)) if ((s.p.kind === "road" || s.p.kind === "major") && segDist(x, z, s.ax, s.az, s.bx, s.bz)[0] < s.hw + 5) return true; return false; };
const woody = (x, z) => {
  if (areaAt(x, z, ["wood"])) return true;
  if (!canopy) return false;
  let k = 0, n = 0; // closed canopy around = a grove
  for (let oz = -20; oz <= 20; oz += 5) for (let ox = -20; ox <= 20; ox += 5) { n++; k += canopy.at(x + ox, z + oz); }
  return k / n > 0.72;
};
const spCount = {};
for (const t of trees) {
  const u = hash01(Math.round(t.x * 10) * 7919 + Math.round(t.z * 10) * 104729);
  let sp = t._sp;
  if (!sp) {
    const ctx = t._r && t._r < 2.8 ? "small" : nearRoad(t.x, t.z) ? "street" : woody(t.x, t.z) ? "wood" : "lawn";
    if (ctx === "street") street++;
    sp = t.kind === "conifer" ? (u < 0.6 ? "spruce" : "pine") : pick(MIX[ctx], u);
  }
  t.sp = sp;
  if (sp === "spruce" || sp === "pine") {
    t.kind = "conifer";
    const r = t._r || 3;
    t.r = Math.min(sp === "spruce" ? 4.5 : 5.5, r * 0.8);
    t.h = Math.max(5, Math.min(24, (sp === "spruce" ? 2.9 : 2.6) * t.r + 3 + u * 3));
  } else {
    t.kind = "deciduous";
    const r = t._r || t.h * 0.33;
    // shape families: ornamentals stay small and low, ginkgos narrow, elms and honeylocusts open vases
    if (sp === "ornamental") { t.r = Math.min(r, 4.5); t.h = Math.min(t.h, 3.2 + t.r * 1.15); }
    else if (sp === "ginkgo") { t.r = Math.min(r, 4.5); t.h = Math.max(t.h, t.r * 3); }
    else t.r = r;
  }
  t.r = Math.round(Math.max(1.2, t.r) * 10) / 10;
  t.h = Math.round(t.h * 10) / 10;
  spCount[sp] = (spCount[sp] || 0) + 1;
  delete t._r; delete t._sp; delete t._osm;
}
console.log(`  ${trees.length} trees (${osmTrees} OSM, ${scattered} ${canopy ? "fitted to canopy" : "scattered"}, ${street} street)`, spCount);

// ---------------------------------------------------------------------------------------------
// Props
const faceYaw = (dx, dz) => Math.atan2(-dx, -dz); // yaw so local -z points along (dx, dz)
function propFacingPath(kind, x, z, name, filter) {
  const np = nearestPath(x, z, 25, filter);
  const yaw = np && np.d > 0.05 ? faceYaw(np.qx - x, np.qz - z) : 0;
  props.push({ kind, x, z, yaw, name });
}
for (const n of nodes.values()) {
  const t = n.tags;
  if (!t) continue;
  const [x, z] = xz(n.lat, n.lon);
  if (!inB(x, z)) continue;
  if (t.amenity === "bench") propFacingPath("bench", x, z, undefined, (p) => p.kind !== "rail");
  else if (t.highway === "street_lamp") props.push({ kind: "lamp", x, z });
  else if (t.amenity === "bicycle_parking") propFacingPath("bikerack", x, z);
  else if (t.amenity === "waste_basket") props.push({ kind: "bin", x, z });
  else if (t.highway === "bus_stop" || (t.public_transport === "platform" && t.bus === "yes")) propFacingPath("busstop", x, z, t.name, (p) => p.kind === "major" || p.kind === "road");
  else if (t.amenity === "fountain") props.push({ kind: "fountain", x, z, name: t.name });
  else if ((t.tourism === "artwork" && t.artwork_type !== "mural") || t.historic === "memorial" || t.historic === "monument") props.push({ kind: "statue", x, z, name: t.name });
}
for (const a of areas) {
  const t = a._t;
  if (t.amenity === "fountain") {
    const [x0, z0, x1, z1] = bbox(a.poly);
    props.push({ kind: "fountain", x: (x0 + x1) / 2, z: (z0 + z1) / 2, name: t.name });
  }
}
for (const w of ways.values()) {
  const t = w.tags;
  if (t?.amenity === "fountain" && closed(w)) {
    const r = toXZ(wayLL(w)), [x0, z0, x1, z1] = bbox(r);
    if (!props.some((p) => p.kind === "fountain" && Math.hypot(p.x - (x0 + x1) / 2, p.z - (z0 + z1) / 2) < 8)) props.push({ kind: "fountain", x: (x0 + x1) / 2, z: (z0 + z1) / 2, name: t.name });
  }
}
// HealthLine stations on Euclid: OSM has them as platform ways/nodes; make sure each has a shelter.
for (const w of ways.values()) {
  const t = w.tags;
  if (!t || !(t.public_transport === "platform" || t.railway === "platform" || t.highway === "platform")) continue;
  const r = toXZ(wayLL(w));
  let sx = 0, sz = 0;
  for (const [x, z] of r) { sx += x; sz += z; }
  const x = sx / r.length, z = sz / r.length;
  if (!inB(x, z)) continue;
  if (props.some((p) => p.kind === "busstop" && Math.hypot(p.x - x, p.z - z) < 20)) continue;
  propFacingPath("busstop", x, z, t.name, (p) => p.kind === "major" || p.kind === "road");
}
// Street furniture that lands inside a footprint or on a carriageway (OSM indoor benches, racks under an overhang mapped
// as part of the building, stops on the road centre line): nudge it just outside when it is near the edge, drop it when
// it is deep indoors.
{
  const roadish = (p) => p.kind === "road" || p.kind === "major" || p.kind === "service";
  let moved = 0, dropped = 0;
  for (let i = props.length - 1; i >= 0; i--) {
    const pr = props[i];
    if (!/^(bench|bikerack|statue|bin|busstop)$/.test(pr.kind)) continue;
    let b = null;
    for (const c of bGrid.near(pr.x, pr.z, 2)) if (pip(pr.x, pr.z, c.poly)) { b = c; break; }
    if (b) {
      let best = null;
      for (let k = 0, j = b.poly.length - 1; k < b.poly.length; j = k++) {
        const s = segDist(pr.x, pr.z, b.poly[j][0], b.poly[j][1], b.poly[k][0], b.poly[k][1]);
        if (!best || s[0] < best[0]) best = s;
      }
      if (best[0] > 4) { props.splice(i, 1); dropped++; continue; }
      const dx = best[1] - pr.x, dz = best[2] - pr.z, L = Math.hypot(dx, dz) || 1;
      pr.x = best[1] + (dx / L) * 1.2;
      pr.z = best[2] + (dz / L) * 1.2;
      if (inBuilding(pr.x, pr.z, 0)) { props.splice(i, 1); dropped++; continue; }
      if (pr.kind === "bench") pr.yaw = faceYaw(dx, dz); // back to the wall
      moved++;
    }
    // Off the carriageway, perpendicular, to the side the prop already leans toward. A few passes: at a corner,
    // leaving one road can land on the cross street.
    for (let pass = 0; pass < 3; pass++) {
      const np = nearestPath(pr.x, pr.z, 20, roadish);
      if (!np || np.d >= np.p.width / 2 + (pr.kind === "busstop" ? 1.5 : 0.4)) break;
      const L = Math.hypot(np.dx, np.dz) || 1;
      let nx = -np.dz / L, nz = np.dx / L;
      if ((pr.x - np.qx) * nx + (pr.z - np.qz) * nz < 0) (nx = -nx), (nz = -nz);
      const off = np.p.width / 2 + (pr.kind === "busstop" ? 2.2 : 1.0);
      pr.x = np.qx + nx * off;
      pr.z = np.qz + nz * off;
      if (pr.kind === "busstop") pr.yaw = faceYaw(-nx, -nz);
      if (pass === 0) moved++;
    }
  }
  console.log(`  furniture: ${moved} nudged off buildings / roads, ${dropped} indoor dropped`);
}
const osmLamps = props.filter((p) => p.kind === "lamp").length;
// Victorian lamp posts along campus walks; OSM maps only a few of them.
const lampGrid = new Map(), LC = 10;
const lk = (x, z) => Math.floor(x / LC) * 100003 + Math.floor(z / LC);
const lampNear = (x, z, r) => {
  const ci = Math.floor(x / LC), cj = Math.floor(z / LC), n = Math.ceil(r / LC);
  for (let i = ci - n; i <= ci + n; i++) for (let j = cj - n; j <= cj + n; j++) for (const p of lampGrid.get(i * 100003 + j) || []) if ((p.x - x) ** 2 + (p.z - z) ** 2 < r * r) return true;
  return false;
};
const addLamp = (x, z) => {
  const p = { kind: "lamp", x, z };
  props.push(p);
  const k = lk(x, z);
  (lampGrid.get(k) || lampGrid.set(k, []).get(k)).push(p);
};
for (const p of props.filter((q) => q.kind === "lamp")) { const k = lk(p.x, p.z); (lampGrid.get(k) || lampGrid.set(k, []).get(k)).push(p); }
const campusCore = (x, z) => x > -480 && x < 420 && z > -1080 && z < 520; // Case + Mather quads, NRV, SRV, Uptown (meters from origin)
let lampsAdded = 0;
for (const p of paths) {
  const foot = p.kind === "footway" && !(p._f & 2);
  const road = p.kind === "major" || p.kind === "road";
  if (!foot && !road) continue;
  const spacing = foot ? 24 : 32, off = p.width / 2 + (foot ? 0.7 : 1.2);
  let acc = spacing * 0.5, side = 1;
  for (let i = 1; i < p.pts.length; i++) {
    const [ax, az] = p.pts[i - 1], [bx, bz] = p.pts[i], L = Math.hypot(bx - ax, bz - az);
    if (L < 0.01) continue;
    const nx = -(bz - az) / L, nz = (bx - ax) / L;
    for (let s = acc; s < L; s += spacing) {
      side = road ? side : -side;
      const x = ax + ((bx - ax) * s) / L + nx * off * side, z = az + ((bz - az) * s) / L + nz * off * side;
      if (foot && !campusCore(x, z)) continue;
      if (!inB(x, z, -2) || lampNear(x, z, foot ? 14 : 18) || inBuilding(x, z, 0.8) || !pathClear(x, z, 0.3) || areaAt(x, z, ["water"]) || nearStream(x, z, 1.5) || treeNear(x, z, 1.2)) continue;
      addLamp(x, z);
      lampsAdded++;
    }
    acc = ((acc - L) % spacing + spacing) % spacing;
  }
}
// Bins next to some benches
for (const b of props.filter((q) => q.kind === "bench")) {
  if (hash01(Math.round(b.x * 13 + b.z * 7)) > 0.35) continue;
  const x = b.x + Math.cos(b.yaw) * 1.4, z = b.z - Math.sin(b.yaw) * 1.4;
  if (!inBuilding(x, z, 0.3) && pathClear(x, z, 0.1)) props.push({ kind: "bin", x, z });
}
console.log("  " + clearProps(props, paths, (x, z, r) => !inBuilding(x, z, r)));
const pc = {};
for (const p of props) pc[p.kind] = (pc[p.kind] || 0) + 1;
console.log("  props", pc, `(${osmLamps} OSM lamps + ${lampsAdded} placed)`);

// ---------------------------------------------------------------------------------------------
// Zones
const lmCenter = (id) => {
  const bs = buildings.filter((b) => b.landmark === id);
  if (!bs.length) return null;
  let best = bs[0];
  for (const b of bs) if (Math.abs(areaOf(b.poly)) > Math.abs(areaOf(best.poly))) best = b;
  let a = 0, sx = 0, sz = 0;
  const r = best.poly;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const f = r[j][0] * r[i][1] - r[i][0] * r[j][1]; a += f; sx += (r[j][0] + r[i][0]) * f; sz += (r[j][1] + r[i][1]) * f; }
  return [sx / (3 * a), sz / (3 * a)];
};
const byName = (re) => {
  const a = areas.find((q) => re.test(q.name || ""));
  if (!a) return null;
  const [x0, z0, x1, z1] = bbox(a.poly);
  return [(x0 + x1) / 2, (z0 + z1) / 2];
};
const LL = (la, lo) => xz(la, lo);
const avg = (...ps) => { const q = ps.filter(Boolean); return [q.reduce((s, p) => s + p[0], 0) / q.length, q.reduce((s, p) => s + p[1], 0) / q.length]; };
const ZDEF = [
  ["case-quad", "Case Quad", "quad", 85, [0, 0]],
  // Hand-placed centers are checked against OSM: the quad / oval lawns and street corners, never inside a building.
  ["mather-quad", "Mather Quad", "quad", 65, byName(/^Mather Quad/) ?? LL(41.50883, -81.60772)], // paved quad between Guilford, Clark, Haydn, Harkness
  ["iseb", "Susi Research Building (ISEB)", "building", 40, lmCenter("iseb")],
  ["ksl", "Kelvin Smith Library", "building", 40, lmCenter("ksl")],
  ["tink", "Tinkham Veale University Center", "building", 40, lmCenter("tink")],
  ["thwing", "Thwing Center", "building", 28, lmCenter("thwing")],
  ["adelbert", "Adelbert Hall", "building", 30, lmCenter("adelbert")],
  ["pbl", "Peter B. Lewis Building", "building", 45, lmCenter("pbl")],
  ["severance", "Severance Hall", "landmark", 50, lmCenter("severance")],
  ["amasa", "Amasa Stone Chapel", "landmark", 25, lmCenter("amasa")],
  ["michelson-morley", "Michelson-Morley Fountain", "landmark", 14, LL(41.50383, -81.60875)],
  ["wade-lagoon", "Wade Lagoon", "park", 90, byName(/^Wade Lagoon/)],
  ["cma", "Cleveland Museum of Art", "landmark", 85, lmCenter("cma")],
  ["wade-park", "Wade Oval", "park", 90, byName(/^Wade Oval$/) ?? LL(41.51080, -81.61157)], // the Wade Park lawn (was on Wade Oval Dr behind the CMA)
  ["botanical", "Cleveland Botanical Garden", "landmark", 55, LL(41.51094, -81.60964)],
  ["natural-history", "Natural History Museum", "landmark", 60, LL(41.51171, -81.61325)],
  ["freiberger", "Freiberger Field", "sports", 45, byName(/^Freiberger/)],
  ["euclid", "Euclid Avenue", "street", 60, LL(41.50665, -81.60800)],
  ["uptown", "Uptown", "street", 95, LL(41.50975, -81.60420)],
  ["hessler", "Bellflower & Hessler", "street", 70, LL(41.51097, -81.60605)], // Bellflower Rd at Hessler Ct
  ["nrv", "North Residential Village", "dorm", 130, LL(41.51367, -81.60648)], // the NRV lawn, west of Leutner
  ["leutner", "Leutner Commons", "dining", 30, lmCenter("leutner")],
  ["wade-commons", "Wade Commons", "dining", 28, lmCenter("wade")],
  ["strosacker", "Strosacker Auditorium", "building", 25, lmCenter("strosacker")],
  ["nord", "Nord Hall", "building", 28, lmCenter("nord")],
  ["glennan", "Glennan Building", "building", 28, lmCenter("glennan")],
  ["sears-thinkbox", "Sears think[box]", "building", 32, lmCenter("sears")],
  ["veale", "Veale Center", "sports", 60, lmCenter("veale")],
  ["srv", "South Residential Village", "dorm", 140, LL(41.50045, -81.60050)],
  ["fribley", "Fribley Commons", "dining", 30, lmCenter("fribley")],
  ["harcourt", "Harcourt House", "building", 25, lmCenter("harcourt")],
];
const zones = [];
for (const [id, name, kind, r, at] of ZDEF) {
  if (!at) { console.warn("  zone missing", id); continue; }
  zones.push({ id, name, x: Math.round(at[0] * 10) / 10, z: Math.round(at[1] * 10) / 10, r, kind });
}
zones.push(...buildingZones(buildings, zones)); // one zone per named hall / dorm (campus-buildings.mjs)
// Freiberger Field, looking north at the club fair (src/game/club-list.ts) with Tink behind it
const spawn = { x: -104.4, z: -433.5, yaw: 0 };
console.log(`  ${zones.length} zones`, zones.map((z) => `${z.id}(${z.x.toFixed(0)},${z.z.toFixed(0)})`).join(" "));

// ---------------------------------------------------------------------------------------------
// Stairs: OSM highway=steps keep their tags for the 3D staircases (world-stairs.ts builds treads from the terrain).
// Per steps path: [path index, step_count (0 = unknown), bits]. Bits: 1 handrail left, 2 handrail right,
// 4 covered (roofed), 8 wood treads, 16 stone (granite / sett / pavers), 32 incline tag points down the way.
// Hand-placed fallbacks only for the two the game names (Elephant Stairs, Glennan-Veale) if OSM ever drops them.
function stairsInfo() {
  const STAIRS_FALLBACK = [
    // SRV: Murray Hill Rd level (behind Fribley Commons) up to the Carlton Rd level. OSM way 107576321.
    { re: /^Elephant St/, name: "Elephant Steps", ll: [[41.501073, -81.602259], [41.500974, -81.601992], [41.500956, -81.601945], [41.500923, -81.601949], [41.500765, -81.601972], [41.500731, -81.601977], [41.500754, -81.601947], [41.500843, -81.601829], [41.500858, -81.601779], [41.500645, -81.60168]], w: 2.6, n: 82, bits: 1 | 2 | 4 | 8 },
    // between the Glennan Building and the Veale Natatorium (Case Quad north edge). OSM way 395487315.
    { near: [86.8, 285.8], ll: [[41.501393, -81.607174], [41.501499, -81.607005]], w: 2.6, n: 27, bits: 1 | 2 | 8 },
  ];
  for (const f of STAIRS_FALLBACK) {
    const have = paths.some((p) => p.kind === "steps" && (f.re ? f.re.test(p.name || "") : p.pts.some(([x, z]) => Math.hypot(x - f.near[0], z - f.near[1]) < 12)));
    if (have) continue;
    console.warn("  stairs fallback:", f.name || f.near.join(","));
    paths.push({ pts: f.ll.map(([la, lo]) => xz(la, lo)), width: f.w, kind: "steps", name: f.name, _f: 0, _t: { highway: "steps", step_count: String(f.n), _bits: f.bits } });
  }
  // Hovorka Hall: the broad tan steps from Adelbert Road's sidewalk up to the walk before the doors, a landing between
  // the two flights (Fall 2026 county aerial; OSM has none).
  if (!paths.some((p) => p.kind === "steps" && p.pts.some(([x, z]) => Math.hypot(x - 114, z + 15) < 8)))
    paths.push({ pts: [[116.2, -18], [111.26, -12.79]], width: 12.2, kind: "steps", _f: 0, _t: { highway: "steps", step_count: "8", _flat: [2, 5.7] } });
  // small shelters a covered flight runs through (the Elephant Stairs' roofed landings are mapped as
  // amenity=shelter buildings): world-stairs.ts builds those landings, a solid box would block the stairs
  const covered = paths.filter((p) => p.kind === "steps" && p._t?.covered === "yes");
  const crossed = (b) => Math.abs(areaOf(b.poly)) < 100 && covered.some((p) => p.pts.some(([x, z]) => pip(x, z, b.poly)));
  for (let i = buildings.length - 1; i >= 0; i--) if (!buildings[i].name && crossed(buildings[i])) buildings.splice(i, 1);
  const out = [];
  paths.forEach((p, i) => {
    if (p.kind !== "steps") return;
    const t = p._t || {};
    let bits = t._bits || 0;
    const hr = t.handrail, hl = t["handrail:left"], hrr = t["handrail:right"];
    if (hr === "yes" || hl === "yes") bits |= 1;
    if (hr === "yes" || hrr === "yes") bits |= 2;
    if (t.covered === "yes") bits |= 4;
    if (/wood/.test(t.surface || "")) bits |= 8;
    if (/^(sett|paving_stones|stone|granite|cobblestone)/.test(t.surface || "") || t.material === "granite") bits |= 16;
    if (t.incline === "down") bits |= 32;
    const n = Math.min(400, Math.max(0, Math.round(+t.step_count || 0)));
    out.push([i, n, bits, ...(t._flat || [])]);
  });
  console.log(`  stairs: ${out.length} steps ways, ${out.filter((s) => s[1]).length} with step_count, ${out.reduce((a, s) => a + s[1], 0)} steps counted`);
  return out;
}
const stairs = stairsInfo();

// ---------------------------------------------------------------------------------------------
// Pack + write
const q = (v) => Math.round(v * 10); // decimeters
// A ring as its first point, then the step to each next point (short numbers, which gzip well).
const flat = (r) => r.flatMap(([x, z], i) => (i ? [q(x) - q(r[i - 1][0]), q(z) - q(r[i - 1][1])] : [q(x), q(z)]));
const steps = (a) => a.map((v, i) => (i ? v - a[i - 1] : v));
const AK = ["grass", "water", "parking", "plaza", "wood", "sports", "garden"];
const PK = ["footway", "road", "major", "service", "steps", "cycleway", "rail"];
const PRK = ["bench", "lamp", "bikerack", "bin", "statue", "busstop", "fountain", "sign", "table"];
const strip = (o) => { for (const k of Object.keys(o)) if (o[k] === undefined) delete o[k]; return o; };
// Height grids: decimeter ints, planar-predicted (left + up - upleft) and the residuals written one char each
// (85-symbol alphabet without quote or backslash, so the string survives double JSON escaping untouched);
// residuals outside +-42 are written as "!<int>,".
const ALPHA = Array.from({ length: 86 }, (_, k) => String.fromCharCode(40 + k)).filter((c) => c !== "\\").join("");
// The terrain in steps of 1 / u m: the 5 m nodes (even i and j) by pack2d, then every in-between node, row by row, as
// its offset from the 5 m triangles (campus-geo.mjs fineBase), one symbol each: ALPHA[0..60] = -30..30, ALPHA[61..84]
// = a run of 1..24 zeros (flat), "!<int>," beyond +-30.
function packTerrain(A, nc, nr, u = TERRAIN_U) {
  if (!(nc & 1) || !(nr & 1)) throw new Error("packTerrain: odd node counts only (whole 5 m cells)");
  const cc = (nc + 1) >> 1, cr = (nr + 1) >> 1, C = new Float64Array(cc * cr);
  for (let j = 0; j < cr; j++) for (let i = 0; i < cc; i++) C[j * cc + i] = A[2 * j * nc + 2 * i];
  let f = "", run = 0;
  const flush = () => { for (; run > 0; run -= 24) f += ALPHA[60 + Math.min(24, run)]; run = 0; };
  for (let j = 0; j < nr; j++) for (let i = 0; i < nc; i++) {
    if (!(i & 1) && !(j & 1)) continue;
    const d = Math.round((A[j * nc + i] - fineBase(A, nc, i, j)) * u);
    if (!d) { run++; continue; }
    flush();
    f += d >= -30 && d <= 30 ? ALPHA[d + 30] : `!${d},`;
  }
  flush();
  return { u, s: pack2d(C, cc, cr, u), f };
}
function pack2d(A, nc, nr, u = 10) {
  const v = (i, j) => Math.round(A[j * nc + i] * u);
  let s = "";
  for (let j = 0; j < nr; j++) for (let i = 0; i < nc; i++) {
    const p = i && j ? v(i - 1, j) + v(i, j - 1) - v(i - 1, j - 1) : i ? v(i - 1, j) : j ? v(i, j - 1) : 0;
    const d = v(i, j) - p;
    s += d >= -42 && d <= 42 ? ALPHA[d + 42] : `!${d},`;
  }
  return s;
}
// style family / tint / trim / features / tower spot from campus-buildings.mjs
const packStyle = (b) => (b.style ? { st: STYLES.indexOf(b.style), tn: b.tint, tr: b.trim, ft: b.feat?.map((f) => FEATURES.indexOf(f)), ta: b.towerAt?.map(q) } : {});
const RAW = {
  origin: ORIGIN,
  bounds: BOUNDS,
  terrain: { step: STEP, cols, rows, ...packTerrain(H, cols, rows) }, // 5 cm steps (2 cm cost 45 KB gzipped; decimetres made 4 % slope noise on a 2.5 m grid)
  far: { step: far.step, x0: far.x0, z0: far.z0, cols: far.cols, rows: far.rows, lake: q(far.lake), s: pack2d(farH, far.cols, far.rows) },
  e0: Math.round(base * 100) / 100,
  st: streams.map((s) => ({ w: q(s.w), p: s.pts.flatMap(([x, z, y]) => [q(x), q(z), q(y)]) })),
  b: buildings.map((b) => strip({ i: b.id, n: b.name, k: KINDS.indexOf(b.kind), r: ROOFS.indexOf(b.roof), h: q(b.height), m: b.minHeight ? q(b.minHeight) : undefined, l: b.levels, rh: b.roofHeight ? q(b.roofHeight) : undefined, lm: b.landmark ? LM_IDS.indexOf(b.landmark) : undefined, c: b.color, p: flat(b.poly), o: b.holes?.map(flat), pt: b.parts?.map((p) => strip({ p: flat(p.poly), h: q(p.height), r: ROOFS.indexOf(p.roof), rh: p.roofHeight ? q(p.roofHeight) : undefined })), ...packStyle(b) })),
  p: paths.map((p) => strip({ k: PK.indexOf(p.kind), w: q(p.width), n: p.name, f: p._f || undefined, m: p._ln, p: flat(p.pts), y: p._y?.map(q), s: p.w?.map(q) })),
  sx: stairs,
  gs: {
    pf: ground.platforms.map((p) => ({ n: p.name, y: q(p.y), c: p.covered, p: flat(p.poly) })),
    cn: ground.canopies.map((c) => ({ y: q(c.y), p: flat(c.poly) })),
    sk: ground.skywalks.map((s) => ({ n: s.name, y0: q(s.y0), y1: q(s.y1), p: flat(s.poly) })),
    rw: ground.walls.map((w) => ({ s: w.stone ? 1 : 0, p: flat(w.pts), t: w.top.map(q), b: w.bot.map(q) })),
  },
  a: areas.map((a) => strip({ k: AK.indexOf(a.kind), n: a.name, y: a._y !== undefined ? q(a._y) : undefined, p: flat(a.poly), o: a.holes?.map(flat) })),
  ts: SP,
  t: [steps(trees.map((t) => q(t.x))), steps(trees.map((t) => q(t.z))), trees.map((t) => q(t.h) * (t.kind === "conifer" ? -1 : 1)), trees.map((t) => SP.indexOf(t.sp) * 1000 + Math.min(999, q(t.r)))].flat(),
  pr: props.map((p) => strip({ k: PRK.indexOf(p.kind), x: q(p.x), z: q(p.z), y: p.yaw ? Math.round((p.yaw * 180) / Math.PI) : undefined, n: p.name })),
  zones,
  spawn,
};
const json = JSON.stringify(RAW);
const src = `// GENERATED by scripts/build-campus.mjs from OpenStreetMap (© OpenStreetMap contributors, ODbL)
// and Mapzen Terrain Tiles (USGS 3DEP and others). Do not edit by hand: rerun \`node scripts/build-campus.mjs\`.
// Packed: coordinates in decimeters, rings flat [x0, z0, dx1, dz1, ...] (steps gzip better). Decoded once at import.

import type { Area, AreaKind, Building, BuildingFeature, BuildingPart, BuildingKind, BuildingStyle, CampusData, LandmarkId, Path, PathKind, Prop, RoofKind, Tree, TreeSpecies, XZ } from "../contracts";

/* eslint-disable */
const RAW = ${JSON.stringify(json)};

const STYLES: BuildingStyle[] = ${JSON.stringify(STYLES)};
const FEATS: BuildingFeature[] = ${JSON.stringify(FEATURES)};

const KINDS: BuildingKind[] = ${JSON.stringify(KINDS)};
const ROOFS: RoofKind[] = ${JSON.stringify(ROOFS)};
const LMS: LandmarkId[] = ${JSON.stringify(LM_IDS)};
const AKS: AreaKind[] = ${JSON.stringify(AK)};
const PKS: PathKind[] = ${JSON.stringify(PK)};
const PRKS: Prop["kind"][] = ${JSON.stringify(PRK)};

/** Extra per-item data not in the contracts. Index-aligned with CAMPUS.paths / CAMPUS.areas. */
export interface CampusExtra {
  /** Path flags: 1 = brick/pavers surface, 2 = crosswalk, 4 = bridge (deck heights in pathY), 8 = HealthLine busway,
   * 16 = electrified rail (overhead wire), 32 = covered walkway, 64 = inside a skywalk (not drawn on its own),
   * 128 = parking aisle (stalls painted along it). */
  pathFlags: Uint8Array;
  /** Water surface height (m) for water areas, NaN for other areas. */
  waterY: Float32Array;
  /** Absolute elevation (m above sea level, NAVD88) of world y = 0. */
  elev0: number;
  /** Open (not culverted) streams: width (m) and centre line samples [x, y, z, ...], y = water surface. */
  streams: { w: number; pts: Float32Array }[];
  /** Coarse ground beyond the map (5 km past each edge), same datum as the terrain. Row-major from (x0, z0). */
  far: { step: number; x0: number; z0: number; cols: number; rows: number; h: Float32Array; lake: number };
  /** OSM steps tags per steps path: step_count (0 = unknown), bits 1/2 handrail left/right, 4 covered, 8 wood, 16 stone, 32 incline down. */
  stairs: { path: number; steps: number; bits: number; flat?: [number, number] }[];
  /** Baked heights per path vertex (rail top for rail, deck top for bridges), or null (draped on the terrain). */
  pathY: (Float32Array | null)[];
  /** Street cross-section per road path (lane tokens, see laneSection in build-campus.mjs), or null. */
  lanes: (string | null)[];
  /** Rail station platforms (top height y), station canopies, skywalks (floor y0 .. roof y1), retaining walls. */
  ground: {
    platforms: { name?: string; y: number; covered: number; poly: XZ[] }[];
    canopies: { y: number; poly: XZ[] }[];
    skywalks: { name?: string; y0: number; y1: number; poly: XZ[] }[];
    walls: { stone: boolean; pts: XZ[]; top: Float32Array; bot: Float32Array }[];
  };
}

const ALPHA = ${JSON.stringify(ALPHA)};
const LUT = new Int8Array(128);
for (let k = 0; k < ALPHA.length; k++) LUT[ALPHA.charCodeAt(k)] = k - 42;
/** The terrain from packTerrain (build-campus.mjs): the 5 m nodes, then the 2.5 m ones as offsets from the 5 m triangles. */
function unpackTerrain(t: { s: string; f: string; u: number; cols: number; rows: number }): Float32Array {
  const nc = t.cols, nr = t.rows, cc = (nc + 1) >> 1, cr = (nr + 1) >> 1, C = unpack2d(t.s, cc, cr, t.u), h = new Float32Array(nc * nr);
  for (let j = 0; j < cr; j++) for (let i = 0; i < cc; i++) h[2 * j * nc + 2 * i] = C[j * cc + i];
  const f = t.f;
  let p = 0, run = 0;
  for (let j = 0; j < nr; j++) for (let i = 0; i < nc; i++) {
    if (!(i & 1) && !(j & 1)) continue;
    let d = 0;
    if (run) run--;
    else if (f[p] === "!") { const e = f.indexOf(",", p); d = +f.slice(p + 1, e); p = e + 1; }
    else {
      const k = LUT[f.charCodeAt(p++)] + 42;
      if (k > 60) run = k - 61;
      else d = k - 30;
    }
    const b = i & 1 && j & 1 ? (h[(j - 1) * nc + i - 1] + h[(j + 1) * nc + i + 1]) / 2 : i & 1 ? (h[j * nc + i - 1] + h[j * nc + i + 1]) / 2 : (h[(j - 1) * nc + i] + h[(j + 1) * nc + i]) / 2;
    h[j * nc + i] = b + d / t.u;
  }
  return h;
}
function unpack2d(s: string, nc: number, nr: number, u = 10): Float32Array {
  const v = new Int32Array(nc * nr);
  let p = 0;
  for (let k = 0; k < nc * nr; k++) {
    let d: number;
    if (s[p] === "!") {
      const e = s.indexOf(",", p);
      d = +s.slice(p + 1, e);
      p = e + 1;
    } else d = LUT[s.charCodeAt(p++)];
    const i = k % nc, j = (k - i) / nc;
    v[k] = d + (i && j ? v[k - 1] + v[k - nc] - v[k - nc - 1] : i ? v[k - 1] : j ? v[k - nc] : 0);
  }
  const h = new Float32Array(nc * nr);
  for (let k = 0; k < h.length; k++) h[k] = v[k] / u;
  return h;
}

type RawB = { i: string; n?: string; k: number; r: number; h: number; m?: number; l?: number; rh?: number; lm?: number; c?: string; p: number[]; o?: number[][]; st?: number; tn?: string; tr?: string; ft?: number[]; ta?: number[]; pt?: { p: number[]; h: number; r: number; rh?: number }[] };
type RawP = { k: number; w: number; n?: string; f?: number; m?: string; p: number[]; y?: number[]; s?: number[] };
type RawGs = { pf: { n?: string; y: number; c: number; p: number[] }[]; cn: { y: number; p: number[] }[]; sk: { n?: string; y0: number; y1: number; p: number[] }[]; rw: { s: number; p: number[]; t: number[]; b: number[] }[] };
const dm = (a: number[]) => Float32Array.from(a, (v) => v / 10);
type RawA = { k: number; n?: string; y?: number; p: number[]; o?: number[][] };
type RawPr = { k: number; x: number; z: number; y?: number; n?: string };

function ring(f: number[]): XZ[] {
  const r: XZ[] = [];
  for (let i = 0, x = 0, z = 0; i < f.length; i += 2) r.push([(x += f[i]) / 10, (z += f[i + 1]) / 10]);
  return r;
}

function decode(): { data: CampusData; extra: CampusExtra } {
  const j = JSON.parse(RAW);
  const t = j.terrain;
  const h = unpackTerrain(t);
  const f = j.far;
  const far = { step: f.step, x0: f.x0, z0: f.z0, cols: f.cols, rows: f.rows, h: unpack2d(f.s, f.cols, f.rows), lake: f.lake / 10 };
  const streams = (j.st as { w: number; p: number[] }[]).map((s) => {
    const pts = new Float32Array(s.p.length);
    for (let k = 0; k < s.p.length; k += 3) {
      pts[k] = s.p[k] / 10;
      pts[k + 1] = s.p[k + 2] / 10;
      pts[k + 2] = s.p[k + 1] / 10;
    }
    return { w: s.w / 10, pts };
  });
  const buildings: Building[] = (j.b as RawB[]).map((b) => {
    const o: Building = { id: b.i, poly: ring(b.p), height: b.h / 10, kind: KINDS[b.k], roof: ROOFS[b.r] };
    if (b.n) o.name = b.n;
    if (b.o) o.holes = b.o.map(ring);
    if (b.m) o.minHeight = b.m / 10;
    if (b.l) o.levels = b.l;
    if (b.rh) o.roofHeight = b.rh / 10;
    if (b.lm !== undefined) o.landmark = LMS[b.lm];
    if (b.c) o.color = b.c;
    if (b.st !== undefined) o.style = STYLES[b.st];
    if (b.tn) o.tint = b.tn;
    if (b.tr) o.trim = b.tr;
    if (b.ft) o.features = b.ft.map((f) => FEATS[f]);
    if (b.ta) o.towerAt = [b.ta[0] / 10, b.ta[1] / 10];
    if (b.pt) o.parts = b.pt.map((p): BuildingPart => ({ poly: ring(p.p), height: p.h / 10, roof: ROOFS[p.r], roofHeight: p.rh ? p.rh / 10 : undefined }));
    return o;
  });
  const rp = j.p as RawP[];
  const paths: Path[] = rp.map((p) => {
    const o: Path = { pts: ring(p.p), width: p.w / 10, kind: PKS[p.k] };
    if (p.n) o.name = p.n;
    if (p.s) o.sides = dm(p.s);
    return o;
  });
  const pathFlags = new Uint8Array(rp.length);
  rp.forEach((p, i) => (pathFlags[i] = p.f || 0));
  const ra = j.a as RawA[];
  const areas: Area[] = ra.map((a) => {
    const o: Area = { poly: ring(a.p), kind: AKS[a.k] };
    if (a.n) o.name = a.n;
    if (a.o) o.holes = a.o.map(ring);
    return o;
  });
  const waterY = new Float32Array(ra.length);
  ra.forEach((a, i) => (waterY[i] = a.y !== undefined ? a.y / 10 : NaN));
  const tr = j.t as number[];
  const trees: Tree[] = [];
  const ts = j.ts as TreeSpecies[];
  // four columns: x and z (each the step from the tree before), height (negative = conifer), species * 1000 + crown radius
  const n = tr.length / 4;
  for (let i = 0, x = 0, z = 0; i < n; i++) {
    const h = tr[n * 2 + i], s = tr[n * 3 + i];
    trees.push({ x: (x += tr[i]) / 10, z: (z += tr[n + i]) / 10, kind: h < 0 ? "conifer" : "deciduous", h: Math.abs(h) / 10, sp: ts[Math.floor(s / 1000)], r: (s % 1000) / 10 });
  }
  const props: Prop[] = (j.pr as RawPr[]).map((p) => {
    const o: Prop = { kind: PRKS[p.k], x: p.x / 10, z: p.z / 10 };
    if (p.y !== undefined) o.yaw = (p.y * Math.PI) / 180;
    if (p.n) o.name = p.n;
    return o;
  });
  const pathY = rp.map((p) => (p.y ? dm(p.y) : null));
  const gs = (j.gs || { pf: [], cn: [], sk: [], rw: [] }) as RawGs;
  const ground: CampusExtra["ground"] = {
    platforms: gs.pf.map((p) => ({ name: p.n, y: p.y / 10, covered: p.c, poly: ring(p.p) })),
    canopies: gs.cn.map((c) => ({ y: c.y / 10, poly: ring(c.p) })),
    skywalks: gs.sk.map((s) => ({ name: s.n, y0: s.y0 / 10, y1: s.y1 / 10, poly: ring(s.p) })),
    walls: gs.rw.map((w) => ({ stone: !!w.s, pts: ring(w.p), top: dm(w.t), bot: dm(w.b) })),
  };
  return {
    data: { origin: j.origin, bounds: j.bounds, terrain: { step: t.step, cols: t.cols, rows: t.rows, h }, buildings, paths, areas, trees, props, zones: j.zones, spawn: j.spawn },
    extra: { pathFlags, waterY, elev0: j.e0, streams, far, stairs: ((j.sx || []) as number[][]).map(([path, steps, bits, f0, f1]) => ({ path, steps, bits, ...(f1 ? { flat: [f0, f1] as [number, number] } : {}) })), pathY, lanes: rp.map((p) => p.m ?? null), ground },
  };
}

const decoded = decode();
export const CAMPUS: CampusData = decoded.data;
export const CAMPUS_EXTRA: CampusExtra = decoded.extra;
`;
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, src);
// The walks and plazas as drawn: one surface per material, joints and all (campus-walks.mjs)
{
  const surf = walkSurface({ doors: DOORS, paths, buildings, areas, bounds: BOUNDS, solids: JSON.parse(readFileSync(join(HERE, "campus-solids.json"), "utf8")).map((s) => s.poly) });
  console.log("  " + surf.log);
  writeFileSync(join(dirname(OUT), "walks.ts"), packWalks(surf));
}
console.log(`wrote ${OUT} (${(src.length / 1024).toFixed(0)} KB)`);

// ---------------------------------------------------------------------------------------------
// Street furniture and public art (signals, parked cars, phones, fences, banners, storefronts, sculptures):
// a separate OSM point query and output file, src/game/data/campus-street.ts. See campus-street.mjs.
{
  const { buildStreet } = await import("./campus-street.mjs");
  // building sites fenced off in December 2026: East Stokes (pit and crane) and the Fine Arts Garden
  const sites = [1563650218, 1563652639].map((id) => ways.get(id)).filter(Boolean).map((w) => openRing(toXZ(wayLL(w))));
  await buildStreet({ sites, BOX, xz, inB, paths, inBuilding, pathClear, nearestPath, treeNear, props, buildings, segDist, pip, hash01, OUT: join(HERE, "..", "src", "game", "data", "campus-street.ts") });
}
