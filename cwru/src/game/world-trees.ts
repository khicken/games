// Trees: December campus. Mostly bare deciduous trees (trunk + branch skeleton + a faint twig haze), a few
// oaks still holding brown leaves, and evergreen conifers. Several variants per species, all instanced.
// Only trees within a quality radius of the focus are drawn; the instance lists are rebuilt as the focus moves.

import * as THREE from "three";
import type { Tree } from "./contracts";
import { addSnow } from "./render-env";
import { Kit } from "./world-kit";
import { rng, type Terrain } from "./world-geom";

export interface Trees {
  group: THREE.Group;
  update(focus: THREE.Vector3): void;
  dispose(): void;
}

const REF_H = 10; // variants are modelled 10 m tall and scaled per instance

function bareTree(seed: number, leaves: boolean): { wood: THREE.BufferGeometry; far: THREE.BufferGeometry; haze: THREE.BufferGeometry; leaf: THREE.BufferGeometry | null } {
  const r = rng(seed * 7919 + 13);
  const wood = new Kit(), far = new Kit(), haze = new Kit(), leaf = new Kit();
  const bark = new THREE.Color().setHSL(0.07 + r() * 0.03, 0.18 + r() * 0.1, 0.2 + r() * 0.06);
  const trunkTop = 3.2 + r() * 1.4;
  const lean = new THREE.Vector3((r() - 0.5) * 0.5, trunkTop, (r() - 0.5) * 0.5);
  wood.limb(new THREE.Vector3(0, -0.3, 0), lean, 0.32, 0.2, 7, bark);
  far.limb(new THREE.Vector3(0, -0.3, 0), lean, 0.32, 0.2, 5, bark);
  // root flare
  wood.cyl(0.2, 0.42, 0.5, 7, 0, -0.2, 0, bark);
  const tips: THREE.Vector3[] = [];
  const grow = (from: THREE.Vector3, dir: THREE.Vector3, len: number, rad: number, depth: number) => {
    const to = from.clone().addScaledVector(dir, len);
    wood.limb(from, to, rad, rad * 0.55, depth > 1 ? 5 : depth === 1 ? 4 : 3, bark);
    // far LOD keeps only the main and secondary limbs, thickened a little so the silhouette survives
    if (depth >= 1) far.limb(from, to, rad * 1.15, rad * 0.7, 3, bark);
    if (depth === 0) {
      tips.push(to);
      return;
    }
    const kids = depth === 2 ? 3 : 2 + (r() < 0.5 ? 1 : 0);
    for (let k = 0; k < kids; k++) {
      const a = r() * Math.PI * 2;
      const nd = dir.clone().multiplyScalar(1.2).add(new THREE.Vector3(Math.cos(a) * 0.7, 0.35 + r() * 0.4, Math.sin(a) * 0.7)).normalize();
      grow(to, nd, len * (0.55 + r() * 0.2), rad * 0.55, depth - 1);
    }
  };
  const mains = 4 + Math.floor(r() * 3);
  for (let k = 0; k < mains; k++) {
    const a = (k / mains) * Math.PI * 2 + r() * 0.6;
    const up = 0.9 + r() * 0.7;
    const dir = new THREE.Vector3(Math.cos(a), up, Math.sin(a)).normalize();
    const from = new THREE.Vector3(0, trunkTop * (0.72 + r() * 0.28), 0).lerp(lean, 0.8);
    grow(from, dir, 2.4 + r() * 1.2, 0.15, 2);
  }
  // leader
  grow(lean.clone(), new THREE.Vector3((r() - 0.5) * 0.2, 1, (r() - 0.5) * 0.2).normalize(), 2.6, 0.16, 2);
  // twig haze: a few lumpy ellipsoids around the branch tips read as fine twigs at distance
  let cx = 0, cy = 0, cz = 0;
  for (const t of tips) { cx += t.x; cy += t.y; cz += t.z; }
  cx /= tips.length; cy /= tips.length; cz /= tips.length;
  let rad = 0;
  for (const t of tips) rad = Math.max(rad, Math.hypot(t.x - cx, (t.y - cy) * 1.2, t.z - cz));
  haze.sphere(rad * 0.9, cx, cy - 0.3, cz, 0x7d736c, 1, 1, 0.8, 1);
  for (let k = 0; k < 3; k++) {
    const t = tips[Math.floor(r() * tips.length)];
    haze.sphere(rad * 0.45, (t.x + cx) / 2, (t.y + cy) / 2, (t.z + cz) / 2, 0x83786f, 0);
  }
  if (leaves) {
    for (const t of tips) {
      if (r() < 0.45) continue;
      // marcescent oak/beech leaves: dry tan-brown clumps hanging on through winter
      const c = new THREE.Color().setHSL(0.07 + r() * 0.03, 0.3, 0.22 + r() * 0.07);
      leaf.sphere(0.4 + r() * 0.25, t.x, t.y - 0.1, t.z, c, 1, 1, 0.75, 1);
    }
  }
  return { wood: wood.build(), far: far.build(), haze: haze.build(), leaf: leaves ? leaf.build() : null };
}

function conifer(seed: number): THREE.BufferGeometry {
  const r = rng(seed * 104729 + 7);
  const k = new Kit();
  const bark = 0x4a3426;
  k.cyl(0.18, 0.26, 2.2, 6, 0, -0.2, 0, bark);
  const tiers = 4 + Math.floor(r() * 2);
  const slim = 0.78 + r() * 0.25;
  for (let t = 0; t < tiers; t++) {
    const f = t / tiers;
    const c = new THREE.Color().setHSL(0.33 + r() * 0.05, 0.35 + r() * 0.15, 0.17 + r() * 0.05 + f * 0.03);
    const rr = (3.0 - f * 2.4) * slim, h = 3.2 - f * 0.9;
    k.cone(rr, h, 8, (r() - 0.5) * 0.1, 1.4 + f * 6.2, (r() - 0.5) * 0.1, c);
  }
  return k.build();
}

export function createTrees(trees: Tree[], terrain: Terrain, quality: string): Trees {
  const group = new THREE.Group();
  group.name = "trees";
  const NEAR = quality === "low" ? 80 : quality === "medium" ? 120 : 160; // full branch detail inside this radius
  const R = quality === "low" ? 220 : quality === "medium" ? 340 : quality === "high" ? 480 : 650;
  const N_BARE = 6, N_CON = 3;
  const bare = Array.from({ length: N_BARE }, (_, i) => bareTree(i + 1, i >= 4));
  const cons = Array.from({ length: N_CON }, (_, i) => conifer(i + 1));

  const woodMat = addSnow(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), 0.6, "treewood");
  const hazeMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, transparent: true, opacity: 0.24, depthWrite: false });
  // the haze only reads as twigs from a distance; up close it would be a translucent blob, so fade it out
  hazeMat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace("#include <alphatest_fragment>", "diffuseColor.a *= smoothstep(14.0, 60.0, length(vViewPosition));\n#include <alphatest_fragment>");
  };
  hazeMat.customProgramCacheKey = () => "treehaze";
  const leafMat = addSnow(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), 0.8, "treeleaf");
  const conMat = addSnow(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true }), 1, "treecon");

  // assign variants + transforms once
  type Inst = { x: number; y: number; z: number; s: number; sy: number; ry: number; v: number };
  const bareI: Inst[][] = bare.map(() => []), conI: Inst[][] = cons.map(() => []);
  const rr = rng(4242);
  for (const t of trees) {
    const s = t.h / REF_H;
    const inst: Inst = { x: t.x, y: terrain.at(t.x, t.z) - 0.05, z: t.z, s: s * (0.9 + rr() * 0.2), sy: s, ry: rr() * Math.PI * 2, v: 0 };
    if (t.kind === "conifer") conI[Math.floor(rr() * N_CON)].push(inst);
    else {
      // ~12% keep brown leaves (oaks, beeches)
      const v = rr() < 0.12 ? 4 + Math.floor(rr() * 2) : Math.floor(rr() * 4);
      bareI[v].push(inst);
    }
  }

  // band: 0 = everywhere, 1 = near only, 2 = far only
  const meshes: { mesh: THREE.InstancedMesh; list: Inst[]; band: number }[] = [];
  const mk = (geo: THREE.BufferGeometry, mat: THREE.Material, list: Inst[], shadow: boolean, band = 0) => {
    if (!list.length) return;
    const m = new THREE.InstancedMesh(geo, mat, list.length);
    m.castShadow = shadow;
    m.receiveShadow = true;
    m.frustumCulled = false;
    m.count = 0;
    group.add(m);
    meshes.push({ mesh: m, list, band });
  };
  bare.forEach((b, i) => {
    mk(b.wood, woodMat, bareI[i], true, 1);
    mk(b.far, woodMat, bareI[i], false, 2);
    mk(b.haze, hazeMat, bareI[i], false);
    if (b.leaf) mk(b.leaf, leafMat, bareI[i], true);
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
      if ((focus.x - lastX) ** 2 + (focus.z - lastZ) ** 2 < 30 * 30) return;
      lastX = focus.x;
      lastZ = focus.z;
      rebuild(focus.x, focus.z);
    },
    dispose() {
      for (const { mesh } of meshes) mesh.dispose();
      for (const b of bare) {
        b.wood.dispose();
        b.far.dispose();
        b.haze.dispose();
        b.leaf?.dispose();
      }
      for (const g of cons) g.dispose();
      woodMat.dispose();
      hazeMat.dispose();
      leafMat.dispose();
      conMat.dispose();
    },
  };
}
