// Lamp posts by place, from Street View (memory/cwru-details.md): dark green acorn lanterns on fluted posts on the old
// paths, slim dark poles with two flat disc heads on the rebuilt Case Quad and the greenway, tall cobra-head street
// lights along the city streets, and wooden utility poles with a cobra arm on Bellflower, Ford, Juniper and the hill.

import * as THREE from "three";
import { CAMPUS } from "./data/campus";
import { Kit } from "./world-kit";

/** 0 acorn, 1 twin disc, 2 steel street light, 3 wooden utility pole with a street light arm. */
export type LampKind = 0 | 1 | 2 | 3;
export interface LampSpec {
  kind: LampKind;
  yaw: number;
  /** light head positions, relative to the foot of the post (world axes) */
  heads: [number, number, number][];
}

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const GREEN = 0x1c2b24, DARK = 0x24272a, STEEL = 0x4a4f54, WOODP = 0x5b4938;
export const STREET_Y = 8.55, STREET_ARM = 2.5;

/** [post, glass] per kind; local -z is where an arm reaches. */
export function lampGeos(): { post: THREE.BufferGeometry; glass: THREE.BufferGeometry }[] {
  const out: { post: THREE.BufferGeometry; glass: THREE.BufferGeometry }[] = [];
  {
    // acorn: flared fluted base, slim fluted shaft, ladder rest, ribbed cage, finial
    const k = new Kit(), g = new Kit();
    k.cyl(0.21, 0.25, 0.16, 10, 0, 0, 0, GREEN);
    k.cyl(0.12, 0.2, 0.5, 10, 0, 0.16, 0, GREEN);
    k.cyl(0.13, 0.13, 0.07, 10, 0, 0.66, 0, GREEN);
    k.cyl(0.055, 0.08, 2.85, 8, 0, 0.73, 0, GREEN);
    for (let i = 0; i < 4; i++) k.box(0.014, 2.7, 0.014, Math.cos(i * 1.571 + 0.4) * 0.072, 2.1, Math.sin(i * 1.571 + 0.4) * 0.072, 0x2d4438);
    k.box(0.5, 0.025, 0.025, 0, 3.28, 0, GREEN);
    for (const x of [-0.25, 0.25]) k.sphere(0.03, x, 3.28, 0, GREEN);
    k.cyl(0.15, 0.07, 0.2, 10, 0, 3.58, 0, GREEN);
    k.cyl(0.2, 0.2, 0.04, 10, 0, 3.78, 0, GREEN);
    k.cyl(0.06, 0.26, 0.22, 10, 0, 4.42, 0, GREEN);
    k.cone(0.05, 0.2, 6, 0, 4.64, 0, GREEN);
    for (let i = 0; i < 4; i++) k.box(0.018, 0.62, 0.018, Math.cos(i * 1.571) * 0.205, 4.11, Math.sin(i * 1.571) * 0.205, GREEN);
    g.cyl(0.25, 0.17, 0.36, 10, 0, 3.82, 0, 0xffffff);
    g.cyl(0.21, 0.25, 0.26, 10, 0, 4.18, 0, 0xffffff);
    out.push({ post: k.build(), glass: g.build() });
  }
  {
    // twin disc: slim pole, two-arm yoke, flat round LED heads
    const k = new Kit(), g = new Kit();
    k.cyl(0.13, 0.13, 0.05, 10, 0, 0, 0, DARK);
    k.cyl(0.05, 0.065, 4.05, 8, 0, 0.05, 0, DARK);
    for (const s of [-1, 1]) {
      k.limb(v(0, 3.75, 0), v(s * 0.27, 4.28, 0), 0.026, 0.022, 5, DARK);
      k.limb(v(s * 0.27, 4.28, 0), v(s * 0.22, 4.52, 0), 0.022, 0.02, 5, DARK);
    }
    k.cyl(0.24, 0.31, 0.09, 14, 0, 4.5, 0, DARK);
    g.cyl(0.26, 0.26, 0.025, 14, 0, 4.472, 0, 0xffffff);
    out.push({ post: k.build(), glass: g.build() });
  }
  {
    const k = new Kit(), g = new Kit();
    k.box(0.46, 0.2, 0.46, 0, 0.06, 0, 0x9b978d);
    k.cyl(0.17, 0.2, 0.5, 8, 0, 0.16, 0, STEEL);
    k.cyl(0.075, 0.13, 8.0, 8, 0, 0.6, 0, STEEL);
    k.box(0.1, 0.22, 0.03, 0, 1.0, -0.14, 0x3a3e42);
    k.limb(v(0, 8.1, 0), v(0, 8.62, -1.2), 0.055, 0.045, 6, STEEL);
    k.limb(v(0, 8.62, -1.2), v(0, 8.66, -2.2), 0.045, 0.04, 6, STEEL);
    k.box(0.3, 0.12, 0.75, 0, 8.64, -2.5, 0x6a6f74);
    g.box(0.24, 0.03, 0.5, 0, 8.565, -2.56, 0xffffff);
    out.push({ post: k.build(), glass: g.build() });
  }
  {
    // wooden pole: crossarm with insulators, transformer can, telephone cable height marks, cobra arm
    const k = new Kit(), g = new Kit();
    k.cyl(0.12, 0.18, 10.6, 8, 0, 0, 0, WOODP);
    k.box(2.3, 0.11, 0.09, 0, 9.9, -0.14, 0x4e4034);
    k.box(0.04, 0.04, 0.75, 0.45, 9.55, -0.12, 0x6a6f74, Math.PI / 2, 0, 0.7);
    k.box(0.04, 0.04, 0.75, -0.45, 9.55, -0.12, 0x6a6f74, Math.PI / 2, 0, -0.7);
    for (const x of [-1.05, -0.45, 0.45, 1.05]) k.cyl(0.035, 0.05, 0.16, 6, x, 9.95, -0.14, 0x8f9499);
    k.limb(v(0, 8.0, -0.1), v(0, 8.62, -1.4), 0.035, 0.035, 5, 0x868b90);
    k.limb(v(0, 8.62, -1.4), v(0, 8.66, -2.2), 0.035, 0.035, 5, 0x868b90);
    k.box(0.28, 0.12, 0.7, 0, 8.64, -2.5, 0x8a8f94);
    g.box(0.22, 0.03, 0.46, 0, 8.565, -2.55, 0xffffff);
    k.box(0.02, 1.6, 0.02, 0.15, 0.9, 0.05, 0x777c80); // ground wire guard
    k.box(0.16, 0.1, 0.02, 0, 1.9, -0.17, 0xc9ccd0); // pole tag
    out.push({ post: k.build(), glass: g.build() });
  }
  return out;
}

const WOOD_STREETS = /Bellflower|Ford Drive|Juniper|Murray Hill|Cedar Road|Edgehill|Cornell Road|East 115th|East 116th|East 117th|East 118th|East 119th|East 120th|East 123rd|Hessler|Mistletoe|Random Road|Hazel|Coltman|Mayfield Road|Wade Park Avenue|(?<!South )Overlook Road|Frank Avenue|Fairview Avenue|Paul Avenue|East 103rd|East 108th|Ambleside|Wilbur|Arthur Avenue|Deering|Chestnut Hills|Harcourt|Cedar Avenue/i; // off campus: Street View, May 2026 (south)
const PARK_STREETS = /East Boulevard|Wade Oval|Magnolia|Fairhill|Carlton|Bellflower Circle/i;

let grid: Map<number, number[]> | null = null;
const names: string[] = [];
const C = 16, key = (x: number, z: number) => Math.floor(x / C) * 8192 + Math.floor(z / C);
/** Road points every 4 m: x, z, half width, tangent x, tangent z, name index. */
function build() {
  grid = new Map();
  for (const p of CAMPUS.paths) {
    if (p.kind !== "major" && p.kind !== "road") continue;
    const ni = names.push(p.name ?? "") - 1;
    for (let i = 1; i < p.pts.length; i++) {
      const [ax, az] = p.pts[i - 1], [bx, bz] = p.pts[i], L = Math.hypot(bx - ax, bz - az) || 1, n = Math.max(1, Math.ceil(L / 4));
      for (let s = 0; s <= n; s++) {
        const x = ax + ((bx - ax) * s) / n, z = az + ((bz - az) * s) / n, k = key(x, z);
        (grid.get(k) || grid.set(k, []).get(k)!).push(x, z, p.width / 2, (bx - ax) / L, (bz - az) / L, ni);
      }
    }
  }
}
export function nearRoad(x: number, z: number): { d: number; x: number; z: number; half: number; tx: number; tz: number; name: string } | null {
  if (!grid) build();
  let best = -1, bd = Infinity, arr: number[] | null = null;
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++) {
      const a = grid!.get(key(x + i * C, z + j * C));
      if (!a) continue;
      for (let q = 0; q < a.length; q += 6) {
        const d = (a[q] - x) ** 2 + (a[q + 1] - z) ** 2;
        if (d < bd) (bd = d), (best = q), (arr = a);
      }
    }
  return arr ? { d: Math.sqrt(bd), x: arr[best], z: arr[best + 1], half: arr[best + 2], tx: arr[best + 3], tz: arr[best + 4], name: names[arr[best + 5]] } : null;
}

export function lampSpec(x: number, z: number, yaw: number): LampSpec {
  const r = nearRoad(x, z);
  if (r && r.d < r.half + 3.2 && !PARK_STREETS.test(r.name)) {
    const y = Math.atan2(-(r.x - x), -(r.z - z)), dx = -Math.sin(y), dz = -Math.cos(y);
    return { kind: WOOD_STREETS.test(r.name) ? 3 : 2, yaw: y, heads: [[dx * STREET_ARM, 8.45, dz * STREET_ARM]] };
  }
  const modern = (x > -62 && x < 142 && z > -150 && z < 215) || (x > -132 && x < -18 && z > -470 && z < -150);
  return modern ? { kind: 1, yaw, heads: [[0, 4.4, 0]] } : { kind: 0, yaw, heads: [[0, 4.1, 0]] };
}

/** Overhead lines: wooden poles that follow each other down a street, as pairs [x, z, yaw] -> [x, z, yaw]. */
export function wirePairs(lamps: { x: number; z: number; yaw?: number }[]): { a: { x: number; z: number; yaw: number }; b: { x: number; z: number; yaw: number } }[] {
  const poles = lamps.map((l) => ({ x: l.x, z: l.z, r: nearRoad(l.x, l.z), s: lampSpec(l.x, l.z, l.yaw ?? 0) })).filter((l) => l.s.kind === 3 && l.r);
  const out: ReturnType<typeof wirePairs> = [];
  for (const p of poles) {
    // the next pole ahead along the road's direction, on the same side
    let best: (typeof poles)[number] | null = null, bd = 62;
    const side = Math.sign((p.x - p.r!.x) * -p.r!.tz + (p.z - p.r!.z) * p.r!.tx);
    for (const q of poles) {
      if (q === p || q.r!.name !== p.r!.name) continue;
      const dx = q.x - p.x, dz = q.z - p.z, along = dx * p.r!.tx + dz * p.r!.tz, off = Math.abs(dx * -p.r!.tz + dz * p.r!.tx);
      if (along < 8 || off > along * 0.3) continue;
      if (Math.sign((q.x - p.r!.x) * -p.r!.tz + (q.z - p.r!.z) * p.r!.tx) !== side) continue;
      const d = Math.hypot(dx, dz);
      if (d < bd) (bd = d), (best = q);
    }
    if (best) out.push({ a: { x: p.x, z: p.z, yaw: p.s.yaw }, b: { x: best.x, z: best.z, yaw: best.s.yaw } });
  }
  return out;
}
