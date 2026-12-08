// Trees by season (real Cleveland calendar, or ?season= to preview).
// Positions, crown sizes and heights come from the campus data (OSM trees + crowns fitted to the county LiDAR canopy
// and NAIP imagery, see scripts/build-campus.mjs). Each tree has a species family that sets its shape and colors:
//   round crowns (maple, oak, linden, London plane), vases (elm, honeylocust), columns (ginkgo), small low-branched
//   ornamentals (crabapple, pear, redbud, magnolia), pyramidal spruces and tall open pines.
// Green seasons: painted canopies of leaf clumps with soft spherical normals, swaying in the wind. Fall colors follow
// the species (maples red / orange, oaks russet, honeylocust and ginkgo gold, lindens and elms yellow, planes tan).
// Spring: fresh greens and ornamentals in blossom. Winter: bare limbs with a fine twig skeleton and a soft twig haze
// at distance; snow settles on branches. Evergreens all year.
// Shapes are modelled once per family (a few variants), scaled per instance to the tree's crown radius and height, and
// tinted per instance (InstancedMesh colors), so species and seasons cost no extra draw calls.
// Only trees within a quality radius of the focus are drawn, with near/far detail bands.

import * as THREE from "three";
import type { Tree, TreeSpecies } from "./contracts";
import { addSnow, currentSeason, ENV, type Season } from "./render-env";
import { Kit } from "./world-kit";
import { rng, type Terrain } from "./world-geom";

export interface Trees {
  group: THREE.Group;
  update(focus: THREE.Vector3): void;
  dispose(): void;
}

const REF_H = 10; // variants are modelled 10 m tall and scaled per instance

type Shape = "round" | "vase" | "column" | "orn" | "spruce" | "pine";
const SHAPE_OF: Record<TreeSpecies, Shape> = {
  maple: "round",
  oak: "round",
  linden: "round",
  plane: "round",
  elm: "vase",
  honeylocust: "vase",
  ginkgo: "column",
  ornamental: "orn",
  spruce: "spruce",
  pine: "pine",
};
const VARIANTS: Record<Shape, number> = { round: 3, vase: 2, column: 1, orn: 2, spruce: 2, pine: 1 };

// Per-species colors (sRGB hex). Crown geometry carries a neutral light ramp (shadow .. sunlit) that these tint.
const SUMMER: Record<TreeSpecies, number[]> = {
  maple: [0x4c8a32, 0x4f8f36, 0x5a9638],
  oak: [0x3f7432, 0x46793a, 0x3c6e30],
  linden: [0x4a8a38, 0x52903a],
  plane: [0x5a8c3a, 0x62923e],
  elm: [0x4e8636, 0x568c3a],
  honeylocust: [0x76a43e, 0x80aa44],
  ginkgo: [0x6aa040, 0x72a646],
  ornamental: [0x4a8436, 0x528a38],
  spruce: [0xffffff],
  pine: [0xffffff],
};
const SPRING: Record<TreeSpecies, number[]> = {
  maple: [0x8ab84e, 0x7fb446, 0x9a7a3a], // red maples flower rusty red before leaf-out
  oak: [0x9ab858, 0xa8b45a, 0x8aa84e],
  linden: [0x7db446, 0x86ba4a],
  plane: [0x8ab84e, 0x94bc54],
  elm: [0x86ba4a, 0x9ac05a],
  honeylocust: [0xa8c860, 0xb0cc66],
  ginkgo: [0x9ac85a, 0xa4cc60],
  ornamental: [0xf2b6cc, 0xf6e6ee, 0xe28ab0, 0xfaf2f4, 0xc85a9a], // crabapple pink, pear white, redbud magenta, magnolia
  spruce: [0xffffff],
  pine: [0xffffff],
};
const FALL: Record<TreeSpecies, number[]> = {
  maple: [0xc0341c, 0xd4561e, 0xe08a24, 0xb02a1a, 0xdcae2c, 0xc8461e], // red, orange, sugar-maple orange, Norway yellow
  oak: [0x8a4422, 0x7a5228, 0x8e3a20, 0x6e6a2e], // russet, brown, scarlet, some still olive
  linden: [0xc8b03a, 0xb8a83a, 0x9a9a38],
  plane: [0xa8843a, 0x9a7a36, 0x8a8a3a],
  elm: [0xd0b038, 0xc8a83a, 0xa0983a],
  honeylocust: [0xe0c030, 0xd8b82c],
  ginkgo: [0xf0cc2a, 0xe8c428],
  ornamental: [0xc04424, 0xd0602a, 0xa83424, 0xd88a30],
  spruce: [0xffffff],
  pine: [0xffffff],
};
const BARK: Record<TreeSpecies, number> = {
  maple: 0x5a5048,
  oak: 0x463c34,
  linden: 0x544a40,
  plane: 0x9a9480, // mottled cream / grey
  elm: 0x4e463e,
  honeylocust: 0x3e342e,
  ginkgo: 0x5c544a,
  ornamental: 0x50443c,
  spruce: 0xffffff,
  pine: 0xffffff,
};

type Variant = {
  shape: Shape;
  crownR: number; // horizontal crown radius at REF_H scale (m)
  wood: THREE.BufferGeometry | null;
  far: THREE.BufferGeometry | null;
  haze: THREE.BufferGeometry | null;
  crown: THREE.BufferGeometry | null;
  crownFar: THREE.BufferGeometry | null;
  // climbable trunk at REF_H scale: base radius, height of the first fork, lean of the trunk top. Conifers: null.
  trunk: { r: number; top: number; lx: number; lz: number } | null;
};

type ShapeP = { trunk: [number, number]; mains: [number, number]; up: [number, number]; out: number; len: number; leader: number; flat: number; vase: number; narrow: number; forkLow: number };
const SHAPE_P: Record<"round" | "vase" | "column" | "orn", ShapeP> = {
  round: { trunk: [3.0, 4.2], mains: [4, 6], up: [0.85, 1.55], out: 1, len: 2.6, leader: 2.4, flat: 0.78, vase: 0, narrow: 1, forkLow: 0.72 },
  vase: { trunk: [2.6, 3.2], mains: [4, 5], up: [1.7, 2.4], out: 1, len: 3.2, leader: 0, flat: 0.62, vase: 0.55, narrow: 1, forkLow: 0.92 },
  column: { trunk: [1.8, 2.4], mains: [5, 7], up: [3.2, 4.2], out: 0.6, len: 3.4, leader: 4.2, flat: 1.55, vase: 0, narrow: 0.5, forkLow: 0.4 },
  orn: { trunk: [1.3, 1.8], mains: [4, 6], up: [0.55, 0.95], out: 1, len: 2.9, leader: 1.4, flat: 0.7, vase: 0, narrow: 1, forkLow: 0.85 },
};

// neutral crown light ramp (linear multipliers on the per-instance color): cool shadow -> warm sunlit
const RAMP_S = new THREE.Color(0.46, 0.5, 0.54), RAMP_M = new THREE.Color(0.86, 0.86, 0.84), RAMP_L = new THREE.Color(1.22, 1.18, 1.0);

function broadleaf(seed: number, shape: "round" | "vase" | "column" | "orn", leafy: boolean): Variant {
  const P = SHAPE_P[shape];
  const r = rng(seed * 7919 + 13);
  const wood = new Kit(), far = new Kit(), haze = new Kit();
  const bark = 0xffffff, barkFar = 0xf0f0f0; // tinted per instance
  const trunkTop = P.trunk[0] + r() * (P.trunk[1] - P.trunk[0]);
  const lean = new THREE.Vector3((r() - 0.5) * 0.45, trunkTop, (r() - 0.5) * 0.45);
  const r0 = shape === "orn" ? 0.3 : 0.34;
  wood.limb(new THREE.Vector3(0, -0.3, 0), lean, r0, r0 * 0.65, 8, bark);
  far.limb(new THREE.Vector3(0, -0.3, 0), lean, r0, r0 * 0.65, 5, barkFar);
  wood.cyl(0.22, 0.46, 0.55, 8, 0, -0.2, 0, bark); // root flare
  const trunk = { r: r0, top: trunkTop, lx: lean.x, lz: lean.z };
  const tips: THREE.Vector3[] = [];
  const maxDepth = leafy ? 2 : 3;
  const grow = (from: THREE.Vector3, dir: THREE.Vector3, len: number, rad: number, depth: number) => {
    const to = from.clone().addScaledVector(dir, len);
    // a slight bend in the middle so limbs are not ruler-straight
    const mid = from.clone().lerp(to, 0.5).add(new THREE.Vector3((r() - 0.5) * len * 0.15, (r() - 0.2) * len * 0.1, (r() - 0.5) * len * 0.15));
    const seg = depth >= 2 ? 5 : depth === 1 ? 4 : 3;
    wood.limb(from, mid, rad, rad * 0.78, seg, bark);
    wood.limb(mid, to, rad * 0.78, rad * 0.55, seg, bark);
    if (depth >= maxDepth - 1) far.limb(from, to, rad * 1.15, rad * 0.7, 3, barkFar);
    if (depth === 0) {
      tips.push(to);
      return;
    }
    const kids = depth === maxDepth ? 3 : 2 + (r() < 0.55 ? 1 : 0);
    for (let k = 0; k < kids; k++) {
      const a = r() * Math.PI * 2;
      const o = 0.75 * P.out;
      const nd = dir.clone().multiplyScalar(1.15).add(new THREE.Vector3(Math.cos(a) * o, 0.3 + r() * 0.45, Math.sin(a) * o)).normalize();
      grow(to, nd, len * (0.58 + r() * 0.18), rad * 0.58, depth - 1);
    }
  };
  const mains = P.mains[0] + Math.floor(r() * (P.mains[1] - P.mains[0] + 1));
  const len0 = (leafy ? P.len : P.len * 0.9) * (shape === "column" ? 0.8 : 1);
  for (let k = 0; k < mains; k++) {
    const a = (k / mains) * Math.PI * 2 + r() * 0.6;
    const up = P.up[0] + r() * (P.up[1] - P.up[0]);
    const dir = new THREE.Vector3(Math.cos(a) * P.out, up, Math.sin(a) * P.out).normalize();
    const from = new THREE.Vector3(0, trunkTop * (P.forkLow + r() * (1 - P.forkLow)), 0).lerp(lean, 0.8);
    if (shape === "column") from.y = trunkTop + (k / mains) * 2.6; // ginkgo: short limbs up a central stem
    grow(from, dir, len0 + r() * 1.1, shape === "orn" ? 0.15 : 0.16, maxDepth);
  }
  if (P.leader > 0) grow(lean.clone(), new THREE.Vector3((r() - 0.5) * 0.2, 1, (r() - 0.5) * 0.2).normalize(), P.leader, 0.17, maxDepth); // leader

  let cx = 0, cy = 0, cz = 0;
  for (const t of tips) {
    cx += t.x;
    cy += t.y;
    cz += t.z;
  }
  cx /= tips.length;
  cy /= tips.length;
  cz /= tips.length;
  let rad = 0, rady = 0;
  for (const t of tips) {
    rad = Math.max(rad, Math.hypot(t.x - cx, t.z - cz));
    rady = Math.max(rady, Math.abs(t.y - cy));
  }
  const R = rad * 0.95 + 0.9, Ry = shape === "column" ? rady * 0.95 + 0.8 : R * P.flat;
  const ccy = cy + 0.3;
  let crownR = R * 0.95;

  let crown: THREE.BufferGeometry | null = null, crownFar: THREE.BufferGeometry | null = null, hz: THREE.BufferGeometry | null = null;
  if (leafy) {
    // Canopy: leaf clumps on the crown shell + a few inside, shaded shadow -> light by height and facing.
    const near = new Kit(), farK = new Kit();
    const c = new THREE.Color();
    const n = (shape === "orn" ? 12 : 14) + Math.floor(r() * 5) + (shape === "column" ? 4 : 0);
    const sz = shape === "column" ? 0.8 : shape === "orn" ? 0.95 : 1;
    let maxR = 0;
    for (let i = 0; i < n; i++) {
      // fibonacci-ish shell points, upper hemisphere weighted
      const u = (i + r() * 0.6) / n, phi = i * 2.39996 + r() * 0.4;
      const y = 1 - u * 1.45; // 1 .. -0.45
      let rr = Math.sqrt(Math.max(0, 1 - y * y));
      if (P.vase) rr *= 1 - P.vase * 0.5 + P.vase * 0.5 * (y + 0.45) / 1.45 * 1.6; // vase: wider toward the top
      const px = cx + Math.cos(phi) * rr * R * 0.78, py = ccy + y * Ry * 0.8, pz = cz + Math.sin(phi) * rr * R * 0.78;
      const s = (1.15 + r() * 0.65 + (1 - Math.abs(y)) * 0.25) * sz;
      maxR = Math.max(maxR, Math.hypot(px, pz) + s * 0.9);
      const t = THREE.MathUtils.clamp(0.5 + y * 0.45 + (r() - 0.5) * 0.3, 0, 1);
      c.copy(RAMP_S).lerp(RAMP_M, Math.min(1, t * 1.6)).lerp(RAMP_L, Math.max(0, t - 0.55) * 1.6);
      near.sphere(s, px, py, pz, c, 1, 1, 0.82, 1);
      if (i % 2 === 0) farK.sphere(s * 1.25, px, py, pz, c, 0, 1, 0.85, 1);
    }
    // core so you never see through the middle
    c.copy(RAMP_S).lerp(RAMP_M, 0.4);
    const core = shape === "column" ? 0.6 : 0.75;
    near.sphere(R * core, cx, ccy, cz, c, 1, 1, (Ry / R) * 1.02, 1);
    farK.sphere(R * core * 1.1, cx, ccy, cz, c, 1, 1, (Ry / R) * 1.05, 1);
    crown = near.build();
    crownFar = farK.build();
    crownR = maxR;
    // soft painterly shading: bend normals toward the crown's ellipsoid so clumps read as one mass
    for (const g of [crown, crownFar]) {
      const p = g.getAttribute("position") as THREE.BufferAttribute, nn = g.getAttribute("normal") as THREE.BufferAttribute;
      const v = new THREE.Vector3(), o = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) {
        v.set((p.getX(i) - cx) / R, ((p.getY(i) - ccy) / Ry) * 0.95, (p.getZ(i) - cz) / R).normalize();
        o.set(nn.getX(i), nn.getY(i), nn.getZ(i)).lerp(v, 0.65).normalize();
        nn.setXYZ(i, o.x, o.y, o.z);
      }
    }
  } else {
    // Winter twig haze: soft ellipsoids around the tips, drawn with a fresnel fade so there is no hard outline.
    // kept inside the twig envelope (never above it), so it can't read as smoke against the sky
    // low-poly on purpose: every bare tree in range draws it, and the fresnel fade hides the facets
    haze.sphere(rad * 0.82, cx, cy - 0.5, cz, 0x8a7468, 1, 1, (Ry / R) * 0.95, 1);
    for (let k = 0; k < 3; k++) {
      const t = tips[Math.floor(r() * tips.length)];
      haze.sphere(rad * 0.42, (t.x + cx) / 2, (t.y + cy) / 2 - 0.4, (t.z + cz) / 2, 0x8c766a, 1);
    }
    hz = haze.build();
    crownR = rad + 0.3;
  }
  const farG = far.build(), woodG = wood.build();
  if (leafy) {
    // in leaf the fine twigs are hidden by the canopy: one coarse skeleton at every distance
    woodG.dispose();
    return { shape, crownR, wood: farG, far: null, haze: hz, crown, crownFar, trunk };
  }
  return { shape, crownR, wood: woodG, far: farG, haze: hz, crown, crownFar, trunk };
}

// Spruce / fir / hemlock: stacked tiers, dense to the ground.
function spruce(seed: number): Variant {
  const r = rng(seed * 104729 + 7);
  const k = new Kit();
  k.cyl(0.18, 0.28, 2.2, 6, 0, -0.2, 0, 0x3e2a1e);
  const tiers = 5 + Math.floor(r() * 2);
  const slim = 0.72 + r() * 0.22;
  for (let t = 0; t < tiers; t++) {
    const f = t / tiers;
    const c = new THREE.Color().setHSL(0.36 + r() * 0.05, 0.4 + r() * 0.15, 0.16 + r() * 0.04 + f * 0.06);
    const rr = (3.0 - f * 2.45) * slim, h = 2.9 - f * 0.8;
    k.cone(rr, h, 9, (r() - 0.5) * 0.12, 1.2 + f * 6.6, (r() - 0.5) * 0.12, c);
  }
  return { shape: "spruce", crownR: 3.0 * slim, wood: k.build(), far: null, haze: null, crown: null, crownFar: null, trunk: null };
}

// Eastern white / Austrian pine: tall bare trunk, a few flat irregular needle masses up top.
function pine(seed: number): Variant {
  const r = rng(seed * 15485863 + 3);
  const k = new Kit();
  const top = new THREE.Vector3((r() - 0.5) * 0.6, 8.6, (r() - 0.5) * 0.6);
  k.limb(new THREE.Vector3(0, -0.3, 0), top, 0.3, 0.12, 7, 0x5a3a26);
  let maxR = 0;
  const masses = 6 + Math.floor(r() * 3);
  for (let i = 0; i < masses; i++) {
    const f = i / masses, a = i * 2.39996 + r() * 0.5;
    const y = 4.4 + f * 4.6, out = (1 - f * 0.55) * (1.2 + r() * 1.3);
    const x = Math.cos(a) * out + top.x * (y / 8.6), z = Math.sin(a) * out + top.z * (y / 8.6);
    k.limb(new THREE.Vector3(top.x * (y / 8.6), y - 0.3, top.z * (y / 8.6)), new THREE.Vector3(x, y, z), 0.09, 0.05, 4, 0x5a3a26);
    const c = new THREE.Color().setHSL(0.37 + r() * 0.04, 0.32 + r() * 0.12, 0.15 + r() * 0.05 + f * 0.04);
    const s = 1.3 + r() * 0.6 - f * 0.3;
    k.sphere(s, x, y + 0.15, z, c, 1, 1.15, 0.7, 1.15);
    maxR = Math.max(maxR, Math.hypot(x, z) + s * 1.1);
  }
  const c = new THREE.Color().setHSL(0.38, 0.35, 0.17);
  k.sphere(1.1, top.x, 9.2, top.z, c, 1, 1, 0.8, 1);
  return { shape: "pine", crownR: maxR, wood: k.build(), far: null, haze: null, crown: null, crownFar: null, trunk: null };
}

// Wind sway for instanced foliage: displacement grows with height inside the tree, phase from instance position.
function addSway<T extends THREE.MeshStandardMaterial>(mat: T, amp: number, key: string): T {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, rr) => {
    prev?.call(mat, sh, rr);
    sh.uniforms.uTime = ENV.time;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform float uTime;").replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
#ifdef USE_INSTANCING
  {
    vec2 ip = instanceMatrix[3].xz;
    float k = max(0.0, transformed.y - 3.0) / 7.0;
    float w = sin(uTime * 1.3 + ip.x * 0.11 + ip.y * 0.07) + 0.4 * sin(uTime * 2.7 + ip.x * 0.3 + transformed.y);
    transformed.xz += vec2(0.8, 0.45) * w * k * k * ${amp.toFixed(3)};
  }
#endif`,
    );
  };
  const pk = mat.customProgramCacheKey.bind(mat);
  mat.customProgramCacheKey = () => pk() + key;
  return mat;
}

const hash = (x: number, z: number, k: number) => {
  const s = Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453;
  return s - Math.floor(s);
};

/** Species for data without one (synthetic test maps): conifers split spruce / pine, broadleaves mostly round. */
function speciesOf(t: Tree): TreeSpecies {
  if (t.sp) return t.sp;
  const u = hash(t.x, t.z, 1);
  if (t.kind === "conifer") return u < 0.65 ? "spruce" : "pine";
  return u < 0.35 ? "maple" : u < 0.6 ? "oak" : u < 0.72 ? "linden" : u < 0.82 ? "honeylocust" : u < 0.9 ? "elm" : "ornamental";
}

export function createTrees(trees: Tree[], terrain: Terrain, quality: string): Trees {
  const group = new THREE.Group();
  group.name = "trees";
  const season = currentSeason();
  // full detail inside this radius (bare winter limbs are the heaviest part, so their near band is smaller)
  const NEAR = (quality === "low" ? 70 : quality === "medium" ? 110 : 150) * (season === "winter" ? 0.8 : 1);
  const R = quality === "low" ? 240 : quality === "medium" ? 380 : quality === "high" ? 520 : 700;
  const leafy = season !== "winter";
  const PAL = season === "fall" ? FALL : season === "spring" ? SPRING : SUMMER;

  const variants: Variant[] = [];
  const byShape = new Map<Shape, number[]>();
  let seed = 1;
  for (const shape of Object.keys(VARIANTS) as Shape[]) {
    const ids: number[] = [];
    for (let i = 0; i < VARIANTS[shape]; i++, seed++) {
      ids.push(variants.length);
      variants.push(shape === "spruce" ? spruce(seed) : shape === "pine" ? pine(seed) : broadleaf(seed, shape, leafy));
    }
    byShape.set(shape, ids);
  }

  const woodMat = addSnow(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, envMapIntensity: 0.4 }), 0.75, "treewood3");
  const crownMat = addSway(addSnow(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), 0.9, "treecrown"), 0.12, "sway");
  const hazeMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, transparent: true, opacity: 0.5, depthWrite: false });
  // twig haze: only a soft fuzz at distance, fading toward the silhouette so it never reads as a glass ball
  hazeMat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace(
      "#include <alphatest_fragment>",
      `{
  float facing = abs(dot(normalize(vNormal), normalize(vViewPosition)));
  diffuseColor.a *= smoothstep(16.0, 60.0, length(vViewPosition)) * pow(facing, 2.0) * 0.4;
}
#include <alphatest_fragment>`,
    );
  };
  hazeMat.customProgramCacheKey = () => "treehaze2";
  const conMat = addSway(addSnow(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true }), 1, "treecon2"), 0.05, "sway");

  // Per-instance transform + tints, precomputed once; rebuild() only filters by distance and copies.
  type Inst = { x: number; z: number; m: THREE.Matrix4; leaf: THREE.Color; bark: THREE.Color };
  const lists: Inst[][] = variants.map(() => []);
  const _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _y = new THREE.Vector3(0, 1, 0);
  const white = new THREE.Color(1, 1, 1);
  for (const t of trees) {
    const sp = speciesOf(t), shape = SHAPE_OF[sp], ids = byShape.get(shape)!;
    const u = hash(t.x, t.z, 2), v = variants[ids[Math.floor(u * ids.length) % ids.length]];
    const sy = t.h / REF_H;
    const cr = t.r ?? t.h * 0.33;
    // crown radius from the data, kept within a plausible aspect so trunks and limbs never look stretched
    const sx = THREE.MathUtils.clamp(cr / v.crownR, sy * 0.6, sy * 1.9);
    _p.set(t.x, terrain.at(t.x, t.z) - 0.05, t.z);
    const yaw = hash(t.x, t.z, 3) * Math.PI * 2;
    _q.setFromAxisAngle(_y, yaw);
    _s.set(sx * (0.95 + hash(t.x, t.z, 4) * 0.1), sy, sx * (0.95 + hash(t.x, t.z, 5) * 0.1));
    const pal = PAL[sp];
    const leaf = new THREE.Color(pal[Math.floor(hash(t.x, t.z, 6) * pal.length) % pal.length]);
    // evergreens: pull the sky-lit blue out of the needles so spruces read green, not teal
    if (shape === "spruce" || shape === "pine") leaf.setRGB(0.74, 0.95, 0.6).multiplyScalar(0.85 + hash(t.x, t.z, 7) * 0.3);
    else {
      // a little per-tree variation; in fall a few late trees are still green or just turning
      if (season === "fall" && hash(t.x, t.z, 8) < (sp === "oak" ? 0.2 : 0.1)) leaf.lerp(new THREE.Color(SUMMER[sp][0]), 0.6 + hash(t.x, t.z, 9) * 0.4);
      leaf.offsetHSL((hash(t.x, t.z, 10) - 0.5) * 0.02, (hash(t.x, t.z, 11) - 0.5) * 0.08, (hash(t.x, t.z, 12) - 0.5) * 0.05);
    }
    const bark = shape === "spruce" || shape === "pine" ? white : new THREE.Color(BARK[sp]).offsetHSL(0, 0, (hash(t.x, t.z, 13) - 0.5) * 0.04);
    // where squirrels can climb: this instance's real trunk in world space (rotation about Y by `yaw`)
    if (v.trunk) {
      const c = Math.cos(yaw), s = Math.sin(yaw), lx = v.trunk.lx * _s.x, lz = v.trunk.lz * _s.z;
      t.trunk = { r: v.trunk.r * Math.max(_s.x, _s.z), top: v.trunk.top * sy, lx: lx * c + lz * s, lz: -lx * s + lz * c };
    } else t.trunk = undefined;
    lists[variants.indexOf(v)].push({ x: t.x, z: t.z, m: new THREE.Matrix4().compose(_p, _q, _s), leaf, bark });
  }

  // band: 0 = everywhere, 1 = near only, 2 = far only; tint: which per-instance color the mesh takes
  const meshes: { mesh: THREE.InstancedMesh; list: Inst[]; band: number; tint: "leaf" | "bark" | "none" }[] = [];
  const mk = (geo: THREE.BufferGeometry | null, mat: THREE.Material, list: Inst[], shadow: boolean, band: number, tint: "leaf" | "bark" | "none") => {
    if (!geo || !list.length) return;
    const m = new THREE.InstancedMesh(geo, mat, list.length);
    m.castShadow = shadow;
    m.receiveShadow = true;
    m.frustumCulled = false;
    m.count = 0;
    if (tint !== "none") m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 3), 3);
    group.add(m);
    meshes.push({ mesh: m, list, band, tint });
  };
  variants.forEach((v, i) => {
    if (v.shape === "spruce" || v.shape === "pine") {
      mk(v.wood, conMat, lists[i], true, 0, "leaf");
      return;
    }
    mk(v.wood, woodMat, lists[i], true, v.far ? 1 : 0, "bark");
    mk(v.far, woodMat, lists[i], false, 2, "bark");
    if (v.haze) mk(v.haze, hazeMat, lists[i], false, 0, "none");
    mk(v.crown, crownMat, lists[i], true, 1, "leaf");
    mk(v.crownFar, crownMat, lists[i], false, 2, "leaf");
  });
  for (const m of meshes) if (m.mesh.material === hazeMat) m.mesh.renderOrder = 2;

  let lastX = Infinity, lastZ = Infinity;
  const rebuild = (fx: number, fz: number) => {
    const r2 = R * R, n2 = NEAR * NEAR;
    for (const { mesh, list, band, tint } of meshes) {
      let n = 0;
      const col = mesh.instanceColor;
      for (const t of list) {
        const dx = t.x - fx, dz = t.z - fz, d2 = dx * dx + dz * dz;
        if (d2 > r2 || (band === 1 && d2 > n2) || (band === 2 && d2 <= n2)) continue;
        mesh.setMatrixAt(n, t.m);
        if (col) {
          const c = tint === "leaf" ? t.leaf : t.bark;
          col.setXYZ(n, c.r, c.g, c.b);
        }
        n++;
      }
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
      if (col) col.needsUpdate = true;
    }
  };

  return {
    group,
    update(focus) {
      if ((focus.x - lastX) ** 2 + (focus.z - lastZ) ** 2 < 25 * 25) return;
      lastX = focus.x;
      lastZ = focus.z;
      rebuild(focus.x, focus.z);
    },
    dispose() {
      for (const { mesh } of meshes) mesh.dispose();
      for (const v of variants) {
        v.wood?.dispose();
        v.far?.dispose();
        v.haze?.dispose();
        v.crown?.dispose();
        v.crownFar?.dispose();
      }
      woodMat.dispose();
      crownMat.dispose();
      hazeMat.dispose();
      conMat.dispose();
    },
  };
}
