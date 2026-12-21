// Public art and memorials from OSM (campus-street.ts): The Thinker on the Cleveland Museum of Art's south steps,
// Steggie at the Natural History museum, Judy's Hand Pavilion on Toby's Plaza, the painted rocks, Tony Smith's black
// Spitball and Source, Keith Haring's Acrobats, Fletcher Benton's Alphabet letters, the Michelson-Morley rock, the
// 2025 C-W-R-U letters at Euclid and Adelbert, and generic bronze figures, stelae and abstract steel for the rest.
// Every piece is baked in world space into one vertex-coloured mesh: one draw call for the whole map.

import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Collider } from "./contracts";
import { CAMPUS } from "./data/campus";
import type { StreetData } from "./data/campus-street";
import { pavementOf, standing } from "./pavement";
import { addSnow } from "./render-env";
import { Kit } from "./world-kit";
import type { Terrain } from "./world-geom";

export interface Art {
  group: THREE.Group;
  colliders: Collider[];
  dispose(): void;
}

const BRONZE = 0x3e3a2c, BRONZE_HI = 0x5b5236, MARBLE = 0xe4e0d6, GRANITE = 0x8a8780, GRANITE_D = 0x5f5d59, BLACK = 0x17181a;
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

// A standing figure (about 2.1 m) on a stone pedestal; local -z is its front.
function figure(k: Kit, ped: number, col: number, scale = 1, pedCol = GRANITE) {
  k.box(1.4 * scale, 0.25, 1.4 * scale, 0, 0.125, 0, pedCol);
  k.box(1.1 * scale, ped - 0.4, 1.1 * scale, 0, 0.25 + (ped - 0.4) / 2, 0, pedCol);
  k.box(1.25 * scale, 0.15, 1.25 * scale, 0, ped - 0.075, 0, pedCol);
  const s = scale, y = ped;
  k.limb(v3(-0.14 * s, y, 0), v3(-0.12 * s, y + 0.95 * s, 0), 0.1 * s, 0.11 * s, 6, col);
  k.limb(v3(0.14 * s, y, 0.05 * s), v3(0.12 * s, y + 0.95 * s, 0), 0.1 * s, 0.11 * s, 6, col);
  k.limb(v3(0, y + 0.9 * s, 0), v3(0, y + 1.6 * s, 0), 0.22 * s, 0.2 * s, 8, col); // torso (coat)
  k.cone(0.34 * s, 0.75 * s, 8, 0, y + 0.55 * s, 0, col); // coat skirt
  k.limb(v3(-0.26 * s, y + 1.55 * s, 0), v3(-0.32 * s, y + 0.95 * s, -0.08 * s), 0.07 * s, 0.07 * s, 5, col);
  k.limb(v3(0.26 * s, y + 1.55 * s, 0), v3(0.36 * s, y + 1.1 * s, -0.22 * s), 0.07 * s, 0.07 * s, 5, col);
  k.sphere(0.13 * s, 0, y + 1.8 * s, -0.01, col, 1);
}

function thinker(k: Kit) {
  // marble pedestal on a low plinth; the 1970 bomb blew off the base and the shins, left unrepaired
  k.box(2.4, 0.3, 2.4, 0, 0.15, 0, MARBLE);
  k.box(1.7, 1.55, 1.9, 0, 0.3 + 0.775, 0, MARBLE);
  k.box(1.85, 0.12, 2.05, 0, 1.91, 0, MARBLE);
  k.box(1.5, 0.12, 1.6, 0, 2.03, 0, 0x2f2c22); // ragged bronze rock base
  const y = 2.1, B = BRONZE, H = BRONZE_HI;
  k.box(1.0, 0.55, 1.1, 0.05, y + 0.27, 0.15, B, 0.2); // the rock he sits on
  // thighs forward (-z), damaged shins hang down
  k.limb(v3(-0.2, y + 0.62, 0.05), v3(-0.25, y + 0.7, -0.55), 0.13, 0.15, 7, B);
  k.limb(v3(0.2, y + 0.62, 0.05), v3(0.28, y + 0.72, -0.55), 0.13, 0.15, 7, B);
  k.limb(v3(-0.25, y + 0.7, -0.55), v3(-0.27, y + 0.15, -0.65), 0.1, 0.11, 6, B);
  k.limb(v3(0.28, y + 0.72, -0.55), v3(0.32, y + 0.1, -0.7), 0.1, 0.11, 6, B);
  // hunched torso leaning forward
  k.limb(v3(0, y + 0.65, 0.12), v3(0, y + 1.45, -0.22), 0.27, 0.24, 9, B);
  k.sphere(0.25, 0, y + 1.38, -0.18, B, 1, 1.25, 0.9, 1);
  // right elbow on the left knee, chin on the right hand
  k.limb(v3(0.3, y + 1.4, -0.15), v3(-0.12, y + 0.86, -0.48), 0.08, 0.09, 6, B);
  k.limb(v3(-0.12, y + 0.86, -0.48), v3(-0.05, y + 1.5, -0.5), 0.07, 0.08, 6, B);
  k.sphere(0.08, -0.05, y + 1.52, -0.5, H, 0);
  k.limb(v3(-0.3, y + 1.4, -0.12), v3(-0.32, y + 0.95, -0.45), 0.08, 0.08, 6, B); // left arm on the knee
  // head bowed on the hand
  k.sphere(0.17, 0, y + 1.7, -0.45, B, 1, 1, 1.1, 1);
  k.limb(v3(0, y + 1.5, -0.3), v3(0, y + 1.62, -0.4), 0.09, 0.09, 6, B);
}

function stego(k: Kit) {
  // Steggie: the Natural History museum's stegosaurus, about 8 m nose to tail
  const G = 0x6d7b4a, D = 0x4c5733, P = 0xa0622f;
  k.box(4.0, 0.25, 1.8, 0, 0.12, 0, GRANITE_D);
  k.sphere(1.0, 0, 1.9, 0, G, 1, 1.9, 1.1, 0.85);
  for (const [x, z] of [[-1.1, -0.5], [-1.1, 0.5], [1.0, -0.5], [1.0, 0.5]]) k.limb(v3(x, 1.7, z), v3(x * 1.05, 0.25, z), 0.24, 0.2, 7, D);
  // neck and small head (toward -x), tail (toward +x) with four spikes
  k.limb(v3(-1.7, 1.8, 0), v3(-2.6, 1.15, 0), 0.4, 0.22, 7, G);
  k.sphere(0.3, -2.8, 1.1, 0, G, 1, 1.5, 0.8, 0.8);
  k.limb(v3(1.7, 1.9, 0), v3(3.9, 1.2, 0), 0.45, 0.08, 7, G);
  for (const s of [-1, 1]) for (const x of [3.4, 3.8]) k.limb(v3(x, 1.25, 0), v3(x + 0.35, 1.75, s * 0.6), 0.07, 0.01, 4, P);
  // plates along the back, alternating
  for (let i = 0; i < 9; i++) {
    const x = -2.1 + i * 0.55, h = 0.45 + Math.sin((i / 8) * Math.PI) * 0.5, top = 1.9 + Math.sin(((x + 2.3) / 6) * Math.PI) * 1.05;
    const geoK = new Kit().box(0.45, h, 0.08, 0, 0, 0, P).build();
    geoK.rotateX((i % 2 ? 1 : -1) * 0.18);
    geoK.translate(x, top + h * 0.35, (i % 2 ? 1 : -1) * 0.12);
    k.add(geoK, P);
  }
}

function hand(k: Kit) {
  // Judy's Hand Pavilion (Tony Tasset, 2018): a silver hand about 7.6 m tall, palm down like a roof with the heel 2.3 m
  // up, standing on its four fingertips and thumb; the cut forearm rises behind to the top. Fingers toward -z.
  const S = 0xc4c9ce;
  k.box(7.5, 0.15, 8.0, 0, 0.075, -0.6, 0x9c9a94);
  const palm = new Kit().box(3.2, 0.85, 3.1, 0, 0, 0, S).build();
  palm.rotateX(-0.22); // knuckle end (-z) a little higher
  palm.translate(0, 3.15, -0.2);
  k.add(palm, S);
  k.sphere(1.0, 0, 3.0, 1.1, S, 1, 1.55, 0.5, 0.9); // heel pad
  // forearm: from the back of the hand up and back to the cut at 7.6 m
  k.limb(v3(0, 3.2, 1.0), v3(0, 7.6, 2.6), 1.15, 1.05, 14, S);
  k.cyl(1.05, 1.05, 0.05, 14, 0, 7.55, 2.6, 0xaeb3b8);
  // fingers: knuckle -> middle joint (arched up) -> fingertip on the ground
  const fingers: [number, number, number][] = [[-1.2, -3.1, 0.36], [-0.4, -3.6, 0.4], [0.4, -3.6, 0.4], [1.2, -3.2, 0.36]];
  for (const [x, z, r] of fingers) {
    const kn = v3(x * 0.92, 3.55, -1.55), mid = v3(x * 1.02, 3.3, (z - 1.55) / 2 - 0.3), tip = v3(x * 1.08, 0.2, z);
    k.sphere(r * 1.05, kn.x, kn.y, kn.z, S, 1);
    k.limb(kn, mid, r * 1.05, r, 10, S);
    k.sphere(r, mid.x, mid.y, mid.z, S, 1);
    k.limb(mid, tip, r, r * 0.85, 10, S);
    k.sphere(r * 0.85, tip.x, tip.y + 0.05, tip.z, S, 1, 1, 0.7, 1.2);
  }
  // thumb out to the side and down
  const t0 = v3(1.5, 2.9, 0.5), t1 = v3(2.6, 2.0, -0.4), t2 = v3(2.9, 0.2, -1.3);
  k.limb(t0, t1, 0.55, 0.45, 10, S);
  k.sphere(0.45, t1.x, t1.y, t1.z, S, 1);
  k.limb(t1, t2, 0.45, 0.4, 10, S);
  k.sphere(0.4, t2.x, t2.y + 0.05, t2.z, S, 1, 1, 0.7, 1.2);
}

// Boulder: an irregular icosphere; painted = random bright patches of the many coats of paint.
function boulder(parts: THREE.BufferGeometry[], m: THREE.Matrix4, w: number, h: number, seed: number, painted: boolean) {
  let g: THREE.BufferGeometry = new THREE.IcosahedronGeometry(1, 2);
  g = g.toNonIndexed();
  g.deleteAttribute("uv");
  const p = g.getAttribute("position") as THREE.BufferAttribute;
  const rnd = mulberry(seed);
  const bump = new Map<string, number>();
  for (let i = 0; i < p.count; i++) {
    const key = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
    let b = bump.get(key);
    if (b === undefined) bump.set(key, (b = 0.82 + rnd() * 0.3));
    const y = p.getY(i);
    p.setXYZ(i, p.getX(i) * w * b, Math.max(-0.15, y) * h * b, p.getZ(i) * w * 0.75 * b);
  }
  g.computeVertexNormals();
  const col = new Float32Array(p.count * 3);
  const PAL = [0xe23b3b, 0xf3c623, 0x2f6fd6, 0x2fae5c, 0xffffff, 0xf07a1f, 0x8e44c9, 0x0a304e, 0xff79b0, 0x111111];
  const c = new THREE.Color();
  for (let t = 0; t < p.count; t += 3) {
    // painted: patches by direction so neighbouring faces share a colour (a coat over one side)
    const cx = p.getX(t) + p.getX(t + 1) + p.getX(t + 2), cy = p.getY(t) + p.getY(t + 1) + p.getY(t + 2), cz = p.getZ(t) + p.getZ(t + 1) + p.getZ(t + 2);
    if (painted) {
      const cell = Math.floor((Math.atan2(cz, cx) + Math.PI) * 0.95) * 7 + Math.floor(cy * 0.7 + 3);
      c.set(PAL[Math.abs(cell * 31 + seed) % PAL.length]);
    } else c.set(GRANITE).multiplyScalar(0.85 + ((t * 7919) % 13) / 60);
    for (let j = 0; j < 3; j++) col.set([c.r, c.g, c.b], (t + j) * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.applyMatrix4(m);
  parts.push(g);
}

function stele(k: Kit, v: number) {
  const w = [1.6, 1.0, 2.2, 1.2][v], h = [1.2, 1.6, 0.9, 1.0][v];
  k.box(w + 0.4, 0.2, 0.9, 0, 0.1, 0, GRANITE);
  k.box(w, h, 0.3, 0, 0.2 + h / 2, 0, v % 2 ? GRANITE_D : 0x3b3a3c);
  k.box(w * 0.6, h * 0.45, 0.02, 0, 0.2 + h * 0.55, -0.16, BRONZE_HI); // plaque
}

function abstract(k: Kit, v: number, metal?: string) {
  const COL = [0x7a3d1c, 0xb9bec4, BLACK, 0xb32a22][v];
  const col = metal && /bronze/.test(metal) ? BRONZE : COL;
  k.box(1.6, 0.2, 1.6, 0, 0.1, 0, GRANITE);
  if (v === 0) {
    // weathering steel: stacked, tilted slabs
    k.box(1.2, 1.2, 0.25, 0, 0.8, 0, col, 0.3, 0, 0.2);
    k.box(1.0, 1.0, 0.25, 0.1, 1.85, 0.1, col, -0.5, 0, -0.35);
    k.box(0.8, 0.8, 0.25, -0.1, 2.7, 0, col, 0.9, 0, 0.5);
  } else if (v === 1) {
    // stainless ring on a post
    const ring = new THREE.TorusGeometry(1.0, 0.16, 8, 24);
    ring.translate(0, 2.0, 0);
    k.add(ring, col);
    k.box(0.25, 1.1, 0.25, 0, 0.75, 0, col);
  } else if (v === 2) {
    // black steel beams leaning together
    k.limb(v3(-0.6, 0.2, 0.2), v3(0.25, 3.2, -0.1), 0.15, 0.15, 4, col);
    k.limb(v3(0.6, 0.2, -0.2), v3(-0.2, 3.0, 0.1), 0.15, 0.15, 4, col);
    k.limb(v3(0.1, 0.2, 0.6), v3(0.0, 2.6, -0.3), 0.12, 0.12, 4, col);
  } else {
    // painted totem of planes
    for (let i = 0; i < 4; i++) k.box(1.1 - i * 0.15, 0.7, 0.12, 0, 0.55 + i * 0.7, 0, i % 2 ? 0xe0b52b : col, i * 0.6);
  }
}

// "Where Hope Is Born", the mosaic mother and baby that OSM calls Mort and Iris, outside MacDonald Women's Hospital.
function mother(k: Kit) {
  k.box(1.9, 0.6, 1.5, 0, 0.3, 0, 0xb59a7c);
  const egg = (rx: number, ry: number, rz: number, x: number, y: number, z: number, col: number) => {
    const g = new THREE.IcosahedronGeometry(1, 2);
    g.scale(rx, ry, rz);
    g.translate(x, y, z);
    k.add(g, col);
  };
  for (const x of [-0.24, 0.24]) k.limb(v3(x, 0.6, 0), v3(x, 1.2, 0), 0.17, 0.2, 8, 0xc9906f);
  // skirt in patches, flaring down
  for (let n = 0; n < 8; n++) {
    const a = (n * Math.PI) / 4, c = [0x5fa9a3, 0x9d7fb5, 0x7d9fc9, 0xb7c98a][n % 4];
    k.limb(v3(Math.sin(a) * 0.34, 1.05, Math.cos(a) * 0.26), v3(Math.sin(a) * 0.18, 1.95, Math.cos(a) * 0.14), 0.22, 0.17, 6, c);
  }
  egg(0.42, 0.5, 0.32, 0, 2.15, 0, 0x6fb0aa);
  k.limb(v3(-0.42, 2.45, 0), v3(-0.5, 1.95, -0.3), 0.15, 0.12, 7, 0xd98f96); // arms round the baby
  k.limb(v3(-0.5, 1.95, -0.3), v3(0.15, 1.95, -0.5), 0.12, 0.1, 7, 0xe0a880);
  k.limb(v3(0.42, 2.45, 0), v3(0.48, 2.05, -0.32), 0.15, 0.12, 7, 0x7d9fc9);
  egg(0.36, 0.2, 0.2, -0.1, 2.12, -0.46, 0xe7d9a8);
  egg(0.18, 0.18, 0.17, 0.26, 2.28, -0.46, 0xe9bd94);
  egg(0.52, 0.5, 0.36, 0.02, 2.95, 0.1, 0x9a6b86); // hair, as a round halo
  egg(0.3, 0.36, 0.26, 0, 2.86, -0.18, 0xe0a880);
}

function smith(k: Kit) {
  // Tony Smith: black faceted steel (Spitball, Source)
  k.box(3.2, 1.2, 1.6, 0, 0.9, 0, BLACK, 0.5, 0.4, 0.2);
  k.box(2.2, 1.0, 1.2, 0.7, 1.8, 0.3, BLACK, -0.3, 0.6, -0.5);
  k.box(1.6, 1.6, 0.9, -0.9, 1.0, -0.4, BLACK, 0.9, 0, 0.6);
}

function acrobats(k: Kit) {
  // Keith Haring: one figure upside down on the other, flat and red
  const R = 0xd8231f;
  k.box(1.6, 0.18, 1.0, 0, 0.09, 0, GRANITE);
  const f = (y: number, up: number) => {
    k.box(0.75, 1.1, 0.3, 0, y + up * 0.55, 0, R);
    k.sphere(0.32, 0, y + up * 1.45, 0, R, 1, 1, 1, 0.45);
    for (const s of [-1, 1]) {
      k.box(0.24, 0.85, 0.3, s * 0.22, y - up * 0.35, 0, R, 0, 0, s * 0.15);
      k.box(0.2, 0.75, 0.3, s * 0.6, y + up * 0.95, 0, R, 0, 0, s * up * 0.9);
    }
  };
  f(1.05, 1);
  f(3.55, -1);
}

function letters(k: Kit, v: number) {
  // Fletcher Benton's Alphabet Series: chunky black steel letters
  const col = BLACK;
  k.box(2.0, 0.15, 1.0, 0, 0.075, 0, GRANITE);
  if (v % 3 === 0) {
    // A
    k.box(0.4, 2.6, 0.4, -0.45, 1.3, 0, col, 0, 0, -0.33);
    k.box(0.4, 2.6, 0.4, 0.45, 1.3, 0, col, 0, 0, 0.33);
    k.box(1.0, 0.35, 0.4, 0, 1.0, 0, col);
  } else if (v % 3 === 1) {
    // B
    k.box(0.4, 2.4, 0.4, -0.55, 1.35, 0, col);
    for (const y of [0.7, 1.95]) {
      const t = new THREE.TorusGeometry(0.5, 0.2, 6, 14, Math.PI);
      t.rotateZ(-Math.PI / 2);
      t.translate(-0.4, y, 0);
      k.add(t, col);
    }
  } else {
    // O
    const t = new THREE.TorusGeometry(0.9, 0.3, 8, 20);
    t.translate(0, 1.2, 0);
    k.add(t, col);
  }
}

function sundial(k: Kit) {
  k.cyl(0.35, 0.45, 1.0, 10, 0, 0, 0, GRANITE);
  k.cyl(0.55, 0.55, 0.06, 16, 0, 1.0, 0, BRONZE_HI);
  k.box(0.04, 0.35, 0.5, 0, 1.2, 0, BRONZE, 0, -0.6);
}

function lion(k: Kit) {
  // stone guardian lion on a plinth
  const S = 0xb9b2a4;
  k.box(1.0, 0.8, 1.5, 0, 0.4, 0, GRANITE);
  k.sphere(0.45, 0, 1.25, 0.15, S, 1, 1, 0.9, 1.3);
  k.sphere(0.38, 0, 1.75, -0.35, S, 1, 1.1, 1.1, 1);
  for (const x of [-0.25, 0.25]) k.limb(v3(x, 1.4, -0.35), v3(x, 0.8, -0.55), 0.12, 0.1, 6, S);
}

function carving(k: Kit) {
  // Noguchi's granite carvings: rough blocks with a polished cut
  k.box(1.4, 1.1, 1.0, 0, 0.55, 0, GRANITE_D, 0.2);
  k.box(0.9, 0.08, 0.8, 0.1, 1.12, 0, 0xa7a49e, 0.2);
  k.box(0.8, 0.7, 0.7, 1.1, 0.35, 0.4, GRANITE, -0.4);
}

function zodiac(k: Kit) {
  // small bronze figure on a square pier (the zodiac set in the Fine Arts Garden)
  k.box(0.6, 1.0, 0.6, 0, 0.5, 0, MARBLE);
  k.sphere(0.3, 0, 1.3, 0, BRONZE, 1, 0.8, 1, 0.8);
  k.sphere(0.16, 0, 1.7, -0.05, BRONZE, 1);
}

function whale(k: Kit) {
  const C = 0x3b4752;
  k.box(1.2, 0.2, 1.0, 0, 0.1, 0, GRANITE);
  k.limb(v3(0, 0.2, 0), v3(0, 1.4, 0), 0.25, 0.15, 8, C);
  for (const s of [-1, 1]) {
    const f = new Kit().box(1.3, 0.12, 0.5, 0, 0, 0, C).build();
    f.rotateZ(s * 0.45);
    f.translate(s * 0.62, 1.65, 0);
    k.add(f, C);
  }
}

// The C-W-R-U letters: 8 ft (2.44 m) blue letters with aluminium sides on a 38 ft (11.6 m) concrete base.
function cwruLetters(parts: THREE.BufferGeometry[], m: THREE.Matrix4) {
  const H = 2.44;
  const C = new THREE.Shape();
  C.absarc(0, H / 2, H / 2, 0.75, Math.PI * 2 - 0.75, false);
  C.absarc(0, H / 2, H / 2 - 0.56, Math.PI * 2 - 0.75, 0.75, true);
  const W = new THREE.Shape([[-1.35, H], [-0.82, H], [-0.47, 0.85], [-0.16, H], [0.16, H], [0.47, 0.85], [0.82, H], [1.35, H], [0.75, 0], [0.22, 0], [0, 1.0], [-0.22, 0], [-0.75, 0]].map(([x, y]) => new THREE.Vector2(x, y)));
  const R = new THREE.Shape();
  R.moveTo(-1.0, 0);
  R.lineTo(-1.0, H);
  R.lineTo(0.05, H);
  R.absarc(0.05, H - 0.66, 0.66, Math.PI / 2, -Math.PI / 2, true);
  R.lineTo(0.15, H - 1.32);
  R.lineTo(1.0, 0);
  R.lineTo(0.38, 0);
  R.lineTo(-0.38, H - 1.32);
  R.lineTo(-0.45, H - 1.32);
  R.lineTo(-0.45, 0);
  const Rh = new THREE.Path();
  Rh.moveTo(-0.45, H - 0.98);
  Rh.lineTo(0.05, H - 0.98);
  Rh.absarc(0.05, H - 0.66, 0.32, -Math.PI / 2, Math.PI / 2, false);
  Rh.lineTo(-0.45, H - 0.34);
  R.holes.push(Rh);
  const U = new THREE.Shape();
  U.moveTo(-1.0, H);
  U.lineTo(-0.44, H);
  U.lineTo(-0.44, 1.0);
  U.absarc(0, 1.0, 0.44, Math.PI, Math.PI * 2, false);
  U.lineTo(0.44, H);
  U.lineTo(1.0, H);
  U.lineTo(1.0, 1.0);
  U.absarc(0, 1.0, 1.0, 0, -Math.PI, true);
  const k = new Kit();
  k.box(11.6, 0.45, 2.0, 0, 0.225, 0, 0xc8c4bb); // the 38 ft base
  k.box(11.0, 0.12, 1.4, 0, 0.5, 0, 0x8d9096);
  let x = -4.05;
  for (const s of [C, W, R, U]) {
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.45, bevelEnabled: false, curveSegments: 10 });
    const back = g.clone();
    g.translate(x, 0.56, 0.02);
    k.add(g, 0x0a4a8f); // CWRU blue face (read from +z here; the whole sign turns around below)
    back.scale(1, 1, 0.5);
    back.translate(x, 0.56, -0.23);
    k.add(back, 0xa9adb3); // aluminium back
    x += 2.7;
  }
  const g = k.build();
  g.rotateY(Math.PI); // letters face local -z, toward Euclid
  g.applyMatrix4(m);
  parts.push(g);
}

type Spec = { k: Kit; foot: [number, number, number] };

/** A piece whose mapped point falls on a street stands just behind the kerb instead. */
function offRoad<T extends { x: number; z: number }>(a: T): T {
  let { x, z } = a;
  for (const p of CAMPUS.paths) {
    if (p.kind !== "road" && p.kind !== "major") continue;
    for (let i = 0; i + 1 < p.pts.length; i++) {
      const [ax, az] = p.pts[i], ex = p.pts[i + 1][0] - ax, ez = p.pts[i + 1][1] - az, l2 = ex * ex + ez * ez || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / l2)), dx = x - ax - ex * t, dz = z - az - ez * t, d = Math.hypot(dx, dz), want = p.width / 2 + 1.1;
      if (d < want && d > 0.2) (x += (dx / d) * (want - d)), (z += (dz / d) * (want - d));
    }
  }
  return x === a.x && z === a.z ? a : { ...a, x, z };
}

export function createArt(data: StreetData, terrain: Terrain): Art {
  const pave = pavementOf(CAMPUS);
  // off every walk and drive too: the whole piece moves, with its collider, up to 6 m
  const offPaving = (g: THREE.BufferGeometry[], y: number, boxes: Collider[]) => {
    // (heights from the lowest ground under the piece: on a slope its low parts stand clear of the walk below them)
    for (const q of g) {
      q.computeBoundingBox();
      const b = q.boundingBox!;
      for (const [x, z] of [[b.min.x, b.min.z], [b.max.x, b.min.z], [b.min.x, b.max.z], [b.max.x, b.max.z]]) y = Math.min(y, terrain.at(x, z));
    }
    const pts = g.flatMap((q) => { const f = q.index ? q.toNonIndexed() : q; return standing(f.attributes.position.array, 0, f.attributes.position.count * 3, y); });
    const to = pave.shift(pts, 6, () => true);
    if (!to || (!to[0] && !to[1])) return;
    const dy = pts.length ? terrain.at(pts[0] + to[0], pts[1] + to[1]) - terrain.at(pts[0], pts[1]) : 0;
    for (const q of g) q.translate(to[0], dy, to[1]);
    for (const c of boxes) (c.minX += to[0]), (c.maxX += to[0]), (c.minZ += to[1]), (c.maxZ += to[1]), (c.minY += dy), (c.maxY += dy);
  };
  const group = new THREE.Group();
  group.name = "art";
  const parts: THREE.BufferGeometry[] = [];
  const colliders: Collider[] = [];
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  let from = 0, box0 = 0, y0 = 0;
  const settle = () => {
    offPaving(parts.slice(from), y0, colliders.slice(box0));
    from = parts.length;
    box0 = colliders.length;
  };
  for (const a0 of data.art) {
    settle();
    const a = offRoad(a0);
    const y = (y0 = terrain.at(a.x, a.z));
    q.setFromAxisAngle(up, a.y);
    m.compose(p.set(a.x, y, a.z), q, one);
    let spec: Spec | null = null;
    const v = a.v ?? 0;
    const K = new Kit();
    switch (a.k) {
      case "thinker": thinker(K); spec = { k: K, foot: [1.2, 1.2, 4] }; break;
      case "stego": stego(K); spec = { k: K, foot: [5.0, 1.4, 4] }; break;
      case "hand": spec = null; break;
      case "figure": {
        const stone = a.m === "stone" || /Columbus/.test(a.n || "");
        figure(K, /Colavito|Doc Oc|Ugly/.test(a.n || "") ? 0.5 : 2.0, stone ? 0xd2ccbd : BRONZE, /Hanna|Kosciuszko|Johnson|Rice/.test(a.n || "") ? 1.25 : 1, stone ? 0xa8a296 : GRANITE);
        spec = { k: K, foot: [0.7, 0.7, 4.5] };
        break;
      }
      case "stele": stele(K, v); spec = { k: K, foot: [1.0, 0.45, 1.6] }; break;
      case "smith": smith(K); spec = { k: K, foot: [1.7, 1.2, 2.6] }; break;
      case "acrobats": acrobats(K); spec = { k: K, foot: [0.9, 0.5, 4.5] }; break;
      case "letters": letters(K, v); spec = { k: K, foot: [1.0, 0.5, 2.6] }; break;
      case "sundial": sundial(K); spec = { k: K, foot: [0.5, 0.5, 1.2] }; break;
      case "lion": lion(K); spec = { k: K, foot: [0.5, 0.75, 2] }; break;
      case "carving": carving(K); spec = { k: K, foot: [1.2, 0.8, 1.1] }; break;
      case "zodiac": zodiac(K); spec = { k: K, foot: [0.3, 0.3, 1.8] }; break;
      case "whale": whale(K); spec = { k: K, foot: [0.6, 0.5, 2] }; break;
      case "abstract": if (a.n === "Mort and Iris") mother(K); else abstract(K, v, a.m); spec = { k: K, foot: [0.8, 0.8, 3] }; break;
      case "boulder":
      case "painted": {
        const big = a.k === "painted" ? 1.25 : /Michelson/.test(a.n || "") ? 0.9 : 0.75;
        boulder(parts, m, big * 1.2, big * (a.k === "painted" ? 1.15 : 0.8), Math.round(a.x * 7 + a.z * 13), a.k === "painted");
        if (/Michelson/.test(a.n || "")) {
          // bronze plaque on its face
          const pk = new Kit().box(0.6, 0.4, 0.04, 0, 0.5, -0.82, BRONZE_HI, 0, -0.35).build();
          pk.applyMatrix4(m);
          parts.push(pk);
        }
        colliders.push(box(a.x, a.z, big * 1.2, y, big * 1.1));
        continue;
      }
      case "cwru":
        cwruLetters(parts, m);
        colliders.push(...rotBoxes(a.x, a.z, a.y, 5.8, 1.0, y, 3.0));
        continue;
    }
    if (a.k === "hand") {
      hand(K);
      // fingers and thumb as small posts, so people walk under the palm
      for (const [lx, lz] of [[-1.3, -3.1], [-0.43, -3.6], [0.43, -3.6], [1.3, -3.2], [2.9, -1.3]]) {
        const [wx, wz] = rot(lx, lz, a.y);
        colliders.push(box(a.x + wx, a.z + wz, 0.35, y, 3));
      }
      const [wx, wz] = rot(0, 1.8, a.y);
      colliders.push({ minX: a.x + wx - 1.2, minY: y + 0, minZ: a.z + wz - 1.2, maxX: a.x + wx + 1.2, maxY: y + 7.6, maxZ: a.z + wz + 1.2 }); // forearm (the palm above stays open to walk under)
    }
    const g = K.build();
    if (a.k === "stego") g.scale(1.4, 1.4, 1.4); // Steggie is about 11 m long
    g.applyMatrix4(m);
    parts.push(g);
    if (spec) colliders.push(...rotBoxes(a.x, a.z, a.y, spec.foot[0], spec.foot[1], y, spec.foot[2]));
  }
  settle();
  const geo = mergeGeometries(parts, false)!;
  for (const g of parts) g.dispose();
  geo.computeBoundingSphere();
  const mat = addSnow(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.25 }), 0.6, "art");
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = "art-pieces";
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
  return {
    group,
    colliders,
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}

function rot(x: number, z: number, yaw: number): [number, number] {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return [x * c + z * s, -x * s + z * c];
}
function box(x: number, z: number, r: number, y: number, h: number): Collider {
  return { minX: x - r, minY: y - 0.2, minZ: z - r, maxX: x + r, maxY: y + h, maxZ: z + r };
}
// AABB of a rotated rectangle, split along its long axis so a diagonal piece does not block a big square
function rotBoxes(x: number, z: number, yaw: number, hx: number, hz: number, y: number, h: number): Collider[] {
  const out: Collider[] = [];
  const n = Math.max(1, Math.round(Math.max(hx, hz) / Math.max(0.5, Math.min(hx, hz))));
  const alongX = hx >= hz;
  for (let i = 0; i < n; i++) {
    const t = ((i + 0.5) / n) * 2 - 1;
    const [ox, oz] = rot(alongX ? t * hx : 0, alongX ? 0 : t * hz, yaw);
    const ex = alongX ? hx / n : hx, ez = alongX ? hz : hz / n;
    const c = Math.abs(Math.cos(yaw)), s = Math.abs(Math.sin(yaw));
    const ax = ex * c + ez * s, az = ex * s + ez * c;
    out.push({ minX: x + ox - ax, minY: y - 0.2, minZ: z + oz - az, maxX: x + ox + ax, maxY: y + h, maxZ: z + oz + az });
  }
  return out;
}

function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export { rot, rotBoxes };
