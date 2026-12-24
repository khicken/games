import * as THREE from "three";
import { SEA, SEA_GLSL, WET } from "./moon-sim";
import { mulberry32 } from "./world-noise";

// Moon prototype: what every shader in the night shares (uniforms, the sky as a function, the wet memory, lamp light)
// and the one noise texture they read (r: foam lace, g: soft noise, b: fine noise, a: medium noise).

export const LAMP_N = 10;
export const BOX_N = 10;

export function makeNoiseTexture(): THREE.DataTexture {
  const S = 256;
  const rnd = mulberry32(91);
  const data = new Uint8Array(S * S * 4);
  const value = (period: number) => {
    const g = new Float32Array(period * period);
    for (let i = 0; i < g.length; i++) g[i] = rnd();
    return (x: number, y: number) => {
      const fx = (x / S) * period, fy = (y / S) * period;
      const ix = Math.floor(fx), iy = Math.floor(fy);
      const u = (fx - ix) * (fx - ix) * (3 - 2 * (fx - ix)), v = (fy - iy) * (fy - iy) * (3 - 2 * (fy - iy));
      const at = (a: number, b: number) => g[((b + period) % period) * period + ((a + period) % period)];
      const t = at(ix, iy) + (at(ix + 1, iy) - at(ix, iy)) * u;
      const b = at(ix, iy + 1) + (at(ix + 1, iy + 1) - at(ix, iy + 1)) * u;
      return t + (b - t) * v;
    };
  };
  // cell walls of a jittered grid: the lace that foam makes
  const C = 14;
  const pts = new Float32Array(C * C * 2);
  for (let i = 0; i < pts.length; i++) pts[i] = rnd();
  const warpX = value(16), warpY = value(16);
  const lace = (x: number, y: number) => {
    const px = (x / S) * C + (warpX(x, y) - 0.5) * 0.9, py = (y / S) * C + (warpY(x, y) - 0.5) * 0.9;
    const cx = Math.floor(px), cy = Math.floor(py);
    let d1 = 9, d2 = 9;
    for (let j = -1; j <= 1; j++) {
      for (let i = -1; i <= 1; i++) {
        const k = (((cy + j + C) % C) * C + ((cx + i + C) % C)) * 2;
        const d = Math.hypot(cx + i + pts[k] - px, cy + j + pts[k + 1] - py);
        if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
      }
    }
    return Math.max(0, 1 - (d2 - d1) * 2.4);
  };
  const soft = [value(8), value(16), value(32)];
  const fine = [value(64), value(128)];
  const mid = [value(24), value(48), value(96)];
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const k = (y * S + x) * 4;
      data[k] = Math.round(lace(x, y) * 255);
      data[k + 1] = Math.round((soft[0](x, y) * 0.55 + soft[1](x, y) * 0.3 + soft[2](x, y) * 0.15) * 255);
      data[k + 2] = Math.round((fine[0](x, y) * 0.6 + fine[1](x, y) * 0.4) * 255);
      data[k + 3] = Math.round((mid[0](x, y) * 0.55 + mid[1](x, y) * 0.3 + mid[2](x, y) * 0.15) * 255);
    }
  }
  const t = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

export function createMoonUniforms() {
  const wetData = new Uint16Array(WET.nx * WET.nz);
  const wet = new THREE.DataTexture(wetData, WET.nx, WET.nz, THREE.RedFormat, THREE.HalfFloatType);
  wet.magFilter = wet.minFilter = THREE.LinearFilter;
  wet.generateMipmaps = false;
  wet.needsUpdate = true;
  const lampMap = new THREE.DataTexture(new Uint8Array(LAMP_MAP.n * LAMP_MAP.n), LAMP_MAP.n, LAMP_MAP.n, THREE.RedFormat);
  lampMap.magFilter = lampMap.minFilter = THREE.LinearFilter;
  lampMap.needsUpdate = true;
  return {
    uMoonW: { value: new THREE.Vector4() },
    uSeaR: { value: new THREE.Vector2(SEA.r0, SEA.r1) },
    uLampMap: { value: lampMap },
    uStrain: { value: 0 }, // 0..1 how near the sea is to tearing away from the village
    uBreak: { value: 99 }, // seconds since it did
    uMoonPos: { value: new THREE.Vector3(0, 50, 680) },
    uFlow: { value: 0 }, // distance the water has run, m
    uWet: { value: wet },
    uNoise: { value: makeNoiseTexture() },
    uLamps: { value: Array.from({ length: LAMP_N }, () => new THREE.Vector4(0, -99, 0, 0)) },
    uBoxes: { value: Array.from({ length: BOX_N }, () => new THREE.Vector4(0, 0, 0, 0)) }, // x, z, half x, half z
    uBoxTops: { value: new Array<number>(BOX_N).fill(-99) },
    uSwell: { value: 0 }, // 0..1 the final answer of the village
  };
}

export type MoonUniforms = ReturnType<typeof createMoonUniforms>;

export const SKY_GLSL = /* glsl */ `
uniform vec3 uMoonPos;
const vec3 SKY_TOP = vec3(0.0030, 0.0070, 0.0240);
const vec3 SKY_HOR = vec3(0.0300, 0.0640, 0.1350);
const vec3 SILVER = vec3(0.62, 0.74, 1.0);
#ifdef MOON_LOW
vec3 nightSky(vec3 d, vec3 md) {
  float m = max(dot(d, md), 0.0);
  float m2 = m * m, m8 = m2 * m2 * m2 * m2;
  float up = clamp(d.y, 0.0, 1.0);
  return mix(SKY_HOR, SKY_TOP, up * (2.0 - up)) + SILVER * (m8 * 0.075 + m8 * m8 * m8 * m8 * 0.11);
}
#else
vec3 nightSky(vec3 d, vec3 md) {
  float e = clamp(d.y, 0.0, 1.0);
  vec3 col = mix(SKY_HOR, SKY_TOP, pow(e, 0.5));
  float m = max(dot(d, md), 0.0);
  col += SILVER * (pow(m, 6.0) * 0.050 + pow(m, 30.0) * 0.085 + pow(m, 220.0) * 0.10);
  return col;
}
#endif
`;

export const WET_GLSL = /* glsl */ `
${SEA_GLSL}
uniform sampler2D uWet;
float wetPeak(vec2 xz) {
  vec2 uv = (xz - vec2(${WET.x0.toFixed(1)}, ${WET.z0.toFixed(1)})) / vec2(${(WET.nx * WET.cell).toFixed(1)}, ${(WET.nz * WET.cell).toFixed(1)}) + 0.5 / vec2(${WET.nx.toFixed(1)}, ${WET.nz.toFixed(1)});
  vec2 in01 = step(vec2(0.0), uv) * step(uv, vec2(1.0));
  return mix(moonLevel(xz), texture2D(uWet, uv).r, in01.x * in01.y);
}
`;

/** The low preset reads lamp light from a small map of the village instead of walking the lamps at every pixel. */
export const LAMP_MAP = { x0: -84, z0: 564, size: 88, n: 64 } as const;

export const LAMP_GLSL = /* glsl */ `
uniform vec4 uLamps[${LAMP_N}];
const vec3 LAMP_COL = vec3(1.0, 0.48, 0.14);
#ifdef MOON_LOW
uniform sampler2D uLampMap;
vec3 lampLight(vec3 p, vec3 n) {
  float a = texture2D(uLampMap, (p.xz - vec2(${LAMP_MAP.x0.toFixed(1)}, ${LAMP_MAP.z0.toFixed(1)})) / ${LAMP_MAP.size.toFixed(1)}).r;
  return LAMP_COL * a * a * 2.2 * (0.6 + 0.4 * n.y);
}
#else
vec3 lampLight(vec3 p, vec3 n) {
  float sum = 0.0;
  for (int i = 0; i < ${LAMP_N}; i++) {
    vec3 l = uLamps[i].xyz - p;
    float d2 = dot(l, l);
    float a = uLamps[i].w / (1.0 + d2 * 0.16) * (1.0 - smoothstep(60.0, 260.0, d2));
    if (a > 0.001) sum += a * (0.3 + 0.7 * max(dot(n, l * inversesqrt(max(d2, 1e-4))), 0.0));
  }
  return LAMP_COL * sum;
}
#endif
`;

/** Refill the low preset's lamp map from the lamps as they burn now. */
export function paintLamps(tex: THREE.DataTexture, lamps: readonly THREE.Vector4[], ground: Float32Array): void {
  const data = tex.image.data as Uint8Array;
  const { x0, z0, size, n } = LAMP_MAP;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const k = j * n + i, x = x0 + ((i + 0.5) * size) / n, z = z0 + ((j + 0.5) * size) / n;
      let sum = 0;
      for (const l of lamps) {
        if (l.w <= 0) continue;
        const dx = l.x - x, dy = l.y - ground[k] - 0.6, dz = l.z - z, d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < 260) sum += l.w / (1 + d2 * 0.16);
      }
      data[k] = Math.round(Math.min(1, Math.sqrt(sum / 2.2)) * 255);
    }
  }
  tex.needsUpdate = true;
}
