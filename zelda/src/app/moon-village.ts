import * as THREE from "three";
import { createPour, type PourLine } from "./moon-pour";
import type { Look, World } from "./contracts";
import { LAMP_GLSL, LAMP_N, SKY_GLSL, WET_GLSL, type MoonUniforms } from "./moon-glsl";
import { VILLAGE, seaLevel, tide, type MoonState, type WetField } from "./moon-sim";
import { Mesher, glowTexture, haloSprite, rng } from "./landmark-kit";

// Moon prototype: the drowned village. Built once from small solids into one mesh that knows how wet it is, plus the
// bell, three people and their lamps. It watches the sea and answers it: lamps, bell, gulls, a shout.

export type VillageEvent =
  | { type: "lamp"; on: boolean; pos: THREE.Vector3; n: number }
  | { type: "bell"; pos: THREE.Vector3; strength: number }
  | { type: "gulls"; pos: THREE.Vector3 }
  | { type: "splashdown"; pos: THREE.Vector3 }
  | { type: "shout"; pos: THREE.Vector3; text: string }
  | { type: "cheer"; pos: THREE.Vector3 }
  | { type: "finale" };

const TOWER = { x: -34, z: 625 } as const;
export const ROAD_X = (z: number) => -40 + 2.2 * Math.sin((z - 571) * 0.085);

interface House {
  x: number; z: number; yaw: number; w: number; d: number; wall: number; roof: number; paint: string;
}
const HOUSES: readonly House[] = [
  { x: -50.5, z: 586, yaw: Math.PI / 2 - 0.12, w: 6.0, d: 4.8, wall: 2.7, roof: 2.1, paint: "#b3ab97" },
  { x: -30.0, z: 588, yaw: -Math.PI / 2 + 0.16, w: 6.4, d: 5.0, wall: 3.5, roof: 2.2, paint: "#a98d63" },
  { x: -54.0, z: 599, yaw: Math.PI / 2 + 0.18, w: 6.2, d: 5.2, wall: 3.1, roof: 2.4, paint: "#8894a0" },
  { x: -26.0, z: 601, yaw: -Math.PI / 2 - 0.2, w: 5.6, d: 4.6, wall: 2.8, roof: 2.0, paint: "#b9b4a4" },
  { x: -52.0, z: 613, yaw: Math.PI / 2 - 0.25, w: 7.0, d: 5.2, wall: 3.4, roof: 2.5, paint: "#a2806a" },
  { x: -24.0, z: 614, yaw: -Math.PI / 2 + 0.3, w: 6.0, d: 5.0, wall: 3.0, roof: 2.3, paint: "#98a093" },
];
/** Lamp groups: 0..5 the houses, then these. */
const G_TOWER = 6, G_STREET = 7, G_SHIP = 8;
/** Extra height of the tower's shaft, so more than a little roof shows above the drowned village. */
const LIFT = 3;

class Build {
  pos: number[] = [];
  nor: number[] = [];
  col: number[] = [];
  lit: number[] = [];
  add(m: Mesher, matrix?: THREE.Matrix4, lit = -1) {
    const v = new THREE.Vector3(), nm = matrix ? new THREE.Matrix3().getNormalMatrix(matrix) : null;
    for (let i = 0; i < m.pos.length; i += 3) {
      v.set(m.pos[i], m.pos[i + 1], m.pos[i + 2]);
      if (matrix) v.applyMatrix4(matrix);
      this.pos.push(v.x, v.y, v.z);
      v.set(m.nor[i], m.nor[i + 1], m.nor[i + 2]);
      if (nm) v.applyMatrix3(nm).normalize();
      this.nor.push(v.x, v.y, v.z);
      this.col.push(m.colr[i], m.colr[i + 1], m.colr[i + 2]);
      this.lit.push(lit);
    }
  }
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute("aLit", new THREE.Float32BufferAttribute(this.lit, 1));
    g.computeBoundingSphere();
    return g;
  }
}

const VERT = /* glsl */ `
attribute vec3 color;
attribute float aLit;
varying vec3 vWorld;
varying vec3 vN;
varying vec3 vColor;
varying float vLit;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  vN = mat3(modelMatrix) * normal;
  vColor = color;
  vLit = aLit;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const frag = (lookGlsl: string) => /* glsl */ `
uniform sampler2D uNoise;
uniform float uOn[${LAMP_N}];
uniform float uSwell;
${lookGlsl}
${SKY_GLSL}
${WET_GLSL}
${LAMP_GLSL}
varying vec3 vWorld;
varying vec3 vN;
varying vec3 vColor;
varying float vLit;
void main() {
  vec3 n = normalize(vN);
  if (!gl_FrontFacing) n = -n;
  vec3 toCam = cameraPosition - vWorld;
  float dist = length(toCam);
  vec3 V = toCam / dist;
  float level = moonLevel(vWorld.xz);
  float y = vWorld.y;
  if (y < level - 4.5) discard; // the sea hides it
  float peak = wetPeak(vWorld.xz);
  float wet = (1.0 - smoothstep(peak - 0.15, peak + 0.25, y)) * smoothstep(level - 0.35, level, y);
  float under = 1.0 - smoothstep(level - 0.25, level + 0.05, y);
  // long drowned: weed green and silt below the old waterline, in ragged patches
#ifdef MOON_LOW
  float grime = 0.5 + 0.22 * sin(vWorld.x * 1.3 + vWorld.z * 0.9 + vWorld.y * 2.1);
#else
  float grime = texture2D(uNoise, vec2(vWorld.x + vWorld.z, vWorld.y * 1.6) * 0.047).a;
#endif
  float old = smoothstep(0.6, -2.6, y + (grime - 0.5) * 3.2);
  vec3 alb = mix(vColor, vColor * vec3(0.42, 0.66, 0.50) + vec3(0.004, 0.014, 0.008), old * (0.45 + 0.4 * smoothstep(0.45, 0.7, grime)));
  alb *= 1.0 - 0.42 * wet;
#ifdef MOON_LOW
  // the same moonlit two-tone, without the toon shader's rim, lantern and tints
  float band = 0.30 + 0.70 * smoothstep(-0.05, 0.35, dot(n, uSunDir));
  vec3 col = alb * (mix(uHmAmbGnd, uHmAmbSky, n.y * 0.5 + 0.5) + uSunColor) * band;
#else
  vec3 col = hmShadeS(alb, n, vWorld, V, 1.0);
#endif
  col += alb * lampLight(vWorld, n) * 3.0;
  vec3 md = normalize(uMoonPos - vWorld);
  if (wet > 0.01) {
    vec3 R = reflect(-V, n);
    float s = max(dot(R, md), 0.0);
#ifdef MOON_LOW
    float s4 = s * s; s4 *= s4;
    col += wet * SILVER * (s4 * s4 * s4 * 0.22);
#else
    col += wet * (SILVER * (pow(s, 40.0) * 0.24 + pow(s, 6.0) * 0.03) + nightSky(R, md) * pow(1.0 - clamp(dot(n, V), 0.0, 1.0), 3.0) * 0.8);
#endif
    // water still running off it: threads on the walls, sheeting on the slopes
    float fresh = smoothstep(0.05, 1.3, peak - max(y, level));
    float wall = 1.0 - smoothstep(0.55, 0.92, n.y);
    float across = vWorld.x * 1.9 + vWorld.z * 2.3;
#ifndef MOON_LOW
    float run = texture2D(uNoise, vec2(across * 0.19, y * 0.055 + uTime * 0.62)).b;
    float thread = smoothstep(0.60, 0.80, run) * smoothstep(0.42, 0.62, texture2D(uNoise, vec2(across * 0.07, uTime * 0.05)).g);
    col += vec3(0.22, 0.34, 0.52) * thread * wet * wall * fresh * 0.9;
    col += lampLight(vWorld, n) * thread * wet * fresh * 0.5;
#endif
  }
  // the line of the sea round it
  col = mix(col, vec3(0.16, 0.24, 0.36), (1.0 - smoothstep(0.02, 0.16, abs(y - level - 0.05 - (grime - 0.5) * 0.14))) * 0.75);
  col = mix(col, col * vec3(0.30, 0.66, 0.78) + vec3(0.0015, 0.012, 0.020), under * 0.85);
  if (vLit >= 0.0) {
    int g = int(vLit + 0.5);
    float on = uOn[g];
    float fl = 0.92 + 0.08 * sin(uTime * 7.0 + vLit * 2.3) * sin(uTime * 3.1 + vWorld.x * 4.0);
    vec3 dark = vec3(0.004, 0.008, 0.018) + nightSky(reflect(-V, n), md) * 0.5;
    vec3 warm = vec3(1.0, 0.56, 0.17) * (1.55 + uSwell * 0.5) * fl;
    col = mix(dark, warm, on);
  }
  col = hmFogP(col, vWorld);
  gl_FragColor = vec4(col, vLit >= 0.0 ? 1.0 - uOn[int(vLit + 0.5)] : 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ---------------------------------------------------------------------------------------------------------------------

function house(out: Build, win: Build, h: House, i: number, ground: number, eaves: number[]) {
  const R = rng(300 + i);
  const m = new Mesher(40 + i);
  const glass = new Mesher(60 + i);
  const { w, d, wall, roof } = h;
  const hw = w / 2, hd = d / 2;
  m.box(0, -1.4, 0, w + 0.35, 1.9, d + 0.35, "#5d5a57");
  for (let k = 0; k < 46; k++) {
    const side = k % 4;
    const t = R() * 2 - 1;
    const x = side < 2 ? t * hw : (side === 2 ? hw : -hw) + 0.17 * (side === 2 ? 1 : -1);
    const z = side < 2 ? (side === 0 ? hd : -hd) + 0.17 * (side === 0 ? 1 : -1) : t * hd;
    m.box(x, -0.5 + R() * 0.8, z, side < 2 ? 0.45 + R() * 0.3 : 0.18, 0.22 + R() * 0.12, side < 2 ? 0.18 : 0.45 + R() * 0.3, "#6d6a66", 0, { jit: 0.12 });
  }
  m.box(0, 0.4, 0, w, wall - 0.4, d, h.paint, 0, { ao: 0.3, jit: 0.02 });
  const beam = "#3c2c1f";
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box(sx * hw, 0.3, sz * hd, 0.24, wall - 0.3, 0.24, beam);
  for (const sz of [-1, 1]) {
    m.box(0, wall - 0.18, sz * hd, w + 0.2, 0.2, 0.14, beam);
    m.box(0, 1.5, sz * hd, w, 0.13, 0.1, beam);
  }
  for (const sx of [-1, 1]) {
    m.box(sx * hw, wall - 0.18, 0, 0.14, 0.2, d + 0.1, beam);
    m.box(sx * hw, 1.5, 0, 0.1, 0.13, d, beam);
    m.beam(sx * (hw + 0.03), 0.4, -hd, sx * (hw + 0.03), 1.5, -hd * 0.45, 0.11, beam);
    m.beam(sx * (hw + 0.03), 0.4, hd, sx * (hw + 0.03), 1.5, hd * 0.45, 0.11, beam);
    // gable triangle, then boards under the eaves
    m.prism(sx * (hw - 0.09), wall, 0, d, roof, 0.18, h.paint, Math.PI / 2, { ao: 0.1, jit: 0.02 });
    m.beam(sx * (hw + 0.22), wall - 0.12, hd + 0.3, sx * (hw + 0.22), wall + roof + 0.08, 0, 0.16, "#2e2118");
    m.beam(sx * (hw + 0.22), wall - 0.12, -hd - 0.3, sx * (hw + 0.22), wall + roof + 0.08, 0, 0.16, "#2e2118");
  }
  // slates, row on overlapping row
  const run = hd + 0.38, rise = roof * (run / hd);
  const slope = Math.hypot(run, rise), ang = Math.atan2(rise, run);
  const rows = 8, tiles = Math.ceil((w + 0.55) / 0.55);
  const slates = i % 3 === 1 ? ["#6a4a3c", "#5a3d34", "#74523f"] : ["#3d4a5c", "#47566b", "#35404f"];
  for (const sz of [-1, 1]) {
    for (let r = 0; r < rows; r++) {
      const t = (r + 0.5) / rows;
      const z = sz * run * (1 - t), y = wall + roof - rise * (1 - t);
      const tw = (w + 0.55) / tiles;
      for (let c = 0; c < tiles; c++) {
        if (R() < 0.025) continue; // a slate gone
        const x = -(w + 0.55) / 2 + tw * (c + 0.5) + (r % 2 ? tw * 0.25 : -tw * 0.25) * 0.6;
        m.boxc(x, y + 0.04 + R() * 0.015, z, tw - 0.035, 0.085, slope / rows + 0.09, slates[(R() * 3) | 0], (R() - 0.5) * 0.04, { rx: sz * (ang - 0.035), jit: 0.07 });
      }
    }
    // the line the water streams from
    for (let k = 0; k < 9; k++) eaves.push((k / 8 - 0.5) * (w + 0.4), wall - 0.15, sz * (run + 0.03));
  }
  m.box(0, wall + roof - 0.02, 0, w + 0.62, 0.17, 0.24, "#2c333f");
  m.box(hw * 0.55, wall + 0.4, -hd * 0.3, 0.55, roof + 0.35, 0.55, "#6b5a50", 0, { jit: 0.1 });
  m.box(hw * 0.55, wall + roof + 0.72, -hd * 0.3, 0.72, 0.14, 0.72, "#4b403a");
  m.cyl(hw * 0.55, wall + roof + 0.84, -hd * 0.3, 0.16, 0.13, 0.34, "#7a4a38", 7);
  // door, step, windows
  m.box(-w * 0.18, -0.05, hd + 0.04, 0.95, 1.85, 0.1, "#4a3020");
  m.box(-w * 0.18, 1.8, hd + 0.08, 1.2, 0.14, 0.2, beam);
  m.box(-w * 0.18, -0.35, hd + 0.45, 1.3, 0.35, 0.7, "#716c66");
  const window = (x: number, y: number, z: number, ry: number, ww: number, wh: number) => {
    const nx = Math.sin(ry), nz = Math.cos(ry), tx = Math.cos(ry), tz = -Math.sin(ry);
    m.box(x, y - wh / 2 - 0.09, z, ww + 0.22, wh + 0.18, 0.08, beam, ry);
    glass.box(x + nx * 0.035, y - wh / 2, z + nz * 0.035, ww, wh, 0.05, "#000000", ry);
    m.box(x + nx * 0.07, y - wh / 2, z + nz * 0.07, 0.06, wh, 0.04, beam, ry);
    m.box(x + nx * 0.07, y - 0.03, z + nz * 0.07, ww, 0.06, 0.04, beam, ry);
    m.box(x + nx * 0.09, y - wh / 2 - 0.15, z + nz * 0.09, ww + 0.34, 0.09, 0.2, "#8a847a", ry);
    for (const s of [-1, 1]) {
      const o = s * (ww / 2 + 0.3);
      if (R() < 0.8) m.box(x + tx * o + nx * 0.05, y - wh / 2 - 0.02, z + tz * o + nz * 0.05, 0.34, wh + 0.04, 0.06, "#3f5b54", ry + s * 0.12);
    }
  };
  window(w * 0.22, 1.45, hd, 0, 0.8, 0.85);
  window(-w * 0.18, 1.45, -hd, Math.PI, 0.8, 0.85);
  window(w * 0.22, 1.45, -hd, Math.PI, 0.8, 0.85);
  for (const sx of [-1, 1]) {
    window(sx * hw, 1.35, -d * 0.19, (sx * Math.PI) / 2, 0.66, 0.8);
    window(sx * hw, 1.35, d * 0.2, (sx * Math.PI) / 2, 0.66, 0.8);
    window(sx * (hw + 0.02), wall + roof * 0.32, 0, (sx * Math.PI) / 2, 0.55, 0.62);
  }
  // weed left hanging from the eaves and sills
  for (let k = 0; k < 34; k++) {
    const sz = R() < 0.5 ? -1 : 1, x = (R() - 0.5) * w, len = 0.3 + R() * R() * 1.3;
    const y = R() < 0.65 ? wall - 0.1 : 1.0 + R() * 0.5;
    const z = sz * (y > wall - 0.3 ? run - 0.03 : hd + 0.09);
    m.boxc(x, y - len / 2, z, 0.045 + R() * 0.07, len, 0.025, R() < 0.5 ? "#2f4a2a" : "#43532a", R() - 0.5, { rz: (R() - 0.5) * 0.25 });
  }
  const mat = new THREE.Matrix4().makeRotationY(h.yaw).setPosition(h.x, ground, h.z);
  out.add(m, mat);
  win.add(glass, mat, i);
  const v = new THREE.Vector3();
  for (let k = eaves.length - 54; k < eaves.length; k += 3) {
    v.set(eaves[k], eaves[k + 1], eaves[k + 2]).applyMatrix4(mat);
    eaves[k] = v.x;
    eaves[k + 1] = v.y;
    eaves[k + 2] = v.z;
  }
}

function tower(out: Build, win: Build, ground: number, eaves: number[]) {
  const R = rng(77);
  const m = new Mesher(77), glass = new Mesher(78);
  const { x, z } = TOWER;
  const y = ground;
  m.box(x, y - 1.5, z, 5.0, 2.2, 5.0, "#55524f");
  m.box(x, y + 0.6, z, 4.0, 7.6 + LIFT, 4.0, "#8a857c", 0, { ao: 0.25 });
  for (let k = 0; k < 190; k++) {
    const side = k % 4, t = (R() - 0.5) * 3.7, h = 0.7 + R() * (7.2 + LIFT);
    const px = side < 2 ? t : side === 2 ? 2.03 : -2.03;
    const pz = side < 2 ? (side === 0 ? 2.03 : -2.03) : t;
    m.box(x + px, y + h, z + pz, side < 2 ? 0.55 : 0.12, 0.27, side < 2 ? 0.12 : 0.55, R() < 0.5 ? "#77726a" : "#9a948a", 0, { jit: 0.09 });
  }
  for (const [h, s] of [[4.6, 4.3], [8.2 + LIFT, 4.7]] as const) m.box(x, y + h, z, s, 0.32, s, "#a39d92");
  // the bell stage: four piers and pointed lintels, raised on the taller shaft
  const below = m.pos.length;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box(x + sx * 1.6, y + 8.5, z + sz * 1.6, 0.85, 2.7, 0.85, "#8a857c");
  for (const s of [-1, 1]) {
    for (const k of [-1, 1]) {
      m.beam(x + k * 1.2, y + 10.4, z + s * 1.85, x, y + 11.3, z + s * 1.85, 0.34, "#a39d92");
      m.beam(x + s * 1.85, y + 10.4, z + k * 1.2, x + s * 1.85, y + 11.3, z, 0.34, "#a39d92");
    }
  }
  m.box(x, y + 11.2, z, 4.5, 0.4, 4.5, "#a39d92");
  m.cone(x, y + 11.6, z, 3.25, 3.4, "#34404f", 4, Math.PI / 4);
  for (let r = 0; r < 7; r++) {
    const k = 1 - r / 8;
    for (let s = 0; s < 4; s++) {
      const a = (s * Math.PI) / 2;
      m.boxc(x + Math.sin(a) * 2.3 * k * 0.97, y + 11.75 + r * 0.41, z + Math.cos(a) * 2.3 * k * 0.97, 4.5 * k, 0.1, 0.34, r % 2 ? "#3d4a5c" : "#2f3948", a, { rx: 0.95 });
    }
  }
  m.beam(x, y + 15.0, z, x, y + 16.4, z, 0.12, "#c9a13b");
  m.boxc(x + 0.35, y + 16.2, z, 0.8, 0.45, 0.06, "#c9a13b");
  m.boxc(x - 0.3, y + 16.2, z, 0.35, 0.16, 0.06, "#c9a13b");
  for (let k = 0; k < 30; k++) {
    const side = k % 4, t = (R() - 0.5) * 4.4, len = 0.4 + R() * 1.6;
    m.boxc(x + (side < 2 ? t : side === 2 ? 2.3 : -2.3), y + (k % 3 ? 8.2 : 4.6) - len / 2, z + (side < 2 ? (side === 0 ? 2.3 : -2.3) : t), 0.09, len, 0.09, "#35502c");
  }
  for (let i = below + 1; i < m.pos.length; i += 3) m.pos[i] += LIFT;
  out.add(m);
  // slit windows and the clock that stopped
  for (const [px, pz, ry] of [[0, -2.06, Math.PI], [-2.06, 0, -Math.PI / 2], [2.06, 0, Math.PI / 2]] as const) {
    glass.box(x + px, y + 2.4, z + pz, 0.42, 1.2, 0.06, "#000000", ry);
    glass.box(x + px, y + 5.6, z + pz, 0.5, 1.4, 0.06, "#000000", ry);
  }
  glass.box(x, y + 8.6, z - 2.06, 0.5, 1.4, 0.06, "#000000", Math.PI);
  win.add(glass, undefined, G_TOWER);
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * Math.PI * 2;
    eaves.push(x + Math.max(-2.35, Math.min(2.35, Math.cos(a) * 3.2)), y + 11.2 + LIFT, z + Math.max(-2.35, Math.min(2.35, Math.sin(a) * 3.2)));
  }
}

/** A hull lofted along x, with deck and gunwale; L long, B half wide, D deep. */
export function hull(m: Mesher, L: number, B: number, D: number, seed: number) {
  const R = rng(seed);
  const S = 22, T = 8;
  const pt = (s: number, t: number, side: number, out: THREE.Vector3) => {
    const u = s * 2 - 1;
    const beam = B * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u), 2.3)), 0.72) * (u < 0 ? 0.9 + 0.1 * (1 + u) : 1);
    const sheer = 0.34 * D * u * u;
    const keel = D * 0.5 * Math.pow(Math.abs(u), 4);
    return out.set((u * L) / 2, keel + (D + sheer - keel) * Math.pow(t, 1.55), side * beam * Math.pow(Math.sin((t * Math.PI) / 2), 0.62) + side * 0.06);
  };
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), d = new THREE.Vector3(), n = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
  const color = new THREE.Color();
  const tri = (p: THREE.Vector3, q: THREE.Vector3, r: THREE.Vector3) => {
    n.crossVectors(e1.subVectors(q, p), e2.subVectors(r, p)).normalize();
    for (const v of [p, q, r]) {
      m.pos.push(v.x, v.y, v.z);
      m.nor.push(n.x, n.y, n.z);
      m.colr.push(color.r, color.g, color.b);
    }
  };
  const planks = ["#5b4530", "#6d5238", "#4c3a2a", "#785c3e"];
  for (let i = 0; i < S; i++) {
    for (let j = 0; j < T; j++) {
      for (const side of [-1, 1]) {
        if (side < 0 && j > 2 && j < 6 && i > 11 && i < 15) continue; // stove in
        pt(i / S, j / T, side, a);
        pt((i + 1) / S, j / T, side, b);
        pt((i + 1) / S, (j + 1) / T, side, c);
        pt(i / S, (j + 1) / T, side, d);
        color.set(j === T - 2 ? "#8c3a2c" : j === T - 1 ? "#a98557" : planks[(j + (R() < 0.12 ? 1 : 0)) % 4]);
        if (side > 0) { tri(a, b, c); tri(a, c, d); }
        else { tri(a, c, b); tri(a, d, c); }
      }
    }
    // deck
    pt(i / S, 0.86, -1, a);
    pt((i + 1) / S, 0.86, -1, b);
    pt((i + 1) / S, 0.86, 1, c);
    pt(i / S, 0.86, 1, d);
    color.set(i % 2 ? "#6f5a40" : "#62503a");
    if (i < 12 || i > 14) { tri(a, c, b); tri(a, d, c); }
    for (const side of [-1, 1]) {
      pt(i / S, 1, side, a);
      pt((i + 1) / S, 1, side, b);
      m.beam(a.x, a.y, a.z, b.x, b.y, b.z, D * 0.075, "#3e2f22");
      if (i % 3 === 0) m.beam(a.x, a.y - D * 0.16, a.z, a.x, a.y + D * 0.05, a.z, D * 0.05, "#3e2f22");
    }
  }
}

function ship(out: Build, win: Build, x: number, y: number, z: number, yaw: number, heel: number, seed: number, eaves: number[]) {
  const R = rng(seed);
  const m = new Mesher(seed), glass = new Mesher(seed + 1);
  const L = 17, B = 2.9, D = 3.0;
  hull(m, L, B, D, seed);
  m.box(-L * 0.34, D * 0.86, 0, 3.6, 1.6, 3.4, "#5e4630");
  m.box(-L * 0.34, D * 0.86 + 1.6, 0, 4.0, 0.18, 3.8, "#3e2f22");
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) glass.box(-L * 0.34 - 1.0 + k, D * 0.86 + 0.55, s * 1.72, 0.5, 0.55, 0.05, "#000000", s > 0 ? 0 : Math.PI);
  glass.box(-L * 0.34 - 1.82, D * 0.86 + 0.5, 0, 1.6, 0.6, 0.05, "#000000", -Math.PI / 2);
  m.beam(L * 0.46, D * 1.2, 0, L * 0.72, D * 1.75, 0, 0.24, "#5e4630");
  const sail = new THREE.Color("#b5ab93"), v = new THREE.Vector3(), n = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
  const mast = (mx: number, h: number, broken: boolean) => {
    m.cyl(mx, D * 0.5, 0, 0.26, 0.14, h, "#6a5136", 8);
    if (broken) m.beam(mx, D * 0.5 + h, 0, mx + 1.6, D * 0.5 + h - 1.1, 1.1, 0.18, "#6a5136");
    for (const [hy, w] of [[h * 0.86, 3.0], [h * 0.46, 3.8]] as const) {
      const yy = D * 0.5 + hy;
      m.beam(mx + 0.2, yy, -w, mx + 0.2, yy, w, 0.14, "#4d3a27");
      // the sail, torn to strips
      const cols = 14, rows = 6, drop = h * 0.32;
      const at = (i: number, j: number, p: THREE.Vector3) => {
        const u = i / cols, t = j / rows;
        return p.set(mx + 0.35 + Math.sin(u * Math.PI) * t * 1.1, yy - 0.1 - drop * t - Math.sin(u * Math.PI) * t * 0.2, -w * 0.94 + u * w * 1.88);
      };
      const p = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
      for (let i = 0; i < cols; i++) {
        const len = broken ? 1 + R() * 3 : 2 + R() * 5;
        for (let j = 0; j < Math.min(rows, len); j++) {
          if (j > 0 && R() < 0.14) continue;
          at(i, j, p[0]);
          at(i + 1, j, p[1]);
          at(i + 1, j + 1, p[2]);
          at(i, j + 1, p[3]);
          n.crossVectors(e1.subVectors(p[1], p[0]), e2.subVectors(p[3], p[0])).normalize();
          const k = 0.75 + R() * 0.35;
          for (const q of [0, 1, 2, 0, 2, 3]) {
            v.copy(p[q]);
            m.pos.push(v.x, v.y, v.z);
            m.nor.push(n.x, n.y, n.z);
            m.colr.push(sail.r * k, sail.g * k, sail.b * k);
          }
        }
      }
    }
    for (const s of [-1, 1]) m.beam(mx, D * 0.5 + h * 0.95, 0, mx - 1.2, D * 1.05, s * B * 0.95, 0.05, "#2e261c");
    m.beam(mx, D * 0.5 + h, 0, L * 0.7, D * 1.7, 0, 0.05, "#2e261c");
  };
  mast(L * 0.14, 11.5, false);
  mast(-L * 0.14, 8.5, true);
  for (let k = 0; k < 40; k++) {
    const u = R() * 1.7 - 0.85, s = R() < 0.5 ? -1 : 1, len = 0.5 + R() * 1.6;
    const beam = B * Math.pow(1 - Math.pow(Math.abs(u), 2.3), 0.72);
    m.boxc((u * L) / 2, D + 0.34 * D * u * u - len / 2, s * (beam + 0.1), 0.08, len, 0.05, "#2f4a2a");
  }
  const mat = new THREE.Matrix4().makeRotationY(yaw).multiply(new THREE.Matrix4().makeRotationX(heel)).setPosition(x, y, z);
  out.add(m, mat);
  win.add(glass, mat, G_SHIP);
  const p = new THREE.Vector3();
  for (let k = 0; k < 20; k++) {
    const u = (k / 19) * 1.7 - 0.85, s = heel > 0 ? 1 : -1;
    p.set((u * L) / 2, D + 0.34 * D * u * u, s * (B * Math.pow(1 - Math.pow(Math.abs(u), 2.3), 0.72) + 0.1)).applyMatrix4(mat);
    eaves.push(p.x, p.y, p.z);
  }
}

/** A sea stack: rings of ragged points, flat-faced, from the sea floor to a broken crown. */
function crag(m: Mesher, x: number, z: number, top: number, r: number, R: () => number) {
  const SEG = 11, RINGS = 9;
  const lean = (R() - 0.5) * r * 0.5;
  const rings: THREE.Vector3[][] = [];
  for (let j = 0; j <= RINGS; j++) {
    const t = j / RINGS;
    const y = -22 + (top + 22) * t;
    const u = Math.max(0, y) / top;
    const rad = r * (1.15 - 0.55 * u - 0.45 * u * u * u);
    rings.push(Array.from({ length: SEG }, (_, i) => {
      const a = ((i + (j % 2) * 0.5) / SEG) * Math.PI * 2;
      const k = rad * (0.68 + R() * 0.55);
      return new THREE.Vector3(x + Math.cos(a) * k + lean * u, y + (R() - 0.5) * (top / RINGS) * 0.9, z + Math.sin(a) * k);
    }));
  }
  const crown = new THREE.Vector3(x + lean, top + r * 0.12, z);
  const n = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), color = new THREE.Color();
  const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
    n.crossVectors(e1.subVectors(b, a), e2.subVectors(c, a)).normalize();
    color.set("#171c27").multiplyScalar(0.75 + R() * 0.6);
    for (const v of [a, b, c]) {
      m.pos.push(v.x, v.y, v.z);
      m.nor.push(n.x, n.y, n.z);
      m.colr.push(color.r, color.g, color.b);
    }
  };
  for (let j = 0; j < RINGS; j++) {
    for (let i = 0; i < SEG; i++) {
      const k = (i + 1) % SEG;
      tri(rings[j][i], rings[j + 1][i], rings[j][k]);
      tri(rings[j][k], rings[j + 1][i], rings[j + 1][k]);
    }
  }
  for (let i = 0; i < SEG; i++) tri(rings[RINGS][i], crown, rings[RINGS][(i + 1) % SEG]);
}

function ground(out: Build, win: Build, world: World, low: boolean) {
  const R = rng(5);
  const m = new Mesher(5), glass = new Mesher(6);
  const h = (x: number, z: number) => world.heightAt(x, z);
  // the cobbled road down into the sea
  for (let z = 570; z < 621; z += 0.56) {
    for (let k = -3; k <= 3; k++) {
      if (Math.abs(k) === 3 && R() < 0.55) continue;
      const x = ROAD_X(z) + k * 0.56 + (R() - 0.5) * 0.16, zz = z + (R() - 0.5) * 0.18 + (k % 2) * 0.22;
      m.box(x, h(x, zz) - 0.1, zz, 0.42 + R() * 0.1, 0.17 + R() * 0.05, 0.42 + R() * 0.1, R() < 0.3 ? "#9a948a" : "#77726c", R() - 0.5, { jit: 0.12 });
    }
  }
  // drystone walls, broken in places
  const wall = (x0: number, z0: number, x1: number, z1: number) => {
    const len = Math.hypot(x1 - x0, z1 - z0), steps = Math.ceil(len / 0.55);
    for (let i = 0; i <= steps; i++) {
      if (R() < 0.09) continue;
      const t = i / steps, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t;
      const gy = h(x, z), high = R() < 0.12 ? 1 : 2;
      for (let r = 0; r < high; r++) m.box(x + (R() - 0.5) * 0.14, gy - 0.12 + r * 0.34, z + (R() - 0.5) * 0.14, 0.5 + R() * 0.2, 0.36, 0.44, R() < 0.5 ? "#6f6b64" : "#85807a", Math.atan2(x1 - x0, z1 - z0) + Math.PI / 2 + (R() - 0.5) * 0.3, { jit: 0.1 });
    }
  };
  wall(-45.2, 576, -47.6, 582);
  wall(-35.0, 575, -33.4, 582);
  wall(-45.0, 592, -46.6, 595);
  wall(-35.6, 594, -34.0, 596);
  wall(-44.4, 606, -46.0, 608);
  wall(-34.2, 607.5, -30.0, 608.5);
  wall(-58, 592, -64, 604);
  wall(-20, 593, -15, 604);
  // the slipway's posts and the broken jetty
  for (let i = 0; i < 9; i++) {
    const z = 571 + i * 2.15;
    for (const s of [-1, 1]) {
      const x = -63.0 + s * 0.85 + (R() - 0.5) * 0.2, gy = h(x, z);
      const top = i > 6 ? gy + 1.2 + R() : 0.75 + (R() - 0.5) * 0.2;
      m.cyl(x, gy - 0.5, z, 0.2, 0.16, top - gy + 0.5, "#4a3826", 7, 0, { jit: 0.1 });
      m.ball(x, top, z, 0.17, "#3a2c1e", 0.5, 0);
    }
    if (i < 7 && i !== 4) for (let k = 0; k < 4; k++) m.box(-63.0 + (R() - 0.5) * 0.15, 0.52, z + k * 0.52, 1.9, 0.1, 0.4, R() < 0.5 ? "#4a3926" : "#3b2e1f", (R() - 0.5) * 0.07, { jit: 0.1 });
  }
  // mooring posts beside where she stands
  for (const [x, z, t] of [[-35.6, 567.5, 1.15], [-33.8, 570.5, 0.8], [-44.6, 569.5, 0.9]] as const) {
    const gy = h(x, z);
    m.cyl(x, gy - 0.6, z, 0.24, 0.19, t + 0.6, "#4a3826", 8);
    m.torus(x, gy + t - 0.25, z, 0.25, 0.055, "#8a7a54", Math.PI / 2);
    m.torus(x, gy + t - 0.36, z, 0.26, 0.055, "#8a7a54", Math.PI / 2 + 0.1);
  }
  const barrel = (x: number, z: number, lean: number) => {
    const gy = h(x, z);
    m.cyl(x, gy - 0.05, z, 0.34, 0.42, 0.45, "#6b4c2e", 10, 0, { rz: lean });
    m.cyl(x - Math.sin(lean) * 0.45, gy - 0.05 + Math.cos(lean) * 0.45, z, 0.42, 0.33, 0.45, "#6b4c2e", 10, 0, { rz: lean });
    m.torus(x - Math.sin(lean) * 0.45, gy - 0.05 + Math.cos(lean) * 0.45, z, 0.43, 0.035, "#2e2a26", Math.PI / 2, 0, lean);
  };
  const crate = (x: number, z: number, s: number) => {
    const ry = R() * 3, gy = h(x, z) - 0.08;
    m.box(x, gy, z, s, s, s, "#8a6a45", ry);
    for (const dy of [0.02, s - 0.08]) m.box(x, gy + dy, z, s + 0.07, 0.07, s + 0.07, "#5e4630", ry);
  };
  barrel(-46.4, 589.5, 0);
  barrel(-45.7, 590.3, 1.45);
  barrel(-33.0, 593.5, 0.1);
  barrel(-47.8, 606, 1.5);
  crate(-33.6, 580.6, 0.8);
  crate(-33.0, 581.4, 0.55);
  crate(-45.5, 602.5, 0.9);
  crate(-31.5, 608.5, 0.7);
  for (let i = 0; i < 7; i++) {
    const x = -35.4 + (R() - 0.5) * 2.4, z = 584 + R() * 3, gy = h(x, z);
    for (let k = 0; k < 3; k++) m.torus(x, gy + 0.2, z + (k - 1) * 0.28, 0.28, 0.022, "#7a6644", 0, 0, 0, 10, 4);
    for (let k = 0; k < 4; k++) m.boxc(x + Math.cos(k * 1.57) * 0.27, gy + 0.2 + Math.sin(k * 1.57) * 0.27, z, 0.03, 0.03, 0.6, "#5e4630");
  }
  // the well, and an anchor nobody came back for
  {
    const x = -34.6, z = 602.5, gy = h(x, z);
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      m.box(x + Math.cos(a) * 0.95, gy - 0.2, z + Math.sin(a) * 0.95, 0.52, 1.05, 0.3, k % 2 ? "#77726c" : "#8a857c", -a + Math.PI / 2);
    }
    for (const s of [-1, 1]) m.box(x + s * 0.95, gy + 0.8, z, 0.14, 1.5, 0.14, "#4a3826");
    m.box(x, gy + 2.2, z, 2.2, 0.12, 0.14, "#4a3826");
    m.prism(x, gy + 2.3, z, 2.6, 0.7, 1.6, "#3d4a5c");
    const ax = -46.5, az = 596.5, ay = h(ax, az);
    m.beam(ax, ay, az, ax + 0.6, ay + 2.0, az + 0.5, 0.2, "#33302c");
    m.torus(ax + 0.66, ay + 2.2, az + 0.55, 0.24, 0.06, "#33302c", 0, 0.7);
    m.beam(ax + 0.45 - 0.7, ay + 1.5, az + 0.4 + 0.35, ax + 0.45 + 0.7, ay + 1.5, az + 0.4 - 0.35, 0.13, "#33302c");
    m.beam(ax, ay + 0.05, az, ax - 0.9, ay + 0.6, az + 0.5, 0.16, "#33302c");
    m.beam(ax, ay + 0.05, az, ax + 0.9, ay + 0.6, az - 0.5, 0.16, "#33302c");
  }
  // street lamps
  for (const z of [590.5, 594.5, 611]) {
    const x = ROAD_X(z) + (z === 594.5 ? -2.3 : 2.3), gy = h(x, z);
    m.cyl(x, gy - 0.3, z, 0.17, 0.11, 2.9, "#2c2a28", 7);
    m.box(x, gy + 2.55, z, 0.6, 0.08, 0.6, "#2c2a28");
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box(x + sx * 0.2, gy + 2.6, z + sz * 0.2, 0.05, 0.55, 0.05, "#2c2a28");
    m.cone(x, gy + 3.15, z, 0.42, 0.32, "#2c2a28", 4, Math.PI / 4);
    glass.box(x, gy + 2.63, z, 0.34, 0.48, 0.34, "#000000");
  }
  // a whale that sank here long before the village did
  {
    const bone = "#cfc6ac";
    const at = (t: number) => ({ x: 1 - t * 20 + Math.sin(t * 2.6) * 3.2, z: 581 + t * 12 });
    for (let i = 0; i <= 26; i++) {
      const t = i / 26, p = at(t), q = at(t + 0.02);
      const s = 0.85 * (1 - Math.pow(Math.abs(t - 0.3) / 0.72, 2)) + 0.18;
      const gy = h(p.x, p.z) + s * 0.35;
      m.ball(p.x, gy, p.z, s, bone, 0.8, 1, 0, { jit: 0.08 });
      m.boxc(p.x, gy + s * 0.9, p.z, s * 0.35, s * 1.1, s * 0.35, bone, 0, { rx: -0.25 });
      if (i < 4 || i > 17 || i % 2) continue;
      // a pair of ribs, arched up and in
      let dx = q.z - p.z, dz = p.x - q.x;
      const l = Math.hypot(dx, dz);
      dx /= l;
      dz /= l;
      const rise = 6.6 * Math.sin(((i - 2) / 18) * Math.PI), wide = rise * 0.62;
      for (const side of [-1, 1]) {
        if (R() < 0.12) continue;
        let ax = p.x, ay = gy, az = p.z;
        for (let k = 1; k <= 6; k++) {
          const a = (k / 6) * 2.55;
          const o = Math.sin(a) * wide * side;
          const bx = p.x + dx * o + k * 0.07, by = gy + (1 - Math.cos(a)) * rise * 0.55, bz = p.z + dz * o;
          m.beam(ax, ay, az, bx, by, bz, 0.48 - k * 0.055, bone);
          ax = bx;
          ay = by;
          az = bz;
        }
      }
    }
    // the skull, jaws apart
    const p = at(0), gy = h(p.x + 2.2, p.z - 1.2);
    m.ball(p.x + 1.1, gy + 0.7, p.z - 0.6, 1.35, bone, 0.75, 1, 0.5, { jit: 0.08 });
    for (const s of [-1, 1]) {
      m.beam(p.x + 1.6, gy + 0.9, p.z - 0.9 + s * 0.5, p.x + 5.6, gy + 0.55, p.z - 2.6 + s * 0.15, 0.42, bone);
      m.beam(p.x + 1.4, gy + 0.3, p.z - 0.6 + s * 0.9, p.x + 5.2, gy + 0.05, p.z - 2.4 + s * 0.5, 0.3, bone);
      m.ball(p.x + 1.5, gy + 1.05, p.z - 0.7 + s * 0.95, 0.36, "#22201c", 1, 0);
    }
  }
  // boulders and a hauled-up skiff on the beach, to stand in front of everything else
  for (const [x, z, r] of [[-27, 559, 1.5], [-25.4, 560.6, 0.8], [-31, 553, 0.7], [-55, 557, 1.2], [-20, 566, 1.9], [-17.6, 564, 1.0], [-61, 563, 1.6]] as const) {
    // a few lumps to a boulder, so it breaks up like rock and not like an egg
    for (let k = 0; k < 4; k++) {
      const o = k ? r * 0.75 : 0, a = k * 2.3 + x;
      m.ball(x + Math.cos(a) * o, h(x, z) + r * (k ? 0.05 : 0.18), z + Math.sin(a) * o, r * (k ? 0.35 + R() * 0.3 : 0.8), k % 2 ? "#2c2a26" : "#38342e", 0.6 + R() * 0.3, 0, R() * 6, { jit: 0.14 });
    }
  }
  {
    const skiff = new Mesher(52);
    hull(skiff, 4.4, 1.0, 0.8, 52);
    for (const x of [-1, 0.6]) skiff.box(x, 0.48, 0, 0.3, 0.07, 1.6, "#8a6a45");
    out.add(skiff, new THREE.Matrix4().makeRotationY(-0.9).multiply(new THREE.Matrix4().makeRotationX(-0.42)).setPosition(-30.5, h(-30.5, 561) - 0.1, 561));
  }
  // and up the beach: pebbles, shells, wrack along the old tide line
  for (let i = 0; i < (low ? 140 : 700); i++) {
    const x = -80 + R() * 80, z = 548 + R() * R() * 22;
    if (Math.hypot(x + 40, z - 566) < 1.6) continue;
    const gy = h(x, z), k = R();
    if (k < 0.5) m.ball(x, gy, z, 0.05 + R() * R() * 0.3, R() < 0.5 ? "#4d524e" : "#6a6558", 0.55, 0, R() * 6, { jit: 0.14 });
    else if (k < 0.72) m.ball(x, gy + 0.01, z, 0.04 + R() * 0.06, "#d8cbb4", 0.45, 0);
    else m.boxc(x, gy + 0.03, z, 0.05 + R() * 0.04, 0.04, 0.25 + R() * 0.6, R() < 0.6 ? "#2c3f24" : "#5a4530", R() * 3, { ao: 0 });
  }
  // what the sea left lying about: stones, weed, shells, stars
  for (let i = 0; i < (low ? 280 : 1500); i++) {
    const x = -150 + R() * 222, z = 569 + R() * 72;
    if (Math.abs(x - ROAD_X(z)) < 2.4) continue;
    const gy = h(x, z), k = R();
    if (k < 0.34) m.ball(x, gy, z, 0.12 + R() * R() * 0.8, R() < 0.5 ? "#4d524e" : "#5f5c52", 0.5 + R() * 0.3, 0, R() * 6, { jit: 0.12 });
    else if (k < 0.86) {
      for (let j = 0; j < (low ? 3 : 5); j++) {
        const lx = x + (R() - 0.5) * 0.7, lz = z + (R() - 0.5) * 0.7, len = 0.25 + R() * 0.75;
        m.boxc(lx, gy + len * 0.28, lz, 0.07, len, 0.03, R() < 0.5 ? "#2c4f2b" : "#4a5a26", R() * 3, { rx: (R() - 0.5) * 2.2, rz: (R() - 0.5) * 2.2, ao: 0 });
      }
    } else if (k < 0.93) {
      const c = R() < 0.5 ? "#c4643c" : "#b8505a";
      for (let j = 0; j < 5; j++) {
        const a = (j / 5) * Math.PI * 2;
        m.box(x + Math.cos(a) * 0.14, gy + 0.01, z + Math.sin(a) * 0.14, 0.07, 0.05, 0.28, c, -a + Math.PI / 2, { ao: 0 });
      }
    } else m.ball(x, gy + 0.03, z, 0.09 + R() * 0.07, "#d8cbb4", 0.45, 0);
  }
  // rocks standing far out, to measure the sea against
  for (const [x, z, top, r] of [[-190, 742, 26, 11], [-176, 752, 12, 8], [92, 718, 19, 9], [104, 705, 8, 6], [-262, 652, 15, 9], [-128, 792, 34, 13], [150, 640, 11, 7]] as const) {
    crag(m, x, z, top, r, R);
    crag(m, x + r * (R() - 0.5) * 2.2, z + r * (R() - 0.5) * 2, top * (0.25 + R() * 0.35), r * 0.65, R);
  }
  out.add(m);
  win.add(glass, undefined, G_STREET);
}

// ---------------------------------------------------------------------------------------------------------------------

interface Person {
  group: THREE.Group;
  arm: THREE.Group;
  glow: THREE.Sprite;
  lamp: THREE.Vector3; // lantern, world
  home: THREE.Vector3; // in the doorway
  out: THREE.Vector3; // where they come to stand
  k: number; // 0 indoors .. 1 out
  geos: THREE.BufferGeometry[];
}

export interface Village {
  group: THREE.Group;
  events: VillageEvent[];
  /** x, y, z triples along the edges water pours from. */
  eaves: Float32Array;
  lampsOn: number;
  total: number;
  woman: THREE.Vector3;
  update(dt: number, moon: MoonState, wet: WetField, time: number): void;
  dispose(): void;
}

export function createVillage(world: World, look: Look, moon: MoonUniforms, low: boolean): Village {
  const out = new Build(), win = new Build();
  const eaves: number[] = [];
  const gy = HOUSES.map((h) => {
    let low = 1e9;
    for (const sx of [-1, 0, 1]) for (const sz of [-1, 0, 1]) low = Math.min(low, world.heightAt(h.x + sx * 2.4, h.z + sz * 3));
    return low + 0.15;
  });
  HOUSES.forEach((h, i) => house(out, win, h, i, gy[i], eaves));
  const towerY = world.heightAt(TOWER.x, TOWER.z);
  tower(out, win, towerY, eaves);
  ground(out, win, world, low);
  ship(out, win, -73, world.heightAt(-73, 612) - 0.4, 612, -1.1, 0.62, 911, eaves);
  ship(out, win, -9, world.heightAt(-9, 624) - 0.5, 624, -2.15, -0.72, 312, eaves);
  {
    const m = new Mesher(14);
    hull(m, 5.2, 1.15, 0.95, 14);
    for (const x of [-1.2, 0.3, 1.5]) m.box(x, 0.55, 0, 0.36, 0.08, 1.9, "#8a6a45");
    m.beam(-0.4, 0.75, 0.4, 2.2, 0.5, 1.7, 0.09, "#a98557");
    out.add(m, new THREE.Matrix4().makeRotationY(0.7).multiply(new THREE.Matrix4().makeRotationX(0.3)).setPosition(-33.2, world.heightAt(-33.2, 576.5) - 0.12, 576.5));
  }

  // one mesh: solids then windows
  for (const k of ["pos", "nor", "col", "lit"] as const) for (let i = 0; i < win[k].length; i++) out[k].push(win[k][i]);
  const uOn = { value: new Array<number>(LAMP_N).fill(0) };
  const material = new THREE.ShaderMaterial({
    name: "hm-moonvillage", vertexShader: VERT, fragmentShader: frag(look.glsl), side: THREE.DoubleSide,
    uniforms: { ...look.uniforms, ...moon, uOn },
    defines: low ? { MOON_LOW: 1 } : {},
  });
  const group = new THREE.Group();
  group.name = "landmarks";
  const geo = out.geometry();
  const mesh = new THREE.Mesh(geo, material);
  mesh.userData.hmNoShadow = true;
  group.add(mesh);
  for (let i = 0; i < HOUSES.length; i++) {
    const h = HOUSES[i];
    const half = Math.max(h.w, h.d) / 2;
    const halfZ = Math.min(h.w, h.d) / 2;
    const side = Math.abs(Math.sin(h.yaw)) > 0.7;
    const hx = side ? halfZ : half, hz = side ? half : halfZ;
    moon.uBoxes.value[i].set(h.x, h.z, hx, hz);
    moon.uBoxTops.value[i] = gy[i] + h.wall + h.roof * 0.6;
    world.addBox({ minX: h.x - hx, maxX: h.x + hx, minZ: h.z - hz, maxZ: h.z + hz, minY: gy[i] - 1, maxY: gy[i] + h.wall + h.roof, tag: "solid", owner: "moon" });
  }
  moon.uBoxes.value[6].set(TOWER.x, TOWER.z, 2.1, 2.1);
  moon.uBoxTops.value[6] = towerY + 11 + LIFT;
  world.addBox({ minX: TOWER.x - 2.2, maxX: TOWER.x + 2.2, minZ: TOWER.z - 2.2, maxZ: TOWER.z + 2.2, minY: towerY - 2, maxY: towerY + 11 + LIFT, tag: "solid", owner: "moon" });
  moon.uBoxes.value[7].set(-73, 612, 4.5, 6.5);
  moon.uBoxTops.value[7] = world.heightAt(-73, 612) + 3;
  moon.uBoxes.value[8].set(-9, 624, 5.5, 5);
  moon.uBoxTops.value[8] = world.heightAt(-9, 624) + 3;

  // the bell
  const bellPivot = new THREE.Group();
  bellPivot.position.set(TOWER.x, towerY + 11.0 + LIFT, TOWER.z);
  const bellMesher = new Mesher(90);
  const profile: [number, number][] = [[0.95, -1.75], [0.8, -1.55], [0.62, -1.15], [0.52, -0.7], [0.42, -0.45], [0.18, -0.34]];
  for (let i = 0; i < profile.length - 1; i++) bellMesher.cyl(0, profile[i][1], 0, profile[i][0], profile[i + 1][0], profile[i + 1][1] - profile[i][1], "#b08a3c", 14, 0, { ao: 0 });
  bellMesher.box(0, -0.34, 0, 0.3, 0.3, 0.3, "#4a3826");
  bellMesher.box(0, -0.1, 0, 2.9, 0.22, 0.26, "#4a3826");
  bellMesher.ball(0, -1.82, 0, 0.17, "#6a5024");
  const bellBuild = new Build();
  bellBuild.add(bellMesher);
  const bellGeo = bellBuild.geometry();
  const bell = new THREE.Mesh(bellGeo, material);
  bell.userData.hmNoShadow = true;
  bellPivot.add(bell);
  group.add(bellPivot);

  // water off the eaves: a curtain under each side of each roof, the tower's skirt, the wrecks' rails
  const lines: PourLine[] = [];
  const line = (at: number, n: number, g: number, cx: number, cz: number, straight: boolean, loop = false) => {
    const points: THREE.Vector3[] = [];
    for (let k = 0; k < n + (loop ? 1 : 0); k++) points.push(new THREE.Vector3().fromArray(eaves, (at + (k % n)) * 3));
    const mid = points[points.length >> 1];
    const away = points.map((p) => {
      const q = straight ? mid : p;
      return new THREE.Vector3(q.x - cx, 0, q.z - cz).normalize();
    });
    lines.push({ points, out: away, group: g });
  };
  HOUSES.forEach((h, i) => {
    line(i * 18, 9, i, h.x, h.z, true);
    line(i * 18 + 9, 9, i, h.x, h.z, true);
  });
  line(108, 24, 6, TOWER.x, TOWER.z, false, true);
  line(132, 20, 7, -73, 612, false);
  line(152, 20, 8, -9, 624, false);
  const pourTime = { value: 0 };
  const pour = createPour(lines, (x, z) => world.heightAt(x, z), moon, pourTime);
  group.add(pour.mesh);
  /** Height of each group's eave: under it, nothing pours. */
  const eaveY = [...HOUSES.map((h, i) => gy[i] + h.wall - 0.2), towerY + 11.2 + LIFT, world.heightAt(-73, 612) + 2, world.heightAt(-9, 624) + 2];
  const sunk = eaveY.map(() => true);
  let gave = false;

  // lamp light: one point per group, and a soft halo on each
  const lampAt = [
    ...HOUSES.map((h, i) => new THREE.Vector3(h.x + Math.sin(h.yaw) * (h.d / 2 + 0.7), gy[i] + 1.7, h.z + Math.cos(h.yaw) * (h.d / 2 + 0.7))),
    new THREE.Vector3(TOWER.x, towerY + 9.6 + LIFT, TOWER.z - 2.6),
    new THREE.Vector3(ROAD_X(594.5) - 2.3, world.heightAt(ROAD_X(594.5) - 2.3, 594.5) + 2.9, 594.5),
    new THREE.Vector3(-73, world.heightAt(-73, 612) + 3.6, 608),
  ];
  const tex = glowTexture();
  const halos: THREE.Sprite[] = [];
  const addHalo = (p: THREE.Vector3, size: number, group_: number) => {
    const s = haloSprite(tex, "#ff9a3c", size);
    s.position.copy(p);
    s.userData.group = group_;
    s.userData.size = size;
    s.userData.hmNoShadow = true;
    group.add(s);
    halos.push(s);
  };
  lampAt.forEach((p, i) => addHalo(p, i === G_TOWER ? 5 : 3.2, i));
  for (const z of [590.5, 611]) addHalo(new THREE.Vector3(ROAD_X(z) + 2.3, world.heightAt(ROAD_X(z) + 2.3, z) + 2.9, z), 2.4, G_STREET);

  // people: the old woman on her balcony, two neighbours at their doors
  const look2 = look.toon({ color: "#ffffff", vertexColors: true, rim: 0.7 });
  const person = (cloak: string, shawl: string, home: THREE.Vector3, stand: THREE.Vector3, small: boolean): Person => {
    const m = new Mesher(cloak.length + (small ? 3 : 9));
    m.cyl(0, 0, 0, 0.36, 0.2, 0.95, cloak, 9);
    m.ball(0, 1.02, 0, 0.25, shawl, 0.8, 1);
    m.ball(0, 1.33, 0.02, 0.17, "#d9a98a", 1.05, 1);
    m.ball(0, 1.43, -0.04, 0.19, small ? "#d8d4cc" : "#4a3424", 0.75, 1);
    if (small) m.ball(0, 1.52, -0.13, 0.1, "#d8d4cc", 1, 1);
    m.beam(-0.2, 1.05, 0, -0.34, 0.68, 0.1, 0.11, shawl);
    const a = new Mesher(2);
    a.beam(0, 0, 0, 0.12, -0.04, 0.45, 0.11, shawl);
    a.ball(0.13, -0.04, 0.48, 0.07, "#d9a98a", 1, 0);
    a.box(0.13, -0.36, 0.5, 0.18, 0.24, 0.18, "#2c2a28");
    const flame = new Mesher(3);
    flame.ball(0.13, -0.24, 0.5, 0.1, "#ffffff", 1.2, 1);
    const g = new THREE.Group(), arm = new THREE.Group();
    arm.position.set(0.22, 1.04, 0.02);
    const body = m.build(look, look2), armMesh = a.build(look, look2);
    const fire = flame.build(look, look.toon({ color: "#ffb45a", emissive: "#ff9a3c", emissiveIntensity: 1.8, rim: 0 }), "flame");
    arm.add(armMesh, fire);
    g.add(body, arm);
    const glow = haloSprite(tex, "#ffa94d", 1.7);
    glow.position.set(0.13, -0.24, 0.5);
    arm.add(glow);
    for (const o of [body, armMesh, fire, glow]) o.userData.hmNoShadow = true;
    g.position.copy(home);
    g.visible = false;
    group.add(g);
    return { group: g, arm, glow, lamp: new THREE.Vector3(), home, out: stand, k: 0, geos: [body.geometry, armMesh.geometry, fire.geometry] };
  };
  // her balcony, on the gable end that faces the shore
  const hw1 = HOUSES[1];
  const toShore = new THREE.Vector3(-Math.cos(hw1.yaw), 0, Math.sin(hw1.yaw));
  if (toShore.z > 0) toShore.negate();
  const balc = new THREE.Vector3(hw1.x + toShore.x * (hw1.w / 2 + 0.55), gy[1] + 2.25, hw1.z + toShore.z * (hw1.w / 2 + 0.55));
  {
    const m = new Mesher(31);
    const yaw = Math.atan2(toShore.x, toShore.z);
    m.box(0, -0.16, 0, 2.3, 0.16, 1.15, "#6d5334");
    for (let k = -3; k <= 3; k++) m.box(k * 0.36, 0, 0.52, 0.07, 0.72, 0.07, "#5a452d");
    m.box(0, 0.7, 0.52, 2.35, 0.09, 0.11, "#7a5c3a");
    for (const s of [-1, 1]) {
      m.box(s * 1.12, 0, 0.1, 0.09, 0.78, 0.95, "#5a452d");
      m.beam(s * 0.9, -0.1, 0.45, s * 0.9, -0.95, -0.5, 0.13, "#4a3826");
    }
    m.box(0, 0, -0.52, 0.85, 1.6, 0.12, "#3c2618");
    const b = new Build();
    b.add(m, new THREE.Matrix4().makeRotationY(yaw).setPosition(balc));
    const g2 = b.geometry();
    const balcony = new THREE.Mesh(g2, material);
    balcony.userData.hmNoShadow = true;
    group.add(balcony);
  }
  const doorOf = (i: number, outBy: number) => {
    const h = HOUSES[i];
    const lx = -h.w * 0.18, lz = h.d / 2 + outBy;
    const x = h.x + lx * Math.cos(h.yaw) + lz * Math.sin(h.yaw), z = h.z - lx * Math.sin(h.yaw) + lz * Math.cos(h.yaw);
    return new THREE.Vector3(x, Math.max(world.heightAt(x, z), gy[i] - 0.05), z);
  };
  const people = [
    person("#5a3a5e", "#a8494a", balc.clone().addScaledVector(toShore, -0.5), balc.clone().addScaledVector(toShore, 0.18), true),
    person("#2f5a62", "#c99a4a", doorOf(2, -0.2), doorOf(2, 1.6), false),
    person("#6b5a3a", "#7a8a5a", doorOf(5, -0.2), doorOf(5, 1.6), false),
  ];
  const personHouse = [1, 2, 5];
  const roof = new THREE.Vector3(hw1.x + toShore.x * 2.2, gy[1] + hw1.wall + hw1.roof + 0.05, hw1.z + toShore.z * 2.2);
  const woman = people[0].group.position;

  const houseAt = [...HOUSES.map((h, i) => ({ x: h.x, z: h.z, y: gy[i] })), { x: TOWER.x, z: TOWER.z, y: towerY }];
  const dry = new Array<boolean>(7).fill(false);
  const dryT = new Array<number>(7).fill(0);
  const lit = new Array<boolean>(LAMP_N).fill(false);
  const delay = [0.5, 1.5, 1.0, 1.3, 1.6, 1.9, 0.7];
  let everDry = false, finale = false, strikes = 0, bellT = 0, bellA = 0, bellV = 0, shoutT = 0, flooded = true, cheered = false;

  const api: Village = {
    group,
    events: [],
    eaves: Float32Array.from(eaves),
    lampsOn: 0,
    total: 7,
    woman,
    update(dt, m, wet, time) {
      const ev = api.events;
      ev.length = 0;
      let count = 0, drowned = 0;
      for (let i = 0; i < 7; i++) {
        const h = houseAt[i];
        const level = seaLevel(h.x, h.z, m.wx, m.wz);
        const was = dry[i];
        if (!was && level < h.y + 0.75) dry[i] = true;
        else if (was && level > h.y + 2.0) dry[i] = false;
        if (was !== dry[i] && !dry[i]) ev.push({ type: "splashdown", pos: lampAt[i] });
        dryT[i] = dry[i] ? dryT[i] + dt : 0;
        const on = dry[i] && dryT[i] > delay[i];
        if (on !== lit[i]) {
          lit[i] = on;
          ev.push({ type: "lamp", on, pos: lampAt[i], n: count });
        }
        if (lit[i]) count++;
        if (!dry[i]) drowned++;
      }
      // ---- the pouring: full as each roof comes up (or the sea lets go), thinning to threads after
      pourTime.value = time;
      const torn = tide.broke && !gave;
      gave = tide.broke;
      for (let i = 0; i < eaveY.length; i++) {
        const x = lines.find((l) => l.group === i)!.points[0];
        const under = seaLevel(x.x, x.z, m.wx, m.wz) > eaveY[i] - 0.1;
        if (under) pour.strength[i] = 0;
        else if (sunk[i] || torn) pour.strength[i] = i === G_TOWER ? 0.55 : 1;
        else if (pour.strength[i] > 0) pour.strength[i] = 0.16 + (pour.strength[i] - 0.16) * Math.exp(-dt / (i === G_TOWER ? 3 : 6));
        sunk[i] = under;
      }
      lit[G_STREET] = dry[0] && dry[2] && dryT[2] > 0.3;
      lit[G_SHIP] = seaLevel(-73, 612, m.wx, m.wz) < world.heightAt(-73, 612) + 1 && count >= 4;
      for (let i = 0; i < LAMP_N; i++) {
        // lamps catch slowly and go out fast
        const v = uOn.value[i];
        uOn.value[i] = lit[i] ? Math.min(1, v + dt * (v < 0.35 ? 0.7 : 2.6)) : Math.max(0, v - dt * 5);
        const p = lampAt[i];
        if (p) moon.uLamps.value[i].set(p.x, p.y, p.z, uOn.value[i] * (0.93 + 0.07 * Math.sin(time * 9 + i * 1.7)) * (i === G_TOWER ? 1.4 : 1) * (1 + moon.uSwell.value * 0.35));
      }
      for (const s of halos) {
        const on = uOn.value[s.userData.group as number];
        s.visible = on > 0.02;
        (s.material as THREE.SpriteMaterial).opacity = on * 0.62;
        s.scale.setScalar((s.userData.size as number) * (0.7 + 0.3 * on) * (1 + moon.uSwell.value * 0.25));
      }
      api.lampsOn = count;

      if (dry[6] && !everDry) {
        everDry = true;
        ev.push({ type: "gulls", pos: bellPivot.position });
      }
      if (dry[6] && dryT[6] < dt * 1.5) strikes = 6;
      if (finale && count === 7 && strikes === 0 && moon.uSwell.value < 0.5) strikes = 5;
      bellT -= dt;
      if (strikes > 0 && bellT <= 0 && dryT[6] > 0.5) {
        strikes--;
        bellT = 2.3;
        bellV += bellA >= 0 ? -2.1 : 2.1;
        ev.push({ type: "bell", pos: bellPivot.position, strength: 0.6 + strikes * 0.07 });
      }
      // water dragging at the bell rocks it too
      bellV += (-bellA * 7.5 - bellV * 0.45) * dt;
      bellA += bellV * dt;
      bellPivot.rotation.x = bellA * 0.55;

      // people come out when their own house is dry and lit
      for (let i = 0; i < people.length; i++) {
        const p = people[i], hi = personHouse[i];
        const want = lit[hi] && dryT[hi] > delay[hi] + 1.2 ? 1 : 0;
        p.k += Math.max(-dt * 1.4, Math.min(dt * 0.75, want - p.k));
        const flood = i === 0 && flooded;
        p.group.visible = p.k > 0.02 || flood;
        // up on the ridge while the sea has her floor, higher still if it wants the roof too
        if (flood) p.group.position.set(roof.x, Math.max(roof.y, seaLevel(roof.x, roof.z, m.wx, m.wz) - 0.5), roof.z);
        else p.group.position.lerpVectors(p.home, p.out, p.k);
        if (p.k > 0.02 && p.k < 0.98) p.group.position.y += Math.abs(Math.sin(p.k * 14)) * 0.05;
        // watch the moon
        p.group.rotation.y = Math.atan2(m.x - p.group.position.x, m.z - p.group.position.z);
        const lift = moon.uSwell.value;
        const wave = i === 0 && flood ? Math.sin(time * 11) * 0.35 : Math.sin(time * 3.2 + i * 2) * 0.12 * (1 + lift * 2);
        p.arm.rotation.set(-0.35 - lift * 0.9 - (flood ? 1.3 : 0) - wave, 0, wave * 0.6);
        (p.glow.material as THREE.SpriteMaterial).opacity = 0.75;
      }
      if (people[0].k > 0.95 && !cheered) {
        cheered = true;
        ev.push({ type: "cheer", pos: woman });
      }
      // and if the sea comes back over her floor, she says so
      shoutT -= dt;
      if (cheered && !flooded && seaLevel(hw1.x, hw1.z, m.wx, m.wz) > gy[1] + 1.4) {
        flooded = true;
        if (shoutT <= 0) {
          shoutT = 9;
          ev.push({ type: "shout", pos: woman, text: "Oi! My floor!" });
        }
      }
      if (dry[1]) flooded = false;
      if (!cheered) flooded = false;

      if (count === 7 && !finale) {
        finale = true;
        strikes = 7;
        ev.push({ type: "finale" });
      }
      const target = finale && count >= 6 ? 1 : 0;
      moon.uSwell.value += Math.max(-dt * 0.7, Math.min(dt * 0.3, target - moon.uSwell.value));
      if (count < 3) finale = false;
      void drowned;
      void wet;
    },
    dispose() {
      pour.dispose();
      geo.dispose();
      bellGeo.dispose();
      material.dispose();
      tex.dispose();
      for (const s of halos) s.material.dispose();
      for (const p of people) {
        for (const g of p.geos) g.dispose();
        p.glow.material.dispose();
      }
      group.traverse((o) => {
        const me = o as THREE.Mesh;
        if (me.isMesh) me.geometry.dispose();
      });
    },
  };
  return api;
}

export const VILLAGE_CENTRE = VILLAGE;
