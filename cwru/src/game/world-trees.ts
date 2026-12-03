// Trees by season (real Cleveland calendar, or ?season= to preview).
// Green seasons: full painted canopies made of leaf clumps with soft spherical normals, swaying in the wind;
// fall mixes oranges, reds and golds per tree. Winter: bare trunks with a fine twig skeleton and a soft purple
// twig haze at distance; snow settles on branches. Evergreen conifers all year. Several variants per species,
// all instanced. Only trees within a quality radius of the focus are drawn, with near/far detail bands.

import * as THREE from "three";
import type { Tree } from "./contracts";
import { addSnow, currentSeason, ENV, type Season } from "./render-env";
import { Kit } from "./world-kit";
import { rng, type Terrain } from "./world-geom";

export interface Trees {
  group: THREE.Group;
  update(focus: THREE.Vector3): void;
  dispose(): void;
}

const REF_H = 10; // variants are modelled 10 m tall and scaled per instance

type Variant = { wood: THREE.BufferGeometry; far: THREE.BufferGeometry | null; haze: THREE.BufferGeometry | null; crown: THREE.BufferGeometry | null; crownFar: THREE.BufferGeometry | null };

// Canopy palettes (sRGB hex): [shadow, mid, light]
const GREEN: [number, number, number][] = [
  [0x2f5a24, 0x4f8a34, 0x86b84c],
  [0x2c5528, 0x4a8240, 0x7fb455],
  [0x355f22, 0x5a9236, 0x96c450],
  [0x2a4f2a, 0x467a3c, 0x74a852],
];
const SPRING: [number, number, number][] = [
  [0x3f6a26, 0x6aa63e, 0xa8d466],
  [0x4a7a2e, 0x7db446, 0xb8de74],
  [0x8a5a7a, 0xd89ab8, 0xf6d2e2], // a blossoming tree
];
const FALL: [number, number, number][] = [
  [0x7a3a16, 0xc4622a, 0xf09a3e],
  [0x7a2a1c, 0xb8402a, 0xe0703e],
  [0x7a5a14, 0xc89a28, 0xf2cc52],
  [0x5a4a1c, 0x9a8a32, 0xd4b84a],
  [0x3a5a24, 0x6a8a34, 0xb0a648],
];

function deciduous(seed: number, season: Season, pal: [number, number, number] | null): Variant {
  const r = rng(seed * 7919 + 13);
  const wood = new Kit(), far = new Kit(), haze = new Kit();
  const bark = new THREE.Color().setHSL(0.06 + r() * 0.03, 0.42 + r() * 0.1, 0.075 + r() * 0.03);
  const barkFar = bark.clone().offsetHSL(0, 0, 0.02);
  const trunkTop = 3.0 + r() * 1.3;
  const lean = new THREE.Vector3((r() - 0.5) * 0.5, trunkTop, (r() - 0.5) * 0.5);
  const leafy = pal !== null;
  wood.limb(new THREE.Vector3(0, -0.3, 0), lean, 0.34, 0.22, 8, bark);
  far.limb(new THREE.Vector3(0, -0.3, 0), lean, 0.34, 0.22, 5, barkFar);
  wood.cyl(0.22, 0.46, 0.55, 8, 0, -0.2, 0, bark); // root flare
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
      const nd = dir.clone().multiplyScalar(1.15).add(new THREE.Vector3(Math.cos(a) * 0.75, 0.3 + r() * 0.45, Math.sin(a) * 0.75)).normalize();
      grow(to, nd, len * (0.58 + r() * 0.18), rad * 0.58, depth - 1);
    }
  };
  const mains = 4 + Math.floor(r() * 3);
  const len0 = leafy ? 2.6 : 2.3;
  for (let k = 0; k < mains; k++) {
    const a = (k / mains) * Math.PI * 2 + r() * 0.6;
    const up = 0.85 + r() * 0.7;
    const dir = new THREE.Vector3(Math.cos(a), up, Math.sin(a)).normalize();
    const from = new THREE.Vector3(0, trunkTop * (0.72 + r() * 0.28), 0).lerp(lean, 0.8);
    grow(from, dir, len0 + r() * 1.1, 0.16, maxDepth);
  }
  grow(lean.clone(), new THREE.Vector3((r() - 0.5) * 0.2, 1, (r() - 0.5) * 0.2).normalize(), 2.4, 0.17, maxDepth); // leader

  let cx = 0, cy = 0, cz = 0;
  for (const t of tips) {
    cx += t.x;
    cy += t.y;
    cz += t.z;
  }
  cx /= tips.length;
  cy /= tips.length;
  cz /= tips.length;
  let rad = 0;
  for (const t of tips) rad = Math.max(rad, Math.hypot(t.x - cx, (t.y - cy) * 1.2, t.z - cz));

  let crown: THREE.BufferGeometry | null = null, crownFar: THREE.BufferGeometry | null = null, hz: THREE.BufferGeometry | null = null;
  if (pal) {
    // Canopy: leaf clumps on the crown shell + a few inside, coloured shadow -> light by height and facing.
    const near = new Kit(), farK = new Kit();
    const cs = new THREE.Color(pal[0]), cm = new THREE.Color(pal[1]), cl = new THREE.Color(pal[2]), c = new THREE.Color();
    const R = rad * 0.95 + 0.9, Ry = R * 0.78;
    const ccy = cy + 0.3;
    const n = 14 + Math.floor(r() * 5);
    for (let i = 0; i < n; i++) {
      // fibonacci-ish shell points, upper hemisphere weighted
      const u = (i + r() * 0.6) / n, phi = i * 2.39996 + r() * 0.4;
      const y = 1 - u * 1.45; // 1 .. -0.45
      const rr = Math.sqrt(Math.max(0, 1 - y * y));
      const px = cx + Math.cos(phi) * rr * R * 0.78, py = ccy + y * Ry * 0.8, pz = cz + Math.sin(phi) * rr * R * 0.78;
      const s = 1.15 + r() * 0.65 + (1 - Math.abs(y)) * 0.25;
      const t = THREE.MathUtils.clamp(0.5 + y * 0.45 + (r() - 0.5) * 0.3, 0, 1);
      c.copy(cs).lerp(cm, Math.min(1, t * 1.6)).lerp(cl, Math.max(0, t - 0.55) * 1.6);
      near.sphere(s, px, py, pz, c, 1, 1, 0.82, 1);
      if (i % 2 === 0) farK.sphere(s * 1.25, px, py, pz, c, 0, 1, 0.85, 1);
    }
    // core so you never see through the middle
    c.copy(cs).lerp(cm, 0.4);
    near.sphere(R * 0.75, cx, ccy, cz, c, 1, 1, 0.8, 1);
    farK.sphere(R * 0.82, cx, ccy, cz, c, 1, 1, 0.82, 1);
    crown = near.build();
    crownFar = farK.build();
    // soft painterly shading: bend normals toward the crown's sphere so clumps read as one mass
    for (const g of [crown, crownFar]) {
      const p = g.getAttribute("position") as THREE.BufferAttribute, nn = g.getAttribute("normal") as THREE.BufferAttribute;
      const v = new THREE.Vector3(), o = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) {
        v.set(p.getX(i) - cx, (p.getY(i) - ccy) * 1.2, p.getZ(i) - cz).normalize();
        o.set(nn.getX(i), nn.getY(i), nn.getZ(i)).lerp(v, 0.65).normalize();
        nn.setXYZ(i, o.x, o.y, o.z);
      }
    }
  } else {
    // Winter twig haze: soft ellipsoids around the tips, drawn with a fresnel fade so there is no hard outline.
    haze.sphere(rad * 0.95, cx, cy - 0.2, cz, 0x8a7468, 2, 1, 0.82, 1);
    for (let k = 0; k < 4; k++) {
      const t = tips[Math.floor(r() * tips.length)];
      haze.sphere(rad * 0.5, (t.x + cx) / 2, (t.y + cy) / 2, (t.z + cz) / 2, 0x8c766a, 1);
    }
    hz = haze.build();
  }
  const farG = far.build(), woodG = wood.build();
  if (leafy) {
    // in leaf the fine twigs are hidden by the canopy: one coarse skeleton at every distance
    woodG.dispose();
    return { wood: farG, far: null, haze: hz, crown, crownFar };
  }
  return { wood: woodG, far: farG, haze: hz, crown, crownFar };
}

function conifer(seed: number): THREE.BufferGeometry {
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
  return k.build();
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

export function createTrees(trees: Tree[], terrain: Terrain, quality: string): Trees {
  const group = new THREE.Group();
  group.name = "trees";
  const season = currentSeason();
  const NEAR = quality === "low" ? 70 : quality === "medium" ? 110 : 150; // full detail inside this radius
  const R = quality === "low" ? 240 : quality === "medium" ? 380 : quality === "high" ? 520 : 700;
  const leafy = season !== "winter";
  const pals = season === "fall" ? FALL : season === "spring" ? SPRING : GREEN;
  const N_DEC = leafy ? Math.max(6, pals.length * 2) : 6, N_CON = 3;
  const dec = Array.from({ length: N_DEC }, (_, i) => deciduous(i + 1, season, leafy ? pals[i % pals.length] : null));
  const cons = Array.from({ length: N_CON }, (_, i) => conifer(i + 1));

  const woodMat = addSnow(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, envMapIntensity: 0.4 }), 0.75, "treewood2");
  const crownMat = addSway(addSnow(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), 0.9, "treecrown"), 0.12, "sway");
  const hazeMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, transparent: true, opacity: 0.5, depthWrite: false });
  // twig haze: only a soft fuzz at distance, fading toward the silhouette so it never reads as a glass ball
  hazeMat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace(
      "#include <alphatest_fragment>",
      `{
  float facing = abs(dot(normalize(vNormal), normalize(vViewPosition)));
  diffuseColor.a *= smoothstep(16.0, 60.0, length(vViewPosition)) * pow(facing, 2.0) * 0.55;
}
#include <alphatest_fragment>`,
    );
  };
  hazeMat.customProgramCacheKey = () => "treehaze2";
  const conMat = addSway(addSnow(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true }), 1, "treecon2"), 0.05, "sway");

  type Inst = { x: number; y: number; z: number; s: number; sy: number; ry: number };
  const decI: Inst[][] = dec.map(() => []), conI: Inst[][] = cons.map(() => []);
  const rr = rng(4242);
  for (const t of trees) {
    const s = t.h / REF_H;
    const inst: Inst = { x: t.x, y: terrain.at(t.x, t.z) - 0.05, z: t.z, s: s * (0.9 + rr() * 0.2), sy: s, ry: rr() * Math.PI * 2 };
    if (t.kind === "conifer") conI[Math.floor(rr() * N_CON)].push(inst);
    else decI[Math.floor(rr() * N_DEC)].push(inst);
  }

  // band: 0 = everywhere, 1 = near only, 2 = far only
  const meshes: { mesh: THREE.InstancedMesh; list: Inst[]; band: number }[] = [];
  const mk = (geo: THREE.BufferGeometry | null, mat: THREE.Material, list: Inst[], shadow: boolean, band = 0) => {
    if (!geo || !list.length) return;
    const m = new THREE.InstancedMesh(geo, mat, list.length);
    m.castShadow = shadow;
    m.receiveShadow = true;
    m.frustumCulled = false;
    m.count = 0;
    group.add(m);
    meshes.push({ mesh: m, list, band });
  };
  dec.forEach((v, i) => {
    mk(v.wood, woodMat, decI[i], true, v.far ? 1 : 0);
    mk(v.far, woodMat, decI[i], false, 2);
    if (v.haze) mk(v.haze, hazeMat, decI[i], false);
    mk(v.crown, crownMat, decI[i], true, 1);
    mk(v.crownFar, crownMat, decI[i], false, 2);
  });
  cons.forEach((g, i) => mk(g, conMat, conI[i], true));
  for (const m of meshes) if (m.mesh.material === hazeMat) m.mesh.renderOrder = 2;

  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _y = new THREE.Vector3(0, 1, 0);
  let lastX = Infinity, lastZ = Infinity;
  const rebuild = (fx: number, fz: number) => {
    const r2 = R * R, n2 = NEAR * NEAR;
    for (const { mesh, list, band } of meshes) {
      let n = 0;
      for (const t of list) {
        const dx = t.x - fx, dz = t.z - fz, d2 = dx * dx + dz * dz;
        if (d2 > r2 || (band === 1 && d2 > n2) || (band === 2 && d2 <= n2)) continue;
        _p.set(t.x, t.y, t.z);
        _q.setFromAxisAngle(_y, t.ry);
        _s.set(t.s, t.sy, t.s);
        _m.compose(_p, _q, _s);
        mesh.setMatrixAt(n++, _m);
      }
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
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
      for (const v of dec) {
        v.wood.dispose();
        v.far?.dispose();
        v.haze?.dispose();
        v.crown?.dispose();
        v.crownFar?.dispose();
      }
      for (const g of cons) g.dispose();
      woodMat.dispose();
      crownMat.dispose();
      hazeMat.dispose();
      conMat.dispose();
    },
  };
}
