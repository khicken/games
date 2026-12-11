// Trees by season (real Cleveland calendar, or ?season= to preview).
// Positions, crown sizes and heights come from the campus data (OSM trees + crowns fitted to the county LiDAR canopy
// and NAIP imagery, see scripts/build-campus.mjs). Each tree has a species family that sets its silhouette:
//   round (maple, linden), broad (oak, London plane), vase (elm), airy umbrella (honeylocust), column (ginkgo),
//   low ornamentals (crabapple, pear, redbud, magnolia), pyramidal spruce, tall open pine.
//
// A broadleaf is grown once per variant by space colonization: branches reach for points scattered in the family's
// crown envelope, which gives real forking limbs. Big limbs are tapered tubes; the fine end of every branch is an
// alpha-tested card cut from one canvas atlas (world-trees-tex.ts): bare twig sprays in winter, leaf clusters in
// leaf. Leaf normals point out from the crown so a tree shades as one soft mass. Evergreens are bough cards.
//
// LOD: inside NEAR a tree is one InstancedMesh per variant (wood + cards merged). Beyond it every tree on campus is
// one draw call: a 4-triangle impostor (a billboard plus a level top card for views from above) whose picture is
// drawn from the same cards and limbs, so the silhouette does not change at the switch.

import * as THREE from "three";
import type { Tree, TreeSpecies } from "./contracts";
import { addSnow, currentSeason, ENV, type Season } from "./render-env";
import { rng, type Terrain } from "./world-geom";
import { atlasTexture, cellUV, impostorTexture, IMP, type CardSpec, type Cell, type TubeSpec } from "./world-trees-tex";

export interface Trees {
  group: THREE.Group;
  update(focus: THREE.Vector3): void;
  dispose(): void;
}

const REF_H = 10; // variants are modelled 10 m tall and scaled per instance

type Broad = "round" | "broad" | "vase" | "airy" | "column" | "orn";
type Shape = Broad | "spruce" | "pine";
const SHAPE_OF: Record<TreeSpecies, Shape> = {
  maple: "round",
  linden: "round",
  oak: "broad",
  plane: "broad",
  elm: "vase",
  honeylocust: "airy",
  ginkgo: "column",
  ornamental: "orn",
  spruce: "spruce",
  pine: "pine",
};
const VARIANTS: Record<Shape, number> = { round: 3, broad: 2, vase: 2, airy: 1, column: 1, orn: 2, spruce: 2, pine: 1 };

// needles (sRGB): Norway spruce green with the odd blue spruce, softer grey-green pine
const EVER = { spruce: [0x4a6546, 0x43603f, 0x4d6748, 0x5d7876], pine: [0x5a7050, 0x526a4a] };

// Per-species colors (sRGB hex). Crown cards carry a neutral light ramp (shadow .. sunlit) that these tint.
const SUMMER: Record<TreeSpecies, number[]> = {
  maple: [0x4c8a32, 0x4f8f36, 0x5a9638],
  oak: [0x3f7432, 0x46793a, 0x3c6e30],
  linden: [0x4a8a38, 0x52903a],
  plane: [0x5a8c3a, 0x62923e],
  elm: [0x4e8636, 0x568c3a],
  honeylocust: [0x76a43e, 0x80aa44],
  ginkgo: [0x6aa040, 0x72a646],
  ornamental: [0x4a8436, 0x528a38],
  spruce: EVER.spruce,
  pine: EVER.pine,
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
  spruce: EVER.spruce,
  pine: EVER.pine,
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
  spruce: EVER.spruce,
  pine: EVER.pine,
};
const BARK: Record<TreeSpecies, number> = {
  maple: 0x5a5048,
  oak: 0x463c34,
  linden: 0x544a40,
  plane: 0x857d6c, // mottled cream / grey
  elm: 0x4e463e,
  honeylocust: 0x3e342e,
  ginkgo: 0x5c544a,
  ornamental: 0x50443c,
  spruce: 0x4a3a30,
  pine: 0x5e4334,
};

type BroadP = {
  r0: number; // trunk radius at the base
  fork: number; // height where the trunk first divides
  leader: number; // extra trunk grown on up the middle before limbs start to spread
  env: (y: number) => number; // crown radius at height y (0: none)
  n: number; // attraction points
  up: number; // how hard twigs turn upward
  leafSize: number;
  leaves: number; // cards per twig end
  cells: Cell[];
};
const ellipse = (cy: number, ry: number, R: number) => (y: number) => {
  const t = (y - cy) / ry;
  return Math.abs(t) >= 1 ? 0 : R * Math.sqrt(1 - t * t);
};
const vaseEnv = (y0: number, R: number, knee: number, base: number) => (y: number) => {
  const s = (y - y0) / (10 - y0);
  if (s <= 0 || s >= 1) return 0;
  return s < knee ? R * (base + (1 - base) * (s / knee)) : R * Math.sqrt(1 - ((s - knee) / (1 - knee)) ** 2);
};
const BROAD: Record<Broad, BroadP> = {
  round: { r0: 0.25, fork: 2.5, leader: 1.8, env: ellipse(6.2, 3.8, 3.9), n: 150, up: 0.16, leafSize: 1.8, leaves: 2.8, cells: ["leafA", "leafB"] },
  broad: { r0: 0.3, fork: 2.2, leader: 0.8, env: ellipse(5.8, 3.9, 5.2), n: 160, up: 0.06, leafSize: 2.05, leaves: 2.8, cells: ["leafB", "leafA"] },
  vase: { r0: 0.28, fork: 2.3, leader: 0, env: vaseEnv(2.5, 4.9, 0.7, 0.2), n: 150, up: 0.2, leafSize: 1.95, leaves: 2.4, cells: ["leafA"] },
  airy: { r0: 0.22, fork: 2.6, leader: 0, env: vaseEnv(3.2, 4.9, 0.45, 0.45), n: 135, up: 0.05, leafSize: 2.1, leaves: 2.2, cells: ["leafFine"] },
  column: { r0: 0.22, fork: 1.7, leader: 5.6, env: ellipse(5.6, 4.5, 2.2), n: 120, up: 0.25, leafSize: 1.3, leaves: 2.6, cells: ["leafA"] },
  orn: { r0: 0.26, fork: 1.2, leader: 0.4, env: ellipse(5.6, 4.6, 4.3), n: 140, up: 0.12, leafSize: 1.7, leaves: 2.8, cells: ["leafA"] },
};

// neutral light ramp (linear multipliers on the per-instance color): cool shadow inside -> warm sunlit top
const RAMP_S = new THREE.Color(0.5, 0.54, 0.58), RAMP_M = new THREE.Color(0.9, 0.9, 0.88), RAMP_L = new THREE.Color(1.22, 1.18, 1.02);
const ramp = (t: number) => new THREE.Color().copy(RAMP_S).lerp(RAMP_M, THREE.MathUtils.clamp(t * 1.6, 0, 1)).lerp(RAMP_L, THREE.MathUtils.clamp((t - 0.6) * 2, 0, 1));
const WHITE = new THREE.Color(1, 1, 1);
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

type Variant = {
  crownR: number; // horizontal crown radius at REF_H scale (m)
  geo: THREE.BufferGeometry;
  cards: CardSpec[];
  tubes: TubeSpec[];
  // climbable trunk at REF_H scale: base radius, height of the first fork, lean of the trunk top. Conifers: null.
  trunk: { r: number; top: number; lx: number; lz: number } | null;
};

/** Accumulates limbs and cards into one non-indexed geometry: position, normal, atlas uv, light ramp (color). */
class TreeGeo {
  p: number[] = [];
  n: number[] = [];
  u: number[] = [];
  c: number[] = [];
  cards: CardSpec[] = [];
  tubes: TubeSpec[] = [];
  private v(p: THREE.Vector3, n: THREE.Vector3, u: number, v: number, col: THREE.Color) {
    this.p.push(p.x, p.y, p.z);
    this.n.push(n.x, n.y, n.z);
    this.u.push(u, v);
    this.c.push(col.r, col.g, col.b);
  }
  /** Tapered tube through pts (bark cell). */
  tube(pts: THREE.Vector3[], rad: number[], sides: number) {
    this.tubes.push({ pts, rad });
    const [u0, v0, u1, v1] = cellUV("bark");
    const rings: { p: THREE.Vector3; n: THREE.Vector3 }[][] = [];
    const t = V(0, 0, 0), a = V(0, 0, 0), b = V(0, 0, 0);
    pts.forEach((p, i) => {
      t.subVectors(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)]).normalize();
      if (Math.abs(t.x) > 0.9) a.set(0, 0, 1);
      else a.set(1, 0, 0);
      a.addScaledVector(t, -a.dot(t)).normalize();
      b.crossVectors(t, a);
      const ring: { p: THREE.Vector3; n: THREE.Vector3 }[] = [];
      for (let k = 0; k <= sides; k++) {
        const ang = (k / sides) * Math.PI * 2;
        const n = a.clone().multiplyScalar(Math.cos(ang)).addScaledVector(b, Math.sin(ang));
        ring.push({ p: p.clone().addScaledVector(n, rad[i]), n });
      }
      rings.push(ring);
    });
    for (let i = 0; i + 1 < rings.length; i++)
      for (let k = 0; k < sides; k++) {
        const A = rings[i][k], B = rings[i][k + 1], C = rings[i + 1][k + 1], D = rings[i + 1][k];
        const ua = u0 + ((u1 - u0) * k) / sides, ub = u0 + ((u1 - u0) * (k + 1)) / sides;
        const va = v0 + ((v1 - v0) * i) / (rings.length - 1), vb = v0 + ((v1 - v0) * (i + 1)) / (rings.length - 1);
        for (const [q, uu, vv] of [[A, ua, va], [B, ub, va], [C, ub, vb], [A, ua, va], [C, ub, vb], [D, ua, vb]] as const) this.v(q.p, q.n, uu, vv, WHITE);
      }
  }
  /** Card: centre c, half extents r (right) and u (up, toward the top of the cell). normalAt gives corner normals. */
  card(c: THREE.Vector3, r: THREE.Vector3, u: THREE.Vector3, cell: Cell, col: THREE.Color, normalAt: (p: THREE.Vector3) => THREE.Vector3) {
    this.cards.push({ c, r, u, cell, shade: (col.r + col.g + col.b) / 3 });
    const [u0, v0, u1, v1] = cellUV(cell);
    const P = (a: number, b: number) => c.clone().addScaledVector(r, a).addScaledVector(u, b);
    const q = [P(-1, -1), P(1, -1), P(1, 1), P(-1, 1)], uv = [[u0, v1], [u1, v1], [u1, v0], [u0, v0]];
    for (const i of [0, 1, 2, 0, 2, 3]) this.v(q[i], normalAt(q[i]), uv[i][0], uv[i][1], col);
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.c, 3));
    g.computeBoundingSphere();
    return g;
  }
}

function broadleaf(seed: number, shape: Broad, leafy: boolean): Variant {
  const P = BROAD[shape];
  const r = rng(seed * 7919 + 13);
  type Node = { p: THREE.Vector3; parent: number; kids: number[]; tips: number };
  const nodes: Node[] = [];
  const add = (p: THREE.Vector3, parent: number) => {
    nodes.push({ p, parent, kids: [], tips: 0 });
    if (parent >= 0) nodes[parent].kids.push(nodes.length - 1);
    return nodes.length - 1;
  };
  // trunk: straight up to the fork (squirrels climb this part), then the leader
  const lean = V((r() - 0.5) * 0.4, P.fork, (r() - 0.5) * 0.4);
  let cur = add(V(0, -0.25, 0), -1);
  cur = add(lean.clone().multiplyScalar(0.5), cur);
  cur = add(lean.clone(), cur);
  for (let y = 0.6; y <= P.leader; y += 0.6) cur = add(V(lean.x + (r() - 0.5) * 0.25, P.fork + y, lean.z + (r() - 0.5) * 0.25), cur);
  // attraction points in the crown envelope, denser toward the outside, in a few lobes so the outline is lumpy
  const pts: THREE.Vector3[] = [];
  const lobe = r() * 6;
  while (pts.length < P.n) {
    const y = 1.4 + r() * 8.5, R = P.env(y);
    if (R <= 0 || r() > R / 3 + 0.25) continue;
    const a = r() * Math.PI * 2, f = Math.pow(r(), 0.42) * (0.9 + 0.12 * Math.sin(a * 3 + lobe + y * 0.5));
    pts.push(V(Math.cos(a) * R * f, y, Math.sin(a) * R * f));
  }
  // space colonization
  const D = 0.6, KILL2 = 0.95 ** 2;
  for (let it = 0; it < 34 && pts.length; it++) {
    const pull = new Map<number, THREE.Vector3>();
    for (const q of pts) {
      let bi = -1, bd = it < 3 ? 100 : 30;
      for (let i = 2; i < nodes.length; i++) {
        const d = nodes[i].p.distanceToSquared(q);
        if (d < bd) {
          bd = d;
          bi = i;
        }
      }
      if (bi < 0) continue;
      if (!pull.has(bi)) pull.set(bi, V(0, 0, 0));
      pull.get(bi)!.add(q.clone().sub(nodes[bi].p).normalize());
    }
    if (!pull.size) break;
    for (const [i, d] of pull) {
      if (nodes[i].kids.length > 3) continue;
      d.normalize();
      d.x += (r() - 0.5) * 0.5;
      d.y += P.up + (r() - 0.5) * 0.3;
      d.z += (r() - 0.5) * 0.5;
      add(nodes[i].p.clone().addScaledVector(d.normalize(), D), i);
    }
    for (let k = pts.length - 1; k >= 0; k--) if (nodes.some((n) => n.p.distanceToSquared(pts[k]) < KILL2)) pts.splice(k, 1);
  }
  // stretch so the tallest twig sits at the reference height
  let maxY = 0;
  for (const n of nodes) maxY = Math.max(maxY, n.p.y);
  const fy = (REF_H - 0.6) / maxY;
  for (const n of nodes) n.p.y *= fy;
  // ease kinks (not the trunk)
  for (let i = 3; i < nodes.length; i++) {
    const n = nodes[i];
    if (n.kids.length === 1) n.p.lerp(nodes[n.parent].p.clone().add(nodes[n.kids[0]].p).multiplyScalar(0.5), 0.5);
  }
  for (let i = nodes.length - 1; i > 0; i--) {
    if (!nodes[i].kids.length) nodes[i].tips = 1;
    nodes[nodes[i].parent].tips += nodes[i].tips;
  }
  const total = nodes[0].tips;
  const radius = (i: number) => (i <= 2 ? P.r0 * (1 - 0.175 * i) : Math.max(0.018, P.r0 * 0.68 * Math.pow(nodes[i].tips / total, 0.52)));

  const G = new TreeGeo();
  G.tube([V(0, -0.3, 0), V(lean.x * 0.15, 0.45, lean.z * 0.15)], [P.r0 * 1.55, P.r0], 7); // root flare
  const minR = leafy ? 0.05 : 0.026;
  const chain = (start: number, from: number) => {
    const path = [from, start];
    let i = start;
    const side: number[] = [];
    while (nodes[i].kids.length) {
      const ks = nodes[i].kids.slice().sort((a, b) => nodes[b].tips - nodes[a].tips);
      for (const k of ks.slice(1)) side.push(k, i);
      i = ks[0];
      path.push(i);
    }
    let end = path.length;
    while (end > 2 && radius(path[end - 1]) < minR) end--;
    if (radius(start) >= minR) {
      const keep = path.slice(0, end).filter((_, k) => k < 2 || k === end - 1 || k % 2 === 0);
      const rad = keep.map((k, j) => (j === 0 && from > 2 ? Math.min(radius(from), radius(start) * 1.15) : radius(k)));
      G.tube(keep.map((k) => nodes[k].p), rad, rad[0] > 0.14 ? 7 : rad[0] > 0.07 ? 4 : 3);
    }
    for (let k = 0; k < side.length; k += 2) chain(side[k], side[k + 1]);
  };
  chain(1, 0);

  // crown frame
  const c = V(0, 0, 0);
  let R = 0, Ry = 0;
  const ends = nodes.filter((n) => !n.kids.length);
  for (const n of ends) c.add(n.p);
  c.divideScalar(ends.length);
  for (const n of ends) {
    R = Math.max(R, Math.hypot(n.p.x, n.p.z));
    Ry = Math.max(Ry, Math.abs(n.p.y - c.y));
  }
  const out = (p: THREE.Vector3) => V((p.x - c.x) / R, (p.y - c.y) / Ry + 0.12, (p.z - c.z) / R);
  const rd = () => V(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(2);
  for (let i = 3; i < nodes.length; i++) {
    const n = nodes[i];
    if (n.tips > 2) continue;
    const dir = n.p.clone().sub(nodes[n.parent].p).normalize();
    if (leafy) {
      const k = Math.floor(P.leaves + r());
      for (let q = 0; q < k; q++) {
        const ctr = n.p.clone().addScaledVector(rd(), 0.35).addScaledVector(dir, 0.15);
        const o = out(ctr), d = Math.min(1, o.length());
        // face outward-ish, tipped at random
        const f = o.clone().normalize().add(rd().multiplyScalar(0.75)).normalize();
        const right = V(0, 1, 0).cross(f).normalize().applyAxisAngle(f, (r() - 0.5) * 1.6);
        const up = f.clone().cross(right);
        const s = (P.leafSize / 2) * (0.8 + r() * 0.45);
        const col = ramp(0.1 + d * 0.5 + o.y * 0.28 + (r() - 0.5) * 0.25);
        G.card(ctr, right.multiplyScalar(s), up.multiplyScalar(s), P.cells[(r() * P.cells.length) | 0], col, (p) => out(p).normalize().addScaledVector(p.clone().sub(ctr).normalize(), 0.45).normalize());
      }
    } else {
      // twig spray: rooted on the branch, growing along it
      const k = n.kids.length ? 1 : 2;
      for (let q = 0; q < k; q++) {
        const up = dir.clone().addScaledVector(rd(), n.kids.length ? 0.75 : 0.35).add(V(0, 0.12, 0)).normalize();
        const right = rd().cross(up).normalize();
        const L = (0.75 + r() * 0.25) * (shape === "column" ? 0.75 : 1);
        G.card(n.p.clone().addScaledVector(up, L * 0.97), right.multiplyScalar(L * 0.85), up.clone().multiplyScalar(L), r() < 0.5 ? "twigA" : "twigB", WHITE, (p) => out(p).normalize().add(V(0, 0.2, 0)).normalize());
      }
    }
  }
  return { crownR: R + 0.45, geo: G.build(), cards: G.cards, tubes: G.tubes, trunk: { r: P.r0, top: P.fork * fy, lx: lean.x, lz: lean.z } };
}

// A conifer bough: two cards meeting in a ridge along the branch, drooping to each side like a shallow roof, so it
// reads from below, above and the side.
function bough(G: TreeGeo, from: THREE.Vector3, dir: THREE.Vector3, len: number, width: number, droop: number, cell: Cell, col: THREE.Color) {
  const side = V(-dir.z, 0, dir.x).normalize();
  for (const s of [-1, 1]) {
    const hang = side.clone().multiplyScalar(s * width * 0.5).add(V(0, -droop * width * 0.5, 0));
    const ctr = from.clone().addScaledVector(dir, len / 2).addScaledVector(hang, 0.42);
    const n = dir.clone().cross(hang).normalize();
    if (n.y < 0) n.negate();
    const nn = V(dir.x, 0, dir.z).normalize().multiplyScalar(0.9).add(n).addScaledVector(hang, 0.5 / width).normalize();
    G.card(ctr, hang.clone().multiplyScalar(0.9), dir.clone().multiplyScalar(len / 2), cell, col, () => nn);
  }
}

// Norway spruce: dense whorls of drooping boughs to the ground around a dark core.
function spruce(seed: number): Variant {
  const r = rng(seed * 104729 + 7);
  const G = new TreeGeo();
  const slim = 0.8 + r() * 0.25, baseR = 2.7 * slim;
  G.tube([V(0, -0.2, 0), V(0, 5, 0), V(0, 9.7, 0)], [0.24, 0.14, 0.03], 5);
  const tiers = 16;
  for (let t = 0; t < tiers; t++) {
    const f = t / (tiers - 1), y = 0.9 + Math.pow(f, 0.92) * 8.1;
    const rr = baseR * (1 - f) + 0.38, n = Math.round(12 - f * 6);
    const a0 = t * 1.1 + r();
    for (let i = 0; i < n; i++) {
      const a = a0 + ((i + (r() - 0.5) * 0.5) / n) * Math.PI * 2;
      const L = rr * (0.72 + r() * 0.45);
      const dir = V(Math.cos(a), -0.42 + f * 0.95 + (r() - 0.5) * 0.15, Math.sin(a)).normalize();
      bough(G, V(0, y, 0), dir, L, Math.max(0.6, rr * 0.55), 0.8, "spruce", ramp(0.42 + f * 0.25 + (r() - 0.5) * 0.3));
    }
  }
  bough(G, V(0, 8.8, 0), V(0.02, 1, 0.02).normalize(), 1.3, 0.6, 0, "spruce", ramp(0.7));
  // dark inside: crossed upright sprays close to the trunk
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI, d = V(Math.cos(a), 0, Math.sin(a));
    G.card(V(0, 4.9, 0), d.clone().multiplyScalar(baseR * 0.5), V(0, 4.2, 0), "spruce", ramp(0.2), () => V(0, 1, 0));
  }
  return { crownR: baseR * 0.98, geo: G.build(), cards: G.cards, tubes: G.tubes, trunk: null };
}

// Eastern white / Austrian pine: tall trunk, whorled level branches carrying flat plates of needle tufts.
function pine(seed: number): Variant {
  const r = rng(seed * 15485863 + 3);
  const G = new TreeGeo();
  const top = V((r() - 0.5) * 0.5, 9.2, (r() - 0.5) * 0.5);
  G.tube([V(0, -0.3, 0), top.clone().multiplyScalar(0.5).add(V(0.1, 0, 0.1)), top], [0.27, 0.19, 0.05], 6);
  let maxR = 0;
  const N = 15;
  for (let i = 0; i < N; i++) {
    const f = i / (N - 1), a = i * 2.39996 + r() * 0.5, y = 3.6 + f * 5.7;
    const L = (0.9 + r() * 0.5) * (2.9 - f * 1.9);
    const o = V(top.x * (y / 9.2), y, top.z * (y / 9.2));
    const dir = V(Math.cos(a), 0.12 + f * 0.4, Math.sin(a)).normalize();
    const tip = o.clone().addScaledVector(dir, L);
    G.tube([o, tip], [0.07, 0.025], 3);
    maxR = Math.max(maxR, Math.hypot(tip.x, tip.z) + 0.5);
    for (let q = 0; q < 5; q++) {
      const w = 0.35 + (q / 4) * 0.72;
      const ctr = o.clone().addScaledVector(dir, L * w).add(V((r() - 0.5) * 0.9, 0.12 + r() * 0.3, (r() - 0.5) * 0.9));
      const ra = r() * Math.PI * 2, tilt = 0.25 + r() * 0.5;
      const right = V(Math.cos(ra), (r() - 0.5) * 0.5, Math.sin(ra)).normalize();
      const up = V(-Math.sin(ra) * (1 - tilt), tilt, Math.cos(ra) * (1 - tilt)).normalize();
      const s = 0.75 + r() * 0.3;
      G.card(ctr, right.multiplyScalar(s * 1.15), up.multiplyScalar(s), "pine", ramp(0.35 + f * 0.2 + (r() - 0.5) * 0.35), (p) => p.clone().sub(o).add(V(0, 1.2, 0)).normalize());
    }
  }
  return { crownR: maxR, geo: G.build(), cards: G.cards, tubes: G.tubes, trunk: null };
}

/*
 * One material for all near trees and one for the impostors. The textures hold R = shade, G = leaf mask (0 bark,
 * 1 leaf), A = coverage; the leaf color is the instance color and the bark color a second instance attribute, so wood
 * and leaves share a mesh. Alpha is boosted with mip level (fine twigs would fade out with distance otherwise) and
 * written as coverage, which the MSAA target turns into soft edges without sorting.
 */
function treeMaterial(map: THREE.DataTexture, far: boolean): THREE.MeshStandardMaterial {
  const mat = addSnow(new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.95, envMapIntensity: 0.6, side: THREE.DoubleSide, alphaTest: 0.3, alphaToCoverage: true }), 0.8, "treecard");
  const prev = mat.onBeforeCompile;
  const key = mat.customProgramCacheKey();
  const size = `vec2(${map.image.width}.0, ${map.image.height}.0)`;
  mat.onBeforeCompile = (sh, rr) => {
    prev.call(mat, sh, rr);
    sh.uniforms.uTime = ENV.time;
    let vs = sh.vertexShader
      .replace("#include <common>", `#include <common>\nuniform float uTime;\nattribute vec3 aBark;\nvarying vec3 vBark;${far ? "\nattribute vec4 aCell;" : ""}`)
      .replace("#include <color_vertex>", "#include <color_vertex>\n  vBark = color.rgb * aBark;");
    if (far)
      // billboard (yawed toward the camera) + a level card (normal.y = 1) with the top view
      vs = vs
        .replace(
          "#include <uv_vertex>",
          `#include <uv_vertex>
  float isTop = step(0.5, normal.y);
  vMapUv = mix(aCell.xy + uv * vec2(${IMP.su}, ${IMP.sv}), aCell.zw + uv * vec2(${IMP.tu}, ${IMP.tv}), isTop);`,
        )
        .replace(
          "#include <beginnormal_vertex>",
          `vec2 bd = normalize(cameraPosition.xz - instanceMatrix[3].xz + 1e-4);
  vec3 bRight = vec3(bd.y, 0.0, -bd.x);
  float mir = fract(instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.71) < 0.5 ? -1.0 : 1.0;
  vec3 bPos = mix(bRight * position.x * mir + vec3(0.0, position.y, 0.0), position, isTop);
  vec3 objectNormal = normalize(mix(bRight * position.x * mir + vec3(bd.x, 0.0, bd.y) * 0.4 + vec3(0.0, (position.y - 4.0) * 0.14, 0.0), vec3(0.0, 1.0, 0.0), isTop));`,
        )
        .replace("#include <begin_vertex>", "vec3 transformed = bPos;");
    else
      vs = vs.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
  {
    vec2 ip = instanceMatrix[3].xz;
    float k = max(0.0, transformed.y - 3.0) / 7.0;
    float w = sin(uTime * 1.3 + ip.x * 0.11 + ip.y * 0.07) + 0.4 * sin(uTime * 2.7 + ip.x * 0.3 + transformed.y);
    transformed.xz += vec2(0.8, 0.45) * w * k * k * 0.07;
    transformed.xz += k * 0.025 * sin(uTime * vec2(3.1, 3.7) + transformed.zx * 4.0 + ip);
  }`,
      );
    sh.vertexShader = vs;
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vBark;")
      .replace(
        "#include <map_fragment>",
        `vec4 tx = texture2D(map, vMapUv);
  vec2 tdx = dFdx(vMapUv) * ${size}, tdy = dFdy(vMapUv) * ${size};
  float lod = max(0.0, 0.5 * log2(max(dot(tdx, tdx), dot(tdy, tdy)) + 1e-9));
  float leafK = smoothstep(0.25, 0.75, tx.g);
  diffuseColor.rgb *= tx.r * 1.275 * mix(vBark, vColor.rgb, leafK);
  diffuseColor.a = tx.a * (1.0 + lod * ${far ? "mix(0.16, 0.28, leafK)" : "0.28"});`,
      )
      .replace("#include <color_fragment>", "")
      .replace("#include <alphatest_fragment>", `if (diffuseColor.a < ${far ? "mix(0.34, 0.16, leafK)" : "0.16"}) discard;\n  diffuseColor.a = smoothstep(0.1, mix(${far ? "0.8" : "0.75"}, 0.55, leafK), diffuseColor.a);`)
      // light through the leaves on the far side of the crown, so it glows instead of going black
      .replace(
        "#include <lights_fragment_end>",
        `#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
  // a round twig seen against the sun shows its dark side
  reflectedLight.directDiffuse *= mix(0.12 + 0.88 * smoothstep(-0.9, 0.6, dot(normalize(vViewPosition), directionalLights[0].direction)), 1.0, leafK);
  reflectedLight.directDiffuse += leafK * 0.3 * diffuseColor.rgb * RECIPROCAL_PI * directionalLights[0].color * saturate(0.35 - 0.65 * dot(normal, directionalLights[0].direction));
#endif`,
      )
      // crown normals are already chosen per card corner: do not flip them on back faces
      .replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\n  normal = normalize(vNormal);\n  nonPerturbedNormal = normal;");
  };
  mat.customProgramCacheKey = () => key + (far ? "far" : "near");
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
  const season: Season = currentSeason();
  // real geometry inside this radius, impostors beyond it out to R
  const NEAR = quality === "low" ? 60 : quality === "medium" ? 85 : quality === "high" ? 110 : 150;
  const R = quality === "low" ? 320 : quality === "medium" ? 480 : quality === "high" ? 650 : 850;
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
  const atlas = atlasTexture();
  const imp = impostorTexture(variants);
  const hw = imp.userData.hw as number[];
  const nearMat = treeMaterial(atlas, false), farMat = treeMaterial(imp, true);

  // Per-instance transform + tints, precomputed once; rebuild() only filters by distance and copies.
  // m: the real tree; f: the impostor (unyawed, widened by its variant's half width)
  type Inst = { x: number; z: number; v: number; m: THREE.Matrix4; f: THREE.Matrix4; leaf: THREE.Color; bark: THREE.Color };
  const lists: Inst[][] = variants.map(() => []);
  const all: Inst[] = [];
  const _q = new THREE.Quaternion(), _id = new THREE.Quaternion(), _p = V(0, 0, 0), _s = V(0, 0, 0), _y = V(0, 1, 0);
  for (const t of trees) {
    const sp = speciesOf(t), shape = SHAPE_OF[sp], ids = byShape.get(shape)!;
    const u = hash(t.x, t.z, 2), vi = ids[Math.floor(u * ids.length) % ids.length], v = variants[vi];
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
    const ever = shape === "spruce" || shape === "pine";
    // a little per-tree variation; in fall a few late trees are still green or just turning
    if (!ever && season === "fall" && hash(t.x, t.z, 8) < (sp === "oak" ? 0.2 : 0.1)) leaf.lerp(new THREE.Color(SUMMER[sp][0]), 0.6 + hash(t.x, t.z, 9) * 0.4);
    leaf.offsetHSL((hash(t.x, t.z, 10) - 0.5) * 0.02, (hash(t.x, t.z, 11) - 0.5) * 0.08, (hash(t.x, t.z, 12) - 0.5) * 0.05);
    // in leaf the palette reads more vivid than campus photos under this sun: ease it back
    if (!ever && season === "summer") leaf.offsetHSL(-0.004, -0.1, -0.015);
    const bark = new THREE.Color(BARK[sp]).offsetHSL(0, 0, (hash(t.x, t.z, 13) - 0.5) * 0.05);
    // where squirrels can climb: this instance's real trunk in world space (rotation about Y by `yaw`)
    if (v.trunk) {
      const c = Math.cos(yaw), s = Math.sin(yaw), lx = v.trunk.lx * _s.x, lz = v.trunk.lz * _s.z;
      t.trunk = { r: v.trunk.r * Math.max(_s.x, _s.z), top: v.trunk.top * sy, lx: lx * c + lz * s, lz: -lx * s + lz * c };
    } else t.trunk = undefined;
    const inst: Inst = { x: t.x, z: t.z, v: vi, m: new THREE.Matrix4().compose(_p, _q, _s), f: new THREE.Matrix4(), leaf, bark };
    inst.f.compose(_p, _id, _s.set(sx * hw[vi], sy, sx * hw[vi]));
    lists[vi].push(inst);
    all.push(inst);
  }

  const meshes: { mesh: THREE.InstancedMesh; list: Inst[]; bark: THREE.InstancedBufferAttribute; cell: THREE.InstancedBufferAttribute | null }[] = [];
  const mk = (geo: THREE.BufferGeometry, mat: THREE.Material, list: Inst[], far: boolean) => {
    if (!list.length) return;
    const m = new THREE.InstancedMesh(geo, mat, list.length);
    m.name = far ? "trees-far" : "trees-near";
    m.castShadow = !far;
    m.receiveShadow = !far;
    m.frustumCulled = false;
    m.count = 0;
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 3), 3);
    const bark = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 3), 3);
    geo.setAttribute("aBark", bark);
    const cell = far ? new THREE.InstancedBufferAttribute(new Float32Array(list.length * 4), 4) : null;
    if (cell) geo.setAttribute("aCell", cell);
    group.add(m);
    meshes.push({ mesh: m, list, bark, cell });
  };
  variants.forEach((v, i) => mk(v.geo, nearMat, lists[i], false));
  // impostor: a billboard two half-widths across + a level card at crown height
  const farGeo = new THREE.BufferGeometry();
  {
    const H = IMP.H, T = 6.4;
    farGeo.setAttribute("position", new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, H, 0, -1, H, 0, -1, T, 1, 1, T, 1, 1, T, -1, -1, T, -1], 3));
    farGeo.setAttribute("normal", new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
    farGeo.setAttribute("uv", new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0, 0, 1, 1, 1, 1, 0, 0, 0], 2));
    farGeo.setAttribute("color", new THREE.Float32BufferAttribute(new Array(24).fill(1), 3));
    farGeo.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
  }
  mk(farGeo, farMat, all, true);

  let lastX = Infinity, lastZ = Infinity;
  const rebuild = (fx: number, fz: number) => {
    const r2 = R * R, n2 = NEAR * NEAR;
    for (const { mesh, list, bark, cell } of meshes) {
      let n = 0;
      const col = mesh.instanceColor!;
      for (const t of list) {
        const dx = t.x - fx, dz = t.z - fz, d2 = dx * dx + dz * dz;
        if (cell ? d2 <= n2 || d2 > r2 : d2 > n2) continue;
        mesh.setMatrixAt(n, cell ? t.f : t.m);
        col.setXYZ(n, t.leaf.r, t.leaf.g, t.leaf.b);
        bark.setXYZ(n, t.bark.r, t.bark.g, t.bark.b);
        if (cell) cell.setXYZW(n, (t.v % IMP.cols) * IMP.su, Math.floor(t.v / IMP.cols) * IMP.sv, t.v * IMP.tu, IMP.top);
        n++;
      }
      mesh.count = n;
      mesh.visible = n > 0;
      // upload only the instances in use (the far list holds every tree on campus)
      for (const a of [mesh.instanceMatrix, col, bark, cell]) {
        if (!a || !n) continue;
        a.clearUpdateRanges();
        a.addUpdateRange(0, n * a.itemSize);
        a.needsUpdate = true;
      }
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
      for (const v of variants) v.geo.dispose();
      farGeo.dispose();
      atlas.dispose();
      imp.dispose();
      nearMat.dispose();
      farMat.dispose();
    },
  };
}
