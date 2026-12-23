import * as THREE from "three";
import type { BuildScene } from "../game/contracts";
import { srParts } from "./sr";
import { canvasTex, createKit, rng, round, roundRect, textures, type Kit } from "./sr-kit";
import { createSigns, DRAW, treeAt, type Bulb, type Ctx, type Jet } from "./sr-props";
import { createFx } from "./sr-fx";

const CREEK: [number, number][] = [[-19.2, -23.8], [-16.8, -23.8], [-16.8, 7.6], [6, 7.6], [6, 23.8], [3.6, 23.8], [3.6, 10], [-19.2, 10]];
const CREEK_R = [0, 0, 0.7, 2, 0, 0, 0.7, 2];
const LAKE: [number, number][] = [[18.5, -8.6], [30.2, -8.6], [30.2, 1.6], [18.5, 1.6]];
// Bridge decks. ns: birds walk from north to south.
const BRIDGES = [
  { x0: -19.2, z0: -17.4, x1: -16.8, z1: -14.4 }, { x0: -19.2, z0: -5.2, x1: -16.8, z1: -2 },
  { x0: 3.6, z0: 10.6, x1: 6, z1: 13.4 }, { x0: 3.6, z0: 16.8, x1: 6, z1: 19.8 },
  { x0: -13.4, z0: 7.6, x1: -10.2, z1: 10, ns: true }, { x0: -1.8, z0: 7.6, x1: 1.4, z1: 10, ns: true },
];
// Lawn sprinklers. group 1 runs only when the crisis is on.
const HEADS: [number, number, 0 | 1][] = [
  [12.4, -9.6, 0], [10.9, 2.6, 1], [15.2, -4.4, 1], [-22.4, -13.2, 0], [-28.6, -16.8, 1], [-24.6, -1.6, 1], [-30.4, -8, 0],
  [-12.4, -0.8, 1], [-9, 15.8, 1], [-0.2, 21.4, 1], [2.6, 18, 0], [-30.3, 14.4, 1], [-17.6, 14.8, 1], [29.6, 17.7, 0], [20.3, 6.4, 1], [20.3, 9.6, 1], [11.2, -6.4, 1], [30.6, 4.3, 1], [-10.4, -9.6, 1],
  [8.1, -6.6, 1], [-8.2, -5.9, 1], [8, 5.6, 1], [-9.4, 5.8, 1], [6.9, 19.2, 1], [18.9, 15.3, 1],
];

const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
function hill(x: number, z: number): number {
  const out = Math.max(Math.abs(x) - 34, -24 - z, 0), south = smooth(6, 24, z);
  const roll = 3.4 + 2.2 * Math.sin(x * 0.085 + 1.3) + 1.9 * Math.sin(z * 0.11 + x * 0.04) + 1.1 * Math.sin(x * 0.21 - z * 0.13);
  const h = smooth(3, 26, out) * Math.max(0.6, roll) + smooth(20, 60, out) * 5;
  return h * (1 - south * 0.85) - smooth(34, 70, z) * 5;
}

function floors(k: Kit) {
  const A = 0.015, B = 0.03, C = 0.045, D = 0.06;
  const base = roundRect(-34, -24, 34, 24, 0);
  base.holes.push(new THREE.Path(round(CREEK, CREEK_R)), new THREE.Path(round(LAKE, 1.5)));
  k.flat("grass", "#86a04c", 0, base, 4);

  // Lookout: dry gold hill grass with a dirt loop.
  k.rug("grass", "#c19e4c", A, -34, -24, -19.35, -10, 1.2);
  k.flat("felt", "#b38d5c", B, new THREE.Shape(round([[-29, -12.6], [-25.8, -12.6], [-25.8, -15], [-19.5, -14.2], [-19.5, -17.6], [-22, -17.8], [-22.6, -20.6], [-29.4, -20.6]], 1.3)));
  k.flat("grass", "#cba955", C, new THREE.Shape(round([[-27.4, -15.4], [-23.2, -15.6], [-23.4, -18.4], [-27.4, -18.9]], 1.2)));
  // Garden: mulch, and stone steps from the bridge.
  k.rug("felt", "#a27b54", A, -32, -9, -19.4, 5.4, 0.9);
  k.rug("paver", "#c0a888", B, -28.7, -10.2, -27.2, 7, 0.3);
  k.rug("paver", "#c0a888", B, -28.2, -5, -19.4, -2.2, 0.4);
  // Cul-de-sac.
  k.disc("felt", "#84818c", B, -23.9, 13.6, 4.9);
  k.rug("felt", "#84818c", B, -24, 10.8, -19.4, 13.4, 0.3);
  k.rug("felt", "#84818c", B, -25, 6.3, -19.5, 10, 0.5);
  k.rug("felt", "#a8a29c", B + 0.004, -27.2, 17, -23, 21.8, 0.3);
  k.disc("felt", "#d5cbb8", C, -23.9, 13.6, 5.1, 4.86, 48);
  k.disc("grass", "#7f9f48", C, -23.85, 12.6, 1.35);
  k.rug("felt", "#b3695a", C, -31.7, 17.1, -26, 22.6, 0.2);
  k.rug("felt", "#e0b768", D, -31.4, 17.9, -28.8, 21, 0.7);
  k.rug("felt", "#4d6f8f", D + 0.01, -31, 18.3, -29.2, 20.6, 0.5);
  // Trail: packed gravel with a painted center line.
  k.rug("felt", "#bf9d70", A, -19, 10.1, 3.5, 13.6, 0.5);
  k.rug("felt", "#bf9d70", A, 6.1, 10.6, 21, 14.5, 0.5);
  k.rug("felt", "#bf9d70", A, 6.1, 4, 9.8, 13, 0.5);
  for (let x = -18; x < 20; x += 1.5) if (x < 3 || x > 6.4) k.rug("felt", "#f0dfb4", B, x, 11.95, x + 0.7, 12.06, 0.03);
  // Park: play sand and a splash pad.
  k.flat("felt", "#cfa96b", A, new THREE.Shape(round([[-15.2, 15.4], [-9.4, 15.4], [-8.6, 19], [-7, 19.6], [-7, 22.4], [-15.2, 22.4]], 1.3)));
  k.disc("paver", "#7fb0b4", A, -2.6, 17.9, 3.1);
  k.disc("felt", "#5e9fae", B, -2.6, 17.9, 2.5);
  k.disc("felt", "#e2b25a", C, -2.6, 17.9, 1.7, 1.45);
  k.disc("felt", "#d5694e", C, -2.6, 17.9, 0.7, 0.45);
  k.rug("paver", "#c0a888", B, -1.6, 13.4, 1.4, 15.6, 0.4);
  // Gym: one basketball court.
  k.rug("plank", "#c08a4c", A, -15, -23, -3, -14.6, 0);
  k.rug("felt", "#4a6a94", B, -14.4, -20.9, -3.6, -15.2, 0.1);
  k.rug("plank", "#cc9755", C, -14, -20.6, -4, -15.9, 0);
  k.disc("felt", "#f3e8d0", D, -9, -18.6, 1.1, 1.0);
  k.rug("felt", "#f3e8d0", D, -9.05, -20.6, -8.95, -15.9, 0);
  for (const s of [-1, 1]) {
    k.rug("felt", "#c26442", C + 0.008, -9 + s * 3.2, -20.5, -9 + s * 5, -18.9, 0);
    const g = new THREE.RingGeometry(1.9, 2.0, 24, 1, s > 0 ? Math.PI / 2 : -Math.PI / 2, Math.PI);
    g.rotateX(-Math.PI / 2);
    k.add("felt", g, "#f3e8d0", -9 + s * 5, D, -19.4);
  }
  // Library.
  k.rug("plank", "#a8764a", A, 1, -23, 14, -14.6, 0);
  k.rug("felt", "#a35a48", B, 2.2, -21.8, 10, -16.4, 0.2);
  k.rug("felt", "#c49a5c", C, 2.4, -21.6, 9.8, -16.6, 0.2);
  k.rug("felt", "#a35a48", D, 2.6, -21.4, 9.6, -16.8, 0.2);
  k.disc("felt", "#4f8a78", B, 11.3, -16.7, 1.7);
  k.disc("felt", "#dcb765", C, 11.3, -16.7, 1.45, 1.3);
  k.rug("paver", "#aa9a88", A, -2.9, -22, 0.9, -11.6, 0.3); // alley
  // Plaza.
  k.flat("paver", "#c7a884", A, new THREE.Shape(round([[-10.5, -7.7], [9, -7.7], [9, 6.6], [-10.5, 6.6]], 1)));
  k.rug("paver", "#c7a884", A + 0.004, -16.7, -5, -10, -2, 0.4);
  k.rug("paver", "#c7a884", A + 0.004, -13.6, 3.6, -10, 7.6, 0.4);
  k.rug("paver", "#c7a884", A + 0.004, -2.6, 5, 2.4, 7.6, 0.3);
  k.rug("paver", "#b7a48c", A + 0.002, -14.9, -14.4, 14, -11.6, 0.5);
  k.rug("paver", "#b7a48c", A + 0.006, 4.4, -14.4, 9, -7, 0.4);
  k.rug("paver", "#b7a48c", A + 0.006, -14.9, -14.4, -12.4, -4, 0.5);
  k.disc("paver", "#b46a4c", B, 0, 0, 3.7);
  k.disc("paver", "#d3b88e", C, 0, 0, 3.3);
  k.disc("felt", "#4d8f8a", D, 0, 0, 2.0, 1.85, 48);
  for (let i = 0; i < 8; i++) {
    const g = new THREE.CircleGeometry(1.7, 1, Math.PI / 2 - 0.2, 0.4);
    g.rotateX(-Math.PI / 2);
    k.add("felt", g, i % 2 ? "#b46a4c" : "#4d8f8a", 0, D, 0, { ry: (i * Math.PI) / 4 });
  }
  k.disc("paver", "#a58d78", B, 5.8, -3.6, 2.35);
  k.rug("felt", "#a03a30", B, -3.8, -7.6, -0.2, -3.9, 0.15); // red carpet
  // Library lawn path, office, lake shore.
  k.rug("paver", "#b7a48c", A, 13.9, -23, 17.1, -12, 0);
  const shore = new THREE.Shape(round([[13.6, -13], [31.9, -13], [31.9, 4], [16.6, 4], [16.6, -9.4], [13.6, -9.4]], 1.4));
  shore.holes.push(new THREE.Path(round(LAKE, 1.5)));
  k.flat("paver", "#b9ab94", A, shore);
  k.rug("plank", "#9aa3a0", A + 0.006, 17, -23, 32, -12.2, 0);
  k.rug("felt", "#5f8390", B, 18.2, -21.9, 23.2, -18.6, 0.6);
  k.rug("felt", "#5f8390", B, 28.4, -22, 32, -18.7, 0.6);
  k.disc("felt", "#6f978f", B, 22.5, -16.2, 2.6);
  k.disc("felt", "#d9b765", C, 22.5, -16.2, 2.35, 2.2);
  k.rug("paver", "#b7a48c", A, 9.4, -1.4, 17, 0.8, 0.5);
  // Boba shop: a two-tone checker.
  k.rug("felt", "#b98a9c", B, 10, 4, 19, 11.6, 0);
  for (let i = 0; i < 9; i++) for (let j = 0; j < 8; j++) if ((i + j) % 2) k.rug("felt", "#cfa9ad", C, 10 + i, 4 + j * 0.95, 11 + i, 4.95 + j * 0.95, 0);
  // Market: straw and gravel.
  k.rug("felt", "#bd9661", A, 6.1, 14.4, 20.4, 23.4, 0.6);
  k.rug("felt", "#cba970", B, 7, 17.3, 19.8, 19.4, 0.9);
  // Tennis.
  k.rug("felt", "#a9654a", A, 21.1, 4.6, 32, 17, 0.1);
  k.rug("felt", "#4a7f9a", B, 22.8, 5.6, 30, 16.4, 0);
  const line = (x0: number, z0: number, x1: number, z1: number) => k.rug("felt", "#f3ead6", C, x0, z0, x1, z1, 0);
  for (const x of [22.8, 23.9, 28.8, 29.9]) line(x, 5.6, x + 0.1, 16.4);
  for (const z of [5.6, 16.3]) line(22.8, z, 30, z + 0.1);
  for (const z of [8.1, 13.8]) line(23.9, z, 28.9, z + 0.1);
  line(26.35, 8.1, 26.45, 13.8);
  k.rug("felt", "#a9654a", A, 21.2, 18.4, 31.8, 23, 0.6);
  k.rug("felt", "#4a7f9a", B, 22.6, 21.2, 27.4, 22.8, 0.1);
  // A road and a sidewalk in front of the town.
  k.rug("paver", "#c9b89e", A, -40, 24.2, 40, 25.6, 0);
  k.rug("felt", "#77747f", A, -60, 25.6, 60, 31, 0);
  for (let x = -56; x < 56; x += 3) k.rug("felt", "#efd38a", B, x, 28.2, x + 1.5, 28.35, 0);
}

function banks(k: Kit, high: boolean) {
  const r = rng(5);
  for (const [pts, rad] of [[CREEK, CREEK_R], [LAKE, 1.5]] as const) {
    const p = round(pts, rad as number | number[]);
    // Dirt sides of the channel.
    const v: number[] = [];
    for (let i = 0; i < p.length; i++) {
      const a = p[i], b = p[(i + 1) % p.length];
      v.push(a.x, 0, -a.y, b.x, 0, -b.y, b.x, -0.6, -b.y, a.x, 0, -a.y, b.x, -0.6, -b.y, a.x, -0.6, -a.y);
      v.push(a.x, 0, -a.y, b.x, -0.6, -b.y, b.x, 0, -b.y, a.x, 0, -a.y, a.x, -0.6, -a.y, b.x, -0.6, -b.y);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
    g.computeVertexNormals();
    k.add("paint", g, "#a98560", 0, 0, 0, {}, false);
    const cx = pts === CREEK ? null : 24.35;
    for (let i = 0; i < p.length; i++) {
      const a = p[i], b = p[(i + 1) % p.length], len = Math.hypot(b.x - a.x, b.y - a.y);
      for (let s = r() * 0.3; s < len; s += (high ? 0.42 : 0.8) + r() * 0.4) {
        const x = a.x + ((b.x - a.x) * s) / len, z = -(a.y + ((b.y - a.y) * s) / len);
        if (Math.abs(z) > 23 || BRIDGES.some((q) => x > q.x0 - 0.1 && x < q.x1 + 0.1 && z > q.z0 - 0.1 && z < q.z1 + 0.1)) continue;
        if (cx && x > 23.4 && x < 26.6) continue;
        const e = 0.13 + r() * 0.12;
        k.lump("paint", ["#c9b79c", "#b5a188", "#d8c8ac"][(r() * 3) | 0], x, 0.02, z, e * 1.2, e * 0.8, e, 0, 0.1);
        if (r() < 0.16) reeds(k, x, z, r);
      }
    }
  }
}
function reeds(k: Kit, x: number, z: number, r: () => number) {
  for (let i = 0; i < 5; i++) {
    const h = 0.5 + r() * 0.5, a = x + (r() - 0.5) * 0.35, b = z + (r() - 0.5) * 0.25;
    k.cyl("leaf", i % 2 ? "#7d9a45" : "#98ab52", a, -0.1, b, 0.035, 0.012, h, 4, { rz: (r() - 0.5) * 0.4 });
    if (i < 2) k.cyl("paint", "#7a4a2a", a, h - 0.2, b, 0.05, 0.05, 0.2, 6);
  }
}

function bridges(k: Kit) {
  for (const b of BRIDGES) {
    const ns = "ns" in b, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, w = b.x1 - b.x0, d = b.z1 - b.z0;
    const run = (ns ? d : w) + 0.9, n = Math.round(run / 0.3);
    for (let i = 0; i < n; i++) {
      const o = -run / 2 + ((i + 0.5) * run) / n, tone = i % 3 ? "#b27a48" : "#a46d3f";
      k.box("wood", tone, ns ? cx : cx + o, 0.0, ns ? cz + o : cz, ns ? w - 0.1 : run / n - 0.025, 0.1, ns ? run / n - 0.025 : d - 0.1, { edge: 0.02 });
    }
    for (const s of [-1, 1]) {
      // Rails stand over the water, so they do not make the deck narrow.
      const x = ns ? cx + s * (w / 2 + 0.03) : cx, z = ns ? cz : cz + s * (d / 2 + 0.03);
      k.box("wood", "#8c3f30", x, 0.6, z, ns ? 0.12 : run, 0.11, ns ? run : 0.12);
      k.box("wood", "#8c3f30", x, 0.32, z, ns ? 0.07 : run, 0.07, ns ? run : 0.07);
      k.box("wood", "#7a4a2a", x, -0.35, z, ns ? 0.16 : run - 0.8, 0.34, ns ? run - 0.8 : 0.16);
      for (const t of [-1, 0, 1]) k.box("wood", "#a9503c", ns ? x : cx + (t * (run - 0.2)) / 2, 0, ns ? cz + (t * (run - 0.2)) / 2 : z, 0.17, 0.82, 0.17);
    }
  }
  // Pier across the lake.
  for (let i = 0; i < 38; i++) k.box("wood", i % 4 ? "#b98a58" : "#a97a4a", 25, 0, -8.95 + i * 0.3, 2.8, 0.09, 0.275, { edge: 0.02 });
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) k.cyl("wood", "#8c6239", 25 + s * 1.46, -0.5, -8.4 + i * 1.96, 0.1, 0.1, 1.05, 7);
    k.box("wood", "#d8bd8e", 25 + s * 1.46, 0.46, -3.5, 0.07, 0.07, 9.9);
  }
}

function edges(c: Ctx) {
  const { k } = c;
  const picket = (x0: number, z0: number, x1: number, z1: number, h: number) => {
    const len = Math.hypot(x1 - x0, z1 - z0), n = Math.round(len / (c.high ? 0.36 : 0.9)), ns = Math.abs(z1 - z0) > 1;
    for (const y of [0.35, 0.72]) k.box("wood", "#efe4cc", (x0 + x1) / 2, h * y, (z0 + z1) / 2, ns ? 0.05 : len, 0.07, ns ? len : 0.05, { edge: 0.01 });
    for (let i = 0; i <= n; i++) k.cyl("wood", "#fbf4e2", x0 + ((x1 - x0) * i) / n, 0, z0 + ((z1 - z0) * i) / n, 0.09, 0.09, h * 0.94, 4, { ry: ns ? 0 : 0 });
  };
  picket(-32.2, -23.2, -32.2, 23.2, 0.75);
  picket(32.2, -23.2, 32.2, 23.2, 0.75);
  picket(-32.2, -23.2, -19.4, -23.2, 0.75);
  picket(-32.2, 23.25, 3.4, 23.25, 0.5);
  picket(6.2, 23.25, 32.2, 23.25, 0.5);
  // Stone culverts where the creek leaves the town.
  for (const [x, z] of [[-18, -23.7], [4.8, 23.7]]) {
    k.box("paint", "#b8a58c", x, -0.6, z, 3.4, 1.1, 0.6, { edge: 0.1 });
    k.cyl("paint", "#3d4a4c", x, -0.35, z - 0.02, 0.75, 0.75, 0.64, 16, { rx: Math.PI / 2 });
  }
}

function terrain(high: boolean) {
  const S = high ? 2 : 4, X = 92, Z0 = -84, Z1 = 64, g = new THREE.BufferGeometry();
  const w = (2 * X) / S + 1, h = (Z1 - Z0) / S + 1, pos: number[] = [], col: number[] = [], uv: number[] = [], idx: number[] = [], c = new THREE.Color(), a = new THREE.Color("#e2b85e"), b = new THREE.Color("#b88f45"), e = new THREE.Color("#93a04e");
  const q = new THREE.Color();
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = -X + i * S, z = Z0 + j * S, y = hill(x, z);
    pos.push(x, y, z);
    uv.push(x / 5, z / 5);
    c.copy(a).lerp(b, 0.5 + 0.5 * Math.sin(x * 0.17 + z * 0.23 + y)).lerp(e, smooth(0.35, 0.9, Math.sin(x * 0.09) * Math.cos(z * 0.12 + 1)) * 0.5);
    if (Math.abs(x) < 38 && Math.abs(z) < 26) c.lerp(q.set("#86a04c"), 0.8);
    col.push(c.r, c.g, c.b);
  }
  for (let j = 0; j < h - 1; j++) for (let i = 0; i < w - 1; i++) {
    const x = -X + (i + 0.5) * S, z = Z0 + (j + 0.5) * S;
    if (Math.abs(x) < 34 && Math.abs(z) < 24) continue;
    const p = j * w + i;
    idx.push(p, p + w, p + 1, p + 1, p + w, p + w + 1);
  }
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function surround(c: Ctx) {
  const { k } = c, r = rng(21);
  // Oaks on the hills, and trees close behind the fence.
  const n = c.high ? 70 : 28;
  for (let i = 0; i < n; i++) {
    const side = i % 3, x = side === 0 ? -70 + r() * 140 : (side === 1 ? -1 : 1) * (37 + r() * 34), z = side === 0 ? -30 - r() * 36 : -40 + r() * 52;
    if (Math.abs(x) < 36 && z > -27) continue;
    const s = 1.1 + r() * 1.3, y = hill(x, z) - 0.1;
    k.cyl("wood", "#6d4a30", x, y, z, 0.2 * s, 0.14 * s, 1.2 * s, 5);
    k.lump("leaf", r() > 0.4 ? "#6b8a3c" : "#7f9a45", x, y + 1.7 * s, z, 1.15 * s, 0.8 * s, 1.05 * s, 1, 0.14);
    k.lump("leaf", "#5b7a36", x + 0.8 * s, y + 1.3 * s, z + 0.1, 0.75 * s, 0.55 * s, 0.7 * s, 1, 0.14);
  }
  for (const [x, z, v] of [[-34, -12, 1], [-34.2, 0, 0], [-34, 14, 2], [34.3, -18, 0], [34.2, -6, 2], [34.4, 9, 1], [34.2, 20, 0]]) treeAt(c, x, z, 1.15, v);
  // Model homes past the back fence and across the road.
  const homes: [number, number, number][] = [[-12, -31, 0], [-4, -32, 1], [5, -31.5, 0], [14, -32, 1], [24, -31, 0], [-24, -31, 1], [41, -10, 1], [41.5, 3, 0], [-41, 4, 1], [-41, -7, 0]];
  homes.forEach(([x, z, v]) => DRAW.house!(c, { k: "house", v, h: 2, x0: x - 3, x1: x + 3, z0: z - 2.4, z1: z + 2.4 }, x, z, 6, 4.8));
  if (!c.high) return;
  // Grass tufts and tiny flowers on open lawn.
  for (let i = 0; i < 620; i++) {
    const x = -33 + r() * 66, z = -23.6 + r() * 47;
    const dry = x < -19.6 && z < -10;
    const lawn = dry || (x > 9.9 && x < 13.6 && z > -11 && z < 4) || (x > -16.4 && x < -10.8 && z > -1.8 && z < 3.4) || (x > -6.4 && x < 3.4 && z > 14.8) || Math.abs(x) > 32.3 || (x < -25.5 && x > -31.8 && z > 12 && z < 16.4) || (x > -19.5 && x < -15.8 && z > 14 && z < 17.4);
    if (!lawn || Math.hypot(x + 2.6, z - 17.9) < 3.2 || srParts.some((p) => x > p.x0 - 0.15 && x < p.x1 + 0.15 && z > p.z0 - 0.15 && z < p.z1 + 0.15)) continue;
    for (let j = 0; j < 4; j++) k.cyl("leaf", dry ? "#dcb95e" : "#9db558", x + (r() - 0.5) * 0.2, 0, z + (r() - 0.5) * 0.2, 0.03, 0.004, 0.14 + r() * 0.12, 3, { rz: (r() - 0.5) * 0.7 });
    if (i % 4 === 0) k.ball("paint", ["#f7f1e4", "#f0a030", "#f08aa0"][(r() * 3) | 0], x, 0.15, z, 0.06, 0.04, 0.06, 5);
  }
}

// A storm drain, or cellar doors in front of the garden shed.
function drain(c: Ctx, x: number, z: number, cellar: boolean) {
  const { k } = c;
  k.box("paint", cellar ? "#c9b79c" : "#d3c9b6", x, 0, z, 1.36, 0.07, 1.1, { edge: 0.03 });
  if (cellar) {
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) k.box("wood", i % 2 ? "#3f8f86" : "#4a9d92", x + s * (0.13 + i * 0.19), 0.05, z, 0.18, 0.06, 0.9, { edge: 0.01 });
      k.box("paint", "#edbd45", x + s * 0.1, 0.11, z + 0.05, 0.05, 0.03, 0.22, { edge: 0.01 });
    }
    return;
  }
  k.box("paint", "#1f2328", x, 0.03, z, 1.1, 0.045, 0.84, { edge: 0.01 });
  for (let i = 0; i < 7; i++) k.box("paint", "#59636e", x - 0.45 + i * 0.15, 0.06, z, 0.065, 0.04, 0.84, { edge: 0.01 });
  k.box("paint", "#6d7883", x, 0.065, z, 1.1, 0.045, 0.08, { edge: 0.01 });
}

// Soft contact shade under every solid part. One texture for the whole map.
function shade() {
  const S = 16;
  return canvasTex(68 * S, 48 * S, (g) => {
    g.shadowColor = "rgba(38,22,30,.8)";
    g.shadowOffsetX = 5000;
    for (const p of srParts) {
      if (p.k === "water") continue;
      g.shadowBlur = p.h > 1.5 ? 13 : 8;
      g.fillRect((p.x0 + 34) * S - 5000, (p.z0 + 24) * S, (p.x1 - p.x0) * S, (p.z1 - p.z0) * S);
    }
  }, false);
}

export const buildSr: BuildScene = (map, q) => {
  const high = q === "high", root = new THREE.Group();
  root.name = "sr";
  const sway = { value: 0 }, free: { dispose(): void }[] = [], tex = textures();
  free.push(...Object.values(tex));
  const k = createKit(sway), signs = createSigns(k), bulbs: Bulb[] = [], jets: Jet[] = [];
  const c: Ctx = { k, high, bulbs, jets, sign: signs.put };

  floors(k);
  banks(k, high);
  bridges(k);
  for (const p of srParts) DRAW[p.k]?.(c, p, (p.x0 + p.x1) / 2, (p.z0 + p.z1) / 2, p.x1 - p.x0, p.z1 - p.z0);
  for (const h of map.hatches) drain(c, h.x, h.z, h.id === "h-shed");
  edges(c);
  surround(c);

  // String lights over the plaza: poles stand in the pots and hedges.
  const poles: [number, number][] = [[-9, -7.2], [5, -7.5], [9.45, 1.4], [3, 7.1], [-3.2, 7.1], [-11.1, 1]];
  for (const [x, z] of poles) k.cyl("wood", "#6e4a40", x, 0.4, z, 0.05, 0.04, 2.7, 6);
  for (const [a, b] of [[0, 4], [1, 3], [5, 1], [0, 5], [1, 2], [2, 3]]) {
    const [x0, z0] = poles[a], [x1, z1] = poles[b], n = Math.round(Math.hypot(x1 - x0, z1 - z0) / 0.85);
    for (let i = 1; i < n; i++) {
      const t = i / n, y = 3 - Math.sin(t * Math.PI) * 0.5, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t;
      k.ball("glow", "#ffdc96", x, y, z, 0.05, 0.05, 0.05, 5);
      bulbs.push({ x, y, z, color: "#ffb85a", size: 0.55, phase: i * 1.7 + a });
    }
  }
  signs.put("OAK HILL", "#8a5a34", "#ffe6ae", -21.2, 0.66, -9, 1.5, 0.38, 0);
  signs.put("IRON HORSE TRAIL", "#8a5a34", "#ffe6ae", -14.3, 0.66, 14.72, 2.1, 0.46, 0);
  signs.put("LIBRARY", "#f3e3bd", "#2f6a52", 3.4, 0.62, -14.56, 2.4, 0.62, 0);
  signs.put("GYM", "#f1b93e", "#33558a", -12.8, 0.62, -14.56, 1.8, 0.62, 0);
  signs.put("BOBA", "#fff2e2", "#b2476c", 13, 0.62, 11.64, 2, 0.62, 0);
  signs.put("GARAGE BAND: LOUD", "#fff2e2", "#c8432f", -26.3, 0.62, 17.03, 2.2, 0.5, 0);

  // Sprinklers. A valve that is stuck makes all of them run.
  for (const [x, z, group] of HEADS) {
    k.cyl("paint", "#3b4252", x, 0, z, 0.09, 0.06, 0.12, 7);
    for (let a = 0; a < 3; a++) jets.push({ x, y: 0.12, z, away: group ? 2.6 : 1.9, up: group ? 4.2 : 3, n: group ? 60 : 34, spin: group ? 2.6 : 1.5, group, arc: 0, dir: (a * Math.PI * 2) / 3 + x });
  }
  // Splash pad.
  for (let i = 0; i < 6; i++) jets.push({ x: -2.6 + Math.cos(i * 1.047) * 1.6, y: 0.06, z: 17.9 + Math.sin(i * 1.047) * 1.6, away: 0.9, up: 3.3, n: 26, spin: 0, group: 0, arc: 0.3, dir: i * 1.047 + Math.PI });

  const signTex = signs.texture();
  free.push(signTex, ...k.build(root, tex, signTex));

  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, y = 0) => {
    const o = new THREE.Mesh(g, m);
    o.position.y = y;
    root.add(o);
    free.push(g, m);
    return o;
  };
  const land = mesh(terrain(high), new THREE.MeshStandardMaterial({ vertexColors: true, map: tex.grass, roughness: 0.95 }));
  land.receiveShadow = true;

  // Water with painted strokes.
  const ripple = canvasTex(512, 512, (g) => {
    const r = rng(3);
    g.fillStyle = "#3f97a0";
    g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 90; i++) {
      g.strokeStyle = ["rgba(130,205,205,.5)", "rgba(240,250,235,.55)", "rgba(28,110,125,.5)"][i % 3];
      g.lineWidth = 3 + r() * 4;
      g.lineCap = "round";
      const x = r() * 512, y = r() * 512, l = 20 + r() * 50;
      for (const o of [0, -512]) { g.beginPath(); g.moveTo(x + o, y); g.quadraticCurveTo(x + o + l / 2, y - 9, x + o + l, y); g.stroke(); }
    }
  });
  ripple.repeat.set(0.28, 0.28);
  free.push(ripple);
  const wg = new THREE.ShapeGeometry([new THREE.Shape(round(CREEK, CREEK_R)), new THREE.Shape(round(LAKE, 1.5))], 4);
  wg.rotateX(-Math.PI / 2);
  mesh(wg, new THREE.MeshStandardMaterial({ map: ripple, roughness: 0.25, metalness: 0.05 }), -0.2).receiveShadow = true;

  const overlay = (map: THREE.Texture, w: number, d: number, y: number, opacity: number) => {
    const g = new THREE.PlaneGeometry(w, d);
    g.rotateX(-Math.PI / 2);
    free.push(map);
    const o = mesh(g, new THREE.MeshBasicMaterial({ map, transparent: true, opacity, depthWrite: false }), y);
    return o;
  };
  overlay(shade(), 68, 48, 0.082, 0.5).renderOrder = 1;
  // Puddles that grow in the crisis.
  const puddles = overlay(canvasTex(1088, 768, (g) => {
    const r = rng(8);
    for (const [x, z] of HEADS) for (let i = 0; i < 5; i++) {
      const a = (x + 34 + (r() - 0.5) * 3) * 16, b = (z + 24 + (r() - 0.5) * 2.4) * 16;
      g.fillStyle = "rgba(108,178,196,.85)";
      g.beginPath();
      g.ellipse(a, b, 14 + r() * 18, 9 + r() * 12, 0, 0, 7);
      g.fill();
    }
  }, false), 68, 48, 0.088, 0);
  puddles.renderOrder = 2;
  puddles.visible = false;
  // Cloud shadows cross the lawns.
  const drift = high ? overlay(canvasTex(256, 256, (g) => {
    const r = rng(12);
    g.shadowColor = "#2a2038";
    g.shadowBlur = 26;
    g.shadowOffsetX = 1000;
    for (let i = 0; i < 9; i++) { const x = 60 + r() * 130, y = 80 + r() * 90; g.beginPath(); g.ellipse(x - 1000, y, 30 + r() * 20, 16 + r() * 10, 0, 0, 7); g.fill(); }
  }), 68, 48, 0.094, 0.2) : null;
  if (drift) drift.renderOrder = 3;

  // ---------- moving parts ----------
  const model = (fn: (kit: Kit) => void) => {
    const m = createKit(sway), g = new THREE.Group();
    fn(m);
    free.push(...m.build(g, tex));
    root.add(g);
    return g;
  };
  const sails = model((m) => {
    for (let i = 0; i < 10; i++) m.at(0, 0, 0, 0, () => {
      const a = (i * Math.PI) / 5;
      m.box("paint", i % 2 ? "#f7f1e4" : "#d9574a", -Math.sin(a) * 0.35, Math.cos(a) * 0.35, 0, 0.34, 1.15, 0.05, { rz: a, ry: 0, edge: 0.02 });
    });
    m.cyl("paint", "#f1b93e", 0, 0, 0, 0.17, 0.12, 0.16, 10, { rx: Math.PI / 2 });
  });
  sails.position.set(-21.9, 5.25, -21.4);

  const seats = [0, 1].map((i) => {
    const g = model((m) => {
      for (const s of [-1, 1]) m.box("paint", "#6b6470", s * 0.24, -0.98, 0, 0.03, 0.98, 0.03, { edge: 0.005 });
      m.box("felt", i ? "#e4572e" : "#ffd25e", 0, -1.02, 0, 0.56, 0.07, 0.26);
      m.box("paint", i ? "#e4572e" : "#ffd25e", 0, -1.02, 0, 0.54, 0.06, 0.24);
    });
    g.position.set(-13.7 + i * 1.35, 1.42, 20.9);
    return g;
  });

  const gooseSrc = model((m) => {
    m.ball("paint", "#8a705a", 0, 0.24, -0.05, 0.24, 0.19, 0.38, 12);
    m.ball("paint", "#e9dcc4", 0, 0.17, 0.02, 0.2, 0.15, 0.3, 10);
    m.cyl("paint", "#6d5644", 0, 0.24, -0.36, 0.13, 0.02, 0.26, 6, { rx: -1.2 });
    m.cyl("paint", "#2d2a30", 0, 0.28, 0.22, 0.09, 0.06, 0.45, 8, { rx: 0.2 });
    m.ball("paint", "#2d2a30", 0, 0.76, 0.34, 0.09, 0.085, 0.12, 8);
    m.ball("paint", "#fbf4e2", 0, 0.73, 0.33, 0.096, 0.05, 0.07, 8);
    m.cyl("paint", "#3b3840", 0, 0.75, 0.42, 0.045, 0.015, 0.14, 5, { rx: Math.PI / 2 });
  });
  root.remove(gooseSrc);
  const src = gooseSrc.children[0] as THREE.Mesh;
  // cx, cz, rx, rz, speed, scale
  const flock = [[21, -4, 1.5, 3.2, 0.3, 1.15], [21, -2.4, 1.2, 1.6, -0.36, 1], [28.3, -3, 1.05, 3.4, 0.26, 1.1], [28.3, -5.6, 0.8, 1.2, -0.45, 0.95], [-18, -9.8, 0.35, 3.6, 0.17, 0.8], [-6, 8.8, 3, 0.4, 0.14, 0.8]];
  const geese = new THREE.InstancedMesh(src.geometry, src.material, flock.length + 3);
  geese.castShadow = true;
  geese.frustumCulled = false;
  root.add(geese);
  free.push(geese);

  const balloon = model((m) => {
    for (let i = 0; i < 12; i++) m.add("felt", new THREE.SphereGeometry(4, 3, 14, (i * Math.PI) / 6, Math.PI / 6, 0, 2.55), ["#e4572e", "#ffd25e", "#fff3d6", "#2a9d8f"][i % 4]);
    m.cyl("wood", "#a9713f", 0, -5.9, 0, 0.7, 0.85, 1, 10);
    for (const a of [-1, 1]) for (const b of [-1, 1]) m.cyl("wood", "#6e4a40", a * 0.6, -5, b * 0.6, 0.05, 0.05, 1.9, 4, { rx: b * 0.25, rz: -a * 0.25 });
  });
  const clouds = model((m) => {
    const r = rng(31);
    for (let i = 0; i < 8; i++) {
      const x = -80 + i * 23, z = -52 - r() * 30, y = 19 + r() * 8;
      for (let j = 0; j < 5; j++) m.lump("felt", "#fff2de", x + (j - 2) * 2.7, y + r() * 1.3 - Math.abs(j - 2) * 0.5, z + r() * 2, 2.8 - Math.abs(j - 2) * 0.55, 1.7 - Math.abs(j - 2) * 0.3, 2, high ? 2 : 1, 0.08);
    }
    // Mount Diablo: two peaks of painted card behind the hills.
    for (const [pts, z, col] of [[[[-74, -2], [-50, 9], [-34, 15], [-22, 25], [-17, 23.5], [-9, 28], [6, 17], [24, 11], [50, -2]], -92, "#9c86a0"], [[[-96, -4], [-70, 9], [-48, 7], [-30, 13], [-6, 9], [14, 14], [40, 8], [66, 12], [100, -4]], -88, "#c09a78"]] as [number[][], number, string][]) {
      const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
      m.add("felt", new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }), col, 0, 0, z, {}, false);
    }
  });
  for (const g of [balloon, clouds]) g.traverse((o) => { o.castShadow = false; });

  const flags = model((m) => {
    for (const [x, z, h, col] of [[-19.9, -20.4, 3, "#e4572e"], [16.6, -12.8, 3, "#2b6cb0"], [20.5, 14.1, 2.4, "#ffd25e"], [-3.2, -15.2, 2.7, "#f1b93e"]] as [number, number, number, string][]) {
      m.cyl("wood", "#efe4cc", x, 0, z, 0.05, 0.04, h, 6);
      m.ball("paint", "#f1b93e", x, h, z, 0.08);
      const g = new THREE.PlaneGeometry(1, 0.55, 8, 1);
      g.translate(0.52, 0, 0);
      m.add("leaf", g, col, x, h - 0.35, z, {}, false);
    }
  });
  flags.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.Material | undefined;
    if (o.name !== "sr-leaf" || !m) return;
    m.side = THREE.DoubleSide;
    m.onBeforeCompile = (s) => {
      s.uniforms.uSway = sway;
      s.vertexShader = "uniform float uSway;\n" + s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n transformed.z += sin(uSway * 5. - position.x * 5.) * .12;");
    };
  });

  const lamps: THREE.PointLight[] = [];
  if (high) for (const [x, y, z, col, i, dist] of [[-2, 1.5, -5.6, "#ffb35a", 9, 8], [17, 2, 7.4, "#ffc0a0", 6, 7], [-28.4, 1.8, 19.6, "#ffb870", 7, 7]] as [number, number, number, string, number, number][]) {
    const l = new THREE.PointLight(col, i, dist, 1.8);
    l.position.set(x, y, z);
    lamps.push(l);
    root.add(l);
  }

  const fx = createFx(jets, bulbs, [{ x: -20.35, z: -11.5 }, { x: 22.25, z: 18.7 }], high);
  root.add(fx.root);

  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  const place = (i: number, x: number, y: number, z: number, yaw: number, s: number) => {
    geese.setMatrixAt(i, M.compose(P.set(x, y, z), Q.setFromAxisAngle(UP, yaw), S.set(s, s, s)));
  };

  return {
    root,
    sky: { background: "#f2cf9c", fog: "#f0cda0", key: "#ffd09a", keyIntensity: 3.4, ambient: "#a9b9dc", ambientIntensity: 1.1 },
    setTrouble(kind) { fx.set(kind); },
    update(dt, t) {
      sway.value = t;
      fx.update(dt, t);
      const wet = fx.wet;
      puddles.visible = wet > 0.02;
      (puddles.material as THREE.MeshBasicMaterial).opacity = wet * 0.6;
      ripple.offset.set(Math.sin(t * 0.25) * 0.06, -t * 0.035);
      if (drift) (drift.material as THREE.MeshBasicMaterial).map!.offset.x = -t * 0.008;
      sails.rotation.z = -t * 0.9;
      seats[0].rotation.x = Math.sin(t * 1.9) * 0.42;
      seats[1].rotation.x = Math.sin(t * 1.7 + 1.4) * 0.3;
      balloon.position.set(16 + Math.sin(t * 0.05) * 16, 17 + Math.sin(t * 0.3) * 0.7, -44);
      balloon.rotation.y = t * 0.06;
      for (let i = 0; i < flock.length; i++) {
        const [x, z, a, b, v, s] = flock[i], w = t * v + i * 1.9;
        place(i, x + Math.cos(w) * a, -0.26 + Math.sin(t * 2 + i) * 0.02, z + Math.sin(w) * b, Math.atan2(-Math.sin(w) * a * v, Math.cos(w) * b * v), s);
      }
      // The angry goose and two friends stand in the water by the pier.
      for (let i = 0; i < 3; i++) place(flock.length + i, 26.95 + i * 0.5, -0.16 + Math.abs(Math.sin(t * (i ? 1.3 : 5) + i)) * 0.05, -3.4 + (i - 1) * (i ? 0.9 : 0), -Math.PI / 2 + Math.sin(t * (i ? 0.7 : 2.4) + i) * 0.35, i ? 0.85 : 1.35);
      geese.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      fx.dispose();
      for (const f of free) f.dispose();
      for (const l of lamps) l.dispose();
      root.removeFromParent();
      root.clear();
    },
  };
};
