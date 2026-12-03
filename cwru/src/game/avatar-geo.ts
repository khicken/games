import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { AvatarLook, Held } from "./contracts";

// Avatar geometry: every look becomes ONE rigid-skinned, vertex-colored geometry (all avatars share one material),
// so a character costs 1-3 draw calls. Merged geometries are cached by look and ref-counted.

// ---------------------------------------------------------------------------------------------
// Skeleton (rest pose). Feet at origin, facing -z, character's right = +x.
// ---------------------------------------------------------------------------------------------

export const B = {
  hips: 0, spine: 1, head: 2, shL: 3, elL: 4, hdL: 5, shR: 6, elR: 7, hdR: 8,
  thL: 9, knL: 10, ftL: 11, thR: 12, knR: 13, ftR: 14,
  eyeL: 15, eyeR: 16, hapL: 17, hapR: 18, browL: 19, browR: 20, smile: 21, mouthO: 22, tail: 23,
} as const;

/** Head and face parts are authored for a 0.19 m head, then scaled up by HS (chunkier, cuter proportions). */
export const HS = 1.1;
export const HIP_Y = 0.8;
const F = (p: number, x: number, y: number, z: number) => [p, x * HS, y * HS, z * HS] as const;
// [parent, x, y, z]
export const BONE_DEFS: readonly (readonly [number, number, number, number])[] = [
  [-1, 0, HIP_Y, 0], // hips
  [0, 0, 0.06, 0], // spine
  [1, 0, 0.385, 0], // head (neck base)
  [1, -0.2, 0.32, 0], // shL
  [3, 0, -0.245, 0], // elL
  [4, 0, -0.215, 0], // hdL
  [1, 0.2, 0.32, 0], // shR
  [6, 0, -0.245, 0], // elR
  [7, 0, -0.215, 0], // hdR
  [0, -0.09, -0.04, 0], // thL
  [9, 0, -0.36, 0], // knL
  [10, 0, -0.34, 0], // ftL
  [0, 0.09, -0.04, 0], // thR
  [12, 0, -0.36, 0], // knR
  [13, 0, -0.34, 0], // ftR
  F(2, -0.07, 0.172, -0.163), // eyeL
  F(2, 0.07, 0.172, -0.163), // eyeR
  F(2, -0.07, 0.165, -0.168), // hapL
  F(2, 0.07, 0.165, -0.168), // hapR
  F(2, -0.072, 0.252, -0.158), // browL
  F(2, 0.072, 0.252, -0.158), // browR
  F(2, 0, 0.098, -0.158), // smile
  F(2, 0, 0.092, -0.156), // mouthO
  F(2, 0, 0.31, 0.16), // tail
];
export const BONE_COUNT = BONE_DEFS.length;
export const HEAD_C = 0.19; // head center above the head bone
export const HEAD_R = 0.19;
export const AVATAR_HEIGHT = 1.72;

let restCache: THREE.Matrix4[] | null = null;
/** Rest-pose matrices of each bone relative to the avatar root. */
export function restMatrices(): THREE.Matrix4[] {
  if (restCache) return restCache;
  const out: THREE.Matrix4[] = [];
  for (let i = 0; i < BONE_DEFS.length; i++) {
    const [p, x, y, z] = BONE_DEFS[i];
    const m = new THREE.Matrix4().makeTranslation(x, y, z);
    if (p >= 0) m.premultiply(out[p]);
    out.push(m);
  }
  restCache = out;
  return out;
}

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
function mix(a: THREE.Color, b: THREE.Color, t: number): THREE.Color {
  return a.clone().lerp(b, t);
}

// ---------------------------------------------------------------------------------------------
// Template shapes (built once, cloned per part)
// ---------------------------------------------------------------------------------------------

const tpl = new Map<string, THREE.BufferGeometry>();
function T(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let g = tpl.get(key);
  if (!g) {
    g = make();
    for (const k of Object.keys(g.attributes)) if (k !== "position" && k !== "normal" && k !== "uv") g.deleteAttribute(k);
    if (!g.index) {
      const n = g.attributes.position.count;
      const idx = new Uint32Array(n);
      for (let i = 0; i < n; i++) idx[i] = i;
      g.setIndex(new THREE.BufferAttribute(idx, 1));
    }
    tpl.set(key, g);
  }
  return g;
}
const sph = (w = 16, h = 12) => T(`s${w}x${h}`, () => new THREE.SphereGeometry(1, w, h));
const cap = (len: number, seg = 10) => T(`c${len}x${seg}`, () => new THREE.CapsuleGeometry(1, len, 4, seg, 1)); // radius 1, scaled per use
const cyl = (top: number, bot: number, seg = 14, open = false) => T(`y${top}|${bot}|${seg}|${open}`, () => new THREE.CylinderGeometry(top, bot, 1, seg, 1, open));
const tor = (tube: number, arc = Math.PI * 2, rs = 6, ts = 18) => T(`t${tube}|${arc}|${rs}|${ts}`, () => new THREE.TorusGeometry(1, tube, rs, ts, arc));
const box = () => T("box", () => new THREE.BoxGeometry(1, 1, 1));
const capPart = (theta: number, w = 24, h = 10) =>
  T(`cap${theta}|${w}`, () => new THREE.SphereGeometry(1, w, h, 0, Math.PI * 2, 0, theta));

/** Tapered capsule from y=0 (radius r0) down to y=-len (radius r1), rounded ends. Exact joint lengths. */
const limb = (r0: number, r1: number, len: number, seg = 12) =>
  T(`l${r0}|${r1}|${len}|${seg}`, () => {
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i <= 5; i++) {
      const a = -Math.PI / 2 + (i / 5) * (Math.PI / 2);
      pts.push(new THREE.Vector2(Math.max(0.0005, r1 * Math.cos(a)), -len + r1 * Math.sin(a)));
    }
    for (let i = 0; i <= 5; i++) {
      const a = (i / 5) * (Math.PI / 2);
      pts.push(new THREE.Vector2(Math.max(0.0005, r0 * Math.cos(a)), r0 * Math.sin(a)));
    }
    return new THREE.LatheGeometry(pts, seg);
  });
const I = new THREE.Matrix4();

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
/** Compose a local matrix: position, euler (XYZ), scale. */
function M(px: number, py: number, pz: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx): THREE.Matrix4 {
  _e.set(rx, ry, rz);
  _q.setFromEuler(_e);
  _p.set(px, py, pz);
  _s.set(sx, sy, sz);
  return _m.compose(_p, _q, _s).clone();
}

// Torso profile: [radius, height] above the spine bone. Lathe, squashed in z.
const TORSO: readonly [number, number][] = [
  [0.001, -0.1], [0.12, -0.098], [0.158, -0.075], [0.168, -0.03], [0.163, 0.05], [0.166, 0.13],
  [0.182, 0.22], [0.192, 0.28], [0.183, 0.325], [0.15, 0.36], [0.095, 0.385], [0.06, 0.392], [0.001, 0.394],
];
export const TORSO_Z = 0.76;
function torsoR(h: number, extra: number): number {
  for (let i = 1; i < TORSO.length; i++) {
    const [r1, h1] = TORSO[i];
    const [r0, h0] = TORSO[i - 1];
    if (h <= h1) return r0 + ((r1 - r0) * (h - h0)) / (h1 - h0 || 1) + extra;
  }
  return TORSO[TORSO.length - 1][0] + extra;
}
const torsoGeo = (extra: number) =>
  T(`torso${extra}`, () => new THREE.LatheGeometry(TORSO.map(([r, h]) => new THREE.Vector2(r > 0.01 ? r + extra : r, h)), 28));
/** A thin band hugging the torso at height h (for hems, stripes, quilt seams). */
const torsoBand = (h: number, thick: number, extra: number) =>
  T(`band${h}|${thick}|${extra}`, () => {
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i <= 4; i++) {
      const hh = h - thick / 2 + (thick * i) / 4;
      const bulge = Math.sin((Math.PI * i) / 4) * 0.006;
      pts.push(new THREE.Vector2(torsoR(hh, extra) + 0.004 + bulge, hh));
    }
    return new THREE.LatheGeometry(pts, 28);
  });
/** The chest print patch: lathe segment over the front, UV 0..1. Shared by all avatars. */
export function printPatchGeo(puffer: boolean): THREE.BufferGeometry {
  return T(`patch${puffer}`, () => {
    const extra = puffer ? 0.022 : 0;
    const pts: THREE.Vector2[] = [];
    const h0 = 0.03, h1 = 0.31;
    for (let i = 0; i <= 8; i++) {
      const h = h0 + ((h1 - h0) * i) / 8;
      pts.push(new THREE.Vector2(torsoR(h, extra) + 0.0045, h));
    }
    const g = new THREE.LatheGeometry(pts, 12, Math.PI - 0.72, 1.44);
    g.scale(1, 1, TORSO_Z);
    return g;
  });
}

// ---------------------------------------------------------------------------------------------
// Part builder
// ---------------------------------------------------------------------------------------------

class Builder {
  parts: THREE.BufferGeometry[] = [];
  constructor(private rest: THREE.Matrix4[]) {}
  add(bone: number, g: THREE.BufferGeometry, color: THREE.Color, m: THREE.Matrix4) {
    const geo = g.clone();
    geo.applyMatrix4(m);
    if (bone === B.head || bone >= B.eyeL) geo.scale(HS, HS, HS);
    geo.applyMatrix4(this.rest[bone]);
    const n = geo.attributes.position.count;
    const col = new Float32Array(n * 3);
    const si = new Uint16Array(n * 4);
    const sw = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      col[i * 3] = color.r;
      col[i * 3 + 1] = color.g;
      col[i * 3 + 2] = color.b;
      si[i * 4] = bone;
      sw[i * 4] = 1;
    }
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    geo.setAttribute("skinIndex", new THREE.BufferAttribute(si, 4));
    geo.setAttribute("skinWeight", new THREE.BufferAttribute(sw, 4));
    this.parts.push(geo);
  }
  build(): THREE.BufferGeometry {
    const g = mergeGeometries(this.parts, false);
    for (const p of this.parts) p.dispose();
    this.parts.length = 0;
    if (!g) throw new Error("avatar merge failed");
    g.computeBoundingSphere();
    return g;
  }
}

// ---------------------------------------------------------------------------------------------
// Look -> geometry
// ---------------------------------------------------------------------------------------------

const LONG_SLEEVE: Record<AvatarLook["top"], boolean> = {
  hoodie: true, tee: false, jersey: false, jacket: true, puffer: true, sweater: true, labcoat: true,
};
const INK_DARK = "#1c1a22";

function buildLook(look: AvatarLook): THREE.BufferGeometry {
  const b = new Builder(restMatrices());
  const skin = shade(look.skin);
  const skinD = shade(look.skin, 0.86);
  const blush = mix(skin, shade("#ff8a8a"), 0.32);
  const hair = shade(look.hairColor);
  const top = shade(look.topColor);
  const topD = shade(look.topColor, 0.78);
  const topL = shade(look.topColor, 1.25);
  const bot = shade(look.bottomColor);
  const botD = shade(look.bottomColor, 0.75);
  const shoe = shade(look.shoes);
  const sole = luminance(look.shoes) > 0.85 ? shade("#d8d4cc") : shade("#f4f1ea");
  const hatC = shade(look.hatColor);
  const dark = shade(INK_DARK);
  const white = shade("#ffffff");
  const puffer = look.top === "puffer";
  const ext = puffer ? 0.022 : 0;
  const long = LONG_SLEEVE[look.top];

  // ---- head ----
  const H = B.head;
  b.add(H, sph(30, 22), skin, M(0, HEAD_C, 0, 0, 0, 0, HEAD_R * 1.04, HEAD_R, HEAD_R * 0.97));
  b.add(H, sph(10, 8), skin, M(-0.192, 0.17, 0.01, 0, 0, 0, 0.028, 0.046, 0.04)); // ears
  b.add(H, sph(10, 8), skin, M(0.192, 0.17, 0.01, 0, 0, 0, 0.028, 0.046, 0.04));
  b.add(H, sph(10, 8), skinD, M(0, 0.132, -0.178, 0, 0, 0, 0.018, 0.014, 0.012)); // nose
  b.add(H, sph(10, 8), blush, M(-0.1, 0.12, -0.142, 0, -0.62, 0, 0.03, 0.019, 0.01)); // cheeks
  b.add(H, sph(10, 8), blush, M(0.1, 0.12, -0.142, 0, 0.62, 0, 0.03, 0.019, 0.01));
  b.add(B.spine, cyl(1, 1, 12), skin, M(0, 0.4, 0, 0, 0, 0, 0.058, 0.1, 0.058)); // neck
  // eyes: dark ellipsoid + sparkle
  for (const [bone, sx] of [[B.eyeL, -1], [B.eyeR, 1]] as const) {
    b.add(bone, sph(12, 10), dark, M(0, 0, 0, 0, sx * 0.4, 0, 0.024, 0.031, 0.014));
    b.add(bone, sph(8, 6), white, M(sx * 0.006 + 0.004, 0.011, -0.012, 0, 0, 0, 0.0085));
    // happy eyes ^ ^
  }
  for (const [bone, sx] of [[B.hapL, -1], [B.hapR, 1]] as const) {
    b.add(bone, tor(0.28, Math.PI, 5, 10), dark, M(0, 0, 0, 0, sx * 0.4, 0, 0.022));
  }
  for (const [bone, sx] of [[B.browL, -1], [B.browR, 1]] as const) {
    b.add(bone, cap(3, 6), shade(look.hairColor === "#E8D7A8" ? "#8a6a3a" : look.hairColor, 0.8), M(0, 0, 0, 0, sx * 0.35, Math.PI / 2 - sx * 0.12, 0.0105, 0.0105, 0.0105));
  }
  b.add(B.smile, tor(0.24, Math.PI, 5, 12), dark, M(0, 0, 0, 0, 0, Math.PI, 0.026));
  b.add(B.mouthO, sph(12, 10), shade("#5a1e22"), M(0, 0, 0, 0, 0, 0, 0.03, 0.026, 0.012));
  b.add(B.mouthO, sph(8, 6), shade("#e86a74"), M(0, -0.011, -0.004, 0, 0, 0, 0.018, 0.009, 0.008));

  // ---- hair ----
  const hatOn = look.hat !== "none";
  const crownHidden = look.hat === "beanie" || look.hat === "grad" || look.hat === "cap";
  const capHair = (r: number, theta: number, tilt: number) =>
    b.add(H, capPart(theta), hair, M(0, HEAD_C, 0.004, tilt, 0, 0, r * 1.04, r, r * 0.99));
  switch (look.hair) {
    case "bald":
      break;
    case "buzz":
      capHair(0.196, 1.32, 0.5);
      break;
    case "short":
      capHair(0.2, 1.36, 0.48);
      if (!crownHidden) {
        b.add(H, sph(14, 10), hair, M(0.02, 0.35, -0.04, -0.3, 0, -0.2, 0.15, 0.075, 0.12)); // top volume
        b.add(H, sph(12, 8), hair, M(-0.07, 0.315, -0.135, -0.5, 0.3, 0.5, 0.085, 0.04, 0.05)); // swoop
        b.add(H, sph(12, 8), hair, M(0.05, 0.325, -0.14, -0.5, -0.2, -0.3, 0.07, 0.035, 0.045));
      }
      break;
    case "curly": {
      capHair(0.2, 1.4, 0.45);
      if (!crownHidden) {
        const n = 22;
        for (let i = 0; i < n; i++) {
          const y = 1 - (i / (n - 1)) * 0.95;
          const r = Math.sqrt(1 - y * y);
          const a = i * 2.399963;
          const x = Math.cos(a) * r, z = Math.sin(a) * r;
          if (z < -0.55 && y < 0.6) continue; // keep the face clear
          b.add(H, sph(10, 8), hair, M(x * 0.2, HEAD_C + 0.03 + y * 0.18, z * 0.2 + 0.02, 0, 0, 0, 0.058));
        }
      }
      break;
    }
    case "afro":
      capHair(0.2, 1.45, 0.4);
      if (!crownHidden) {
        b.add(H, sph(22, 16), hair, M(0, 0.275, 0.06, 0, 0, 0, 0.275, 0.235, 0.25));
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2;
          b.add(H, sph(10, 8), hair, M(Math.cos(a) * 0.22, 0.29 + Math.sin(a * 2) * 0.05, 0.06 + Math.sin(a) * 0.2, 0, 0, 0, 0.09));
        }
      }
      break;
    case "long":
      capHair(0.203, 1.4, 0.45);
      b.add(H, cap(1.6, 10), hair, M(0, 0.06, 0.1, 0.12, 0, 0, 0.17, 0.13, 0.07)); // back curtain
      b.add(H, cap(2.2, 8), hair, M(-0.175, 0.08, -0.04, 0.08, 0, 0.12, 0.05, 0.07, 0.045)); // side locks
      b.add(H, cap(2.2, 8), hair, M(0.175, 0.08, -0.04, 0.08, 0, -0.12, 0.05, 0.07, 0.045));
      b.add(H, sph(12, 8), hair, M(-0.06, 0.322, -0.13, -0.55, 0.2, 0.4, 0.1, 0.04, 0.05)); // part fringe
      break;
    case "bun":
      capHair(0.201, 1.4, 0.48);
      if (!crownHidden) b.add(H, sph(14, 10), hair, M(0, 0.405, 0.07, 0, 0, 0, 0.085));
      b.add(H, sph(12, 8), hair, M(0.06, 0.318, -0.135, -0.55, -0.2, -0.4, 0.09, 0.035, 0.05));
      break;
    case "ponytail":
      capHair(0.201, 1.4, 0.48);
      b.add(H, sph(12, 8), hair, M(0.06, 0.318, -0.135, -0.55, -0.2, -0.4, 0.09, 0.035, 0.05));
      b.add(B.tail, tor(0.35, Math.PI * 2, 5, 12), shade(look.hatColor), M(0, 0, 0, 0.5, 0, 0, 0.035)); // hair tie
      b.add(B.tail, sph(12, 10), hair, M(0, -0.03, 0.03, 0.35, 0, 0, 0.055, 0.07, 0.05));
      b.add(B.tail, cap(2.4, 10), hair, M(0, -0.15, 0.065, 0.25, 0, 0, 0.05, 0.06, 0.045));
      break;
  }
  void hatOn;

  // ---- hats ----
  const hc = hatC, hcD = shade(look.hatColor, 0.75);
  switch (look.hat) {
    case "beanie": {
      const r = 0.218, th = 1.38;
      const tilt = 0.32;
      b.add(H, capPart(th, 24, 12), hc, M(0, HEAD_C + 0.004, 0.005, tilt, 0, 0, r * 1.03, r * 1.04, r));
      // cuff ring at the rim
      const ry = Math.cos(th) * r * 1.04, rr = Math.sin(th) * r;
      const cuff = new THREE.Matrix4().makeRotationX(tilt).multiply(M(0, ry, 0, Math.PI / 2, 0, 0, rr * 1.04, rr, 1.0));
      cuff.premultiply(new THREE.Matrix4().makeTranslation(0, HEAD_C + 0.004, 0.005));
      b.add(H, T("cuff", () => new THREE.TorusGeometry(1, 0.15, 8, 28)), hcD, cuff);
      const pom = new THREE.Vector3(0, r * 1.04 + 0.03, 0).applyAxisAngle(new THREE.Vector3(1, 0, 0), tilt);
      b.add(H, sph(14, 10), shade("#f4f1ea"), M(pom.x, HEAD_C + pom.y, pom.z + 0.005, 0, 0, 0, 0.055));
      break;
    }
    case "cap":
      b.add(H, capPart(1.45, 24, 10), hc, M(0, HEAD_C + 0.01, 0.01, 0.15, 0, 0, 0.212, 0.205, 0.212));
      b.add(H, cyl(1, 1, 20), hc, M(0, HEAD_C + 0.075, -0.2, 0.18, 0, 0, 0.13, 0.014, 0.11)); // brim
      b.add(H, sph(8, 6), hcD, M(0, HEAD_C + 0.215, 0.0, 0, 0, 0, 0.02));
      break;
    case "earmuffs":
      b.add(H, tor(0.08, Math.PI, 6, 18), hc, M(0, HEAD_C + 0.0, 0, 0, 0, 0, 0.215, 0.23, 0.215));
      b.add(H, sph(14, 10), hc, M(-0.205, 0.17, 0.0, 0, 0, 0, 0.045, 0.07, 0.07));
      b.add(H, sph(14, 10), hc, M(0.205, 0.17, 0.0, 0, 0, 0, 0.045, 0.07, 0.07));
      break;
    case "grad":
      b.add(H, cyl(1, 1, 20), hc, M(0, HEAD_C + 0.13, 0.01, 0.12, 0, 0, 0.19, 0.12, 0.19));
      b.add(H, box(), hc, M(0, HEAD_C + 0.2, 0.0, 0.12, 0, 0, 0.46, 0.022, 0.46));
      b.add(H, sph(8, 6), hcD, M(0, HEAD_C + 0.215, -0.002, 0, 0, 0, 0.018));
      b.add(H, cap(4, 6), shade("#F2C14E"), M(0.17, HEAD_C + 0.12, -0.1, 0, 0, 0.1, 0.008, 0.012, 0.008)); // tassel
      b.add(H, sph(8, 6), shade("#F2C14E"), M(0.172, HEAD_C + 0.06, -0.1, 0, 0, 0, 0.016, 0.03, 0.016));
      break;
  }

  if (look.glasses) {
    const g = shade("#1e1e24");
    b.add(H, tor(0.13, Math.PI * 2, 6, 18), g, M(-0.07, 0.172, -0.19, 0, -0.3, 0, 0.046));
    b.add(H, tor(0.13, Math.PI * 2, 6, 18), g, M(0.07, 0.172, -0.19, 0, 0.3, 0, 0.046));
    b.add(H, box(), g, M(0, 0.182, -0.195, 0, 0, 0, 0.04, 0.008, 0.008));
    b.add(H, box(), g, M(-0.185, 0.175, -0.09, 0, 0.12, 0, 0.008, 0.008, 0.19));
    b.add(H, box(), g, M(0.185, 0.175, -0.09, 0, -0.12, 0, 0.008, 0.008, 0.19));
  }

  // ---- torso ----
  const S = B.spine;
  b.add(S, torsoGeo(ext), top, M(0, 0, 0, 0, 0, 0, 1, 1, TORSO_Z));
  const band = (h: number, thick: number, c: THREE.Color) => b.add(S, torsoBand(h, thick, ext), c, M(0, 0, 0, 0, 0, 0, 1, 1, TORSO_Z));
  switch (look.top) {
    case "hoodie":
      band(-0.075, 0.045, topD); // waistband
      b.add(S, tor(0.42, Math.PI * 2, 8, 20), topD, M(0, 0.37, 0.035, 0.15, 0, 0, 0.1, 0.11, 0.1)); // hood rim
      b.add(S, sph(16, 12), top, M(0, 0.35, 0.115, 0.3, 0, 0, 0.15, 0.1, 0.085)); // hood
      b.add(S, limb(0.0055, 0.0055, 0.1, 6), topL, M(-0.036, 0.345, -0.118, -0.12, 0, 0.06)); // drawstrings
      b.add(S, limb(0.0055, 0.0055, 0.085, 6), topL, M(0.036, 0.345, -0.118, -0.12, 0, -0.05));
      b.add(S, limb(0.008, 0.008, 0.02, 6), topL, M(-0.042, 0.245, -0.131, -0.12, 0, 0.06));
      b.add(S, limb(0.008, 0.008, 0.02, 6), topL, M(0.04, 0.26, -0.129, -0.12, 0, -0.05));
      b.add(S, sph(16, 8), topD, M(0, -0.01, -0.105, 0, 0, 0, 0.11, 0.055, 0.018)); // kangaroo pocket
      break;
    case "tee":
      b.add(S, tor(0.2, Math.PI * 2, 6, 20), topD, M(0, 0.383, 0.0, Math.PI / 2, 0, 0, 0.07, 0.055, 0.07));
      break;
    case "jersey":
      b.add(S, tor(0.2, Math.PI * 2, 6, 20), white, M(0, 0.383, 0.0, Math.PI / 2, 0, 0, 0.07, 0.055, 0.07));
      band(-0.06, 0.03, white);
      break;
    case "jacket":
      b.add(S, cyl(1, 1.08, 20, false), topD, M(0, 0.39, 0.005, 0, 0, 0, 0.078, 0.05, 0.07)); // collar
      b.add(S, box(), shade("#c9c9cc"), M(0, 0.13, -0.124, -0.05, 0, 0, 0.008, 0.45, 0.006)); // zipper
      band(-0.075, 0.04, topD);
      break;
    case "puffer":
      for (const h of [0.02, 0.12, 0.22]) band(h, 0.012, topD);
      b.add(S, cyl(1, 1.05, 20, false), top, M(0, 0.395, 0.005, 0, 0, 0, 0.085, 0.07, 0.077));
      b.add(S, box(), topD, M(0, 0.14, -0.142, -0.05, 0, 0, 0.007, 0.46, 0.006));
      band(-0.08, 0.04, topD);
      break;
    case "sweater":
      b.add(S, tor(0.35, Math.PI * 2, 8, 20), topD, M(0, 0.38, 0.0, Math.PI / 2, 0, 0, 0.07, 0.055, 0.07));
      band(0.1, 0.045, topL);
      band(-0.075, 0.045, topD);
      break;
    case "labcoat": {
      // undershirt V and lapels
      b.add(S, sph(12, 8), shade("#4a6fa5"), M(0, 0.33, -0.112, 0.25, 0, 0, 0.045, 0.06, 0.012));
      b.add(S, box(), topD, M(-0.045, 0.28, -0.121, -0.05, 0, -0.3, 0.025, 0.16, 0.006));
      b.add(S, box(), topD, M(0.045, 0.28, -0.121, -0.05, 0, 0.3, 0.025, 0.16, 0.006));
      b.add(S, box(), topD, M(-0.075, 0.2, -0.123, 0, 0, 0, 0.045, 0.004, 0.004)); // breast pocket edge
      for (const y of [0.15, 0.06, -0.03]) b.add(S, sph(6, 4), topD, M(0.0, y, -0.122, 0, 0, 0, 0.008));
      // coat tail over the hips
      b.add(B.hips, T("coat", () => new THREE.LatheGeometry([
        new THREE.Vector2(0.17, 0.06), new THREE.Vector2(0.185, -0.08), new THREE.Vector2(0.21, -0.25),
        new THREE.Vector2(0.235, -0.42), new THREE.Vector2(0.236, -0.43),
      ], 26)), top, M(0, 0, 0, 0, 0, 0, 1, 1, 0.78));
      b.add(B.hips, box(), topD, M(0, -0.18, -0.183, 0.11, 0, 0, 0.006, 0.44, 0.006));
      break;
    }
  }

  // ---- arms ----
  for (const [sh, el, hd, sx] of [[B.shL, B.elL, B.hdL, -1], [B.shR, B.elR, B.hdR, 1]] as const) {
    const fat = puffer ? 1.2 : 1;
    b.add(sh, sph(14, 10), top, M(0, -0.01, 0, 0, 0, 0, 0.084 * fat)); // shoulder ball
    if (long) {
      b.add(sh, limb(0.074 * fat, 0.066 * fat, 0.245), top, I);
      b.add(el, limb(0.066 * fat, 0.058 * fat, 0.19), top, I);
      if (look.top === "puffer") for (const y of [-0.08, -0.17]) b.add(sh, tor(0.12, Math.PI * 2, 5, 14), topD, M(0, y, 0, Math.PI / 2, 0, 0, 0.078));
      if (look.top === "hoodie" || look.top === "sweater" || look.top === "puffer")
        b.add(el, cyl(1, 1, 12), topD, M(0, -0.19, 0, 0, 0, 0, 0.062 * fat, 0.045, 0.062 * fat)); // cuff
      if (look.top === "labcoat") b.add(el, cyl(1, 1.1, 12), top, M(0, -0.175, 0, 0, 0, 0, 0.07, 0.07, 0.07));
    } else {
      b.add(sh, cyl(1, 1.12, 14), look.top === "jersey" ? top : top, M(0, -0.06, 0, 0, 0, sx * 0.08, 0.085, 0.13, 0.085)); // short sleeve
      if (look.top === "jersey") b.add(sh, cyl(1, 1, 14), white, M(0, -0.125, 0, 0, 0, sx * 0.08, 0.094, 0.018, 0.094));
      b.add(sh, limb(0.06, 0.055, 0.245), skin, I);
      b.add(el, limb(0.055, 0.05, 0.19), skin, I);
    }
    // mitten hand + thumb
    b.add(hd, sph(14, 10), skin, M(0, -0.055, 0, 0, 0, 0, 0.064, 0.072, 0.056));
    b.add(hd, sph(10, 8), skin, M(-sx * 0.04, -0.035, -0.032, 0, 0, 0, 0.026, 0.034, 0.024));
  }

  // ---- pelvis, legs ----
  const P = B.hips;
  const pelvisC = look.bottom === "skirt" ? bot : bot;
  b.add(P, T("pelvis", () => new THREE.LatheGeometry([
    new THREE.Vector2(0.001, -0.1), new THREE.Vector2(0.08, -0.098), new THREE.Vector2(0.135, -0.07),
    new THREE.Vector2(0.155, -0.02), new THREE.Vector2(0.158, 0.06), new THREE.Vector2(0.001, 0.065),
  ], 24)), pelvisC, M(0, 0, 0, 0, 0, 0, 1, 1, 0.72));
  if (look.bottom === "skirt") {
    b.add(P, T("skirt", () => new THREE.LatheGeometry([
      new THREE.Vector2(0.165, 0.04), new THREE.Vector2(0.18, -0.06), new THREE.Vector2(0.225, -0.2),
      new THREE.Vector2(0.255, -0.31), new THREE.Vector2(0.256, -0.32),
    ], 26)), bot, M(0, 0, 0, 0, 0, 0, 1, 1, 0.8));
  }
  for (const [th, kn, ft] of [[B.thL, B.knL, B.ftL], [B.thR, B.knR, B.ftR]] as const) {
    const legC = look.bottom === "jeans" || look.bottom === "joggers" ? bot : skin;
    if (look.bottom === "shorts") {
      b.add(th, limb(0.085, 0.072, 0.36), skin, I);
      b.add(th, cyl(1, 1.1, 14), bot, M(0, -0.1, 0, 0, 0, 0, 0.1, 0.22, 0.1));
      b.add(th, cyl(1, 1, 14), botD, M(0, -0.21, 0, 0, 0, 0, 0.108, 0.012, 0.108));
    } else if (look.bottom === "skirt") {
      b.add(th, limb(0.084, 0.07, 0.36), skin, I);
    } else {
      b.add(th, limb(0.094, 0.078, 0.36), legC, I);
    }
    b.add(kn, legC === skin ? limb(0.07, 0.056, 0.32) : limb(0.078, look.bottom === "jeans" ? 0.075 : 0.064, 0.32), legC, I);
    if (look.bottom === "jeans") b.add(kn, cyl(1, 1.06, 14), bot, M(0, -0.3, 0, 0, 0, 0, 0.079, 0.05, 0.079));
    if (look.bottom === "joggers") b.add(kn, cyl(1, 1, 14), botD, M(0, -0.3, 0, 0, 0, 0, 0.068, 0.05, 0.068));
    // shoe: rounded upper + sole + lace stripe
    b.add(ft, cap(1.3, 12), shoe, M(0, -0.008, -0.045, Math.PI / 2, 0, 0, 0.074, 0.078, 0.058));
    b.add(ft, cap(1.5, 12), sole, M(0, -0.046, -0.045, Math.PI / 2, 0, 0, 0.078, 0.078, 0.02));
    b.add(ft, box(), sole, M(0, 0.036, -0.08, -0.4, 0, 0, 0.045, 0.008, 0.065));
  }

  // ---- backpack ----
  if (look.backpack) {
    const pc = shade(look.hatColor === look.topColor ? "#2a2a2e" : look.hatColor, 0.9);
    const pcD = shade(look.hatColor === look.topColor ? "#2a2a2e" : look.hatColor, 0.65);
    b.add(S, cap(1.1, 14), pc, M(0, 0.17, 0.17, 0.08, 0, 0, 0.14, 0.12, 0.075));
    b.add(S, cap(1.0, 12), pcD, M(0, 0.07, 0.235, 0.08, 0, 0, 0.1, 0.06, 0.04));
    b.add(S, tor(0.2, Math.PI * 1.1, 5, 14), pcD, M(-0.11, 0.31, 0.02, 0, Math.PI / 2, -0.3, 0.125, 0.11, 0.1));
    b.add(S, tor(0.2, Math.PI * 1.1, 5, 14), pcD, M(0.11, 0.31, 0.02, 0, Math.PI / 2, -0.3, 0.125, 0.11, 0.1));
    b.add(S, cap(4, 6), pcD, M(-0.105, 0.17, -0.112, -0.1, 0, 0, 0.012, 0.03, 0.006));
    b.add(S, cap(4, 6), pcD, M(0.105, 0.17, -0.112, -0.1, 0, 0, 0.012, 0.03, 0.006));
  }

  return b.build();
}

export function lookKey(l: AvatarLook): string {
  return [l.skin, l.hair, l.hairColor, l.top, l.topColor, l.bottom, l.bottomColor, l.shoes, l.hat, l.hatColor, l.backpack ? 1 : 0, l.glasses ? 1 : 0].join("|");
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
// Held items (vertex-colored, built in right-hand bone space, cached)
// ---------------------------------------------------------------------------------------------

const heldCache = new Map<Held, THREE.BufferGeometry>();
export function heldGeo(h: Held): THREE.BufferGeometry | null {
  if (h === "none") return null;
  const hit = heldCache.get(h);
  if (hit) return hit;
  const ident = [new THREE.Matrix4()];
  const b = new Builder(ident);
  const up = -Math.PI / 2; // cylinder axis -> hand-local -z (world up when the forearm points forward)
  switch (h) {
    case "coffee":
      b.add(0, cyl(1, 0.86, 16), shade("#f4f1ea"), M(-0.05, -0.065, -0.02, up, 0, 0, 0.04, 0.13, 0.04));
      b.add(0, cyl(1, 0.95, 16), shade("#a8774a"), M(-0.05, -0.065, -0.015, up, 0, 0, 0.041, 0.055, 0.041)); // sleeve
      b.add(0, cyl(1, 1, 16), shade("#2b2b30"), M(-0.05, -0.065, -0.088, up, 0, 0, 0.043, 0.016, 0.043)); // lid
      b.add(0, cyl(1, 1, 8), shade("#2b2b30"), M(-0.05, -0.065, -0.1, up, 0, 0, 0.012, 0.012, 0.012));
      break;
    case "phone":
      b.add(0, box(), shade("#1d1d22"), M(-0.01, -0.09, -0.035, 0, 0, 0, 0.075, 0.15, 0.012));
      b.add(0, box(), shade("#8fd0ff", 1.2), M(-0.01, -0.09, -0.042, 0, 0, 0, 0.064, 0.13, 0.002));
      break;
    case "book":
      b.add(0, box(), shade("#a8323a"), M(-0.0, -0.1, 0.0, 0, 0, 0, 0.04, 0.23, 0.17));
      b.add(0, box(), shade("#f2ecdc"), M(-0.0, -0.1, -0.003, 0, 0, 0, 0.034, 0.22, 0.165));
      break;
    case "frisbee":
      b.add(0, cyl(1, 0.92, 26), shade("#f4f1ea"), M(-0.0, -0.17, -0.02, 0, 0, Math.PI / 2, 0.135, 0.022, 0.135));
      b.add(0, T("ring", () => new THREE.TorusGeometry(1, 0.12, 6, 26)), shade("#003071"), M(-0.012, -0.17, -0.02, 0, Math.PI / 2, 0, 0.09));
      break;
    case "snowball":
      b.add(0, sph(14, 10), shade("#f6fbff"), M(-0.01, -0.08, -0.03, 0, 0, 0, 0.058));
      break;
  }
  const g = b.build();
  g.deleteAttribute("skinIndex");
  g.deleteAttribute("skinWeight");
  heldCache.set(h, g);
  return g;
}

// ---------------------------------------------------------------------------------------------
// Chest prints (canvas textures, shared per print + ink)
// ---------------------------------------------------------------------------------------------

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
  const font = (px: number, w = 900) => `${w} ${px}px "Arial Black", Impact, "Helvetica Neue", Arial, sans-serif`;
  const outlined = (text: string, y: number, px: number, maxW: number) => {
    g.font = font(px);
    let s = px;
    while (g.measureText(text).width > maxW && s > 10) {
      s -= 2;
      g.font = font(s);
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
      outlined("CASE", 118, 86, 200);
      break;
    case "cwru":
      outlined("CWRU", 112, 80, 200);
      g.font = font(20, 700);
      g.fillStyle = ink;
      g.fillText("EST. 1826", W / 2, 168);
      break;
    case "spartans":
      outlined("SPARTANS", 118, 46, 210);
      g.fillStyle = ink;
      g.fillRect(48, 150, 160, 6);
      break;
    case "thinkbox": {
      g.font = font(40, 800);
      g.fillStyle = ink;
      const t1 = "think", t2 = "[box]";
      const w1 = g.measureText(t1).width, w2 = g.measureText(t2).width;
      const x0 = W / 2 - (w1 + w2) / 2;
      g.textAlign = "left";
      g.fillText(t1, x0, 120);
      g.fillStyle = light ? "#c8102e" : "#ffcf5a";
      g.fillText(t2, x0 + w1, 120);
      break;
    }
    case "number":
      g.font = font(22, 800);
      g.fillStyle = ink;
      g.fillText("CASE", W / 2, 70);
      outlined(String(num), 140, 100, 180);
      break;
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const m = new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.8, alphaTest: 0.05, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  printMats.set(key, m);
  return m;
}

let sharedMat: THREE.MeshStandardMaterial | null = null;
/** The one vertex-colored material every avatar part and held item uses. */
export function avatarMaterial(): THREE.MeshStandardMaterial {
  if (!sharedMat) sharedMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.68, metalness: 0 });
  return sharedMat;
}

/** Free every cached avatar GPU resource (call when the whole game shuts down). */
export function disposeAvatarCache() {
  for (const e of geoCache.values()) e.g.dispose();
  geoCache.clear();
  for (const g of heldCache.values()) g.dispose();
  heldCache.clear();
  for (const m of printMats.values()) {
    m.map?.dispose();
    m.dispose();
  }
  printMats.clear();
  sharedMat?.dispose();
  sharedMat = null;
}
