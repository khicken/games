// Horizon dressing beyond the mapped campus: Cleveland Heights / Little Italy / East Cleveland as a city of trees.
// A warped street grid (shared with the far-field ground shader through SUBURB_GLSL, so painted streets, roofs and
// yards line up with the 3D dressing) carries rows of houses with pitched roofs, street trees and backyard trees.
// Three draw calls: tree-clump blobs (instanced), houses (instanced) and a hazy downtown skyline to the west.
// Everything is placed on the far-field mesh itself (Ground.farAt), kept off Lake Erie, and thins out and grows
// coarser with distance from the map edge so the fog swallows the far end.

import * as THREE from "three";
import type { Quality } from "./contracts";
import { addSnow, currentSeason, ENV, type Season } from "./render-env";
import type { FarField } from "./world-ground";
import { rng, type Terrain } from "./world-geom";

export interface Horizon {
  group: THREE.Group;
  /** Triangle and instance counts (debug / tests). */
  stats: { trees: number; houses: number; skyline: number; tris: number };
  dispose(): void;
}

// ---------------------------------------------------------------------------------------------
// The suburb layout. E-W streets every ROW_SP m along a gently wavy z, N-S cross streets every CROSS_SP m, house
// lots every LOT_SP m along each side of the E-W streets. Keep the TS and GLSL versions identical.
const ROW_SP = 115, CROSS_SP = 380, LOT_SP = 17;
const HOUSE_LZ = 24; // house centre offset from the street centre line
const fract = (v: number) => v - Math.floor(v);
const warpZ = (x: number) => 28 * Math.sin(x / 730 + 1.3) + 16 * Math.sin(x / 1930 + 0.4);
const warpX = (z: number) => 22 * Math.sin(z / 810 + 2.1);
/** Hoskins hash, float-precision safe for integer cell ids (matches hash12 in GLSL). */
function hash12(x: number, y: number): number {
  let a = fract(x * 0.1031), b = fract(y * 0.1031), c = fract(x * 0.1031);
  const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33);
  a += d;
  b += d;
  c += d;
  return fract((a + b) * c);
}
function vnoise(x: number, y: number): number {
  const ix = Math.floor(x), iy = Math.floor(y);
  let fx = x - ix, fy = y - iy;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const a = hash12(ix, iy), b = hash12(ix + 1, iy), c = hash12(ix, iy + 1), d = hash12(ix + 1, iy + 1);
  return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy;
}
const smooth = (e0: number, e1: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};
// Lake View Cemetery (NE of the map): lawn and old trees, no streets or houses.
const CEM = { x: 1600, z: -950, rx: 620, rz: 600 };
const cemetery = (x: number, z: number) => 1 - smooth(0.85, 1.0, Math.hypot((x - CEM.x) / CEM.rx, (z - CEM.z) / CEM.rz));
// Wooded parks and ravines (Forest Hill, Doan Brook gorge, Horseshoe Lake...): low-frequency patches.
const woods = (x: number, z: number) => smooth(0.7, 0.78, vnoise(x / 1100 + 5.2, z / 1100 + 1.7));
/** House lot at (x, z): exists if its hash passes and it is clear of the cross street. */
const lotHash = (cell: number, row: number, side: number) => hash12(cell, row * 2 + side);
const LOT_MIN = 0.22;

/** GLSL twin of the layout above (needs nothing but GLSL ES 3). */
export const SUBURB_GLSL = /* glsl */ `
float sbHash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float sbNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(sbHash(i), sbHash(i + vec2(1.0, 0.0)), f.x), mix(sbHash(i + vec2(0.0, 1.0)), sbHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
// x: along-street coord, y: row id, z: offset from the street centre (m), w: offset from the cross street (m)
vec4 sbFrame(vec2 p) {
  float zz = p.y + 28.0 * sin(p.x / 730.0 + 1.3) + 16.0 * sin(p.x / 1930.0 + 0.4);
  float xx = p.x + 22.0 * sin(p.y / 810.0 + 2.1);
  float row = floor(zz / ${ROW_SP.toFixed(1)} + 0.5);
  float cs = floor(xx / ${CROSS_SP.toFixed(1)} + 0.5);
  return vec4(xx, row, zz - row * ${ROW_SP.toFixed(1)}, xx - cs * ${CROSS_SP.toFixed(1)});
}
float sbCemetery(vec2 p) { return 1.0 - smoothstep(0.85, 1.0, length((p - vec2(${CEM.x.toFixed(1)}, ${CEM.z.toFixed(1)})) / vec2(${CEM.rx.toFixed(1)}, ${CEM.rz.toFixed(1)}))); }
float sbWoods(vec2 p) { return smoothstep(0.7, 0.78, sbNoise(p / 1100.0 + vec2(5.2, 1.7))); }
const float SB_LOT = ${LOT_SP.toFixed(1)};
const float SB_HOUSE_LZ = ${HOUSE_LZ.toFixed(1)};
const float SB_LOT_MIN = ${LOT_MIN};
`;

// ---------------------------------------------------------------------------------------------
// Downtown Cleveland (lat, lon, footprint w x d m, height m, top style). Drawn as an impostor: real bearing and
// angular size, pulled in to SKY_K of its distance so it stays inside the camera's far plane.
const ORIGIN = { lat: 41.50402, lon: -81.60813 };
const M_LAT = 111050, M_LON = 83350;
type Tower = [lat: number, lon: number, w: number, d: number, h: number, top?: "pyr" | "step" | "spire" | "slant"];
const DOWNTOWN: Tower[] = [
  [41.5009, -81.6942, 52, 52, 289, "pyr"], // Key Tower
  [41.4985, -81.6937, 42, 42, 235, "spire"], // Terminal Tower
  [41.4985, -81.6937, 130, 70, 52], // Terminal Tower base
  [41.5003, -81.6905, 72, 40, 201, "step"], // 200 Public Square
  [41.4993, -81.6958, 46, 46, 180, "step"], // Sherwin-Williams HQ
  [41.5045, -81.6869, 46, 46, 161, "pyr"], // Tower at Erieview
  [41.5030, -81.6878, 42, 42, 137, "slant"], // One Cleveland Center
  [41.5021, -81.6893, 38, 38, 137], // Fifth Third Center
  [41.5040, -81.6905, 84, 30, 128], // Celebrezze Federal Building
  [41.4973, -81.6992, 54, 54, 128], // Justice Center
  [41.5036, -81.6936, 44, 44, 124], // Hilton Downtown
  [41.5018, -81.6829, 40, 40, 112], // The Lumen
  [41.5013, -81.6875, 60, 40, 102], // Huntington Building
  [41.4996, -81.6888, 48, 36, 95],
  [41.5026, -81.6918, 40, 40, 108],
  [41.4978, -81.6905, 46, 40, 88],
  [41.5052, -81.6895, 44, 36, 96],
  [41.4968, -81.6860, 60, 50, 70],
  [41.5000, -81.6852, 50, 40, 82],
  [41.5060, -81.6930, 70, 40, 60],
  [41.4990, -81.6990, 60, 50, 64],
  [41.4958, -81.6930, 80, 60, 48],
  [41.5040, -81.6840, 50, 40, 74],
];
const SKY_K = 0.5;

// Quality: tree clumps, houses (and how far past the edge they reach), skyline.
const BUDGET: Record<Quality, { trees: number; houses: number; houseD: number; treeD: number; sky: boolean }> = {
  low: { trees: 1000, houses: 400, houseD: 160, treeD: 700, sky: false },
  medium: { trees: 3000, houses: 1000, houseD: 280, treeD: 2200, sky: true },
  high: { trees: 4900, houses: 1500, houseD: 400, treeD: 3400, sky: true },
  ultra: { trees: 4900, houses: 1500, houseD: 400, treeD: 3400, sky: true },
};

// Clump colours (sRGB), per season: [colour, weight]
const CLUMP_PAL: Record<Season, [number, number][]> = {
  summer: [[0x2f6224, 3], [0x3a7028, 3], [0x2a5420, 3], [0x4a7a2c, 2], [0x24461f, 2], [0x56783a, 1]],
  spring: [[0x4a8030, 3], [0x5f9a3a, 2], [0x3e6a28, 3], [0x76a446, 1], [0xc890a8, 0.5]],
  fall: [[0xc4622a, 3], [0xb8402a, 2], [0xc89a28, 3], [0x9a8a32, 2], [0x5a7a2c, 2], [0xd07a30, 2]],
  winter: [[0x7a6e66, 5], [0x857870, 4], [0x6e645e, 3], [0x8e8076, 2]], // bare twig haze: warm brown-grey
};
const WALLS = [0xe8e2d4, 0xd9cdb0, 0xc9c3b8, 0xb8a27a, 0xe0d39a, 0x9a5a44, 0x8fa0a8, 0x8a9a74, 0xf0ece4, 0xa8846a];
const ROOFS = [0x3a3a3e, 0x4a3e36, 0x5a3a2e, 0x2e3238, 0x6a625a, 0x46423e];

/**
 * Build the horizon dressing. `farAt` is the far-field mesh height (NaN off the mesh), `far` the coarse DEM (for the
 * Lake Erie test).
 */
export function createHorizon(terrain: Terrain, far: FarField | null, farAt: (x: number, z: number) => number, quality: Quality): Horizon {
  const group = new THREE.Group();
  group.name = "horizon";
  const season = currentSeason();
  const B = BUDGET[quality];
  const r = rng(90210);
  const { minX, maxX, minZ, maxZ } = terrain;
  const edgeD = (x: number, z: number) => Math.hypot(Math.max(minX - x, x - maxX, 0), Math.max(minZ - z, z - maxZ, 0));
  const lakeAt = (x: number, z: number) => {
    if (!far) return false;
    const u = (x - far.x0) / far.step, v = (z - far.z0) / far.step;
    if (u < 0 || v < 0 || u > far.cols - 1 || v > far.rows - 1) return false;
    const i = Math.min(far.cols - 2, Math.floor(u)), j = Math.min(far.rows - 2, Math.floor(v)), fu = u - i, fv = v - j, h = far.h, c = far.cols;
    const y = (h[j * c + i] * (1 - fu) + h[j * c + i + 1] * fu) * (1 - fv) + (h[(j + 1) * c + i] * (1 - fu) + h[(j + 1) * c + i + 1] * fu) * fv;
    return y <= far.lake + 0.6;
  };
  const dry = (x: number, z: number) => !lakeAt(x, z) && !lakeAt(x + 70, z) && !lakeAt(x - 70, z) && !lakeAt(x, z + 70) && !lakeAt(x, z - 70);
  const rowZ = (x: number, target: number) => target - warpZ(x); // world z where the warped row coordinate = target

  // ---- Candidates ------------------------------------------------------------------------------
  type TreeC = { x: number; z: number; d: number; k: number };
  const trees: TreeC[] = [];
  const x0 = far ? far.x0 : minX - 4000, x1 = far ? far.x0 + (far.cols - 1) * far.step : maxX + 4000;
  const z0 = far ? far.z0 : minZ - 4000, z1 = far ? far.z0 + (far.rows - 1) * far.step : maxZ + 4000;
  const TD = B.treeD;
  const tryTree = (x: number, z: number, boost = 1) => {
    const d = edgeD(x, z);
    if (d < 16 || d > TD) return;
    // thin out with distance (the survivors grow, so cover stays about even until the fog)
    const p = boost / (1 + d / 420) ** 2;
    if (r() > p) return;
    trees.push({ x, z, d, k: d * (0.7 + 0.6 * r()) });
  };
  const rowLo = Math.floor((z0 - 60) / ROW_SP) - 1, rowHi = Math.ceil((z1 + 60) / ROW_SP) + 1;
  const xLo = Math.max(x0, minX - TD), xHi = Math.min(x1, maxX + TD);
  for (let row = rowLo; row <= rowHi; row++) {
    // street trees on both verges, every ~20 m
    for (let x = xLo; x < xHi; x += 18 + r() * 8) {
      for (const s of [-1, 1]) {
        const z = rowZ(x, row * ROW_SP + s * (10 + r() * 3));
        if (z < Math.max(z0, minZ - TD) || z > Math.min(z1, maxZ + TD)) continue;
        if (r() < 0.72) tryTree(x + (r() - 0.5) * 4, z);
      }
    }
    // yards: two or three trees per lot, mostly out back
    for (let x = xLo; x < xHi; x += LOT_SP) {
      for (const s of [-1, 1]) {
        const n = r() < 0.5 ? 3 : 2;
        for (let k = 0; k < n; k++) {
          const xx = x + r() * LOT_SP;
          const back = k > 0 || r() < 0.6;
          const z = rowZ(xx, row * ROW_SP + s * (back ? 36 + r() * 19 : 14 + r() * 2));
          if (z < Math.max(z0, minZ - TD) || z > Math.min(z1, maxZ + TD)) continue;
          tryTree(xx, z, 1.15);
        }
      }
    }
  }
  // parks, ravines and the cemetery: a jittered grid, denser in woods
  for (let x = xLo; x < xHi; x += 26)
    for (let z = Math.max(z0, minZ - TD); z < Math.min(z1, maxZ + TD); z += 26) {
      const px = x + r() * 26, pz = z + r() * 26;
      const w = woods(px, pz), c = cemetery(px, pz);
      if (w > 0.5) tryTree(px, pz, 1.3);
      else if (c > 0.5 && r() < 0.55) tryTree(px, pz, 1.2);
    }

  // filter (map, lake, mesh, roads), then keep the nearest-ish within budget
  const kept: TreeC[] = [];
  for (const t of trees) {
    const w = woods(t.x, t.z), c = cemetery(t.x, t.z);
    // off the street carriageways (cross streets too), except where there are none
    if (w < 0.5 && c < 0.5) {
      const zz = t.z + warpZ(t.x), xx = t.x + warpX(t.z);
      const lz = zz - Math.round(zz / ROW_SP) * ROW_SP, lx = xx - Math.round(xx / CROSS_SP) * CROSS_SP;
      if (Math.abs(lz) < 7 || Math.abs(lx) < 7) continue;
      // in the house band only between houses
      if (Math.abs(Math.abs(lz) - HOUSE_LZ) < 8) continue;
    }
    // the west side (Hough, Fairfax, Midtown) is thinner
    if (t.x < -1200 && r() < smooth(-1200, -2600, t.x) * 0.45) continue;
    if (!dry(t.x, t.z)) continue;
    kept.push(t);
  }
  kept.sort((a, b) => a.k - b.k);
  if (kept.length > B.trees) kept.length = B.trees;

  type HouseC = { x: number; z: number; d: number; ry: number; w: number; dp: number; h: number; side: boolean };
  const houses: HouseC[] = [];
  if (B.houses > 0) {
    const HD = B.houseD;
    for (let row = rowLo; row <= rowHi; row++) {
      for (const s of [-1, 1]) {
        const side = s > 0 ? 1 : 0;
        const c0 = Math.floor((minX - HD - 40) / LOT_SP), c1 = Math.ceil((maxX + HD + 40) / LOT_SP);
        for (let cell = c0; cell <= c1; cell++) {
          if (lotHash(cell, row, side) <= LOT_MIN) continue;
          const xx = (cell + 0.5) * LOT_SP;
          // solve x + warpX(z) = xx with z on the house line (two fixed-point steps are plenty)
          let x = xx, z = 0;
          for (let it = 0; it < 3; it++) {
            z = rowZ(x, row * ROW_SP + s * HOUSE_LZ);
            x = xx - warpX(z);
          }
          const d = edgeD(x, z);
          // the last stretch thins out, so the 3D houses end in a ragged edge and the painted roofs take over
          if (d < 14 || d > HD || hash12(cell + 5, row * 2 + side + 9) < smooth(HD * 0.5, HD, d)) continue;
          const lx = xx - Math.round(xx / CROSS_SP) * CROSS_SP;
          if (Math.abs(lx) < 16) continue;
          if (cemetery(x, z) > 0.3 || woods(x, z) > 0.3 || !dry(x, z)) continue;
          // street tangent (rows follow z = c - warpZ(x)); the front faces the street
          const slope = -(28 / 730) * Math.cos(x / 730 + 1.3) - (16 / 1930) * Math.cos(x / 1930 + 0.4);
          const hh = hash12(cell + 17, row * 2 + side + 5);
          const front = s > 0 ? Math.PI : 0;
          const sideGable = hh < 0.3;
          houses.push({
            x, z, d,
            ry: -Math.atan(slope) + front + (hh - 0.5) * 0.08 + (sideGable ? Math.PI / 2 : 0),
            w: 8.5 + hash12(cell, row + 91) * 3.5,
            dp: 10 + hash12(cell + 3, row) * 4,
            h: 5.2 + hash12(cell + 7, row * 3) * 2.6,
            side: sideGable,
          });
        }
      }
    }
    houses.sort((a, b) => a.d - b.d);
    if (houses.length > B.houses) houses.length = B.houses;
  }

  // ---- Tree clumps --------------------------------------------------------------------------------
  const clumpGeo = clumpGeometry();
  const clumpMat = addSnow(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, envMapIntensity: 0.35 }), season === "winter" ? 0.2 : 0.8, "hzclump");
  {
    const prev = clumpMat.onBeforeCompile;
    clumpMat.onBeforeCompile = (sh, rr) => {
      prev.call(clumpMat, sh, rr);
      // lumpy, per-instance silhouettes from one blob: push vertices in and out by an instance-seeded wobble
      // bare crowns are a see-through tangle of twigs: light them almost flat, like the near trees' twig haze
      if (season === "winter")
        sh.vertexShader = sh.vertexShader.replace("#include <beginnormal_vertex>", "#include <beginnormal_vertex>\n  objectNormal = normalize(mix(objectNormal, vec3(0.0, 1.0, 0.0), 0.7));");
      sh.vertexShader = sh.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
#ifdef USE_INSTANCING
  {
    vec2 ip = instanceMatrix[3].xz;
    float hs = fract(sin(dot(floor(ip), vec2(12.9898, 78.233))) * 43758.5453);
    float rad = length(position.xz);
    float wob = sin(position.x * 3.3 + hs * 31.0) * cos(position.z * 2.9 + hs * 17.0) + 0.5 * sin(position.y * 5.0 + hs * 11.0);
    transformed.xz *= 1.0 + 0.2 * wob * smoothstep(0.0, 0.5, rad);
    transformed.y *= 1.0 + 0.1 * wob * step(0.45, position.y);
  }
#endif`,
      );
    };
    const pk = clumpMat.customProgramCacheKey.bind(clumpMat);
    clumpMat.customProgramCacheKey = () => pk() + "wob" + season;
  }
  const pal = CLUMP_PAL[season];
  const palW = pal.reduce((s, p) => s + p[1], 0);
  const pick = (u: number) => {
    let a = u * palW;
    for (const [c, w] of pal) if ((a -= w) <= 0) return c;
    return pal[0][0];
  };
  const clumps = new THREE.InstancedMesh(clumpGeo, clumpMat, Math.max(1, kept.length));
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _y = new THREE.Vector3(0, 1, 0), _c = new THREE.Color();
  let nT = 0;
  for (const t of kept) {
    const y = farAt(t.x, t.z);
    if (!Number.isFinite(y)) continue;
    const grow = Math.min(3.2, (1 + t.d / 420) ** 0.72);
    const evergreen = season === "winter" && r() < 0.14;
    // mature street and yard trees: 11-20 m tall, crowns 11-19 m across
    const rad = (5.5 + r() * 4) * grow * (season === "winter" ? 0.92 : 1);
    const ht = (11 + r() * 9) * Math.min(1.9, grow ** 0.55) * (evergreen ? 1.1 : 1);
    _p.set(t.x, y - 0.4, t.z);
    _q.setFromAxisAngle(_y, r() * Math.PI * 2);
    _s.set(rad * (evergreen ? 0.55 : 1), ht, rad * (0.85 + r() * 0.3) * (evergreen ? 0.55 : 1));
    _m.compose(_p, _q, _s);
    clumps.setMatrixAt(nT, _m);
    _c.setHex(evergreen ? 0x2c4a2c : pick(r()));
    _c.multiplyScalar(0.82 + r() * 0.3);
    clumps.setColorAt(nT, _c);
    nT++;
  }
  clumps.count = nT;
  clumps.frustumCulled = false;
  clumps.castShadow = false;
  clumps.receiveShadow = false;
  clumps.name = "horizon-trees";
  if (nT) group.add(clumps);

  // ---- Houses --------------------------------------------------------------------------------------
  const houseGeo = houseGeometry();
  const houseMat = addSnow(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, envMapIntensity: 0.4 }), 1, "hzhouse");
  {
    const prev = houseMat.onBeforeCompile;
    houseMat.onBeforeCompile = (sh, rr) => {
      prev.call(houseMat, sh, rr);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nattribute float aRoof;\nattribute vec3 aRoofCol;")
        .replace(
          "#include <color_vertex>",
          `#include <color_vertex>
#ifdef USE_INSTANCING_COLOR
  vColor.rgb = color.rgb * mix(instanceColor.rgb, aRoofCol, aRoof);
#endif`,
        );
    };
    const pk = houseMat.customProgramCacheKey.bind(houseMat);
    houseMat.customProgramCacheKey = () => pk() + "roof";
  }
  const roofCol = new Float32Array(Math.max(1, houses.length) * 3);
  houseGeo.setAttribute("aRoofCol", new THREE.InstancedBufferAttribute(roofCol, 3));
  const homes = new THREE.InstancedMesh(houseGeo, houseMat, Math.max(1, houses.length));
  let nH = 0;
  for (const h of houses) {
    // sit on the lowest corner so a slope never shows a gap under the walls
    const ca = Math.cos(h.ry), sa = Math.sin(h.ry), hw = h.w / 2, hd = h.dp / 2;
    let y = Infinity;
    for (const [u, v] of [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]]) y = Math.min(y, farAt(h.x + u * ca + v * sa, h.z - u * sa + v * ca));
    if (!Number.isFinite(y)) continue;
    _p.set(h.x, y, h.z);
    _q.setFromAxisAngle(_y, h.ry);
    _s.set(h.w, h.h, h.dp);
    _m.compose(_p, _q, _s);
    homes.setMatrixAt(nH, _m);
    const k = hash12(Math.round(h.x), Math.round(h.z));
    _c.setHex(WALLS[Math.floor(k * WALLS.length)]);
    homes.setColorAt(nH, _c);
    _c.setHex(ROOFS[Math.floor(fract(k * 7.13) * ROOFS.length)]).multiplyScalar(0.85 + fract(k * 3.7) * 0.3);
    roofCol[nH * 3] = _c.r;
    roofCol[nH * 3 + 1] = _c.g;
    roofCol[nH * 3 + 2] = _c.b;
    nH++;
  }
  homes.count = nH;
  homes.frustumCulled = false;
  homes.castShadow = false;
  homes.receiveShadow = false;
  homes.name = "horizon-houses";
  if (nH) group.add(homes);

  // ---- Downtown skyline ------------------------------------------------------------------------------
  let sky: THREE.Mesh | null = null;
  let skyGeo: THREE.BufferGeometry | null = null, skyMat: THREE.ShaderMaterial | null = null;
  if (B.sky) {
    const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
    const pts = DOWNTOWN.map(([lat, lon]) => [(lon - ORIGIN.lon) * M_LON, -(lat - ORIGIN.lat) * M_LAT] as const);
    const ax = pts.reduce((s, p) => s + p[0], 0) / pts.length, az = pts.reduce((s, p) => s + p[1], 0) / pts.length;
    const anchorX = cx + (ax - cx) * SKY_K, anchorZ = cz + (az - cz) * SKY_K;
    let ay = farAt(anchorX, anchorZ);
    if (!Number.isFinite(ay)) ay = far ? far.lake + 10 : 0;
    skyGeo = skylineGeometry(DOWNTOWN.map((t, i) => [pts[i][0] - ax, pts[i][1] - az, t[2], t[3], t[4], t[5]] as const));
    skyMat = new THREE.ShaderMaterial({
      uniforms: { uFog: ENV.fogColor, uSun: ENV.sunDir, uNight: ENV.night, uHaze: ENV.haze, uH: { value: 290 } },
      vertexShader: /* glsl */ `
varying vec3 vN;
varying vec3 vOP;
void main() {
  vOP = position;
  vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`,
      fragmentShader: /* glsl */ `
uniform vec3 uFog, uSun;
uniform float uNight, uHaze, uH;
varying vec3 vN;
varying vec3 vOP;
void main() {
  // a distant silhouette: slightly darker and cooler than the haze, a hint of sun on the lit faces
  float lit = 0.8 + 0.2 * max(dot(vN, normalize(uSun)), 0.0) + 0.06 * vN.y;
  vec3 sil = uFog * vec3(0.6, 0.65, 0.74) * lit;
  float hz = mix(0.5, 0.97, uHaze);
  hz = mix(hz, 1.0, (1.0 - smoothstep(0.0, 0.45, vOP.y / uH)) * 0.55); // base lost in the haze
  vec3 col = mix(sil, uFog, hz);
  // night: a faint warm glow from lit floors
  float floors = step(0.5, fract(vOP.y / 7.0 + 0.13 * floor(vOP.x / 40.0)));
  col += vec3(1.0, 0.78, 0.5) * uNight * (1.0 - hz) * 0.35 * floors * step(abs(vN.y), 0.5);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
      fog: false,
    });
    sky = new THREE.Mesh(skyGeo, skyMat);
    sky.position.set(anchorX, ay - 6, anchorZ);
    sky.scale.setScalar(SKY_K);
    sky.name = "horizon-skyline";
    sky.frustumCulled = false;
    sky.renderOrder = -5; // behind everything else that is opaque: it is always the farthest thing
    sky.updateMatrix();
    sky.matrixAutoUpdate = false;
    group.add(sky);
  }

  const triCount = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.getAttribute("position").count) / 3;
  const stats = {
    trees: nT,
    houses: nH,
    skyline: DOWNTOWN.length * (B.sky ? 1 : 0),
    tris: nT * triCount(clumpGeo) + nH * triCount(houseGeo) + (skyGeo ? triCount(skyGeo) : 0),
  };
  return {
    group,
    stats,
    dispose() {
      clumps.dispose();
      homes.dispose();
      clumpGeo.dispose();
      houseGeo.dispose();
      clumpMat.dispose();
      houseMat.dispose();
      skyGeo?.dispose();
      skyMat?.dispose();
    },
  };
}

// ---------------------------------------------------------------------------------------------
/** A 26-triangle tree, 1 m radius and 1 m tall: a domed crown (apex, two staggered rings, a flat-ish underside)
 * on a three-sided trunk. Vertex colour carries the shading ramp; the instance colour tints it. */
function clumpGeometry(): THREE.BufferGeometry {
  const N = 5;
  const pos: number[] = [], col: number[] = [], nrm: number[] = [];
  const v = (x: number, y: number, z: number, c: number) => {
    pos.push(x, y, z);
    col.push(c, c, c);
    // soft spherical normals (tilted up) so the crown shades like one rounded mass
    const ny = (y - 0.62) * 2.4 + 0.3, l = Math.hypot(x, ny, z) || 1;
    nrm.push(x / l, ny / l, z / l);
  };
  v(0, 1, 0, 1.12); // 0: apex
  for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2; v(Math.cos(a) * 0.74, 0.88, Math.sin(a) * 0.74, 1.04); } // 1..5: ring A
  for (let i = 0; i < N; i++) { const a = ((i + 0.5) / N) * Math.PI * 2; v(Math.cos(a), 0.56, Math.sin(a), 0.74); } // 6..10: ring B
  v(0, 0.3, 0, 0.36); // 11: underside centre (dark: ambient occlusion)
  const A = (i: number) => 1 + ((i + N) % N), Bv = (i: number) => 1 + N + ((i + N) % N);
  const idx: number[] = [];
  for (let i = 0; i < N; i++) {
    idx.push(0, A(i + 1), A(i)); // cap
    idx.push(A(i), A(i + 1), Bv(i)); // band, pointing down
    idx.push(Bv(i - 1), A(i), Bv(i)); // band, pointing up
    idx.push(11, Bv(i), Bv(i + 1)); // underside
  }
  // trunk: three dark sides from the ground into the crown
  const t0 = pos.length / 3, tr = 0.075;
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2, cx = Math.cos(a), cz = Math.sin(a);
    for (const y of [-0.05, 0.42]) {
      pos.push(cx * tr, y, cz * tr);
      col.push(0.3, 0.24, 0.2);
      nrm.push(cx, 0, cz);
    }
  }
  for (let k = 0; k < 3; k++) {
    const b0 = t0 + k * 2, b1 = t0 + ((k + 1) % 3) * 2;
    idx.push(b0, b0 + 1, b1 + 1, b0, b1 + 1, b1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  orientOutward(g);
  g.computeBoundingSphere();
  return g;
}

/** Unit house: footprint 1 x 1 (x along the street, z depth), walls from below grade to y = 1, a front-gabled roof
 * whose ridge runs along z, rising 0.62 of the wall height. 14 triangles. Vertex attribute aRoof marks the roof. */
function houseGeometry(): THREE.BufferGeometry {
  const pos: number[] = [], nrm: number[] = [], col: number[] = [], roof: number[] = [];
  const quad = (a: number[], b: number[], c: number[], d: number[], isRoof: number, shade: number[]) => {
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const l = Math.hypot(n[0], n[1], n[2]);
    const vs = [a, b, c, a, c, d], sh = [shade[0], shade[1], shade[2], shade[0], shade[2], shade[3]];
    vs.forEach((p, i) => {
      pos.push(p[0], p[1], p[2]);
      nrm.push(n[0] / l, n[1] / l, n[2] / l);
      col.push(sh[i], sh[i], sh[i]);
      roof.push(isRoof);
    });
  };
  const tri = (a: number[], b: number[], c: number[], isRoof: number) => {
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const l = Math.hypot(n[0], n[1], n[2]);
    for (const p of [a, b, c]) {
      pos.push(p[0], p[1], p[2]);
      nrm.push(n[0] / l, n[1] / l, n[2] / l);
      col.push(1, 1, 1);
      roof.push(isRoof);
    }
  };
  const B = -0.4, T = 1, R = 1.62, h = 0.5, o = 0.56; // base, eave, ridge, half size, eave overhang
  const dark = [0.7, 0.7, 1, 1]; // walls darken toward the ground
  quad([-h, B, h], [h, B, h], [h, T, h], [-h, T, h], 0, dark); // front (+z)
  quad([h, B, -h], [-h, B, -h], [-h, T, -h], [h, T, -h], 0, dark); // back
  quad([h, B, h], [h, B, -h], [h, T, -h], [h, T, h], 0, dark); // +x side
  quad([-h, B, -h], [-h, B, h], [-h, T, h], [-h, T, -h], 0, dark); // -x side
  tri([-h, T, h], [h, T, h], [0, R, h], 0); // front gable
  tri([h, T, -h], [-h, T, -h], [0, R, -h], 0); // back gable
  const e = 0.06, ov = T - (o - h) * ((R - T) / h); // eave a little lower where it overhangs
  quad([o, ov, h + e], [o, ov, -h - e], [0, R, -h - e], [0, R, h + e], 1, [0.85, 0.85, 1, 1]); // +x slope
  quad([-o, ov, -h - e], [-o, ov, h + e], [0, R, h + e], [0, R, -h - e], 1, [0.85, 0.85, 1, 1]); // -x slope
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute("aRoof", new THREE.Float32BufferAttribute(roof, 1));
  g.computeBoundingSphere();
  return g;
}

/** Skyline boxes (x, z relative to the cluster centre, w, d, h, top), flat-shaded, no bottoms. */
function skylineGeometry(towers: readonly (readonly [number, number, number, number, number, Tower[5]])[]): THREE.BufferGeometry {
  const pos: number[] = [], nrm: number[] = [];
  const face = (pts: number[][]) => {
    const [a, b, c] = pts;
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const l = Math.hypot(n[0], n[1], n[2]) || 1;
    for (let i = 1; i < pts.length - 1; i++)
      for (const p of [pts[0], pts[i], pts[i + 1]]) {
        pos.push(p[0], p[1], p[2]);
        nrm.push(n[0] / l, n[1] / l, n[2] / l);
      }
  };
  const box = (x: number, z: number, w: number, d: number, y0: number, y1: number, cap = true) => {
    const a = x - w / 2, b = x + w / 2, c = z - d / 2, e = z + d / 2;
    face([[a, y0, e], [b, y0, e], [b, y1, e], [a, y1, e]]);
    face([[b, y0, c], [a, y0, c], [a, y1, c], [b, y1, c]]);
    face([[b, y0, e], [b, y0, c], [b, y1, c], [b, y1, e]]);
    face([[a, y0, c], [a, y0, e], [a, y1, e], [a, y1, c]]);
    if (cap) face([[a, y1, e], [b, y1, e], [b, y1, c], [a, y1, c]]);
  };
  const pyr = (x: number, z: number, w: number, d: number, y0: number, y1: number) => {
    const a = x - w / 2, b = x + w / 2, c = z - d / 2, e = z + d / 2, t = [x, y1, z];
    face([[a, y0, e], [b, y0, e], t]);
    face([[b, y0, c], [a, y0, c], t]);
    face([[b, y0, e], [b, y0, c], t]);
    face([[a, y0, c], [a, y0, e], t]);
  };
  for (const [x, z, w, d, h, top] of towers) {
    if (top === "pyr") {
      box(x, z, w, d, 0, h * 0.8, false);
      box(x, z, w * 0.84, d * 0.84, h * 0.8, h * 0.9, false);
      face([[x - w / 2, h * 0.8, z + d / 2], [x + w / 2, h * 0.8, z + d / 2], [x + w / 2, h * 0.8, z - d / 2], [x - w / 2, h * 0.8, z - d / 2]]);
      pyr(x, z, w * 0.84, d * 0.84, h * 0.9, h);
    } else if (top === "spire") {
      box(x, z, w, d, 0, h * 0.74);
      box(x, z, w * 0.72, d * 0.72, h * 0.74, h * 0.84);
      box(x, z, w * 0.48, d * 0.48, h * 0.84, h * 0.9);
      pyr(x, z, w * 0.36, d * 0.36, h * 0.9, h);
    } else if (top === "step") {
      box(x, z, w, d, 0, h * 0.86);
      box(x, z, w * 0.7, d * 0.7, h * 0.86, h);
    } else if (top === "slant") {
      box(x, z, w, d, 0, h * 0.86, false);
      const a = x - w / 2, b = x + w / 2, c = z - d / 2, e = z + d / 2, y0 = h * 0.86;
      face([[a, y0, e], [b, y0, e], [b, h, c], [a, h, c]]);
      face([[b, y0, c], [a, y0, c], [a, h, c], [b, h, c]]);
      face([[b, y0, e], [b, y0, c], [b, h, c]]);
      face([[a, y0, c], [a, y0, e], [a, h, c]]);
    } else box(x, z, w, d, 0, h);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
  g.computeBoundingSphere();
  return g;
}

/** Flip triangles of a closed-ish blob whose face normal points toward the blob's axis. */
function orientOutward(g: THREE.BufferGeometry) {
  const p = g.getAttribute("position") as THREE.BufferAttribute, ix = g.getIndex()!;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), m = new THREE.Vector3();
  for (let k = 0; k < ix.count; k += 3) {
    a.fromBufferAttribute(p, ix.getX(k));
    b.fromBufferAttribute(p, ix.getX(k + 1));
    c.fromBufferAttribute(p, ix.getX(k + 2));
    n.subVectors(b, a).cross(c.clone().sub(a));
    m.addVectors(a, b).add(c).divideScalar(3);
    m.set(m.x, m.y < 0.45 && Math.hypot(m.x, m.z) < 0.2 ? 0 : m.y - 0.55, m.z);
    if (n.dot(m) < 0) {
      const t = ix.getX(k + 1);
      ix.setX(k + 1, ix.getX(k + 2));
      ix.setX(k + 2, t);
    }
  }
}
