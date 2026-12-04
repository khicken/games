import * as THREE from "three";
import type { AvatarLook, Held } from "./contracts";
import {
  B, HEAD_C, FACE, HIP_JOINT, SHOULDER_X, UPPER_ARM, FOREARM, headPt, headN, headSurf, restPos,
} from "./avatar-rig";
import { MeshBuilder, blend, ellipsoid, ringXZ, roundBox, sk, strap } from "./avatar-mesh";
import type { Skin } from "./avatar-mesh";

export * from "./avatar-rig";

// Avatar geometry: every look becomes ONE skinned, vertex-colored, low-poly geometry (~2.5k triangles), shared by
// all avatars with that look through a ref-counted cache. One material for every avatar; flat facets on clothes,
// smooth skin on the face. Chest prints are a second skinned patch with a shared canvas texture.

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// ---------------------------------------------------------------------------------------------
// Colors
// ---------------------------------------------------------------------------------------------

const tmpC = new THREE.Color();
const WHITE = new THREE.Color(1, 1, 1);
const BLACK = new THREE.Color(0, 0, 0);
/** Color in working (linear) space; f < 1 darkens toward black, f > 1 lightens toward white. */
export function shade(hex: string, f = 1): THREE.Color {
  const c = new THREE.Color();
  try {
    c.set(hex);
  } catch {
    c.set("#888888");
  }
  if (f < 1) c.lerp(BLACK, 1 - f);
  else if (f > 1) c.lerp(WHITE, Math.min(1, f - 1));
  return c;
}
export function luminance(hex: string): number {
  tmpC.set(hex);
  tmpC.convertLinearToSRGB();
  return 0.299 * tmpC.r + 0.587 * tmpC.g + 0.114 * tmpC.b;
}
const mix = (a: THREE.Color, b: THREE.Color, t: number) => a.clone().lerp(b, t);
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth01 = (v: number) => {
  const x = clamp01(v);
  return x * x * (3 - 2 * x);
};
/** Deterministic hash in [-1, 1]. */
function hash(a: number, b: number, c = 0): number {
  let h = (a * 374761393 + b * 668265263 + c * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return ((h >>> 0) / 4294967295) * 2 - 1;
}

// ---------------------------------------------------------------------------------------------
// Body profile (bind pose). Torso: [y, rx, rzFront, rzBack, zCenter]
// ---------------------------------------------------------------------------------------------

const BODY: readonly (readonly [number, number, number, number, number])[] = [
  [0.835, 0.085, 0.06, 0.062, 0.004],
  [0.87, 0.146, 0.088, 0.1, 0.008],
  [0.93, 0.152, 0.09, 0.104, 0.01],
  [1.07, 0.128, 0.081, 0.078, 0.0],
  [1.15, 0.136, 0.09, 0.08, 0.0],
  [1.24, 0.148, 0.101, 0.086, -0.004],
  [1.32, 0.156, 0.098, 0.09, 0.0],
  [1.37, 0.156, 0.088, 0.088, 0.004],
  [1.415, 0.13, 0.066, 0.072, 0.01],
  [1.455, 0.056, 0.045, 0.05, 0.012],
];
const TORSO_N = 12, TORSO_E = 2.3;
function bodyAt(y: number) {
  let i = 1;
  while (i < BODY.length - 1 && BODY[i][0] < y) i++;
  const a = BODY[i - 1], b = BODY[i];
  const t = clamp01((y - a[0]) / (b[0] - a[0]));
  if (y <= BODY[0][0]) return { rx: BODY[0][1], rzF: BODY[0][2], rzB: BODY[0][3], zc: BODY[0][4] };
  return { rx: a[1] + (b[1] - a[1]) * t, rzF: a[2] + (b[2] - a[2]) * t, rzB: a[3] + (b[3] - a[3]) * t, zc: a[4] + (b[4] - a[4]) * t };
}
/** Torso skin by height: hips -> spine at the waist, spine -> chest under the ribs. */
function torsoSkin(y: number): Skin {
  if (y < 0.99) return sk(B.hips);
  if (y < 1.1) return blend(B.hips, B.spine, smooth01((y - 0.99) / 0.11));
  if (y < 1.17) return sk(B.spine);
  if (y < 1.29) return blend(B.spine, B.chest, smooth01((y - 1.17) / 0.12));
  return sk(B.chest);
}
/** Front surface z of the torso at (x, y) for clothing offset ext (superellipse). */
function torsoFrontZ(x: number, y: number, ext: number): number {
  const b = bodyAt(y);
  const rx = b.rx + ext, rz = b.rzF + ext;
  const u = Math.min(0.999, Math.abs(x) / rx);
  return b.zc - rz * Math.pow(1 - Math.pow(u, TORSO_E), 1 / TORSO_E);
}
function torsoBackZ(x: number, y: number, ext: number): number {
  const b = bodyAt(y);
  const rx = b.rx + ext, rz = b.rzB + ext;
  const u = Math.min(0.999, Math.abs(x) / rx);
  return b.zc + rz * Math.pow(1 - Math.pow(u, TORSO_E), 1 / TORSO_E);
}

// Arms: [d (down from the shoulder joint), rx, rz]
const ARM: readonly (readonly [number, number, number])[] = [
  [-0.03, 0.026, 0.03], [0.0, 0.043, 0.045], [0.04, 0.046, 0.047], [0.24, 0.038, 0.039],
  [0.28, 0.036, 0.037], [0.32, 0.039, 0.04], [0.5, 0.027, 0.024], [0.535, 0.024, 0.021],
];
// Legs: [d (down from the hip joint), rx, rz, zc]
const LEGP: readonly (readonly [number, number, number, number])[] = [
  [-0.05, 0.068, 0.07, 0], [0.02, 0.077, 0.079, 0], [0.26, 0.062, 0.065, 0.004],
  [0.38, 0.05, 0.053, 0], [0.42, 0.048, 0.051, 0], [0.47, 0.049, 0.054, 0.006], [0.56, 0.05, 0.057, 0.01],
  [0.68, 0.04, 0.044, 0.006], [0.82, 0.029, 0.032, 0],
];
function profAt<T extends readonly number[]>(tab: readonly T[], d: number): number[] {
  let i = 1;
  while (i < tab.length - 1 && tab[i][0] < d) i++;
  const a = tab[i - 1], b = tab[i];
  const t = clamp01((d - a[0]) / (b[0] - a[0]));
  return a.map((v, j) => v + (b[j] - v) * t);
}

/** Clothing layer at a point along a limb/torso profile. */
interface Layer {
  id: number;
  ext: number;
  col: (theta: number, d: number, p: THREE.Vector3) => THREE.Color;
}

/**
 * Sample positions along a profile, inserting a hem (two rings 1.5 mm apart) wherever the clothing layer changes,
 * so garments end in a visible lip. Returns the list of [d, layerForTheQuadBelow].
 */
function sampleProfile(baseDs: readonly number[], breaks: readonly number[], layer: (d: number) => Layer, d0: number, d1: number, soft: readonly number[] = []) {
  const ds = new Set<number>();
  for (const b of soft) if (b > d0 && b < d1) ds.add(+b.toFixed(5)); // color-only change: one ring, no lip
  for (const d of baseDs) if (d >= d0 && d <= d1) ds.add(+d.toFixed(5));
  for (const b of breaks) if (b > d0 && b < d1) {
    ds.add(+b.toFixed(5));
    ds.add(+(b + 0.0015).toFixed(5));
  }
  ds.add(d0);
  ds.add(d1);
  const list = [...ds].sort((a, b) => a - b);
  // ext at each sample: at a hem pair, the first ring takes the layer above, the second the layer below.
  return list.map((d, i) => {
    const prev = i > 0 ? list[i - 1] : d - 1;
    const isSecond = breaks.some((b) => Math.abs(b + 0.0015 - d) < 1e-6) && Math.abs(prev - (d - 0.0015)) < 1e-6;
    const L = isSecond ? layer(d + 1e-4) : layer(d - 1e-4 < d0 ? d : d - 1e-4);
    return { d, ext: L.ext, L };
  });
}

// ---------------------------------------------------------------------------------------------
// Look -> geometry
// ---------------------------------------------------------------------------------------------

const LONG_SLEEVE: Record<AvatarLook["top"], boolean> = {
  hoodie: true, tee: false, jersey: false, jacket: true, puffer: true, sweater: true, labcoat: true,
};
const TOP_EXT: Record<AvatarLook["top"], number> = {
  hoodie: 0.013, tee: 0.005, jersey: 0.008, jacket: 0.012, puffer: 0.03, sweater: 0.011, labcoat: 0.01,
};
const TOP_HEM: Record<AvatarLook["top"], number> = {
  hoodie: 0.855, tee: 0.885, jersey: 0.875, jacket: 0.88, puffer: 0.87, sweater: 0.87, labcoat: 0.8,
};
const HAT_COVERS = (h: AvatarLook["hat"]) => h === "beanie" || h === "cap" || h === "grad";

interface Pal {
  skin: THREE.Color; skinD: THREE.Color; lip: THREE.Color;
  hair: THREE.Color; hairD: THREE.Color; brow: THREE.Color;
  top: THREE.Color; topD: THREE.Color; topL: THREE.Color; topIn: THREE.Color; trim: THREE.Color;
  bot: THREE.Color; botD: THREE.Color; botL: THREE.Color;
  shoe: THREE.Color; sole: THREE.Color; lace: THREE.Color;
  hat: THREE.Color; hatD: THREE.Color;
  white: THREE.Color; ink: THREE.Color; sock: THREE.Color;
}

function palette(l: AvatarLook): Pal {
  const skin = shade(l.skin);
  const topLum = luminance(l.topColor);
  const hairLum = luminance(l.hairColor);
  const shoeLum = luminance(l.shoes);
  return {
    skin,
    skinD: shade(l.skin, 0.88),
    lip: mix(shade(l.skin, 0.62), shade("#8a3a3a"), 0.45),
    hair: shade(l.hairColor),
    hairD: shade(l.hairColor, 0.72),
    brow: l.hair === "bald" ? shade("#3b2a20") : shade(l.hairColor, hairLum > 0.55 ? 0.6 : 0.78),
    top: shade(l.topColor),
    topD: shade(l.topColor, topLum > 0.8 ? 0.86 : 0.74),
    topL: shade(l.topColor, 1.22),
    topIn: shade(l.topColor, 0.42),
    trim: topLum > 0.75 ? shade("#003071") : shade("#f4f1ea"),
    bot: shade(l.bottomColor),
    botD: shade(l.bottomColor, 0.72),
    botL: shade(l.bottomColor, 1.15),
    shoe: shade(l.shoes),
    sole: shoeLum > 0.82 ? shade("#d9d5cc") : shade("#f1eee6"),
    lace: shoeLum > 0.6 ? shade(l.shoes, 0.82) : shade("#f4f1ea"),
    hat: shade(l.hatColor),
    hatD: shade(l.hatColor, 0.72),
    white: shade("#f4f1ea"),
    ink: shade("#1c1a22"),
    sock: shade("#eeebe4"),
  };
}

function buildLook(look: AvatarLook): THREE.BufferGeometry {
  const mb = new MeshBuilder();
  const P = palette(look);
  buildTorso(mb, look, P);
  buildNeckHead(mb, look, P);
  buildFace(mb, look, P);
  buildHair(mb, look, P);
  buildHat(mb, look, P);
  if (look.glasses) buildGlasses(mb);
  buildArms(mb, look, P);
  buildLegs(mb, look, P);
  if (look.backpack) buildBackpack(mb, look, P);
  return mb.build();
}

// ---------------------------------------------------------------------------------------------
// Torso, pelvis, hood, pockets, coat tail, skirt
// ---------------------------------------------------------------------------------------------

function buildTorso(mb: MeshBuilder, look: AvatarLook, P: Pal) {
  const top = look.top;
  const ext = TOP_EXT[top];
  const hem = TOP_HEM[top];
  const pantsExt = look.bottom === "joggers" ? 0.01 : look.bottom === "skirt" ? 0.004 : 0.008;
  const rib = top === "hoodie" || top === "sweater" || top === "jacket" || top === "puffer";
  const pants = look.bottom === "skirt" ? P.bot : P.bot;
  const quilt = (y: number) => (top === "puffer" ? 0.012 * Math.pow(Math.abs(Math.sin(((y - hem) / 0.09) * Math.PI)), 0.6) : 0);
  const topExtAt = (y: number) => {
    let e = ext + quilt(y);
    if (rib && y < hem + 0.045) e -= 0.004; // ribbed hem hugs a little
    if (top === "jersey" && y < 1.4) e += 0.004 * clamp01((1.3 - y) / 0.3); // loose fit
    return e;
  };
  // y increases upward; profile d = y here.
  const breaks = [hem];
  const soft = rib ? [-(hem + 0.045)] : [];
  const topLayer = (y: number): Layer => ({ id: 1, ext: topExtAt(y), col: (th, _d, p) => topColorAt(look, P, th, y, p, hem, rib) });
  const pantsLayer: Layer = { id: 2, ext: pantsExt, col: () => pants };
  const layer = (y: number): Layer => (y < hem ? pantsLayer : topLayer(y));
  // top layer is above: sample with d = -y so "above" comes first (hem lip faces down)
  const samples = sampleProfile(BODY.map((b) => -b[0]), breaks.map((b) => -b - 0.0015), (d) => layer(-d), -1.455, -0.835, soft);
  const rings = samples.map((s) => {
    const y = -s.d;
    const b = bodyAt(y);
    const e = s.ext;
    return ringXZ(TORSO_N, 0, y, b.zc, b.rx + e, b.rzF + e, b.rzB + e, TORSO_E);
  });
  const ys = samples.map((s) => -s.d);
  mb.loft(rings, (r) => torsoSkin(ys[r]), {
    color: (r, _k, c) => {
      const yMid = (ys[r] + ys[r + 1]) / 2;
      const L = samples[r + 1].d - samples[r].d < 0.002 ? (samples[r].ext >= samples[r + 1].ext ? samples[r].L : samples[r + 1].L) : layer(yMid);
      const th = Math.atan2(c.x, -(c.z - bodyAt(yMid).zc));
      return L.col(th, yMid, c);
    },
    capStart: true,
    capEnd: true,
    capColor: undefined,
    startApex: V(0, 1.47, 0.012),
    endApex: V(0, 0.825, 0.006),
  });

  // neckline details
  const nk = V(0, 1.43, 0.012);
  if (top === "hoodie") buildHood(mb, P, ext);
  if (top === "jacket" || top === "puffer") buildCollar(mb, top === "puffer" ? P.top : P.topD, top === "puffer" ? 0.085 : 0.074, top === "puffer" ? 0.075 : 0.06, nk);
  if (top === "jacket" || top === "puffer") {
    // zipper down the front
    const path: THREE.Vector3[] = [], side: THREE.Vector3[] = [], nor: THREE.Vector3[] = [];
    for (let y = 1.4; y >= hem + 0.005; y -= 0.06) {
      path.push(V(0, y, torsoFrontZ(0, y, topExtAt(y)) - 0.002));
      side.push(V(1, 0, 0));
      nor.push(V(0, 0, -1));
    }
    strap(mb, path, side, nor, top === "puffer" ? 0.01 : 0.008, 0.004, shade("#c9c9cc"), (r) => torsoSkin(path[Math.min(r, path.length - 1)].y));
  }
  if (top === "hoodie") buildPocket(mb, P, ext);
  if (top === "labcoat") buildCoatTail(mb, P);
  if (look.bottom === "skirt") buildSkirt(mb, P);
  if (top === "labcoat") {
    // pen in the breast pocket
    const x = -0.075, y = 1.25;
    const z = torsoFrontZ(x, y, ext) - 0.004;
    strap(mb, [V(x + 0.01, y - 0.02, z), V(x + 0.01, y + 0.025, z)], [V(1, 0, 0), V(1, 0, 0)], [V(0, 0, -1), V(0, 0, -1)], 0.008, 0.008, shade("#2a4f9a"), sk(B.chest));
  }
}

function topColorAt(look: AvatarLook, P: Pal, th: number, y: number, p: THREE.Vector3, hem: number, rib: boolean): THREE.Color {
  const top = look.top;
  const ax = Math.abs(p.x);
  const front = Math.cos(th) > 0;
  if (rib && y < hem + 0.045) return P.topD;
  switch (top) {
    case "tee":
      if (y > 1.425) return P.topD;
      break;
    case "sweater":
      if (y > 1.42) return P.topD;
      if (look.topPrint === "none" && y > 1.2 && y < 1.26) return P.topL;
      break;
    case "jersey": {
      // white V-neck trim and side panels
      if (front && ax < (y - 1.29) * 0.55 + 0.012 && y > 1.29) return y > 1.31 && ax > (y - 1.31) * 0.55 - 0.004 ? P.trim : P.skin;
      if (!front && y > 1.425) return P.trim;
      if (Math.abs(Math.sin(th)) > 0.93 && y < 1.33) return P.trim;
      break;
    }
    case "jacket":
      if (front && y > 1.3 && ax < (y - 1.3) * 0.5 + 0.004) return P.white; // tee under the open collar
      break;
    case "labcoat": {
      if (front && y > 1.16 && ax < (y - 1.16) * 0.42 + 0.006) return shade("#93b4dc"); // shirt in the V
      if (front && y > 1.1 && ax < (y - 1.1) * 0.42 + 0.03) return P.topD; // lapels
      if (front && ax < 0.006 && y < 1.16) return P.topD; // front opening
      if (front && p.x < -0.045 && p.x > -0.11 && y > 1.205 && y < 1.215) return P.topD; // breast pocket seam
      break;
    }
    case "puffer":
      if (y > 1.4) return P.top;
      break;
  }
  return P.top;
}

function buildCollar(mb: MeshBuilder, col: THREE.Color, r: number, h: number, c: THREE.Vector3) {
  const n = 10;
  const ring = (y: number, rr: number) => ringXZ(n, c.x, y, c.z, rr, rr * 0.92, rr * 0.95, 2);
  const rings = [ring(c.y - 0.02, r + 0.006), ring(c.y + h * 0.6, r), ring(c.y + h, r * 0.94), ring(c.y + h, r * 0.94 - 0.012)];
  mb.loft(rings, (ri) => (ri < 1 ? sk(B.chest) : blend(B.chest, B.head, 0.15)), { color: () => col, axis: V(c.x, c.y - 0.2, c.z) });
}

function buildHood(mb: MeshBuilder, P: Pal, ext: number) {
  // collar ring around the neck
  const nc = V(0, 1.425, 0.012);
  const n = 9;
  const collar: THREE.Vector3[][] = [];
  for (let j = 0; j < 3; j++) {
    const a = (j / 3) * Math.PI * 2 + 0.5;
    const rr = 0.074 + 0.016 * Math.cos(a), yy = nc.y + 0.016 * Math.sin(a);
    collar.push(ringXZ(n, 0, yy, nc.z, rr, rr * 0.95, rr, 2));
  }
  collar.push(collar[0]);
  mb.loft(collar, sk(B.chest), { color: () => P.topD, axis: undefined });
  // the hood lying on the upper back: rings going down, ending in a soft point
  const zb = torsoBackZ(0, 1.38, ext);
  const H = [
    [1.485, 0.075, 0.03, 0.02],
    [1.47, 0.112, 0.045, 0.06],
    [1.405, 0.112, 0.04, 0.07],
    [1.33, 0.06, 0.018, 0.04],
  ];
  const rings = H.map(([y, rx, rzF, rzB]) => ringXZ(n, 0, y, zb + 0.005 + (rzB - rzF) * 0.5, rx, rzF + 0.02, rzB, 2.2));
  mb.loft(rings, sk(B.chest), {
    color: (r) => (r === 0 ? P.topD : P.top),
    capStart: true,
    capEnd: true,
    capColor: P.topIn,
    startApex: V(0, 1.47, zb + 0.03),
    endApex: V(0, 1.29, zb + 0.035),
  });
  // drawstrings with aglets
  for (const sx of [-1, 1]) {
    const pts: THREE.Vector3[] = [], side: THREE.Vector3[] = [], nor: THREE.Vector3[] = [];
    const len = sx < 0 ? 0.13 : 0.115;
    for (let i = 0; i <= 2; i++) {
      const y = 1.415 - (len * i) / 2;
      const x = sx * (0.032 + 0.006 * i / 2);
      pts.push(V(x, y, torsoFrontZ(x, y, ext) - 0.004));
      side.push(V(1, 0, 0));
      nor.push(V(0, 0, -1));
    }
    strap(mb, pts, side, nor, 0.006, 0.005, P.trim, sk(B.chest));
    const e = pts[2];
    strap(mb, [e, e.clone().add(V(0, -0.022, -0.001))], [V(1, 0, 0), V(1, 0, 0)], [V(0, 0, -1), V(0, 0, -1)], 0.008, 0.007, shade("#c9c9cc"), sk(B.chest));
  }
}

function buildPocket(mb: MeshBuilder, P: Pal, ext: number) {
  const y0 = 0.905, y1 = 1.05;
  const cols = 5;
  const front: THREE.Vector3[][] = [], back: THREE.Vector3[][] = [];
  for (const [y, w] of [[y0, 0.112], [y1, 0.085]] as const) {
    const f: THREE.Vector3[] = [], b: THREE.Vector3[] = [];
    for (let i = 0; i < cols; i++) {
      const x = -w + (2 * w * i) / (cols - 1);
      const z = torsoFrontZ(x, y, ext);
      f.push(V(x, y, z - 0.009));
      b.push(V(x, y, z + 0.002));
    }
    front.push(f);
    back.push(b);
  }
  const out = V(0, 0, -1);
  for (let i = 0; i < cols - 1; i++) {
    mb.quadOut(front[0][i], front[0][i + 1], front[1][i + 1], front[1][i], out, P.top, torsoSkin(0.98));
    mb.quadOut(front[1][i], front[1][i + 1], back[1][i + 1], back[1][i], V(0, 1, -0.3), P.topD, torsoSkin(1.05));
    mb.quadOut(front[0][i], front[0][i + 1], back[0][i + 1], back[0][i], V(0, -1, -0.3), P.topD, torsoSkin(0.9));
  }
  // slanted hand openings
  for (const s of [0, cols - 1]) {
    const sx = s === 0 ? -1 : 1;
    mb.quadOut(front[0][s], front[1][s], back[1][s], back[0][s], V(sx, 0, -0.4), P.topIn, torsoSkin(0.98));
  }
}

/** Skin for a skirt / coat panel vertex: hips, pulled toward the thigh on its side lower down. */
function panelSkin(p: THREE.Vector3, yTop: number, yBot: number): Skin {
  const t = clamp01((yTop - p.y) / (yTop - yBot));
  const s = clamp01(p.x / 0.16) - clamp01(-p.x / 0.16);
  const wl = t * 0.62 * clamp01(0.5 - 0.75 * s);
  const wr = t * 0.62 * clamp01(0.5 + 0.75 * s);
  return [[B.hips, 1 - wl - wr], [B.thL, wl], [B.thR, wr]];
}

function buildCoatTail(mb: MeshBuilder, P: Pal) {
  const n = 13, gap = 0.28;
  const ys = [0.99, 0.88, 0.75, 0.61, 0.5];
  const R = [[0.158, 0.1, 0.11], [0.168, 0.106, 0.118], [0.18, 0.112, 0.128], [0.19, 0.118, 0.136], [0.196, 0.12, 0.14]];
  const ring = (i: number, inset: number) => {
    const out: THREE.Vector3[] = [];
    for (let k = 0; k < n; k++) {
      const t = gap + ((Math.PI * 2 - 2 * gap) * k) / (n - 1);
      const s = Math.sin(t), c = Math.cos(t);
      const [rx, rzF, rzB] = R[i];
      out.push(V(s * (rx - inset), ys[i], -c * ((c > 0 ? rzF : rzB) - inset) + 0.008));
    }
    return out;
  };
  const outer = ys.map((_, i) => ring(i, 0));
  const inner = ys.map((_, i) => ring(i, 0.008));
  const skin = (_r: number, _k: number, p: THREE.Vector3) => panelSkin(p, 0.99, 0.5);
  mb.loft(outer, skin, { open: true, color: (_r, k) => (k === 0 || k === n - 2 ? P.topD : P.top), axis: undefined });
  mb.loft(inner, skin, { open: true, flip: true, color: () => P.topD });
  mb.loft([inner[ys.length - 1], outer[ys.length - 1]], skin, { open: true, color: () => P.topD, axis: V(0, 1.2, 0) });
  // front edges (the two vertical borders)
  for (const k of [0, n - 1]) {
    for (let i = 0; i < ys.length - 1; i++) {
      const a = outer[i][k], b = outer[i + 1][k], c = inner[i + 1][k], d = inner[i][k];
      const outDir = V(k === 0 ? 0.3 : -0.3, 0, -1);
      mb.triOut(a, b, c, outDir, P.topD, skin(0, 0, a), skin(0, 0, b), skin(0, 0, c));
      mb.triOut(a, c, d, outDir, P.topD, skin(0, 0, a), skin(0, 0, c), skin(0, 0, d));
    }
  }
}

function buildSkirt(mb: MeshBuilder, P: Pal) {
  const n = 12;
  const ys = [0.995, 0.86, 0.64];
  const R = [[0.15, 0.094, 0.105], [0.176, 0.117, 0.133], [0.215, 0.148, 0.165]];
  const rings = ys.map((y, i) => {
    const pl = i === 0 ? 0 : 0.009 * Math.min(1, i);
    const out: THREE.Vector3[] = [];
    for (let k = 0; k < n; k++) {
      const t = (k / n) * Math.PI * 2 + Math.PI / n;
      const s = Math.sin(t), c = Math.cos(t);
      const [rx, rzF, rzB] = R[i];
      const pleat = k % 2 === 0 ? pl : -pl * 0.3;
      out.push(V(s * (rx + pleat), y, -c * ((c > 0 ? rzF : rzB) + pleat) + 0.008));
    }
    return out;
  });
  const skin = (_r: number, _k: number, p: THREE.Vector3) => panelSkin(p, 0.97, 0.64);
  mb.loft(rings, skin, { color: (r, k) => (r === 0 ? P.botD : k % 2 ? P.bot : P.botD.clone().lerp(P.bot, 0.55)) });
  const inner = rings[rings.length - 1].map((p) => V(p.x * 0.94, p.y, (p.z - 0.008) * 0.94 + 0.008));
  mb.loft([inner, rings[rings.length - 1]], skin, { color: () => P.botD, axis: V(0, 1.3, 0) });
}

// ---------------------------------------------------------------------------------------------
// Neck, head, ears, nose
// ---------------------------------------------------------------------------------------------

const headRest = () => restPos(B.head);

function buildNeckHead(mb: MeshBuilder, look: AvatarLook, P: Pal) {
  // neck
  const nz = 0.014;
  const nr = [[1.38, 0.054, sk(B.chest)], [1.45, 0.05, blend(B.chest, B.head, 0.3)], [1.52, 0.047, blend(B.chest, B.head, 0.85)], [1.585, 0.044, sk(B.head)]] as const;
  mb.loft(nr.map(([y, r]) => ringXZ(8, 0, y, nz, r, r * 0.95, r, 2)), (r) => nr[r][2], { color: () => P.skin, smooth: true });

  // skull
  const H = headRest().add(HEAD_C);
  const NT = 12;
  const phis = [-1.22, -0.88, -0.52, -0.2, 0.12, 0.42, 0.75, 1.08, 1.34];
  const rings = phis.map((ph) => {
    const out: THREE.Vector3[] = [];
    for (let k = 0; k < NT; k++) out.push(headPt((k / NT) * Math.PI * 2, ph).add(H));
    return out;
  });
  mb.loft(rings, sk(B.head), {
    color: () => P.skin,
    smooth: true,
    capStart: true,
    capEnd: true,
    startApex: headPt(0, -Math.PI / 2).add(H),
    endApex: headPt(0, Math.PI / 2).add(H),
    axis: H,
  });

  // ears
  for (const sx of [-1, 1]) {
    const c = headSurf(sx * 1.63, -0.04, 0.004).add(headRest());
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-0.15, sx * 0.25, sx * 0.05));
    ellipsoid(mb, c, 0.012, 0.03, 0.019, 5, 4, (_r, _k, p) => (Math.sign(p.x - c.x) === sx ? P.skin : P.skinD), sk(B.head), m);
  }

  // nose: a simple wedge with a flat bridge
  const hr = headRest();
  const S = (th: number, ph: number, off: number) => headSurf(th, ph, off).add(hr);
  const top = S(0, 0.02, -0.002), tip = S(0, -0.26, 0.026), l = S(-0.19, -0.3, -0.001), r = S(0.19, -0.3, -0.001);
  const under = S(0, -0.34, 0.004);
  const bl = S(-0.09, -0.02, -0.002), br = S(0.09, -0.02, -0.002);
  const fwd = V(0, 0.1, -1);
  mb.triOut(top, tip, l, V(-0.6, 0.2, -1), P.skin, sk(B.head));
  mb.triOut(top, r, tip, V(0.6, 0.2, -1), P.skin, sk(B.head));
  mb.triOut(bl, l, top, V(-0.4, 0.3, -1), P.skin, sk(B.head));
  mb.triOut(br, top, r, V(0.4, 0.3, -1), P.skin, sk(B.head));
  mb.triOut(l, tip, under, V(-0.2, -1, -0.5), P.skinD, sk(B.head));
  mb.triOut(r, under, tip, V(0.2, -1, -0.5), P.skinD, sk(B.head));
  void fwd;
}

// ---------------------------------------------------------------------------------------------
// Face: eyes (white, iris, highlight, lash line), happy eyes, brows, mouth (closed + open)
// ---------------------------------------------------------------------------------------------

function frameAt(th: number, ph: number) {
  const n = headN(th, ph);
  const r = new THREE.Vector3().crossVectors(n, V(0, 1, 0)).normalize();
  if (r.lengthSq() < 0.5) r.set(1, 0, 0);
  const u = new THREE.Vector3().crossVectors(r, n).normalize();
  return { n, r, u };
}

function buildFace(mb: MeshBuilder, look: AvatarLook, P: Pal) {
  const eyeW = shade("#f3efe8"), iris = shade("#2b211d"), hl = shade("#ffffff");
  for (const sx of [-1, 1] as const) {
    const bone = sx < 0 ? B.eyeL : B.eyeR;
    const c = restPos(bone);
    const { n, r, u } = frameAt(sx * FACE.eye.th, FACE.eye.ph);
    const pt = (x: number, y: number, o: number) => c.clone().addScaledVector(r, x).addScaledVector(u, y).addScaledVector(n, o);
    // almond white (inner corner lower and rounder)
    const ew = 0.0165, eh = 0.0105;
    const white: THREE.Vector3[] = [];
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const x = Math.cos(a) * ew, y = Math.sin(a) * eh * (Math.sin(a) > 0 ? 1 : 0.8);
      white.push(pt(x, y + (x * sx > 0 ? 0.0015 : -0.001) * Math.abs(Math.cos(a)), 0));
    }
    mb.disc(white, c, n, eyeW, sk(bone), 0.0015);
    // iris + pupil (looks slightly inward for a friendly focus)
    const ix = -sx * 0.0015;
    const ir: THREE.Vector3[] = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ir.push(pt(ix + Math.cos(a) * 0.0078, -0.0005 + Math.sin(a) * 0.0088, 0.0022));
    }
    mb.disc(ir, pt(ix, -0.0005, 0.0022), n, iris, sk(bone), 0.0006);
    // highlight
    mb.triOut(pt(ix + 0.003, 0.0045, 0.0032), pt(ix + 0.0055, 0.0025, 0.0032), pt(ix + 0.0026, 0.0018, 0.0032), n, hl, sk(bone));
    // upper lash line
    const lash: THREE.Vector3[] = [], lash2: THREE.Vector3[] = [];
    for (let i = 0; i <= 6; i++) {
      const a = Math.PI * (i / 6);
      const x = Math.cos(a) * ew * 1.08, y = Math.sin(a) * eh * 1.05;
      lash.push(pt(x, y, 0.0024));
      lash2.push(pt(x * 1.02 + (i === 0 ? 0.002 * sx * (sx > 0 ? 1 : 1) : 0), y + 0.0028 + (i === 6 || i === 0 ? -0.001 : 0), 0.0024));
    }
    for (let i = 0; i < 6; i++) mb.quadOut(lash[i], lash[i + 1], lash2[i + 1], lash2[i], n, P.ink, sk(bone));

    // happy eyes (^ ^)
    const hb = sx < 0 ? B.hapL : B.hapR;
    const hc = restPos(hb);
    const hp = (x: number, y: number) => hc.clone().addScaledVector(r, x).addScaledVector(u, y).addScaledVector(n, 0.003);
    for (let i = 0; i < 5; i++) {
      const x0 = -0.015 + (0.03 * i) / 5, x1 = -0.015 + (0.03 * (i + 1)) / 5;
      const y0 = 0.007 * (1 - Math.pow(x0 / 0.015, 2)) - 0.002, y1 = 0.007 * (1 - Math.pow(x1 / 0.015, 2)) - 0.002;
      mb.quadOut(hp(x0, y0), hp(x1, y1), hp(x1, y1 + 0.0034), hp(x0, y0 + 0.0034), n, P.ink, sk(hb));
    }

    // brow
    const bb = sx < 0 ? B.browL : B.browR;
    const bc = restPos(bb);
    const bf = frameAt(sx * FACE.brow.th, FACE.brow.ph);
    const bp = (x: number, y: number, o: number) => bc.clone().addScaledVector(bf.r, x).addScaledVector(bf.u, y).addScaledVector(bf.n, o);
    const seg = 4;
    const lo: THREE.Vector3[] = [], hi: THREE.Vector3[] = [], lob: THREE.Vector3[] = [], hib: THREE.Vector3[] = [];
    for (let i = 0; i <= seg; i++) {
      const t = i / seg; // 0 = inner end
      const x = sx * (-0.019 + 0.038 * t);
      const arch = 0.004 * Math.sin(Math.PI * Math.min(1, t * 1.25));
      const th = 0.0062 * (1 - 0.45 * t) + 0.001;
      lo.push(bp(x, arch - th / 2 - 0.001 * (1 - t), 0.002));
      hi.push(bp(x, arch + th / 2, 0.002));
      lob.push(bp(x, arch - th / 2 - 0.001 * (1 - t), -0.003));
      hib.push(bp(x, arch + th / 2, -0.003));
    }
    for (let i = 0; i < seg; i++) {
      mb.quadOut(lo[i], lo[i + 1], hi[i + 1], hi[i], bf.n, P.brow, sk(bb));
      mb.quadOut(hi[i], hi[i + 1], hib[i + 1], hib[i], bf.u, P.brow, sk(bb));
      mb.quadOut(lo[i], lo[i + 1], lob[i + 1], lob[i], bf.u.clone().negate(), P.brow, sk(bb));
    }
  }

  // mouth: closed (a soft smile line) and open
  const mf = frameAt(0, FACE.mouth.ph);
  const sc = restPos(B.smile);
  const sp = (x: number, y: number, o: number) => sc.clone().addScaledVector(mf.r, x).addScaledVector(mf.u, y).addScaledVector(mf.n, o);
  const seg = 6;
  for (let i = 0; i < seg; i++) {
    const x0 = -0.019 + (0.038 * i) / seg, x1 = -0.019 + (0.038 * (i + 1)) / seg;
    const y0 = 0.009 * Math.pow(x0 / 0.019, 2), y1 = 0.009 * Math.pow(x1 / 0.019, 2);
    const t0 = 0.0024 * (1 - 0.5 * Math.abs(x0 / 0.019)), t1 = 0.0024 * (1 - 0.5 * Math.abs(x1 / 0.019));
    mb.quadOut(sp(x0, y0 - t0, 0.002), sp(x1, y1 - t1, 0.002), sp(x1, y1 + t1, 0.002), sp(x0, y0 + t0, 0.002), mf.n, P.lip, sk(B.smile));
  }
  const oc = restPos(B.mouthO);
  const op = (x: number, y: number, o: number) => oc.clone().addScaledVector(mf.r, x).addScaledVector(mf.u, y).addScaledVector(mf.n, o);
  const mouthIn = shade("#3d1518"), tongue = shade("#c4565f"), teeth = shade("#f6f2ea");
  const ring: THREE.Vector3[] = [];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const y = Math.sin(a) * (Math.sin(a) > 0 ? 0.009 : 0.013);
    ring.push(op(Math.cos(a) * 0.017, y, 0.0025));
  }
  mb.disc(ring, op(0, -0.002, 0.0025), mf.n, mouthIn, sk(B.mouthO), 0);
  const tr: THREE.Vector3[] = [];
  for (let i = 0; i < 6; i++) {
    const a = Math.PI + (i / 5) * Math.PI;
    tr.push(op(Math.cos(a) * 0.01, -0.006 + Math.sin(a) * 0.005, 0.0032));
  }
  mb.disc(tr, op(0, -0.007, 0.0032), mf.n, tongue, sk(B.mouthO), 0);
  mb.quadOut(op(-0.011, 0.0062, 0.0032), op(0.011, 0.0062, 0.0032), op(0.009, 0.0035, 0.0032), op(-0.009, 0.0035, 0.0032), mf.n, teeth, sk(B.mouthO));
}

// ---------------------------------------------------------------------------------------------
// Hair: a shell over the head (hairline + thickness per style) with chunky facets, optional curtain
// ---------------------------------------------------------------------------------------------

interface HairSpec {
  line: readonly [number, number, number, number]; // hairline phi at front, temple, side, back
  t: (th: number, ph: number) => number;
  noise: number;
  res?: readonly [number, number];
  drop?: (th: number) => number;
  top?: number;
  /** thickness factor of the first ring above the hairline (lower = softer edge) */
  rim?: number;
}

function lineAt(line: readonly [number, number, number, number], th: number): number {
  let a = Math.abs(Math.atan2(Math.sin(th), Math.cos(th)));
  const ks = [0, 0.8, 1.57, Math.PI];
  let i = 1;
  while (i < 3 && a > ks[i]) i++;
  const t = smooth01((a - ks[i - 1]) / (ks[i] - ks[i - 1]));
  a = line[i - 1] + (line[i] - line[i - 1]) * t;
  return a;
}

const topness = (ph: number) => clamp01((ph - 0.15) / 1.25);
const bump = (x: number, a: number, b: number) => (x <= a || x >= b ? 0 : Math.sin((Math.PI * (x - a)) / (b - a)));

function hairSpec(style: AvatarLook["hair"]): HairSpec | null {
  switch (style) {
    case "bald":
      return null;
    case "buzz":
      return { line: [0.66, 0.46, 0.22, -0.5], t: () => 0.0045, noise: 0.0012 };
    case "short":
      return {
        line: [0.6, 0.42, 0.2, -0.48],
        t: (th, ph) => {
          const side = ph < 0.35 ? 0.55 + 0.45 * clamp01((ph - 0.05) / 0.3) : 1;
          const fringe = 0.026 * Math.pow(Math.max(0, Math.cos(th - 0.35)), 3) * bump(ph, 0.5, 1.3);
          const nape = Math.cos(th) < -0.2 && ph < 0.1 ? 0.6 : 1;
          return (0.011 + 0.02 * topness(ph)) * side * nape + fringe;
        },
        noise: 0.0065,
      };
    case "curly":
      return {
        line: [0.58, 0.38, 0.06, -0.5],
        t: (th, ph) => 0.026 + 0.018 * topness(ph) + 0.009 * Math.max(0, Math.sin(5 * th) * Math.sin(7 * ph)),
        noise: 0.011,
        res: [18, 8],
      };
    case "afro":
      return {
        line: [0.56, 0.34, 0.0, -0.45],
        t: (th, ph) => 0.052 + 0.055 * topness(ph) + 0.015 * Math.abs(Math.sin(th)) * (1 - topness(ph)),
        noise: 0.011,
        res: [20, 8],
        rim: 0.28,
      };
    case "long":
      return {
        line: [0.64, 0.4, -0.08, -0.45],
        t: (th, ph) => 0.011 + 0.011 * topness(ph) + 0.006 * Math.pow(Math.max(0, Math.cos(th + 0.5)), 4) * bump(ph, 0.4, 1.2),
        noise: 0.0028,
        drop: (th) => {
          const a = Math.abs(Math.atan2(Math.sin(th), Math.cos(th)));
          if (a < 0.75) return 0;
          if (a < 1.45) return 0.2 * smooth01((a - 0.75) / 0.7);
          return 0.2 + 0.13 * smooth01((a - 1.45) / 1.0);
        },
        res: [14, 6],
      };
    case "bun":
    case "ponytail":
      return {
        line: [0.62, 0.43, 0.17, -0.5],
        t: (_th, ph) => 0.0075 + 0.0045 * topness(ph),
        noise: 0.0015,
      };
  }
}

const HAT_LINE: Record<string, readonly [number, number, number, number]> = {
  beanie: [0.5, 0.36, 0.1, -0.18],
  cap: [0.42, 0.32, 0.14, 0.02],
  grad: [0.5, 0.36, 0.18, 0.02],
};

function buildHair(mb: MeshBuilder, look: AvatarLook, P: Pal) {
  const spec = hairSpec(look.hair);
  if (!spec) return;
  const hr = headRest();
  const H = hr.clone().add(HEAD_C);
  const hat = HAT_COVERS(look.hat) ? HAT_LINE[look.hat] : null;
  const NT = (spec.res ?? [16, 7])[0];
  const R = hat ? 3 : (spec.res ?? [16, 7])[1];
  const phTop = 1.36;
  const tAt = (th: number, ph: number) => {
    let t = spec.t(th, ph);
    if (hat) {
      const hl = lineAt(hat, th);
      t = ph > hl - 0.06 ? Math.min(t, 0.011) : Math.min(t, 0.036);
    }
    return t;
  };
  const noiseAt = (k: number, r: number, ph: number, th: number) => {
    let n = spec.noise * hash(k, r, 7);
    if (hat && ph > lineAt(hat, th) - 0.06) n *= 0.25;
    return n;
  };
  const cols: number[] = [];
  for (let k = 0; k < NT; k++) cols.push((k / NT) * Math.PI * 2);
  const grid: THREE.Vector3[][] = [];
  for (let r = 0; r < R; r++) {
    const ring: THREE.Vector3[] = [];
    for (let k = 0; k < NT; k++) {
      const th = cols[k];
      const ph0 = lineAt(spec.line, th);
      const ph = ph0 + (phTop - ph0) * Math.pow(r / (R - 1), 0.95);
      const t = (r === 0 ? spec.rim ?? 0.6 : r === 1 && spec.rim ? 0.85 : 1) * tAt(th, ph) + (r === 0 ? 0 : noiseAt(k, r, ph, th));
      ring.push(headPt(th, ph).addScaledVector(headN(th, ph), t).add(H));
    }
    grid.push(ring);
  }
  const lip = cols.map((th) => headPt(th, lineAt(spec.line, th)).addScaledVector(headN(th, lineAt(spec.line, th)), -0.002).add(H));
  const apex = headPt(0, Math.PI / 2).add(V(0, tAt(0, Math.PI / 2) + spec.noise * 0.5, 0)).add(H);
  const col = (r: number, k: number) => (r === 0 && !spec.drop ? P.hairD : mix(P.hair, P.hairD, 0.18 + 0.2 * hash(k, r, 3)));
  const headTop = H.clone().add(V(0, 0.05, 0));
  const curtainSkin = (p: THREE.Vector3): Skin => blend(B.head, B.chest, clamp01((1.53 - p.y) / 0.22) * 0.75);

  if (!spec.drop) {
    mb.loft([lip, ...grid], sk(B.head), { color: (r, k) => col(r - 1, k), capEnd: true, endApex: apex, axis: H });
  } else {
    // curtain below the hairline for long hair: outer sheet, inner sheet, and the bottom edge
    const M = 3;
    const outer: THREE.Vector3[][] = [], inner: THREE.Vector3[][] = [];
    for (let m = M; m >= 1; m--) {
      const o: THREE.Vector3[] = [], i2: THREE.Vector3[] = [];
      for (let k = 0; k < NT; k++) {
        const th = cols[k];
        const d = spec.drop(th) * (m / M);
        const p0 = grid[0][k];
        const rad = V(p0.x - H.x, 0, p0.z - H.z).normalize();
        const back = Math.max(0, -Math.cos(th));
        const flare = (0.012 + 0.02 * back) * Math.pow(m / M, 0.8) * (d > 0 ? 1 : 0);
        const p = p0.clone().add(V(0, -d, 0)).addScaledVector(rad, flare + 0.003 * hash(k, m, 5));
        o.push(p);
        i2.push(p.clone().addScaledVector(rad, -0.009 * (d > 0 ? 1 : 0)));
      }
      outer.push(o);
      inner.push(i2);
    }
    const cs = (_r: number, _k: number, p: THREE.Vector3) => curtainSkin(p);
    mb.loft([...outer, ...grid], cs, { color: (r, k) => col(r, k), capEnd: true, endApex: apex, axis: H });
    mb.loft([...inner, lip], cs, { color: () => P.hairD, flip: true, axis: H });
    mb.loft([inner[0], outer[0]], cs, { color: () => P.hairD, axis: headTop.clone().add(V(0, 0.3, 0)) });
  }

  // extras
  if (look.hair === "bun") {
    const c = headSurf(Math.PI, 0.95, hat ? 0.05 : 0.038).add(hr);
    ellipsoid(mb, c, 0.05, 0.045, 0.05, 8, 5, (r, k) => mix(P.hair, P.hairD, 0.15 + 0.2 * hash(k, r, 9)), sk(B.head));
    const b = headSurf(Math.PI, 0.82, 0.014).add(hr);
    ellipsoid(mb, b, 0.028, 0.012, 0.028, 8, 3, P.hat, sk(B.head), new THREE.Matrix4().makeRotationX(-0.9));
  }
  if (look.hair === "ponytail") {
    const root = restPos(B.tail);
    const pts: [number, number, number, number][] = [
      // [dy, dz, rx, rz]
      [0.01, -0.01, 0.022, 0.02], [-0.01, 0.022, 0.028, 0.026], [-0.06, 0.042, 0.033, 0.028], [-0.12, 0.05, 0.03, 0.025],
      [-0.18, 0.046, 0.022, 0.019], [-0.235, 0.036, 0.01, 0.009],
    ];
    const rings = pts.map(([dy, dz, rx, rz]) => ringXZ(7, root.x, root.y + dy, root.z + dz, rx, rz, rz, 2));
    mb.loft(rings, sk(B.tail), { color: (r, k) => (r === 0 ? P.hat : mix(P.hair, P.hairD, 0.15 + 0.25 * hash(k, r, 11))), capStart: true, capEnd: true, endApex: root.clone().add(V(0, -0.26, 0.03)) });
  }
}

// ---------------------------------------------------------------------------------------------
// Hats
// ---------------------------------------------------------------------------------------------

function shellRings(line: readonly [number, number, number, number], phTop: number, R: number, NT: number, off: (th: number, ph: number, r: number) => number) {
  const H = headRest().add(HEAD_C);
  const rings: THREE.Vector3[][] = [];
  for (let r = 0; r < R; r++) {
    const ring: THREE.Vector3[] = [];
    for (let k = 0; k < NT; k++) {
      const th = (k / NT) * Math.PI * 2;
      const ph0 = lineAt(line, th);
      const ph = ph0 + (phTop - ph0) * (r / (R - 1));
      ring.push(headPt(th, ph).addScaledVector(headN(th, ph), off(th, ph, r)).add(H));
    }
    rings.push(ring);
  }
  return rings;
}

function buildHat(mb: MeshBuilder, look: AvatarLook, P: Pal) {
  const H = headRest().add(HEAD_C);
  const NT = 14;
  const puff = look.hair === "afro" || look.hair === "curly" ? 0.012 : 0;
  switch (look.hat) {
    case "none":
      return;
    case "beanie": {
      const base = 0.03 + puff;
      const cuffH = 0.2;
      const line = HAT_LINE.beanie;
      const cuff = shellRings(line, 0, 2, NT, () => 0);
      // re-sample the cuff by hand: hairline .. hairline + cuffH, thicker
      const cuffRings: THREE.Vector3[][] = [];
      for (const [dph, off] of [[-0.015, base - 0.003], [cuffH, base + 0.01], [cuffH + 0.01, base]] as const) {
        const ring: THREE.Vector3[] = [];
        for (let k = 0; k < NT; k++) {
          const th = (k / NT) * Math.PI * 2;
          const ph = lineAt(line, th) + dph;
          ring.push(headPt(th, ph).addScaledVector(headN(th, ph), off).add(H));
        }
        cuffRings.push(ring);
      }
      void cuff;
      mb.loft(cuffRings, sk(B.head), { color: (_r, k) => (k % 2 ? P.hatD : shade(look.hatColor, 0.64)), axis: H });
      const bodyLine = line.map((v) => v + cuffH) as unknown as readonly [number, number, number, number];
      const body = shellRings(bodyLine, 1.36, 4, NT, (th, ph) => base + 0.012 * topness(ph) + 0.01 * Math.max(0, -Math.cos(th)) * topness(ph));
      const apex = headPt(0, Math.PI / 2).add(V(0, base + 0.02, 0.006)).add(H);
      mb.loft(body, sk(B.head), { color: (_r, k) => (k % 2 ? P.hat : mix(P.hat, P.hatD, 0.25)), capEnd: true, endApex: apex, axis: H });
      ellipsoid(mb, apex.clone().add(V(0, 0.028, 0.004)), 0.036, 0.032, 0.036, 6, 3, (r, k) => mix(P.white, shade("#cfcac0"), 0.5 + 0.5 * hash(k, r)), sk(B.head));
      return;
    }
    case "cap": {
      const line = HAT_LINE.cap;
      const base = 0.022 + puff;
      const crown = shellRings(line, 1.38, 5, NT, (_th, ph) => base + 0.006 * topness(ph));
      const apex = headPt(0, Math.PI / 2).add(V(0, base + 0.008, 0)).add(H);
      mb.loft(crown, sk(B.head), { color: (r, k) => (k % 4 === 0 && r > 0 ? P.hatD : P.hat), capEnd: true, endApex: apex, axis: H });
      ellipsoid(mb, apex, 0.012, 0.007, 0.012, 6, 3, P.hatD, sk(B.head));
      // brim
      const edge: THREE.Vector3[] = [], tip: THREE.Vector3[] = [];
      const nb = 7;
      for (let i = 0; i < nb; i++) {
        const th = -1.05 + (2.1 * i) / (nb - 1);
        const p = crown[0][0].clone();
        const ph = lineAt(line, th);
        p.copy(headPt(th, ph).addScaledVector(headN(th, ph), base).add(H));
        edge.push(p);
        const dir = V(Math.sin(th), 0, -Math.cos(th));
        const len = 0.085 * Math.pow(Math.cos(th * 0.85), 0.7);
        tip.push(p.clone().addScaledVector(dir, len).add(V(0, -0.014 * Math.cos(th), 0)));
      }
      const up = V(0, 0.006, 0);
      for (let i = 0; i < nb - 1; i++) {
        mb.quadOut(edge[i].clone().add(up), edge[i + 1].clone().add(up), tip[i + 1].clone().add(up), tip[i].clone().add(up), V(0, 1, -0.2), P.hat, sk(B.head));
        mb.quadOut(edge[i], edge[i + 1], tip[i + 1], tip[i], V(0, -1, 0.1), P.hatD, sk(B.head));
        mb.quadOut(tip[i], tip[i + 1], tip[i + 1].clone().add(up), tip[i].clone().add(up), V(Math.sin(-1.05 + (2.1 * (i + 0.5)) / (nb - 1)), 0, -1), P.hat, sk(B.head));
      }
      return;
    }
    case "earmuffs": {
      const band: THREE.Vector3[] = [], side: THREE.Vector3[] = [], nor: THREE.Vector3[] = [];
      for (let i = 0; i <= 6; i++) {
        const a = -1.45 + (2.9 * i) / 6; // across the top, ear to ear
        const th = a < 0 ? -Math.PI / 2 - 0.12 : Math.PI / 2 + 0.12;
        const ph = Math.PI / 2 - Math.abs(a);
        const p = headPt(th, ph).addScaledVector(headN(th, ph), 0.022 + puff * 2 + (look.hair === "afro" ? 0.08 * topness(ph) : 0)).add(H);
        band.push(p);
        side.push(V(0, 0, 1));
        nor.push(p.clone().sub(H).normalize());
      }
      strap(mb, band, side, nor, 0.02, 0.008, P.hatD, sk(B.head));
      for (const sx of [-1, 1]) {
        const c = headSurf(sx * (Math.PI / 2 + 0.12), -0.03, 0.02 + (look.hair === "afro" ? 0.03 : 0)).add(headRest());
        const m = new THREE.Matrix4().makeRotationZ(Math.PI / 2);
        ellipsoid(mb, c, 0.046, 0.024, 0.042, 7, 3, (r, k) => mix(P.hat, P.white, 0.15 + 0.15 * hash(k, r)), sk(B.head), m, true);
      }
      return;
    }
    case "grad": {
      const line = HAT_LINE.grad;
      const base = 0.02 + puff;
      const cap = shellRings(line, 1.2, 3, NT, () => base);
      mb.loft(cap, sk(B.head), { color: () => P.hat, axis: H });
      const topRing = cap[cap.length - 1];
      let ty = -1e9;
      for (const p of topRing) ty = Math.max(ty, p.y);
      const top = V(H.x, ty + 0.002, H.z + 0.006); // board rests on the skull cap
      const m = new THREE.Matrix4().makeRotationX(-0.1).setPosition(top);
      roundBox(mb, m, 0.21, 0.007, 0.21, 0.004, (_r, _k, p) => (p.y > top.y + 0.004 ? P.hat : P.hatD), sk(B.head));
      ellipsoid(mb, top.clone().add(V(0, 0.01, 0)), 0.012, 0.005, 0.012, 6, 3, shade("#F2C14E"), sk(B.head));
      const gold = shade("#F2C14E");
      const a = top.clone().add(V(0, 0.01, 0)), b = top.clone().add(V(0.15, 0.01, -0.13)), c = b.clone().add(V(0.01, -0.09, 0));
      strap(mb, [a, b], [V(0, 0, 1), V(0, 0, 1)], [V(0, 1, 0), V(0, 1, 0)], 0.005, 0.004, gold, sk(B.head));
      strap(mb, [b, c], [V(1, 0, 0), V(1, 0, 0)], [V(0, 0, 1), V(0, 0, 1)], 0.014, 0.01, gold, sk(B.head));
      return;
    }
  }
}

function buildGlasses(mb: MeshBuilder) {
  const g = shade("#1e1e24");
  const hr = headRest();
  for (const sx of [-1, 1]) {
    const c = restPos(sx < 0 ? B.eyeL : B.eyeR);
    const { n, r, u } = frameAt(sx * FACE.eye.th, FACE.eye.ph);
    const fr = n.clone().lerp(V(0, 0, -1), 0.55).normalize(); // lenses sit flatter than the face
    const rr = new THREE.Vector3().crossVectors(fr, V(0, 1, 0)).normalize();
    const uu = new THREE.Vector3().crossVectors(rr, fr).normalize();
    void r;
    void u;
    const cc = c.clone().addScaledVector(n, 0.013).add(V(0, 0.001, 0));
    const ptsO: THREE.Vector3[] = [], ptsI: THREE.Vector3[] = [];
    const N = 8;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      const sq = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), 0.7);
      ptsO.push(cc.clone().addScaledVector(rr, sq(ca) * 0.024).addScaledVector(uu, sq(sa) * 0.017));
      ptsI.push(cc.clone().addScaledVector(rr, sq(ca) * 0.0195).addScaledVector(uu, sq(sa) * 0.0125));
    }
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N;
      mb.quadOut(ptsI[i], ptsI[j], ptsO[j], ptsO[i], fr, g, sk(B.head));
    }
    // temple arm back to the ear
    const s = cc.clone().addScaledVector(rr, sx * 0.024 * (sx > 0 ? 1 : 1));
    const outerEdge = sx > 0 ? ptsO[0] : ptsO[N / 2];
    const ear = headSurf(sx * 1.5, 0.06, 0.006).add(hr);
    strap(mb, [outerEdge.clone(), ear], [V(0, 1, 0), V(0, 1, 0)], [V(sx, 0, 0), V(sx, 0, 0)], 0.005, 0.003, g, sk(B.head));
    void s;
    if (sx > 0) {
      // bridge
      const lI = ptsO[N / 2].clone(), rI = restPos(B.eyeL);
      void rI;
      const other = lI.clone();
      other.x = -other.x;
      strap(mb, [other, lI], [V(0, 1, 0), V(0, 1, 0)], [V(0, 0, -1), V(0, 0, -1)], 0.004, 0.004, g, sk(B.head));
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Arms and hands
// ---------------------------------------------------------------------------------------------

function armSkin(d: number, sh: number, el: number, hd: number): Skin {
  if (d < -0.02) return [[B.chest, 0.4], [sh, 0.6]];
  if (d < 0.02) return [[B.chest, 0.12], [sh, 0.88]];
  if (d < 0.24) return sk(sh);
  if (d < 0.33) return blend(sh, el, smooth01((d - 0.24) / 0.09));
  if (d < 0.5) return sk(el);
  return blend(el, hd, smooth01((d - 0.5) / 0.04) * 0.5);
}

function buildArms(mb: MeshBuilder, look: AvatarLook, P: Pal) {
  const top = look.top;
  const long = LONG_SLEEVE[top];
  const ext = TOP_EXT[top];
  const puffer = top === "puffer";
  for (const sx of [-1, 1] as const) {
    const [sh, el, hd, fg] = sx < 0 ? [B.shL, B.elL, B.hdL, B.fgL] : [B.shR, B.elR, B.hdR, B.fgR];
    const o = restPos(sh);
    const sleeveEnd = long ? (top === "labcoat" ? 0.505 : 0.515) : top === "jersey" ? 0.15 : 0.17;
    const cuff = long && top !== "labcoat" && top !== "jacket" ? 0.045 : long && top === "jacket" ? 0.035 : 0;
    const breaks = [sleeveEnd];
    const soft: number[] = [];
    if (cuff) soft.push(sleeveEnd - cuff);
    if (top === "jersey") soft.push(sleeveEnd - 0.022);
    const sleeveExt = (d: number) => {
      let e = ext + (puffer ? 0.012 * Math.pow(Math.abs(Math.sin((d / 0.1) * Math.PI)), 0.6) : 0);
      if (!long) e += 0.002 + 0.007 * clamp01(d / 0.15); // short sleeves flare
      if (top === "labcoat") e += 0.008 * clamp01((d - 0.3) / 0.2);
      if (cuff && d > sleeveEnd - cuff) e = Math.max(0.006, e - 0.006);
      return e;
    };
    const layer = (d: number): Layer => {
      if (d < sleeveEnd) {
        const c = cuff && d > sleeveEnd - cuff ? (top === "jacket" && d > sleeveEnd - 0.024 && d < sleeveEnd - 0.014 ? P.white : P.topD)
          : top === "jersey" && d > sleeveEnd - 0.022 ? P.trim
          : P.top;
        return { id: 1, ext: sleeveExt(d), col: () => c };
      }
      return { id: 2, ext: 0, col: () => P.skin };
    };
    const samples = sampleProfile(ARM.map((a) => a[0]), breaks, layer, -0.03, 0.535, soft);
    const rings = samples.map((s) => {
      const [, rx, rz] = profAt(ARM, s.d);
      return ringXZ(8, o.x, o.y - s.d, o.z, rx + s.ext, rz + s.ext, rz + s.ext, 2, Math.PI / 8);
    });
    const isSkinArm = (r: number) => samples[r].d >= sleeveEnd + 0.001;
    mb.loft(rings, (r) => armSkin(samples[r].d, sh, el, hd), {
      color: (r) => {
        const a = samples[r], b = samples[r + 1];
        if (b.d - a.d < 0.002) return a.ext >= b.ext ? a.L.col(0, a.d, V()) : b.L.col(0, b.d, V());
        return layer((a.d + b.d) / 2).col(0, a.d, V());
      },
      capStart: true,
      startApex: V(o.x - sx * 0.03, o.y + 0.036, o.z),
      smooth: false,
    });
    void isSkinArm;
    buildHand(mb, P, sx, hd, fg);
  }
}

function buildHand(mb: MeshBuilder, P: Pal, sx: number, hd: number, fg: number) {
  const w = restPos(hd);
  const f0 = restPos(fg);
  // palm: chamfered box, thin in x, wide in z
  const pr = (y: number, tx: number, wz: number, cx = 0) => {
    const b = Math.min(tx, wz) * 0.6;
    const pts = [[-tx + b, -wz], [tx - b, -wz], [tx, -wz + b], [tx, wz - b], [tx - b, wz], [-tx + b, wz], [-tx, wz - b], [-tx, -wz + b]];
    return pts.map(([x, z]) => V(w.x + cx + x, w.y + y, w.z + z));
  };
  const rings = [pr(0.014, 0.019, 0.022), pr(-0.012, 0.016, 0.036), pr(-0.055, 0.015, 0.042, -sx * 0.002), pr(-0.082, 0.013, 0.041, -sx * 0.003)];
  const skins: Skin[] = [blend(hd - 1, hd, 0.6), sk(hd), sk(hd), sk(hd)];
  mb.loft(rings, (r) => skins[r], { color: () => P.skin, capStart: true, capEnd: true });
  // fingers on the knuckle bone, slightly pre-curled toward the palm
  const F: [number, number, number][] = [[-0.028, 0.04, 0.028], [-0.0095, 0.045, 0.031], [0.0095, 0.042, 0.029], [0.027, 0.033, 0.023]];
  for (const [z, l1, l2] of F) {
    const base = V(f0.x - sx * 0.002, f0.y + 0.006, f0.z + z);
    const d1 = V(-sx * 0.12, -1, 0).normalize();
    const mid = base.clone().addScaledVector(d1, l1);
    const d2 = V(-sx * 0.55, -1, 0).normalize();
    const tip = mid.clone().addScaledVector(d2, l2);
    const sq = (c: THREE.Vector3, dir: THREE.Vector3, hw: number, ht: number) => {
      const s = V(0, 0, 1);
      const t = new THREE.Vector3().crossVectors(dir, s).normalize();
      return [c.clone().addScaledVector(s, -hw).addScaledVector(t, -ht), c.clone().addScaledVector(s, hw).addScaledVector(t, -ht),
        c.clone().addScaledVector(s, hw).addScaledVector(t, ht), c.clone().addScaledVector(s, -hw).addScaledVector(t, ht)];
    };
    const r0 = sq(base, d1, 0.0088, 0.0082), r2 = sq(tip, d2, 0.0072, 0.0068);
    mb.loft([r0, r2], sk(fg), { color: () => P.skin, capEnd: true, endApex: tip.clone().addScaledVector(d2, 0.006) });
  }
  // thumb on the palm bone
  const tb = V(w.x - sx * 0.008, w.y - 0.018, w.z - 0.032);
  const t1 = V(-sx * 0.35, -0.72, -0.6).normalize();
  const tm = tb.clone().addScaledVector(t1, 0.036);
  const t2 = V(-sx * 0.55, -0.8, -0.25).normalize();
  const tt = tm.clone().addScaledVector(t2, 0.028);
  const sqT = (c: THREE.Vector3, dir: THREE.Vector3, hw: number) => {
    const s = new THREE.Vector3().crossVectors(dir, V(1, 0, 0)).normalize();
    const t = new THREE.Vector3().crossVectors(dir, s).normalize();
    return [c.clone().addScaledVector(s, -hw).addScaledVector(t, -hw), c.clone().addScaledVector(s, hw).addScaledVector(t, -hw),
      c.clone().addScaledVector(s, hw).addScaledVector(t, hw), c.clone().addScaledVector(s, -hw).addScaledVector(t, hw)];
  };
  mb.loft([sqT(tb, t1, 0.011), sqT(tm, t1.clone().add(t2).normalize(), 0.0092), sqT(tt, t2, 0.0072)], sk(hd), { color: () => P.skin, capEnd: true, endApex: tt.clone().addScaledVector(t2, 0.006) });
}

// ---------------------------------------------------------------------------------------------
// Legs and shoes
// ---------------------------------------------------------------------------------------------

function legSkin(d: number, th: number, kn: number, ft: number): Skin {
  if (d < 0) return [[B.hips, 0.55], [th, 0.45]];
  if (d < 0.08) return blend(B.hips, th, 0.55 + 0.45 * smooth01(d / 0.08));
  if (d < 0.37) return sk(th);
  if (d < 0.47) return blend(th, kn, smooth01((d - 0.37) / 0.1));
  if (d < 0.77) return sk(kn);
  return blend(kn, ft, smooth01((d - 0.77) / 0.05) * 0.5);
}

function buildLegs(mb: MeshBuilder, look: AvatarLook, P: Pal) {
  const bot = look.bottom;
  for (const sx of [-1, 1] as const) {
    const [th, kn, ft] = sx < 0 ? [B.thL, B.knL, B.ftL] : [B.thR, B.knR, B.ftR];
    const o = restPos(th);
    const hemD = bot === "shorts" ? 0.27 : bot === "skirt" ? -0.2 : 0.79;
    const sockTop = bot === "shorts" || bot === "skirt" ? 0.715 : 2;
    const cuffD = bot === "joggers" ? 0.715 : 2;
    const breaks = [hemD, sockTop].filter((b) => b < 1);
    const soft = cuffD < 1 ? [cuffD] : [];
    const pantExt = (d: number) => {
      const base = profAt(LEGP, d)[1];
      if (bot === "jeans") return d > 0.36 ? Math.max(0.011, 0.062 - base) : 0.012;
      if (bot === "joggers") return d > cuffD ? 0.004 : 0.016 - 0.008 * clamp01((d - 0.2) / 0.4);
      if (bot === "shorts") return 0.018 + 0.012 * clamp01(d / 0.27);
      return 0.004;
    };
    const layer = (d: number): Layer => {
      if (d < hemD) {
        const c = bot === "joggers" && d > cuffD ? P.botD : P.bot;
        return {
          id: d > cuffD ? 3 : 1,
          ext: pantExt(d),
          col: (theta) => (bot === "joggers" && Math.abs(Math.sin(theta)) > 0.9 && Math.sign(Math.sin(theta)) === sx && d < cuffD ? P.white : c),
        };
      }
      if (d > sockTop) return { id: 4, ext: 0.004, col: () => P.sock };
      return { id: 2, ext: 0, col: () => P.skin };
    };
    const samples = sampleProfile(LEGP.map((a) => a[0]), breaks, layer, -0.05, 0.82, soft);
    const rings = samples.map((s) => {
      const [, rx, rz, zc] = profAt(LEGP, s.d);
      return ringXZ(8, o.x, o.y - s.d, o.z + zc, rx + s.ext, rz + s.ext, rz + s.ext, 2, Math.PI / 8);
    });
    mb.loft(rings, (r) => legSkin(samples[r].d, th, kn, ft), {
      color: (r, k, c) => {
        const a = samples[r], b = samples[r + 1];
        const theta = ((k + 1) * Math.PI) / 4;
        if (b.d - a.d < 0.002) return a.ext >= b.ext ? a.L.col(theta, a.d, c) : b.L.col(theta, b.d, c);
        return layer((a.d + b.d) / 2).col(theta, (a.d + b.d) / 2, c);
      },
      capStart: true,
      capEnd: true,
      smooth: false,
    });
    buildShoe(mb, P, ft);
  }
}

function buildShoe(mb: MeshBuilder, P: Pal, ft: number) {
  const a = restPos(ft);
  const b = -0.08; // sole bottom (ground) relative to the ankle
  // [z, half width, top y]
  const S: [number, number, number][] = [
    [0.06, 0.024, -0.012], [0.04, 0.037, 0.026], [-0.045, 0.043, -0.008],
    [-0.13, 0.045, -0.042], [-0.19, 0.03, -0.056],
  ];
  const ring = ([z, w, top]: [number, number, number]) => {
    const mid = (b + 0.024 + top) / 2;
    const pts = [[-0.9 * w, b], [0.9 * w, b], [w, b + 0.022], [0.96 * w, mid], [0.55 * w, top], [-0.55 * w, top], [-0.96 * w, mid], [-w, b + 0.022]];
    return pts.map(([x, y]) => V(a.x + x, a.y + y, a.z + z));
  };
  const rings = S.map(ring);
  mb.loft(rings, sk(ft), {
    color: (r, k, c) => {
      const y = c.y - a.y, z = c.z - a.z;
      if (k <= 1 || k === 7 || y < b + 0.02) return P.sole;
      if (k === 4 && z < -0.01 && z > -0.13) return P.lace;
      if (r === 0 && y > -0.02) return P.shoe.clone().multiplyScalar(0.7);
      return P.shoe;
    },
    capStart: true,
    capEnd: true,
    capColor: undefined,
    startApex: V(a.x, a.y - 0.04, a.z + 0.066),
    endApex: V(a.x, a.y - 0.062, a.z - 0.202),
  });
}

// ---------------------------------------------------------------------------------------------
// Backpack
// ---------------------------------------------------------------------------------------------

function buildBackpack(mb: MeshBuilder, look: AvatarLook, P: Pal) {
  const base = look.hatColor === look.topColor ? "#2a2a2e" : look.hatColor;
  const pc = shade(base, 0.9), pcD = shade(base, 0.66), pcL = shade(base, 1.1);
  const ext = TOP_EXT[look.top];
  const zb = torsoBackZ(0, 1.26, ext);
  const c = V(0, 1.215, zb + 0.07);
  const m = new THREE.Matrix4().makeRotationX(0.06).setPosition(c);
  roundBox(mb, m, 0.135, 0.175, 0.068, 0.035, (_r, _k, p) => (p.y < 1.07 ? pcD : pc), sk(B.chest));
  const m2 = new THREE.Matrix4().makeRotationX(0.06).setPosition(V(0, 1.12, c.z + 0.072));
  roundBox(mb, m2, 0.1, 0.07, 0.022, 0.014, (_r, _k, p) => (p.y > 1.18 ? pcL : pcD), sk(B.chest));
  // top handle
  strap(mb, [V(-0.04, 1.39, c.z - 0.01), V(0, 1.415, c.z - 0.005), V(0.04, 1.39, c.z - 0.01)], [V(0, 0, 1), V(0, 0, 1), V(0, 0, 1)], [V(0, 1, 0), V(0, 1, 0), V(0, 1, 0)], 0.018, 0.006, pcD, sk(B.chest), false);
  // shoulder straps
  for (const sx of [-1, 1]) {
    const ys = [1.36, 1.4, 1.415, 1.38, 1.25, 1.1];
    const path: THREE.Vector3[] = [], side: THREE.Vector3[] = [], nor: THREE.Vector3[] = [];
    const xs = [0.09, 0.105, 0.11, 0.105, 0.1, 0.115];
    for (let i = 0; i < ys.length; i++) {
      const y = ys[i], x = sx * xs[i];
      let p: THREE.Vector3, n: THREE.Vector3;
      if (i === 0) {
        p = V(x, y, torsoBackZ(x, y, ext) + 0.01);
        n = V(0, 0.3, 1);
      } else if (i === 1) {
        p = V(x, y + 0.03, torsoBackZ(x, 1.4, ext) - 0.01);
        n = V(0, 1, 0.5);
      } else if (i === 2) {
        p = V(x, y + 0.035, 0.004);
        n = V(0, 1, 0);
      } else {
        p = V(x, y, torsoFrontZ(x, y, ext) - 0.006);
        n = i === 3 ? V(0, 0.8, -1) : V(0, 0, -1);
      }
      path.push(p);
      side.push(V(1, 0, 0));
      nor.push(n.normalize());
    }
    strap(mb, path, side, nor, 0.046, 0.009, pcD, (_r, _k, p) => torsoSkin(p.y));
  }
}

// ---------------------------------------------------------------------------------------------
// Cache
// ---------------------------------------------------------------------------------------------

export function lookKey(l: AvatarLook): string {
  return [l.skin, l.hair, l.hairColor, l.top, l.topColor, l.topPrint === "none" ? 0 : 1, l.bottom, l.bottomColor, l.shoes, l.hat, l.hatColor, l.backpack ? 1 : 0, l.glasses ? 1 : 0].join("|");
}

const geoCache = new Map<string, { g: THREE.BufferGeometry; refs: number }>();
export function acquireLookGeo(look: AvatarLook): { key: string; g: THREE.BufferGeometry } {
  const key = lookKey(look);
  let e = geoCache.get(key);
  if (!e) {
    e = { g: buildLook(look), refs: 0 };
    geoCache.set(key, e);
  }
  e.refs++;
  return { key, g: e.g };
}
export function releaseLookGeo(key: string) {
  const e = geoCache.get(key);
  if (!e) return;
  e.refs--;
  if (e.refs <= 0) {
    e.g.dispose();
    geoCache.delete(key);
  }
}

// ---------------------------------------------------------------------------------------------
// Held items (built in right-hand bone space; the palm faces -x, fingers point -y)
// ---------------------------------------------------------------------------------------------

function cylinder(mb: MeshBuilder, c: THREE.Vector3, axis: "x" | "z", r0: number, r1: number, h: number, n: number, col: THREE.Color, capCol?: THREE.Color) {
  const rings: THREE.Vector3[][] = [];
  for (const [t, r] of [[-h / 2, r0], [h / 2, r1]] as const) {
    const ring: THREE.Vector3[] = [];
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      const u = Math.cos(a) * r, v = Math.sin(a) * r;
      ring.push(axis === "z" ? V(c.x + u, c.y + v, c.z + t) : V(c.x + t, c.y + u, c.z + v));
    }
    rings.push(ring);
  }
  mb.loft(rings, sk(0), { color: () => col, capStart: true, capEnd: true, capColor: capCol });
}

const heldCache = new Map<Held, THREE.BufferGeometry>();
export function heldGeo(h: Held): THREE.BufferGeometry | null {
  if (h === "none") return null;
  const hit = heldCache.get(h);
  if (hit) return hit;
  const mb = new MeshBuilder();
  switch (h) {
    case "coffee": {
      // axis along local z; the lid is at -z (up when the forearm points forward)
      const c = V(-0.036, -0.07, -0.01);
      cylinder(mb, c, "z", 0.031, 0.039, 0.12, 10, shade("#f4f1ea"));
      cylinder(mb, c.clone().add(V(0, 0, -0.005)), "z", 0.037, 0.04, 0.05, 10, shade("#a8774a"));
      cylinder(mb, c.clone().add(V(0, 0, -0.066)), "z", 0.042, 0.04, 0.014, 10, shade("#2b2b30"));
      break;
    }
    case "phone":
      roundBox(mb, new THREE.Matrix4().setPosition(V(-0.022, -0.075, -0.004)), 0.0045, 0.075, 0.036, 0.003, (_r, _k, p) => (p.x < -0.0255 ? shade("#7fc4f5", 1.15) : shade("#1d1d22")), sk(0));
      break;
    case "book":
      roundBox(mb, new THREE.Matrix4().setPosition(V(-0.03, -0.1, 0.0)), 0.018, 0.115, 0.085, 0.003, (_r, _k, p) => (Math.abs(p.z) < 0.082 && Math.abs(p.y + 0.1) < 0.112 && Math.abs(p.x + 0.03) > 0.016 ? shade("#a8323a") : shade("#f2ecdc")), sk(0));
      break;
    case "frisbee":
      cylinder(mb, V(-0.025, -0.15, -0.01), "x", 0.135, 0.12, 0.024, 16, shade("#f4f1ea"), shade("#003071"));
      break;
    case "snowball":
      ellipsoid(mb, V(-0.038, -0.075, -0.005), 0.05, 0.05, 0.05, 8, 6, shade("#f6fbff"), sk(0), undefined, true);
      break;
  }
  const g = mb.build();
  g.deleteAttribute("skinIndex");
  g.deleteAttribute("skinWeight");
  heldCache.set(h, g);
  return g;
}

// ---------------------------------------------------------------------------------------------
// Chest / back prints: a skinned patch that follows the faceted torso, with a shared canvas texture
// ---------------------------------------------------------------------------------------------

/** Point on the torso polygon ring (the actual faceted surface) at height y, angle th (0 = front). */
function torsoSurf(th: number, y: number, ext: number): THREE.Vector3 {
  const b = bodyAt(y);
  const ring = ringXZ(TORSO_N, 0, y, b.zc, b.rx + ext, b.rzF + ext, b.rzB + ext, TORSO_E);
  const dir = V(Math.sin(th), 0, -Math.cos(th));
  const o = V(0, y, b.zc);
  // ray from the axis against each polygon edge (2D, xz)
  let best = 0;
  for (let k = 0; k < TORSO_N; k++) {
    const p = ring[k], q = ring[(k + 1) % TORSO_N];
    const ex = q.x - p.x, ez = q.z - p.z;
    const den = dir.x * ez - dir.z * ex;
    if (Math.abs(den) < 1e-9) continue;
    const t = ((p.x - o.x) * ez - (p.z - o.z) * ex) / den;
    const s = ((p.x - o.x) * dir.z - (p.z - o.z) * dir.x) / den;
    if (t > 0 && s >= -1e-6 && s <= 1 + 1e-6) best = t;
  }
  return o.addScaledVector(dir, best);
}

const patchCache = new Map<string, THREE.BufferGeometry>();
export function printPatchGeo(top: AvatarLook["top"], back = false): THREE.BufferGeometry {
  const key = `${top}|${back}`;
  const hit = patchCache.get(key);
  if (hit) return hit;
  const ext = TOP_EXT[top] + (top === "puffer" ? 0.012 : 0) + 0.0035;
  const y0 = back ? 1.08 : 1.13, y1 = back ? 1.36 : 1.335;
  const thm = back ? 0.85 : 0.72;
  const NU = 8, NV = 6;
  const pos: number[] = [], uv: number[] = [], si: number[] = [], sw: number[] = [], idx: number[] = [];
  for (let j = 0; j <= NV; j++) {
    const y = y0 + ((y1 - y0) * j) / NV;
    for (let i = 0; i <= NU; i++) {
      const u = i / NU;
      const th = back ? Math.PI + (-thm + 2 * thm * u) : thm - 2 * thm * u;
      const p = torsoSurf(th, y, ext);
      pos.push(p.x, p.y, p.z);
      uv.push(u, j / NV);
      const s = torsoSkin(y);
      for (let k = 0; k < 4; k++) {
        si.push(k < s.length ? s[k][0] : 0);
        sw.push(k < s.length ? s[k][1] : 0);
      }
    }
  }
  for (let j = 0; j < NV; j++)
    for (let i = 0; i < NU; i++) {
      const a = j * (NU + 1) + i, b = a + 1, c = a + NU + 2, d = a + NU + 1;
      if (back) idx.push(a, b, c, a, c, d);
      else idx.push(a, c, b, a, d, c);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(si, 4));
  g.setAttribute("skinWeight", new THREE.Float32BufferAttribute(sw, 4));
  g.setIndex(idx);
  g.computeVertexNormals();
  // make sure the patch faces outward
  const n = g.attributes.normal;
  const mid = Math.floor(n.count / 2);
  const outZ = back ? 1 : -1;
  if (n.getZ(mid) * outZ < 0) {
    const ix = g.index!;
    for (let i = 0; i < ix.count; i += 3) {
      const t = ix.getX(i + 1);
      ix.setX(i + 1, ix.getX(i + 2));
      ix.setX(i + 2, t);
    }
    g.computeVertexNormals();
  }
  g.computeBoundingSphere();
  patchCache.set(key, g);
  return g;
}

const printMats = new Map<string, THREE.MeshStandardMaterial>();
export function printMaterial(print: AvatarLook["topPrint"], topColor: string, num: number): THREE.MeshStandardMaterial | null {
  if (print === "none" || typeof document === "undefined") return null;
  const light = luminance(topColor) > 0.55;
  const ink = light ? "#003071" : "#ffffff";
  const accent = light ? "#A6D2E6" : "#09143A";
  const key = `${print}|${ink}|${print === "number" ? num : 0}`;
  const hit = printMats.get(key);
  if (hit) return hit;
  const W = 256, Hh = 256;
  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = Hh;
  const g = cv.getContext("2d")!;
  g.clearRect(0, 0, W, Hh);
  g.textAlign = "center";
  g.textBaseline = "middle";
  const font = (px: number, w = 900, fam = `"Arial Black", Impact, "Helvetica Neue", Arial, sans-serif`) => `${w} ${px}px ${fam}`;
  const serif = `Georgia, "Times New Roman", serif`;
  const outlined = (text: string, y: number, px: number, maxW: number, fam?: string, w = 900) => {
    g.font = font(px, w, fam);
    let s = px;
    while (g.measureText(text).width > maxW && s > 10) {
      s -= 2;
      g.font = font(s, w, fam);
    }
    g.lineJoin = "round";
    g.lineWidth = s * 0.16;
    g.strokeStyle = accent;
    g.strokeText(text, W / 2, y);
    g.fillStyle = ink;
    g.fillText(text, W / 2, y);
  };
  switch (print) {
    case "case":
      outlined("CASE", 122, 92, 220, serif, 700);
      break;
    case "cwru":
      outlined("CWRU", 112, 84, 214);
      g.font = font(20, 700);
      g.fillStyle = ink;
      g.fillText("EST. 1826", W / 2, 172);
      break;
    case "spartans":
      outlined("SPARTANS", 118, 50, 226, serif, 700);
      g.fillStyle = ink;
      g.fillRect(48, 154, 160, 6);
      break;
    case "thinkbox": {
      g.font = font(44, 800);
      g.fillStyle = ink;
      const t1 = "think", t2 = "[box]";
      const w1 = g.measureText(t1).width, w2 = g.measureText(t2).width;
      const x0 = W / 2 - (w1 + w2) / 2;
      g.textAlign = "left";
      g.fillText(t1, x0, 124);
      g.fillStyle = light ? "#c8102e" : "#ffcf5a";
      g.fillText(t2, x0 + w1, 124);
      break;
    }
    case "number":
      g.font = font(24, 800);
      g.fillStyle = ink;
      g.fillText("CASE", W / 2, 62);
      outlined(String(num), 146, 118, 200);
      break;
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const m = new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.85, alphaTest: 0.05, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  printMats.set(key, m);
  return m;
}

let sharedMat: THREE.MeshStandardMaterial | null = null;
/** The one vertex-colored material every avatar part and held item uses. */
export function avatarMaterial(): THREE.MeshStandardMaterial {
  if (!sharedMat) sharedMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0 });
  return sharedMat;
}

/** Free every cached avatar GPU resource (call when the whole game shuts down). */
export function disposeAvatarCache() {
  for (const e of geoCache.values()) e.g.dispose();
  geoCache.clear();
  for (const g of heldCache.values()) g.dispose();
  heldCache.clear();
  for (const g of patchCache.values()) g.dispose();
  patchCache.clear();
  for (const m of printMats.values()) {
    m.map?.dispose();
    m.dispose();
  }
  printMats.clear();
  sharedMat?.dispose();
  sharedMat = null;
}

/** Triangle count of a look (for budgets / tests). */
export function lookTris(look: AvatarLook): number {
  const { key, g } = acquireLookGeo(look);
  const n = (g.index ? g.index.count : g.attributes.position.count) / 3;
  releaseLookGeo(key);
  return n;
}
void HIP_JOINT;
void SHOULDER_X;
void UPPER_ARM;
void FOREARM;
