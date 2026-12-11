// Small outdoor things: the prototypes (benches, bins, chess-pawn bollards, stop signs, cabinets, dumpsters, chairs...)
// and the hand-placed list, place by place. Local -z is the front of every model. Sources: memory/cwru-details.md.

import * as THREE from "three";
import type { XZ } from "./contracts";
import { B_BUILD, B_PATH, B_ROAD, B_THING, B_WATER, block, M_LAWN, nearPath, yawTo, type Site } from "./details-kit";
import { NAVY } from "./details-signs";
import { face } from "./type";
import { Kit } from "./world-kit";
import { rot } from "./world-art";

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const BLACK = 0x1a1c1e, GALV = 0x9aa0a6, WOOD = 0x9a6a41, CONC = 0xb7b1a5;

/** name -> [geometry, half x, half z, height (0 = no collider), near only?] */
type Proto = { g: THREE.BufferGeometry; hx: number; hz: number; h: number; near: boolean };
export type Protos = Record<string, Proto>;

export function makeProtos(): Protos {
  const out: Protos = {};
  const add = (name: string, hx: number, hz: number, h: number, f: (k: Kit) => void, near = false) => {
    const k = new Kit();
    f(k);
    out[name] = { g: k.build(), hx, hz, h, near };
  };
  // -- seats and tables
  add("quadbench", 0.95, 0.35, 0.85, (k) => {
    for (let i = 0; i < 5; i++) k.box(1.85, 0.035, 0.075, 0, 0.45 - i * 0.004, -0.21 + i * 0.09, WOOD);
    for (let i = 0; i < 4; i++) k.box(1.85, 0.075, 0.03, 0, 0.55 + i * 0.09, 0.23 + i * 0.025, WOOD, 0, -0.26);
    for (const x of [-0.8, 0.8]) {
      k.box(0.06, 0.03, 0.56, x, 0.41, 0.0, 0x4a4e52);
      k.box(0.06, 0.45, 0.05, x, 0.22, -0.22, 0x4a4e52);
      k.box(0.06, 0.9, 0.05, x, 0.45, 0.25, 0x4a4e52, 0, -0.16);
      k.box(0.06, 0.03, 0.46, x, 0.64, 0.0, 0x4a4e52);
      k.box(0.06, 0.2, 0.04, x, 0.54, -0.22, 0x4a4e52);
    }
  });
  add("stool", 0.27, 0.27, 0.45, (k) => k.cyl(0.26, 0.22, 0.42, 12, 0, 0, 0, 0x9c978c).cyl(0.27, 0.27, 0.05, 12, 0, 0.42, 0, 0xa9a498));
  add("metaltable", 0.95, 0.9, 0.78, (k) => {
    k.box(1.15, 0.04, 1.15, 0, 0.74, 0, BLACK);
    for (let i = -4; i <= 4; i++) k.box(0.03, 0.012, 1.1, i * 0.125, 0.766, 0, 0x2c2f32);
    k.cyl(0.07, 0.07, 0.72, 8, 0, 0.02, 0, BLACK);
    for (const a of [0, 1, 2, 3]) {
      const x = Math.sin((a * Math.PI) / 2), z = Math.cos((a * Math.PI) / 2);
      k.box(a % 2 ? 0.32 : 0.95, 0.04, a % 2 ? 0.95 : 0.32, x * 0.88, 0.45, z * 0.88, BLACK);
      k.limb(v(x * 0.06, 0.2, z * 0.06), v(x * 0.85, 0.43, z * 0.85), 0.03, 0.03, 5, BLACK);
    }
  });
  add("adirondack", 0.4, 0.42, 0.5, (k) => {
    const C = 0x1c4f9c;
    for (let i = 0; i < 5; i++) k.box(0.1, 0.95, 0.025, -0.23 + i * 0.115, 0.68 + (i === 2 ? 0.05 : Math.abs(i - 2) === 1 ? 0.03 : 0), 0.3, C, 0, 0.38);
    for (let i = 0; i < 5; i++) k.box(0.56, 0.025, 0.09, 0, 0.36 - i * 0.025, -0.3 + i * 0.11, C);
    for (const x of [-0.34, 0.34]) {
      k.box(0.14, 0.03, 0.68, x, 0.56, -0.06, C);
      k.box(0.03, 0.56, 0.1, x * 0.95, 0.28, -0.32, C);
      k.box(0.03, 0.12, 0.95, x * 0.9, 0.24, 0.05, C, 0, -0.25);
    }
  });
  add("lounger", 0.45, 0.95, 0.5, (k) => {
    for (let i = 0; i < 12; i++) {
      const t = i / 11, z = -0.85 + t * 1.7, y = 0.35 + Math.sin(t * 3.1 + 0.4) * 0.16 + (t > 0.7 ? (t - 0.7) * 0.9 : 0);
      k.box(0.75, 0.02, 0.02, 0, y, z, 0xb9bec3);
      if (i % 4 === 1) for (const x of [-0.36, 0.36]) k.box(0.025, y, 0.025, x, y / 2, z, 0xb9bec3);
    }
  });
  // -- bins
  add("domebin", 0.32, 0.32, 1.05, (k) => {
    k.cyl(0.3, 0.28, 0.82, 14, 0, 0, 0, 0x8c8579);
    for (let i = 0; i < 34; i++) {
      const a = i * 2.4, y = 0.05 + ((i * 0.618) % 1) * 0.74;
      k.box(0.05, 0.04, 0.02, Math.cos(a) * 0.293, y, Math.sin(a) * 0.293, [0x8a8175, 0xc4bcae, 0x766d62][i % 3], -a + Math.PI / 2);
    }
    k.cyl(0.32, 0.32, 0.05, 14, 0, 0.82, 0, 0x73777b);
    k.sphere(0.3, 0, 0.87, 0, 0x7f8387, 1, 1, 0.75, 1);
    k.box(0.28, 0.14, 0.1, 0, 0.94, -0.24, 0x0c0d0e);
  });
  add("bluebin", 0.3, 0.3, 1.0, (k) => {
    k.cyl(0.29, 0.24, 0.85, 14, 0, 0, 0, 0x1556b8);
    for (let i = 0; i < 14; i++) k.box(0.02, 0.7, 0.02, Math.cos(i * 0.449) * 0.275, 0.45, Math.sin(i * 0.449) * 0.275, 0x0f4494);
    k.cyl(0.31, 0.31, 0.06, 14, 0, 0.85, 0, 0x0f4494);
    k.cyl(0.17, 0.17, 0.02, 12, 0, 0.91, 0, 0x08090a);
  });
  add("dumpster", 1.0, 0.85, 1.4, (k) => {
    const C = 0x191b1c;
    k.box(1.9, 1.15, 1.5, 0, 0.72, 0, C);
    k.box(1.96, 0.08, 1.56, 0, 1.3, 0, 0x262a2c);
    k.box(0.96, 0.05, 1.5, -0.48, 1.38, 0.05, 0x0f1011, 0, 0.05);
    k.box(0.96, 0.05, 1.5, 0.48, 1.38, 0.05, 0x0f1011, 0, 0.05);
    for (const x of [-1, 1]) k.box(0.08, 0.18, 1.1, x * 0.99, 0.85, 0, 0x2c3033);
    for (const x of [-0.8, 0.8]) for (const z of [-0.6, 0.6]) k.cyl(0.07, 0.07, 0.12, 6, x, 0, z, 0x0a0a0a);
    k.box(0.5, 0.3, 0.01, 0, 0.85, -0.76, 0xe8e6df);
  });
  add("saltbin", 0.5, 0.35, 0.75, (k) => {
    k.box(0.95, 0.5, 0.6, 0, 0.27, 0, 0xd8b21f);
    k.box(1.0, 0.16, 0.66, 0, 0.6, 0.02, 0xe3bd2b, 0, 0.12);
  });
  add("saltbucket", 0, 0, 0, (k) => k.cyl(0.16, 0.14, 0.36, 10, 0, 0, 0, 0xe5e2da).cyl(0.17, 0.17, 0.03, 10, 0, 0.36, 0, 0x2a5fb0), true);
  // -- posts
  add("pawn", 0.2, 0.2, 0.95, (k) => {
    const C = 0xa49e91;
    k.cyl(0.21, 0.23, 0.1, 12, 0, 0, 0, C);
    k.cyl(0.13, 0.19, 0.18, 12, 0, 0.1, 0, C);
    k.cyl(0.1, 0.13, 0.36, 12, 0, 0.28, 0, C);
    k.cyl(0.17, 0.11, 0.06, 12, 0, 0.64, 0, C);
    k.sphere(0.155, 0, 0.83, 0, C, 1);
  });
  add("bollardsteel", 0.12, 0.12, 0.95, (k) => k.cyl(0.085, 0.085, 0.95, 10, 0, 0, 0, 0x2b2e31).cyl(0.09, 0.09, 0.04, 10, 0, 0.85, 0, 0xb5b9bd));
  add("signpost", 0.06, 0.06, 2.4, (k) => k.box(0.05, 2.75, 0.035, 0, 1.35, 0, GALV));
  add("stop", 0.06, 0.06, 2.4, (k) => {
    k.box(0.05, 2.95, 0.035, 0, 1.45, 0.02, GALV);
    const o = (c: number, r: number, z: number) => {
      const g = new THREE.CylinderGeometry(r, r, 0.012, 8);
      g.rotateY(Math.PI / 8);
      g.rotateX(Math.PI / 2);
      g.translate(0, 2.5, z);
      k.add(g, c);
    };
    o(0xf4f4f2, 0.41, -0.008);
    o(0xb3140f, 0.385, -0.014);
    o(0x9aa0a6, 0.41, 0.0);
  });
  add("meter", 0.15, 0.12, 1.5, (k) => {
    k.cyl(0.04, 0.045, 1.05, 8, 0, 0, 0, 0x5d6266);
    k.box(0.5, 0.05, 0.06, 0, 1.06, 0, 0x5d6266);
    for (const x of [-0.17, 0.17]) {
      k.box(0.16, 0.24, 0.12, x, 1.22, 0, 0x8b8a72);
      k.cyl(0.08, 0.08, 0.03, 10, x, 1.34, 0, 0x8b8a72);
      k.sphere(0.08, x, 1.36, 0, 0x7a7963, 1, 1, 0.8, 0.75);
      for (const s of [-1, 1]) k.box(0.1, 0.07, 0.005, x, 1.32, s * 0.062, 0xb9c4c0);
    }
  });
  add("cabinet", 0.4, 0.3, 1.5, (k) => {
    k.box(0.95, 0.14, 0.75, 0, 0.07, 0, CONC);
    k.box(0.75, 1.35, 0.55, 0, 0.8, 0, 0x7f868a);
    k.box(0.79, 0.04, 0.6, 0, 1.49, 0, 0x757c80);
    k.box(0.68, 1.2, 0.01, 0, 0.8, -0.28, 0x8a9195);
    k.box(0.03, 0.12, 0.03, 0.25, 0.8, -0.3, 0x3a3e42);
    for (let i = 0; i < 4; i++) k.box(0.3, 0.015, 0.012, 0, 0.32 + i * 0.04, -0.286, 0x777c80);
  });
  add("transformer", 0.95, 0.85, 1.35, (k) => {
    k.box(2.0, 0.16, 1.8, 0, 0.05, 0, CONC);
    k.box(1.6, 1.2, 1.2, 0, 0.72, 0.1, 0x3f5a46);
    k.box(1.64, 0.1, 1.3, 0, 1.33, 0.05, 0x3a5341);
    for (const x of [-0.4, 0.4]) k.box(0.74, 1.05, 0.02, x, 0.72, -0.52, 0x46644e);
    for (let i = 0; i < 9; i++) for (const s of [-1, 1]) k.box(0.1, 0.85, 0.03, s * 0.86, 0.75, -0.35 + i * 0.12, 0x38503f);
    k.box(0.24, 0.16, 0.005, 0.4, 0.95, -0.535, 0xe0a21f);
    k.box(0.06, 0.06, 0.05, 0.06, 0.7, -0.55, 0x8f9499);
    for (const x of [-1.15, 1.15]) k.cyl(0.07, 0.07, 1.0, 8, x, 0, -0.9, 0xe0b92a);
  });
  add("vent", 0.5, 0.5, 0.9, (k) => k.cyl(0.36, 0.36, 0.7, 12, 0, 0, 0, 0x8c9296).cone(0.52, 0.28, 12, 0, 0.72, 0, 0x7c8286));
  add("sundial", 0.4, 0.4, 1.1, (k) => {
    k.cyl(0.55, 0.6, 0.15, 8, 0, 0, 0, 0xb5aa95);
    k.cyl(0.26, 0.36, 0.15, 8, 0, 0.15, 0, 0xb5aa95);
    k.cyl(0.17, 0.24, 0.6, 8, 0, 0.3, 0, 0xbdb29c);
    k.cyl(0.36, 0.26, 0.12, 8, 0, 0.9, 0, 0xb5aa95);
    k.cyl(0.24, 0.24, 0.02, 16, 0, 1.02, 0, 0x4d6b55);
    k.box(0.015, 0.2, 0.22, 0, 1.1, 0, 0x4d6b55, 0, 0.5);
  });
  add("planter", 0.55, 0.55, 0.6, (k) => {
    k.cyl(0.55, 0.4, 0.55, 14, 0, 0, 0, 0x5a5e62);
    k.cyl(0.58, 0.58, 0.05, 14, 0, 0.52, 0, 0x4d5155);
    for (let i = 0; i < 9; i++) k.sphere(0.2, Math.cos(i * 0.7) * 0.28, 0.66 + (i % 3) * 0.05, Math.sin(i * 0.7) * 0.28, [0x2f4a26, 0x3d5a2d, 0x27401f][i % 3], 0);
    k.cone(0.22, 0.85, 7, 0, 0.6, 0, 0x2c4724);
  });
  add("newsbox", 0.25, 0.25, 1.1, (k) => {
    k.box(0.46, 0.75, 0.42, 0, 0.72, 0, 0x15407f);
    k.box(0.5, 0.06, 0.46, 0, 1.12, 0, 0x0f3064);
    k.box(0.36, 0.4, 0.01, 0, 0.85, -0.215, 0xd9dde0);
    k.box(0.08, 0.34, 0.08, 0, 0.17, 0, BLACK);
    k.box(0.42, 0.04, 0.38, 0, 0.02, 0, BLACK);
  });
  add("aframe", 0.34, 0.3, 1.0, (k) => {
    for (const s of [-1, 1]) k.box(0.64, 1.0, 0.03, 0, 0.5, s * 0.17, 0xe9eaeb, 0, s * 0.2);
  });
  add("lawnsign", 0, 0, 0, (k) => {
    for (const x of [-0.18, 0.18]) k.box(0.012, 0.75, 0.012, x, 0.36, 0, GALV);
    k.box(0.6, 0.45, 0.012, 0, 0.68, 0, 0xf2f2f0);
  }, true);
  add("plaque", 0, 0, 0, (k) => {
    k.box(0.62, 0.24, 0.42, 0, 0.08, 0, 0x8c877d, 0, 0.28);
    k.box(0.5, 0.012, 0.3, 0, 0.205, -0.012, 0x6b5527, 0, 0.28);
    for (let i = 0; i < 5; i++) k.box(i ? 0.34 - (i % 2) * 0.08 : 0.4, 0.004, 0.02, 0, 0.215 - i * 0.0155 + 0.032, -0.1 + i * 0.052 + 0.0, 0xc7a85a, 0, 0.28);
  }, true);
  add("busshelter", 2.0, 0.75, 2.5, (k) => {
    // RTA local stop: dark bronze frame, glass on three sides, white barrel-vault roof, bench, ad panel
    const B = 0x3b332b, L = 3.9, D = 1.5;
    for (const x of [-L / 2, -L / 6, L / 6, L / 2]) k.box(0.07, 2.2, 0.07, x, 1.1, D / 2, B);
    for (const x of [-L / 2, L / 2]) k.box(0.07, 2.2, 0.07, x, 1.1, -D / 2, B);
    k.box(L + 0.1, 0.12, 0.1, 0, 2.2, D / 2, B);
    k.box(L + 0.1, 0.12, 0.1, 0, 2.2, -D / 2, B);
    for (const x of [-L / 2, L / 2]) k.box(0.1, 0.12, D, x, 2.2, 0, B);
    for (let i = 0; i < 6; i++) {
      const a = -0.95 + i * 0.38, z = Math.sin(a) * 0.92, y = 2.02 + Math.cos(a) * 0.62;
      k.box(L + 0.3, 0.05, 0.38, 0, y, z, 0xe8e8e4, 0, a);
    }
    k.box(L - 0.1, 1.7, 0.015, 0, 1.2, D / 2, 0x9db4bd);
    k.box(0.015, 1.7, D * 0.7, L / 2, 1.2, 0.2, 0x9db4bd);
    k.box(0.06, 1.75, D * 0.75, -L / 2, 1.2, 0.1, 0xd8d2c2);
    k.box(0.08, 1.85, D * 0.8, -L / 2, 1.2, 0.1, B);
    k.box(1.9, 0.05, 0.4, 0.3, 0.46, 0.42, B);
    for (const x of [-0.5, 1.1]) k.box(0.06, 0.44, 0.3, x, 0.22, 0.42, B);
  });
  add("hlstation", 0, 0, 0, (k) => {
    // HealthLine kerb station: paved pad with a yellow edge, glass windscreen, thin steel roof lifting to the street
    const ST = 0xa9b0b5;
    k.box(14, 0.5, 2.9, 0, -0.2, 0, 0xb3aea4);
    k.box(14, 0.02, 0.5, 0, 0.06, -1.18, 0xd8b23a);
    for (let i = 0; i < 5; i++) k.box(0.1, 2.75, 0.1, -4.6 + i * 2.3, 1.4, 0.95, ST);
    for (let i = 0; i < 4; i++) k.box(2.1, 1.75, 0.02, -3.45 + i * 2.3, 1.35, 0.95, 0x6f858e);
    for (const y of [0.45, 2.25]) k.box(9.3, 0.06, 0.06, 0, y, 0.95, ST);
    for (let i = 0; i < 5; i++) {
      k.limb(new THREE.Vector3(-4.6 + i * 2.3, 2.6, 0.95), new THREE.Vector3(-4.6 + i * 2.3, 3.1, -0.95), 0.06, 0.035, 6, ST);
    }
    for (let i = 0; i < 5; i++) {
      const u = i / 4, z = 1.25 - u * 2.35, y = 2.72 + u * 0.28 + u * u * 0.22;
      k.box(10.4, 0.04, 0.64, 0, y, z, i === 0 || i === 4 ? 0x8d9499 : 0xc9ced0, 0, 0.12 + u * 0.18);
    }
    k.box(2.6, 0.06, 0.42, -2.6, 0.48, 0.6, 0x6f767b);
    for (const x of [-3.7, -1.5]) k.box(0.06, 0.45, 0.36, x, 0.24, 0.6, 0x6f767b);
    k.box(2.0, 0.06, 0.12, 2.2, 0.85, 0.7, ST);
    for (const x of [1.4, 3.0]) k.box(0.05, 0.85, 0.05, x, 0.43, 0.7, ST);
    k.box(0.7, 1.6, 0.5, 5.6, 0.82, 0.75, 0x3f4a57); // fare machine
    k.box(0.5, 0.36, 0.02, 5.6, 1.25, 0.49, 0x86b7d6);
    k.box(0.62, 3.7, 0.2, -6.3, 1.85, 0.6, ST); // pylon
    k.box(0.66, 0.14, 0.24, -6.3, 3.74, 0.6, 0x2b5f8f);
    k.cyl(0.26, 0.24, 0.85, 12, 6.5, 0.05, 0.7, 0x2a2c2e); // bin
  });
  add("hazardbar", 0.95, 0.3, 1.0, (k) => {
    for (const x of [-0.75, 0.75]) for (const s of [-1, 1]) k.box(0.05, 1.05, 0.05, x, 0.5, s * 0.18, 0xd8d8d4, 0, s * 0.28);
    for (const y of [0.9, 0.5]) {
      k.box(1.8, 0.2, 0.03, 0, y, -0.1, 0xf0efe9);
      for (let i = 0; i < 6; i++) k.box(0.14, 0.2, 0.034, -0.75 + i * 0.3, y, -0.1, 0xe06414, 0, 0, 0);
    }
  });
  add("cone", 0, 0, 0, (k) => k.box(0.36, 0.03, 0.36, 0, 0.015, 0, 0x2a2420).cone(0.14, 0.68, 10, 0, 0.03, 0, 0xe25a12).cyl(0.075, 0.1, 0.1, 10, 0, 0.3, 0, 0xf2f2ee), true);
  add("reader", 0, 0, 0, (k) => k.box(0.1, 0.16, 0.035, 0, 1.12, -0.018, 0x15171a).box(0.05, 0.008, 0.004, 0, 1.18, -0.037, 0x2ad06a), true);
  add("adabutton", 0, 0, 0, (k) => k.box(0.13, 0.13, 0.03, 0, 1.0, -0.015, 0x2a5fb0).box(0.11, 0.11, 0.008, 0, 1.0, -0.034, 0xc9ccd0).box(0.05, 0.06, 0.004, 0, 1.0, -0.04, 0x2a5fb0), true);
  add("adapost", 0.08, 0.08, 1.05, (k) => k.box(0.15, 1.05, 0.1, 0, 0.52, 0, 0x2b2e31).box(0.12, 0.12, 0.01, 0, 0.92, -0.055, 0xc9ccd0).box(0.06, 0.07, 0.004, 0, 0.92, -0.062, 0x2a5fb0), true);
  add("camera", 0, 0, 0, (k) => k.box(0.12, 0.12, 0.06, 0, 0, -0.03, 0xe8e8e6).box(0.06, 0.06, 0.25, 0, 0.02, -0.17, 0xe8e8e6).sphere(0.1, 0, -0.04, -0.3, 0x1b1d20, 1), true);
  add("knox", 0, 0, 0, (k) => k.box(0.13, 0.13, 0.06, 0, 1.6, -0.03, 0x1a1c1e), true);
  add("siamese", 0, 0, 0, (k) => {
    k.box(0.34, 0.3, 0.03, 0, 0.65, -0.015, 0xb3261e);
    for (const x of [-0.1, 0.1]) k.cyl(0.055, 0.055, 0.16, 8, x, 0.55, -0.12, 0xc08a3a);
  }, true);
  add("gasmeter", 0, 0, 0, (k) => {
    k.box(0.28, 0.3, 0.2, 0, 0.8, -0.25, 0x9a9d9f);
    for (const x of [-0.12, 0.12]) k.cyl(0.025, 0.025, 1.0, 6, x * 1.2, 0, -0.16, 0x6d7072);
    k.cyl(0.05, 0.05, 0.06, 8, 0, 0.98, -0.25, 0x77797b);
  }, true);
  add("lineup", 0, 0, 0, (k) => {
    // ivy clump at a wall foot
    for (let i = 0; i < 14; i++) k.sphere(0.22, (((i * 0.618) % 1) - 0.5) * 2.2, 0.15 + ((i * 0.37) % 1) * 1.6 * (1 - Math.abs(((i * 0.618) % 1) - 0.5)), -0.06, [0x35512a, 0x2c4523, 0x43603a][i % 3], 0, 1.2, 1.1, 0.35);
  }, true);
  add("polecan", 0, 0, 0, (k) => k.cyl(0.24, 0.24, 0.85, 10, 0, 0, 0, 0x7d8388).cyl(0.2, 0.25, 0.08, 10, 0, 0.85, 0, 0x6d7276).cyl(0.03, 0.04, 0.18, 6, 0.1, 0.93, 0, 0x5b3a2a).cyl(0.03, 0.04, 0.18, 6, -0.1, 0.93, 0, 0x5b3a2a));
  add("grassclump", 0, 0, 0, (k) => {
    for (let i = 0; i < 11; i++) {
      const a = i * 2.4, r = 0.06 + (i % 4) * 0.05;
      k.limb(v(Math.cos(a) * r, 0, Math.sin(a) * r), v(Math.cos(a) * (r + 0.28), 0.75 + (i % 3) * 0.18, Math.sin(a) * (r + 0.28)), 0.05, 0.008, 3, [0xb39a62, 0xa08850, 0xc2ab75][i % 3]);
    }
  });
  add("yieldpaddle", 0, 0, 0, (k) => k.box(0.4, 0.06, 0.3, 0, 0.03, 0, 0x1a1a1a).box(0.31, 0.95, 0.03, 0, 0.6, 0, 0xc8e020).box(0.22, 0.4, 0.034, 0, 0.72, 0, 0xf4f4f0).box(0.14, 0.14, 0.038, 0, 0.8, 0, 0xb3140f));
  add("valvebox", 0, 0, 0, (k) => k.cyl(0.13, 0.13, 0.02, 10, 0, 0.01, 0, 0x2f5a33), true);
  return out;
}

/** Put a prototype at (x, z). Returns false when nothing was placed. */
export function thing(s: Site, P: Protos, name: string, x: number, z: number, yaw: number, opt: { y?: number; tint?: THREE.Color; collide?: boolean; mark?: boolean; sy?: number } = {}) {
  const p = P[name], y = opt.y ?? s.terrain.at(x, z);
  (p.near ? s.near : s.solid).put(p.g, x, y, z, yaw, 1, opt.sy ?? 1, 1, opt.tint);
  if (p.h && opt.collide !== false) block(s, x, z, yaw, p.hx, p.hz, p.h);
  else if (opt.mark !== false) s.map.disc(x, z, 0.25, B_THING);
  s.counts[name] = (s.counts[name] ?? 0) + 1;
}

// ------------------------------------------------------------------------------------------------
// Case Quad seating plan (site plan drawing, 2022-24; see memory): pixel positions -> world
const plan = (X: number, Y: number): XZ => {
  const a = (80 + 0.4 * X - 108) * 0.1945, b = (180 + 0.4 * Y - 187) * 0.1945;
  return [-1.8 + a * 0.726 - b * 0.688, 34.8 + a * 0.688 + b * 0.726];
};
const QUAD_BENCH = [130, 250, 40, 180, 272, 8, 337, 266, -20, 382, 264, 15, 375, 398, 15, 415, 398, -20, 570, 458, 40, 622, 480, 8, 673, 436, 10, 712, 466, 60, 948, 284, 90, 1011, 284, 90, 933, 368, -60, 1024, 368, 60, 933, 420, 60, 1024, 420, -60, 948, 500, 90, 1012, 497, 90, 1197, 490, -45, 1250, 470, -15, 1410, 452, -12, 1455, 435, -40];
const QUAD_STOOL = [365, 277, 342, 282, 378, 383, 405, 374, 590, 455, 608, 468, 693, 437, 950, 352, 1008, 352, 950, 420, 1014, 408, 1228, 482];
const QUAD_RACK = [1120, 78, 755, 690, 800, 690, 905, 690];
const QUAD_PLAQUE = [206, 236, 471, 232, 637, 231, 229, 312, 472, 343, 836, 360, 481, 470];

/**
 * [prototype, x, z, how far it may slide to free ground, yaw in degrees or null = face the nearest walk].
 * Seen = in a photo or plan; the rest are the usual kind of thing at that kind of spot (see memory).
 */
const PLACES: [string, number, number, number, number | null][] = [
  // Case Quad and Adelbert
  ["pawn", 3.4, 12.6, 1.5, 0], ["pawn", -0.8, 5.1, 1.5, 0],
  ["domebin", -1, -8, 4, null], ["domebin", 24, 62, 6, null], ["domebin", 62, 104, 6, null], ["domebin", 92, 138, 6, null], ["domebin", -20, 70, 8, null], ["domebin", -14, -72, 8, null],
  ["metaltable", 46, 139, 5, 20], ["metaltable", 48, 152, 5, 50], ["metaltable", 58, 150, 5, 10], ["metaltable", -20, -45, 5, 30], ["metaltable", -16, -41, 5, 70],
  ["newsbox", 4, 164, 10, null], ["newsbox", 22, -2, 10, null], ["aframe", 38, 82, 8, null], ["aframe", 14, 22, 8, null],
  // Binary Walkway / KSL oval / Freiberger
  ["domebin", -64, -186, 10, null], ["domebin", -92, -380, 10, null], ["domebin", -60, -330, 10, null],
  ["adirondack", -76, -352, 10, 20], ["adirondack", -73, -351, 10, -30], ["adirondack", -72, -355, 10, -110], ["adirondack", -77, -356, 10, 120], ["adirondack", -88, -420, 12, 10], ["adirondack", -86, -420, 12, -30],
  ["aframe", -66, -398, 10, null], ["aframe", -78, -425, 10, null], ["newsbox", -92, -398, 14, null], ["newsbox", -40, -390, 12, null],
  ["planter", -56, -425, 10, null], ["planter", -44, -426, 10, null], ["planter", -100, -360, 10, null],
  ["lawnsign", -60, -380, 8, null], ["lawnsign", -62, -372, 8, null], ["lawnsign", -64, -364, 8, null],
  // Mather Quad
  ["adirondack", 16, -532, 8, 0], ["adirondack", 19, -533, 8, -40], ["adirondack", 22, -530, 8, -100], ["domebin", 34, -560, 8, null], ["domebin", 4, -488, 8, null],
  ["newsbox", -34, -404, 8, null],
  // Bellflower / PBL / Dively
  ["planter", 22, -690, 8, null], ["planter", 34, -684, 8, null], ["aframe", 36, -694, 8, null], ["planter", 116, -700, 8, null],
  // Uptown / Toby's Plaza
  ["lounger", 300, -572, 8, 30], ["lounger", 303, -568, 8, 80], ["lounger", 308, -574, 8, -60], ["lounger", 312, -564, 8, 10], ["domebin", 318, -580, 8, null], ["planter", 292, -584, 8, null], ["planter", 330, -580, 8, null],
  // North and south villages
  ["adirondack", 296, -1010, 10, 0], ["adirondack", 299, -1012, 10, -40], ["adirondack", 302, -1009, 10, -120], ["adirondack", 198, -1040, 10, 30], ["adirondack", 201, -1040, 10, -30],
  ["adirondack", 480, 300, 12, 10], ["adirondack", 483, 301, 12, -40], ["adirondack", 486, 298, 12, -110], ["newsbox", 452, 305, 12, null], ["newsbox", 190, -1060, 12, null], ["newsbox", 222, -978, 12, null],
  ["metaltable", 470, 306, 10, 10], ["metaltable", 464, 303, 10, 60], ["metaltable", 176, -1046, 10, 20], ["aframe", 184, -1056, 10, null], ["aframe", 440, 306, 10, null],
  // Service yards
  ["dumpster", 516, 334, 14, null], ["dumpster", 468, 350, 14, null], ["dumpster", 150, -1092, 14, null], ["dumpster", -20, -352, 14, null], ["dumpster", 240, 262, 18, null], ["dumpster", 44, 226, 16, null], ["dumpster", -76, -476, 16, null], ["dumpster", 60, -748, 14, null], ["dumpster", -152, -40, 14, null], ["dumpster", 300, -930, 14, null], ["dumpster", 244, -1098, 14, null], ["dumpster", 606, 400, 14, null], ["dumpster", 356, -720, 14, null],
];

/** Where the gardeners leave yard signs and the sign texts; generic campus-life wording. */
const AFRAMES = ["Coffee & bagels|inside", "Career fair|Veale, 1-5 pm", "Winter sale|20% off", "Open mic|tonight 8 pm", "Finals study break|free snacks", "Blood drive|today"];

export function buildPlaces(s: Site, P: Protos) {
  const path = (x: number, z: number) => nearPath(s.data, x, z, (p) => p.kind === "footway" || p.kind === "service" || p.kind === "road" || p.kind === "cycleway");
  let sign = 0;
  for (const [name, x, z, slide, deg] of PLACES) {
    const p = P[name], r = Math.max(0.4, Math.hypot(p.hx, p.hz));
    const at = s.map.spot(x, z, r, name === "pawn" || name === "lounger" ? B_BUILD | B_ROAD | B_WATER : name === "dumpster" ? B_BUILD | B_THING | B_WATER | 4 | 2 : M_LAWN, slide);
    if (!at) continue;
    const n = deg === null ? path(at[0], at[1]) : null;
    const yaw = deg !== null ? (deg * Math.PI) / 180 : n && n.d > 0.1 ? yawTo(n.x - at[0], n.z - at[1]) : 0;
    thing(s, P, name, at[0], at[1], yaw);
    if (name === "aframe") {
      const [a, b] = AFRAMES[sign++ % AFRAMES.length].split("|");
      const bd = s.boards.board("af" + a, 0.58, 0.88, (g, w, h) => {
        g.fillStyle = sign % 2 ? "#ffffff" : "#ffffff";
        g.fillRect(0, 0, w, h);
        g.fillStyle = NAVY;
        g.fillRect(0, 0, w, 16);
        g.fillRect(0, h - 6, w, 6);
        g.textAlign = "center";
        g.font = `700 12px ${face("ui")}`;
        const words = a.split(" ");
        words.forEach((t, i) => g.fillText(t, w / 2, 34 + i * 14, w - 6));
        g.font = `600 7px ${face("ui")}`;
        g.fillText(b, w / 2, 38 + words.length * 14, w - 6);
      });
      for (const side of [-1, 1] as const) s.boards.face(bd, at[0], s.terrain.at(at[0], at[1]), at[1], yaw, 0, 0.52, side * 0.215, side);
    }
    if (name === "newsbox") {
      const bd = s.boards.board("observer", 0.36, 0.14, (g, w, h) => {
        g.fillStyle = "#ffffff";
        g.fillRect(0, 0, w, h);
        g.fillStyle = "#15407f";
        g.textAlign = "center";
        g.font = `700 6.4px ${face("head")}`;
        g.fillText("The Observer", w / 2, 9, w - 2);
      });
      s.boards.face(bd, at[0], s.terrain.at(at[0], at[1]), at[1], yaw, 0, 1.02, -0.222, -1);
    }
  }

  // the rebuilt Case Quad: benches, round seats, racks and donor plaques where the site plan puts them
  const bench = s.data.props.filter((p) => p.kind === "bench");
  for (let i = 0; i < QUAD_BENCH.length; i += 3) {
    const [x, z] = plan(QUAD_BENCH[i], QUAD_BENCH[i + 1]), a = (QUAD_BENCH[i + 2] * Math.PI) / 180;
    if (bench.some((b) => Math.hypot(b.x - x, b.z - z) < 3) || s.map.at(x, z) & (B_BUILD | B_ROAD)) continue;
    const tx = Math.cos(a) * 0.726 - Math.sin(a) * 0.688, tz = Math.cos(a) * 0.688 + Math.sin(a) * 0.726, n = path(x, z);
    // the long side follows the plan; the open side looks at the walk
    let yaw = Math.atan2(-tz, tx);
    if (n) {
      const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
      if ((n.x - x) * fx + (n.z - z) * fz < 0) yaw += Math.PI;
    }
    const at = s.map.spot(x, z, 0.8, M_LAWN, 3);
    if (at) thing(s, P, "quadbench", at[0], at[1], yaw);
  }
  for (let i = 0; i < QUAD_STOOL.length; i += 2) {
    const [x, z] = plan(QUAD_STOOL[i], QUAD_STOOL[i + 1]), at = s.map.spot(x, z, 0.4, M_LAWN, 3);
    if (at) thing(s, P, "stool", at[0], at[1], 0);
  }
  for (let i = 0; i < QUAD_PLAQUE.length; i += 2) {
    const at0 = s.map.spot(-1.8 + (QUAD_PLAQUE[i] - 108) * 0.1945 * 0.726 - (QUAD_PLAQUE[i + 1] - 187) * 0.1945 * 0.688, 34.8 + (QUAD_PLAQUE[i] - 108) * 0.1945 * 0.688 + (QUAD_PLAQUE[i + 1] - 187) * 0.1945 * 0.726, 0.5, M_LAWN, 5);
    if (!at0) continue;
    const n = path(at0[0], at0[1]);
    thing(s, P, "plaque", at0[0], at0[1], n ? yawTo(n.x - at0[0], n.z - at0[1]) : 0);
  }
  for (let i = 0; i < QUAD_RACK.length; i += 2) {
    const [x, z] = plan(QUAD_RACK[i], QUAD_RACK[i + 1]);
    // three hoops each; the plan's own racks
    const at = s.map.spot(x, z, 1.2, M_LAWN & ~4, 6);
    if (!at) continue;
    const k = new Kit(), y = s.terrain.at(at[0], at[1]);
    for (let j = -1; j <= 1; j++) {
      const X = j * 0.85;
      k.limb(v(X, 0, -0.32), v(X, 0.75, -0.32), 0.028, 0.028, 6, BLACK).limb(v(X, 0.75, -0.32), v(X, 0.88, -0.2), 0.028, 0.028, 6, BLACK).limb(v(X, 0.88, -0.2), v(X, 0.88, 0.2), 0.028, 0.028, 6, BLACK);
      k.limb(v(X, 0.88, 0.2), v(X, 0.75, 0.32), 0.028, 0.028, 6, BLACK).limb(v(X, 0.75, 0.32), v(X, 0, 0.32), 0.028, 0.028, 6, BLACK);
    }
    const g = k.build();
    s.solid.put(g, at[0], y, at[1], 0.76);
    g.dispose();
    block(s, at[0], at[1], 0.76, 0.95, 0.35, 0.9);
    s.counts.quadracks = (s.counts.quadracks ?? 0) + 1;
  }
  // the stone sundial on the Mather Quad (the old map's "clock")
  const sd = s.map.spot(18.3, -539.7, 0.7, B_BUILD | B_ROAD | B_THING, 4);
  if (sd) thing(s, P, "sundial", sd[0], sd[1], 0);
}

/** A local bus stop: RTA shelter plus the flag sign, at the map's "busstop" props (world-props leaves these to us). */
export function buildBusStops(s: Site, P: Protos) {
  const stops: { x: number; z: number; yaw: number }[] = s.data.props.filter((p) => p.kind === "busstop").map((p) => ({ x: p.x, z: p.z, yaw: p.yaw ?? 0 }));
  stops.push({ x: -33, z: -160, yaw: NaN });
  for (const p of stops) {
    const r = nearPath(s.data, p.x, p.z, (q) => q.kind === "road" || q.kind === "major");
    if (!r) continue;
    // beside the kerb, open side to the street
    let dx = p.x - r.x, dz = p.z - r.z, l = Math.hypot(dx, dz);
    if (l < 0.3) (dx = -r.tz), (dz = r.tx), (l = 1);
    dx /= l;
    dz /= l;
    for (let off = r.w / 2 + 2.6; off < r.w / 2 + 9; off += 0.6) {
      const x = r.x + dx * off, z = r.z + dz * off;
      if (!s.map.free(x, z, 1.3, B_BUILD | B_ROAD | B_WATER | (off < r.w / 2 + 6 ? B_PATH : 0)) || s.data.trees.some((q) => Math.hypot(q.x - x, q.z - z) < 2.3)) continue;
      const yaw = yawTo(-dx, -dz);
      thing(s, P, "busshelter", x, z, yaw);
      const [ox, oz] = rot(2.7, -1.1, yaw);
      if (s.map.free(x + ox, z + oz, 0.4, B_BUILD | B_ROAD)) {
        thing(s, P, "signpost", x + ox, z + oz, yaw + Math.PI / 2);
        const bd = s.boards.board("rta", 0.36, 0.62, (g, w, h) => {
          g.fillStyle = "#ffffff";
          g.fillRect(0, 0, w, h);
          g.fillStyle = "#9b1c2f";
          g.fillRect(0, 0, w, 22);
          g.fillStyle = "#ffffff";
          g.textAlign = "center";
          g.font = `700 13px ${face("ui")}`;
          g.fillText("RTA", w / 2, 16);
          g.fillStyle = "#1c1c1c";
          g.font = `700 9px ${face("ui")}`;
          g.fillText("48  50", w / 2, 36);
          g.font = `600 5px ${face("ui")}`;
          g.fillText("BUS STOP", w / 2, 46);
          g.fillText("Shuttle stop", w / 2, 56);
        });
        for (const side of [-1, 1] as const) s.boards.face(bd, x + ox, s.terrain.at(x + ox, z + oz), z + oz, yaw + Math.PI / 2, 0, 2.4, side * 0.022, side);
      }
      break;
    }
  }
}

/** HealthLine kerb stations: from Stokes Blvd east, the line runs at the kerb, so stops come in pairs across Euclid. */
export function buildHealthLine(s: Site, P: Protos) {
  const euclid = (p: Site["data"]["paths"][number]) => p.name === "Euclid Avenue" && (p.kind === "major" || p.kind === "road");
  for (const [cross, label] of [["Adelbert Road", "Adelbert"], ["Cornell Road", "Cornell"]] as const) {
    // the crossing
    let X: ReturnType<typeof nearPath> = null;
    for (const p of s.data.paths) {
      if (p.name !== cross) continue;
      for (const q of p.pts) {
        const n = nearPath(s.data, q[0], q[1], euclid);
        if (n && n.d < (X?.d ?? 30)) X = n;
      }
    }
    if (!X) continue;
    for (const dir of [1, -1]) {
      search: for (let along = 30; along < 100; along += 2) {
        const e = X.tx >= 0 ? 1 : -1, n = nearPath(s.data, X.x + X.tx * e * dir * along, X.z + X.tz * e * dir * along, euclid);
        if (!n) continue;
        const f = n.tx >= 0 ? dir : -dir, tx = n.tx * f, tz = n.tz * f, rx = -tz, rz = tx; // travel direction and its right-hand side
        const strip = (o: number, mask: number, half: number) => {
          for (let a = -half; a <= half; a += 1.5) if (s.map.at(n.x + rx * o + tx * a, n.z + rz * o + tz * a) & mask) return false;
          return true;
        };
        for (let o = n.w / 2 + 0.5; o < 14; o += 0.5) {
          if (![0, 0.7, 1.4, 2.1, 2.8].every((k) => strip(o + k, B_ROAD | B_BUILD, 7))) continue;
          if (![4, 6, 8, 10].every((k) => strip(o + k, B_ROAD, 3))) break;
          const c = o + 1.6, x = n.x + rx * c, z = n.z + rz * c, yaw = yawTo(-rx, -rz);
          if (s.data.trees.some((q) => Math.abs((q.x - x) * tx + (q.z - z) * tz) < 7.5 && Math.abs((q.x - x) * rx + (q.z - z) * rz) < 3.2) || s.data.props.some((q) => Math.abs((q.x - x) * tx + (q.z - z) * tz) < 7.2 && Math.abs((q.x - x) * rx + (q.z - z) * rz) < 2)) continue search;
          const ys = [-6.5, 0, 6.5].map((a) => s.terrain.at(x + tx * a, z + tz * a)), y = ys[1];
          if (Math.max(...ys) - Math.min(...ys) > 0.3) continue search;
          thing(s, P, "hlstation", x, z, yaw, { y: Math.max(...ys) + 0.02 });
          const at = (lx: number, lz: number): XZ => {
            const [a, b] = rot(lx, lz, yaw);
            return [x + a, z + b];
          };
          block(s, x, z, yaw, 7, 1.45, Math.max(...ys) - y + 0.07);
          block(s, ...at(0, 0.95), yaw, 4.7, 0.1, 2.4);
          block(s, ...at(5.6, 0.75), yaw, 0.4, 0.3, 1.7);
          block(s, ...at(-6.3, 0.6), yaw, 0.35, 0.15, 3);
          for (let a = -6; a <= 6; a += 2) s.map.disc(x + tx * a, z + tz * a, 1.4, B_THING);
          const bd = s.boards.board("hl" + label, 0.56, 2.2, (g, w, h) => {
            g.fillStyle = "#e9ecee";
            g.fillRect(0, 0, w, h);
            g.fillStyle = "#2b5f8f";
            g.fillRect(0, 0, w, 46);
            g.fillStyle = "#ffffff";
            g.textAlign = "center";
            g.font = `800 26px ${face("ui")}`;
            g.fillText("RTA", w / 2, 32);
            g.fillStyle = "#1c3d5c";
            g.save();
            g.translate(w / 2 + 9, h - 10);
            g.rotate(-Math.PI / 2);
            g.textAlign = "left";
            g.font = `700 27px ${face("ui")}`;
            g.fillText("HealthLine", 0, 0);
            g.restore();
          });
          const bn = s.boards.board("hls" + label, 2.2, 0.3, (g, w, h) => {
            g.fillStyle = "#2b5f8f";
            g.fillRect(0, 0, w, h);
            g.fillStyle = "#ffffff";
            g.textAlign = "center";
            g.font = `700 20px ${face("ui")}`;
            g.fillText(label.toUpperCase(), w / 2, 22);
          });
          for (const side of [-1, 1] as const) s.boards.face(bd, x, y, z, yaw, -6.3, 2.45, 0.6 + side * 0.11, side);
          s.boards.face(bn, x, y, z, yaw, 0, 2.5, 0.88, -1);
          break search;
        }
      }
    }
  }
}
