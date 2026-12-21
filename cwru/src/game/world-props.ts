// Street furniture: benches, Victorian lamp posts (glowing heads, halo sprites and light pools at night),
// bike racks, bins, HealthLine stations, fountains, statues, signs, picnic tables. One InstancedMesh per kind,
// culled to a radius around the focus like the trees.

import * as THREE from "three";
import type { Collider, Prop } from "./contracts";
import { addSnow, ENV } from "./render-env";
import { addLampLight, lampsOn } from "./render-lamps";
import { lampGeos, lampSpec, type LampSpec } from "./details-lamps";
import { RACK_SITES } from "./life-rack-sites";
import { Kit } from "./world-kit";
import type { Terrain } from "./world-geom";
import { CAMPUS } from "./data/campus";
import { STREET } from "./data/campus-street";
import { createArt } from "./world-art";
import { createStreet } from "./world-street";

export interface Props {
  group: THREE.Group;
  colliders: Collider[];
  update(focus: THREE.Vector3): void;
  dispose(): void;
}

const IRON = 0x1e2224, WOOD = 0x8a5a36, STONE = 0xb8ad98, BRONZE = 0x4d5a3e;

function benchGeo() {
  const k = new Kit();
  for (let i = 0; i < 3; i++) k.box(1.8, 0.04, 0.12, 0, 0.45, -0.18 + i * 0.14, WOOD);
  for (let i = 0; i < 2; i++) k.box(1.8, 0.11, 0.035, 0, 0.62 + i * 0.16, 0.2 + i * 0.03, WOOD, 0, -0.18);
  for (const x of [-0.78, 0.78]) {
    k.box(0.05, 0.45, 0.05, x, 0.225, -0.22, IRON);
    k.box(0.05, 0.85, 0.05, x, 0.42, 0.2, IRON, 0, -0.18);
    k.box(0.05, 0.05, 0.5, x, 0.42, -0.02, IRON);
    k.box(0.05, 0.05, 0.42, x, 0.66, -0.02, IRON);
  }
  return k.build();
}

function bikerackGeo() {
  // galvanised inverted-U hoops on two rails
  const k = new Kit(), G = 0x8a9096;
  for (let i = 0; i < 4; i++) {
    const x = -1.2 + i * 0.8, P = [[-0.3, 0], [-0.3, 0.62], [-0.24, 0.76], [-0.1, 0.84], [0.1, 0.84], [0.24, 0.76], [0.3, 0.62], [0.3, 0]];
    for (let j = 1; j < P.length; j++) k.limb(new THREE.Vector3(x, P[j - 1][1], P[j - 1][0]), new THREE.Vector3(x, P[j][1], P[j][0]), 0.026, 0.026, 6, G);
  }
  for (const z of [-0.3, 0.3]) k.box(2.6, 0.025, 0.06, 0, 0.012, z, 0x6f757b);
  return k.build();
}

function binGeo() {
  // black twin station, trash and recycling side by side under one hood, blue lid ring on the recycling side
  const k = new Kit(), B = 0x1d1f21;
  for (const x of [-0.31, 0.31]) {
    k.box(0.58, 0.9, 0.56, x, 0.5, 0, B);
    for (let i = -3; i <= 3; i++) k.box(0.05, 0.74, 0.012, x + i * 0.075, 0.48, -0.284, 0x2c2f32);
    k.box(0.6, 0.06, 0.6, x, 0.97, 0, 0x111213);
    k.cyl(0.12, 0.12, 0.02, 12, x, 1.0, 0, x > 0 ? 0x1d5fae : 0x3a3d40);
    k.cyl(0.085, 0.085, 0.03, 12, x, 1.0, 0, 0x050505);
    k.box(0.3, 0.09, 0.01, x, 0.85, -0.288, x > 0 ? 0x2a6fc0 : 0x6d7276);
    for (const z of [-0.22, 0.22]) k.box(0.06, 0.06, 0.06, x, 0.03, z, B);
  }
  return k.build();
}

function busstopGeo() {
  // HealthLine-style station: raised platform, glass shelter, curved steel canopy, totem sign
  const k = new Kit();
  k.box(14, 0.28, 3.2, 0, 0.14, 0, 0xa8a49c);
  k.box(14, 0.06, 0.35, 0, 0.29, -1.45, 0xe4c645); // tactile strip at the edge
  for (const x of [-3, 3]) for (const z of [-0.9, 0.9]) k.box(0.1, 2.9, 0.1, x, 1.73, z, 0xb7bcc0);
  for (let i = 0; i < 5; i++) {
    const a = -0.25 + i * 0.12;
    k.box(7, 0.08, 0.55, 0, 3.2 + Math.sin(a) * 0.6, Math.sin(a + 0.25) * 2.2 - 0.3, 0xc9ced2, 0, a);
  }
  k.box(6.2, 2.1, 0.05, 0, 1.4, 1.0, 0x8fb3c4); // glass back wall
  k.box(5.6, 0.08, 0.4, 0, 0.75, 0.75, WOOD); // bench
  k.box(0.22, 3.2, 0.22, 5.4, 1.88, 0.6, 0x3b3f45); // totem
  k.box(0.26, 0.9, 0.5, 5.4, 3.1, 0.6, 0x6b2f86); // purple HealthLine panel
  return k.build();
}

function fountainGeo() {
  const k = new Kit();
  k.cyl(3.1, 3.2, 0.55, 20, 0, 0, 0, STONE);
  k.cyl(2.75, 2.75, 0.02, 20, 0, 0.47, 0, 0x2b4d5a); // water
  k.cyl(0.35, 0.5, 1.2, 10, 0, 0.4, 0, STONE);
  k.cyl(1.0, 0.4, 0.25, 12, 0, 1.55, 0, STONE);
  k.cyl(0.15, 0.2, 0.6, 8, 0, 1.75, 0, STONE);
  return k.build();
}

function statueGeo() {
  const k = new Kit();
  k.box(1.3, 1.5, 1.3, 0, 0.75, 0, STONE);
  k.box(1.5, 0.15, 1.5, 0, 1.55, 0, STONE);
  // seated, chin on hand: a nod to The Thinker by the art museum
  k.box(0.7, 0.45, 0.8, 0, 1.85, 0, BRONZE);
  k.box(0.55, 0.85, 0.4, 0, 2.45, 0.12, BRONZE, 0, 0.25);
  k.sphere(0.2, 0, 3.05, -0.12, BRONZE, 1);
  k.box(0.12, 0.6, 0.12, 0.12, 2.55, -0.25, BRONZE, 0, 0.4);
  return k.build();
}

function signGeo() {
  const k = new Kit();
  k.box(0.1, 2.2, 0.1, 0, 1.1, 0, 0x2d3236);
  k.box(1.4, 0.7, 0.06, 0, 2.1, 0, 0x0a304e);
  k.box(1.3, 0.08, 0.07, 0, 2.3, 0, 0xffffff);
  return k.build();
}

function tableGeo() {
  const k = new Kit();
  k.box(1.8, 0.06, 0.8, 0, 0.75, 0, WOOD);
  for (const z of [-0.65, 0.65]) k.box(1.8, 0.05, 0.3, 0, 0.45, z, WOOD);
  for (const x of [-0.7, 0.7]) {
    k.box(0.08, 0.9, 0.08, x, 0.4, 0.3, WOOD, 0.5);
    k.box(0.08, 0.9, 0.08, x, 0.4, -0.3, WOOD, -0.5);
  }
  return k.build();
}

// Footprints for colliders (local, before yaw): half sizes x, z and height.
const FOOT: Record<Prop["kind"], [number, number, number]> = {
  bench: [0.9, 0.3, 0.5],
  lamp: [0.15, 0.15, 4.6],
  bikerack: [1.3, 0.35, 0.85],
  bin: [0.6, 0.3, 1.0],
  statue: [0.7, 0.7, 3.2],
  busstop: [3.1, 1.05, 3.3],
  fountain: [2.9, 2.9, 0.55],
  sign: [0.12, 0.12, 2.4],
  table: [0.9, 0.8, 0.8],
};

function glowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, "rgba(255,255,255,1)");
  gr.addColorStop(0.25, "rgba(255,255,255,0.45)");
  gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  return t;
}

export function* createProps(props: Prop[], terrain: Terrain, quality: string, paved: (x: number, z: number) => number = () => NaN): Generator<void, Props, void> {
  const group = new THREE.Group();
  group.name = "props";
  const R = (globalThis as { __cwruKeepGeo?: boolean }).__cwruKeepGeo ? 1e9 : quality === "low" ? 160 : quality === "medium" ? 240 : quality === "high" ? 340 : 450;
  const geos: Partial<Record<Prop["kind"], THREE.BufferGeometry>> = {
    bench: benchGeo(),
    bikerack: bikerackGeo(),
    bin: binGeo(),
    busstop: busstopGeo(),
    fountain: fountainGeo(),
    statue: statueGeo(),
    sign: signGeo(),
    table: tableGeo(),
  };
  const lampTypes = lampGeos();
  const mat = addSnow(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.1 }), 0.7, "props");
  const glassMat = new THREE.MeshStandardMaterial({ color: 0xfff1d6, emissive: 0xffc982, emissiveIntensity: 0, roughness: 0.2 });

  type Inst = { x: number; y: number; z: number; yaw: number };
  const lists = new Map<Prop["kind"], Inst[]>();
  const colliders: Collider[] = [];
  // The real campus also gets its public art (world-art.ts, which replaces the generic statue) and street furniture
  // (world-street.ts). Test maps with their own data keep the plain props.
  const real = props === CAMPUS.props;
  const art = real ? createArt(STREET, terrain) : null;
  yield;
  const street = real ? yield* createStreet(STREET, terrain, quality) : null;
  for (const x of [art, street]) if (x) {
    group.add(x.group);
    colliders.push(...x.colliders);
  }
  yield;
  for (const p of props) {
    if (art && (p.kind === "statue" || p.kind === "busstop")) continue; // art has statues, details.ts the bus shelters
    if (real && p.kind === "fountain" && Math.hypot(p.x + 51.7, p.z - 21.3) < 1) continue; // the Michelson-Morley pillar: landmarks-quad-more.ts
    // (racks with bikes to ride in them: life-racks.ts)
    if (real && p.kind === "bikerack" && RACK_SITES.some((s) => s.kind === "bike" && Math.hypot(s.x - p.x, s.z - p.z) < 6)) continue;
    let y = terrain.at(p.x, p.z);
    if (p.kind === "bikerack" && paved(p.x, p.z) > y) y = paved(p.x, p.z);
    const yaw = p.yaw ?? 0;
    (lists.get(p.kind) || lists.set(p.kind, []).get(p.kind)!).push({ x: p.x, y, z: p.z, yaw });
    const [hx, hz, h] = FOOT[p.kind];
    if (p.kind === "fountain") {
      // a basin you can wade in (world.ts swimAt): rim walls, a floor at 0.12, the pillar in the middle
      const r = 2.95, t = 0.32;
      for (const [x0, x1, z0, z1] of [[-r, r, -r, -r + t], [-r, r, r - t, r], [-r, -r + t, -r, r], [r - t, r, -r, r]])
        colliders.push({ minX: p.x + x0, minY: y - 0.2, minZ: p.z + z0, maxX: p.x + x1, maxY: y + h, maxZ: p.z + z1 });
      colliders.push({ minX: p.x - r, minY: y - 0.2, minZ: p.z - r, maxX: p.x + r, maxY: y + 0.12, maxZ: p.z + r });
      colliders.push({ minX: p.x - 0.5, minY: y, minZ: p.z - 0.5, maxX: p.x + 0.5, maxY: y + 1.9, maxZ: p.z + 0.5 });
      continue;
    }
    const c = Math.abs(Math.cos(yaw)), s = Math.abs(Math.sin(yaw));
    const ex = hx * c + hz * s, ez = hx * s + hz * c;
    colliders.push({ minX: p.x - ex, minY: y - 0.2, minZ: p.z - ez, maxX: p.x + ex, maxY: y + h, maxZ: p.z + ez });
  }

  const meshes: { mesh: THREE.InstancedMesh; list: Inst[] }[] = [];
  for (const [kind, list] of lists) {
    if (kind === "lamp") continue;
    const g = geos[kind];
    if (!g) continue;
    const m = new THREE.InstancedMesh(g, mat, list.length);
    m.castShadow = kind !== "bin";
    m.receiveShadow = true;
    m.frustumCulled = false;
    m.count = 0;
    group.add(m);
    meshes.push({ mesh: m, list });
  }

  // lamp posts, one shape per kind of place (details-lamps.ts)
  const specs = (lists.get("lamp") || []).map((l) => ({ l, s: real ? lampSpec(l.x, l.z, l.yaw) : ({ kind: 0, yaw: l.yaw, heads: [[0, 4.1, 0]] } satisfies LampSpec as LampSpec) }));
  lampTypes.forEach((t, i) => {
    const list = specs.filter((q) => q.s.kind === i).map((q) => ({ ...q.l, yaw: q.s.yaw }));
    if (!list.length) return;
    for (const [g, mt] of [[t.post, mat], [t.glass, glassMat]] as const) {
      const im = new THREE.InstancedMesh(g, mt, list.length);
      im.castShadow = mt === mat;
      im.receiveShadow = mt === mat;
      im.frustumCulled = false;
      im.count = 0;
      group.add(im);
      meshes.push({ mesh: im, list });
    }
  });

  // Night: halo sprites at lamp heads (one Points draw); the light itself goes into the lamp map (render-lamps.ts).
  // Acorn lanterns are amber; the rebuilt quad's disc heads are white LED at the same height; street lights hang over
  // the road, higher, whiter and wider.
  for (const { l, s } of specs)
    for (const [hx, hy, hz] of s.heads) {
      const x = l.x + hx, z = l.z + hz;
      if (s.kind === 0) addLampLight({ x, z, ch: 0, e: 3.6, h: hy + 0.4, r: 18 });
      else if (s.kind === 1) addLampLight({ x, z, ch: 1, e: 2.9, h: hy + 0.4, r: 18 });
      else addLampLight({ x, z, ch: 1, e: 2.5, h: hy, r: 28 });
    }
  const glowTex = glowTexture();
  const haloGeo = new THREE.BufferGeometry();
  haloGeo.setAttribute("position", new THREE.Float32BufferAttribute(specs.flatMap(({ l, s }) => s.heads.flatMap((h) => [l.x + h[0], l.y + h[1], l.z + h[2]])), 3));
  const haloMat = new THREE.PointsMaterial({ map: glowTex, color: 0xffc27a, size: 2.4, sizeAttenuation: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: true });
  const halos = new THREE.Points(haloGeo, haloMat);
  halos.frustumCulled = false;
  halos.renderOrder = 5;
  group.add(halos);

  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _y = new THREE.Vector3(0, 1, 0);
  let lastX = Infinity, lastZ = Infinity;
  const rebuild = (fx: number, fz: number) => {
    const r2 = R * R;
    for (const { mesh, list } of meshes) {
      let n = 0;
      for (const t of list) {
        if ((t.x - fx) ** 2 + (t.z - fz) ** 2 > r2) continue;
        _p.set(t.x, t.y, t.z);
        _q.setFromAxisAngle(_y, t.yaw);
        _s.set(1, 1, 1);
        _m.compose(_p, _q, _s);
        mesh.setMatrixAt(n++, _m);
      }
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
    }
  };

  return {
    group,
    colliders,
    update(focus) {
      const on = lampsOn(ENV.night.value);
      // lamp globe bright enough to bloom a little, in a soft halo, like a real 70 W campus lantern
      glassMat.emissiveIntensity = 0.05 + on * 1.8;
      haloMat.opacity = on * 0.26;
      halos.visible = on > 0.02;
      street?.update(focus);
      if ((focus.x - lastX) ** 2 + (focus.z - lastZ) ** 2 < 25 * 25) return;
      lastX = focus.x;
      lastZ = focus.z;
      rebuild(focus.x, focus.z);
    },
    dispose() {
      for (const { mesh } of meshes) mesh.dispose();
      for (const g of Object.values(geos)) g?.dispose();
      for (const g of lampTypes) g.post.dispose(), g.glass.dispose();
      mat.dispose();
      glassMat.dispose();
      haloGeo.dispose();
      haloMat.dispose();
      glowTex.dispose();
      art?.dispose();
      street?.dispose();
    },
  };
}
