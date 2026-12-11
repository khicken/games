// Street furniture from OSM (campus-street.ts): mast-arm traffic signals with street name blades, blue-light
// emergency phones, picnic tables and cafe seating, USPS boxes, hydrants, flagpoles, post clocks, bollards, fences,
// garden walls and hedges, CWRU banners on the lamp posts along campus roads, storefront signs and awnings, and
// parked cars in the surface lots.
// Draw calls: one vertex-coloured static mesh (everything solid), one unlit mesh (signal lenses, phone beacons, clock
// faces), one atlas mesh (every sign, banner and blade), one alpha-tested fence mesh, and two instanced car meshes.

import { campusFace } from "./type";
import * as THREE from "three";
import { seasonAt } from "./season";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Collider } from "./contracts";
import type { StreetData } from "./data/campus-street";
import { addSnow, ENV } from "./render-env";
import { addHedge, bendMarked, limp } from "./world-brush";
import { Kit, Mesher } from "./world-kit";
import type { Terrain } from "./world-geom";
import { ATLAS_W, freeCanvas, packSigns, signPx } from "./sign-pack";
import { rot, rotBoxes } from "./world-art";
import { CAMPUS } from "./data/campus";
import { pavementOf } from "./pavement";
import { sportFences } from "./sports-data";

export interface Street {
  group: THREE.Group;
  colliders: Collider[];
  update(focus: THREE.Vector3): void;
  dispose(): void;
}

const POLE = 0x2a2d30, HEAD = 0x1c1d1f, WOOD = 0x8a5a36, IRON = 0x1e2224, GALV = 0x9aa0a6;
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

// ------------------------------------------------------------------------------------------------
// Sign atlas, shelf-packed (sign-pack.ts). Each entry is drawn by a callback as if its cell were 128 px tall, scaled
// to the pixels a sign of its real height (metres) needs.
type Cell = { u0: number; v0: number; u1: number; v1: number };
class Atlas {
  private items: { w: number; px: number; draw: (g: CanvasRenderingContext2D, w: number, h: number) => void; cell?: Cell }[] = [];
  add(metres: number, aspect: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void) {
    const it: { w: number; px: number; draw: typeof draw; cell?: Cell } = { w: Math.max(16, Math.min(1024, Math.round(128 * aspect))), px: signPx(metres), draw };
    this.items.push(it);
    return it;
  }
  build(): THREE.CanvasTexture {
    const AW = ATLAS_W, RH = 128;
    const size = this.items.map((it) => ({ w: Math.round((it.w * it.px) / RH), h: it.px }));
    const { at, height } = packSigns(size);
    const c = document.createElement("canvas");
    c.width = AW;
    c.height = height;
    const g = c.getContext("2d")!;
    this.items.forEach((it, i) => {
      const [x0, y0] = at[i];
      g.save();
      const { w, h } = size[i];
      g.translate(x0, y0);
      g.beginPath();
      g.rect(0, 0, w, h);
      g.clip();
      g.scale(w / it.w, h / RH);
      it.draw(g, it.w, RH);
      g.restore();
      it.cell = { u0: (x0 + 0.5) / AW, u1: (x0 + w - 0.5) / AW, v1: 1 - (y0 + 0.5) / c.height, v0: 1 - (y0 + h - 0.5) / c.height };
    });
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    freeCanvas(t);
    return t;
  }
}

function fitText(g: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, size: number, font: string, weight = "600") {
  // CSS font shorthand: weight before size, or the whole string is rejected
  g.font = `${weight} ${size}px ${(font = campusFace(font))}`;
  const w = g.measureText(text).width;
  if (w > maxW) g.font = `${weight} ${(size * maxW) / w}px ${font}`;
  g.fillText(text, x, y);
}

const abbrev = (n: string) =>
  n
    .replace(/Martin Luther King,? Junior/i, "MLK Jr")
    .replace(/\bEast (\d+)(st|nd|rd|th) Street\b/i, "E $1 St")
    .replace(/\bAvenue\b/, "Ave")
    .replace(/\bRoad\b/, "Rd")
    .replace(/\bStreet\b/, "St")
    .replace(/\bBoulevard\b/, "Blvd")
    .replace(/\bDrive\b/, "Dr")
    .replace(/\bParkway\b/, "Pkwy");

// Quads with UVs from an atlas cell; (rx, rz) runs along the sign, the face looks along (nx, nz).
class Quads {
  pos: number[] = [];
  uv: number[] = [];
  nor: number[] = [];
  add(cx: number, cy: number, cz: number, rx: number, rz: number, w: number, h: number, c: Cell, flip = false) {
    const hx = (rx * w) / 2, hz = (rz * w) / 2;
    const a = [cx - hx, cy - h / 2, cz - hz], b = [cx + hx, cy - h / 2, cz + hz], cc = [cx + hx, cy + h / 2, cz + hz], d = [cx - hx, cy + h / 2, cz - hz];
    const [ul, ur] = flip ? [c.u1, c.u0] : [c.u0, c.u1];
    // normal = up x right, matching the counter-clockwise order a b c d seen from the front
    const nx = -rz, nz = rx;
    const P = [a, b, cc, a, cc, d], U = [[ul, c.v0], [ur, c.v0], [ur, c.v1], [ul, c.v0], [ur, c.v1], [ul, c.v1]];
    for (let j = 0; j < 6; j++) {
      this.pos.push(P[j][0], P[j][1], P[j][2]);
      this.uv.push(U[j][0], U[j][1]);
      this.nor.push(nx, 0, nz);
    }
  }
  /** Text running upwards: the cell is turned a quarter so its left end is at the bottom. */
  up(cx: number, cy: number, cz: number, yaw: number, w: number, h: number, c: Cell) {
    const rx = -Math.cos(yaw), rz = Math.sin(yaw), hx = (rx * w) / 2, hz = (rz * w) / 2, nx = -Math.sin(yaw), nz = -Math.cos(yaw);
    const a = [cx - hx, cy - h / 2, cz - hz], b = [cx + hx, cy - h / 2, cz + hz], cc = [cx + hx, cy + h / 2, cz + hz], d = [cx - hx, cy + h / 2, cz - hz];
    const ua = [c.u0, c.v1], ub = [c.u0, c.v0], uc = [c.u1, c.v0], ud = [c.u1, c.v1];
    for (const [p, t] of [[a, ua], [b, ub], [cc, uc], [a, ua], [cc, uc], [d, ud]]) {
      this.pos.push(p[0], p[1], p[2]);
      this.uv.push(t[0], t[1]);
      this.nor.push(nx, 0, nz);
    }
  }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    g.computeBoundingSphere();
    return g;
  }
}

// ------------------------------------------------------------------------------------------------
// Local models (local -z is the front)
function phoneGeo(lens: Kit) {
  // CWRU blue-light tower (2026 Street View): slim bright blue square column with EMERGENCY down the sides, call panel
  // at the front, blue light on top and a dome camera hanging from a curved arm
  const k = new Kit(), B = 0x1238b8;
  k.box(0.55, 0.08, 0.55, 0, 0.04, 0, 0x8d8d88);
  k.box(0.3, 2.75, 0.3, 0, 0.08 + 1.375, 0, B);
  k.box(0.24, 0.5, 0.02, 0, 1.25, -0.155, 0x9ea4a8);
  k.box(0.06, 0.06, 0.02, 0, 1.14, -0.168, 0xc4271c);
  k.box(0.12, 0.1, 0.012, 0, 1.36, -0.166, 0x22262a);
  k.box(0.33, 0.05, 0.33, 0, 2.85, 0, B);
  const A: [number, number][] = [[0, 3.05], [0, 3.35], [-0.12, 3.55], [-0.36, 3.6], [-0.5, 3.5]];
  for (let i = 1; i < A.length; i++) k.limb(v3(0, A[i - 1][1], A[i - 1][0]), v3(0, A[i][1], A[i][0]), 0.025, 0.025, 6, 0xc9cdd0);
  k.sphere(0.11, 0, 3.4, -0.5, 0x202327, 1);
  k.cyl(0.12, 0.12, 0.06, 10, 0, 3.42, -0.5, 0xe9e9e6);
  lens.cyl(0.11, 0.11, 0.2, 10, 0, 2.88, 0, 0x4f9bff);
  return k;
}
function tableGeo() {
  // black steel-slat picnic table, as on the quads and at Tinkham Veale
  const k = new Kit(), M = 0x1c1e20;
  for (let i = 0; i < 6; i++) k.box(1.8, 0.035, 0.105, 0, 0.75, -0.325 + i * 0.13, M);
  for (const z of [-0.68, 0.68]) for (const o of [-0.08, 0.04]) k.box(1.8, 0.035, 0.1, 0, 0.45, z + o + 0.02, M);
  for (const x of [-0.6, 0.6]) {
    k.box(0.05, 0.05, 1.5, x, 0.42, 0, M);
    k.box(0.05, 0.05, 0.75, x, 0.72, 0, M);
    for (const s of [-1, 1]) {
      k.box(0.05, 0.8, 0.05, x, 0.37, s * 0.36, M, 0, s * 0.35);
      k.box(0.05, 0.03, 0.2, x, 0.015, s * 0.52, M);
    }
  }
  return k;
}
function cafeGeo() {
  const k = new Kit(), M = 0x23272b;
  k.cyl(0.38, 0.38, 0.04, 12, 0, 0.72, 0, M);
  k.cyl(0.03, 0.03, 0.72, 5, 0, 0, 0, M);
  k.cyl(0.22, 0.22, 0.03, 8, 0, 0, 0, M);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.4, x = Math.cos(a) * 0.72, z = Math.sin(a) * 0.72;
    k.box(0.42, 0.04, 0.42, x, 0.45, z, M, -a);
    k.box(0.42, 0.42, 0.04, x + Math.cos(a) * 0.2, 0.68, z + Math.sin(a) * 0.2, M, Math.PI / 2 - a);
    for (const [dx, dz] of [[-0.17, -0.17], [0.17, 0.17], [-0.17, 0.17], [0.17, -0.17]]) k.box(0.03, 0.45, 0.03, x + dx, 0.22, z + dz, M);
  }
  return k;
}
function postboxGeo() {
  const k = new Kit(), B = 0x1d4e9a;
  for (const x of [-0.22, 0.22]) for (const z of [-0.22, 0.22]) k.box(0.05, 0.22, 0.05, x, 0.11, z, B);
  k.box(0.52, 0.85, 0.5, 0, 0.64, 0, B);
  const top = new THREE.CylinderGeometry(0.26, 0.26, 0.5, 12, 1, false, 0, Math.PI);
  top.rotateX(Math.PI / 2);
  top.rotateY(Math.PI / 2);
  top.rotateZ(Math.PI / 2);
  top.translate(0, 1.06, 0);
  k.add(top, B);
  k.box(0.32, 0.05, 0.03, 0, 1.0, -0.26, 0x9aa4b0);
  return k;
}
function hydrantGeo() {
  const k = new Kit(), R = 0xb3261e, S = 0xc9ccd0;
  k.cyl(0.2, 0.2, 0.06, 8, 0, 0, 0, R);
  k.cyl(0.14, 0.15, 0.55, 8, 0, 0.06, 0, R);
  k.cyl(0.17, 0.17, 0.05, 8, 0, 0.6, 0, R);
  k.sphere(0.14, 0, 0.66, 0, S, 0, 1, 0.7, 1);
  k.cyl(0.03, 0.04, 0.06, 5, 0, 0.74, 0, S);
  for (const [x, z] of [[0.17, 0], [-0.17, 0], [0, -0.17]]) k.sphere(0.06, x, 0.42, z, S, 0);
  return k;
}
function flagGeo() {
  const k = new Kit();
  k.cyl(0.25, 0.3, 0.3, 8, 0, 0, 0, 0x9b968c);
  k.cyl(0.045, 0.08, 10, 8, 0, 0.3, 0, 0xe8e8e8);
  k.sphere(0.09, 0, 10.38, 0, 0xc8a447, 0);
  for (let i = 0; i < 7; i++) k.box(1.55, 0.95 / 7, 0.02, 0.85, 9.35 - i * (0.95 / 7), 0, i % 2 ? 0xf2f2f2 : 0xb22234);
  k.box(0.65, 0.95 * 4 / 7, 0.03, 0.4, 9.35 - 0.95 * 1.5 / 7, 0, 0x3c3b6e);
  return k;
}
function clockGeo(lens: Kit) {
  const k = new Kit(), B = 0x161819;
  k.cyl(0.25, 0.3, 0.6, 8, 0, 0, 0, B);
  k.cyl(0.09, 0.11, 2.8, 8, 0, 0.6, 0, B);
  k.cyl(0.14, 0.14, 0.2, 8, 0, 3.3, 0, B);
  const head = new THREE.CylinderGeometry(0.46, 0.46, 0.26, 18);
  head.rotateX(Math.PI / 2);
  head.translate(0, 3.95, 0);
  k.add(head, B);
  for (const s of [-1, 1]) {
    const face = new THREE.CircleGeometry(0.38, 16);
    if (s < 0) face.rotateY(Math.PI);
    face.translate(0, 3.95, s * 0.135);
    lens.add(face, 0xf3eedc);
    k.box(0.03, 0.26, 0.02, 0.06, 4.03, s * 0.15, B, 0, 0, -0.5);
    k.box(0.03, 0.18, 0.02, -0.05, 3.9, s * 0.15, B, 0, 0, 2.2);
  }
  k.cone(0.12, 0.25, 8, 0, 4.4, 0, B);
  return k;
}
function bollardGeo() {
  const k = new Kit();
  k.cyl(0.11, 0.12, 0.85, 8, 0, 0, 0, 0x34383c);
  k.sphere(0.11, 0, 0.85, 0, 0x34383c, 0, 1, 0.5, 1);
  k.box(0.23, 0.05, 0.23, 0, 0.68, 0, 0xd7b33b, Math.PI / 4);
  return k;
}
function bannerBracket() {
  const k = new Kit();
  for (const y of [2.55, 3.7]) k.box(0.78, 0.035, 0.035, 0.42, y, 0, IRON);
  return k;
}
function signalPole(k: Kit, lens: Kit, arm: number, heads: number, green: boolean) {
  k.cyl(0.36, 0.36, 0.25, 10, 0, -0.05, 0, 0xa3a097);
  k.cyl(0.13, 0.17, 7.0, 10, 0, 0.2, 0, POLE);
  k.cyl(0.11, 0.11, 0.18, 8, 0, 7.2, 0, POLE);
  k.limb(v3(0, 6.35, 0), v3(arm, 6.45, 0), 0.11, 0.07, 8, POLE);
  k.limb(v3(0, 7.1, 0), v3(Math.min(arm, 2.6), 6.45, 0), 0.04, 0.03, 5, POLE); // tie rod
  const sp = heads > 1 ? Math.min(3.4, (arm - 1.6) / (heads - 1)) : 0;
  for (let i = 0; i < heads; i++) {
    const x = arm - 0.45 - i * sp;
    k.box(0.04, 0.3, 0.04, x, 6.25, 0, POLE);
    k.box(0.62, 1.34, 0.04, x, 5.55, 0.16, HEAD); // backplate
    k.box(0.64, 0.04, 0.05, x, 6.23, 0.16, 0xe0c22c); // retroreflective border, top and bottom
    k.box(0.64, 0.04, 0.05, x, 4.87, 0.16, 0xe0c22c);
    k.box(0.36, 1.08, 0.3, x, 5.55, 0, HEAD);
    for (let j = 0; j < 3; j++) {
      const y = 5.89 - j * 0.34;
      k.box(0.3, 0.03, 0.2, x, y + 0.14, -0.24, HEAD); // visor
      const lit = (j === 0 && !green) || (j === 2 && green);
      const c = j === 0 ? (lit ? 0xff3b2a : 0x3a1310) : j === 1 ? 0x3a2a0c : lit ? 0x3cff9a : 0x0e2c1c;
      const g = new THREE.CircleGeometry(0.11, 8);
      g.rotateY(Math.PI); // face -z
      g.translate(x, y, -0.16);
      lens.add(g, c);
    }
  }
  // pedestrian signal and push button on the pole
  k.box(0.32, 0.42, 0.22, 0, 2.9, -0.2, HEAD);
  lens.box(0.24, 0.28, 0.02, 0, 2.9, -0.32, green ? 0xeef4ff : 0xff7a22);
  k.box(0.1, 0.16, 0.08, 0, 1.1, -0.16, 0xd5b52f);
}
function carGeo(suv: boolean) {
  // side profile swept across the width, glass house tapering in to a painted roof; tinted per instance (white =
  // paint), dark parts stay dark; front = local -z
  const k = new Kit(), W = 0xffffff, G = 0x10151b, T = 0x0c0d0e, w = suv ? 1.9 : 1.8, h = w / 2;
  const tri = (P: number[][], faces: number[][], c: number) => {
    const pos: number[] = [];
    for (const q of faces) for (let i = 1; i + 1 < q.length; i++) pos.push(...P[q[0]], ...P[q[i]], ...P[q[i + 1]]);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    k.add(g, c);
  };
  // lower body: [z, y] round the side, nose first; shoulders pinch in a little at the top edge
  const R = suv
    ? [[-2.32, 0.34], [-2.36, 0.62], [-2.28, 0.86], [-2.0, 0.98], [-1.0, 1.06], [2.2, 1.1], [2.34, 0.95], [2.36, 0.5], [2.28, 0.34]]
    : [[-2.3, 0.28], [-2.36, 0.5], [-2.26, 0.68], [-1.9, 0.79], [-0.95, 0.9], [1.45, 0.96], [2.2, 0.93], [2.34, 0.8], [2.35, 0.45], [2.26, 0.28]];
  const n = R.length, hw = R.map(([, y]) => (y > 0.75 ? h - 0.05 : h));
  const P: number[][] = [...R.map(([z, y], i) => [-hw[i], y, z]), ...R.map(([z, y], i) => [hw[i], y, z])];
  const L: number[] = [], Rr: number[] = [], skin: number[][] = [];
  for (let i = 0; i < n; i++) {
    L.push(i);
    Rr.unshift(n + i);
    const j = (i + 1) % n;
    skin.push([j, i, n + i, n + j]);
  }
  tri(P, [L.slice().reverse(), Rr.slice().reverse(), ...skin.map((q) => q.slice().reverse())], W);
  // glass house
  const [z0, z1, z2, z3, yb, yt] = suv ? [-1.05, -0.42, 1.95, 2.24, 1.05, 1.68] : [-1.0, -0.3, 0.95, 1.72, 0.9, 1.4], wb = h - 0.07, wt = h - (suv ? 0.2 : 0.26);
  const H = [[-wb, yb, z0], [wb, yb, z0], [wb, yb, z3], [-wb, yb, z3], [-wt, yt, z1], [wt, yt, z1], [wt, yt, z2], [-wt, yt, z2]];
  tri(H, [[4, 5, 1, 0], [5, 6, 2, 1], [6, 7, 3, 2], [7, 4, 0, 3]], G);
  // roof skin and pillars
  const e = 0.015, Q = [[-wt - e, yt, z1 - 0.05], [wt + e, yt, z1 - 0.05], [wt + e, yt, z2 + 0.06], [-wt - e, yt, z2 + 0.06], [-wt + 0.08, yt + 0.06, z1 + 0.12], [wt - 0.08, yt + 0.06, z1 + 0.12], [wt - 0.08, yt + 0.06, z2 - 0.1], [-wt + 0.08, yt + 0.06, z2 - 0.1]];
  tri(Q, [[7, 6, 5, 4], [4, 5, 1, 0], [5, 6, 2, 1], [6, 7, 3, 2], [7, 4, 0, 3]], W);
  const mid = (z1 + z2) / 2 + 0.1;
  for (const s of [-1, 1]) {
    k.limb(v3(s * wb, yb, z0), v3(s * wt, yt, z1), 0.035, 0.03, 4, W);
    k.limb(v3(s * wb, yb, z3), v3(s * wt, yt, z2), 0.06, 0.05, 4, W);
    k.limb(v3(s * (wb + 0.005), yb, mid), v3(s * (wt + 0.005), yt, mid), 0.035, 0.03, 4, T);
    k.box(0.16, 0.1, 0.12, s * (h + 0.04), yb + 0.06, z0 + 0.42, W); // mirror
    k.box(0.012, 0.03, 0.14, s * h, 0.78, 0.35, 0x3a3d40); // door pull
    k.box(0.02, 0.09, 3.0, s * (h + 0.004), R[0][1] + 0.05, 0, T); // sill
    k.box(0.42, 0.12, 0.05, s * (h - 0.3), suv ? 0.8 : 0.63, suv ? -2.33 : -2.31, 0xe9ecee, s * -0.25); // headlight
    k.box(0.34, 0.14, 0.04, s * (h - 0.24), suv ? 0.88 : 0.77, 2.345, 0x8c0f12); // tail light
  }
  k.box(w - 1.0, 0.16, 0.03, 0, suv ? 0.72 : 0.52, -2.365, 0x0d0e10); // grille
  k.box(0.32, 0.15, 0.02, 0, suv ? 0.7 : 0.6, 2.365, 0xd9dbdc); // plate
  k.box(w - 0.1, 0.12, 0.03, 0, R[0][1] + 0.06, 2.34, 0x1a1b1c);
  k.box(w - 0.1, 0.12, 0.03, 0, R[0][1] + 0.06, -2.33, 0x1a1b1c);
  for (const x of [-1, 1])
    for (const z of [-1.42, 1.42]) {
      const a = new THREE.CylinderGeometry(0.4, 0.4, 0.02, 12);
      a.rotateZ(Math.PI / 2);
      a.translate(x * (h - 0.002), 0.4, z);
      k.add(a, 0x060607); // arch shadow
      const t = new THREE.CylinderGeometry(0.335, 0.335, 0.22, 12);
      t.rotateZ(Math.PI / 2);
      t.translate(x * (h - 0.085), 0.335, z);
      k.add(t, T);
      const r = new THREE.CylinderGeometry(0.2, 0.22, 0.02, 8);
      r.rotateZ(Math.PI / 2);
      r.translate(x * (h + 0.03), 0.335, z);
      k.add(r, 0x8f9499);
    }
  return k.build();
}
const PAINT = [0xe9e9e6, 0xe9e9e6, 0x1a1b1d, 0x1a1b1d, 0x6b6e72, 0x6b6e72, 0xb4b8bc, 0xb4b8bc, 0x1f3c72, 0x8e1b1b, 0x2d4a3a, 0xa89a80, 0x5a3b2a, 0x9aa7b8];

// ------------------------------------------------------------------------------------------------
export function* createStreet(data: StreetData, terrain: Terrain, quality: string): Generator<void, Street, void> {
  const group = new THREE.Group();
  group.name = "street";
  const colliders: Collider[] = [];
  const solid: THREE.BufferGeometry[] = [], glow: THREE.BufferGeometry[] = [];
  const atlas = new Atlas();
  const quads: { cell: () => Cell; args: [number, number, number, number, number, number, number, boolean] }[] = [];
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  const place = (g: THREE.BufferGeometry, x: number, y: number, z: number, yaw: number, out: THREE.BufferGeometry[]) => {
    q.setFromAxisAngle(up, yaw);
    m.compose(p.set(x, y, z), q, one);
    const c = g.clone().applyMatrix4(m);
    out.push(c);
  };
  // atlas quad in a local frame: (lx, ly, lz) centre, w x h, facing local -z (or +z when back)
  const signQuad = (x: number, y: number, z: number, yaw: number, lx: number, ly: number, lz: number, w: number, h: number, it: { cell?: Cell }, back = false) => {
    const [ox, oz] = rot(lx, lz, yaw);
    const c = Math.cos(yaw), s = Math.sin(yaw); // local +x in world
    const rx = back ? c : -c, rz = back ? -s : s; // the viewer's right: local -x for the front face
    quads.push({ cell: () => it.cell!, args: [x + ox, y + ly, z + oz, rx, rz, w, h, false] });
  };

  // a sign whose text runs up the face (reads bottom to top), d metres out along local -z
  const upright: { x: number; y: number; z: number; yaw: number; w: number; h: number; it: { cell?: Cell } }[] = [];
  const vertQuad = (x: number, y: number, z: number, yaw: number, d: number, w: number, h: number, it: { cell?: Cell }) => upright.push({ x: x - Math.sin(yaw) * d, y, z: z - Math.cos(yaw) * d, yaw, w, h, it });

  // --- point furniture ---
  const PROTOS: Record<string, { g: THREE.BufferGeometry; l?: THREE.BufferGeometry; foot: [number, number, number] }> = {};
  const proto = (name: string, f: (lens: Kit) => Kit, foot: [number, number, number]) => {
    const lens = new Kit();
    const g = f(lens).build();
    let l: THREE.BufferGeometry | undefined;
    try {
      l = lens.build();
    } catch {
      l = undefined;
    }
    PROTOS[name] = { g, l, foot };
  };
  proto("phone", (l) => phoneGeo(l), [0.28, 0.28, 2.9]);
  proto("table", () => tableGeo(), [0.9, 0.8, 0.8]);
  proto("cafe", () => cafeGeo(), [0.95, 0.95, 0.8]);
  proto("postbox", () => postboxGeo(), [0.28, 0.28, 1.3]);
  proto("hydrant", () => hydrantGeo(), [0.2, 0.2, 0.8]);
  proto("flag", () => flagGeo(), [0.3, 0.3, 10]);
  proto("clock", (l) => clockGeo(l), [0.3, 0.3, 4.5]);
  proto("bollard", () => bollardGeo(), [0.13, 0.13, 0.9]);
  const emergency = atlas.add(0.28, 6.4, (g, w, h) => {
    g.fillStyle = "#1238b8";
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#ffffff";
    g.textAlign = "center";
    g.textBaseline = "middle";
    fitText(g, "EMERGENCY", w / 2, h / 2 + 6, w - 40, 104, "'Helvetica Neue', Arial, sans-serif", "700");
  });
  for (const [kind, list] of Object.entries(data.pts)) {
    const P = PROTOS[kind];
    if (!P) continue;
    for (const [x, z, yaw] of list) {
      if (kind === "clock" && Math.hypot(x - 18.3, z + 539.7) < 2) continue; // really a sundial: details-props.ts
      if (kind === "phone") for (let i = 0; i < 4; i++) vertQuad(x, terrain.at(x, z) + 1.9, z, yaw + (i * Math.PI) / 2, 0.153, 0.26, 1.66, emergency);
      const y = terrain.at(x, z);
      place(P.g, x, y, z, yaw, solid);
      if (P.l) place(P.l, x, y, z, yaw, glow);
      colliders.push(...rotBoxes(x, z, yaw, P.foot[0], P.foot[1], y, P.foot[2]));
    }
  }

  yield;
  // --- traffic signals ---
  const bladeCache = new Map<string, ReturnType<Atlas["add"]>>();
  const blade = (name: string) => {
    let it = bladeCache.get(name);
    if (!it)
      bladeCache.set(
        name,
        (it = atlas.add(0.44, 5.2, (g, w, h) => {
          g.fillStyle = "#1d6b3c";
          g.fillRect(0, 0, w, h);
          g.strokeStyle = "#ffffff";
          g.lineWidth = 5;
          g.strokeRect(6, 6, w - 12, h - 12);
          g.fillStyle = "#ffffff";
          g.textAlign = "center";
          g.textBaseline = "middle";
          fitText(g, abbrev(name), w / 2, h / 2 + 4, w - 30, 78, "'Helvetica Neue', Arial, sans-serif");
        })),
      );
    return it;
  };
  for (const s of data.poles) {
    const y = terrain.at(s.x, s.z);
    const k = new Kit(), lens = new Kit();
    signalPole(k, lens, s.a, s.h, Math.abs(Math.cos(s.y)) > 0.7);
    place(k.build(), s.x, y, s.z, s.y, solid);
    place(lens.build(), s.x, y, s.z, s.y, glow);
    colliders.push({ minX: s.x - 0.2, minY: y - 0.2, minZ: s.z - 0.2, maxX: s.x + 0.2, maxY: y + 7.4, maxZ: s.z + 0.2 });
    if (s.n) {
      const it = blade(s.n);
      const bx = Math.min(s.a - 1.4, 2.1);
      const kb = new Kit().box(2.3, 0.46, 0.04, bx, 6.85, 0, 0x1d6b3c).box(0.05, 0.4, 0.05, bx - 0.8, 6.6, 0, POLE).box(0.05, 0.4, 0.05, bx + 0.8, 6.6, 0, POLE);
      place(kb.build(), s.x, y, s.z, s.y, solid);
      signQuad(s.x, y, s.z, s.y, bx, 6.85, -0.025, 2.3, 0.44, it);
      signQuad(s.x, y, s.z, s.y, bx, 6.85, 0.025, 2.3, 0.44, it, true);
    }
  }

  // --- CWRU banners on lamp posts along campus roads ---
  const bannerIt = atlas.add(1.05, 0.58, (g, w, h) => {
    g.fillStyle = "#003071";
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#62b5e5";
    g.fillRect(0, h - 14, w, 6);
    g.fillStyle = "#ffffff";
    g.textAlign = "center";
    g.textBaseline = "middle";
    "CWRU".split("").forEach((ch, i) => fitText(g, ch, w / 2, 17 + i * 25, w - 10, 26, "Georgia, 'Times New Roman', serif", "700"));
  });
  const bracket = bannerBracket().build();
  for (let i = 0; i < data.banners.length; i += 3) {
    const x = data.banners[i], z = data.banners[i + 1], yaw = data.banners[i + 2], y = terrain.at(x, z);
    place(bracket, x, y, z, yaw, solid);
    signQuad(x, y, z, yaw, 0.47, 3.12, -0.012, 0.6, 1.05, bannerIt);
    signQuad(x, y, z, yaw, 0.47, 3.12, 0.012, 0.6, 1.05, bannerIt, true);
  }
  bracket.dispose();

  yield;
  // --- storefront signs and awnings ---
  const SHOP_BG = ["#1f4d2f", "#6d1a24", "#14284b", "#1c1c1c", "#7a5a32", "#a32020"];
  const AWN = [0x1f4d2f, 0x6d1a24, 0x14284b, 0x1c1c1c, 0x8a6b45, 0xa32020];
  for (const s of data.shops) {
    const w = Math.max(2.4, Math.min(7, s.n.length * 0.3 + 0.8)), h = 0.7, y = terrain.at(s.x, s.z);
    const it = atlas.add(h, w / h, (g, cw, ch) => {
      g.fillStyle = SHOP_BG[s.c % 6];
      g.fillRect(0, 0, cw, ch);
      g.fillStyle = "#f6efdc";
      g.textAlign = "center";
      g.textBaseline = "middle";
      fitText(g, s.n, cw / 2, ch / 2 + 3, cw - 24, 74, "'Gill Sans', 'Trebuchet MS', Arial, sans-serif");
    });
    const k = new Kit();
    k.box(w + 0.1, h + 0.1, 0.1, 0, 3.75, -0.06, 0x202224);
    const aw = w + 0.4, col = AWN[s.c % 6];
    k.box(aw, 0.04, 1.3, 0, 2.95, -0.62, col, 0, 0.42);
    k.box(aw, 0.26, 0.03, 0, 2.6, -1.22, col);
    for (const sx of [-1, 1]) k.box(0.03, 0.03, 1.2, (sx * aw) / 2, 2.95, -0.62, IRON, 0, 0.42);
    place(k.build(), s.x, y, s.z, s.y, solid);
    signQuad(s.x, y, s.z, s.y, 0, 3.75, -0.12, w, h, it);
  }

  yield;
  // --- barriers ---
  const ms = new Mesher(), green = new Mesher(); // green: hedges, which bend (world-brush.ts)
  const fx: number[] = [], fuv: number[] = [], fidx: number[] = [];
  const seg = [...data.seg, ...sportFences((x, z) => pavementOf(CAMPUS).depth(x, z) > 0)];
  let run = 0;
  for (let i = 0; i < seg.length; i += 6) {
    const x0 = seg[i], z0 = seg[i + 1], x1 = seg[i + 2], z1 = seg[i + 3], k = data.bk[seg[i + 4]], h = seg[i + 5];
    const y0 = terrain.at(x0, z0), y1 = terrain.at(x1, z1), L = Math.hypot(x1 - x0, z1 - z0);
    const cont = i > 0 && seg[i - 6 + 2] === x0 && seg[i - 6 + 3] === z0;
    if (!cont) run = 0;
    if (k === "wall") {
      ms.prism(x0, z0, x1, z1, 0.42, y0 + h, y1 + h, y0 - 0.3, y1 - 0.3, 0xa39a88);
      ms.prism(x0, z0, x1, z1, 0.52, y0 + h + 0.06, y1 + h + 0.06, y0 + h - 0.04, y1 + h - 0.04, 0xbdb5a5);
    } else if (k === "hedge") {
      const c = seasonAt().hedge, dark = c.getHex(), lit = c.clone().multiplyScalar(1.3).getHex();
      const n = Math.max(1, Math.min(6, Math.round(L / 0.8))); // short pieces, so it can bend
      for (let j = 0; j < n; j++) {
        const f = j / n, g = (j + 1) / n;
        const ax = x0 + (x1 - x0) * f, az = z0 + (z1 - z0) * f, bx = x0 + (x1 - x0) * g, bz = z0 + (z1 - z0) * g, ya = y0 + (y1 - y0) * f, yb = y0 + (y1 - y0) * g;
        green.prism(ax, az, bx, bz, 0.95, ya + h * 0.85, yb + h * 0.85, ya, yb, dark);
        green.prism(ax, az, bx, bz, 0.7, ya + h, yb + h, ya + h * 0.8, yb + h * 0.8, lit);
      }
    } else if (k === "bollard") {
      for (let t = 0; t < L; t += 1.6) {
        const x = x0 + ((x1 - x0) * t) / L, z = z0 + ((z1 - z0) * t) / L, y = terrain.at(x, z);
        ms.prism(x - 0.1, z, x + 0.1, z, 0.2, y + h, y + h, y, y, 0x3a3e42);
        colliders.push({ minX: x - 0.12, minY: y - 0.2, minZ: z - 0.12, maxX: x + 0.12, maxY: y + h, maxZ: z + 0.12 });
      }
      continue;
    } else if (k === "wood") {
      ms.prism(x0, z0, x1, z1, 0.05, y0 + h, y1 + h, y0, y1, 0x8b6a4a);
      ms.prism(x0 - 0.05, z0, x0 + 0.05, z0, 0.1, y0 + h + 0.05, y0 + h + 0.05, y0, y0, 0x6e5238);
    } else {
      // iron railing or chain link: posts, top rail, and an alpha-tested mesh panel
      const chain = k === "chain";
      const pc = chain ? GALV : IRON;
      ms.prism(x0 - 0.04, z0, x0 + 0.04, z0, 0.08, y0 + h + (chain ? 0.05 : 0.08), y0 + h + (chain ? 0.05 : 0.08), y0, y0, pc);
      ms.prism(x0, z0, x1, z1, 0.04, y0 + h, y1 + h, y0 + h - 0.05, y1 + h - 0.05, pc);
      if (!chain) ms.prism(x0, z0, x1, z1, 0.04, y0 + 0.17, y1 + 0.17, y0 + 0.12, y1 + 0.12, pc);
      const v = fx.length / 3, va = chain ? 0.01 : 0.51, vb = chain ? 0.49 : 0.99;
      fx.push(x0, y0 + 0.04, z0, x1, y1 + 0.04, z1, x1, y1 + h - 0.03, z1, x0, y0 + h - 0.03, z0);
      fuv.push(run / 0.6, va, (run + L) / 0.6, va, (run + L) / 0.6, vb, run / 0.6, vb);
      fidx.push(v, v + 1, v + 2, v, v + 2, v + 3);
    }
    run += L;
    if (k === "hedge") {
      if (L > 0.01) addHedge({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, tx: (x1 - x0) / L, tz: (z1 - z0) / L, hl: L / 2, hw: 0.47, y: (y0 + y1) / 2, top: h });
      continue;
    }
    // collider: thin AABB per piece (pieces are about 2 m, so diagonal ones stay small)
    const t = k === "wall" ? 0.25 : 0.08;
    colliders.push({ minX: Math.min(x0, x1) - t, minY: Math.min(y0, y1) - 0.2, minZ: Math.min(z0, z1) - t, maxX: Math.max(x0, x1) + t, maxY: Math.max(y0, y1) + h, maxZ: Math.max(z0, z1) + t });
  }
  yield;
  const mg = ms.build();
  if (mg) {
    const ni = mg.toNonIndexed();
    mg.dispose();
    solid.push(ni);
  }
  const hg = green.build();
  if (hg) {
    solid.push(limp(hg.toNonIndexed()));
    hg.dispose();
  }

  // --- merge ---
  const mat = bendMarked(addSnow(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.15 }), 0.6, "street"), quality !== "low");
  const lensMat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  const disposables: { dispose(): void }[] = [mat, lensMat];
  const addMerged = (list: THREE.BufferGeometry[], mt: THREE.Material, name: string, shadow: boolean) => {
    if (!list.length) return;
    const flat = list.map((g) => {
      const n = g.index ? g.toNonIndexed() : g;
      if (n !== g) g.dispose();
      n.deleteAttribute("uv");
      return n;
    });
    const geo = mergeGeometries(flat, false)!;
    for (const g of flat) g.dispose();
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, mt);
    mesh.name = name;
    mesh.castShadow = shadow;
    mesh.receiveShadow = shadow;
    group.add(mesh);
    disposables.push(geo);
  };
  yield;
  addMerged(solid, mat, "street-solid", true);
  yield;
  addMerged(glow, lensMat, "street-lenses", false);
  for (const P of Object.values(PROTOS)) {
    P.g.dispose();
    P.l?.dispose();
  }

  yield;
  // atlas mesh
  const tex = atlas.build();
  yield;
  const Q = new Quads();
  for (const it of quads) Q.add(...(it.args.slice(0, 7) as [number, number, number, number, number, number, number]), it.cell(), it.args[7]);
  for (const u of upright) Q.up(u.x, u.y, u.z, u.yaw, u.w, u.h, u.it.cell!);
  const signGeo = Q.geo();
  const signMat = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const signs = new THREE.Mesh(signGeo, signMat);
  signs.name = "street-signs";
  signs.receiveShadow = true;
  group.add(signs);
  disposables.push(tex, signGeo, signMat);

  // fence panels
  if (fidx.length) {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d")!;
    g.fillStyle = "#1e2224";
    for (let i = 0; i < 4; i++) g.fillRect(i * 32 + 13, 0, 6, 64); // pickets (top half)
    g.strokeStyle = "#8d949b";
    g.lineWidth = 3;
    for (let i = -128; i < 256; i += 16) {
      g.beginPath();
      g.moveTo(i, 64);
      g.lineTo(i + 64, 128);
      g.moveTo(i + 64, 64);
      g.lineTo(i, 128);
      g.stroke();
    }
    const ft = new THREE.CanvasTexture(c);
    ft.wrapS = THREE.RepeatWrapping;
    ft.colorSpace = THREE.SRGBColorSpace;
    const fg = new THREE.BufferGeometry();
    fg.setAttribute("position", new THREE.Float32BufferAttribute(fx, 3));
    fg.setAttribute("uv", new THREE.Float32BufferAttribute(fuv, 2));
    fg.setIndex(fidx);
    fg.computeVertexNormals();
    fg.computeBoundingSphere();
    const fm = new THREE.MeshStandardMaterial({ map: ft, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.6, metalness: 0.3 });
    const fmesh = new THREE.Mesh(fg, fm);
    fmesh.name = "street-fences";
    fmesh.castShadow = true;
    group.add(fmesh);
    disposables.push(ft, fg, fm);
  }

  // --- parked cars ---
  const R = (globalThis as { __cwruKeepGeo?: boolean }).__cwruKeepGeo ? 1e9 : quality === "low" ? 140 : quality === "medium" ? 220 : quality === "high" ? 320 : 420;
  const carGeos = [carGeo(false), carGeo(true)];
  const carMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.45 });
  disposables.push(carMat, ...carGeos);
  type Car = { x: number; y: number; z: number; yaw: number; c: THREE.Color };
  const cars: Car[][] = [[], []];
  for (let i = 0; i < data.cars.length; i += 4) {
    const x = data.cars[i], z = data.cars[i + 1], yaw = data.cars[i + 2], seed = data.cars[i + 3], y = terrain.at(x, z);
    cars[seed % 3 === 0 ? 1 : 0].push({ x, y, z, yaw, c: new THREE.Color(PAINT[seed % PAINT.length]) });
    colliders.push(...rotBoxes(x, z, yaw, 0.95, 2.35, y, 1.6));
  }
  const carMeshes = cars.map((list, i) => {
    const im = new THREE.InstancedMesh(carGeos[i], carMat, Math.max(1, list.length));
    im.name = i ? "parked-suvs" : "parked-cars";
    im.castShadow = im.receiveShadow = true;
    im.frustumCulled = false;
    im.count = 0;
    group.add(im);
    return im;
  });
  let lastX = Infinity, lastZ = Infinity;
  const rebuild = (fx: number, fz: number) => {
    const r2 = R * R;
    cars.forEach((list, i) => {
      const im = carMeshes[i];
      let n = 0;
      for (const c of list) {
        if ((c.x - fx) ** 2 + (c.z - fz) ** 2 > r2) continue;
        q.setFromAxisAngle(up, c.yaw);
        m.compose(p.set(c.x, c.y, c.z), q, one);
        im.setMatrixAt(n, m);
        im.setColorAt(n, c.c);
        n++;
      }
      im.count = n;
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
    });
  };

  return {
    group,
    colliders,
    update(focus) {
      signMat.emissiveIntensity = ENV.night.value * 0.55;
      if ((focus.x - lastX) ** 2 + (focus.z - lastZ) ** 2 < 25 * 25) return;
      lastX = focus.x;
      lastZ = focus.z;
      rebuild(focus.x, focus.z);
    },
    dispose() {
      for (const im of carMeshes) im.dispose();
      for (const d of disposables) d.dispose();
    },
  };
}
